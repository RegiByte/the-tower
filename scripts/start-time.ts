/**
 * Start time: how long a sandbox's tower takes from its launch to answering and to its first board. It stops the
 * sandbox's tower, starts it again as `tower up` does, and times two instants from the launch: the first answer at its
 * port, and the first event of `/board` beginning to arrive. A client that waits for the stream to end, or a pipeline
 * such as `curl … | grep -m1`, measures the next board instead, since the stream stays open. It runs only inside a
 * sandbox, as `npm run -s sandbox -- run npm run -s tool:start -- …`, and refuses when `TOWER_SANDBOX` and `TOWER_URL`
 * don't name one; nothing here reaches the real system. The host, terms and jobs keep running.
 *
 *   tool:start -- warm [runs]   the fold checkpoints kept: a restart
 *   tool:start -- cold [runs]   the fold checkpoints (the system root's cache/facts) removed first, as after a
 *                               release that changed the fold: every log is folded again
 *
 * Each run prints one line, then the median over the runs. A cold run reads the logs through the OS page cache when
 * they are in it: the first cold run after the logs were last read from disk is the slow case, and this tool can't
 * empty the page cache.
 */
import { existsSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { bringDown, daemons, REPO, startDetached } from '../src/machine.ts'
import { DEFAULT_CONFIG, systemPaths } from '../src/shared/paths.ts'

const ROOT = process.env.TOWER_SANDBOX
const URL = process.env.TOWER_URL
if (!ROOT || !URL) throw new Error('tool:start runs only on a sandbox: start one (`npm run sandbox -- up`) and run it as `npm run -s sandbox -- run npm run -s tool:start -- …`')
const CONFIG = path.join(ROOT, 'config.json')
if (!existsSync(CONFIG)) throw new Error(`TOWER_SANDBOX ${ROOT} has no config.json: it is not a sandbox`)
if (existsSync(DEFAULT_CONFIG) && realpathSync(CONFIG) === realpathSync(DEFAULT_CONFIG))
  throw new Error(`TOWER_SANDBOX ${ROOT} is the real system, and tool:start restarts its tower and, cold, deletes its fold checkpoints: start a sandbox (\`npm run sandbox -- up\`) and run it inside \`npm run -s sandbox -- run\``)
const port = (JSON.parse(readFileSync(CONFIG, 'utf8')) as { port: number }).port
if (URL !== `http://127.0.0.1:${port}`) throw new Error(`TOWER_URL ${URL} is not the sandbox's tower (http://127.0.0.1:${port}): run it inside \`npm run -s sandbox -- run\``)

const USAGE = 'usage: tool:start -- warm|cold [runs]'
const WAIT_MS = 300_000
const POLL_MS = 50

const paths = systemPaths(CONFIG)
const tower = daemons(paths, port).find((d) => d.name === 'tower')!
const checkpoints = path.join(paths.cache, 'facts')

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Seconds since `t0`, a `performance.now()`. */
const since = (t0: number) => (performance.now() - t0) / 1000

/** Polls `attempt` until it gives a value, failing past the wait. */
const until = async <T>(what: string, attempt: () => Promise<T | undefined>): Promise<T> => {
  const deadline = performance.now() + WAIT_MS
  for (;;) {
    const got = await attempt()
    if (got !== undefined) return got
    if (performance.now() > deadline) throw new Error(`the sandbox's tower ${what} within ${WAIT_MS / 1000}s: see ${tower.log}`)
    await sleep(POLL_MS)
  }
}

/** When the first event of `/board` begins to arrive, its first chunk read. */
const firstBoard = async (): Promise<void> => {
  const res = await fetch(`${URL}/board`, { signal: AbortSignal.timeout(WAIT_MS) })
  const reader = res.body!.getReader()
  const decoder = new TextDecoder()
  let text = ''
  while (!text.includes('data:')) {
    const { value, done } = await reader.read()
    if (done) throw new Error(`the sandbox's tower closed /board before its first event: see ${tower.log}`)
    text += decoder.decode(value, { stream: true })
  }
  await reader.cancel()
}

/** One start: the tower stopped, the fold checkpoints removed when `cold`, then started and timed. */
const run = async (cold: boolean) => {
  await bringDown(tower)
  if (cold) rmSync(checkpoints, { recursive: true, force: true })
  const t0 = performance.now()
  writeFileSync(tower.pid, String(startDetached(path.join(REPO, tower.script), tower.log)))
  await until('did not answer', async () => ((await tower.holder()).t === 'ours' ? true : undefined))
  const answered = since(t0)
  await firstBoard()
  return { answered, board: since(t0) }
}

const median = (xs: number[]) => xs.toSorted((a, b) => a - b)[xs.length >> 1]

const [mode, count = '1', ...rest] = process.argv.slice(2)
const runs = Number(count)
if ((mode !== 'warm' && mode !== 'cold') || !Number.isInteger(runs) || runs < 1 || rest.length) throw new Error(USAGE)
const results = []
for (let i = 1; i <= runs; i++) {
  const r = await run(mode === 'cold')
  results.push(r)
  console.log(`${mode} ${i}: answers ${r.answered.toFixed(1)} s, first board ${r.board.toFixed(1)} s after launch`)
}
if (runs > 1) console.log(`${mode} median of ${runs}: answers ${median(results.map((r) => r.answered)).toFixed(1)} s, first board ${median(results.map((r) => r.board)).toFixed(1)} s`)
