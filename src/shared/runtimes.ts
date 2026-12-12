/**
 * Runtimes an extension contributes (decision `runtime-extensions`). An extension whose manifest says `runtime` gives
 * the tower one runtime, under the extension's id: what it declares, as data in the manifest (`RuntimeDeclared`), and a
 * pure module (`RuntimeModule`): how its sessions' logs read and how a session of it starts. The tower and the CLI
 * each hold the modules of the extensions they run in one registry, set at the shell as an extension starts and
 * cleared as it halts; everything that reads a log or composes a launch looks a runtime up there by the id its header
 * or spawn names. Claude, opencode and Codex are the core's (`CORE_RUNTIMES`), never in the registry.
 */
import type { ModelChoice } from '../bridge/defaults.ts'
import type { RuntimeReader } from '../bridge/events.ts'
import type { RuntimeFeature } from '../bridge/board.ts'
import type { Status } from '../bridge/status.ts'
import type { TestedRange } from './claude.ts'
import type { HostStart, ModPlace, ResumeLaunch, SpawnLaunch } from './launch.ts'

/** Every status a session can be in, in the order the board's declarations list them. */
export const RUNTIME_STATUSES = ['booting', 'blocked', 'idle', 'working', 'needs_input', 'watching', 'done', 'failed', 'exited', 'lost'] as const satisfies readonly Status[]

/** Every feature a runtime's workers may lack (`RuntimeFeature`). */
export const RUNTIME_FEATURES = ['rateLimits', 'watching', 'peers', 'callsignInTui', 'slashCommands', 'modelList'] as const satisfies readonly RuntimeFeature[]

/**
 * What a runtime declares, as the board says it (`board.runtimes.<id>`) beside what its sessions show: the name a
 * renderer prints, the releases the tower is tested on, the statuses its sessions can be in, what the tower can't offer
 * for them, and its models when it reports none of its own.
 */
export type RuntimeDeclared = { label: string; tested: TestedRange; statuses: Status[]; absent: RuntimeFeature[]; models?: ModelChoice[] }

/** A session's arguments after its command's `argv`, and its environment over the command's: what a runtime composes. */
export type Composed = Pick<HostStart, 'args' | 'env'>

/**
 * A runtime's module, the default export of the file its manifest's `runtime.module` names: pure, importing only the
 * library (`/lib/*.js`) and files of its own folder. `reader`: how its sessions' logs read (decision
 * `runtime-normalizers`); `asks` only for a runtime whose dialogs the tower answers by keys. `spawn` and `resume`: a
 * session's arguments and environment, from what the launch asks for and where the tower mod is (`ModPlace`); the core
 * adds the command, the callsign's fact and the launch's facts. Neither may hold a credential: both are logged in
 * the session's header.
 */
export type RuntimeModule = {
  reader: Omit<RuntimeReader, 'asks'> & Partial<Pick<RuntimeReader, 'asks'>>
  spawn: (s: SpawnLaunch, place: ModPlace) => Composed
  resume: (s: ResumeLaunch, place: ModPlace) => Composed
}

/** A line `tower doctor` prints: `fix`, what to do when it isn't `ok`. */
export type DoctorLine = { level: 'ok' | 'warn' | 'fail'; what: string; fix?: string }

/**
 * A command of the config's `runtimes.<id>.argv`, as `tower doctor` hands it to a runtime's doctor module: `file`, its
 * binary; `args`, the arguments it passes before the tower's (`["agent.mjs"]` of `["node", "agent.mjs"]`); `names`, the
 * commands of `argv` it is, none for a single command's array; `env`, the environment the host would start it in (the
 * config's `env` over the scrubbed one). Run `file` with `args` first.
 */
export type RuntimeBinary = { file: string; args: string[]; names: string[]; env: Record<string, string> }

/**
 * A runtime's doctor module's default export (the manifest's `runtime.doctor`): what `tower doctor` prints of one binary
 * once its release is read, such as whether the runtime has a provider ready. It runs the binary as it likes, and says
 * no secret: a credential it reads stays out of every line.
 */
export type RuntimeDoctor = (command: RuntimeBinary) => Promise<DoctorLine[]>

/** A runtime as the registry holds it: its module, what its manifest declares, and `hash`, its module's source, which keys its sessions' fold checkpoints. */
export type ContributedRuntime = { id: string; declared: RuntimeDeclared; module: RuntimeModule; hash: string }

/** The registry: what the extensions this process runs contribute, by runtime id. */
const contributed = new Map<string, ContributedRuntime>()

const listeners = new Set<(id: string) => void>()

/** Holds `runtime` from now on, in place of what held its id: its sessions are read by it. */
export const contributeRuntime = (runtime: ContributedRuntime): void => {
  contributed.set(runtime.id, runtime)
  for (const listener of listeners) listener(runtime.id)
}

/**
 * Drops `runtime`, while the registry still holds it, not one contributed since under its id (an extension restarting
 * starts its next version before the last one halts): its sessions break wherever they are read until it comes back.
 */
export const withdrawRuntime = (runtime: ContributedRuntime): void => {
  if (contributed.get(runtime.id) !== runtime) return
  contributed.delete(runtime.id)
  for (const listener of listeners) listener(runtime.id)
}

/** The runtime an extension contributes under `id`, while one does. */
export const contributedRuntime = (id: string): ContributedRuntime | undefined => contributed.get(id)

/** Every runtime the registry holds, in the order they arrived. */
export const contributedRuntimes = (): ContributedRuntime[] => [...contributed.values()]

/** Calls `listener` with the id of each runtime contributed or withdrawn, until the returned function is called. */
export const onRuntimesChange = (listener: (id: string) => void): (() => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
