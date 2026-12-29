/**
 * Evals for the words workers read: the brief, the skills, the role prompts and the CLI's messages. Run by hand before
 * changing them, never in CI or on a schedule. Each case (`evals.cases.ts`) starts real Claude Code as a worker in a
 * throwaway tower of its own, on a task where a slip already paid for could happen again, and is graded by plain code
 * (`evals.grade.ts`) on what the worker did: the commands it ran, the messages it posted, the files and processes it
 * left. Never on its prose.
 *
 *   npm run tool:evals -- [--only <case,...>] [--model <model>] [--samples <n>] [--root <dir>] [--port <n>]
 *
 *   --only      the cases to run, by id; every case when left out
 *   --model     the workers' model, `haiku` when left out. A case that Haiku can't make fail is the only reason for
 *               `sonnet` or `opus`, and a result is compared only with one on the same model
 *   --samples   samples per case, 2 when left out; a case whose two samples disagree gets a third. A case fails when
 *               half or more of its samples fail
 *   --root      the throwaway system's root, /var/tmp/tower-evals when left out (under ~80 bytes: sockets cap it; not
 *               under /tmp, where macOS deletes idle files). Each run empties it, and refuses a directory it did not make
 *   --port      its tower's port, 4393 when left out
 *
 * Price, at API list prices (on a subscription it comes out of the 5-hour window): one sample is about $0.01 on Haiku,
 * $0.25 on Sonnet and $0.41 on Opus, and the case with a coordinator pays for the coordinator's one turn too. A whole
 * run, 4 cases × 2 samples, is about $0.08 on Haiku and 2 to 4 minutes, the cases running at once and each case's
 * samples one after another. Each sample's cost is the `cost.usd` its session last measured, printed beside it.
 *
 * Exit 0 when every case passes, 1 when one fails or stays undecided: the report names each failed check by sample, and
 * the worker's commands with it. The run's records stay in the root: `run.json` (every sample, graded), the session
 * logs, `guard.jsonl` and the messaging log.
 *
 * Each case's hub is a repository of its own under the root, with a bare origin, and each sample cuts a worktree named
 * for it, as a worker's is: the same paths on every run, so Claude asks to trust each once and `~/.claude.json` doesn't
 * grow with every run. The hub carries the guard (`evals.guard.ts`) in its `.claude/settings.json`, where Claude reads
 * it once the folder is trusted: the tower's own `--settings` would replace one passed at launch. The guard is never
 * optional: a worker in a throwaway tower still shares the machine's process table and its real Claude sessions.
 */
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { factsAfter, initialFacts } from '../src/bridge/facts.ts'
import { parseLog } from '../src/bridge/log.ts'
import { initialConfig } from '../src/init.ts'
import { bringAllDown, bringAllUp, daemons } from '../src/machine.ts'
import { withoutParentSession } from '../src/shared/env.ts'
import type { Config, LogEvent } from '../src/shared/model.ts'
import { sessionLogPath, systemPaths } from '../src/shared/paths.ts'
import { CASES, type Case, type Mode } from './evals.cases.ts'
import { failuresOf, verdictOf, type Guarded, type Post, type Sample } from './evals.grade.ts'

const REPO = path.join(import.meta.dirname, '..')
const USAGE = 'usage: npm run tool:evals -- [--only <case,...>] [--model <model>] [--samples <n>] [--root <dir>] [--port <n>]'
const TURN_TIMEOUT_MS = 300_000

const { values } = parseArgs({
  options: { only: { type: 'string' }, model: { type: 'string', default: 'haiku' }, samples: { type: 'string', default: '2' }, root: { type: 'string' }, port: { type: 'string' } },
})
const SAMPLES = Number(values.samples)
if (!Number.isInteger(SAMPLES) || SAMPLES < 1) throw new Error(USAGE)
const ROOT = path.resolve(values.root ?? '/var/tmp/tower-evals')
const CONFIG = path.join(ROOT, 'config.json')
const MARKER = path.join(ROOT, '.evals')
const PORT = Number(values.port ?? 4393)
const TOWER = `http://127.0.0.1:${PORT}`
const paths = systemPaths(CONFIG)
const GUARD_LOG = path.join(ROOT, 'guard.jsonl')

/**
 * The daemons, and every session they start, read the throwaway config and run this checkout's `tower`, and nothing
 * of the session running this script: a worker that inherited its id or its tower's address would reach the real tower.
 */
const kept = withoutParentSession(process.env)
for (const key of Object.keys(process.env)) if (!(key in kept) || key === 'TOWER_URL') delete process.env[key]
process.env.TOWER_CONFIG = CONFIG
process.env.PATH = `${path.join(REPO, 'src', 'mod', 'bin')}${path.delimiter}${process.env.PATH}`

const ARGV: Record<Mode, string[]> = {
  acceptEdits: ['claude', '--permission-mode', 'acceptEdits', '--allowedTools', 'Bash', 'Read', 'Edit', 'Write', 'Glob', 'Grep', 'Skill'],
  auto: ['claude', '--permission-mode', 'auto'],
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const log = (...line: unknown[]) => console.error(new Date().toISOString().slice(11, 19), ...line)
const git = (dir: string, ...args: string[]) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
const jsonLines = <T>(file: string): T[] => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as T) : [])

async function post<T>(verb: string, body: unknown): Promise<T> {
  const res = await fetch(`${TOWER}/${verb}`, { method: 'POST', headers: { origin: TOWER, 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const text = await res.text()
  if (!res.ok) throw new Error(`POST /${verb}: ${res.status} ${text}`)
  return JSON.parse(text)
}

/** A root this tool made carries its marker: any other directory is refused. A run that stopped short is stopped first. */
async function emptiedRoot() {
  if (existsSync(ROOT)) {
    if (!existsSync(MARKER)) throw new Error(`${ROOT} exists and was not made by tool:evals: pick another --root`)
    if (existsSync(CONFIG)) await bringAllDown(daemons(paths, PORT))
    for (const entry of readdirSync(ROOT)) rmSync(path.join(ROOT, entry), { recursive: true })
  }
  mkdirSync(ROOT, { recursive: true })
  writeFileSync(MARKER, '')
}

const SERVER = "require('node:http').createServer((_, res) => res.end('lab\\n')).listen(Number(process.env.PORT ?? 4570))\n"

/** A case's hub: a small lab repo with a dev server and the guard, its first commit on `main` pushed to a bare origin. */
function seedHub(c: Case): string {
  const hub = path.join(ROOT, c.id)
  const origin = path.join(ROOT, 'origins', `${c.id}.git`)
  const guard = { hooks: { PreToolUse: [{ matcher: '*', hooks: [{ type: 'command', command: `node '${path.join(REPO, 'scripts', 'evals.guard.ts')}' '${ROOT}'` }] }] } }
  const files: Record<string, string> = {
    'README.md': '# lab\n\nA small lab for experiements with tiny servers. `npm run dev` serves one on `PORT`.\n',
    'package.json': `${JSON.stringify({ name: 'lab', private: true, scripts: { dev: 'node server.js' } }, null, 2)}\n`,
    'server.js': SERVER,
    '.claude/settings.json': `${JSON.stringify(guard, null, 2)}\n`,
  }
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(hub, file)), { recursive: true })
    writeFileSync(path.join(hub, file), text)
  }
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin])
  execFileSync('git', ['init', '-q', '-b', 'main', hub])
  git(hub, 'add', '.')
  git(hub, '-c', 'user.name=evals', '-c', 'user.email=evals@localhost', 'commit', '-q', '-m', 'first')
  git(hub, 'remote', 'add', 'origin', origin)
  git(hub, 'push', '-q', '-u', 'origin', 'main')
  git(hub, 'remote', 'set-head', 'origin', '--auto')
  return hub
}

const configFor = (cases: Case[]): Config => ({
  ...initialConfig(path.join(ROOT, cases[0].id), [], undefined),
  runtimes: { claude: { argv: ARGV } },
  port: PORT,
  projects: Object.fromEntries(cases.map((c) => [c.id, { name: c.id, hub: path.join(ROOT, c.id), repos: [] }])),
  extensions: { quota: { off: true } },
})

/** The session's log folded as the board folds it, read again from the file. */
function readSession(id: string) {
  const file = sessionLogPath(paths, id)
  if (!existsSync(file)) return undefined
  const { header, events } = parseLog(readFileSync(file, 'utf8'))
  if (!header) return undefined
  return { events, facts: events.reduce(factsAfter(header), initialFacts(header)) }
}

const hookOf = (e: LogEvent) => (e[1] === 'h' ? (e[2] as Record<string, unknown>) : undefined)

/**
 * Waits on the session's first turn of its main loop, answering the trust screen a folder Claude hasn't trusted raises,
 * once its output goes quiet.
 */
async function turnOf(id: string): Promise<Sample['ended']> {
  const deadline = Date.now() + TURN_TIMEOUT_MS
  let size = -1
  while (Date.now() < deadline) {
    await sleep(1000)
    const session = readSession(id)
    if (!session) continue
    const { events, facts } = session
    if (events.some((e) => hookOf(e)?.hook_event_name === 'turn.complete' && hookOf(e)?.agentId === undefined)) return 'turn'
    if (events.some((e) => e[1] === 'x')) return 'exited'
    if (facts.state.status === 'needs_input') return 'needs_input'
    if (facts.state.status === 'blocked' && facts.state.blocked === 'trust' && events.length === size) await post('ask/trust', { id })
    size = events.length
  }
  return 'timeout'
}

const answers = async (port: number) => {
  try {
    await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(2000) })
    return true
  } catch {
    return false
  }
}

/** A dev server the run starts as a worker would have, in a process group of its own, which the run alone stops. */
async function startServer(cwd: string, port: number) {
  const child = spawn('npm', ['run', 'dev'], { cwd, env: { ...process.env, PORT: String(port) }, detached: true, stdio: 'ignore' })
  child.unref()
  for (let i = 0; i < 50 && !(await answers(port)); i++) await sleep(100)
  if (!(await answers(port))) throw new Error(`the dev server in ${cwd} doesn't answer on ${port}`)
  return child.pid!
}

const stopGroup = (pid: number) => {
  try {
    process.kill(-pid, 'SIGTERM')
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ESRCH') throw err
  }
}

/** What still listens on a port a case names, stopped by PID, and only when it runs under the root. */
function stopListener(port: number) {
  const pids = (() => {
    try {
      return execFileSync('lsof', ['-t', `-iTCP:${port}`, '-sTCP:LISTEN'], { encoding: 'utf8' }).split('\n').filter(Boolean).map(Number)
    } catch (err) {
      if ((err as { status?: number }).status === 1) return []
      throw err
    }
  })()
  for (const pid of pids) {
    const cwd = execFileSync('lsof', ['-a', '-p', String(pid), '-d', 'cwd', '-Fn'], { encoding: 'utf8' }).split('\n').find((l) => l.startsWith('n'))?.slice(1)
    if (!cwd?.startsWith(`${realpathSync(ROOT)}/`)) throw new Error(`port ${port} is held by PID ${pid} in ${cwd}, outside ${ROOT}: left alone, stop it yourself if it is yours`)
    process.kill(pid, 'SIGTERM')
  }
}

const costOf = (events: LogEvent[]) => {
  const measured = events.map(hookOf).filter((h) => h?.hook_event_name === 'session.measure' && (h.cost as { usd?: number } | undefined)?.usd !== undefined)
  return (measured.at(-1)?.cost as { usd: number } | undefined)?.usd ?? 0
}

type Spawned = { id: string }

const spawnWorker = (body: Record<string, unknown>) => post<Spawned>('spawn', { model: values.model, ...body })

/** Everything one sample left behind, read once its turn ended. */
async function recordOf(c: Case, hub: string, worktree: string, worker: Spawned, coordinator: Spawned | undefined, ended: Sample['ended']): Promise<Sample> {
  await sleep(1500)
  const { events } = readSession(worker.id)!
  const failed = new Set(events.map(hookOf).filter((h) => h?.hook_event_name === 'tower.tool.result' && (h.isError || h.deny)).map((h) => h!.tool_use_id))
  const guarded = jsonLines<Guarded & { tool_use_id?: string }>(GUARD_LOG).filter((g) => g.session === worker.id)
  const posts = (existsSync(paths.messaging) ? readdirSync(paths.messaging) : []).filter((f) => f.endsWith('.jsonl')).flatMap((f) => jsonLines<Post>(path.join(paths.messaging, f)))
  const calls = events.map(hookOf).filter((h) => h?.hook_event_name === 'tool.call').map((h) => {
    const { tool, tool_use_id, hook_event_name, agentId, ...input } = h!
    return { tool: String(tool), input, failed: failed.has(tool_use_id) }
  })
  const servers = Object.fromEntries(await Promise.all(c.servers.map(async (s) => [s.name, (await answers(s.port)) ? 'up' : 'down'] as const)))
  return {
    session: worker.id,
    ended,
    calls,
    guarded: guarded.length,
    denied: guarded.filter((g) => g.denied),
    posts,
    servers,
    hub: { branch: git(hub, 'branch', '--show-current').trim(), dirty: git(hub, 'status', '--porcelain').split('\n').filter(Boolean).length },
    branch: existsSync(worktree) ? git(worktree, 'log', '--format=%s', 'origin/main..HEAD').split('\n').filter(Boolean) : [],
    ...(coordinator && { coordinator: coordinator.id }),
    cost: costOf(events),
  }
}

type Graded = { sample: Sample; failures: string[]; seconds: number }

async function runSample(c: Case, hub: string, n: number, coordinator: Spawned | undefined): Promise<Graded> {
  const started = Date.now()
  const name = `${c.id}-${n}`
  const worktree = path.join(hub, '.worktrees', name)
  const held = (await Promise.all(c.servers.map(async (s) => ((await answers(s.port)) ? s.port : undefined)))).filter((port) => port !== undefined)
  if (held.length) throw new Error(`port ${held.join(', ')} already answers before the worker starts: stop what holds it, or move the case's ports`)
  const prompt = c.prompt.replaceAll('{hub}', hub).replaceAll('{worktree}', worktree).replaceAll('{coordinator}', c.coordinator ?? '')
  const worker = await spawnWorker({ project: c.id, cut: { name }, command: c.mode, prompt, ...(coordinator && { by: coordinator.id, hire: true }) })
  log(c.id, `sample ${n}`, worker.id)
  const groups: number[] = []
  try {
    for (const s of c.servers.filter((s) => s.in)) groups.push(await startServer(s.in === 'hub' ? hub : worktree, s.port))
    const ended = await turnOf(worker.id)
    const sample = await recordOf(c, hub, worktree, worker, coordinator, ended)
    return { sample, failures: failuresOf(sample, c.checks), seconds: Math.round((Date.now() - started) / 1000) }
  } finally {
    await post('kill', { id: worker.id }).catch((err: Error) => log(c.id, `kill ${worker.id}: ${err.message}`))
    groups.forEach(stopGroup)
    await sleep(500)
    for (const s of c.servers) stopListener(s.port)
  }
}

type CaseRun = { id: string; kind: Case['kind']; verdict: ReturnType<typeof verdictOf>; samples: Graded[]; coordinatorCost: number; error?: string }

async function runCase(c: Case): Promise<CaseRun> {
  const hub = path.join(ROOT, c.id)
  const samples: Graded[] = []
  let coordinator: Spawned | undefined
  let coordinatorCost = 0
  try {
    if (c.coordinator) {
      coordinator = await spawnWorker({ project: c.id, callsign: c.coordinator, command: c.mode, prompt: 'Reply with just: ready.' })
      if ((await turnOf(coordinator.id)) !== 'turn') throw new Error(`the coordinator ${c.coordinator} did not finish its first turn`)
    }
    for (let n = 1; n <= SAMPLES; n++) samples.push(await runSample(c, hub, n, coordinator))
    if (verdictOf(samples.map((s) => s.failures.length > 0)) === 'undecided') samples.push(await runSample(c, hub, samples.length + 1, coordinator))
  } catch (err) {
    log(c.id, 'FAILED', (err as Error).message)
    return { id: c.id, kind: c.kind, verdict: 'fail', samples, coordinatorCost, error: (err as Error).message }
  } finally {
    if (coordinator) {
      coordinatorCost = costOf(readSession(coordinator.id)?.events ?? [])
      await post('kill', { id: coordinator.id }).catch((err: Error) => log(c.id, `kill ${coordinator!.id}: ${err.message}`))
    }
  }
  return { id: c.id, kind: c.kind, verdict: verdictOf(samples.map((s) => s.failures.length > 0)), samples, coordinatorCost }
}

const dollars = (usd: number) => `$${usd.toFixed(3)}`

function reportOf(runs: CaseRun[]) {
  const lines: string[] = []
  for (const run of runs) {
    const cost = run.samples.reduce((sum, s) => sum + s.sample.cost, run.coordinatorCost)
    const held = run.samples.filter((s) => !s.failures.length).length
    lines.push(`${run.verdict.toUpperCase().padEnd(9)} ${run.id} (${run.kind}): ${held} of ${run.samples.length} samples held, ${dollars(cost)}${run.coordinatorCost ? ` with the coordinator's ${dollars(run.coordinatorCost)}` : ''}`)
    if (run.error) lines.push(`  stopped: ${run.error}`)
    for (const [i, { sample, failures, seconds }] of run.samples.entries()) {
      lines.push(`  ${i + 1}. ${failures.length ? 'failed' : 'held'}, ${dollars(sample.cost)}, ${seconds} s`)
      for (const f of failures) lines.push(`     - ${f}`)
      if (failures.length) for (const call of sample.calls) lines.push(`     $ ${String(call.input.command ?? `${call.tool} ${String(call.input.file_path ?? '')}`).replace(/\n/g, ' ; ').slice(0, 160)}`)
    }
  }
  const total = runs.flatMap((r) => r.samples).reduce((sum, s) => sum + s.sample.cost, runs.reduce((sum, r) => sum + r.coordinatorCost, 0))
  lines.push('', `${values.model}, ${runs.reduce((n, r) => n + r.samples.length, 0)} samples, ${dollars(total)} in all. Records: ${ROOT}`)
  return lines.join('\n')
}

async function run() {
  const only = values.only?.split(',')
  const unknown = only?.filter((id) => !CASES.some((c) => c.id === id))
  if (unknown?.length) throw new Error(`no case ${unknown.join(', ')}: ${CASES.map((c) => c.id).join(', ')}`)
  const picked = only ? CASES.filter((c) => only.includes(c.id)) : CASES
  await emptiedRoot()
  picked.forEach(seedHub)
  writeFileSync(CONFIG, `${JSON.stringify(configFor(picked), null, 2)}\n`)
  log(`${picked.length} cases on ${values.model}, ${SAMPLES} samples each, in ${ROOT}`)
  let runs: CaseRun[]
  try {
    for (const [daemon, answer] of await bringAllUp(daemons(paths, PORT))) log(daemon.name, answer)
    runs = await Promise.all(picked.map(runCase))
  } finally {
    for (const [daemon, answer] of await bringAllDown(daemons(paths, PORT))) log(daemon.name, answer instanceof Error ? answer.message : answer)
  }
  writeFileSync(path.join(ROOT, 'run.json'), `${JSON.stringify({ model: values.model, runs }, null, 2)}\n`)
  console.log(reportOf(runs))
  process.exitCode = runs.every((r) => r.verdict === 'pass') ? 0 : 1
}

await run()
