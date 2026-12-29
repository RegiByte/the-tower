import assert from 'node:assert/strict'
import { test } from 'node:test'
import { finishedOf, type Board, type Card, type Wait } from '../src/bridge/board.ts'
import { marksStep, NO_MARKS, type Marks } from '../src/bridge/marks.ts'
import { attentionKeys, heededWaits, seenCall, waitsOnYouOf } from '../src/shared/waits.ts'

const DAY = 86_400_000
const now = 10 * DAY
const card = (id: string, over: Partial<Card> = {}) =>
  ({ id, callsign: `${id}-01`, lineage: [{ id: `${id}0`, startedAt: 0 }], turns: 2, live: true, onDuty: true, enteredAt: now - 1000, heardAt: now - 1000, ...over }) as Card
const gone = (id: string, over: Partial<Card> = {}) => card(id, { live: false, onDuty: false, ...over })
const wait = (id: string, reason: Wait['reason'], since = 5): Wait => ({ id, key: `${id}@${since}`, reason, since })
const fold = (...facts: [number, string, unknown][]): Marks => facts.reduce(marksStep, NO_MARKS)
const from = now - 3 * DAY

test('marks: seeing is a fact beside dismissing, a seen mark never moves back, and the first fact of either code starts them', () => {
  const marks = fold([100, 'd', { keys: ['A@5'] }], [200, 's', { workers: { A0: 4 } }], [300, 's', { workers: { A0: 2, B0: 1 } }])
  assert.equal(marks.since, 100, 'a dismissal starts the marks as a seeing does')
  assert.deepEqual(marks.seen, { A0: 4, B0: 1 })
  assert.deepEqual(marks.dismissed, { 'A@5': 100 })
  assert.equal(fold([7, 's', { workers: {} }]).since, 7)
  assert.equal(NO_MARKS.since, undefined)
  assert.throws(() => fold([1, 'x', {}]), /"x", which the tower never writes/)
})

test('finished: a standing answer until seen up to its turns, keyed by its turns so the next answer is news again', () => {
  const waiting = [wait('A', 'done'), wait('B', 'asks')]
  const cards = [card('A'), card('B')]
  assert.deepEqual(finishedOf(cards, waiting, NO_MARKS, from), [{ id: 'A', key: 'A@5', reason: 'done', since: 5, unseen: 2 }], 'live, whatever the marks hold, keyed as its done wait; a worker that asks is no answer')
  assert.deepEqual(finishedOf(cards, waiting, fold([1, 's', { workers: { A0: 1 } }]), from).map((w) => w.unseen), [1])
  assert.deepEqual(finishedOf(cards, waiting, fold([1, 's', { workers: { A0: 2 } }]), from), [], 'seen up to its turns')
  assert.deepEqual(finishedOf([card('A', { turns: 3 })], [wait('A', 'done', 9)], fold([1, 's', { workers: { A0: 2 } }]), from).map((w) => w.key), ['A@9'], 'its next answer')
  assert.deepEqual(finishedOf([card('A')], [], NO_MARKS, from), [], 'typed into since: its wait ended')
  assert.deepEqual(finishedOf(cards, waiting, fold([1, 'd', { keys: ['A@5'] }]), from), [], 'dismissed: it leaves the board')
})

test('finished: a worker gone home with an unseen answer stays, within the days and after the first mark, newest first', () => {
  const marks = fold([now - 2 * DAY, 's', { workers: { C0: 2 } }])
  const cards = [
    gone('A', { heardAt: now - DAY, enteredAt: now - DAY }),
    gone('B', { heardAt: now - 1000, enteredAt: now - 1000 }),
    gone('C'),
    gone('D', { heardAt: now - 2.5 * DAY, enteredAt: now - 2.5 * DAY }),
    gone('E', { heardAt: now - DAY, enteredAt: now - 4 * DAY, letGoAt: now - 4 * DAY }),
    gone('F', { continuedBy: { id: 'G', callsign: 'F-01' } }),
    gone('H', { turns: 0 }),
    card('I', { onDuty: true, live: false }),
    gone('J', { hiredBy: { session: 'K', callsign: 'K-01', project: 'p' } }),
  ]
  assert.deepEqual(finishedOf(cards, [], marks, from).map((w) => [w.key, w.since]), [['B@2', now - 1000], ['A@2', now - DAY]], 'C seen, D said it before the first mark, E went home past the days, F carried on, H ran no turn, I on duty, J reports to its hirer')
  assert.deepEqual(finishedOf(cards, [], NO_MARKS, from), [], 'before any mark, no gone worker is news')
})

test('waits on you: finished is the board’s, what was dismissed left out; a seen done wait calls nobody; opening one marks it seen', () => {
  const a = card('A')
  const b = card('B')
  const finished = finishedOf([a], [wait('A', 'done')], NO_MARKS, from)
  const board = { floors: [{ cards: [a, b] }], waiting: [wait('A', 'done'), wait('B', 'done')], finished, asks: [], mail: [], dismissed: [], snoozed: [] } as unknown as Board
  assert.deepEqual(waitsOnYouOf(board).finished.map((w) => w.key), ['A@5'], 'one key for the answer, its done wait\'s, on every surface')
  assert.ok(attentionKeys(board).includes('A@5'))
  assert.deepEqual(waitsOnYouOf({ ...board, dismissed: ['A@5'] }).finished, [])
  assert.deepEqual(heededWaits(board, { dismissed: new Set() }).map((w) => w.id), ['A'], 'B was seen: its done wait calls nobody')
  assert.deepEqual(heededWaits(board, { dismissed: new Set(['A@5']) }), [])
  assert.deepEqual(seenCall(board, a), ['marks/seen', { session: 'A', turns: 2 }])
  assert.equal(seenCall(board, b), undefined, 'nothing of it is unseen')
})
