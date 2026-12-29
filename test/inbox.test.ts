import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Board, Card, CardShown, FinishedWait, Wait } from '../src/bridge/board.ts'
import type { BoardAsk } from '../src/shared/extensions.ts'
import { inboxOf } from '../extensions/inbox/client/inbox.ts'
import { answerHeld, answerRead, clearingInputOf, clearingOf, itemsOf, needsYou, noteKeysOf } from '../extensions/inbox/inbox.ts'
import { baselineOf, isNews, NO_MARKS, step, unreadOf, type Marks } from '../extensions/inbox/marks.ts'
import { forgottenOf, type CardReads, type Forgotten } from '../extensions/inbox/retention.ts'
import { homeSince } from '../src/bridge/board.ts'

const shown = (session: string, at: number): CardShown => ({ kind: 'file', target: `/notes/${at}.md`, at, session })
const card = (id: string, over: Partial<Card> = {}) =>
  ({ id, callsign: `${id}-01`, lineage: [{ id: `${id}0`, startedAt: 0 }], turns: 0, shown: [], stranded: false, onDuty: true, enteredAt: 0, ...over }) as Card
type Thread = { key: string; landed: boolean; last?: { author: string; at: string; n: number } }
const boardOf = (cards: Card[], { waiting = [], finished = [], asks = [], threads = [], inbox }: { waiting?: Wait[]; finished?: FinishedWait[]; asks?: BoardAsk[]; threads?: Thread[]; inbox?: unknown } = {}) =>
  ({ user: { name: 'Ada' }, floors: [{ id: 'p', cards, x: { reviews: { threads } } }], waiting, finished, dismissed: [], snoozed: [], mail: [], asks, ...(inbox !== undefined && { x: { inbox } }) }) as unknown as Board
/** A worker the core holds finished at `turns`, its answer heard at `since`. */
const answered = (id: string, turns: number, since = 0, unseen = 1): FinishedWait => ({ id, key: `${id}@${turns}`, reason: 'done', since, unseen })
const wait = (id: string, reason: Wait['reason'], since = 0): Wait => ({ id, key: `${id}@${since}`, reason, since })
const offer: BoardAsk = { key: 'policies:nightly:1', cap: 'policies', subject: 'item.policies:p/nightly', title: 'Nightly', since: 5, sound: 'offer', actions: [] }
const fold = (...facts: [number, string, unknown][]): Marks => facts.reduce(step, NO_MARKS)
/** Reads over `cards` as the core's give them: a session's card by its id or its worker's key, and the cards since an instant. */
const readsOf = (cards: Card[]): CardReads => ({ card: (s) => cards.find((c) => c.id === s || c.lineage[0].id === s), cardsSince: (at) => cards.filter(homeSince(at)) })
const NONE: Forgotten = { workers: new Set(), checkouts: new Set(), kept: new Set() }

test('marks: the baseline reads every worker on the board; past a mark turns are unread, a read never goes back, and only news is worth writing', () => {
  const a = card('A', { turns: 3 })
  const marks = fold([100, 's', baselineOf(boardOf([a]))])
  assert.equal(marks.since, 100)
  assert.equal(unreadOf(marks, a), 0)
  assert.equal(isNews(marks, a, 3), false)
  const later = card('A', { turns: 5 })
  assert.equal(unreadOf(marks, later), 2)
  assert.equal(isNews(marks, later, 5), true)
  assert.equal(isNews(marks, card('A', { turns: 3, shown: [shown('A', 150)] }), 3), true, 'a showing after the mark is news')
  assert.equal(unreadOf(marks, card('B', { turns: 2 })), 2, 'a worker never marked has read nothing')
  assert.deepEqual(fold([100, 's', { workers: { A0: 4 } }], [200, 's', { workers: { A0: 2 } }]).read.A0, { turns: 4, at: 200 })
  const answered = fold([100, 's', { workers: { A0: 3 } }], [200, 'a', { workers: { A0: 5, B0: 2 } }])
  assert.deepEqual(answered.read, { A0: { turns: 5, at: 100 }, B0: { turns: 2 } }, 'answers read keep when the worker was last seen')
  assert.equal(isNews(answered, card('B', { turns: 2, shown: [shown('B', 150)] }), 2), true, 'what a worker only answered showed is still news')
  assert.throws(() => fold([1, 'x', {}]), /"x", which inbox never writes/)
})

test('inbox: what needs you first in the board order, offers after the waits, then news newest first; a worker that asks has no answer item', () => {
  const a = card('A', { turns: 2 })
  const b = card('B', { turns: 4, heardAt: 50, shown: [shown('B', 40), shown('B', 60)] })
  const c = card('C', { stranded: true, enteredAt: 7 })
  const d = card('D', { turns: 1, stranded: true, onDuty: false })
  const threads = [
    { key: 'p/b', landed: false, last: { author: 'BISHOP-52', at: '2026-12-04 10:00', n: 3 } },
    { key: 'p/c', landed: false, last: { author: 'Ada', at: '2026-12-04 10:00', n: 2 } },
    { key: 'p/d', landed: true, last: { author: 'BISHOP-52', at: '2026-12-04 10:00', n: 5 } },
  ]
  const core = boardOf([a, b, c, d], { waiting: [wait('A', 'asks', 3), wait('B', 'done', 50)], finished: [answered('B', 4, 50, 2)], asks: [offer], threads })
  const marks = fold([45, 's', { workers: { A0: 0, B0: 2, C0: 0, D0: 1 } }])
  const items = itemsOf(core, marks, NONE)
  const note = Date.parse('2026-12-04T10:00')
  assert.deepEqual(
    items.map((i) => [i.t, i.key, i.at]),
    [['ask', 'A@3', 3], ['stranded', 'stranded:C', 7], ['note', 'note:p/b#3', note], ['shown', 'shown:B|/notes/60.md|60', 60], ['answer', 'answer:B0@4', 50]],
  )
  const inbox = inboxOf(boardOf([a, b, c, d], { asks: [offer], inbox: { items } }))
  assert.deepEqual(inbox.map((i) => i.key), ['A@3', 'policies:nightly:1', 'stranded:C', 'note:p/b#3', 'shown:B|/notes/60.md|60', 'answer:B0@4'])
  assert.deepEqual(inbox.map(needsYou), [true, true, true, false, false, false])
  assert.deepEqual(items.find((i) => i.t === 'shown')?.subject, 'shown:B/60')
  assert.deepEqual(items.find((i) => i.t === 'note')?.subject, 'reviews.thread:floor:p/p/b')
  assert.deepEqual(noteKeysOf(core), ['note:p/b#3'])
})

test('inbox: done leaves an item out for good, an answer key names the read Done writes, and a new note is a new item', () => {
  const a = card('A', { shown: [shown('A', 10)] })
  const b = card('B', { turns: 1 })
  const threads = (n: number) => [{ key: 'p/b', landed: false, last: { author: 'BISHOP-52', at: '2026-12-04 10:00', n } }]
  const marks = fold([0, 's', { workers: { A0: 0, B0: 0 } }], [20, 'd', { keys: ['shown:A|/notes/10.md|10', 'note:p/b#3'] }])
  assert.deepEqual(itemsOf(boardOf([a, b], { finished: [answered('B', 1)], threads: threads(3) }), marks, NONE).map((i) => i.key), ['answer:B0@1'])
  assert.deepEqual(itemsOf(boardOf([a, b], { finished: [answered('B', 1)], threads: threads(4) }), marks, NONE).map((i) => i.key), ['note:p/b#4', 'answer:B0@1'])
  assert.deepEqual(answerRead('answer:B0@1'), { worker: 'B0', turns: 1 })
  assert.equal(answerRead('note:p/b#4'), undefined)
})

test('inbox: clearing sees what the viewer saw: their workers up to the turns they saw and their notes; what came after stays', () => {
  const a = card('A', { turns: 3, heardAt: 30 })
  const b = card('B', { turns: 2, shown: [shown('B', 150)] })
  const c = card('C', { turns: 1 })
  const threads = (n: number) => [{ key: 'p/b', landed: false, last: { author: 'BISHOP-52', at: '2026-12-04 10:00', n } }]
  const marks = fold([100, 's', { workers: { A0: 1, B0: 2, C0: 0 } }])
  const drawn = boardOf([a, b, c], { waiting: [wait('C', 'asks', 9)], finished: [answered('A', 3, 30, 2)], threads: threads(3) })
  const news = itemsOf(drawn, marks, NONE).filter((i) => !needsYou(i))
  const asked = clearingInputOf(drawn, news)
  assert.deepEqual(asked, { workers: { A0: 3, B0: 2 }, notes: ['note:p/b#3'] }, 'C waits, so its turns are no news item and it is left out')
  assert.deepEqual(clearingOf(drawn, marks, NONE, asked), { seen: { workers: { A0: 3, B0: 2 } }, notes: ['note:p/b#3'] })

  const now = boardOf([card('A', { turns: 4, heardAt: 40 }), b, c], { waiting: [wait('C', 'asks', 9)], finished: [answered('A', 4, 40)], threads: threads(4) })
  const cleared = clearingOf(now, marks, NONE, asked)
  assert.deepEqual(cleared, { seen: { workers: { A0: 3, B0: 2 } }, notes: [] }, 'the note followed since is not the one asked')
  const after = fold([100, 's', { workers: { A0: 1, B0: 2, C0: 0 } }], [200, 's', cleared.seen])
  assert.deepEqual(itemsOf(now, after, NONE).map((i) => i.key), ['C@9', 'note:p/b#4', 'answer:A0@4'], "A's turn and the note that came after the viewer looked stay news")
  assert.deepEqual(clearingOf(now, after, NONE, asked).seen, { workers: {} }, 'cleared once, asking again writes nothing')
})

test('retention: a worker gone home the retention or longer ago leaves only what needs you, unless pinned, and keeps a pinned document', () => {
  const DAY = 86_400_000
  const now = 10 * DAY
  const gone = (id: string, days: number, over: Partial<Card> = {}) =>
    card(id, { turns: 1, onDuty: false, enteredAt: now - days * DAY, project: 'p', checkout: id.toLowerCase(), shown: [shown(id, 1)], ...over })
  const cards = [gone('A', 2), gone('B', 4), gone('C', 4), gone('D', 5, { letGoAt: now - DAY })]
  const keysOf = (...checkouts: string[]) => checkouts.map((c) => `p/${c}`)
  const forgotten = forgottenOf(cards, keysOf('a', 'b', 'c', 'd'), readsOf(cards), { workers: new Set(['C0']), shown: [] }, now, 3)
  assert.deepEqual([...forgotten.workers], ['B0'], 'gone 2 days: kept; gone 4 days: forgotten; pinned: kept; let go a day ago: kept')
  assert.deepEqual([...forgotten.checkouts], ['p/b'])
  const working = [...cards, card('E', { project: 'p', checkout: 'b' })]
  assert.deepEqual([...forgottenOf(working, keysOf('a', 'b', 'c', 'd'), readsOf(working), { workers: new Set(), shown: [] }, now, 3).checkouts], ['p/c'], 'a checkout someone still works in keeps its notes')
  const topics = [gone('A', 2, { checkout: 'zed-12' }), gone('B', 4, { checkout: 'ivy-07' })]
  assert.deepEqual(
    [...forgottenOf(topics, keysOf('main', 'zed-12-topic', 'ivy-07-topic', 'never'), readsOf(topics), { workers: new Set(), shown: [] }, now, 3).checkouts],
    ['p/ivy-07-topic', 'p/never'],
    "main is always remembered, a topic thread while the checkout it was opened from is, and a checkout no worker gone home lately holds isn't",
  )

  const threads = ['a', 'b', 'c'].map((x, i) => ({ key: `p/${x}`, landed: false, last: { author: 'BISHOP-52', at: '2026-12-04 10:00', n: i + 1 } }))
  const board = boardOf(cards, { waiting: [wait('B', 'failed', 5)], finished: [answered('A', 1), answered('D', 1)], threads })
  const keys = itemsOf(board, fold([0, 's', { workers: {} }]), forgotten).map((i) => i.key)
  assert.ok(keys.includes('B@5'), 'what needs you is never forgotten')
  assert.deepEqual(keys.filter((k) => /B|p\/b/.test(k) && k !== 'B@5'), [], "B's answers, what it showed and its checkout's notes are forgotten")
  assert.ok(['answer:A0@1', 'shown:A|/notes/1.md|1', 'note:p/a#1', 'shown:C|/notes/1.md|1', 'note:p/c#3', 'answer:D0@1'].every((k) => keys.includes(k)), 'answers are the core finished, what a pinned worker showed stays')

  const b = gone('B', 4, { lineage: [{ id: 'B0', startedAt: 0 }, { id: 'B1', startedAt: 1 }], shown: [shown('B0', 1), shown('B1', 2), { ...shown('B1', 3), target: '/notes/1.md' }] })
  const pinnedDoc = forgottenOf([b], [], readsOf([b]), { workers: new Set(), shown: [{ session: 'B1', target: '/notes/1.md' }] }, now, 3)
  assert.deepEqual([...pinnedDoc.workers], ['B0'], 'a pinned document leaves its worker forgotten')
  assert.deepEqual([...pinnedDoc.kept], ['B0|/notes/1.md|1', 'B1|/notes/1.md|3'], 'every showing of it, by any session the worker ran as')
  assert.deepEqual(itemsOf(boardOf([b]), fold([0, 's', { workers: {} }]), pinnedDoc).map((i) => i.key), ['shown:B1|/notes/1.md|3', 'shown:B0|/notes/1.md|1'], 'only the pinned document stays')
})

test("done: an answer's key stands while the worker, through its resumes, has run those turns", () => {
  const first = card('A0', { turns: 2, lineage: [{ id: 'A0', startedAt: 0 }], continuedBy: { id: 'A1', callsign: 'A1-01' } })
  const resumed = card('A1', { turns: 5, lineage: [{ id: 'A0', startedAt: 0 }, { id: 'A1', startedAt: 1 }] })
  const lookup = (s: string) => [first, resumed].find((c) => c.id === s)
  assert.equal(answerHeld('answer:A0@5', lookup), true, 'the resumed worker has run 5 turns in all')
  assert.equal(answerHeld('answer:A0@2', lookup), true)
  assert.equal(answerHeld('answer:A0@6', lookup), false, 'not yet run')
  assert.equal(answerHeld('answer:A1@1', lookup), false, 'A1 is no worker key')
  assert.equal(answerHeld('note:p/a#1', lookup), false, 'not an answer')
})
