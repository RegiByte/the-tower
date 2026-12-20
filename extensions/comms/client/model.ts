/**
 * The pure part of Messages: what messaging's reads answer, as far as Messages reads them, where a location's args put
 * the viewer, and how a home's messages read as threads, runs and days. Nothing here reads or writes.
 */

/** A worker, the user or an extension as messaging's reads name it (`Party` in `/schema`). */
export type Party = { w: string; name: string; onDuty: boolean; live: boolean }

/** A message as messaging's reads give it (`MessageView` in `/schema`), the parts Messages draws. */
export type MessageView = {
  n: number
  at: string
  t: 'post' | 'reply'
  text: string
  root: number
  home: string
  author: Party
  addressed?: Party[]
  reactions?: { emoji: string; by: Party[] }[]
}

/** The user as messaging names them, as an author and as a reader. */
export const USER = 'user'

/** The place that is no home: what waits on the user, across every home. */
export const WAITING = 'waiting'

/**
 * Where the viewer is, as the location's args name it: a home (`channel:2`, `doc:…`, `path:…`, `@<worker key>` for the
 * direct messages with a worker, or `waiting`), and the thread open beside it, by its root's number.
 */
export type Place = { home: string; open?: number }

export const placeOf = (args: readonly string[] | undefined): Place => {
  const [home = WAITING, open] = args ?? []
  const n = open === undefined ? NaN : Number(open.replace(/^m/, ''))
  return Number.isInteger(n) && n > 0 ? { home, open: n } : { home }
}

export const argsOf = (place: Place): string[] => (place.open === undefined ? [place.home] : [place.home, `m${place.open}`])

/** Whether a home is the direct messages with a worker, named by its key. */
export const isDirect = (home: string) => home.startsWith('@')

/** Whether the user can follow a home: a channel, a document or a path; never an inbox or the direct messages. */
export const followable = (home: string) => /^(channel|doc|path):/.test(home)

export const atOf = (m: MessageView) => Date.parse(m.at)

/** A thread as a home lists it: its root, and its replies in order. */
export type Thread = { root: MessageView; replies: MessageView[] }

/**
 * The threads among `messages` (a home's history, in `n` order), by their roots' order. A reply whose root is on an
 * earlier page than the one read has no root here: its thread opened before what was read, and is left out.
 */
export const threadsOf = (messages: readonly MessageView[]): Thread[] => {
  const threads = new Map<number, Thread>()
  for (const m of messages) {
    if (m.n === m.root) threads.set(m.n, { root: m, replies: [] })
    else threads.get(m.root)?.replies.push(m)
  }
  return [...threads.values()]
}

/** The authors of a thread's replies, each once, the latest first. */
export const repliersOf = (thread: Thread): Party[] => {
  const seen = new Map<string, Party>()
  for (const r of [...thread.replies].reverse()) if (!seen.has(r.author.w)) seen.set(r.author.w, r.author)
  return [...seen.values()]
}

/** How close two messages by one author must be for the later to read as more of the same. */
const RUN_MS = 5 * 60 * 1000

/** A local day's key, so the messages of one day share a heading. */
export const dayKey = (at: number) => new Date(at).toDateString()

/** A thread as a home's list draws it: the day it starts when that differs from the one before, and whether it continues the one before. */
export type Row = Thread & { day?: string; cont: boolean }

/**
 * A home's threads as the list draws them. A thread continues the one before (`cont`) when one author wrote both
 * within five minutes on the same day and the one before has no replies under it.
 */
export const rowsOf = (threads: readonly Thread[]): Row[] =>
  threads.map((t, i) => {
    const before = threads[i - 1]
    const at = atOf(t.root)
    const day = before && dayKey(atOf(before.root)) === dayKey(at) ? undefined : dayKey(at)
    const cont = !!before && !day && before.root.author.w === t.root.author.w && before.replies.length === 0 && at - atOf(before.root) < RUN_MS
    return { ...t, ...(day && { day }), cont }
  })

/** A day's heading: Today, Yesterday, or its weekday and date. */
export const dayLabel = (day: string, now: number) => {
  if (day === dayKey(now)) return 'Today'
  if (day === dayKey(now - 24 * 3600 * 1000)) return 'Yesterday'
  return new Date(day).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })
}

/** A message's time of day, `15:02`. */
export const clockOf = (m: MessageView) => new Date(atOf(m)).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/**
 * The other side of a direct message to or from the user: its author, or the worker it was sent to when the user
 * wrote it.
 */
export const otherOf = (m: MessageView): Party | undefined => (m.author.w === USER ? m.addressed?.find((p) => p.w !== USER) : m.author)

/**
 * What a reply in a thread answers and clears: it answers the latest of the user's pending messages in it, so its
 * author hears back, else the root; it clears every message in the thread pending for the user.
 */
export const replyOf = (thread: Thread, pending: ReadonlySet<number>): { re: number; ack: number[] } => {
  const waiting = [thread.root, ...thread.replies].filter((m) => pending.has(m.n)).map((m) => m.n)
  return { re: waiting.at(-1) ?? thread.root.n, ack: waiting }
}

/** Why a message reached the user, as `messaging/pending` names its reasons, in a few words. */
export const reasonWords = (reasons: readonly string[]): string => {
  const words = reasons.map((r) =>
    r === 'to' ? 'addressed to you' : r === 'inbox' ? 'sent to you' : r === 'direct' ? 'a direct message' : r === 'reply' ? 'a reply to you' : r.startsWith('follow ') ? 'in what you follow' : r,
  )
  return [...new Set(words)].join(', ')
}

/**
 * The place a message's thread belongs to, as Messages names places: its home, except a direct message's, which lives
 * in an inbox (`inbox:user`, or `inbox:<worker key>` where the user was reached in a worker's) and belongs to the
 * direct messages with the worker on the other side, `@<worker key>`.
 */
export const homeOf = (m: MessageView): string => {
  if (!m.home.startsWith('inbox:')) return m.home
  const owner = m.home.slice('inbox:'.length)
  const other = owner === USER ? otherOf(m)?.w : owner
  return other ? `@${other}` : m.home
}
