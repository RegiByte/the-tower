import { threadHome, type DocumentLink } from '/lib/view.js'
import type { Board } from '/lib/board.js'
import { dayKey, timeOfDay } from '/lib/words.js'
import type { MentionPlace } from '/lib/mentions.js'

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
  documents?: DocumentLink[]
  images?: { src: string; w: number; h: number }[]
  addressed?: Party[]
  reactions?: { emoji: string; by: Party[] }[]
  labels?: Label[]
  refs?: Ref[]
  subjects?: SubjectView[]
}

/** A message's source (`Ref` in `/schema`): a message, a subject by its key, a link. */
export type Ref = { t: 'message'; m: number; quote?: string } | { t: 'subject'; id: string; quote?: string; where?: string } | { t: 'link'; href: string }

/** A subject a message names, as a read found it (`SubjectView` in `/schema`). */
export type SubjectView = { key: string; kind: string; name: string; where?: string; gone?: string; open?: string }

/** What a label points at (`Ref` in `/schema`): a link, a message, or a subject by its key. */
export type LabelRef = { t: 'link'; href: string } | { t: 'message'; m: number } | { t: 'subject'; id: string }

/** A label on a message as messaging's reads give it (`LabelView` in `/schema`). */
export type Label = { word: string; ref?: LabelRef; by: Party; at: string }

/** The user as messaging names them, as an author and as a reader. */
export const USER = 'user'

/** The place that is no home: what waits on the user, across every home. */
export const WAITING = 'waiting'

/**
 * Where the viewer is, as the location's args name it: a home (`channel:2`, `doc:…`, `path:…`, `@<worker key>` for the
 * direct messages with a worker, or `waiting`), the thread open beside it, by its root's number, and the message in it
 * the viewer was sent to, shown on arrival.
 */
export type Place = { home: string; open?: number; at?: number }

const numberOf = (arg: string | undefined) => {
  const n = arg === undefined ? NaN : Number(arg.replace(/^m/, ''))
  return Number.isInteger(n) && n > 0 ? n : undefined
}

export const placeOf = (args: readonly string[] | undefined): Place => {
  const [home = WAITING, ...rest] = args ?? []
  const [open, at] = rest.map(numberOf)
  if (open === undefined) return { home }
  return at === undefined ? { home, open } : { home, open, at }
}

export const argsOf = ({ home, open, at }: Place): string[] =>
  open === undefined ? [home] : at === undefined ? [home, `m${open}`] : [home, `m${open}`, `m${at}`]

/** Whether a home is the direct messages with a worker, named by its key. */
export const isDirect = (home: string) => home.startsWith('@')

/**
 * A document's discussion as the tower names a document: by its file's name, and where it lives, its floor and its path
 * in its repo for a `doc:<floor>/<repo>/<path>` home, its absolute path for a `path:` one. Undefined for any other home.
 */
export const documentWords = (home: string): { name: string; where: string } | undefined => {
  if (home.startsWith('path:')) return { name: home.slice('path:'.length).split('/').at(-1)!, where: home.slice('path:'.length) }
  if (!home.startsWith('doc:')) return undefined
  const [floor, , ...path] = home.slice('doc:'.length).split('/')
  return { name: path.at(-1)!, where: `${floor} · ${path.join('/')}` }
}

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

/** A message's time of day, `3:02 PM`. */
export const clockOf = (m: MessageView) => timeOfDay(atOf(m))

/** Where a Messages composer writes, as mentions rank by it (`MentionPlace` of `/lib/mentions.js`), less the thread it answers. */
export type MentionHome = Omit<MentionPlace, 'thread'>

/** The addressee a mention in a message's text names (`HERMES-43`, `user` or a worker key), as the message's read names it now. */
export const mentionedIn = (m: MessageView, word: string): Party | undefined => m.addressed?.find((p) => p.w === word || p.name === word)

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

/** The first line a Reply on message `n` starts a thread's box with. */
export const aboutLine = (n: number): string => `About m${n}\n`

const ABOUT = /^About m(\d+)(?:\n|$)/

/** The length of the `aboutLine` that starts `text`, 0 when none does. */
export const aboutLength = (text: string): number => ABOUT.exec(text)?.[0].length ?? 0

/**
 * The message of `thread` a reply's text says it is about on its first line (`aboutLine`), so its author hears back;
 * none when the line is gone, names a message outside the thread, or names one of the user's own, whose author a
 * reply never reaches.
 */
export const aboutIn = (thread: Thread, text: string): number | undefined => {
  const n = Number(ABOUT.exec(text)?.[1])
  return [thread.root, ...thread.replies].some((m) => m.n === n && m.author.w !== USER) ? n : undefined
}

/** Why a message reached the user, as `messaging/pending` names its reasons, in a few words. */
export const reasonWords = (reasons: readonly string[]): string => {
  const words = reasons.map((r) =>
    r === 'to' ? 'addressed to you' : r === 'inbox' ? 'sent to you' : r === 'direct' ? 'a direct message' : r === 'reply' ? 'a reply to you' : r.startsWith('follow ') ? 'in what you follow' : r,
  )
  return [...new Set(words)].join(', ')
}

export const homeOf = (root: MessageView): string => threadHome(root.home, root.author.w, otherOf(root)?.w)

/**
 * The place of each message's thread, by its root where `messages` hold it: a reply in a direct message's thread
 * belongs where its root does, whoever wrote it. A message whose root isn't among them is placed by itself.
 */
export const placesOf = (messages: readonly MessageView[]): ((m: MessageView) => string) => {
  const roots = new Map(messages.filter((m) => m.n === m.root).map((m) => [m.n, m]))
  return (m) => homeOf(roots.get(m.root) ?? m)
}

/** A worker the user has direct messages with, and the number of their latest message there. */
export type Partner = { party: Party; latest: number }

/**
 * The workers the user has direct messages with, the latest first, each with the number of the newest message in its
 * place among `messages` (the user's inbox) and `waiting`, so whatever waits on the user has a place to be read. A
 * message is placed by `placeOf`, by itself when its thread's root is among neither. A worker is named as the message
 * names it, by its key where none does, until the board names it.
 */
export const partnersOf = (messages: readonly MessageView[], waiting: readonly MessageView[], placeOf: (m: MessageView) => string): Partner[] => {
  const latest = new Map<string, Partner>()
  for (const m of [...messages, ...waiting]) {
    const place = placeOf(m)
    const w = place.slice(1)
    const was = latest.get(w)
    if (!place.startsWith('@') || (was && was.latest >= m.n)) continue
    const party = [m.author, ...(m.addressed ?? [])].find((p) => p.w === w) ?? was?.party ?? { w, name: w, onDuty: false, live: false }
    latest.set(w, { party, latest: m.n })
  }
  return [...latest.values()].sort((a, b) => b.latest - a.latest)
}

/** How far the user read each place, and the places they muted, as the Inbox keeps them (`HomesSeen` of `/x/inbox/inbox.js`). */
export type Seen = { since: number; seen: Record<string, number>; muted: string[]; closed: Record<string, number> }

/** The newest message's number among `messages`, 0 when there are none. */
export const latestOf = (messages: readonly MessageView[]): number => messages.reduce((n, m) => Math.max(n, m.n), 0)

/**
 * How many of `messages`, a place's latest, are new to the user: written by someone else after the place's mark, and
 * after the Inbox began keeping marks (`since`), before which nothing is news. None in a place they muted.
 */
export const unreadIn = (messages: readonly MessageView[], seen: Seen, home: string): number => {
  if (seen.muted.includes(home)) return 0
  const mark = seen.seen[home] ?? 0
  return messages.filter((m) => m.n > mark && m.author.w !== USER && atOf(m) >= seen.since).length
}

/**
 * The tower-wide collection that keeps the files attached to messages. A message names each by its path, in its text,
 * so every reader of the log, on any runtime, reads it as a path.
 */
export const ATTACHMENTS = 'comms.attachments'

export { TOWER_WIDE } from '/lib/board.js'

/** Where the attachments collection keeps its files, as the board has it. */
export const attachmentsDir = (board: Board): string | undefined => board.collections.find((c) => c.id === ATTACHMENTS)?.dir

/**
 * A file attached to a message, as its text carries it: markdown's image for an image, a link for any other file. The
 * path goes in angle brackets only when a space or bracket in it would end a plain one.
 */
export const attachmentLine = (name: string, path: string, image: boolean): string =>
  `${image ? '!' : ''}[${name.replace(/[[\]\\]/g, '\\$&')}](${/[\s()<>]/.test(path) ? `<${path}>` : path})`

/** A message's text with its attachments after its words, one a line. */
export const withAttachments = (text: string, lines: readonly string[]): string => [text, lines.join('\n')].filter(Boolean).join('\n\n')

/** A fact of messaging's log as `tower.messaging` hands it on, the parts that say what it touches. */
export type FactSeen = { t: string; w: string; home?: string; root?: number; m?: number; on?: string; reach?: Record<string, string[]> }

/**
 * What a view of Messages draws from messaging's log, as a fact can change it: the homes whose messages it lists, the
 * threads by root whose replies it shows, the messages whose reactions and labels it shows, and whether it lists every
 * message that reaches the user.
 */
export type Drawn = { homes: ReadonlySet<string>; roots: ReadonlySet<number>; messages: ReadonlySet<number>; reached: boolean }

/**
 * Whether `fact` can change what a view draws (`drawn`), so the view reads its place again: anything the user did,
 * which clears what waits on them and changes what they follow; a message at one of its homes or in one of its
 * threads, or reaching the user where it lists those; a reaction or label on a message it shows; a follow at one of
 * its homes or threads; and any other kind, a channel opened or described, a worker's session retired. Another
 * worker's ack or cooldown changes nothing a view draws.
 */
export const changesDrawn = (fact: FactSeen, drawn: Drawn): boolean => {
  if (fact.w === USER) return true
  switch (fact.t) {
    case 'post':
    case 'reply':
      return drawn.homes.has(fact.home!) || drawn.roots.has(fact.root!) || (drawn.reached && USER in (fact.reach ?? {}))
    case 'react':
    case 'unreact':
    case 'label':
    case 'unlabel':
      return drawn.messages.has(fact.m!)
    case 'ack':
    case 'cooldown':
      return false
    case 'follow':
    case 'unfollow':
      return drawn.homes.has(fact.on!) || [...drawn.roots].some((root) => fact.on === `thread:${root}`)
    default:
      return true
  }
}
