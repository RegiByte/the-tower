/**
 * The Inbox: what wants the viewer and what is new to them, derived from the board and their marks (`marks.ts`), nothing
 * stored of its own. What needs them comes first, in the board's order: a worker's ask or failure (`board.waiting`), an
 * extension's ask (`board.asks`, added by the client's `inboxOf`), a worker stranded on duty. What is new follows, newest
 * first: a worker's answers they haven't seen (the core's finished, `waitsOnYouOf`), a document a worker showed after
 * they last read it, a review note someone else left. What they are done with is left out, and so is what workers long
 * gone home showed but a pinned document, and their review notes (`retention.ts`). Pure.
 */
import type { Board, Card, CardShown, FinishedWait, Floor } from '/lib/board.js'
import { cardsOf, workerKeyOf } from '/lib/board.js'
import { shownKey, waitsOnYouOf } from '/lib/cards.js'
import { isNews, readSince, type Marks, type Read } from './marks.ts'
import { latestOf, workerCard, type Forgotten } from './retention.ts'

/**
 * One item of the Inbox. Every item has `key`, which names it alone and is what Done keeps, and `id`, the same, by
 * which a list of them is diffed item by item (`/lib/board-patch.js`); `at`, when it happened (epoch
 * ms); and `subject`, the key of the subject opening it shows (`card:<id>`, `shown:<card>/<at>`,
 * `reviews.thread:floor:<project>/<thread>`, an extension ask's). `ask`: a worker waits on an answer or a screen, `key`
 * its wait's. `failed`: its turn failed. `offer`: an extension asks, `key` the ask's (`<cap>:<key>`). `stranded`: a
 * worker on duty stopped while nobody meant it to. `answer`: a finished worker (`board.finished`), `unread` its turns
 * the viewer hasn't seen, up to `turns`. `shown`: a document a worker showed after the viewer last read it. `note`: the newest note `n` on a live
 * review thread, by `author`, someone other than the user. `mail`: a message `m` still pending for the user in the tower's
 * messaging, by `author` (a callsign, the user's name or an extension's), its `text`; `subject` its author's card, or
 * the message's own key where its author has none.
 */
export type InboxItem = Keyed &
  (
    | { t: 'ask' | 'failed' | 'offer' | 'stranded' | 'shown'; at: number; subject: string }
    | { t: 'mail'; at: number; subject: string; m: number; author: string; text: string }
    | { t: 'answer'; at: number; subject: string; unread: number; turns: number }
    | { t: 'note'; at: number; subject: string; n: number; author: string }
  )

type Keyed = { key: string; id: string }

/** An item's `key` and its `id`, the same. */
export const keyed = (key: string): Keyed => ({ key, id: key })

/** Whether `item` waits on the viewer, as against news they read when they like. */
export const needsYou = (item: InboxItem) => item.t === 'ask' || item.t === 'failed' || item.t === 'offer' || item.t === 'stranded' || item.t === 'mail'

/**
 * A message pending for the user, as messaging's `messaging/pending` read gives it (`worker: @user`): what the Inbox
 * reads of it.
 */
export type Mail = { n: number; at: string; text: string; author: { w: string; name: string } }

/** A mail item's key: Done on it acknowledges the message in messaging, which keeps what is pending. */
export const mailKey = (m: number) => `mail:${m}`

/** The message a mail item's key stands for, `undefined` for any other key. */
export const mailOf = (key: string): number | undefined => {
  const m = /^mail:([1-9]\d*)$/.exec(key)
  return m ? Number(m[1]) : undefined
}

/** The user's pending message `msg` as an Inbox item, opening `card`, its author's latest, when there is one. */
export const mailItemOf = (msg: Mail, card: Card | undefined): InboxItem => ({ t: 'mail', ...keyed(mailKey(msg.n)), at: Date.parse(msg.at), subject: card ? cardKey(card) : `m${msg.n}`, m: msg.n, author: msg.author.name, text: msg.text })

/** The user's pending messages as Inbox items, oldest first, each opening its author's card when it has one in `cards`. */
export const mailItemsOf = (mail: Mail[], cards: Card[]): InboxItem[] => mail.map((msg) => mailItemOf(msg, cards.find((c) => workerKeyOf(c) === msg.author.w && !c.continuedBy)))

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

/** A review thread as the reviews extension's floor part carries it (`floor.x.reviews.threads[]`), what the Inbox reads of it. */
type Thread = { key: string; landed: boolean; last?: { author: string; at: string; n: number } }

const threadsOf = (f: Floor): Thread[] => (f.x?.reviews as { threads?: Thread[] } | undefined)?.threads ?? []

/** A message heading's local time, `2026-12-04 13:30`, as epoch ms. */
const noteAt = (at: string) => Date.parse(at.replace(' ', 'T'))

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

/** The newest note of each live thread on `board` that someone other than `user` left, of the threads `held`. */
const noteItems = (board: Board, user: string, held: (t: Thread) => boolean): InboxItem[] =>
  board.floors.flatMap((f) =>
    threadsOf(f).flatMap((t): InboxItem[] =>
      !t.landed && t.last && t.last.author !== user && held(t)
        ? [{ t: 'note', ...keyed(`note:${t.key}#${t.last.n}`), at: noteAt(t.last.at), subject: `reviews.thread:floor:${f.id}/${t.key}`, n: t.last.n, author: t.last.author }]
        : [],
    ),
  )

/**
 * The Inbox on `board` but the extensions' asks, which a board fold doesn't see: needs first in the board's order, then
 * news newest first, what the viewer is done with left out, the news of the workers snoozed (`board.snoozed`) until
 * they wake, and the news of the workers and checkouts `forgotten`. Review
 * notes come from the reviews extension's floor part, none while it doesn't run.
 */
export const itemsOf = (board: Board, marks: Marks, forgotten: Forgotten): InboxItem[] => {
  const cards = cardsOf(board)
  const needs = needItems(board)
  const finished = new Map(waitsOnYouOf(board).finished.map((w) => [w.id, w]))
  const notes = noteItems(board, board.user.name, (t) => !forgotten.checkouts.has(t.key))
  const snoozed = new Set(board.snoozed.map((s) => s.id))
  const news = [...cards.filter((c) => !snoozed.has(c.id)).flatMap((c) => newsOf(c, marks, finished.get(c.id), forgotten)), ...notes].sort((a, b) => b.at - a.at)
  return [...needs, ...news.filter((i) => !(i.key in marks.done))]
}

/** What clearing takes: the workers to see, each by its key up to the turns the viewer saw, and the review notes to mark done. */
export type Clearing = { workers: Record<string, number>; notes: string[] }

/**
 * What clears `news`, Inbox items as the viewer saw them on `board`: each worker they are about, up to its turns as the
 * board gave them, and each review note.
 */
export const clearingInputOf = (board: Board, news: InboxItem[]): Clearing => {
  const cards = cardsOf(board)
  const cardOf = (i: InboxItem) => cards.find((c) => i.subject === cardKey(c) || i.subject.startsWith(`shown:${c.id}/`))
  const about = news.flatMap((i) => (i.t === 'answer' || i.t === 'shown' ? (cardOf(i) ?? []) : []))
  return { workers: Object.fromEntries(about.map((c) => [workerKeyOf(c), c.turns])), notes: news.flatMap((i) => (i.t === 'note' ? [i.key] : [])) }
}

/**
 * What a clear writes on `board` now, of what the viewer asked to clear (`asked`): each worker still on the board whose
 * seeing up to the turns they saw tells something, and each review note still in the Inbox. A turn or a note that came
 * after they looked stays news; a worker gone from the board, or a note done, followed or forgotten since, has nothing
 * to clear.
 */
export const clearingOf = (board: Board, marks: Marks, forgotten: Forgotten, asked: Clearing): { seen: Read; notes: string[] } => {
  const byKey = new Map(cardsOf(board).map((c) => [workerKeyOf(c), c]))
  const workers = Object.entries(asked.workers).filter(([key, turns]) => {
    const c = byKey.get(key)
    return c !== undefined && isNews(marks, c, turns)
  })
  const open = new Set(itemsOf(board, marks, forgotten).flatMap((i) => (i.t === 'note' ? [i.key] : [])))
  return { seen: { workers: Object.fromEntries(workers) }, notes: asked.notes.filter((key) => open.has(key)) }
}

/** The keys of the review threads on `board`, `<project>/<checkout>`. */
export const threadKeysOf = (board: Board): string[] => board.floors.flatMap((f) => threadsOf(f).map((t) => t.key))

/** The keys of the review notes now on `board`: the baseline marks them done, so a new Inbox starts with no old notes. */
export const noteKeysOf = (board: Board): string[] => noteItems(board, board.user.name, () => true).map((i) => i.key)
