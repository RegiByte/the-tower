/**
 * A worker's messages as its brief's stream holds them: what it sent and what reached it, read from messaging's
 * activity (`messaging/activity?worker=`), each joined to the tool call that sent it. Pure functions over plain data;
 * `brief-stream.ts` slots the messages into runs by their time, and `brief.ts` draws them.
 *
 * A message the worker sent was written by one of its sessions (`by`) while a `tower m` call of that session ran. The
 * join matches it to a call of that session that ran when it was written: started at or before it, and ended no more
 * than `JOIN_SLACK_MS` before it, since a call's end is logged by a hook that can come a moment before the tower
 * wrote the message. A call that sent messages, or one that only read or cleared them (`tower m pending`, `react`,
 * `ack`), says nothing the stream doesn't: the stream draws the message, and the fate under each message says what
 * pending, reactions and acks did. Such a call is absorbed once it ended well; one that failed, and a send that wrote
 * nothing (the tower refused it), stay calls.
 */
import type { Turn } from '../bridge/turns.ts'
import type { MessagingReads, Names } from '../messaging/reads.ts'
import type { Author, ToolStep } from './brief-stream.ts'
import { threadHome } from './references.ts'

/** A message as messaging's activity read gives it. @since 2.177 */
export type ActivityMessage = MessagingReads['messaging/activity']['messages'][number]

/**
 * A worker's messages, as the brief reads them: the activity read's messages and names, and the key of the worker the
 * brief is of (`workerKeyOf`), which tells what it sent from what reached it. @since 2.177
 */
export type BriefMessages = { worker: string; messages: ActivityMessage[]; names: Names }

/**
 * A message in the stream: its number, when, its thread (`root`) and home, its words, whether the worker sent or
 * received it, who wrote it (`by`), whom it went to by name (`to`), where it was posted when that is not an inbox
 * (`place`, a channel or a document as a person names it), the thread's root when the thread holds more than this
 * message (`thread`), the one worker or the user on the other side (`other`), its reactions
 * grouped by emoji, its labels, and its fate: when the worker cleared a message it received, or when the last
 * recipient cleared one it sent (`cleared`), and whether a received one asked of the worker (`streamMessage`) still waits on it (`waiting`).
 */
export type StreamMessage = {
  n: number
  at: number
  root: number
  home: string
  text: string
  dir: 'sent' | 'received'
  by: Author
  to: string[]
  place?: string
  thread?: number
  other?: Author
  reactions: { emoji: string; by: string[] }[]
  labels: string[]
  cleared?: number
  waiting: boolean
  /** A received message the worker cleared without writing in its thread after it: it only acknowledged it. */
  acknowledged: boolean
  /** Where Messages opens it: its place, its thread and itself (`comms/home`'s arguments). */
  opens: string[]
}

/** A message's key in the stream: its number as people say it. */
export const messageKey = (n: number) => `m${n}`

/** How long after a call's logged end the message it sent can be written. */
export const JOIN_SLACK_MS = 2000

/** A piece of a command that reads or clears the worker's messages, or sends one. */
const MESSAGING_PIECE = /^tower m (react|unreact|ack|pending|label|unlabel|send|reply|post)\b/

/** A piece of a command that sends: one that wrote no message was refused, and keeps its call. */
const SEND_PIECE = /^tower m (send|reply|post)\b/

/**
 * The pieces a command runs one after another (`;`, `&&`), each trimmed, read past quotes: a `;` or `&&` inside
 * '…' or "…" is the words of a piece. A command whose every piece is a `tower m` word does nothing the messages drawn
 * don't say.
 */
export const piecesOf = (command: string): string[] => {
  const pieces: string[] = []
  let piece = ''
  let quote: string | undefined
  for (let i = 0; i < command.length; i++) {
    const c = command[i]!
    if (quote) (c === quote && (quote = undefined), piece += c)
    else if (c === "'" || c === '"') (quote = c, piece += c)
    else if (c === ';' || (c === '&' && command[i + 1] === '&')) (pieces.push(piece), piece = '', c === '&' && i++)
    else piece += c
  }
  return [...pieces, piece].map((p) => p.trim()).filter(Boolean)
}

/** A call's command as its line says it: its argument when the runtime described it, else its line. */
const commandOf = (call: ToolStep) => call.arg ?? call.line

const USER = 'user'

const inboxOwner = (home: string) => (home.startsWith('inbox:') ? home.slice('inbox:'.length) : undefined)

/** Who wrote a message, as a run's author: the user, the worker, or another worker by its name. */
const authorOf = (m: ActivityMessage, worker: string): Author =>
  m.w === worker ? { t: 'self' } : m.w === USER ? { t: 'you' } : { t: 'peer', callsign: m.author.name }

/**
 * Whom a message went to: the author of the message it answers (`answers`), an inbox's owner (when another wrote there),
 * those it addressed and, on a reply, those its thread's root addressed, each once without its own author; with none of
 * those, from an inbox's owner, those it reached; anywhere else no one by name.
 */
const toOf = (
  m: ActivityMessage,
  names: Names,
  answers: { w: string; name: string } | undefined,
  rootTo: { w: string; name: string }[] | undefined,
): { w: string; name: string }[] => {
  const owner = inboxOwner(m.home)
  const inbox = owner !== undefined && owner !== m.w ? [m.reached.find((p) => p.w === owner) ?? { w: owner, name: (names[m.home] ?? owner).replace(/^@/, '') }] : []
  const seen = new Set<string>()
  const named = [...(answers ? [answers] : []), ...inbox, ...(m.addressed ?? []), ...(rootTo ?? [])].filter(
    (p) => p.w !== m.w && !seen.has(p.w) && seen.add(p.w),
  )
  if (named.length) return named
  return owner === m.w ? m.reached : []
}

/**
 * A message read from the activity, as the stream holds it, for the worker `worker`; `answered`, whether the worker
 * wrote in its thread after it; `asked`, whether it reached the worker as one it should answer (addressed to it on the
 * message or its thread's root, in its inbox, a reply in an inbox thread it opened, or a reply to its own), not only
 * through a follow: only those wait on it; `answers`, the author of the message it answers, when the read holds it;
 * `rootTo`, whom its thread's root addressed on a reply, when the read holds it.
 */
export const streamMessage = (
  m: ActivityMessage,
  read: Pick<BriefMessages, 'worker' | 'names'>,
  answered: boolean,
  asked: boolean,
  answers?: { w: string; name: string },
  rootTo?: { w: string; name: string }[],
): StreamMessage => {
  const sent = m.w === read.worker
  const to = toOf(m, read.names, answers, rootTo)
  const others = sent ? to.filter((p) => p.w !== read.worker) : [m.author]
  const mine = m.reached.find((p) => p.w === read.worker)
  const clears = m.reached.map((p) => p.clearedAt)
  const cleared = sent ? (m.reached.length && clears.every((c) => c !== undefined) ? Math.max(...(clears as number[])) : undefined) : mine?.clearedAt
  return {
    n: m.n, at: Date.parse(m.at), root: m.root, home: m.home, text: m.text,
    dir: sent ? 'sent' : 'received',
    by: authorOf(m, read.worker),
    to: to.map((p) => p.name),
    ...(inboxOwner(m.home) === undefined && { place: read.names[m.home] ?? m.home }),
    ...(m.threadSize > 1 && { thread: m.root }),
    ...(others.length === 1 && { other: others[0].w === USER ? { t: 'you' as const } : { t: 'peer' as const, callsign: others[0].name } }),
    reactions: (m.reactions ?? []).filter((r) => r.by.length).map((r) => ({ emoji: r.emoji, by: r.by.map((p) => p.name) })),
    labels: (m.labels ?? []).map((l) => l.word),
    ...(cleared !== undefined && { cleared }),
    waiting: !sent && asked && mine !== undefined && mine.clearedAt === undefined,
    acknowledged: !sent && mine?.clearedAt !== undefined && !answered,
    opens: [threadHome(m.home, m.w, read.worker), `m${m.root}`, `m${m.n}`],
  }
}

/** The worker's messages in the stream, in time order. */
export const streamMessages = (read: BriefMessages): StreamMessage[] => {
  const lastSent = new Map<number, number>()
  for (const m of read.messages) if (m.w === read.worker) lastSent.set(m.root, Math.max(lastSent.get(m.root) ?? 0, m.n))
  const answered = (m: ActivityMessage) => (lastSent.get(m.root) ?? 0) > m.n
  const byNumber = new Map(read.messages.map((m) => [m.n, m]))
  const rootOf = (m: ActivityMessage) => (m.t === 'reply' ? byNumber.get(m.root) : undefined)
  const asked = (m: ActivityMessage) => {
    const root = rootOf(m)
    return (
      !!m.addressed?.some((p) => p.w === read.worker) ||
      inboxOwner(m.home) === read.worker ||
      (m.t === 'reply' &&
        (byNumber.get(m.re)?.w === read.worker ||
          !!root?.addressed?.some((p) => p.w === read.worker) ||
          (inboxOwner(m.home) !== undefined && root?.w === read.worker)))
    )
  }
  const answers = (m: ActivityMessage) => (m.t === 'reply' ? byNumber.get(m.re)?.author : undefined)
  return read.messages
    .map((m) => streamMessage(m, read, answered(m), asked(m), answers(m), rootOf(m)?.addressed))
    .sort((a, b) => a.at - b.at || a.n - b.n)
}

/** A call where the join looks: its key (`<session>:<call>`), its session, its command, and when it started and ended. */
type Placed = { key: string; session: string; command: string; at: number; end: number }

/**
 * Each session's calls in time order, each ending when its end was logged (`endedAt`), else when its duration says,
 * else when the session's next call started; one still running, and the last of those, never.
 */
const placedCalls = (turns: Turn[]): Map<string, Placed[]> => {
  const bySession = new Map<string, Extract<Turn['steps'][number], { t: 'tool' }>[]>()
  for (const turn of turns) for (const s of turn.steps) {
    if (s.t !== 'tool') continue
    const own = bySession.get(turn.session)
    if (own) own.push(s)
    else bySession.set(turn.session, [s])
  }
  return new Map([...bySession].map(([session, steps]) => {
    const calls = steps.toSorted((a, b) => a.at - b.at)
    return [session, calls.map((s, i) => {
      const end = s.outcome === 'running' ? Infinity : (s.endedAt ?? (s.ms !== undefined ? s.at + s.ms : (calls[i + 1]?.at ?? Infinity)))
      return { key: `${session}:${s.id}`, session, command: commandOf(s), at: s.at, end }
    })]
  }))
}

/**
 * The calls of a session's (`placedCalls`) that ran at `at`: started at or before it, and ended at most `JOIN_SLACK_MS`
 * before it. `reach` holds, for each call, the latest end of it and those started before it, so the walk back from the
 * last call started by `at` stops where no earlier call still ran.
 */
const ranAt = (calls: Placed[], reach: number[], at: number): Placed[] => {
  let lo = 0
  let hi = calls.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (calls[mid]!.at <= at) lo = mid + 1
    else hi = mid
  }
  const ran: Placed[] = []
  for (let i = lo - 1; i >= 0 && reach[i]! + JOIN_SLACK_MS >= at; i--) if (calls[i]!.end + JOIN_SLACK_MS >= at) ran.push(calls[i]!)
  return ran.reverse()
}

/** A command that can write a message: one that runs `tower`. */
const SENDS = /\btower\b/

/** A sent message as the join reads it: its number, when, the session that wrote it, and words its command would hold. */
export type Sent = { n: number; at: number; by: string; hints: string[] }

/** How many of a message's words a command holds. */
const hintsIn = (command: string, hints: string[]) => hints.filter((h) => command.includes(h)).length

/**
 * Each sent message's call, by the message's number, one to one where it can: in number order, of the calls of the
 * session that wrote it (`by`) that ran when it was written (started at or before it, ended at most `JOIN_SLACK_MS`
 * before it), one whose line runs `tower` (a line is a command's first: a later line can run it too), then the one
 * whose command holds most of its words (`hints`: whom it went to, the message it answers, its first words), then one
 * no earlier message took, then the earliest started. Calls run side by side, so several sends at once each get their
 * own; a call that sent several (a loop) takes the rest. A message no call holds is left out. Joining a call that does
 * more absorbs nothing (`absorbed`).
 */
export const joinSent = (turns: Turn[], sent: Sent[]): Map<number, string> => {
  const sessions = new Map([...placedCalls(turns)].map(([session, calls]) => {
    let latest = -Infinity
    return [session, { calls, reach: calls.map((c) => (latest = Math.max(latest, c.end))) }]
  }))
  const joined = new Map<number, string>()
  const taken = new Set<string>()
  for (const m of [...sent].sort((a, b) => a.n - b.n)) {
    const session = sessions.get(m.by)
    const ran = session ? ranAt(session.calls, session.reach, m.at) : []
    const rank = (c: Placed) => [SENDS.test(c.command) ? 0 : 1, -hintsIn(c.command, m.hints), taken.has(c.key) ? 1 : 0, c.at]
    const call = ran.sort((a, b) => {
      const [x, y] = [rank(a), rank(b)]
      return x.reduce((d, v, i) => d || v - y[i], 0)
    })[0]
    if (call) (joined.set(m.n, call.key), taken.add(call.key))
  }
  return joined
}

/**
 * Whether a call is absorbed by the messages drawn: it ended well, its command is worded whole (not `clipped`), every
 * piece of it is a `tower m` word, and a call that sends sent one of them. Any other work in a command keeps its call,
 * and so does a command whose later lines or end the stream can't read.
 */
export const absorbed = (call: ToolStep, key: string, sending: ReadonlySet<string>) => {
  const pieces = piecesOf(commandOf(call))
  return call.outcome === 'ok' && !call.clipped && pieces.length > 0 && pieces.every((p) => MESSAGING_PIECE.test(p)) && (sending.has(key) || !pieces.some((p) => SEND_PIECE.test(p)))
}

/** How many of a message's first characters its hints hold. */
const TEXT_HINT = 24

/** The sent messages of a read with the session that wrote each and the words its command would hold, for `joinSent`. */
export const sentOf = (read: BriefMessages): Sent[] =>
  read.messages.filter((m) => m.w === read.worker).map((m) => ({
    n: m.n, at: Date.parse(m.at), by: m.by,
    hints: [
      ...(m.addressed ?? []).map((p) => `@${p.name}`),
      ...(read.names[m.home]?.startsWith('#') ? [read.names[m.home]!] : []),
      ...(m.t === 'reply' ? [`m${m.re}`] : []),
      m.text.trim().split('\n')[0]!.slice(0, TEXT_HINT),
    ].filter(Boolean),
  }))
