import assert from 'node:assert/strict'
import { test } from 'node:test'
import { snoozedOf, snoozeEndsAt, type Board, type Card, type Wait } from '../src/bridge/board.ts'
import { marksStep, NO_MARKS, snoozeStands, type Marks } from '../src/bridge/marks.ts'
import { snoozeCall, snoozeItems, snoozeUntil, WAKE } from '../src/shared/snooze.ts'
import { dismissedOn, heededWaits, snoozedKeys, waitsOnYouOf } from '../src/shared/waits.ts'

const HOUR = 3_600_000
const card = (id: string, over: Partial<Card> = {}) => ({ id, callsign: `${id}-01`, lineage: [{ id: `${id}0`, startedAt: 0 }], turns: 2, live: true, onDuty: true, enteredAt: 1, ...over }) as Card
const wait = (id: string, reason: Wait['reason'], since: number): Wait => ({ id, key: `${id}@${since}`, reason, since })
const fold = (...facts: [number, string, unknown][]): Marks => facts.reduce(marksStep, NO_MARKS)
const boardOf = (over: Partial<Board>) => ({ floors: [{ cards: [card('A'), card('B')] }], waiting: [], finished: [], asks: [], mail: [], dismissed: [], snoozed: [], ...over }) as unknown as Board

test('marks: a snooze is the latest of a worker, a wake ends it, and either starts the marks', () => {
  const marks = fold([100, 'z', { worker: 'A0', until: 500 }], [200, 'z', { worker: 'B0' }], [300, 'z', { worker: 'A0', until: 900 }], [400, 'w', { worker: 'B0' }])
  assert.deepEqual(marks.snoozed, { A0: { at: 300, until: 900 } }, 'a later snooze replaces the one before; a wake takes it away')
  assert.equal(marks.since, 100)
  assert.ok(snoozeStands({ at: 1 }, Number.MAX_SAFE_INTEGER), 'one with no time stands until woken')
  assert.ok(snoozeStands({ at: 1, until: 10 }, 9))
  assert.ok(!snoozeStands({ at: 1, until: 10 }, 10), 'it ends at its time: nothing is written')
})

test('board: the workers whose snooze stands at the time it is built, by their latest card', () => {
  const marks = fold([100, 'z', { worker: 'A0', until: 500 }], [100, 'z', { worker: 'B0' }])
  const cards = [card('A'), card('B', { continuedBy: { id: 'C', callsign: 'B-01' } }), card('C', { lineage: [{ id: 'B0', startedAt: 0 }] })]
  assert.deepEqual(snoozedOf(cards, marks, 200), [{ id: 'A', at: 100, until: 500 }, { id: 'C', at: 100 }], 'a resume carries the snooze')
  assert.deepEqual(snoozedOf(cards, marks, 500), [{ id: 'C', at: 100 }], 'past its time')
  assert.equal(snoozeEndsAt({ snoozed: snoozedOf(cards, marks, 200) }), 500)
  assert.equal(snoozeEndsAt({ snoozed: [{ id: 'C', at: 100 }] }), undefined, 'no time, nothing to wait for')
})

test('waits on you: a snooze holds back the answers and what held the worker by then; what holds it after is heeded', () => {
  const snoozed = [{ id: 'A', at: 50, until: 500 }]
  const answered = boardOf({ waiting: [wait('A', 'done', 80), wait('B', 'done', 10)], finished: [{ id: 'A', key: 'A@80', reason: 'done', since: 80 }, { id: 'B', key: 'B@10', reason: 'done', since: 10 }], snoozed })
  assert.deepEqual(snoozedKeys(answered), ['A@80'], 'an answer after the snooze stays quiet: its done wait and its finished entry share a key')
  assert.deepEqual(waitsOnYouOf(answered).finished.map((w) => w.key), ['B@10'])
  assert.deepEqual(heededWaits(answered, { dismissed: dismissedOn(answered) }).map((w) => w.key), ['B@10'])

  const asked = boardOf({ waiting: [wait('A', 'asks', 40)], snoozed })
  assert.deepEqual(waitsOnYouOf(asked).waits, [], 'a question snoozed waits till later')
  assert.deepEqual(waitsOnYouOf(boardOf({ waiting: [wait('A', 'asks', 40)], snoozed: [{ id: 'A', at: 50 }] })).waits.map((w) => w.key), ['A@40'], 'until it needs you holds back answers only: a question it waits on stays in sight')
  const askedAfter = boardOf({ waiting: [wait('A', 'failed', 60)], snoozed })
  assert.deepEqual(waitsOnYouOf(askedAfter).waits.map((w) => w.key), ['A@60'], 'a failure after the snooze needs the user')
})

test('snooze choices: absolute times in the viewer’s time zone, a morning the next day unless the night has not ended', () => {
  const evening = new Date(2026, 11, 29, 17, 40).getTime()
  assert.equal(snoozeUntil('hour', evening), evening + HOUR)
  assert.equal(snoozeUntil('hours', evening), evening + 3 * HOUR)
  assert.equal(snoozeUntil('morning', evening), new Date(2026, 11, 30, 9, 0).getTime())
  assert.equal(snoozeUntil('morning', new Date(2026, 11, 30, 2, 0).getTime()), new Date(2026, 11, 30, 9, 0).getTime(), 'at 2:00 the morning is the coming one')
  assert.equal(snoozeUntil('needs', evening), undefined)
  assert.deepEqual(snoozeCall({ id: 'A' }, 'needs', evening), ['marks/snooze', { session: 'A' }])
  const board = boardOf({ snoozed: [{ id: 'A', at: 1 }] })
  assert.deepEqual(snoozeItems(board, 'A', evening).map((i) => i.value), [WAKE, 'hour', 'hours', 'morning', 'needs'], 'a snoozed worker is offered a wake, then a new snooze')
  assert.deepEqual(snoozeItems(board, 'B', evening).map((i) => i.value), ['hour', 'hours', 'morning', 'needs'])
})
