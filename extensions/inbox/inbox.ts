/**
 * The Inbox: what wants the viewer and what is new to them, derived from the board and their marks (`marks.ts`), nothing
 * stored of its own. What needs them comes first, in the board's order: a worker's ask or failure (`board.waiting`), an
 * extension's ask (`board.asks`, added by the client's `inboxOf`), a worker stranded on duty. What is new follows, newest
 * first: a worker's answers past their mark, a document a worker showed after they last read it, a review note someone
 * else left. What they are done with is left out. Pure.
 */
import type { Board, Card, CardShown, Floor } from '/lib/board.js'
import { cardsOf, workerKeyOf } from '/lib/board.js'
import { shownKey } from '/lib/cards.js'
import { isNews, readSince, unreadOf, type Marks, type Read } from './marks.ts'

/**
 * One item of the Inbox. Every item has `key`, which names it alone and is what Done keeps; `at`, when it happened (epoch
 * ms); and `subject`, the key of the subject opening it shows (`card:<id>`, `shown:<card>/<at>`,
 * `reviews.thread:floor:<project>/<thread>`, an extension ask's). `ask`: a worker waits on an answer or a screen, `key`
 * its wait's. `failed`: its turn failed. `offer`: an extension asks, `key` the ask's (`<cap>:<key>`). `stranded`: a
 * worker on duty stopped while nobody meant it to. `answer`: turns of a worker the viewer hasn't read, `unread` of them,
 * up to `turns`. `shown`: a document a worker showed after the viewer last read it. `note`: the newest note `n` on a live
 * review thread, by `author`, someone other than the user.
 */
export type InboxItem =
  | { t: 'ask' | 'failed' | 'offer' | 'stranded' | 'shown'; key: string; at: number; subject: string }
  | { t: 'answer'; key: string; at: number; subject: string; unread: number; turns: number }
  | { t: 'note'; key: string; at: number; subject: string; n: number; author: string }

/** Whether `item` waits on the viewer, as against news they read when they like. */
export const needsYou = (item: InboxItem) => item.t === 'ask' || item.t === 'failed' || item.t === 'offer' || item.t === 'stranded'

/** The key of a worker's unread answers up to `turns`: Done on it reads the worker up to them. */
export const answerKey = (workerKey: string, turns: number) => `answer:${workerKey}@${turns}`

/** The read an answer's key stands for, `undefined` for any other key. */
export const answerRead = (key: string): { worker: string; turns: number } | undefined => {
  const m = /^answer:(.+)@(\d+)$/.exec(key)
  return m ? { worker: m[1], turns: Number(m[2]) } : undefined
}

/** A review thread as the reviews extension's floor part carries it (`floor.x.reviews.threads[]`), what the Inbox reads of it. */
type Thread = { key: string; landed: boolean; last?: { author: string; at: string; n: number } }

const threadsOf = (f: Floor): Thread[] => (f.x?.reviews as { threads?: Thread[] } | undefined)?.threads ?? []

/** A message heading's local time, `2026-12-04 13:30`, as epoch ms. */
const noteAt = (at: string) => Date.parse(at.replace(' ', 'T'))

const cardKey = (c: Card) => `card:${c.id}`
const shownItemKey = (s: CardShown) => `shown:${shownKey(s)}`

const waitItems = (board: Board, byId: Map<string, Card>): InboxItem[] =>
  board.waiting.flatMap((w): InboxItem[] => {
    const card = byId.get(w.id)
    return !card || w.reason === 'done' ? [] : [{ t: w.reason === 'failed' ? 'failed' : 'ask', key: w.key, at: w.since, subject: cardKey(card) }]
  })

const strandedItems = (cards: Card[], waiting: Set<string>): InboxItem[] =>
  cards.filter((c) => c.stranded && c.onDuty && !waiting.has(c.id)).map((c) => ({ t: 'stranded', key: `stranded:${c.id}`, at: c.enteredAt, subject: cardKey(c) }))

/** The news of `c` past the viewer's mark: its unread answers, left out while it waits on them, and what it showed since. */
const newsOf = (c: Card, marks: Marks, waits: boolean): InboxItem[] => {
  const unread = unreadOf(marks, c)
  const answer: InboxItem[] = unread && !waits ? [{ t: 'answer', key: answerKey(workerKeyOf(c), c.turns), at: c.heardAt ?? c.enteredAt, subject: cardKey(c), unread, turns: c.turns }] : []
  const shown = c.shown.filter((s) => !readSince(marks, c, s.at)).map((s): InboxItem => ({ t: 'shown', key: shownItemKey(s), at: s.at, subject: `shown:${c.id}/${s.at}` }))
  return [...answer, ...shown]
}

/** The newest note of each live thread on `board` that someone other than `user` left. */
const noteItems = (board: Board, user: string): InboxItem[] =>
  board.floors.flatMap((f) =>
    threadsOf(f).flatMap((t): InboxItem[] =>
      !t.landed && t.last && t.last.author !== user
        ? [{ t: 'note', key: `note:${t.key}#${t.last.n}`, at: noteAt(t.last.at), subject: `reviews.thread:floor:${f.id}/${t.key}`, n: t.last.n, author: t.last.author }]
        : [],
    ),
  )

/**
 * The Inbox on `board` but the extensions' asks, which a board fold doesn't see: needs first in the board's order, then
 * news newest first, what the viewer is done with left out. Review notes come from the reviews extension's floor part,
 * none while it doesn't run.
 */
export const itemsOf = (board: Board, marks: Marks): InboxItem[] => {
  const cards = cardsOf(board)
  const waits = waitItems(board, new Map(cards.map((c) => [c.id, c])))
  const waiting = new Set(waits.map((i) => i.subject.slice('card:'.length)))
  const news = [...cards.flatMap((c) => newsOf(c, marks, waiting.has(c.id))), ...noteItems(board, board.user.name)].sort((a, b) => b.at - a.at)
  return [...waits, ...strandedItems(cards, waiting), ...news].filter((i) => !(i.key in marks.done))
}

/**
 * What clearing the Inbox's news on `board` writes: every worker with news seen up to its turns, what it showed with it,
 * and every review note in the Inbox done. What needs the viewer stays; an empty `seen` or `notes` writes nothing.
 */
export const clearingOf = (board: Board, marks: Marks): { seen: Read; notes: string[] } => ({
  seen: { workers: Object.fromEntries(cardsOf(board).filter((c) => isNews(marks, c, c.turns)).map((c) => [workerKeyOf(c), c.turns])) },
  notes: itemsOf(board, marks).flatMap((i) => (i.t === 'note' ? [i.key] : [])),
})

/** The keys of the review notes now on `board`: the baseline marks them done, so a new Inbox starts with no old notes. */
export const noteKeysOf = (board: Board): string[] => noteItems(board, board.user.name).map((i) => i.key)
