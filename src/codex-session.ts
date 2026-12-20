/**
 * `tower codex <socket> <n> <argv…>`: a Codex session behind its own app-server, what the host runs for a Codex worker when
 * the config's `runtimes.codex.appServer` is on. It starts `codex app-server` on `socket` with every flag that
 * configures Codex, then Codex's TUI connected to it (`appServerLaunch`), and takes the tower's notices for the session
 * as the tower mod does for Claude (decision `messaging-wakes`): it asks `GET /messaging/notice` every two seconds and
 * starts a turn with the notice's text as a tool's output, so nothing is typed and no prompt is raised.
 *
 * Both processes stay in the PTY's process group: a hang-up of the terminal, the tower's kill or the wrapper's own
 * death, reaches the server too. When the TUI ends, the server is stopped, its socket removed, and the wrapper ends
 * as the TUI did.
 */
import { type ChildProcess, spawn } from 'node:child_process'
import { existsSync, mkdirSync, rmSync } from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { connectCodex, type CodexRpc } from './codex-rpc.ts'
import { NOTICE_FAILED, NOTICED } from './bridge/facts.ts'
import { LAUNCHER } from './bridge/resources.ts'
import { appServerLaunch } from './shared/launch-codex.ts'
import { TOWER_URL } from './shared/launch.ts'

/** How often the wrapper asks the tower whether its session has a notice to take. */
const NOTICE_POLL_MS = 2000

/** How long the app-server may take to listen before the session fails. */
const LISTEN_MS = 30_000

/** How long the app-server has to end on SIGTERM before it is killed. */
const STOP_MS = 3000

/** The tool whose output a notice is given as: the model reads the notice as the tower's, not as the user's prompt. */
const NOTICE_TOOL = 'tower_notice'

/** The tail of what the app-server wrote to stderr, said if it ends before the TUI does. */
const STDERR_CHARS = 4000

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** A fact posted to the host's hooks socket under the session, as Codex's hooks post its events. */
const post = (name: string, data: object): Promise<void> =>
  new Promise((resolve, reject) => {
    const request = http.request(
      { socketPath: process.env.TOWER_HOOKS_SOCKET, path: `/hooks/${process.env.TOWER_SESSION_ID}`, method: 'POST', headers: { 'content-type': 'application/json' } },
      (response) => {
        response.resume()
        if (response.statusCode! >= 200 && response.statusCode! < 300) resolve()
        else reject(new Error(`the host answered ${response.statusCode} to ${name}`))
      },
    )
    request.on('error', reject)
    request.end(JSON.stringify({ ...data, hook_event_name: name }))
  })

/** The notice the tower has for this session, if any: a tower that can't be reached has none to give now. */
const noticeOf = async (tower: string): Promise<{ through: number; wake: number; text: string } | undefined> => {
  const response = await fetch(`${tower}/messaging/notice`, { headers: { 'tower-session': String(process.env.TOWER_SESSION_ID) }, signal: AbortSignal.timeout(5000) }).catch(() => undefined)
  if (!response?.ok) return undefined
  return ((await response.json()) as { notice?: { through: number; wake: number; text: string } }).notice
}

type LoadedThread = { id: string; ephemeral: boolean; parentThreadId: string | null; updatedAt: number }

/**
 * The thread the TUI shows: of the threads the server holds loaded, the latest updated that is the session's own, not
 * a subagent's (`parentThreadId`) and not an ephemeral one such as the one that names a thread. None before the TUI
 * made its first.
 */
const shownThread = async (rpc: CodexRpc): Promise<string | undefined> => {
  const { data } = (await rpc.call('thread/loaded/list', {})) as { data: string[] }
  const threads = await Promise.all(data.map(async (threadId) => ((await rpc.call('thread/read', { threadId })) as { thread: LoadedThread }).thread))
  return threads.filter((t) => !t.ephemeral && t.parentThreadId === null).sort((a, b) => b.updatedAt - a.updatedAt)[0]?.id
}

/**
 * Asks for notices every NOTICE_POLL_MS, and gives each one once: a turn started with its text as a tool's output, on
 * an idle thread a turn of its own, on a running one added to it. Then `tower.noticed`, or `tower.notice-failed` when
 * asking or starting failed, and the next tick tries again.
 */
const takeNotices = (tower: string, socket: string): (() => void) => {
  let noticing = false
  let submitted = 0
  const take = async () => {
    const notice = await noticeOf(tower)
    if (!notice || notice.wake <= submitted) return
    const rpc = await connectCodex(socket, 'tower')
    try {
      const threadId = await shownThread(rpc)
      if (threadId === undefined) return
      const before = submitted
      submitted = notice.wake
      try {
        await rpc.call('turn/start', { threadId, input: [], toolOutput: { name: NOTICE_TOOL, namespace: null, output: notice.text } })
        await post(NOTICED, { through: notice.through, wake: notice.wake })
      } catch (err) {
        submitted = before
        throw err
      }
    } finally {
      rpc.close()
    }
  }
  const timer = setInterval(() => {
    if (noticing) return
    noticing = true
    take()
      .catch((err: Error) => post(NOTICE_FAILED, { message: String(err.stack ?? err) }).catch(() => {}))
      .finally(() => (noticing = false))
  }, NOTICE_POLL_MS)
  return () => clearInterval(timer)
}

/** Waits for the server to listen, failing if it ends first or takes longer than LISTEN_MS. */
const listening = async (server: ChildProcess, socket: string): Promise<void> => {
  const end = Date.now() + LISTEN_MS
  while (!existsSync(socket)) {
    if (server.exitCode !== null || server.signalCode !== null) throw new Error(`codex app-server ended before it listened`)
    if (Date.now() > end) throw new Error(`codex app-server didn't listen on ${socket} in ${LISTEN_MS / 1000} s`)
    await sleep(50)
  }
}

const ended = (child: ChildProcess) => child.exitCode !== null || child.signalCode !== null

const stopServer = async (server: ChildProcess): Promise<void> => {
  if (ended(server)) return
  const gone = new Promise((resolve) => server.once('exit', resolve))
  server.kill('SIGTERM')
  if ((await Promise.race([gone.then(() => true), sleep(STOP_MS).then(() => false)])) === false) server.kill('SIGKILL')
}

/** Ends this process as `code` or `signal` say the TUI ended. */
const endAs = (code: number | null, signal: NodeJS.Signals | null): never => {
  if (signal) {
    process.removeAllListeners(signal)
    process.kill(process.pid, signal)
  }
  process.exit(code ?? 1)
}

export const codexSession = async ([socket, length, ...argv]: string[]): Promise<void> => {
  const { server: serverArgv, tui: tuiArgv } = appServerLaunch([argv.slice(0, Number(length)), argv.slice(Number(length))], socket)
  mkdirSync(path.dirname(socket), { recursive: true })
  rmSync(socket, { force: true })
  const { [LAUNCHER]: _, ...env } = process.env
  const server = spawn(serverArgv[0], serverArgv.slice(1), { env, stdio: ['ignore', 'ignore', 'pipe'] })
  let stderr = ''
  server.stderr!.on('data', (chunk: Buffer) => (stderr = (stderr + chunk.toString()).slice(-STDERR_CHARS)))
  let tui: ChildProcess | undefined
  for (const signal of ['SIGHUP', 'SIGTERM'] as const) process.on(signal, () => (tui ? tui.kill(signal) : void stopServer(server).then(() => endAs(null, signal))))
  process.on('SIGINT', () => {})
  try {
    await listening(server, socket)
  } catch (err) {
    await stopServer(server)
    process.stderr.write(`${(err as Error).message}\n${stderr}`)
    process.exit(1)
  }
  tui = spawn(tuiArgv[0], tuiArgv.slice(1), { env, stdio: 'inherit' })
  const tower = process.env[TOWER_URL]
  const stopNotices = tower ? takeNotices(tower, socket) : () => {}
  server.on('exit', () => {
    if (tui && !ended(tui)) process.stderr.write(`\ncodex app-server ended under the TUI:\n${stderr}`)
  })
  tui.on('exit', (code, signal) => {
    stopNotices()
    void stopServer(server).then(() => {
      rmSync(socket, { force: true })
      endAs(code, signal)
    })
  })
}
