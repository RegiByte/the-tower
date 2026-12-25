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
import type { Brief, BriefSession, PeerFrom, PromptOrigin, Step, Turn } from '../bridge/turns.ts'
import { absorbed, messageKey, type StreamMessage } from './brief-messages.ts'
import { sliceWhole } from './format.ts'

export type ToolStep = Extract<Step, { t: 'tool' }>
export type ShownStep = Extract<Step, { t: 'shown' }>

/** Who a run is by: the user, the worker the brief is of, or another worker by its callsign. */
export type Author = { t: 'you' } | { t: 'self' } | { t: 'peer'; callsign: string }

/** A prompt, the worker's words on the way, or its answer. */
export type SaidKind = 'prompt' | 'words' | 'answer'

/**
 * One thing a run holds. `said`: words, as written, keyed for copy and fold (`key`); `hire` marks the prompt a hirer
 * launched the worker with. `sent`: a message the worker
 * sent another worker. `tools`: tool calls in a row, under the key of the first call of their row in the log, absorbed or not (`<session>:<call>:run`). `shown`:
 * what the worker showed in a row, one box. `message`: a message of messaging the worker sent or received
 * (`brief-messages.ts`), keyed by its number (`m412`).
 */
export type RunItem =
  | { t: 'said'; key: string; at: number; kind: SaidKind; text: string; hire?: boolean }
  | { t: 'sent'; key: string; at: number; to: PeerFrom; text: string }
  | { t: 'tools'; key: string; at: number; calls: ToolStep[] }
  | { t: 'shown'; key: string; at: number; shown: ShownStep[] }
  | { t: 'message'; key: string; at: number; m: StreamMessage }

/**
 * What the worker is doing now, on its latest prompt: the calls of its current run before the last three (`earlier`,
 * under `key`), the last of them (`calls`, the running one last), and, when none runs, since when it writes its next
 * step (`writingSince`).
 */
export type Live = { key: string; earlier: ToolStep[]; calls: ToolStep[]; writingSince?: number }

/**
 * An entry of the stream. `run`: one author's items in a row, keyed by its first. `day`: a day changed inside a
 * conversation. `prompted`: a turn begins on a prompt neither the user nor a worker gave, other than the tower's notice
 * (`origin`), keyed as its prompt, with what it said (`text`). `stopped`: a turn ended on an error, in the runtime's words (`error`), `latest` when it is the brief's
 * latest turn. `live`: what the worker does now, under its latest words.
 */
export type StreamEntry =
  | { t: 'run'; key: string; at: number; by: Author; items: RunItem[] }
  | { t: 'day'; at: number }
  | { t: 'prompted'; key: string; at: number; origin: Exclude<PromptOrigin, 'notice'>; text: string }
  | { t: 'stopped'; key: string; at: number; error: string; latest: boolean }
  | ({ t: 'live' } & Live)

/** The worker's messages a stream draws, and the calls that sent them (`joinSent`), which it leaves out. */
export type Mail = { messages: StreamMessage[]; sending: ReadonlySet<string> }

/** A stream without messages. */
export const NO_MAIL: Mail = { messages: [], sending: new Set() }

/** A run of the stream. */
export type Run = Extract<StreamEntry, { t: 'run' }>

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

/** What a turn holds in time order before items gather it: its steps, the absorbed calls left out, and the messages in its time. */
type Piece = { t: 'step'; n: number; step: Step } | { t: 'message'; m: StreamMessage }

/** `steps` with `messages` among them by time, a message after any step at the same moment. */
const piecesOf = (steps: Piece[], messages: StreamMessage[]): Piece[] => {
  const out: Piece[] = []
  let i = 0
  for (const step of steps) {
    const at = (step as { step: Step }).step.at
    while (i < messages.length && messages[i].at < at) out.push({ t: 'message', m: messages[i++] })
    out.push(step)
  }
  return [...out, ...messages.slice(i).map((m) => ({ t: 'message' as const, m }))]
}

/**
 * A turn's steps as authored items, with the messages in its time among them: the worker's words and sent messages one
 * each, tool calls in a row one item, shown things in a row one item, a message by its author. A call a message drawn
 * absorbs (`absorbed`) is left out.
 */
const stepItems = (b: Brief, turn: Turn, messages: StreamMessage[], sending: ReadonlySet<string>): Authored[] => {
  const self: Author = { t: 'self' }
  const steps = turn.steps.flatMap((step, n): Piece[] => (step.t === 'tool' && absorbed(step, toolKey(turn, step), sending) ? [] : [{ t: 'step', n, step }]))
  /** Where each step's calls in a row began, absorbed ones counted: a run of calls keeps its key as its first is absorbed. */
  const began = turn.steps.reduce<number[]>((at, step, n) => [...at, n > 0 && step.t === 'tool' && turn.steps[n - 1].t === 'tool' ? at[n - 1] : n], [])
  const runKey = (n: number, items: Authored[]) => {
    const first = turn.steps[began[n]] as ToolStep
    const key = `${toolKey(turn, first)}:run`
    return items.some((a) => a.item.key === key) ? `${toolKey(turn, turn.steps[n] as ToolStep)}:run` : key
  }
  return piecesOf(steps, messages).reduce<Authored[]>((items, piece) => {
    if (piece.t === 'message') return [...items, { by: piece.m.by, item: { t: 'message', key: messageKey(piece.m.n), at: piece.m.at, m: piece.m } }]
    const { step, n } = piece
    const last = items.at(-1)?.by.t === 'self' ? items.at(-1)!.item : undefined
    const add = (item: RunItem) => [...items, { by: self, item }]
    const grow = (item: RunItem) => [...items.slice(0, -1), { by: self, item }]
    if (step.t === 'tool') return last?.t === 'tools' ? grow({ ...last, calls: [...last.calls, step] }) : add({ t: 'tools', key: runKey(n, items), at: step.at, calls: [step] })
    if (step.t === 'shown') return last?.t === 'shown' ? grow({ ...last, shown: [...last.shown, step] }) : add({ t: 'shown', key: saidKey(b, turn, `step.${n}`), at: step.at, shown: [step] })
    if (step.t === 'sent') return add({ t: 'sent', key: saidKey(b, turn, `step.${n}`), at: step.at, to: step.to, text: step.text })
    return add({ t: 'said', key: saidKey(b, turn, `step.${n}`), at: step.at, kind: 'words', text: step.text })
  }, [])
}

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
 * A turn as authored items and the entries after them: its prompt by its author (none for a prompt neither the user nor
 * a worker gave, `origin`), the worker's steps and answer with
 * the messages in its time among them (`messages`), then a `stopped` line when it failed, or what it does now (`live`)
 * when it is the latest and the worker works on it.
 */
const turnStream = (b: Brief, turn: Turn, hirer: string | undefined, latest: boolean, working: boolean, messages: StreamMessage[], sending: ReadonlySet<string>): { items: Authored[]; after: StreamEntry[] } => {
  const self: Author = { t: 'self' }
  const prompt: Authored[] = turn.origin ? [] : [{ by: promptAuthor(turn, hirer), item: { t: 'said', key: saidKey(b, turn, 'prompt'), at: turn.startedAt, kind: 'prompt', text: turn.prompt, ...(hirer && !turn.from && { hire: true }) } }]
  const before = messages.filter((m) => m.at < turn.startedAt)
  const answered = turn.answer === undefined ? Infinity : turn.answeredAt!
  const during = messages.filter((m) => m.at >= turn.startedAt && m.at < answered)
  const after = messages.filter((m) => m.at >= turn.startedAt && m.at >= answered)
  const steps = stepItems(b, turn, during, sending)
  const live = latest && working && turn.answer === undefined && turn.error === undefined
  const own = steps.filter((a) => a.by.t === 'self').map((a) => a.item)
  const running = live && own.at(-1)?.t === 'tools' ? own.at(-1) : undefined
  const answer: Authored[] = turn.answer === undefined ? [] : [{ by: self, item: { t: 'said', key: saidKey(b, turn, 'answer'), at: turn.answeredAt!, kind: 'answer', text: turn.answer } }]
  const mail = (ms: StreamMessage[]): Authored[] => ms.map((m) => ({ by: m.by, item: { t: 'message', key: messageKey(m.n), at: m.at, m } }))
  const items = [...mail(before), ...prompt, ...steps.filter((a) => a.item !== running), ...answer, ...mail(after)]
  const stopped: StreamEntry[] = turn.error === undefined ? [] : [{ t: 'stopped', key: saidKey(b, turn, 'error'), at: turn.answeredAt ?? turn.steps.at(-1)?.at ?? turn.startedAt, error: turn.error, latest }]
  return { items, after: live ? [{ t: 'live', ...liveOf(own, turn.startedAt) }] : stopped }
}

/** When an item ended, as far as the log says: a run of calls at its last call's end, anything else when it was said. */
const itemEnd = (item: RunItem) => (item.t === 'tools' ? Math.max(...item.calls.map(endOf)) : item.at)

/**
 * An item onto the entries `out` holds: into the run before it when `joins` allows and it is the same author's, on the
 * same day and within five minutes, else as a run of its own, after a day separator where the day changes.
 */
const placeInto = (out: StreamEntry[], { by, item }: Authored, joins: boolean) => {
  const alone = (i: RunItem) => i.t === 'sent' || i.t === 'message'
  const before = out.at(-1)
  const last = before?.t === 'run' ? before.items.at(-1) : undefined
  const lastAt = before && 'at' in before ? (last ? itemEnd(last) : before.at) : undefined
  const newDay = lastAt !== undefined && dayKey(lastAt) !== dayKey(item.at)
  if (joins && !newDay && before?.t === 'run' && sameAuthor(before.by, by) && item.at - lastAt! < RUN_MS && !alone(item) && !(last && alone(last))) before.items.push(item)
  else out.push(...(newDay ? [{ t: 'day' as const, at: item.at }] : []), { t: 'run', key: item.key, at: item.at, by, items: [item] })
}

/** Items gathered into runs onto the entries `out` holds. */
const runsInto = (out: StreamEntry[], items: Authored[]) => items.forEach((a) => placeInto(out, a, true))

/** Items gathered into runs onto the entries `out` holds, the first opening a run of its own: a turn begins there. */
const runsFrom = (out: StreamEntry[], [first, ...rest]: Authored[]) => {
  if (first) placeInto(out, first, false)
  runsInto(out, rest)
}

/** The messages in each turn's time, by the turn's place: a turn holds those from its start to the next turn's, the first those before it too. */
const byTurn = (turns: Turn[], messages: StreamMessage[]): StreamMessage[][] =>
  turns.map((turn, i) => messages.filter((m) => (i === 0 || m.at >= turn.startedAt) && (i === turns.length - 1 || m.at < turns[i + 1].startedAt)))

/**
 * A conversation's entries: each turn's items, with the messages in its time (`messages`), gathered into runs, the
 * lines a turn ends on after them. `hirer` names the worker whose launch prompt opened the conversation, said by the
 * latest prompt the user's side gave in it; a call that sent a message drawn is one of `sending`.
 */
export const conversationEntries = (b: Brief, hirer: string | undefined, latest: Turn | undefined, working: boolean, { messages, sending }: Mail): StreamEntry[] => {
  const hired = b.turns.findLastIndex((u) => !u.from && !u.origin)
  const each = byTurn(b.turns, messages)
  const entries: StreamEntry[] = []
  b.turns.forEach((turn, i) => {
    const { items, after } = turnStream(b, turn, i === hired ? hirer : undefined, turn === latest, working, each[i], sending)
    if (turn.origin && turn.origin !== 'notice') entries.push({ t: 'prompted', key: saidKey(b, turn, 'prompt'), at: turn.startedAt, origin: turn.origin, text: turn.prompt })
    const opensOwn = turn.origin && !items.length && after.some((e) => e.t === 'live')
    if (opensOwn) entries.push({ t: 'run', key: saidKey(b, turn, 'prompt'), at: turn.startedAt, by: { t: 'self' }, items: [] })
    if (turn.origin && !opensOwn) runsFrom(entries, items)
    else runsInto(entries, items)
    entries.push(...after)
  })
  return entries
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
 * false) has its conversations' entries left out. Each of the worker's messages (`mail`) goes to the conversation whose
 * time holds it: from its first turn to the next conversation's, the first conversation's holding those before it too.
 */
export const streamOf = (briefs: Brief[], hirer: (conversation: string) => string | undefined, working: boolean, drawn: (session: string) => boolean, mail: Mail): StreamPart[] => {
  const sessions = sessionsOf(briefs).toReversed()
  const latest = sessions.at(-1)?.threads.at(-1)?.turns.at(-1)
  const starts = sessions.flatMap((p) => p.threads.map((b) => b.turns[0]?.startedAt ?? Infinity))
  const mailOf = (place: number): Mail => ({
    sending: mail.sending,
    messages: mail.messages.filter((m) => (place === 0 || m.at >= starts[place]) && (place === starts.length - 1 || m.at < starts[place + 1])),
  })
  let place = 0
  return sessions.map(({ id, n, of, threads }) => {
    const current = n === of
    return {
      session: threads[0].session, n, of, current,
      conversations: threads.map((b, i) => {
        const own = mailOf(place++)
        return {
          brief: b,
          at: b.turns[0]?.startedAt ?? b.session.startedAt + b.at * 1000,
          opens: { ...(i === 0 && current && of > 1 && { session: { n, of, startedAt: threads[0].session.startedAt } }), ...(threads.length > 1 && { conversation: i + 1 }) },
          entries: drawn(id) || current ? conversationEntries(b, current ? hirer(b.id) : undefined, latest, working, own) : [],
        }
      }),
    }
  })
}

/** An author as a key: `you`, or a worker's callsign. */
export const authorKey = (by: Author) => (by.t === 'peer' ? by.callsign : by.t)

/** Whether an item is a message to or from the worker: a prompt, a message it sent another worker, or a message of messaging. */
const isMessage = (item: RunItem) => item.t === 'message' || item.t === 'sent' || (item.t === 'said' && item.kind === 'prompt')

/** Who an item of `isMessage` is with, as a key (`authorKey`): the prompt's or received message's author, the one a sent message went to. */
export const partyOf = (by: Author, item: RunItem): string | undefined => {
  if (item.t === 'message') return item.m.dir === 'received' ? authorKey(by) : item.m.other && authorKey(item.m.other)
  if (item.t === 'sent') return item.to.callsign
  return by.t === 'self' ? undefined : authorKey(by)
}

/** Entries with only messages in them (`isMessage`), those `with` a party when given; a day kept only where a run follows it. */
export const messagesOnly = (entries: StreamEntry[], withParty?: string): StreamEntry[] => {
  const runs = entries.flatMap((e): StreamEntry[] => {
    if (e.t === 'day') return [e]
    if (e.t !== 'run') return []
    const items = e.items.filter((item) => isMessage(item) && (withParty === undefined || partyOf(e.by, item) === withParty))
    return items.length ? [{ ...e, items }] : []
  })
  return runs.filter((e, i) => e.t !== 'day' || runs[i + 1]?.t === 'run')
}

/** The parties a stream's messages are with, the most messages first: each by key, as an author, and how many. */
export const participantsOf = (entries: StreamEntry[]): { key: string; by: Author; n: number }[] => {
  const counts = new Map<string, { key: string; by: Author; n: number }>()
  for (const e of entries) {
    if (e.t !== 'run') continue
    for (const item of e.items) {
      const key = isMessage(item) ? partyOf(e.by, item) : undefined
      if (key === undefined) continue
      const by: Author = key === 'you' ? { t: 'you' } : { t: 'peer', callsign: key }
      counts.set(key, { key, by, n: (counts.get(key)?.n ?? 0) + 1 })
    }
  }
  return [...counts.values()].sort((a, b) => b.n - a.n || a.key.localeCompare(b.key))
}

/** What began a turn a prompt of each origin but the notice opened, in words. */
const PROMPTED_WORDS: Record<Exclude<PromptOrigin, 'notice'>, string> = { task: 'Background task ended', schedule: 'Scheduled prompt', plugin: 'Prompted by a plugin' }

/**
 * A prompt that began a turn, as its quiet line says it: what began it (`what`), what it says in a line (`line`) and,
 * for a background command that failed, its exit code (`exit`). Claude's notification of a background command names
 * it in its summary, `Background command "<description>" completed (exit code 0)` or `… failed with exit code 1`;
 * any other prompt says its first line.
 */
export const promptedOf = (origin: Exclude<PromptOrigin, 'notice'>, text: string): { what: string; line: string; exit?: string } => {
  const summary = origin === 'task' ? /<summary>([\s\S]*?)<\/summary>/.exec(text)?.[1] : undefined
  const command = summary === undefined ? undefined : /^Background command "([\s\S]*)" (?:completed \(exit code (\d+)\)|failed with exit code (\d+))$/.exec(summary.trim())
  if (command) return command[3] === undefined ? { what: PROMPTED_WORDS.task, line: command[1] } : { what: 'Background task failed', line: command[1], exit: command[3] }
  return { what: PROMPTED_WORDS[origin], line: (summary ?? text).trim().split('\n')[0]! }
}

/** A tool name is cut past this many characters, its whole name kept for its tip. */
const TOOL_CHARS = 24

/** A tool's name as a line says it: an MCP tool by its own name, without its server's prefix, cut past `TOOL_CHARS`. */
export const toolName = (tool: string) => {
  const own = tool.startsWith('mcp__') ? tool.split('__').at(-1)! : tool
  return own.length > TOOL_CHARS ? `${sliceWhole(own, TOOL_CHARS - 1)}…` : own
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
