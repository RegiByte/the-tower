import { addedKeys, type AddedDefaults, type DroppedKey, type Keys } from '../shared/keymap.ts'
import { MAIN_CHECKOUT, floorOf, inProject, sessionDirs, projectDirs, worktreeName, worktreesConfig, hiringConfig, userName, openWithOf, configuredKeys, callsignsOf, commandNames, projectPreferredCommand, runtimeOf, isRuntime, configuredRuntimes, RUNTIMES, type Runtime, type CollectionItem, type Config, type FloorShelfEntry, type HiringConfig, type Project } from '../shared/model.ts'
import { launchOf } from '../shared/launch.ts'
import { openingLine } from '../shared/head.ts'
import { tagOf } from '../shared/tags.ts'
import { current } from '../shared/status-words.ts'
import { crewsOf, workerKeyOf } from '../shared/crews.ts'
import { USER } from '../messaging/keys.ts'
import { attentionKeys } from '../shared/waits.ts'
import { dismissedOf, seenTurns, snoozeStands, type Marks } from './marks.ts'
import { HOST_PROTOCOL, type HostLive } from '../shared/protocol.ts'
import { CLAUDE_EFFORTS, CLAUDE_LABEL, CLAUDE_MODELS, CLAUDE_TESTED, releaseRange, type TestedRange } from '../shared/claude.ts'
import { CODEX_LABEL, CODEX_TESTED, programOf } from '../shared/codex.ts'
import { OPENCODE_LABEL, OPENCODE_TESTED } from '../shared/opencode.ts'
import type { SessionHeader, SystemPaths } from '../shared/model.ts'
import { shellActivity, type Shell } from '../shared/terms.ts'
import { reportedModels, runtimeDefaults, type ModelChoice, type RuntimeDefaults } from './defaults.ts'
import { continuations, keptChains, lineage, namer, resumedBy, threads, type Chains, type SessionRef, type Thread } from './chains.ts'
import { accountsOf, commandLimits, type ExtraUsage, type LimitFacts, type LimitsFrom } from './rate-limits.ts'
import { killedByHost, killedOutside, type CrewEdge, type Exemption, type RateLimit, type Session, type Shown, type StartedFrom, type SubagentRun } from './facts.ts'
import type { Peer, Resource } from './resources.ts'
import type { Pressure } from './pressure.ts'
import { bucketStart, keptToday, nextBucket, type Today } from './stats.ts'
import { isOutcome, withLiveness, type Ask, type Status } from './status.ts'
import type { AskKind, MidTurn } from './events.ts'
import { boardAskOf, withFilesIn, type BoardAskCall } from './asks.ts'
import { askCallOf, composerOf, midTurnOf, runtimeMidTurn, toolFormatOf } from './normalize.ts'
import { awaitsResume, lifeOf, type Attention } from './life.ts'
import type { BlockedKind } from './blocked.ts'
import { prunable, type Prune } from './prunable.ts'
import { keptWholeLogs, oldLogs, oldScreens, oldStreams, unsplitLogs, type KeptWhole, type LogFile, type OldLog, type OldStream, type StreamMonth } from './retention.ts'
import {
  cardOffers,
  conversationOffers,
  floorOffers,
  isLive,
  resourceOffers,
  sendHomeActions,
  type CardAction,
  type ConversationAction,
  type FloorAction,
  type ResourceAction,
} from './verbs.ts'
import { HOOKS } from '../shared/api.ts'
import type { Adds, BoardAsk, Doors, ExtensionView } from '../shared/extensions.ts'
import { answeredOn, collectionItems, contributedTo, floorCollections, floorShelf, towerCollections, type ExtensionStores, type FloorCollectionType } from './stores.ts'
import { TOWER_WIDE } from '../shared/model.ts'
import { checkoutState, mainCheckouts, type CheckoutsRead, type CheckoutState, type MainCheckouts } from './checkouts.ts'
import { commonBases, cutBlocker, floorBranches, sharedDefault, floorWorktrees, projectReading, projectReads, projectRefs, readsSince, restoreOf, treeAt, type FirstRead, type FloorBranch, type FloorWorktree, type Occupant, type RepoRead } from './worktrees.ts'
import { jobsNow, recentJobs, type Job, type JobRecord } from './jobs.ts'
import type { HeldJob } from '../shared/jobs.ts'
import { sliceWhole } from '../shared/format.ts'

/** A board goes out whenever its text changes, so the keystrokes of someone typing have to read as one moment. */
const TYPED_GRAIN_MS = 5000
const typedGrain = (at: number) => at - (at % TYPED_GRAIN_MS)

/**
 * A working runtime is heard on every tool call and step, many times a second across a busy floor, and each move of a
 * card's `heardAt` is a new board every client redraws. So it moves at most once per grain, and once more at the end
 * of the grain it was last heard in, which keeps a reader of the last steps (`briefKey`) from waiting on the next event.
 */
const HEARD_GRAIN_MS = 5000

/**
 * `at`, when the runtime was last heard, as a card shows it at `now`: the start of its grain while that grain runs,
 * then its end.
 */
export const heardGrain = (at: number, now: number): number => {
  const start = heardGrainStart(at)
  const end = start === at ? at : start + HEARD_GRAIN_MS
  return Math.max(start, Math.min(end, heardGrainStart(now)))
}

/** The start of the `HEARD_GRAIN_MS` grain `at` falls in. */
export const heardGrainStart = (at: number): number => at - (at % HEARD_GRAIN_MS)

/**
 * When `board`, built at `now`, next moves on time alone through a card's `heardAt` (`heardGrain`): the end of the
 * current grain when a card was heard in it, else never.
 */
export const heardMovesAt = (board: Pick<Board, 'floors'>, now: number): number | undefined => {
  const start = heardGrainStart(now)
  return board.floors.some((f) => f.cards.some((c) => c.heardAt !== undefined && c.heardAt >= start)) ? start + HEARD_GRAIN_MS : undefined
}

/** Excerpts: the board goes to every viewer on every change; the full text is asked for per session. */
const EXCERPT_CHARS = 280

const excerpt = (text: string | undefined) => (text && text.length > EXCERPT_CHARS ? `${sliceWhole(text, EXCERPT_CHARS)}…` : text)

/** `promptBy`: the hirer whose prompt its latest is, while that is still the prompt the worker was hired on; else the prompt is the user's. */
export type CardConversation = Pick<Thread, 'id' | 'prompt' | 'answer' | 'resumes' | 'resumedBy'> & { promptBy?: string; startedAt: number; actions: ConversationAction[] }

/** A process a session left running: `orphan` when re-parented out of the host's tree. */
export type CardResource = {
  pid: number
  /** Its `pid` as a string, by which a card's resources are diffed one by one in the board's changes. @since 2.192 */
  id: string
  command: string
  ports: number[]
  orphan: boolean
  actions: ResourceAction[]
}

/** A thing a worker showed, with when (`at`, epoch ms) and the session that showed it. */
export type CardShown = Omit<Shown, 'at'> & { at: number; session: string }

/** A subagent the session started whose loop the tower follows (`SubagentRun` with an `id`), running while its loop is mid-turn in a live session. */
export type CardSubagent = SubagentRun & { id: string; running: boolean }

/**
 * Why a past worker can't be resumed where it ran: its cwd is no longer one of its floor's folders (`outside`: the
 * floor's dirs moved, or it left the config), or it is a worktree whose folder is gone and that a resume can't restore
 * (`gone`: `restoreOf` says why). @since 1.139 a gone worktree a resume restores is not `gone`.
 */
export type Unresumable = 'outside' | 'gone'

/** A worker as the board shows it: who it is, what it does now, and what can be done to it (`actions`). */
export type Card = {
  id: string
  callsign: string
  /**
   * Why its process never started the runtime, in words that name the command and the fix: it exited with an error
   * before printing anything or raising an event, as a command that isn't installed does. @since 2.3
   */
  startFailure?: string
  /**
   * Why the tower stopped hearing the runtime's events while its process ran on, in words that name the error, and the
   * fix while it still runs: its status, tool and answers stand where the events stopped. @since 2.4
   */
  eventsLost?: string
  /**
   * What its latest turn or compaction failed with, in its runtime's words, clipped to a line or two, while it stands
   * `failed`: absent for a runtime whose log doesn't say (Claude). A failed turn holds it whole (`Turn.error`). @since 2.83
   */
  failure?: string
  /** The Claude session name its peers message it by (`SendMessage`'s `to`), while its Claude runs. */
  peer?: string
  /** The runtime it runs, the key of its entry in `board.runtimes` (`runtimeOf`): any string, so a renderer reads past one it doesn't know. @since 2.0 */
  runtime: string
  project: string
  cwd: string
  /**
   * The worktree its cwd is, by name, the branch checked out there (none on a detached HEAD, or before git is read) and,
   * for a fork, the checkout it was forked from; `gone` once git, read since the session started, no longer lists it with
   * its folder in every repo of the project (`checkoutGone`).
   */
  worktree?: { name: string; branch?: string; from?: string; gone: boolean }
  /** The worker that hired this one (`tower hire`, or an extension's verb that hires); a worker started any other way has none. */
  hiredBy?: HiredBy
  /**
   * The worker a launch contributor put this one in the crew of at its spawn (`tower.reports-to`), and the capability
   * that did. @since 1.85
   */
  crew?: CrewEdge
  /**
   * What launch contributors exempted this worker from at its spawn (`tower.exempt`), each by its capability. @since 1.85
   */
  exempt?: Exemption[]
  /**
   * The subject its first prompt came from, by its key, with the version its text was read at: what the spawn said
   * (`startedFrom`), kept through resumes. The subject may have changed since, or be gone. @since 2.85
   */
  startedFrom?: StartedFrom
  /**
   * The opening line of its first prompt (`openingLine`): its launch prompt's, else the first the user gave its first
   * session. What its head says it is for while no extension titles it (`headOf`). @since 2.193
   */
  opening?: string
  /**
   * The card of the worker this one reports to, as it runs now (carried on through resumes): the worker of its `crew`
   * edge, else its hirer. Only a worker's current card reports; nobody's when it reports to none.
   */
  reportsTo?: string
  /** The checkout it works in: its worktree's name, or `main`. */
  checkout: string
  /** Where the work in its checkout stands: what its Changes are. */
  checkoutState: CheckoutState
  status: Status
  /** The screen a `blocked` worker shows: answered on its terminal. */
  blocked?: BlockedKind
  /** Its PTY is running: the screen is live and it takes keys. */
  live: boolean
  /**
   * Waiting on the user since `enteredAt`: held by a screen or a question, or an outcome nobody has typed to since,
   * unless that outcome is an answer its running hirer is to read (`waitsOn`).
   */
  waiting: boolean
  /**
   * It runs and asked to go home (`tower home` with its own callsign) with no prompt since: once its turn completes, the
   * tower runs its `send-home`. Its outcome waits on nobody; a screen or a question
   * still waits on the user, since the turn can't end until someone answers it.
   */
  leaving: boolean
  /** The worker whose prompt a hire's unread answer answers: its hirer as it runs now, while that runs. */
  waitsOn?: { id: string; callsign: string }
  attention: Attention
  /** Epoch ms the session entered `status`. */
  enteredAt: number
  /** Epoch ms someone last typed into the session, to the last `TYPED_GRAIN_MS`. */
  typedAt?: number
  /**
   * Epoch ms Claude last raised a hook or a mod event, to `HEARD_GRAIN_MS`: the start of the grain it was heard in, then
   * its end once that grain is over (`heardGrain`). @since 2.188 to the grain
   */
  heardAt?: number
  /** Working with no word from Claude for `STUCK_MS`: a hung tool, or a long build. */
  stuck: boolean
  /**
   * Its log holds an event the tower can't fold (`Facts.broken`): the error, the event's code and its time (epoch ms).
   * Its facts stand as they were before it and are never folded on, so it waits on no one and is never stuck; whether
   * it runs is the host's word, so it can still be driven and killed, or resumed once it no longer runs.
   */
  broken?: { message: string; code: string; at: number }
  /**
   * The prompts its runtime holds in its own queue while it runs, typed while its turn ran and not yet taken into it,
   * oldest first: when each was submitted (epoch ms), its text, cut to an excerpt, and `by` who sent it, the user or a
   * worker typing through the tower. Derived from the log; Claude Code's are inferred taken at the turn's next tool
   * result or turn start, as it logs no delivery. Absent when none waits. @since 2.192
   */
  queued?: { at: number; text: string; by: 'user' | 'worker' }[]
  startedAt: number
  context?: number
  costUsd?: number
  tool?: string
  /**
   * What it asks you while it waits on an answer (`needs_input`): the kind of its first ask, and how many questions a
   * question tool asks at once, when its call says. @since 2.90
   */
  asks?: { kind: AskKind; questions?: number }
  /** Claude is compacting the conversation, inside a turn or by `/compact`. */
  compacting: boolean
  /** What Claude told the user between tool calls in the current turn, oldest first. */
  says: string[]
  /** The subagents the session started, followed or not. */
  subagents: number
  /** The subagents the session started whose loops it follows, oldest first. */
  subagentRuns: CardSubagent[]
  /** The main loop's turns that ran to their Stop, across the sessions the worker ran as. */
  turns: number
  /** The sessions the worker ran as, oldest first, ending with this one. */
  lineage: LineageSession[]
  model?: string
  effort?: string
  /** The release of its runtime the session runs, once the runtime said. @since 2.0 */
  runtimeRelease?: string
  /** Its runtime's release is outside the range the tower is tested on (`board.runtimes[runtime].tested`). @since 2.0 */
  runtimeUntested: boolean
  /**
   * The tower's plugin in its runtime (the Claude mod) didn't load: the runtime raised its own events but none of the
   * plugin's, so the plugin's events (tool calls, turns, its release) are not logged and the card reads little of what
   * the worker does. A runtime refuses a plugin it can't read, as Claude refuses the mod below the tested range.
   * @since 2.195
   */
  pluginUnloaded: boolean
  /** What the session left running, each with the verb that ends it alone. */
  resources: CardResource[]
  /** What the worker showed the user across the sessions it ran as, oldest first; `at` in epoch ms, `session` the one that showed it. */
  shown: CardShown[]
  /** Ended while nobody meant it to end: the host stopped or died, or a signal from outside the tower killed it. */
  stranded: boolean
  /**
   * Ended by the tower's `kill`: sent home by the user or a worker, gone home by its own `tower home`, or a hire Tidy
   * ended. A worker that exited by itself or crashed was not, nor one the host stopped. @since 1.105
   */
  killed: boolean
  /**
   * Stranded mid-turn: it stopped or was lost while the main loop's turn ran (`isMidTurn`); a broken fold
   * doesn't know where the turn stood. Its `carry-on`
   * resumes it on a prompt telling Claude so (`CARRY_ON`).
   */
  cutOff: boolean
  /** When the user let it go, stranded (epoch ms): off duty, its conversation still resumable from the archive. */
  letGoAt?: number
  /** Not running, holding a conversation nobody resumed, which can't be resumed where it ran: why. */
  unresumable?: Unresumable
  /** The conversations Claude saved, in order: the last is the one a resume continues. */
  conversations: CardConversation[]
  /** The session that carries this worker on, holding its callsign and showings from then on. */
  continuedBy?: SessionRef
  /** Running, or stopped by the host or lost while its latest conversation waits to be resumed and can be, unless let go. */
  onDuty: boolean
  /** What can be done with it now, each verb with its call when it has one. */
  actions: CardAction[]
  /** Each extension's own part of it, by capability, as its card fold made it (decision `extensions`). @since 1.84 */
  x?: Record<string, unknown>
}

/** A session of a worker's lineage, and when it started (epoch ms). */
export type LineageSession = { id: string; startedAt: number }

/** A hirer: the session it hired from, its callsign, and the floor it works on, which a hire on another floor doesn't share. */
export type HiredBy = { session: string; callsign: string; project: string }

/** The worker that kept an item (`tower keep`), in the conversation it was in. An item made any other way has none. */
export type KeptBy = { session: string; callsign: string; conversation?: string }

/** An item of a floor's collection, as the board lists it. `tag`: what the item is called on screen and by workers (`tagOf`). */
export type FloorItem = Pick<CollectionItem, 'id' | 'size' | 'modifiedAt'> & {
  tag: string
  keptBy?: KeptBy
  /**
   * The capability of the extension that contributes it: read in place from its folder (`sources`), never written. A
   * write makes the user's copy, which shadows it. @since 2.13
   */
  from?: string
  /** On a user's item, the capability whose contributed item of its id it shadows: deleting it shows that one again. @since 2.13 */
  shadows?: string
  /** The part of the extension that declares its collection, as its item fold made it. @since 1.84 */
  x?: Record<string, unknown>
}

/**
 * One of a floor's collections, every project's and its own, with the files it holds in id order. `dir`: where they
 * are on disk, an item's file being `<dir>/<id>`. `description`: what it is for, as the config says. `by`: the
 * capability of the extension that declares it, on a floor where that extension is on; none when only the config
 * declares it there (decision `extensions`). `owner`: the capability that alone writes it, an extension's: the generic
 * writes are refused there. `doors`: how others list, read, create, edit and delete its items, as its extension declares
 * them, each a verb or read, or why the domain has none.
 */
export type FloorCollection = {
  id: string
  label: string
  description?: string
  /** @since 1.89 */
  by?: string
  owner?: string
  doors?: Doors
  /** Its items are listed in a renderer's palette, by title. @since 2.85 */
  palette?: true
  /** Where its tray sorts among the floor's, the lowest first, those with none after (`traysInOrder`). @since 2.85 */
  order?: number
  dir: string
  /** Where each contributing extension's items are, by capability: a contributed item's file is `<sources[from]>/<id>`. @since 2.13 */
  sources?: Record<string, string>
  items: FloorItem[]
}

/** One runtime the tower knows, as the board says it (`board.runtimes`). */
export type BoardRuntime = {
  /** What a renderer prints for the runtime instead of naming it, such as `Claude Code`. */
  label: string
  /** The model and effort it starts a new worker on when asked for neither, as its sessions showed them. */
  defaults: RuntimeDefaults
  /** The releases outside the tested range that its live workers run, each once. */
  untested: string[]
  /** The releases the tower is tested on, so a renderer can say the range. */
  tested: TestedRange
  /** Every command name of its config's `argv`, in write order; absent in single-command mode (`commandNames`). */
  commands?: string[]
  /** The statuses its workers can be in: one it leaves out is one the tower can't tell for its sessions. @since 2.3 */
  statuses: Status[]
  /**
   * The models it can start a worker on, each with the efforts it takes: Claude's as the tower declares them; opencode's
   * as its latest session reported them, none until one has run. @since 2.3
   */
  models: ModelChoice[]
  /** What the tower can't offer for its workers, so a renderer draws nothing rather than a blank. @since 2.3 */
  absent: RuntimeFeature[]
  /**
   * What its workers can do, each named only once a verb or a renderer branches on it. `midTurn`: what it does with a
   * prompt typed while a turn runs, `queue` (it waits for the turn's next step, `card.queued` listing it), `steer` (it
   * enters the running turn at once) or `none` (the composer takes none until the turn ends). @since 2.192
   */
  capabilities: { midTurn: MidTurn }
  /**
   * The config no longer runs it, and it is listed for the cards that ran it: drawn for them, never offered to start a
   * worker. @since 2.188
   */
  unconfigured?: true
}

/**
 * A feature a runtime's workers may lack: rate limits read, `watching` (a turn that wakes itself), messages between
 * workers, the callsign shown in its own TUI, slash commands seen in the log, and a model list that holds every model
 * it runs (`modelList`): without one, a model missing from `models` may still run, such as one the user defined, so a
 * form takes any id typed. Since 2.80: `failedTurns`, a turn that fails seen to end (without it the worker reads as
 * working until its next event); `commentary`, what the agent says between its tool calls, beside each turn's final
 * answer; `promptOrigin`, who sent a prompt; `subagents`, the subagents it runs; `askAnswers`, its asks answered by
 * keys (`ask/answer`).
 */
export type RuntimeFeature =
  | 'rateLimits' | 'watching' | 'peers' | 'callsignInTui' | 'slashCommands' | 'modelList'
  | 'failedTurns' | 'commentary' | 'promptOrigin' | 'subagents' | 'askAnswers'

/** A floor's part of one runtime (`floor.runtimes`). */
export type FloorRuntime = {
  /** The floor's resolved preferred command of the runtime's `argv`, by name; absent in single-command mode (`projectPreferredCommand`). */
  command?: string
}

/**
 * A project as a floor: its config, shelf included, its sessions' cards, its collections, and the tower's worktrees and
 * kept branches in its repos. `bases`: the origin branches a cut can name for every repo at once, in the hub's
 * order, `defaultBase` first when there is one; empty when a dir isn't a git repo with an origin, or when their default
 * branches differ and share no other (a cut unnamed still starts each repo from its own).
 */
export type Floor = Omit<Project, 'shelf' | 'collections' | 'worktrees' | 'hiring' | 'brief' | 'extensions' | 'capabilities' | 'runtimes'> & {
  id: string
  /** The config's shelf entries, then those the extensions on the floor contribute, each marked `from` its capability (since 2.13). */
  shelf?: FloorShelfEntry[]
  /** The floor's part of each runtime the tower knows, by the same ids as `board.runtimes`. @since 2.0 */
  runtimes: Record<string, FloorRuntime>
  /** The cards of its present (`onBoard`); the rest are its archive, read at `GET /archive/<project>`. */
  cards: Card[]
  /** How many cards its archive holds. */
  archived: number
  collections: FloorCollection[]
  worktrees: FloorWorktree[]
  branches: FloorBranch[]
  /** Its main checkouts as git reads them, once every dir of it is read: what a checkout's state is read from (`src/bridge/checkouts.ts`). @since 1.93 */
  main?: MainCheckouts
  /** Every dir of the floor reads as a git repo, so a checkout of it can be forked (`spawn`'s `cut.from`). @since 1.95 */
  git: boolean
  /**
   * Its dirs not yet read in full, so its worktrees, kept branches and main checkouts are not shown yet: each still being
   * read, or `failed` saying what git said at its last try, which is tried again. A cut is offered as soon as every dir's
   * refs are read, before its checkouts are. Absent once every dir was read. @since 2.1
   */
  reading?: { dir: string; failed?: string }[]
  /** When some directories have origin branches and others cannot cut, the first blocking directory and why. @since 2.183 */
  cutBlockedBy?: { dir: string; reason: 'not-git' | 'no-origin-branch' }
  bases: string[]
  /** Origin's default branch, when every dir has the same one: where a cut naming no base starts. Absent when they differ. @since 1.96 */
  defaultBase?: string
  /** What a cut's branch is named by default: this, then the worktree's name. */
  branchPrefix: string
  /** Whether a new worker starts in a worktree of its own unless told where, when the floor can cut one. */
  cutByDefault: boolean
  /** How far its workers hire workers through `tower hire`. */
  hiring: Required<HiringConfig>
  /** What its Tidy would do now, as its call applies it. */
  tidy: TidyPlan
  /**
   * Its archives whose split failed its check and that were kept whole (`keptWholeLogs`), each with why: nothing to
   * press, a sign that the split rule met a log it doesn't read. Absent when there are none. @since 2.194
   */
  keptWhole?: KeptWhole[]
  actions: FloorAction[]
  /** Each extension's own part of it, by capability, as its floor fold made it. @since 1.84 */
  x?: Record<string, unknown>
}

/**
 * A floor's Tidy, as listed: the removable worktrees and absorbed kept branches by name, the processes and workers to
 * end (`prunable`), and the logs to archive (`oldLogs`): the floor's sessions', and the closed months (`oldStreams`) of
 * the floor's own streams and of the system's, which every floor's Tidy lists, and the archives to split in two
 * (`unsplitLogs`) and whose screen recording to trim to its last frame (`oldScreens`). What extensions would tidy is in
 * `board.adds['floor:<project>'].tidy`.
 */
export type TidyPlan = {
  worktrees: string[]
  branches: string[]
  prune: Prune[]
  logs: OldLog[]
  streams: OldStream[]
  /** The floor's archives to split in two (`unsplitLogs`), each with its size on disk. @since 2.194 */
  splits: OldLog[]
  /**
   * The floor's archives whose screen recording to trim to its last frame (`oldScreens`, `retention.screenDays`),
   * each with its screen part's size on disk. @since 2.194
   */
  screens: OldLog[]
}

/**
 * Why a worker waits on you: `blocked` by a screen, `asks` a question, or holds an outcome nobody has typed to since,
 * `failed` or `done`.
 */
export type WaitReason = 'blocked' | 'asks' | 'failed' | 'done'

/**
 * A message pending for the user: `id`, `m<n>`, and `m` its number; `at`, when it was written (epoch ms); `author`, its
 * author's worker key (`w`, the user's or an extension's when none is a worker) and name; `text`, its first line, cut
 * at `MAIL_PREVIEW` characters: `messaging/thread` reads the whole. @since 2.194
 */
export type BoardMail = {
  id: string
  m: number
  at: number
  author: { w: string; name: string }
  text: string
  /** The home of its thread, where it was written: a channel, an inbox, a document, a subject's home (a checkout's review). @since 2.207 */
  home: string
}

/** How many characters of a pending message's first line the board carries. */
export const MAIL_PREVIEW = 160

/** A message pending for the user as messaging gives it: its number, when (epoch ms), its author's worker key, its first line, its thread's home. */
export type PendingMail = { m: number; at: number; w: string; text: string; home: string }

/** Each worker's pending messages counted by the home of their thread, by worker key, as messaging holds them. */
export type PendingCounts = Map<string, Record<string, number>>

/** `counts` of the workers whose cards the board holds. */
const workersPending = (counts: PendingCounts, cards: Card[]): Record<string, Record<string, number>> => {
  const held = new Set(cards.map(workerKeyOf))
  return Object.fromEntries([...counts].filter(([w]) => held.has(w)))
}

/**
 * `mail` as the board carries it, each author named: the user by the config, a worker by its latest card's callsign, an
 * extension (`x:<id>`) and a worker no card holds by their key.
 */
const boardMail = (mail: PendingMail[], cards: Card[], user: string): BoardMail[] => {
  const latest = new Map(cards.filter((c) => !c.continuedBy).map((c) => [workerKeyOf(c), c.callsign]))
  return mail.map(({ m, at, w, text, home }) => ({ id: `m${m}`, m, at, author: { w, name: w === USER ? user : (latest.get(w) ?? w) }, text, home }))
}

/**
 * One wait of one worker. `key` (`id@since`) names this wait alone: the worker's next wait has another, so a renderer
 * keys what it does about a wait (a notification, a dismissal, a visit) on it. `since`: epoch ms, the card's `enteredAt`.
 * `detail`: the screen that blocks it, or the tool it asks to run, when known. On an `asks` wait (@since 2.63), `ask`:
 * what it asks, and `call`: the tool call it asks about, read with `GET /conversations/<id>/tool/<call>`, absent when
 * the runtime named none; when it asks several at once, the first, which its screen shows. `asked` (@since 2.69): that
 * call as the ask about it, what the read's `ask` holds but what a permission writes, said by its lines; absent with
 * `call`, and for a question or plan tool whose input holds none. On a finished worker's (`Board.finished`), `unseen`:
 * the turns of it the user hasn't seen (@since 2.194).
 */
export type Wait = { id: string; key: string; reason: WaitReason; since: number; detail?: string; ask?: AskKind; call?: string; asked?: BoardAskCall; unseen?: number }

/** A finished worker's entry of `Board.finished`: a `done` wait, and the turns of it the user hasn't seen. @since 2.194 */
export type FinishedWait = Pick<Wait, 'id' | 'key' | 'reason' | 'since' | 'unseen'>

/**
 * A worker the user snoozed, as `Board.snoozed` holds it: `id`, its latest card; `at`, when it was snoozed (epoch ms);
 * `until`, when it wakes, none while it waits to need the user. @since 2.195
 */
export type SnoozedWorker = { id: string; at: number; until?: number }

/** A worker's first ask, with the call it asks about as the board carries it. */
type FirstAsk = Ask & { asked?: BoardAskCall }

/**
 * The renderer pages reading the board (`Board.viewers`): `active`, the viewer the user acted on last; `last`, by
 * renderer, the viewer of it the user acted on last, for what one renderer's page alone does (@since 1.129);
 * `selected`, by viewer, the session id of the worker it has selected, absent for a viewer with none (@since 1.172).
 */
export type Viewers = { active?: string; last?: Record<string, string>; selected?: Record<string, string> }

/**
 * A theme an extension offers a renderer, as the board shows it: `picked` on the one the config's
 * `renderers.<name>.theme` names (@since 2.39).
 */
export type BoardTheme = { id: string; title: string; extension: string; picked?: true }

/** One `argv` command's account limits, an entry of `board.limits`. @since 1.152 */
export type CommandLimits = {
  /** The `argv` command; absent in single-command mode. */
  command?: string
  rateLimits: RateLimit[]
  /** When they were read (epoch ms). */
  rateLimitsAt?: number
  /** Whose reading they are: a session's turn, or a probe's read. */
  rateLimitsFrom?: LimitsFrom
  /** The newest reading a turn of this command's sessions took. */
  turnLimits?: { at: number; limits: RateLimit[] }
  /** The account's extra usage, as the newest answer that had it said. */
  extraUsage?: ExtraUsage
}

/** The whole system as one value: the floors with their workers, what waits on the user, and what each can be asked to do. */
export type Board = {
  /** The person running the tower: `name` signs the notes renderers write for them (`user.name` in the config). */
  user: { name: string }
  /** Tower-wide context preference. Each floor carries its effective budget after overrides. */
  context?: Config['context']
  /** The config file's path: the system root, where the logs and collections are, is its directory. */
  config: string
  /** Every command's chords by id, the config's `keys` over the keymap's defaults (`keymap.ts`). */
  keys: Keys
  floors: Floor[]
  /**
   * The tower-wide collections, those of no one floor, kept under the collections root's `_tower/`: the verbs and
   * reads name their project `_tower`. @since 2.13
   */
  collections: FloorCollection[]
  /** Who waits on you, in the order to go to them: workers of the floors the board has, a floor taken out of the config taking its workers with it. */
  waiting: Wait[]
  /**
   * The keys of what the user dismissed that still stands on the board: waits, asks, stranded workers
   * (`attentionKeys`), from the user's marks (`marks/dismiss`), so every renderer on every device leaves out the same.
   * `attentionOf` of `/lib/cards.js` reads it. @since 2.194
   */
  dismissed: string[]
  /** The messages pending for the user in the tower's messaging, oldest first: they need the user. @since 2.194 */
  mail: BoardMail[]
  /**
   * The messages each worker on the board still has in the tower's messaging, counted by the home of their thread (a
   * channel's, an inbox's, a document's, a subject's key), by worker key (`workerKeyOf`): a worker with none is left
   * out, and so is the user, whose are `mail`. A card's badge for its mail at one home is that home's count, the same on
   * every renderer. @since 2.207
   */
  pending: Record<string, Record<string, number>>
  /**
   * The workers with an answer the user hasn't seen (`marks/seen`), nothing stuck: each in a standing `done` wait, keyed
   * as that wait, or gone home within `finishedDays`, nobody's hire, with what it said after the user's first mark,
   * keyed `<id>@<turns>` (`finishedOf`). Each a `done` wait, its `unseen` the turns the user hasn't seen; its card is on the board while it stands. What
   * the user dismissed is left out. `waitsOnYouOf` of `/lib/cards.js` reads it. @since 2.194
   */
  finished: FinishedWait[]
  /**
   * The workers the user snoozed (`marks/snooze`) whose snooze stands as the board is built, in the board's order: their
   * answers stay out of what waits on the user until `until`, or for good without one; with `until`, so do a question,
   * a screen, a failure or a stranding of theirs that began by `at`. What holds them after `at` is heeded as ever
   * (`snoozedKeys` of `/lib/cards.js`). `marks/wake` ends one early. @since 2.195
   */
  snoozed: SnoozedWorker[]
  /** How many days after a worker went home its unseen answer stays finished: the config's `retention.finishedDays`, `FINISHED_DAYS` when left out. @since 2.194 */
  finishedDays: number
  /**
   * The view a file of each media type opens in, by its exact type, as the user picked it: the config's `openWith`, `{}`
   * when it names none. `pickView` of `/lib/layout.js` tries it first in every region of every renderer, where the region
   * offers that view and it accepts the type; else it picks as it would with none. "Open with…" in a document's menu
   * writes it. @since 2.%NEXT:tower%
   */
  openWith: Record<string, string>
  /**
   * The latest change to any archived card (epoch ms; 0 with none archived): a renderer holding a floor's archive reads
   * it again when this or the floor's `archived` moves.
   */
  archiveAt: number
  /** One entry per `argv` command, in its order, the default command's first; the only one in single-command mode. @since 1.152 */
  limits: CommandLimits[]
  /** Every extension the tower found, bundled first, then by id, as it stands: started, or why not (decision `extensions`). */
  extensions: ExtensionView[]
  /**
   * The renderer pages reading the board, as the tower last heard from them: `active`, the viewer the user acted on
   * last among those whose board stream is open (`viewer/active`), none while no open one has said so; `last`, the same
   * for each renderer whose pages named it on their stream. @since 1.129. `selected`, by viewer, the worker each has
   * selected (`viewer/selected`), a viewer with none left out: the tower page's selected worker is
   * `selected[last.page]`. @since 1.172
   */
  viewers: Viewers
  /**
   * Each renderer's themes, by name, as the URLs its pages import them from in order: the offered theme the config's
   * `renderers.<name>.theme` names, then the config's `renderers.<name>.themes`. A page follows a change of them live.
   * @since 2.30; since 2.34 an extension's theme is in it only while the config names it.
   */
  themes: Record<string, string[]>
  /**
   * The themes the accepted extensions offer each renderer, by name: `id` (`<provides>/<name>`) is what the config's
   * `renderers.<name>.theme` takes, `title` what a picker calls it, `extension` the id of the extension offering it,
   * `picked` set on the one the config names, none when it names none: the tower's theme. @since 2.34
   */
  offeredThemes: Record<string, BoardTheme[]>
  /**
   * A stamp of what `GET /renderers` answers from: the config's `renderer` and `renderers` (each one's `layout`
   * included) and what the accepted extensions contribute. It moves when any of them changes, so a page that read
   * `/renderers` reads it again then: the config's layout for it and that layout's problems reach it live.
   * @since 2.188
   */
  renderersAt: string
  /**
   * What extensions' folds added to each subject, and the core's badge on a floor where a stage of its hooks has no
   * answer (cap `tower`, since 1.107), by its key (`card:<id>`, `floor:<project>`, `board`,
   * `conversation:<id>`, `item.<collection>:<project>/<id>`, `<cap>.<kind>:<key>`), each tagged with its capability:
   * `rankedActions` and `badgesOf` of `/lib/layout.js` draw them beside the core's. @since 1.84
   */
  adds: Record<string, Adds>
  /** What extensions' folds ask of the user, oldest first: in the attention order beside `waiting`. @since 1.84 */
  asks: BoardAsk[]
  /**
   * The machine while it is short of memory or disk, absent while it isn't, so an ordinary day costs no bytes: `tight`
   * or `severe`, `why` (the kernel's memory pressure level, or a volume the tower writes to running out of room, `disk`
   * naming it), `since` the episode's start (a notice dismissed for it stays dismissed until the next), and `heaviest`,
   * the three sessions using the most memory, their megabytes rounded to 100. It changes when the level does, or when
   * the heaviest, their rounded megabytes or a short volume's free gigabytes change; CPU never raises it. The numbers are `GET /machine`'s.
   * @since 2.198
   */
  machine?: Pressure
  /** Each extension's own part of the board, by capability, as its board fold made it. @since 1.84 */
  x?: Record<string, unknown>
  /** Today so far, every project's: it moves with the facts the board moves with, so it is as of the last change. */
  today: Today
  hostUp: boolean
  /** The running host speaks another protocol than its clients: it predates their code, until it is restarted. */
  hostOutdated: boolean
  /** Every runtime the tower knows, by id: what a renderer draws for one instead of naming it. @since 2.0 */
  runtimes: Record<string, BoardRuntime>
  shells: (Shell & { activity: string })[]
  termsUp: boolean
  /**
   * Every owner's jobs (`src/jobs`) running now or over within the last day, newest first; `GET /jobs` has them all. A
   * job whose end was never logged reads `lost` while the jobs daemon doesn't hold it, every such job while it doesn't
   * run. @since 1.149
   */
  jobs: Job[]
  /** Whether the jobs daemon answers: while it doesn't, no job runs and every job without an end reads `lost`. @since 1.149 */
  jobsUp: boolean
}

const REASON_OF: Partial<Record<Status, WaitReason>> = { blocked: 'blocked', needs_input: 'asks', failed: 'failed', done: 'done' }

/** Nothing happens behind a screen or a question until you answer, so those come first, then failures, then answers. */
const REASON_RANK: WaitReason[] = ['blocked', 'asks', 'failed', 'done']

const waitOf = (c: Card, ask: FirstAsk | undefined): Wait => {
  const reason = REASON_OF[c.status]!
  const detail = reason === 'blocked' ? c.blocked : reason === 'asks' ? c.tool : undefined
  return {
    id: c.id, key: `${c.id}@${c.enteredAt}`, reason, since: c.enteredAt, ...(detail && { detail }),
    ...(reason === 'asks' && ask && { ask: ask.kind, ...(ask.call !== undefined && { call: ask.call }), ...(ask.asked && { asked: ask.asked }) }),
  }
}

/**
 * A session's first ask, with the call it asks about read as the ask about it from the input it was called with, while
 * the call is in flight: the files it edits resolved against the folder its runtime names (`withFilesIn`).
 */
export const firstAskOf = ({ header, facts: { state } }: Session): FirstAsk | undefined => {
  const ask = state.asks?.[0]
  const call = ask?.call !== undefined ? state.calls?.find((c) => c.call === ask.call) : undefined
  const read = call && askCallOf(header, call.tool, call.input)
  const asked = read && call.folder !== undefined ? withFilesIn(read, call.folder) : read
  return ask && (asked ? { ...ask, asked: boardAskOf(asked) } : ask)
}

/** The call a session's first ask is about, as a card words a call: the loop may have called others since. */
const askedLabel = ({ header, facts: { state } }: Session): string | undefined => {
  const call = state.asks?.[0]?.call
  const asked = call === undefined ? undefined : state.calls?.find((c) => c.call === call)
  return asked && toolFormatOf(header).label(asked.tool, asked.input)
}

/** A session's first ask as its card says it. */
const asksOfCard = (session: Session): Pick<Card, 'asks'> | undefined => {
  const ask = firstAskOf(session)
  return ask && { asks: { kind: ask.kind, ...(ask.asked?.t === 'question' && { questions: ask.asked.questions.length }) } }
}

/** Each session's first ask, by its id. */
const asksOf = (sessions: Session[]) => {
  const asks = new Map(sessions.flatMap((s) => { const ask = firstAskOf(s); return ask ? [[s.header.id, ask] as const] : [] }))
  return (id: string) => asks.get(id)
}

/** The waits in the order to go to them: by reason, then whoever has waited longest. `askOf`: a worker's first ask. */
export const waitingOrder = (cards: Card[], askOf: (id: string) => FirstAsk | undefined): Wait[] =>
  cards
    .filter((c) => c.waiting)
    .map((c) => waitOf(c, askOf(c.id)))
    .sort((a, b) => REASON_RANK.indexOf(a.reason) - REASON_RANK.indexOf(b.reason) || a.since - b.since)

/** How many days after a worker went home its unseen answer stays finished, when the config leaves `retention.finishedDays` out. */
export const FINISHED_DAYS = 3

const DAY_MS = 86_400_000

/** The day a worker gone home must have gone home after to still be finished at `now` (epoch ms). */
export const finishedFrom = (config: Config, now: number) => now - (config.retention?.finishedDays ?? FINISHED_DAYS) * DAY_MS

/** The workers of `cards` whose snooze in `marks` stands at `now`, each by its latest card. */
export const snoozedOf = (cards: Card[], marks: Marks, now: number): SnoozedWorker[] =>
  cards.flatMap((c) => {
    const snooze = c.continuedBy ? undefined : marks.snoozed[workerKeyOf(c)]
    return snooze && snoozeStands(snooze, now) ? [{ id: c.id, ...snooze }] : []
  })

/** When `board`'s first snooze with a time ends, when one does: the board moves then on time alone. */
export const snoozeEndsAt = (board: Pick<Board, 'snoozed'>): number | undefined => {
  const untils = board.snoozed.flatMap((s) => (s.until === undefined ? [] : [s.until]))
  return untils.length ? Math.min(...untils) : undefined
}

/** The key of the answer up to its `turns` of a finished worker gone home: its next answer is another, so news again. */
export const finishedKey = (id: string, turns: number) => `${id}@${turns}`

/**
 * The workers of `cards` with turns the user hasn't seen (`marks.seen`) and no wait of `waiting` that holds them: each
 * in a standing `done` wait, in the board's order, then each gone home (neither live nor on duty) at or after `from`
 * (epoch ms) that was heard at or after the marks' first fact, newest first, if nobody hired it: a hire reports to its
 * hirer, so only a worker the user started keeps its last answer for them. What a gone worker said before the user's
 * first mark is no news, so a tower whose marks are new shows none of its history as finished. What the user dismissed
 * is left out, so its card leaves the board with it. A worker is its latest card, the one no session carries on.
 */
export const finishedOf = (cards: Card[], waiting: Wait[], marks: Marks, from: number): FinishedWait[] => {
  const done = new Map(waiting.filter((w) => w.reason === 'done').map((w) => [w.id, w]))
  const held = new Set(waiting.filter((w) => w.reason !== 'done').map((w) => w.id))
  const unseenOf = (c: Card) => c.turns - seenTurns(marks, workerKeyOf(c))
  const latest = cards.filter((c) => !c.continuedBy && !held.has(c.id) && unseenOf(c) > 0)
  const entry = (c: Card, key: string, since: number): FinishedWait => ({ id: c.id, key, reason: 'done', since, unseen: unseenOf(c) })
  const standing = latest.flatMap((c) => {
    const w = done.get(c.id)
    return w ? [entry(c, w.key, w.since)] : []
  })
  const since = marks.since
  const gone = since === undefined ? [] : latest.filter((c) => !c.live && !c.onDuty && !c.hiredBy && (c.letGoAt ?? c.enteredAt) >= from && (c.heardAt ?? -Infinity) >= since)
  const order = new Map(waiting.map((w, i) => [w.id, i]))
  return [
    ...standing.sort((a, b) => order.get(a.id)! - order.get(b.id)!),
    ...gone.map((c) => entry(c, finishedKey(c.id, c.turns), c.heardAt!)).sort((a, b) => b.since - a.since),
  ].filter((w) => !Object.hasOwn(marks.dismissed, w.key))
}

/** Showing a target again, in any session of the worker, moves it last. */
const shownBy = (worker: Session[]): CardShown[] =>
  worker
    .flatMap(({ header, facts }) => facts.shown.map(({ firstAt, ...s }) => ({ ...s, at: header.startedAt + s.at * 1000, session: header.id })))
    .filter((s, i, all) => !all.slice(i + 1).some((later) => later.target === s.target))

/**
 * Whether the worktree `cwd` is in is gone, by what git reads of the floor's worktrees (`reads`, `undefined` until every
 * dir of it was read once, when nothing is gone yet). A project dir is taken to exist; a worktree, while git lists it
 * with its folder in every repo of the project, as a resume or a fork needs them all.
 */
const checkoutGone = (project: Project, cwd: string, reads: RepoRead[] | undefined): boolean =>
  worktreeName(project, cwd) !== undefined && reads !== undefined && !sessionDirs(project, cwd).every((dir) => treeAt(reads, dir)?.present)

/**
 * Why a session in `cwd` can't be resumed there, by the config and what git reads of the floor's worktrees: a gone
 * worktree is resumed once it is restored (`restoreOf`), so only one that can't be is `gone`.
 */
export const unresumableAt = (project: Project | undefined, cwd: string, reads: RepoRead[] | undefined): Unresumable | undefined => {
  if (project === undefined || !inProject(project, cwd)) return 'outside'
  return checkoutGone(project, cwd, reads) && restoreOf(reads!, worktreeName(project, cwd)!).t === 'none' ? 'gone' : undefined
}

/** `projectRead`: the reads of the project's dirs, `undefined` until each was read once since the session started. */
const cardWorktree = (project: Project | undefined, cwd: string, reads: RepoRead[], projectRead: RepoRead[] | undefined): Card['worktree'] => {
  const name = project && worktreeName(project, cwd)
  const tree = treeAt(reads, cwd)
  return name === undefined ? undefined : { name, branch: tree?.branch, from: tree?.from, gone: checkoutGone(project!, cwd, projectRead) }
}

/** What a runtime does with a prompt typed while its turn runs, when its card offers `follow-up` then. */
const TAKES_MID_TURN: ReadonlySet<MidTurn | undefined> = new Set(['queue', 'steer'])

const EVERY_STATUS: Status[] = ['booting', 'blocked', 'idle', 'working', 'needs_input', 'watching', 'done', 'failed', 'exited', 'lost']

/**
 * What the tower declares of each runtime it knows: the name a renderer prints, the releases it is tested on, the
 * statuses and features its sessions show, and the models when the runtime reports none. opencode has no screen that
 * blocks before its prompt and nothing that wakes a turn by itself.
 */
const DECLARED: Record<Runtime, Pick<BoardRuntime, 'label' | 'tested' | 'statuses' | 'absent'> & { models?: ModelChoice[] }> = {
  claude: { label: CLAUDE_LABEL, tested: CLAUDE_TESTED, statuses: EVERY_STATUS, absent: [], models: CLAUDE_MODELS.map((id) => ({ id, efforts: CLAUDE_EFFORTS })) },
  opencode: {
    label: OPENCODE_LABEL, tested: OPENCODE_TESTED,
    statuses: EVERY_STATUS.filter((s) => s !== 'blocked' && s !== 'watching'),
    absent: ['rateLimits', 'watching', 'peers', 'slashCommands', 'modelList'],
  },
  codex: {
    label: CODEX_LABEL, tested: CODEX_TESTED,
    statuses: EVERY_STATUS.filter((s) => s !== 'watching'),
    absent: ['rateLimits', 'watching', 'peers', 'callsignInTui', 'slashCommands', 'modelList', 'commentary', 'promptOrigin', 'subagents'],
  },
}

/** The session's process exited with an error, by itself, before its runtime printed anything or raised an event. */
const startFailed = (facts: Session['facts']): boolean =>
  facts.ran === undefined && facts.exitCode !== undefined && facts.exitCode !== 0 && facts.signal === undefined && !facts.hostStopped && facts.killedAt === undefined

/** `error`'s first line: the rest is its stack. A session still running is told how to be heard again. */
const eventsLost = (label: string, error: string, live: boolean): string =>
  `The tower stopped hearing ${label}'s events (${error.split('\n')[0]}): its status stands where they stopped.${live ? ' Kill it and resume its conversation to hear it again.' : ''}`

const startFailure = (header: SessionHeader, label: string, exitCode: number): string =>
  `${programOf(header)} exited with code ${exitCode} before ${label} started: is it installed, and does the config's argv name it? \`tower doctor\` checks.`

/** A release of `runtime` outside its tested range; a runtime the tower doesn't know has none it is tested on to compare. */
const untested = (runtime: string, release: string | undefined): boolean =>
  release !== undefined && isRuntime(runtime) && releaseRange(DECLARED[runtime].tested, release) !== 'tested'

/** What the board says of `runtime` from what the tower declares and its sessions showed, whether the config runs it or not. */
const runtimeOfSessions = (runtime: Runtime, sessions: Session[], cards: Card[]): BoardRuntime => ({
  capabilities: { midTurn: runtimeMidTurn(runtime) },
  ...DECLARED[runtime],
  models: DECLARED[runtime].models ?? reportedModels(sessions, runtime),
  defaults: runtimeDefaults(sessions, runtime),
  untested: [...new Set(cards.filter((c) => c.live && c.runtime === runtime && c.runtimeUntested).map((c) => c.runtimeRelease!))],
})

/** A runtime the config runs: with its config's command names. */
const boardRuntime = (config: Config, runtime: Runtime, sessions: Session[], cards: Card[]): BoardRuntime => ({
  ...runtimeOfSessions(runtime, sessions, cards),
  ...(commandNames(config, runtime) !== undefined && { commands: commandNames(config, runtime) }),
})

/**
 * Every runtime the config runs, then every other the tower knows that a session ran, marked `unconfigured`: a card
 * keeps the runtime it ran on after the config drops it, and whatever draws the card reads its runtime here. Read from
 * the sessions, every one, so a board cut from the cards that can be on it says the same as one from every card.
 */
const boardRuntimes = (config: Config, sessions: Session[], cards: Card[]): Record<string, BoardRuntime> => {
  const configured = configuredRuntimes(config)
  const ran = RUNTIMES.filter((r) => !configured.includes(r) && sessions.some((s) => runtimeOf(s.header) === r))
  return Object.fromEntries([
    ...configured.map((r) => [r, boardRuntime(config, r, sessions, cards)]),
    ...ran.map((r) => [r, { ...runtimeOfSessions(r, sessions, cards), unconfigured: true }]),
  ])
}

/** A floor's entry for `runtime`. */
const floorRuntime = (config: Config, projectId: string, runtime: Runtime): FloorRuntime => {
  const command = projectPreferredCommand(config, projectId, runtime)
  return command === undefined ? {} : { command }
}

const card = (
  session: Session,
  chains: Chains,
  continued: Map<Session, Session>,
  { successorOf, resourcesOf, peerOf }: SessionLookups,
  liveIds: Set<string>,
  worktree: Card['worktree'],
  unresumableHere: Unresumable | undefined,
  hirers: Map<string, HiredBy>,
  now: number,
  nameOf: (s: Session) => string,
): Unplaced => {
  const { header, facts } = session
  const runtime = runtimeOf(header)
  const worker = lineage(session, (s) => continued.get(s))
  const callsign = nameOf(session)
  const launch = launchOf(worker[0].header.argv).prompt
  const opening = openingLine(launch) ?? worker[0].facts.conversations.find((c) => c.opening)?.opening
  const exempt = worker[0].facts.exempt
  const hiredBy = hirers.get(worker[0].header.id)
  const checkout = worktree?.name ?? MAIN_CHECKOUT
  const state = withLiveness(facts.state, header.id, liveIds)
  const held = threads(session, chains, nameOf)
  const typedAt = facts.typedAt === undefined ? undefined : header.startedAt + facts.typedAt * 1000
  const heardAt = facts.heardAt === undefined ? undefined : header.startedAt + facts.heardAt * 1000
  const enteredAt = header.startedAt + state.since * 1000
  const life = lifeOf(
    {
      state: { ...state, since: enteredAt },
      endedFrom: facts.exitedFrom ?? facts.state.status,
      hostStopped: facts.hostStopped === true,
      killedOutside: killedOutside(facts),
      killedByHost: killedByHost(facts),
      broken: facts.broken !== undefined,
      typedAt,
      heardAt,
      leaveAsked: facts.leaveAt !== undefined,
      letGoAt: facts.letGoAt === undefined ? undefined : header.startedAt + facts.letGoAt * 1000,
      unresumableHere,
      conversations: held,
    },
    now,
  )
  const conversations = held.map(({ id, at, prompt, answer, resumes, resumedBy }) => ({
    id,
    startedAt: header.startedAt + at * 1000,
    prompt: excerpt(prompt),
    promptBy: hiredBy && prompt !== undefined && prompt === launch ? hiredBy.callsign : undefined,
    answer: excerpt(answer),
    resumes,
    resumedBy,
    ...conversationOffers(header.id, id, life.live, !life.unresumable, resumedBy),
  }))
  const shown = shownBy(worker)
  const continuedBy = successorOf(session)?.header.id
  const resources = resourcesOf(header.id).map(({ pid, command, ports, orphan }) => ({ pid, id: String(pid), command, ports, orphan, ...resourceOffers(header.id, pid) }))
  return {
    id: header.id,
    callsign,
    ...(startFailed(facts) && { startFailure: startFailure(header, isRuntime(runtime) ? DECLARED[runtime].label : runtime, facts.exitCode!) }),
    ...(facts.eventsLost !== undefined && { eventsLost: eventsLost(isRuntime(runtime) ? DECLARED[runtime].label : runtime, facts.eventsLost, life.live) }),
    ...(life.status === 'failed' && facts.error !== undefined && { failure: facts.error }),
    peer: peerOf(header.id),
    runtime,
    project: header.project,
    cwd: header.cwd,
    worktree,
    hiredBy,
    crew: worker.findLast((s) => s.facts.reportsTo)?.facts.reportsTo,
    ...(exempt.length && { exempt }),
    ...(worker[0].facts.startedFrom && { startedFrom: worker[0].facts.startedFrom }),
    ...(opening !== undefined && { opening }),
    checkout,
    ...life,
    enteredAt,
    typedAt: typedAt === undefined ? undefined : typedGrain(typedAt),
    heardAt: heardAt === undefined ? undefined : heardGrain(heardAt, now),
    broken: facts.broken && { ...facts.broken, at: header.startedAt + facts.broken.at * 1000 },
    startedAt: header.startedAt,
    context: facts.context,
    costUsd: facts.costUsd,
    ...(life.live && facts.queued.length && { queued: facts.queued.map(({ at, text, origin }) => ({ at, text: excerpt(text)!, by: origin === 'composer' ? ('user' as const) : ('worker' as const) })) }),
    tool: askedLabel(session) ?? facts.tool,
    ...(life.status === 'needs_input' && asksOfCard(session)),
    says: facts.says,
    subagents: facts.subagentRuns.length,
    subagentRuns: facts.subagentRuns.filter((run): run is SubagentRun & { id: string } => run.id !== undefined).map((run) => ({ ...run, running: life.live && run.endedAt === undefined })),
    turns: worker.reduce((sum, s) => sum + s.facts.turns, 0),
    lineage: worker.map((s) => ({ id: s.header.id, startedAt: s.header.startedAt })),
    model: facts.model,
    effort: facts.effort,
    runtimeRelease: facts.runtimeRelease,
    runtimeUntested: untested(runtime, facts.runtimeRelease),
    pluginUnloaded: facts.plugin === 'missing',
    resources,
    shown,
    conversations,
    continuedBy: continuedBy === undefined ? undefined : { id: continuedBy, callsign },
    ...cardOffers(header.id, life.status, composerOf(header) !== undefined, TAKES_MID_TURN.has(midTurnOf(header)), !life.unresumable, conversations, resources.length, awaitsResume(life), life.cutOff, !facts.broken),
  }
}

/** A card before the worktrees are read for who is in them: what its checkouts' states are folded from. */
type Unplaced = Omit<Card, 'checkoutState'>

/** Only declared collections reach the board: a directory nobody declared is not one. */
const itemKey = (project: string, collection: string, id: string) => `${project}/${collection}/${id}`

const keepers = (sessions: Session[], nameOf: (s: Session) => string): Map<string, KeptBy> =>
  new Map(
    sessions.flatMap((session) =>
      session.facts.kept.map((k) => [itemKey(k.project, k.collection, k.id), { session: session.header.id, callsign: nameOf(session), conversation: k.conversation }] as const),
    ),
  )

/** A session's card as it runs now: the card of the session that carries it on, through every resume. `byId`: cards by session, or a lookup of one. */
export const carriedOn = <C extends { continuedBy?: { id: string } }>(byId: Pick<Map<string, C>, 'get'>, id: string): C | undefined => {
  const c = byId.get(id)
  return c?.continuedBy ? carriedOn(byId, c.continuedBy.id) : c
}

/**
 * An answer is read by whoever asked: a hire's, to its hirer's prompt, by the hirer while it runs, or by its lead once
 * `crew/move` moved it under another worker. A screen, a question or a failure still waits on the user, as does the
 * answer to a prompt the user gave.
 */
const answerWait = (c: Card, hirer: Card | undefined): Pick<Card, 'waiting' | 'waitsOn'> | undefined =>
  c.waiting && c.status === 'done' && current(c)?.promptBy && hirer?.live ? { waiting: false, waitsOn: { id: hirer.id, callsign: hirer.callsign } } : undefined

/** Each worker's current card with whom it reports to and whom its answer waits on. */
export const withReports = (cards: Card[]): Card[] => {
  const byId = new Map(cards.map((c) => [c.id, c]))
  return cards.map((c) => {
    if (c.continuedBy) return c
    const hirer = c.hiredBy && carriedOn(byId, c.hiredBy.session)
    if (c.crew) {
      const lead = carriedOn(byId, c.crew.session)
      return { ...c, ...(lead && { reportsTo: lead.id }), ...answerWait(c, c.crew.movedBy === undefined ? hirer : lead) }
    }
    return { ...c, ...(hirer && { reportsTo: hirer.id }), ...answerWait(c, hirer) }
  })
}

/** Each worker's current card with whom it reports to and whom its answer waits on, and the floor's `send-home` on it. */
const withCrews = (cards: Card[]): Card[] => {
  const reporting = withReports(cards)
  const crew = crewsOf(reporting)
  const byId = new Map(reporting.map((c) => [c.id, c]))
  return reporting.map((c) => {
    const home = sendHomeActions([c, ...crew(c)], crew, c.reportsTo === undefined ? undefined : byId.get(c.reportsTo))
    return home.length ? { ...c, actions: [...c.actions, ...home] } : c
  })
}

/** Each hired session, by id, with the worker that hired it. */
const hirersOf = (sessions: Session[], nameOf: (s: Session) => string): Map<string, HiredBy> =>
  new Map(sessions.flatMap((session) => session.facts.hired.map((id) => [id, { session: session.header.id, callsign: nameOf(session), project: session.header.project }] as const)))

/** A contributed item's folder: its file, less its id. */
const folderOf = (item: CollectionItem): string => item.file!.slice(0, -item.id.length - 1)

const collectionsOf = (
  collections: Record<string, FloorCollectionType>,
  projectId: string,
  root: string,
  items: CollectionItem[],
  keptBy: Map<string, KeptBy>,
  contributed: (collection: string) => CollectionItem[],
): FloorCollection[] =>
  Object.entries(collections).map(([id, { label, description, by, owner, doors, palette, order }]) => {
    const theirs = contributed(id)
    return {
      id,
      label,
      description,
      ...(by && { by }),
      ...(owner && { owner }),
      ...(doors && { doors }),
      ...(palette && { palette }),
      ...(order !== undefined && { order }),
      dir: `${root}/${projectId}/${id}`,
      ...(theirs.length && { sources: Object.fromEntries(theirs.map((i) => [i.from!, folderOf(i)])) }),
      items: collectionItems(
        items.filter((i) => i.project === projectId && i.collection === id),
        theirs,
      ).map((i) => ({
        id: i.id,
        tag: tagOf(i.id),
        size: i.size,
        modifiedAt: i.modifiedAt,
        ...(i.from ? { from: i.from } : { keptBy: keptBy.get(itemKey(i.project, i.collection, i.id)) }),
        ...(i.shadows && { shadows: i.shadows }),
      })),
    }
  })

/**
 * Who is in a worktree: the workers on duty, running or stranded until resumed or let go, and the shells. A stranded
 * worker resumes in its folder, so its worktree is held for it.
 */
export const occupantsOf = (cards: Pick<Card, 'id' | 'cwd' | 'onDuty'>[], shells: Shell[] | undefined): Occupant[] => [
  ...cards.filter((c) => c.onDuty).map(({ id, cwd }) => ({ id, cwd })),
  ...(shells ?? []).map(({ id, cwd }) => ({ id, cwd })),
]

/**
 * Whether a card is the floor's present, carried on the board: on duty, waiting, leaving something running, or started
 * since `dayStart` (epoch ms, the local day's start). Every other card is archived.
 */
export const onBoard = (dayStart: number) => (c: Card) => c.onDuty || c.waiting || c.resources.length > 0 || c.startedAt >= dayStart

/** Whether a card is carried on the board at `now`: the floor's present (`onBoard`), or a worker `finished` (`finishedOf`). */
const keptOn = (now: number, finished: FinishedWait[]) => {
  const present = onBoard(bucketStart(now, 'day'))
  const ids = new Set(finished.map((w) => w.id))
  return (c: Card) => present(c) || ids.has(c.id)
}

/** A project's archived cards, newest first: those the board at `now` doesn't carry, of the workers `finished` on it. */
export const archiveOf = (cards: Card[], project: string, now: number, finished: FinishedWait[]): Card[] => {
  const kept = keptOn(now, finished)
  return cards.filter((c) => c.project === project && !kept(c)).sort((a, b) => b.startedAt - a.startedAt)
}

/**
 * When an archived card last changed, as its facts tell: it ended, its day ended (it left the board), or a session
 * resumed one of its conversations (`resumedAt`, when each resumer started).
 */
const changedAt = (c: PastEntry) => Math.max(c.enteredAt, nextBucket(bucketStart(c.startedAt, 'day'), 'day'), ...c.resumedAt)

/** The latest change to any of the `archived` sessions (`changedAt`); 0 with none. */
export const archiveAtOf = (archived: PastEntry[]) => Math.max(0, ...archived.map(changedAt))

/** Whether something on the floor records a discard: `discard` is offered only there, as it is refused elsewhere. */
const recordsDiscards = (config: Config, projectId: string, stores: ExtensionStores[]) => answeredOn(config, projectId, stores, 'tower/discard.record')

/**
 * The core's own adds: on each floor, a badge for each of its hooks with `absent` words it doesn't answer itself, where
 * no running extension that takes part there answers it, saying what the stage means on that floor.
 */
const absentAdds = (config: Config, stores: ExtensionStores[]): Record<string, Adds> =>
  Object.fromEntries(
    Object.keys(config.projects).flatMap((id) => {
      const badges = Object.entries(HOOKS).flatMap(([name, { absent, core }]) =>
        absent && !core && !answeredOn(config, id, stores, `tower/${name}`) ? [{ ...absent, cap: 'tower' }] : [],
      )
      return badges.length ? [[`floor:${id}`, { badges }]] : []
    }),
  )

/**
 * Each card with where its checkout's work stands (`checkoutState`). Who is in a worktree is folded from the cards on
 * duty and the shells, as the board's floors fold it.
 */
const withCheckouts = (config: Config, cards: Unplaced[], shells: Shell[] | undefined, repos: Map<string, RepoRead>, stores: ExtensionStores[]): Card[] => {
  const occupants = occupantsOf(cards, shells)
  const floors = new Map(Object.entries(config.projects).map(([id, project]) => [id, floorGit(config, id, project, repos, occupants, mainInUse(cards, id), stores)]))
  return cards.map((c) => {
    const floor = floors.get(c.project)
    const ownState: CheckoutState = floor ? checkoutState(c.checkout, floor) : { is: 'gone' }
    return { ...c, checkoutState: ownState }
  })
}

/** Whether a worker runs in a floor's main checkouts. */
const mainInUse = (cards: Pick<Card, 'project' | 'live' | 'checkout'>[], projectId: string) => cards.some((c) => c.project === projectId && c.live && c.checkout === MAIN_CHECKOUT)

/** A floor's worktrees, kept branches and main checkouts as git reads them, none until every dir of it was read once. */
const floorGit = (config: Config, projectId: string, project: Project, repos: Map<string, RepoRead>, occupants: Occupant[], inUse: boolean, stores: ExtensionStores[]): CheckoutsRead => {
  const read = projectReads(projectDirs(project), repos)
  const main = mainCheckouts(read, inUse)
  return {
    worktrees: floorWorktrees(projectId, read ?? [], occupants, recordsDiscards(config, projectId, stores)),
    branches: floorBranches(projectId, read ?? []),
    ...(main && { main }),
  }
}

/**
 * The session on its floor. A log that lost its header no longer says its floor (`project: ''`): the directory it ran
 * in says, against `config`, and it stays `''` when it says none.
 */
export const placedOn = (config: Pick<Config, 'projects'>) => (session: Session): Session =>
  session.header.project ? session : { ...session, header: { ...session.header, project: floorOf(config, session.header.cwd) ?? '' } }

/** The callsign of the worker a session ran as, over every session of `view` and their `indices`; `undefined` for an id no log holds. */
export const callsignLookup = ({ sessions }: Pick<SystemView, 'sessions'>, { nameOf }: Pick<Indices, 'nameOf'>): ((id: string) => string | undefined) => {
  const byId = new Map(sessions.map((s) => [s.header.id, s]))
  return (id) => {
    const session = byId.get(id)
    return session && nameOf(session)
  }
}

/** What a card reads of every session and process by its own session: built once for all the cards of a build. */
type SessionLookups = {
  /** The session that continues this one, the first to when several do. */
  successorOf: (s: Session) => Session | undefined
  /** The processes a session left running, in the order they were read. */
  resourcesOf: (id: string) => Resource[]
  /** The name the first peer read for a session goes by. */
  peerOf: (id: string) => string | undefined
}

const sessionLookups = (continued: Map<Session, Session>, running: Resource[], peers: Peer[]): SessionLookups => {
  const successors = new Map<Session, Session>()
  for (const [after, before] of continued) if (!successors.has(before)) successors.set(before, after)
  const resources = Map.groupBy(running, (r) => r.session)
  const names = new Map<string, string>()
  for (const p of peers) if (!names.has(p.session)) names.set(p.session, p.name)
  return { successorOf: (s) => successors.get(s), resourcesOf: (id) => resources.get(id) ?? [], peerOf: (id) => names.get(id) }
}

/**
 * Every session's card, archived or not, from the sessions, host, processes, peers, shells, repos and now of `view`: what the board and the archive are cut from. `repos`: what git says in each
 * project dir (`src/worktrees.ts`), by dir. `shells`: the terms daemon's, which hold a worktree in use as a session
 * does. `now`: epoch ms.
 */
export const allCards = (view: SystemView): Card[] => cardsAmong(view, indicesOf(view), view.sessions)

/** What every card is derived with, over every session: the resume chains, who continues whom, the names, the hirers. */
export type Indices = { chains: Chains; continued: Map<Session, Session>; nameOf: (s: Session) => string; hirers: Map<string, HiredBy> }

/** The resume chains of a view's sessions, the archived ones' kept from the build before (`keptChains`). */
const chainsNow = keptChains()

const indicesOf = ({ config, sessions, logFiles }: Pick<SystemView, 'config' | 'sessions' | 'logFiles'>): Indices => {
  const archived = Map.groupBy(sessions, (s) => logFiles.get(s.header.id)?.archived === true)
  const chains = chainsNow(archived.get(true) ?? [], archived.get(false) ?? [])
  const continued = continuations(sessions, chains)
  const nameOf = namer(continued, callsignsOf(config))
  return { chains, continued, nameOf, hirers: hirersOf(sessions, nameOf) }
}

/** The cards of `among`, a part of `view`'s sessions closed under what crews read (`kinOf`), in their order. */
const cardsAmong = ({ config, host, processes, peers, shells, repos, stores, now }: SystemView, { chains, continued, nameOf, hirers }: Indices, among: Session[]): Card[] => {
  const reads = [...repos.values()]
  const projectRead = (p: Project | undefined) => p && projectReads(projectDirs(p), repos)
  const sessionRead = ({ project, startedAt }: Session['header']) => readsSince(projectRead(config.projects[project]), startedAt)
  const unresumableOf = (header: Session['header']) => unresumableAt(config.projects[header.project], header.cwd, sessionRead(header))
  const lookups = sessionLookups(continued, processes, peers)
  const placed = among.map((s) =>
    card(
      s,
      chains,
      continued,
      lookups,
      host?.ids ?? new Set(),
      cardWorktree(config.projects[s.header.project], s.header.cwd, reads, sessionRead(s.header)),
      unresumableOf(s.header),
      hirers,
      now,
      nameOf,
    ),
  )
  return withCrews(withCheckouts(config, placed, shells, repos, stores))
}

/**
 * Whether a session's card can be on the board (`onBoard`), read from its facts without building the card: true for
 * every card the board keeps, and for a few it leaves out (a conversation git says can't be resumed here, a waiting
 * answer typed to since, a leaving worker's outcome). Each clause stands for one of `onBoard`'s, through `lifeOf`.
 */
const mayBeOnBoard = (session: Session, chains: Chains, liveIds: Set<string>, running: Set<string>, dayStart: number): boolean => {
  const { header, facts } = session
  if (header.startedAt >= dayStart || running.has(header.id)) return true
  const { status } = withLiveness(facts.state, header.id, liveIds)
  if (isLive(status) || status === 'blocked' || status === 'needs_input' || isOutcome(status)) return true
  const stranded = status === 'lost' || facts.hostStopped === true || killedOutside(facts)
  const last = facts.conversations.findLast((c) => c.saved)
  return stranded && facts.letGoAt === undefined && last !== undefined && !resumedBy(session, last, chains)
}

/**
 * Of `sessions`, `seeds` and every session their cards' crews are derived from (`withCrews`): each worker's whole
 * lineage, those it hired or took into its crew and theirs in turn, and the lineage of each worker one of them reports
 * to. Its maps are made once, for every set of seeds it is then asked of.
 */
const kinOf = (sessions: Session[], { continued, hirers }: Indices): ((seeds: Session[]) => Set<Session>) => {
  const byId = new Map(sessions.map((s) => [s.header.id, s]))
  const after = Map.groupBy([...continued].map(([later, before]) => ({ later, before })), (l) => l.before)
  const members = Map.groupBy(
    sessions.filter((s) => s.facts.reportsTo),
    (s) => s.facts.reportsTo!.session,
  )
  const hiredBy = Map.groupBy(
    [...hirers].flatMap(([id, by]) => (byId.has(id) ? [{ hire: byId.get(id)!, by: by.session }] : [])),
    (h) => h.by,
  )
  return (seeds) => {
    const kin = new Set<Session>()
    const lineOf = (s: Session): Session[] => {
      const line = new Set<Session>()
      const walk = (at: Session) => {
        if (line.has(at)) return
        line.add(at)
        const before = continued.get(at)
        if (before) walk(before)
        for (const { later } of after.get(at) ?? []) walk(later)
      }
      walk(s)
      return [...line]
    }
    const addLine = (id: string | undefined) => {
      const s = id === undefined ? undefined : byId.get(id)
      if (s) for (const at of lineOf(s)) kin.add(at)
    }
    const crewed = new Set<Session>()
    const addCrew = (s: Session) => {
      if (crewed.has(s)) return
      for (const at of lineOf(s)) {
        crewed.add(at)
        kin.add(at)
        addLine(hirers.get(at.header.id)?.session)
        addLine(at.facts.reportsTo?.session)
        for (const { hire } of hiredBy.get(at.header.id) ?? []) addCrew(hire)
        for (const member of members.get(at.header.id) ?? []) addCrew(member)
      }
    }
    for (const s of seeds) addCrew(s)
    return kin
  }
}

/**
 * The cards the board is cut from (`onBoard`): those of the sessions that can be on it (`mayBeOnBoard`) and of the
 * sessions their crews are derived from (`kinOf`), each the card `allCards` makes of it, which `boardOf` takes alike.
 */
export const presentCards = (view: SystemView): Card[] => presentBuild(view).cards

/**
 * What building `presentCards` makes, kept for reads of other cards of the same view (`cardReadsOf`): the indices,
 * `kinOf`'s maps, the sessions that can be on the board (`mayBeOnBoard`) and the cards.
 */
export type PresentBuild = { indices: Indices; kin: (seeds: Session[]) => Set<Session>; seeds: Session[]; cards: Card[] }

/** `presentCards` of `view`, with what was made to build them (`PresentBuild`). */
export const presentBuild = (view: SystemView): PresentBuild => {
  const indices = indicesOf(view)
  const kin = kinOf(view.sessions, indices)
  const seeds = presentSeeds(view, indices)
  const seedKin = kin(seeds)
  return { indices, kin, seeds, cards: cardsAmong(view, indices, view.sessions.filter((s) => seedKin.has(s))) }
}

/** The sessions of `view` whose cards can be on the board (`mayBeOnBoard`). */
const presentSeeds = ({ sessions, host, processes, config, marks, now }: SystemView, { chains, hirers }: Indices): Session[] => {
  const liveIds = host?.ids ?? new Set<string>()
  const running = new Set(processes.map((r) => r.session))
  const dayStart = bucketStart(now, 'day')
  const finished = mayBeFinished(finishedFrom(config, now), marks.since)
  return sessions.filter((s) => mayBeOnBoard(s, chains, liveIds, running, dayStart) || (!hirers.has(s.header.id) && finished(s)))
}

/**
 * Whether a session's card can be of a worker gone home and finished (`finishedOf`), its hire left aside: it ended at
 * or after `from` and was heard at or after `since`, the marks' first fact (epoch ms); none can before any.
 */
const mayBeFinished = (from: number, since: number | undefined) => ({ header, facts }: Session): boolean =>
  since !== undefined && facts.heardAt !== undefined && header.startedAt + facts.heardAt * 1000 >= since && header.startedAt + (facts.letGoAt ?? facts.state.since) * 1000 >= from

/** Whether the worker on a card is on duty, or went home (`letGoAt`, else `enteredAt`) at or after `at` (epoch ms). */
export const homeSince = (at: number) => (c: Pick<Card, 'onDuty' | 'letGoAt' | 'enteredAt'>): boolean => c.onDuty || (c.letGoAt ?? c.enteredAt) >= at

/** Reads of some of a view's cards (`cardReadsOf`). */
export type CardReads = { card: (id: string) => Card | undefined; cardsSince: (at: number) => Card[] }

/** `cardReadsOf` `view` over its own present build (`presentBuild`). */
export const cardReads = (view: SystemView): CardReads => cardReadsOf(view, presentBuild(view))

/**
 * Reads of some of `view`'s cards, each the card `allCards` makes of it, without building every card, over `built`,
 * `view`'s present build (`presentBuild`), whose indices and `kinOf`'s maps they share. `card`: one session's, none for
 * an id no log holds. `cardsSince`: the cards `homeSince(at)` takes, in the sessions' order, whose cost follows how many
 * workers went home since, not history. The card of a session that can be on the board (`mayBeOnBoard`), whose kin the
 * present build walked whole, is taken from it; any other is built with what its crew is derived from (`kinOf`) and the
 * sessions on duty or live, whose cards say which worktrees and main checkouts are held. Off the board a session is
 * never on duty, so its facts say when it went home.
 */
export const cardReadsOf = (view: SystemView, built: PresentBuild): CardReads => {
  const byId = new Map(view.sessions.map((s) => [s.header.id, s]))
  let made: { indices: Indices; kin: (seeds: Session[]) => Set<Session>; present: Map<string, Card>; holders: Session[] } | undefined
  const make = () => {
    const { indices, kin, seeds, cards } = built
    const holding = new Set(cards.filter((c) => c.onDuty || c.live).map((c) => c.id))
    const whole = new Set(seeds.map((s) => s.header.id))
    return { indices, kin, present: new Map(cards.filter((c) => whole.has(c.id)).map((c) => [c.id, c])), holders: view.sessions.filter((s) => holding.has(s.header.id)) }
  }
  /** The cards of `picked`, sessions none of which can be on the board, each built with its crew's sessions and the holders. */
  const builtAlone = (picked: Session[]): Map<string, Card> => {
    if (!picked.length) return new Map()
    made ??= make()
    const among = made.kin(picked)
    for (const s of made.holders) among.add(s)
    const ids = new Set(picked.map((s) => s.header.id))
    return new Map(cardsAmong(view, made.indices, view.sessions.filter((s) => among.has(s))).filter((c) => ids.has(c.id)).map((c) => [c.id, c]))
  }
  return {
    card: (id) => {
      const session = byId.get(id)
      if (!session) return undefined
      made ??= make()
      return made.present.get(id) ?? builtAlone([session]).get(id)
    },
    cardsSince: (at) => {
      made ??= make()
      const { present } = made
      const since = homeSince(at)
      const wentHome = ({ header, facts }: Session) => header.startedAt + (facts.letGoAt ?? facts.state.since) * 1000 >= at
      const alone = builtAlone(view.sessions.filter((s) => !present.has(s.header.id) && wentHome(s)))
      return view.sessions.flatMap((s) => {
        const c = present.get(s.header.id) ?? alone.get(s.header.id)
        return c && since(c) ? [c] : []
      })
    },
  }
}

/**
 * What the board reads of a session whose card it leaves out: when it last changed and whether its log can be
 * archived. Off the board, a session is neither live nor on duty.
 */
export type PastEntry = Pick<Card, 'id' | 'project' | 'startedAt' | 'enteredAt' | 'live' | 'onDuty'> & { continuedBy?: { id: string }; resumedAt: number[] }

/** A card as `PastEntry`. `startedAt`: when each session started, by id, its resumers' among them. */
export const pastEntryOf = (c: Card, startedAt: Map<string, number>): PastEntry => ({
  id: c.id,
  project: c.project,
  startedAt: c.startedAt,
  enteredAt: c.enteredAt,
  live: c.live,
  onDuty: c.onDuty,
  continuedBy: c.continuedBy,
  resumedAt: c.conversations.flatMap((conv) => (conv.resumedBy ? [startedAt.get(conv.resumedBy.id)!] : [])),
})

/** Every session as `PastEntry`: from its card when `cards` holds it, else from its facts as `card` reads them. */
const pastEntries = (sessions: Session[], chains: Chains, continued: Map<Session, Session>, cards: Card[]): PastEntry[] => {
  const byId = new Map(cards.map((c) => [c.id, c]))
  const after = new Map<Session, Session>()
  for (const [later, before] of continued) if (!after.has(before)) after.set(before, later)
  const startedAt = new Map(sessions.map((s) => [s.header.id, s.header.startedAt]))
  return sessions.map((s) => {
    const c = byId.get(s.header.id)
    if (c) return pastEntryOf(c, startedAt)
    const { header, facts } = s
    const later = after.get(s)
    return {
      id: header.id,
      project: header.project,
      startedAt: header.startedAt,
      enteredAt: header.startedAt + facts.state.since * 1000,
      live: false,
      onDuty: false,
      continuedBy: later && { id: later.header.id },
      resumedAt: facts.conversations.flatMap((conv) => {
        const by = resumedBy(s, conv, chains)
        return by ? [by.header.startedAt] : []
      }),
    }
  })
}

/**
 * Everything the board is derived from, read once: a snapshot of the system. `repos`: what git says in each project dir
 * (`src/worktrees.ts`), by dir; a floor shows no worktrees until all its dirs are read. `logFiles`: each session's log
 * file, by session id. `paths`: where the system keeps its config and its collections. `processes`: what sessions left
 * running. `now`: epoch ms, the day `today` covers and the board keeps.
 */
export type SystemView = {
  config: Config
  sessions: Session[]
  host: HostLive | undefined
  processes: Resource[]
  peers: Peer[]
  shells: Shell[] | undefined
  /** Every job the jobs log holds, and the ones the jobs daemon holds now, `undefined` while it isn't running. */
  jobs: JobRecord[]
  heldJobs: HeldJob[] | undefined
  items: CollectionItem[]
  repos: Map<string, RepoRead>
  /** Each project dir not yet read in full: its refs once read, which a cut is offered from, and why its last read failed. */
  firstReads: Map<string, FirstRead>
  logFiles: Map<string, LogFile>
  /** Each started extension's stream of `tower/rate-limits` readings, folded. */
  readings: LimitFacts[]
  streams: StreamMonth[]
  /** Every extension as it stands (`src/bridge/extensions.ts`). */
  extensions: ExtensionView[]
  /** The stores of the extensions the tower accepted: their collections join the floors they are on. */
  stores: ExtensionStores[]
  paths: Pick<SystemPaths, 'config' | 'collections'>
  /** The chords the renderers keep for themselves (their `renderer.json`'s `keeps`): no extension's default takes one. */
  keeps: string[]
  /** Each renderer's themes, as the URLs its pages import them from. */
  themes: Record<string, string[]>
  /** The themes the accepted extensions offer each renderer. */
  offeredThemes: Record<string, BoardTheme[]>
  /** A stamp of what `GET /renderers` answers from. */
  renderersAt: string
  /** The renderer pages reading the board, as the tower last heard from them. */
  viewers: Viewers
  /** The user's marks (`marks.ts`), folded. */
  marks: Marks
  /** The messages pending for the user, as messaging holds them now; none while its log is closed. */
  mail: PendingMail[]
  /** Each worker's pending messages counted by home, as messaging holds them now; none while its log is closed. */
  pending: PendingCounts
  /** The machine short of memory or disk, as the last scan found it; `undefined` while it isn't. */
  pressure: Pressure | undefined
  now: number
}

/** The commands and views of the extensions running, with their manifests' default chords. */
const addedDefaultsOf = (extensions: ExtensionView[]): AddedDefaults[] =>
  extensions
    .filter((e) => e.state === 'started')
    .flatMap((e) => [
      ...e.commands.map((c) => ({ cap: e.provides, id: `${e.provides}/${c.name}`, path: `commands.${c.name}.keys`, chords: c.keys ?? [] })),
      ...e.views.map((v) => ({ cap: e.provides, id: v.id, path: `views.${v.id.slice(e.provides.length + 1)}.keys`, chords: v.keys ?? [] })),
    ])

/** Each extension with the default chords of its that were dropped, as problems of its own. */
const withDropped = (extensions: ExtensionView[], dropped: DroppedKey[], now: number): ExtensionView[] =>
  extensions.map((e) => {
    const own = dropped.filter((d) => d.cap === e.provides)
    return own.length
      ? { ...e, problems: [...own.map((d) => ({ lane: 'load' as const, level: 'warn' as const, code: 'conflict' as const, message: d.problem, at: now, count: 1, path: d.path })), ...e.problems] }
      : e
  })

/** The keymap's chords and every running extension's, and the extensions with the defaults of theirs that were dropped. */
const keysOf = (config: Config, extensions: ExtensionView[], keeps: string[], now: number): { keys: Keys; extensions: ExtensionView[] } => {
  const added = addedDefaultsOf(extensions)
  const core = configuredKeys(config, added.map((a) => a.id))
  const { keys, dropped } = addedKeys(added, config.keys ?? {}, core, keeps)
  return { keys: { ...core, ...keys }, extensions: withDropped(extensions, dropped, now) }
}

export const board = (view: SystemView): Board => {
  const { indices, cards } = presentBuild(view)
  return boardOf(view, indices, cards)
}

/** Today and the weekly budget, the same until the facts they read change, the day turns or the budget's window resets. */
const todayOf = keptToday()

/** The board of `view` from its present build's indices and cards (`presentBuild`). */
export const boardOf = (view: SystemView, { chains, continued, nameOf }: Indices, cards: Card[]): Board => {
  const { config, sessions, host, shells, items, repos, firstReads, logFiles, readings, streams, stores, paths, keeps, themes, offeredThemes, renderersAt, viewers, now } = view
  const { keys, extensions } = keysOf(config, view.extensions, keeps, now)
  const waiting = waitingOrder(cards.filter((c) => Object.hasOwn(config.projects, c.project)), asksOf(sessions))
  const finished = finishedOf(cards.filter((c) => Object.hasOwn(config.projects, c.project)), waiting, view.marks, finishedFrom(config, now))
  const kept = keptOn(now, finished)
  const entries = pastEntries(sessions, chains, continued, cards)
  const presentIds = new Set(cards.filter(kept).map((c) => c.id))
  const keptBy = keepers(sessions, nameOf)
  const occupants = occupantsOf(cards, shells)
  const accounts = accountsOf(config, sessions, readings)
  const limits = accounts.map(commandLimits)
  const systemStreams = oldStreams(streams.filter((m) => m.file.startsWith('system/') || m.file.startsWith('jobs/') || m.file.startsWith('messaging/')), config.retention?.days, now)
  return withDismissed({
    user: { name: userName(config) },
    context: config.context,
    keys,
    config: paths.config,
    viewers,
    themes,
    offeredThemes,
    renderersAt,
    collections: collectionsOf(towerCollections(stores), TOWER_WIDE, paths.collections, items, keptBy, (c) => contributedTo(config, TOWER_WIDE, c, stores)),
    floors: Object.entries(config.projects).map(([id, { shelf: _shelf, collections: _, worktrees: __, hiring: ___, brief: ____, extensions: _____, capabilities: ______, runtimes: _______, ...project }]) => {
      const git = floorGit(config, id, project, repos, occupants, mainInUse(cards, id), stores)
      const { worktrees, branches, main } = git
      const refs = projectRefs(projectDirs(project), repos, firstReads) ?? []
      const reading = projectReading(projectDirs(project), repos, firstReads)
      const cutBlockedBy = cutBlocker(refs)
      const bases = commonBases(refs)
      const defaultBase = sharedDefault(refs)
      const floorCards = cards.filter((c) => c.project === id)
      const present = floorCards.filter(kept)
      const collections = floorCollections(config, id, stores)
      const shelf = floorShelf(config, id, stores)
      const keptWhole = keptWholeLogs(entries.filter((e) => e.project === id), logFiles)
      const tidy: TidyPlan = {
        worktrees: worktrees.filter((w) => w.state === 'removable').map((w) => w.name),
        branches: branches.filter((b) => b.absorbed).map((b) => b.name),
        prune: prunable(floorCards, worktrees, cards),
        logs: oldLogs(entries.filter((e) => e.project === id), logFiles, config.retention?.days, now),
        streams: [...systemStreams, ...oldStreams(streams.filter((m) => m.file.startsWith(`projects/${id}/`)), config.retention?.days, now)],
        splits: unsplitLogs(entries.filter((e) => e.project === id), logFiles),
        screens: oldScreens(entries.filter((e) => e.project === id), logFiles, config.retention?.screenDays, now),
      }
      return {
        id,
        ...project,
        context: project.context?.budget === undefined ? config.context : project.context,
        ...(shelf.length && { shelf }),
        cards: present,
        archived: entries.filter((e) => e.project === id && !presentIds.has(e.id)).length,
        collections: collectionsOf(collections, id, paths.collections, items, keptBy, (c) => contributedTo(config, id, c, stores)),
        worktrees,
        branches,
        ...(main && { main }),
        git: refs.length > 0 && refs.every((r) => r.git),
        ...(cutBlockedBy && refs.some((r) => r.git && r.bases.length > 0) && { cutBlockedBy }),
        bases,
        ...(defaultBase && { defaultBase }),
        branchPrefix: worktreesConfig(config, id).branchPrefix,
        cutByDefault: worktreesConfig(config, id).cutByDefault,
        hiring: hiringConfig(config, id),
        tidy,
        ...(keptWhole.length && { keptWhole }),
        runtimes: Object.fromEntries(configuredRuntimes(config).map((r) => [r, floorRuntime(config, id, r)])),
        ...(reading.length && { reading }),
        ...floorOffers(id, host !== undefined, shells !== undefined, refs.length > 0 && !cutBlockedBy, tidy),
      }
    }),
    waiting,
    finished,
    snoozed: snoozedOf(cards.filter((c) => kept(c) && Object.hasOwn(config.projects, c.project)), view.marks, now),
    finishedDays: config.retention?.finishedDays ?? FINISHED_DAYS,
    openWith: openWithOf(config),
    dismissed: [],
    mail: boardMail(view.mail, cards, userName(config)),
    pending: workersPending(view.pending, cards.filter(kept)),
    archiveAt: archiveAtOf(entries.filter((e) => !presentIds.has(e.id))),
    limits,
    extensions,
    adds: absentAdds(config, stores),
    asks: [],
    ...(view.pressure && { machine: view.pressure }),
    today: todayOf(sessions, accounts[0], now),
    hostUp: host !== undefined,
    hostOutdated: host !== undefined && host.protocol !== HOST_PROTOCOL,
    runtimes: boardRuntimes(config, sessions, cards),
    shells: (shells ?? []).map((shell) => ({ ...shell, activity: shellActivity(shell) })),
    termsUp: shells !== undefined,
    jobs: recentJobs(jobsNow(view.jobs, view.heldJobs && new Set(view.heldJobs.map((j) => j.id))), now),
    jobsUp: view.heldJobs !== undefined,
  }, view.marks)
}

/** `board` with what the user dismissed of what stands on it (`marks`): the extensions' asks too, once they are on it. */
export const withDismissed = (board: Board, marks: Marks): Board => ({ ...board, dismissed: dismissedOf(marks, attentionKeys(board)) })
