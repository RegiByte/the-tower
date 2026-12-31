import type { LogEvent, ModEvent, SessionHeader } from '../shared/model.ts'
import type { AskCall, AskTable } from './asks.ts'
import type { RateLimit, Tokens } from './facts.ts'
import type { ScreenGrid } from './grid.ts'

/** What an ask waits on the user for: a tool's permission, a question tool's answers, or a plan's approval. */
export type AskKind = 'permission' | 'question' | 'plan'

/**
 * A `tower.*` fact as the host logs it, in the envelope it takes for every runtime: its name under
 * `hook_event_name`, its fields beside it.
 */
export const towerFact = (name: string, fields: Record<string, unknown> = {}): ModEvent => ({ hook_event_name: name, ...fields })

/** The fact a resume's conversation is logged as, before the session starts: read by a runtime's normalizer that needs it. */
export const RESUMES = 'tower.resumes'

/** The fact the tower appends through the host when the user lets a stranded session go: the user's, not Claude's. */
export const LET_GO = 'tower.letGo'

/** The bytes that open a `tower.*` fact named `name` in a log line, for a reader that skims lines unparsed. */
export const towerFactBytes = (name: string): string => `"hook_event_name":"${name}"`

/** Whether `event` is the tower's fact `name`, read in the envelope alone: whatever the runtime, it can't fail. */
export const isTowerFact = (event: LogEvent, name: string): boolean => event[1] === 'h' && event[2].hook_event_name === name

/** The fact an `h` line holds when it is one of the tower's own, `undefined` when the runtime raised it. */
export const towerFactOf = ({ hook_event_name: name, ...fields }: ModEvent): TowerFact | undefined =>
  name.startsWith('tower.') ? { ...fields, t: name as TowerFact['t'] } : undefined

/** What every runtime raises that the folds read. `agent`: the subagent whose loop raised it, absent for the main loop. */
type Neutral =
  /** The runtime is at its prompt, ready for one: it booted, or a conversation started. */
  | { t: 'ready'; agent?: string }
  /**
   * The runtime drew its empty composer, which it draws again whenever the composer empties: at its prompt only while
   * it boots, for a runtime that raises nothing before its first prompt.
   */
  | { t: 'composer.drawn' }
  | { t: 'conversation.entered'; agent?: string; id: string; resumed: boolean }
  | { t: 'compaction.started'; agent?: string; trigger: 'manual' | 'auto' }
  /** `conversation`: the one it continues under, when compacting moves it to a new id. */
  | { t: 'compaction.ended'; agent?: string; conversation?: string }
  | { t: 'compaction.failed'; agent?: string }
  /**
   * The runtime took a prompt into its conversation, which it then keeps. `id`: the queued prompt it delivers, when
   * the runtime queues a prompt sent mid-turn and delivers it inside the running turn. `text`: the prompt, for a runtime
   * that says it as it takes it (Claude), which also takes prompts no `prompt` announced, such as the tower's notice.
   */
  | { t: 'prompt.accepted'; agent?: string; id?: string; text?: string }
  /** `id`: the prompt waits in a queue until a `prompt.accepted` with the same id delivers it. */
  | { t: 'prompt'; origin: string; text: string; id?: string }
  | { t: 'command'; origin?: string }
  /** `text`: the prompt the turn opens on, for a runtime that says it (Claude Code). */
  | { t: 'turn.started'; agent?: string; text?: string }
  /** `stopReason`: why the model stopped, as the runtime names it (Claude's `tool_use` is the only one that asks for tool calls). */
  | { t: 'turn.step'; agent?: string; model: string; effort?: string; answer?: string; stopReason?: string; tokens?: Tokens }
  /** The text a step said, for a runtime that logs it apart from the step: the last one before a turn ends is its answer. */
  | { t: 'said'; agent?: string; text: string }
  /**
   * `by`: who stopped a turn that ended `aborted`, where the runtime's own event says it: `user`, its interrupt key.
   * Absent, it is not known, and never taken for the user. Codex raises the same event when the key denies a
   * permission, which the facts fold reads by the calls in flight (`stoppedBy`).
   */
  | { t: 'turn.ended'; agent?: string; reason: string; answer?: string; by?: 'user' }
  /** The model's request failed and is tried again at `at` (epoch ms): an outage or a provider's limit. */
  | { t: 'turn.retrying'; agent?: string; at: number }
  /**
   * A model request failed, in the runtime's words. The turn may go on, the request tried again: it failed only once
   * it ends with the reason `error`, this its latest error.
   */
  | { t: 'turn.error'; agent?: string; error: string }
  /** The main loop stopped; `wakes`, something it started can start its next turn without the user. */
  | { t: 'turn.stopped'; agent?: string; wakes: boolean }
  /**
   * How the call reads in words is the runtime's `ToolFormat`, derived where it is drawn. `askable`: the runtime may
   * ask about it with no check saying so first (Codex's sandbox decides as the call runs). `folder`: the folder the
   * runtime resolves the call's relative paths against, as it names it (Codex's hook `cwd`, its realpath).
   */
  | { t: 'tool.call'; agent?: string; id: string; tool: string; input: Record<string, unknown>; askable?: true; folder?: string }
  | { t: 'tool.started'; agent?: string }
  | { t: 'tool.checked'; id: string; result: Record<string, unknown> }
  | { t: 'tool.result'; agent?: string; id: string; deny?: unknown; isError?: unknown }
  /** `input`: the call's input as the tool ran it, which can say more than its call did (a question dialog's answers). */
  | { t: 'tool.done'; agent?: string; id: string; input?: Record<string, unknown>; ms?: number }
  | { t: 'tool.failed'; agent?: string; id: string; ms?: number; error: string }
  | { t: 'tool.abandoned'; agent?: string; id: string }
  /**
   * The runtime asks the user before going on (`Ask`): `call`, the tool call it asks about, when the line names it;
   * `request`, the runtime's own id for the ask, which its answer names; `queued`, its loop goes on meanwhile (`Ask`).
   */
  | { t: 'permission.requested'; agent?: string; kind: AskKind; queued?: true; call?: string; request?: string; asked?: { tool: string; input: Record<string, unknown> } }
  /** A permission check that may be resolved automatically. Only a dialog makes it an ask. */
  | { t: 'permission.review'; request: string }
  /** The runtime showed the dialog of the oldest permission check still under review (`permission.review`). */
  | { t: 'ask.shown' }
  /** The user answered an ask: `once`, `always`, `reject`, or a question's answer (`answered`); `request`, which one. */
  | { t: 'permission.answered'; agent?: string; reply: string; request?: string }
  /**
   * The dialog the runtime showed closed: the user answered the oldest of the loop's asks that shows one (not a queued
   * one). For a runtime that shows its dialogs one at a time and says one closed without naming it (Codex's terminal
   * state), before the call it asked about ends.
   */
  | { t: 'ask.closed'; agent?: string }
  | { t: 'notified'; agent?: string; kind: string }
  | { t: 'measured'; context?: number; cost?: { usd: number }; rateLimits: RateLimit[] }
  /** What one model request cost, for a runtime that says it besides its running total: the next `measured` cost holds it. */
  | { t: 'charged'; usd: number }
  /** `call`, the tool call that spawned it; `id`, the subagent's loop; `resumes`, the loop a resume opens again. */
  | { t: 'agent.spawned'; call: string; type: string; description: string; background: boolean; parent?: string; id?: string; model?: string; deny?: string; resumes?: string }
  | { t: 'runtime.release'; version: string }
  /** The tower's plugin in the runtime (the Claude mod) started in this session: it posted its first event. */
  | { t: 'plugin.started' }
  /**
   * The runtime raised an event of its own that comes after its plugin starts (Claude's classic `UserPromptSubmit`,
   * after the mod's `session.start`): a session that logs one with no `plugin.started` before it runs without the
   * plugin, its events unlogged.
   */
  | { t: 'plugin.expected' }
  /** The models the runtime can run, each with its efforts and its context window in tokens, as it reported them. */
  | { t: 'runtime.models'; models: RuntimeModel[] }
  /** The runtime's events stopped reaching the tower: what posts them failed, with its error. */
  | { t: 'events.lost'; error: string }
  /** The runtime named the conversation. */
  | { t: 'conversation.titled'; agent?: string; title: string }
  /** Something the runtime raised that no fold reads: it still says the session was heard from. */
  | { t: 'heard' }

/** A model a runtime can run: `id` as a launch names it, the efforts it takes ([] for none), its context window in tokens. */
export type RuntimeModel = { id: string; efforts: string[]; context: number }

/** One of the tower's own facts, logged in every runtime's log alike: its fields as the tower wrote them. */
export type TowerFact = { t: `tower.${string}`; [field: string]: unknown }

/** What only Claude raises: the messages between Claude sessions. */
type ClaudeExtra =
  | { t: 'claude.sent'; agent?: string; to: string; text: string }
  | { t: 'claude.received'; text: string }

/**
 * What an `e` event holds. The set is internal to the bridge: it never reaches the board, the API or a log, so it can
 * change freely. Its neutral part was drawn from Claude's events alone; the second runtime's recorded fixtures reshape it.
 */
export type Happening = Neutral | TowerFact | ClaudeExtra

/** A log event as the folds read it: the host's own events as logged, a runtime's hook line as what it means. */
export type NormalEvent = Exclude<LogEvent, [number, 'h', unknown]> | [t: number, code: 'e', event: Happening]

/** A runtime's reading of its sessions' logs: one line in, what it means out, in log order. */
export type Normalizer = (event: LogEvent) => NormalEvent[]

/**
 * How a runtime says one of its tool calls in words: `line`, the call in one line for a brief; `label`, the tool and
 * its telling argument for a card. Presentation, not what happened: the normalizer leaves it out, so a call it can't
 * word costs only what draws it.
 */
export type ToolFormat = {
  line: (tool: string, input: Record<string, unknown>) => string
  label: (tool: string, input: Record<string, unknown>) => string
  /**
   * The call's own argument in one line when `line` gives the runtime's description of it instead (a shell call's
   * command, a subagent's type), so a reader can show both; `undefined` when the call has no description.
   */
  arg: (tool: string, input: Record<string, unknown>) => string | undefined
  /** Whether the call's command as it is worded (`arg` when there is one, else `line`) leaves part of it out: a later line, or what its length cut. */
  clipped: (tool: string, input: Record<string, unknown>) => boolean
}

/**
 * A composer as its screen draws it: its text, rows joined with nothing between, the highest number of the image
 * attachments it shows (0 for none), which grows with each image the runtime takes, whatever scrolled out of view,
 * and whether the runtime still reads a pasted file, which it puts at the caret once read.
 */
type Composer = { text: string; image: number; pasting: boolean }

/** A runtime's composer read off its screen, `undefined` where the screen doesn't draw it. */
export type ComposerRead = (grid: ScreenGrid) => Composer | undefined

/**
 * How a runtime's terminal is told to stop its running turn, as its user would at its keyboard: `presses`, each a
 * write of its own, `gapMs` apart, so a terminal reads each as one key and none as the start of an escape sequence.
 * The keys reach the turn only while the runtime's composer has the keyboard: under a dialog or menu they answer or
 * close it, which the tower avoids by pressing only while the fold reads the turn working with nothing asked. A
 * runtime that takes more than one press keeps the first armed for a while, which `gapMs` stays well inside.
 */
export type InterruptKeys = { presses: readonly string[]; gapMs: number }

/**
 * What a runtime does with a prompt typed into its composer while its main loop's turn runs: `queue`, it holds it until
 * the turn's next step takes it in (Claude Code, opencode); `steer`, it puts it into the running turn at once (Codex);
 * `none`, its composer takes no prompt until the turn ends.
 */
export type MidTurn = 'queue' | 'steer' | 'none'

/**
 * A runtime as the bridge reads it: its log, its tool calls in words, a tool call as the ask about it
 * (`askCall`, read from its own input fields, `undefined` for a question or plan whose input doesn't hold one), its
 * dialogs, answered by keys, for a runtime the tower answers them on, its composer read off the screen
 * (`undefined` where it isn't drawn), for a runtime that takes a pasted image after the keys that follow it, the
 * keys that stop its running turn, and what it does with a prompt typed while that turn runs.
 */
export type RuntimeReader = {
  normalizer: (header: SessionHeader) => Normalizer
  tools: (header: SessionHeader) => ToolFormat
  askCall: (tool: string, input: Record<string, unknown>) => AskCall | undefined
  asks?: AskTable
  composer?: ComposerRead
  interrupt: InterruptKeys
  midTurn: MidTurn
}
