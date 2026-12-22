/**
 * A worker's brief as a stream: what its conversations hold, in time order, as the entries every renderer draws. Pure
 * functions from the turns a brief read gives (`Brief`) to plain data; `brief.ts` draws it.
 *
 * Each conversation opens on a separator. In it, whatever one author said or did in a row (a prompt, the worker's words,
 * its tool calls, what it showed, a message it sent) is one run under one avatar, as Messages groups a home's messages:
 * a run ends where the author changes, the day changes, or five minutes pass between two of its items, and a message
 * the worker sent is a run of its own, headed with whom it went to. A run's tool calls
 * in a row are one item, folded to a line. A turn that failed is a line of its own. While the worker works on its latest
 * prompt, the stream ends on what it is doing now (`Live`): the call running or the step it writes, and the calls just
 * before it.
 *
 * An item is keyed as the brief's view keys it (`saidKey`, `toolKey`), so what a viewer opened stays open through a
 * redraw. Messages joined from other logs slot in as more items of a run, by their author and time.
 */
import type { Brief, BriefSession, PeerFrom, Step, Turn } from '../bridge/turns.ts'

export type ToolStep = Extract<Step, { t: 'tool' }>
export type ShownStep = Extract<Step, { t: 'shown' }>

/** Who a run is by: the user, the worker the brief is of, or another worker by its callsign. */
export type Author = { t: 'you' } | { t: 'self' } | { t: 'peer'; callsign: string }

/** A prompt, the worker's words on the way, or its answer. */
export type SaidKind = 'prompt' | 'words' | 'answer'

/**
 * One thing a run holds. `said`: words, as written, keyed for copy and fold (`key`); `hire` marks the prompt a hirer
 * launched the worker with; `whole` marks the brief's latest answer, which never folds. `sent`: a message the worker
 * sent another worker. `tools`: tool calls in a row, under the key of their first (`<session>:<call>:run`). `shown`:
 * what the worker showed in a row, one box.
 */
export type RunItem =
  | { t: 'said'; key: string; at: number; kind: SaidKind; text: string; hire?: boolean; whole?: boolean }
  | { t: 'sent'; key: string; at: number; to: PeerFrom; text: string }
  | { t: 'tools'; key: string; at: number; calls: ToolStep[] }
  | { t: 'shown'; key: string; at: number; shown: ShownStep[] }

/**
 * What the worker is doing now, on its latest prompt: the calls of its current run before the last three (`earlier`,
 * under `key`), the last of them (`calls`, the running one last), and, when none runs, since when it writes its next
 * step (`writingSince`).
 */
export type Live = { key: string; earlier: ToolStep[]; calls: ToolStep[]; writingSince?: number }

/**
 * An entry of the stream. `run`: one author's items in a row, keyed by its first. `day`: a day changed inside a
 * conversation. `stopped`: a turn ended on an error, in the runtime's words (`error`), `latest` when it is the brief's
 * latest turn. `live`: what the worker does now, under its latest words.
 */
export type StreamEntry =
  | { t: 'run'; key: string; at: number; by: Author; items: RunItem[] }
  | { t: 'day'; at: number }
  | { t: 'stopped'; key: string; at: number; error: string; latest: boolean }
  | ({ t: 'live' } & Live)

/**
 * A conversation in the stream: its separator, what opens it (`opens`: the session it starts, with when that session
 * started, which a resumed conversation's first turn predates, when it is the first of
 * the session read for and the worker ran as more than one, whose earlier sessions are folded under separators of
 * their own; `conversation` its place when its session holds more than one), and its entries.
 */
export type StreamConversation = { brief: Brief; at: number; opens: { session?: { n: number; of: number; startedAt: number }; conversation?: number }; entries: StreamEntry[] }

/** One session's part of the stream: its place in the lineage (`n` of `of`, from 1) and its conversations. */
export type StreamPart = { session: BriefSession; n: number; of: number; current: boolean; conversations: StreamConversation[] }

/** A prompt, an answer, what the turn failed with, or one of a turn's steps by its place among them (`step.<n>`). */
export type Side = 'prompt' | 'answer' | 'error' | `step.${number}`

/** A prompt's or answer's key: a resumed conversation's turns are drawn again in the session that resumed it. */
export const saidKey = (b: Brief, turn: Turn, side: Side) => `${b.session.id}:${b.id}:${turn.startedAt}:${side}`

/** A tool call's key, `<session>:<call>`: the session whose log holds it and its id (`tower.toolCall`). @since 1.133 */
export const toolKey = (turn: Turn, call: ToolStep) => `${turn.session}:${call.id}`

/** A run's items end where five minutes pass between two of them, as Messages ends a run. */
const RUN_MS = 5 * 60_000

/** How many of a live run's calls stay in view: the running one and the two before it. */
const LIVE_CALLS = 3

const dayKey = (at: number) => new Date(at).toDateString()

const sameAuthor = (a: Author, b: Author) => a.t === b.t && (a.t !== 'peer' || a.callsign === (b as { callsign: string }).callsign)

/** An item with who it is by, before runs gather them. */
type Authored = { by: Author; item: RunItem }

/** What a turn's prompt is by: the worker that sent it, the hirer `hirer` whose launch prompt it is, or the user. */
const promptAuthor = (turn: Turn, hirer: string | undefined): Author =>
  turn.from ? { t: 'peer', callsign: turn.from.callsign } : hirer ? { t: 'peer', callsign: hirer } : { t: 'you' }

/**
 * A turn's steps as items by the worker: words and sent messages one each, tool calls in a row one item, shown things
 * in a row one item.
 */
const stepItems = (b: Brief, turn: Turn): RunItem[] =>
  turn.steps.reduce<RunItem[]>((items, step, n) => {
    const last = items.at(-1)
    if (step.t === 'tool') return last?.t === 'tools' ? [...items.slice(0, -1), { ...last, calls: [...last.calls, step] }] : [...items, { t: 'tools', key: `${toolKey(turn, step)}:run`, at: step.at, calls: [step] }]
    if (step.t === 'shown') return last?.t === 'shown' ? [...items.slice(0, -1), { ...last, shown: [...last.shown, step] }] : [...items, { t: 'shown', key: saidKey(b, turn, `step.${n}`), at: step.at, shown: [step] }]
    if (step.t === 'sent') return [...items, { t: 'sent', key: saidKey(b, turn, `step.${n}`), at: step.at, to: step.to, text: step.text }]
    return [...items, { t: 'said', key: saidKey(b, turn, `step.${n}`), at: step.at, kind: 'words', text: step.text }]
  }, [])

/** When a call ended, as far as the log says: its start and how long it ran. */
const endOf = (call: ToolStep) => call.at + (call.ms ?? 0)

/** What the worker does now when its latest items end on tool calls, or on words with none after them. */
const liveOf = (items: RunItem[], since: number): Live => {
  const last = items.at(-1)
  if (last?.t !== 'tools') return { key: `${last?.key ?? since}:live`, earlier: [], calls: [], writingSince: last?.at ?? since }
  const running = last.calls.some((c) => c.outcome === 'running')
  const kept = running ? LIVE_CALLS : LIVE_CALLS - 1
  const calls = last.calls.slice(-kept)
  return { key: last.key, earlier: last.calls.slice(0, -kept), calls, ...(!running && { writingSince: Math.max(...calls.map(endOf)) }) }
}

/**
 * A turn as authored items and the entries after them: its prompt by its author, the worker's steps and answer, then
 * a `stopped` line when it failed, or what it does now (`live`) when it is the latest and the worker works on it.
 */
const turnStream = (b: Brief, turn: Turn, hirer: string | undefined, latest: boolean, working: boolean): { items: Authored[]; after: StreamEntry[] } => {
  const self: Author = { t: 'self' }
  const prompt: Authored = { by: promptAuthor(turn, hirer), item: { t: 'said', key: saidKey(b, turn, 'prompt'), at: turn.startedAt, kind: 'prompt', text: turn.prompt, ...(hirer && !turn.from && { hire: true }) } }
  const steps = stepItems(b, turn)
  const live = latest && working && turn.answer === undefined && turn.error === undefined
  const shownSteps = live && steps.at(-1)?.t === 'tools' ? steps.slice(0, -1) : steps
  const answer: RunItem[] = turn.answer === undefined ? [] : [{ t: 'said', key: saidKey(b, turn, 'answer'), at: turn.answeredAt!, kind: 'answer', text: turn.answer, ...(latest && { whole: true }) }]
  const items = [prompt, ...[...shownSteps, ...answer].map((item) => ({ by: self, item }))]
  const stopped: StreamEntry[] = turn.error === undefined ? [] : [{ t: 'stopped', key: saidKey(b, turn, 'error'), at: turn.answeredAt ?? steps.at(-1)?.at ?? turn.startedAt, error: turn.error, latest }]
  return { items, after: live ? [{ t: 'live', ...liveOf(steps, turn.startedAt) }] : stopped }
}

/** When an item ended, as far as the log says: a run of calls at its last call's end, anything else when it was said. */
const itemEnd = (item: RunItem) => (item.t === 'tools' ? Math.max(...item.calls.map(endOf)) : item.at)

/** Items gathered into runs, a day separator where the day changes from the entry before. */
const runsOf = (items: Authored[], entries: StreamEntry[]): StreamEntry[] =>
  items.reduce<StreamEntry[]>((out, { by, item }) => {
    const before = out.at(-1)
    const lastAt = before && 'at' in before ? (before.t === 'run' ? itemEnd(before.items.at(-1)!) : before.at) : undefined
    const day: StreamEntry[] = lastAt !== undefined && dayKey(lastAt) !== dayKey(item.at) ? [{ t: 'day', at: item.at }] : []
    const joins = !day.length && before?.t === 'run' && sameAuthor(before.by, by) && item.at - lastAt! < RUN_MS && item.t !== 'sent' && before.items.at(-1)!.t !== 'sent'
    if (joins) return [...out.slice(0, -1), { ...before, items: [...before.items, item] }]
    return [...out, ...day, { t: 'run', key: item.key, at: item.at, by, items: [item] }]
  }, entries)

/**
 * A conversation's entries: each turn's items gathered into runs, the lines a turn ends on after them. `hirer` names
 * the worker whose launch prompt opened the conversation, said by the latest prompt the user's side gave in it.
 */
export const conversationEntries = (b: Brief, hirer: string | undefined, latest: Turn | undefined, working: boolean): StreamEntry[] => {
  const hired = b.turns.findLastIndex((u) => !u.from)
  return b.turns.reduce<StreamEntry[]>((entries, turn, i) => {
    const { items, after } = turnStream(b, turn, i === hired ? hirer : undefined, turn === latest, working)
    return [...runsOf(items, entries), ...after]
  }, [])
}

/** A brief by session, in the order the reply lists them: the session it was read for, then the earlier ones, latest first. */
const sessionsOf = (briefs: Brief[]) => {
  const ids = [...new Set(briefs.map((b) => b.session.id))]
  return ids.map((id, i) => ({ id, n: ids.length - i, of: ids.length, threads: briefs.filter((b) => b.session.id === id) }))
}

/**
 * A brief as a stream, oldest session first: each session's conversations with their separators and entries. `hirer`
 * names the worker whose launch prompt opened a conversation of the session read for, by the conversation's id;
 * `working`, whether the worker works on the brief's latest prompt now. A session the viewer keeps folded (`drawn`
 * false) has its conversations' entries left out.
 */
export const streamOf = (briefs: Brief[], hirer: (conversation: string) => string | undefined, working: boolean, drawn: (session: string) => boolean = () => true): StreamPart[] => {
  const sessions = sessionsOf(briefs)
  const latest = sessions[0]?.threads.at(-1)?.turns.at(-1)
  return sessions.toReversed().map(({ id, n, of, threads }) => {
    const current = n === of
    return {
      session: threads[0].session, n, of, current,
      conversations: threads.map((b, i) => ({
        brief: b,
        at: b.turns[0]?.startedAt ?? b.session.startedAt + b.at * 1000,
        opens: { ...(i === 0 && current && of > 1 && { session: { n, of, startedAt: threads[0].session.startedAt } }), ...(threads.length > 1 && { conversation: i + 1 }) },
        entries: drawn(id) || current ? conversationEntries(b, current ? hirer(b.id) : undefined, latest, working) : [],
      })),
    }
  })
}

/** A tool name is cut past this many characters, its whole name kept for its tip. */
const TOOL_CHARS = 24

/** A tool's name as a line says it: an MCP tool by its own name, without its server's prefix, cut past `TOOL_CHARS`. */
export const toolName = (tool: string) => {
  const own = tool.startsWith('mcp__') ? tool.split('__').at(-1)! : tool
  return own.length > TOOL_CHARS ? `${own.slice(0, TOOL_CHARS - 1)}…` : own
}

/** The tools a run calls, in the order it first calls them, each in full. */
export const toolsCalled = (calls: ToolStep[]) => [...new Set(calls.map((c) => c.tool))]

/** How many of a run's calls failed, were denied or were stopped, in that order, leaving out none. */
export const amiss = (calls: ToolStep[]) =>
  (['error', 'denied', 'abandoned'] as const).flatMap((outcome) => {
    const n = calls.filter((c) => c.outcome === outcome).length
    return n ? [{ outcome, n }] : []
  })

/**
 * What a turn stopped on, in words: the message a runtime's error JSON carries, else its first line. A runtime words an
 * API error as the JSON the API answered; the stream says the message in it.
 */
export const stoppedWords = (error: string): string => {
  const json = error.slice(error.indexOf('{'))
  const parsed = (() => {
    try {
      return JSON.parse(json) as { error?: { message?: unknown; type?: unknown }; message?: unknown }
    } catch {
      return undefined
    }
  })()
  const message = parsed?.error?.message ?? parsed?.message
  const type = parsed?.error?.type
  if (typeof message === 'string' && message) return typeof type === 'string' && type !== message ? `${message} (${type.replace(/_/g, ' ')})` : message
  return error.trim().split('\n')[0]!
}
