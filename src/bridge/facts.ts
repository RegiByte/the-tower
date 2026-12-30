import type { LogEvent, SessionHeader } from '../shared/model.ts'
import { NAMED } from '../shared/launch.ts'
import { isTowerFact, type Happening, type MidTurn, type NormalEvent, type RuntimeModel, type ToolFormat, type TowerFact } from './events.ts'
import { midTurnOf, normalizerOf, toolFormatOf } from './normalize.ts'
import { queuedAfter, waits, type Queued } from './queued.ts'
import { conversationsAfter, USER_ORIGINS, type Conversation } from './conversation.ts'
import { heldAfter } from './composer.ts'
import { isTyped } from './input.ts'
import { delivered } from './messages.ts'
import { BOOTING, nextState, type SessionState, type Status } from './status.ts'
import { sliceWhole } from '../shared/format.ts'

/** One of an account's limits: its window (`kind`), the percent used and when it starts again. */
export type RateLimit = { kind: string; percentUsed: number; resetsAt?: string }

/**
 * Something a worker put in front of the user (`tower show`, `tower open`): a `file` it wrote (an absolute path)
 * or a `url` to show in place, or a `link` to open in a browser tab. `at`: seconds since the session's start.
 * `placedBy`, on one another party put beside it (`tower show-beside`): the worker that did, by session id, or `{}` for
 * the user; absent on what the worker showed itself.
 */
export type Shown = { kind: 'file' | 'url' | 'link'; target: string; title?: string; at: number; placedBy?: { session?: string } }

/**
 * An item the worker put in one of its floor's collections (`tower keep`), and the conversation it was in.
 * `at`: seconds since the session's start.
 */
type Kept = { project: string; collection: string; id: string; conversation?: string; at: number }

/** Tokens of one model step: fresh input, output, and the prompt cache read and written. */
export type Tokens = { input: number; output: number; cacheRead: number; cacheWrite: number }

/**
 * A subagent the worker started, a fork included, folded from its `agent.spawn` and the events of its loop, which carry
 * its `id`. Its loop ends a turn when it answers or is stopped, and may step again when background work it left or a
 * message wakes it. Times in epoch ms.
 */
export type SubagentRun = {
  /** Claude's id for the subagent's loop; absent from a spawn the mod posted before it reported one, whose loop can't be followed. */
  id?: string
  /** `general-purpose`, `Explore`, `fork`, a plugin's agent. */
  type: string
  /** The Agent call's few words on the task. */
  description: string
  background: boolean
  /** The subagent whose loop spawned it; absent when the main loop did. */
  parent?: string
  model?: string
  startedAt: number
  /** When its loop last ended a turn, until it steps again. */
  endedAt?: number
  /** How that turn ended: `answer`, or `aborted` when it was stopped. */
  ended?: string
  /** Its steps' tokens, summed. */
  tokens: Tokens
}

/** A rate limit's reading where it changed: epoch ms, the percent used, and when its window resets. */
export type LimitReading = [at: number, percentUsed: number, resetsAt: string]

/** What is known about one session, folded from its log one event at a time. */
export type Facts = {
  state: SessionState
  /** Percent of the context window in use, from the last `session.measure`. */
  context?: number
  costUsd?: number
  rateLimits?: { at: number; limits: RateLimit[] }
  /** The main loop's latest tool call within the current turn. */
  tool?: string
  /** What Claude told the user between tool calls in the current turn: its latest text steps, oldest first. */
  says: string[]
  /** The main loop's turns that ran to their Stop: an interrupted or failed turn raises none. */
  turns: number
  /** The model and effort of the main loop's latest step: what Claude used, whatever was asked for. Haiku has no effort. */
  model?: string
  effort?: string
  /** When the main loop last stepped (epoch ms): when `model` and `effort` were last seen. */
  steppedAt?: number
  /** The release of the session's runtime: Claude Code's (`claude --version`), as the mod reports it on start. */
  runtimeRelease?: string
  /**
   * Whether the tower's plugin in the runtime started: `missing` once the runtime raised an event that comes after the
   * plugin starts (`plugin.expected`) with none of the plugin's before it, `started` from its first event on.
   */
  plugin?: 'started' | 'missing'
  /** The models the runtime said it can run, for a runtime that reports them (opencode's plugin, on start). */
  models?: RuntimeModel[]
  /** Claude's conversations this session held, in order: `/clear` moves it to a new one. */
  conversations: Conversation[]
  /** What the worker showed, oldest first: showing a target again moves it last. */
  shown: (Shown & { firstAt: number })[]
  /** What the worker kept, oldest first. */
  kept: Kept[]
  /** The sessions the worker hired (`spawn` with `hire`: `tower hire`, or an extension's verb that hires), oldest first. */
  hired: string[]
  /** When someone last typed into the session. */
  typedAt?: number
  /** How many times someone typed into the session. */
  typed: number
  /** When Claude's composer may have started holding text, until something empties it (`heldAfter`). */
  heldSince?: number
  /** When Claude last raised a hook or a mod event, its subagents' included. */
  heardAt?: number
  hostStopped?: boolean
  /** The session's runtime showed it runs: it printed something, or raised an event of its own (not a tower fact). */
  ran?: true
  /** The error that stopped the runtime's events reaching the tower (`events.lost`): nothing after it is heard. */
  eventsLost?: string
  /** The latest failed request of the main loop's turn or `/compact` (`turn.error`), clipped: why it failed, while it stands failed. */
  error?: string
  /** The code the session's process exited with. */
  exitCode?: number
  /** The signal that ended the session's process, when it didn't catch it. */
  signal?: number
  /** The status the session was in when it exited: a turn the exit cut short reads `working` or `needs_input`. */
  exitedFrom?: Status
  /** When the user let the stranded session go (`tower.letGo`): its conversation stays resumable, and it is off duty. */
  letGoAt?: number
  /** The callsign the session was started under (`tower.named`); none in a log from before it was logged. */
  callsign?: string
  /**
   * The model and effort a spawn asked its runtime for (`tower.asked`), each absent when left to the runtime. None for a
   * resume, and in a log from before it was logged.
   */
  asked?: Asked
  /**
   * What the session spent, each reading's increase on its conversation's running total (`costUsd`) at the reading's
   * time, or, once its runtime charges, each request's charge at its time (epoch ms). A conversation new to the session
   * starts from zero; a resumed one from its first reading here.
   */
  spend: [at: number, usd: number][]
  /** The conversation the latest cost reading measured. */
  measured?: string
  /** The runtime says what each request cost (`charged`): from its first charge on, spend is its charges. */
  charges?: true
  /** Each model step's tokens, the main loop's and subagents', at the step's time (epoch ms). */
  tokens: [at: number, model: string, tokens: Tokens][]
  /** The main loop's turns that completed: when each started (epoch ms) and how long it ran, in seconds. */
  turnSpans: [at: number, seconds: number][]
  /** When the main loop's current turn started, in seconds since the session's start. */
  turnStartedAt?: number
  /**
   * How long the worker waited on the user: from a turn's Stop to the user's next prompt, in seconds, at the prompt
   * (epoch ms). A turn started on anything else (a peer, a task's notification, a schedule) ends the wait unanswered.
   */
  waits: [at: number, seconds: number][]
  /** When the main loop last stopped, in seconds since the session's start, until its next turn starts. */
  stoppedAt?: number
  /**
   * Who stopped the main loop's last turn that ended `aborted`, until its next turn starts: `user` where its runtime
   * said its interrupt key did, no call it was asking permission about was in flight, since a key that denies a
   * permission ends the turn alike (Codex), and no worker typed keys into the turn (`tower.keys`), since its runtime
   * can't tell their Esc from the user's. Absent, it is not known.
   */
  stoppedBy?: 'user'
  /**
   * The user stopped the main loop's turn (`stoppedBy: 'user'`) and has submitted no prompt since: a turn anything else
   * starts (a peer, a task's notification, the tower's notice) doesn't end it. The tower wakes no worker while it holds.
   */
  userStopHolds?: true
  /**
   * The largest `through` of the wakes the tower logged in the session (`tower.wake`): the messaging log's `n` its last
   * wake was for. Folded beside the user letting it go, so a wake is never heard from the runtime.
   */
  wokeThrough?: number
  /** How many wakes the tower logged in the session: each wake's number, which its notice carries as `wake`. */
  wakes?: number
  /** When the tower logged the session's latest wake (epoch ms). */
  wokeAt?: number
  /** Epoch milliseconds of the last settled notice and the latest notice still subject to the user's stop. */
  settledNoticedAt?: number
  takenNoticedAt?: number
  /** The session's latest wake while its runtime has neither taken nor refused its notice (`tower.noticed`). */
  outstanding?: { wake: number; through: number }
  /** The largest `through` the session's runtime took or refused the tower's notice for (`tower.noticed`). */
  noticedThrough?: number
  /**
   * The largest `through` of the notices taken into turns that ended other than by the user's stop: the mail the
   * session's notices invited it to read for good.
   */
  coveredThrough?: number
  /** The largest `through` of the notices taken since the main loop's last turn ended: undone by the user's stop. */
  takenThrough?: number
  /**
   * The largest `through` of the notices the runtime refused since the session's last prompt: Claude refuses one after a
   * stop until input comes, and drops one queued in a turn the user stopped, so the next prompt uncovers their mail.
   */
  refusedThrough?: number
  /**
   * Each prompt submitted, at its time (epoch ms), by who it came from (`composer` is the user, `peer` another worker,
   * `hand-back` a subagent). A worker typing through the tower types in the composer: its prompt is `peer`.
   */
  prompts: [at: number, origin: string][]
  /** Each command typed in the composer and run, such as Claude's `/clear`, at its time (epoch ms): it logs no prompt. */
  commands: number[]
  /**
   * The prompts typed into the composer that its runtime holds in its own queue, not yet taken into the main loop's
   * turn, oldest first, each by its origin as in `prompts` (`queued.ts`).
   */
  queued: Queued[]
  /** The worker the next prompt typed in the composer comes from (`tower.prompt`), until it arrives. */
  promptedBy?: string
  /** The latest worker that typed keys into the session (`tower.keys`), with when, in seconds since the session's start. */
  keyedBy?: [at: number, by: string]
  /** When the tower killed the session (`tower.kill`), in seconds since the session's start. */
  killedAt?: number
  /** The worker that killed the session (`tower.kill` with `by`): a kill no worker named is the user's. */
  killedBy?: string
  /**
   * When the worker asked to go home (`tower.leave`), in seconds since the session's start: the tower sends it home once
   * its main loop's turn completes. The user typing to it after that keeps the worker on duty.
   */
  leaveAt?: number
  /** When a runtime asked the user (epoch ms): a check settled without one is not an ask. */
  asks: number[]
  /** When a tool call failed (epoch ms). */
  failures: number[]
  /** The subagents it started, oldest first: a spawn refused by a plugin started none. */
  subagentRuns: SubagentRun[]
  /** Each rate limit's readings where it changed, by kind, oldest first. */
  limitReadings: Record<string, LimitReading[]>
  /** The messages it sent other Claude sessions (`SendMessage`): when (epoch ms), the address, and the text's digest. */
  sent: [at: number, to: string, digest: number][]
  /** The messages it received from other Claude sessions: when (epoch ms), and the digest of the text as sent. */
  received: [at: number, digest: number][]
  /**
   * The extensions' session facts (`tower.x.<cap>.<name>`), oldest first: when (epoch ms), the capability, the name, the
   * value and, when the fact names one, who wrote it (`user` or a worker's session).
   */
  extensionFacts: [at: number, cap: string, name: string, value: unknown, by?: string][]
  /** What its spawn was exempted from, and by which capability's launch contributor (`tower.exempt`). */
  exempt: Exemption[]
  /** The capabilities whose launch contributors restricted a launch of it (`tower.restricted`), each once. */
  restricted: string[]
  /** The worker it reports to, as a launch contributor gave it at its spawn (`tower.reports-to`). */
  reportsTo?: CrewEdge
  /** What its first prompt came from (`tower.started-from`). */
  startedFrom?: StartedFrom
  /** The first event the fold couldn't follow: the error it threw, the event's time and code. Nothing after it is folded. */
  broken?: Broken
}

/** `at`: the event's time, in seconds since the session's start. `code`: the event's, `header` for a first line that holds no header. */
export type Broken = { message: string; at: number; code: string }

/** A complete line of a log that isn't JSON, a write cut short and ended by a later append: the fold breaks on it. */
export type Unreadable = { unreadable: Broken }

/** What a fold of facts takes: the log's events, and the lines that can't be read as one. */
export type FoldEvent = LogEvent | Unreadable

export type Session = { header: SessionHeader; facts: Facts }

export const initialFacts = (header: SessionHeader): Facts => ({
  state: BOOTING, turns: 0, typed: 0, says: [], conversations: [], shown: [], kept: [], hired: [],
  spend: [], tokens: [], turnSpans: [], waits: [], prompts: [], commands: [], queued: [], asks: [], failures: [], subagentRuns: [], limitReadings: {},
  sent: [], received: [], extensionFacts: [], exempt: [], restricted: [],
})

/** What an extension's session facts are named under: `tower.x.<cap>.<name>`, the capability never holding a dot. */
export const EXTENSION_FACTS = 'tower.x.'

/** A `tower.x.*` fact's capability and name: `undefined` for any other event. */
export const extensionFactOf = (event: string): { cap: string; name: string } | undefined => {
  if (!event.startsWith(EXTENSION_FACTS)) return undefined
  const rest = event.slice(EXTENSION_FACTS.length)
  const dot = rest.indexOf('.')
  return dot > 0 ? { cap: rest.slice(0, dot), name: rest.slice(dot + 1) } : undefined
}

/** An exemption a launch contributor gave a spawn: `from` the floor's hiring limits, `by` its capability. */
export type Exemption = { from: 'hiring'; by: string }

/**
 * A crew edge: the lead's callsign and session then, and `by`, the capability whose edge it is (`tower` for one the
 * core gave a worker no contributor placed). A launch contributor gives it at a spawn; `crew/move` logs it again later,
 * naming the worker that moved it as `movedBy`. `stays`: when its lead is sent home, the worker moves up to the lead's
 * own lead instead of going home with it (since 2.187).
 */
export type CrewEdge = { callsign: string; session: string; by: string; stays?: true; movedBy?: string }

/** The fact a spawn's exemption from the floor's hiring limits is logged as, before the worker starts. */
export const EXEMPT = 'tower.exempt'

/**
 * The fact a launch a contributor restricted is logged as, before the session starts: `{by}`, its capability. A resume
 * or fork of the lineage is refused unless that contributor restricts it again.
 */
export const RESTRICTED = 'tower.restricted'

/** The fact a spawn's crew edge is logged as, before the worker starts. */
export const REPORTS_TO = 'tower.reports-to'

/** The fact the subject a spawn's prompt came from is logged as, before the worker starts. */
export const STARTED_FROM = 'tower.started-from'

/** The subject a spawn's prompt came from: its key, and its version as its text was read, when it has one. */
export type StartedFrom = { subject: string; modifiedAt?: number }

/** The fact the tower appends through the host when the user lets a stranded session go: the user's, not Claude's. */
export const LET_GO = 'tower.letGo'

/** The fact the tower appends before it wakes a worker for its messages: `{through}`, the last message it is woken for. */
export const WAKE = 'tower.wake'

/**
 * The fact the tower mod or plugin posts once its runtime took or refused the tower's notice: `{through, wake}`, the
 * notice's, and `drop`, the runtime's reason, when it refused. A mod older than `wake` posts `{through}` alone.
 */
export const NOTICED = 'tower.noticed'

/** The fact the tower mod or plugin posts when asking for or taking the tower's notice failed: `{message}`. */
export const NOTICE_FAILED = 'tower.notice-failed'

/** The fact a worker logs in its own log to go home once its turn ends (`tower home <its callsign>`). */
const LEAVE = 'tower.leave'

/** The worker asked to go home and no turn of its main loop runs: its latest answer is folded, so it can go. */
export const leavesNow = (facts: Facts): boolean => facts.leaveAt !== undefined && facts.turnStartedAt === undefined

/** The fact the tower appends before a worker's prompt reaches a session through its composer (`submit`, `spawn` with `by`). */
export const PROMPTED_BY = 'tower.prompt'

/** The fact a spawn's model and effort are logged as, before the session starts: what it asked its runtime for. */
export const ASKED = 'tower.asked'

/** What a spawn asked its runtime for. */
export type Asked = { model?: string; effort?: string }

/** The fact the tower appends before a worker's keys reach a session (`keys` with `by`), once per burst. */
export const KEYED_BY = 'tower.keys'

/** The fact the tower appends before its kill reaches a running session, with `by` when a worker kills. */
export const KILLED_BY = 'tower.kill'

/** The signal the host ends a session with, node-pty's default for a kill. */
const SIGHUP = 1

/** What a session's end is read from: its exit and whether the tower logged its kill (`tower.kill`). */
type Ending = Pick<Facts, 'exitCode' | 'signal' | 'killedAt'>

/**
 * Whether a session was killed by a signal the tower didn't send (`pkill`, `kill <pid>`, `kill -9`). A kill the tower
 * logged is its own whatever the exit says: opencode exits 130 on every signal. Without that fact the exit tells:
 * Claude exits 128 plus the number of a signal it catches, 143 for SIGTERM, and the host logs one it didn't catch
 * (SIGKILL) as `signal`. The host's own kill is SIGHUP, read as 129 or signal 1. A crash on a signal (SIGSEGV, SIGABRT)
 * reads the same: the worker didn't end by its own or the tower's doing, and stays resumable.
 */
export const killedOutside = ({ exitCode, signal, killedAt }: Ending) =>
  killedAt === undefined && (signal !== undefined ? signal !== SIGHUP : exitCode !== undefined && exitCode > 128 && exitCode !== 128 + SIGHUP)

/**
 * Whether a session ended by the tower's `kill`, of a worker sent home or one ending itself: its logged `tower.kill`, or,
 * in a log from before every kill was logged, the host's SIGHUP, read as 129 or signal 1.
 */
export const killedByHost = ({ exitCode, signal, killedAt }: Ending) =>
  exitCode !== undefined && (killedAt !== undefined || (signal !== undefined ? signal === SIGHUP : exitCode === 128 + SIGHUP))

/** The fact the tower appends to a worker's log when it accepts a spawn as that worker's hire (`spawn` with `hire`): `{id}`, the hire. */
export const HIRED = 'tower.hire'

/** The board is pushed on every change: a few short lines per worker. */
const SAYS_KEPT = 3
const LINE_CHARS = 280

const clip = (text: string) => (text.length > LINE_CHARS ? `${sliceWhole(text, LINE_CHARS - 1)}…` : text)

/**
 * A runtime's cost is its conversation's running total: what a reading adds is its increase on the conversation's
 * previous reading. A conversation's first reading here adds all of it, unless it was resumed: then it carries what
 * was spent before. A reading can come before Claude names the session's first conversation: it is where that
 * conversation's total starts. A total lower than the one before it started again from zero. Once a runtime says what
 * each request cost (opencode), its readings add nothing: its charges are its spend, since its total can hold the
 * earlier sessions' spend at any reading, not only the first.
 */
const spent = (facts: Facts, usd: number): number => {
  if (facts.charges) return 0
  const conversation = facts.conversations.at(-1)
  if (!conversation) return 0
  const fresh = facts.costUsd === undefined || (facts.measured !== undefined && facts.measured !== conversation.id)
  if (fresh) return conversation.resumed ? 0 : usd
  return usd >= facts.costUsd! ? usd - facts.costUsd! : usd
}

/** Each limit's readings, a reading kept only where its percent or its window moved. */
export const limitsRead = (readings: Facts['limitReadings'], at: number, limits: RateLimit[]): Facts['limitReadings'] =>
  limits.reduce((next, { kind, percentUsed, resetsAt = '' }) => {
    const last = next[kind]?.at(-1)
    return last && last[1] === percentUsed && last[2] === resetsAt ? next : { ...next, [kind]: [...(next[kind] ?? []), [at, percentUsed, resetsAt]] }
  }, readings)

/** FNV-1a over the text's UTF-16 units: a message is matched to its delivery by it, and its text is never kept. */
export const digestOf = (text: string): number => {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return h >>> 0
}

/** Claude gives a subagent's hand-back a peer's origin: only a message from another Claude session is a peer's. */
const promptOrigin = (kind: string, text: string) => (kind === 'peer' && !delivered(text) ? 'hand-back' : kind)

/**
 * Percent of `model`'s context window a step's prompt filled, for a runtime that reports its models' windows: the
 * step's input, read from the cache or not, is the whole conversation sent.
 */
const contextOf = (models: RuntimeModel[] | undefined, model: string, { input, cacheRead, cacheWrite }: Tokens): number | undefined => {
  const window = models?.find((m) => m.id === model)?.context
  return window ? Math.round(((input + cacheRead + cacheWrite) / window) * 100) : undefined
}

const NO_TOKENS: Tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }

export const addTokens = (a: Tokens, b: Tokens): Tokens => ({
  input: a.input + b.input, output: a.output + b.output, cacheRead: a.cacheRead + b.cacheRead, cacheWrite: a.cacheWrite + b.cacheWrite,
})

type Spawn = Extract<Happening, { t: 'agent.spawned' }>

const spawned = ({ id, type, description, background, parent, model }: Spawn, at: number): SubagentRun => ({
  id, type, description, background, parent, model, startedAt: at, tokens: NO_TOKENS,
})

/** The run whose loop raised the event, changed by `change`; the runs as they were when none is that loop's. */
const runOf = (runs: SubagentRun[], id: unknown, change: (run: SubagentRun) => SubagentRun): SubagentRun[] =>
  runs.some((run) => run.id === id) ? runs.map((run) => (run.id === id ? change(run) : run)) : runs

/**
 * A message to a subagent whose turn ended resumes its loop, raising `agent.spawn` again with `resume` and the same
 * subagent: the run it resumes is open again. A run this log never saw start begins here.
 */
const runsSpawned = (runs: SubagentRun[], spawn: Spawn, at: number): SubagentRun[] =>
  runs.some((run) => run.id !== undefined && run.id === spawn.resumes)
    ? runOf(runs, spawn.resumes, (run) => ({ ...run, endedAt: undefined, ended: undefined }))
    : [...runs, spawned(spawn, at)]

/**
 * What a fold step reads of its session besides the event: when it started, how its runtime labels a tool call, and
 * what it does with a prompt typed while its turn runs.
 */
type Reading = { startedAt: number; label: ToolFormat['label']; midTurn: MidTurn | undefined }

const happeningFacts = (facts: Facts, t: number, { startedAt, label, midTurn }: Reading, happening: Happening): Facts => {
  const mainLoop = !('agent' in happening) || happening.agent === undefined
  const at = startedAt + t * 1000
  switch (happening.t) {
    case 'measured': {
      const { context, cost, rateLimits: limits } = happening
      const usd = cost && spent(facts, cost.usd)
      return {
        ...facts,
        context: context ?? facts.context,
        ...(cost && { costUsd: cost.usd, measured: facts.conversations.at(-1)?.id, spend: usd ? [...facts.spend, [at, usd]] : facts.spend }),
        rateLimits: limits.length ? { at, limits } : facts.rateLimits,
        limitReadings: limitsRead(facts.limitReadings, at, limits),
      }
    }
    case 'charged':
      return { ...facts, charges: true, spend: happening.usd ? [...facts.spend, [at, happening.usd]] : facts.spend }
    case 'prompt': {
      const kind = happening.origin
      const byWorker = facts.promptedBy !== undefined && USER_ORIGINS.has(kind)
      const origin = byWorker ? 'peer' : promptOrigin(kind, happening.text)
      const queued = waits(happening, midTurn, facts.state.status === 'working') ? [...facts.queued, { at, origin, text: happening.text, ...(happening.id !== undefined && { id: happening.id }) }] : facts.queued
      const prompted = { ...facts, prompts: [...facts.prompts, [at, origin] as [number, string]], queued, promptedBy: byWorker ? undefined : facts.promptedBy, leaveAt: USER_ORIGINS.has(origin) ? undefined : facts.leaveAt }
      if (USER_ORIGINS.has(origin)) delete prompted.userStopHolds
      return facts.stoppedAt === undefined || !USER_ORIGINS.has(origin)
        ? prompted
        : { ...prompted, waits: [...facts.waits, [at, t - facts.stoppedAt]], stoppedAt: undefined }
    }
    case 'command':
      return happening.origin === 'composer' ? { ...facts, commands: [...facts.commands, at] } : facts
    case 'turn.started':
      return mainLoop ? { ...facts, tool: undefined, says: [], error: undefined, turnStartedAt: t, stoppedAt: undefined } : facts
    case 'compaction.started':
      return mainLoop && happening.trigger === 'manual' ? { ...facts, error: undefined, turnStartedAt: undefined } : facts
    case 'tool.call':
      return mainLoop ? { ...facts, tool: label(happening.tool, happening.input) } : facts
    case 'claude.sent':
      return { ...facts, sent: [...facts.sent, [at, happening.to, digestOf(happening.text)]] }
    case 'claude.received': {
      const message = delivered(happening.text)
      return message ? { ...facts, received: [...facts.received, [at, digestOf(message.text)]] } : facts
    }
    case 'tool.failed':
      return { ...facts, failures: [...facts.failures, at] }
    case 'agent.spawned':
      return happening.deny ? facts : { ...facts, subagentRuns: runsSpawned(facts.subagentRuns, happening, at) }
    case 'turn.step': {
      const { answer, tokens } = happening
      const counted = tokens ? { ...facts, tokens: [...facts.tokens, [at, happening.model, tokens] as Facts['tokens'][number]] } : facts
      if (!mainLoop) {
        const step = tokens ?? NO_TOKENS
        return { ...counted, subagentRuns: runOf(facts.subagentRuns, happening.agent, (run) => ({ ...run, tokens: addTokens(run.tokens, step), endedAt: undefined, ended: undefined })) }
      }
      const context = tokens && contextOf(facts.models, happening.model, tokens)
      const stepped = { ...counted, model: happening.model, effort: happening.effort, steppedAt: at, ...(context !== undefined && { context }) }
      return answer?.trim() ? { ...stepped, says: [...facts.says, clip(answer.trim())].slice(-SAYS_KEPT) } : stepped
    }
    case 'said':
      return mainLoop && happening.text.trim() ? { ...facts, says: [...facts.says, clip(happening.text.trim())].slice(-SAYS_KEPT) } : facts
    case 'turn.ended':
      if (!mainLoop) return { ...facts, subagentRuns: runOf(facts.subagentRuns, happening.agent, (run) => ({ ...run, endedAt: at, ended: happening.reason })) }
      return facts.turnStartedAt === undefined
        ? { ...facts, says: [] }
        : { ...facts, says: [], turnSpans: [...facts.turnSpans, [startedAt + facts.turnStartedAt * 1000, t - facts.turnStartedAt]], turnStartedAt: undefined }
    case 'turn.stopped':
      return facts.state.status === 'idle' ? facts : { ...facts, turns: facts.turns + 1, stoppedAt: t }
    case 'turn.error':
      return mainLoop ? { ...facts, error: clip(happening.error.trim()) } : facts
    case 'runtime.release':
      return { ...facts, runtimeRelease: happening.version }
    case 'plugin.started':
      return { ...facts, plugin: 'started' }
    case 'plugin.expected':
      return facts.plugin ? facts : { ...facts, plugin: 'missing' }
    case 'runtime.models':
      return { ...facts, models: happening.models }
    case 'events.lost':
      return { ...facts, eventsLost: happening.error }
    case NAMED:
      return { ...facts, callsign: String(happening.callsign) }
    case 'tower.show': {
      const { kind, target, title, placedBy } = happening as unknown as Omit<Shown, 'at'>
      const firstAt = facts.shown.find((s) => s.target === target)?.firstAt ?? t
      return { ...facts, shown: [...facts.shown.filter((s) => s.target !== target), { kind, target, title, ...(placedBy && { placedBy }), at: t, firstAt }] }
    }
    case 'tower.keep': {
      const { project, collection, id } = happening as unknown as Omit<Kept, 'at' | 'conversation'>
      return { ...facts, kept: [...facts.kept, { project, collection, id, conversation: facts.conversations.at(-1)?.id, at: t }] }
    }
    case HIRED:
      return { ...facts, hired: [...facts.hired, String(happening.id)] }
    case PROMPTED_BY:
      return { ...facts, promptedBy: String(happening.by) }
    case ASKED: {
      const { model, effort } = happening as Asked
      return { ...facts, asked: { ...(model !== undefined && { model }), ...(effort !== undefined && { effort }) } }
    }
    case KEYED_BY:
      return { ...facts, keyedBy: [t, String(happening.by)] }
    case KILLED_BY:
      return { ...facts, killedAt: t, ...(happening.by !== undefined && { killedBy: String(happening.by) }) }
    case LEAVE:
      return { ...facts, leaveAt: t }
    case EXEMPT:
      return { ...facts, exempt: [...facts.exempt, { from: happening.from as Exemption['from'], by: String(happening.by) }] }
    case RESTRICTED:
      return facts.restricted.includes(String(happening.by)) ? facts : { ...facts, restricted: [...facts.restricted, String(happening.by)] }
    case STARTED_FROM:
      return { ...facts, startedFrom: { subject: String(happening.subject), ...(happening.modifiedAt !== undefined && { modifiedAt: Number(happening.modifiedAt) }) } }
    case REPORTS_TO:
      return {
        ...facts,
        reportsTo: {
          callsign: String(happening.callsign),
          session: String(happening.session),
          by: String(happening.by),
          ...(happening.stays === true && { stays: true as const }),
          ...(happening.movedBy !== undefined && { movedBy: String(happening.movedBy) }),
        },
      }
    default: {
      const fact = extensionFactOf(happening.t)
      if (!fact) return facts
      const { value, by } = happening as { value?: unknown; by?: unknown }
      return { ...facts, extensionFacts: [...facts.extensionFacts, by === undefined ? [at, fact.cap, fact.name, value] : [at, fact.cap, fact.name, value, String(by)]] }
    }
  }
}

/** A wake logged: outstanding until its runtime takes or refuses its notice. */
const wokeAfter = (facts: Facts, through: number, at: number): Facts => {
  const wake = (facts.wakes ?? 0) + 1
  return { ...facts, wokeThrough: Math.max(facts.wokeThrough ?? 0, through), wakes: wake, wokeAt: at, outstanding: { wake, through } }
}

/**
 * A notice taken or refused, for the outstanding wake it names: by its number, or, from a mod that posts none, by a
 * `through` at least the wake's.
 */
const noticedAfter = (facts: Facts, { through, wake, drop }: TowerFact, at: number): Facts => {
  const n = Number(through)
  const its = facts.outstanding !== undefined && (wake !== undefined ? Number(wake) === facts.outstanding.wake : n >= facts.outstanding.through)
  const noticed = { ...facts, noticedThrough: Math.max(facts.noticedThrough ?? 0, n), ...(its && { outstanding: undefined }) }
  return drop !== undefined ? { ...noticed, refusedThrough: Math.max(facts.refusedThrough ?? 0, n) } : { ...noticed, takenNoticedAt: at, takenThrough: Math.max(facts.takenThrough ?? 0, n) }
}

/**
 * Where a turn's end or a prompt leaves the notices: the main loop's turn ending settles the notices taken in it,
 * unless the user stopped it, which undoes them; a prompt uncovers the refused ones, as the runtime takes notices again.
 */
const settledAfter = (facts: Facts, event: NormalEvent): Facts => {
  if (event[1] !== 'e') return facts
  const happening = event[2]
  if (happening.t === 'prompt' && facts.refusedThrough !== undefined) return { ...facts, refusedThrough: undefined }
  if (happening.t !== 'turn.ended' || happening.agent !== undefined || facts.takenThrough === undefined) return facts
  const stoppedByUser = happening.reason === 'aborted' && facts.stoppedBy === 'user'
  const cleared = { ...facts, takenThrough: undefined, takenNoticedAt: undefined }
  return stoppedByUser ? cleared : { ...cleared, coveredThrough: Math.max(facts.coveredThrough ?? 0, facts.takenThrough), settledNoticedAt: facts.takenNoticedAt }
}

/** Who stopped the main loop's last turn (`Facts.stoppedBy`), read in the state before the event. */
const stoppedByAfter = (facts: Facts, event: NormalEvent): Facts['stoppedBy'] => {
  if (event[1] !== 'e') return facts.stoppedBy
  const happening = event[2]
  if (happening.t === 'turn.started' && happening.agent === undefined) return undefined
  if (happening.t !== 'turn.ended' || happening.agent !== undefined || happening.reason !== 'aborted') return facts.stoppedBy
  const asking = facts.state.calls?.some((c) => c.reviewed && c.agent === undefined)
  return happening.by === 'user' && !asking && !keyedInTurn(facts) ? 'user' : undefined
}

/** A worker typed keys into the main loop's running turn (`tower.keys`): an interrupt key may have been its. */
const keyedInTurn = ({ keyedBy, turnStartedAt }: Facts) => keyedBy !== undefined && turnStartedAt !== undefined && keyedBy[0] >= turnStartedAt

/** The main loop's current turn has called a tool or stepped: an Esc now leaves its prompt out of the composer. */
const streamed = (startedAt: number, { tool, steppedAt, turnStartedAt }: Facts) =>
  tool !== undefined || (steppedAt !== undefined && turnStartedAt !== undefined && steppedAt >= startedAt + turnStartedAt * 1000)

/**
 * A viewer can send dozens of wheel reports a second. When output or untyped input (mouse and focus reports,
 * replies to terminal queries) changes nothing, return the same facts so the tail skips scheduling a board update.
 */
const stepAfter = (reading: Reading, facts: Facts, event: NormalEvent): Facts => {
  const { startedAt } = reading
  if (event[1] === 'o') {
    const state = nextState(facts.state, event)
    return state === facts.state ? facts : { ...facts, state }
  }
  const next = {
    ...facts,
    state: nextState(facts.state, event),
    conversations: conversationsAfter(facts.conversations, event),
    heldSince: heldAfter(facts.heldSince, facts.state.status, streamed(startedAt, facts), event),
  }
  if ((next.state.asks?.length ?? 0) > (facts.state.asks?.length ?? 0)) next.asks = [...facts.asks, startedAt + event[0] * 1000]
  if (event[1] === 'i') {
    if (isTyped(event[2])) return { ...next, typedAt: event[0], typed: facts.typed + 1 }
    return next.state === facts.state && next.conversations === facts.conversations && next.heldSince === facts.heldSince ? facts : next
  }
  if (event[1] === 'x') return { ...next, hostStopped: event[2].hostStopped, exitCode: event[2].exitCode, signal: event[2].signal, exitedFrom: facts.state.status }
  if (event[1] !== 'e') return next
  if (event[2].t === LET_GO) return { ...next, letGoAt: event[0] }
  if (event[2].t === WAKE) return wokeAfter(next, Number(event[2].through), startedAt + event[0] * 1000)
  if (event[2].t === NOTICED) return noticedAfter(next, event[2], startedAt + event[0] * 1000)
  if (event[2].t === NOTICE_FAILED) return next
  const stoppedBy = stoppedByAfter(facts, event)
  const stopped = stoppedBy !== facts.stoppedBy && { stoppedBy, ...(stoppedBy === 'user' && { userStopHolds: true as const }) }
  const queued = queuedAfter(next.queued, event[2])
  return happeningFacts(settledAfter({ ...next, heardAt: event[0], queued, ...stopped }, event), event[0], reading, event[2])
}

const isLetGo = (event: LogEvent) => isTowerFact(event, LET_GO)

/** Whether `event` shows the runtime runs: output, or an event it raised, as the tower's own facts are logged before it starts. */
const runs = (event: LogEvent): boolean => event[1] === 'o' || (event[1] === 'h' && !event[2].hook_event_name.startsWith('tower.'))

/**
 * The step every fold of a log takes. An event the fold can't follow breaks the session where it stands: its facts
 * stay as they were before it, `broken` says why, and nothing after it is folded but the user letting it go, so one
 * bad line costs its own session and no other reader.
 */
export const factsAfter = (header: SessionHeader) => {
  const normalize = normalizerOf(header)
  const reading: Reading = { startedAt: header.startedAt, label: toolFormatOf(header).label, midTurn: midTurnOf(header) }
  return (facts: Facts, event: FoldEvent): Facts => {
    if ('unreadable' in event) return facts.broken ? facts : { ...facts, broken: event.unreadable }
    if (facts.broken) return isLetGo(event) ? { ...facts, letGoAt: event[0] } : facts
    try {
      return normalize(event).reduce((next, normal) => stepAfter(reading, next, normal), facts.ran || !runs(event) ? facts : { ...facts, ran: true })
    } catch (err) {
      return { ...facts, broken: { message: (err as Error).message, at: event[0], code: event[1] } }
    }
  }
}

export const factsOf = ({ header, events }: { header: SessionHeader; events: FoldEvent[] }): Facts => events.reduce(factsAfter(header), initialFacts(header))
