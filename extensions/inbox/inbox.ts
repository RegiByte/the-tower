/**
 * The Inbox: what wants the viewer and what is new to them, derived from the board and their marks (`marks.ts`), nothing
 * stored of its own. What needs them comes first, in the board's order: a worker's ask or failure (`board.waiting`), an
 * extension's ask (`board.asks`, added by the client's `inboxOf`), a worker stranded on duty. What is new follows, newest
 * first: a worker's answers they haven't seen (the core's finished, `waitsOnYouOf`), a document a worker showed after
 * they last read it. What they are done with is left out, and so is what workers long gone home showed but a pinned
 * document (`retention.ts`). A review note is messaging's: it reaches the viewer as any thread's message does, as their
 * pending mail. Pure.
 */
import type { Board, Card, CardShown, FinishedWait } from '/lib/board.js'
import { cardsOf, isSubjectHome, workerKeyOf, type ThreadKinds } from '/lib/board.js'
import { shownKey, waitsOnYouOf } from '/lib/cards.js'
import { isNews, readSince, type Marks, type Read } from './marks.ts'
import { latestOf, workerCard, type Forgotten } from './retention.ts'

/**
 * One item of the Inbox. Every item has `key`, which names it alone and is what Done keeps, and `id`, the same, by
 * which a list of them is diffed item by item (`/lib/board-patch.js`); `at`, when it happened (epoch
 * ms); and `subject`, the key of the subject opening it shows (`card:<id>`, `shown:<card>/<at>`, an extension ask's). `ask`: a worker waits on an answer or a screen, `key`
 * its wait's. `failed`: its turn failed. `offer`: an extension asks, `key` the ask's (`<cap>:<key>`). `stranded`: a
 * worker on duty stopped while nobody meant it to. `answer`: a finished worker (`board.finished`), `unread` its turns
 * the viewer hasn't seen, up to `turns`. `shown`: a document a worker showed after the viewer last read it. `mail`: a message `m` still pending for the user in the tower's
 * messaging, by `author` (a callsign, the user's name or an extension's), its `text`, `where` its place as messaging
 * names it (a subject home by its subject's name); `subject` the subject its place is the home of (a checkout's
 * review), else its author's card, else the message's own key.
 */
export type InboxItem = Keyed &
  (
    | { t: 'ask' | 'failed' | 'offer' | 'stranded' | 'shown'; at: number; subject: string }
    | { t: 'mail'; at: number; subject: string; m: number; author: string; text: string; where: string }
    | { t: 'answer'; at: number; subject: string; unread: number; turns: number }
  )

type Keyed = { key: string; id: string }

/** An item's `key` and its `id`, the same. */
export const keyed = (key: string): Keyed => ({ key, id: key })

/** Whether `item` waits on the viewer, as against news they read when they like. */
export const needsYou = (item: InboxItem) => item.t === 'ask' || item.t === 'failed' || item.t === 'offer' || item.t === 'stranded' || item.t === 'mail'

/**
 * A message pending for the user, as messaging's `messaging/pending` read gives it (`worker: @user`): what the Inbox
 * reads of it, `home` the place it was written at.
 */
export type Mail = { n: number; at: string; text: string; home: string; author: { w: string; name: string } }

/** A mail item's key: Done on it acknowledges the message in messaging, which keeps what is pending. */
export const mailKey = (m: number) => `mail:${m}`

/** The message a mail item's key stands for, `undefined` for any other key. */
export const mailOf = (key: string): number | undefined => {
  const m = /^mail:([1-9]\d*)$/.exec(key)
  return m ? Number(m[1]) : undefined
}

/**
 * What the user's pending message `msg` opens: the subject its home is the home of, of one of `kinds` (a review round
 * opens its checkout's review), else `card`, its author's latest, else the message itself.
 */
export const mailSubjectOf = (msg: Mail, card: Card | undefined, kinds: ThreadKinds): string =>
  isSubjectHome(msg.home, kinds) ? msg.home : card ? cardKey(card) : `m${msg.n}`

/** The user's pending message `msg` as an Inbox item, opening `subject`, its place named by `names`, as messaging names homes. */
export const mailItemOf = (msg: Mail, subject: string, names: Record<string, string>): InboxItem => ({ t: 'mail', ...keyed(mailKey(msg.n)), at: Date.parse(msg.at), subject, m: msg.n, author: msg.author.name, text: msg.text, where: names[msg.home] })

/**
 * The user's pending messages as Inbox items, oldest first, each opening what `mailSubjectOf` finds among `cards` and the
 * board's thread kinds, `kinds`; `names`, messaging's names of their homes, as `messaging/pending` answers them.
 */
export const mailItemsOf = (mail: Mail[], cards: Card[], kinds: ThreadKinds, names: Record<string, string>): InboxItem[] =>
  mail.map((msg) => mailItemOf(msg, mailSubjectOf(msg, cards.find((c) => workerKeyOf(c) === msg.author.w && !c.continuedBy), kinds), names))

/**
 * `items` with the user's pending messages, `mail`, among what needs them: after the workers' and extensions' asks and
 * stranded workers, before the news. Messaging keeps them, not the board, so a renderer reads them apart and joins them here.
 */
export const withMail = (items: InboxItem[], mail: InboxItem[]): InboxItem[] => [...items.filter(needsYou), ...mail, ...items.filter((i) => !needsYou(i))]

/** The key of a worker's unread answers up to `turns`: Done on it reads the worker up to them. */
export const answerKey = (workerKey: string, turns: number) => `answer:${workerKey}@${turns}`

/** The read an answer's key stands for, `undefined` for any other key. */
export const answerRead = (key: string): { worker: string; turns: number } | undefined => {
  const m = /^answer:(.+)@(\d+)$/.exec(key)
  return m ? { worker: m[1], turns: Number(m[2]) } : undefined
}

/**
 * Whether an answer's key still stands for a read, though its item may have moved on since the viewer saw it (its
 * worker answered again): its worker is known and has run at least those turns, through its resumes (its latest card). `card`: one session's card (`ctx.card`).
 */
export const answerHeld = (key: string, card: (session: string) => Card | undefined): boolean => {
  const read = answerRead(key)
  return read !== undefined && read.turns <= (latestOf(card, workerCard(card, read.worker))?.turns ?? -1)
}

const cardKey = (c: Card) => `card:${c.id}`
const shownItemKey = (s: CardShown) => `shown:${shownKey(s)}`

/** What needs the viewer of the workers, as every renderer counts it (`waitsOnYouOf`): their asks and failures, then those stranded on duty. */
const needItems = (board: Board): InboxItem[] => {
  const { waits, stranded } = waitsOnYouOf(board)
  return [
    ...waits.map((w): InboxItem => ({ t: w.reason === 'failed' ? 'failed' : 'ask', ...keyed(w.key), at: w.since, subject: `card:${w.id}` })),
    ...stranded.map((s): InboxItem => ({ t: 'stranded', ...keyed(s.key), at: s.since, subject: `card:${s.id}` })),
  ]
}

/**
 * The news of `c`: its answer while it is `finished` (the core's, what the user dismissed left out), and what it showed
 * past the viewer's mark; of a worker `forgotten`, only the showings it keeps.
 */
const newsOf = (c: Card, marks: Marks, finished: FinishedWait | undefined, forgotten: Forgotten): InboxItem[] => {
  const gone = forgotten.workers.has(workerKeyOf(c))
  const answer: InboxItem[] = finished ? [{ t: 'answer', ...keyed(answerKey(workerKeyOf(c), c.turns)), at: finished.since, subject: cardKey(c), unread: finished.unseen ?? 0, turns: c.turns }] : []
  const shown = c.shown.filter((s) => (!gone || forgotten.kept.has(shownKey(s))) && !readSince(marks, c, s.at)).map((s): InboxItem => ({ t: 'shown', ...keyed(shownItemKey(s)), at: s.at, subject: `shown:${c.id}/${s.at}` }))
  return [...answer, ...shown]
}

/**
 * The Inbox on `board` but the extensions' asks, which a board fold doesn't see: needs first in the board's order, then
 * news newest first, what the viewer is done with left out, the news of the workers snoozed (`board.snoozed`) until
 * they wake, and the news of the workers `forgotten`.
 */
export const itemsOf = (board: Board, marks: Marks, forgotten: Forgotten): InboxItem[] => {
  const cards = cardsOf(board)
  const needs = needItems(board)
  const finished = new Map(waitsOnYouOf(board).finished.map((w) => [w.id, w]))
  const snoozed = new Set(board.snoozed.map((s) => s.id))
  const news = [...cards.filter((c) => !snoozed.has(c.id)).flatMap((c) => newsOf(c, marks, finished.get(c.id), forgotten))].sort((a, b) => b.at - a.at)
  return [...needs, ...news.filter((i) => !(i.key in marks.done))]
}

/** What clearing takes: the workers to see, each by its key up to the turns the viewer saw. */
export type Clearing = { workers: Record<string, number> }

/**
 * What clears `news`, Inbox items as the viewer saw them on `board`: each worker they are about, up to its turns as the
 * board gave them.
 */
export const clearingInputOf = (board: Board, news: InboxItem[]): Clearing => {
  const cards = cardsOf(board)
  const cardOf = (i: InboxItem) => cards.find((c) => i.subject === cardKey(c) || i.subject.startsWith(`shown:${c.id}/`))
  const about = news.flatMap((i) => (i.t === 'answer' || i.t === 'shown' ? (cardOf(i) ?? []) : []))
  return { workers: Object.fromEntries(about.map((c) => [workerKeyOf(c), c.turns])) }
}

/**
 * What a clear writes on `board` now, of what the viewer asked to clear (`asked`): each worker still on the board whose
 * seeing up to the turns they saw tells something. A turn that came after they looked stays news; a worker gone from
 * the board has nothing to clear.
 */
export const clearingOf = (board: Board, marks: Marks, asked: Clearing): Read => {
  const byKey = new Map(cardsOf(board).map((c) => [workerKeyOf(c), c]))
  const workers = Object.entries(asked.workers).filter(([key, turns]) => {
    const c = byKey.get(key)
    return c !== undefined && isNews(marks, c, turns)
  })
  return { workers: Object.fromEntries(workers) }
}
