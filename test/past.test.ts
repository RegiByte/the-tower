import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Card, Floor } from '../src/bridge/board.ts'
import { pastCrews, pastMatching, pastSize, type PastCrew } from '../src/shared/past.ts'

/** A past card with only what the archive's order reads: its start, whom it reports to, who carried it on, its prompt. */
const card = (id: string, startedAt: number, more: Partial<Card> = {}): Card =>
  ({ id, callsign: id.toUpperCase(), startedAt, onDuty: false, conversations: [{ prompt: `${id} prompt` }], ...more }) as Card

const floor = (cards: Card[]) => ({ cards }) as Floor

/** Crews as indented lines, in the order they are drawn: each worker with its crew under it. */
const lines = (crews: PastCrew[], depth = 0): string[] =>
  crews.flatMap(({ card, crew }) => [`${'  '.repeat(depth)}${card.callsign}`, ...lines(crew, depth + 1)])

test('the archive goes by crew: hires under the worker they report to in the order they were hired, crews by their latest start, the newest first', () => {
  const lead = card('lead', 10)
  const a = card('a', 20, { reportsTo: 'lead' })
  const b = card('b', 30, { reportsTo: 'lead' })
  const a1 = card('a1', 40, { reportsTo: 'a' })
  const solo = card('solo', 35)
  const old = card('old', 5)
  const crews = pastCrews(floor([b, old]), [lead, a, a1, solo])
  assert.deepEqual(lines(crews), ['LEAD', '  A', '    A1', '  B', 'SOLO', 'OLD'])
  assert.equal(pastSize(crews), 6)
})

test("a hire whose hirer is not on the floor heads its own crew; a worker's earlier lives follow its latest one", () => {
  const hire = card('hire', 20, { reportsTo: 'elsewhere' })
  const first = card('lead', 10, { continuedBy: { id: 'lead-2', callsign: 'LEAD' } })
  const second = card('lead-2', 30, { callsign: 'LEAD' })
  const theirs = card('theirs', 25, { reportsTo: 'lead-2' })
  assert.deepEqual(lines(pastCrews(floor([]), [hire, first, second, theirs])), ['LEAD', '  THEIRS', 'LEAD', 'HIRE'])
})

test('a hire whose hirer is on duty is drawn under it, and under whoever on duty that hirer reports to; they count as no past worker', () => {
  const chief = card('chief', 5, { onDuty: true })
  const lead = card('lead', 10, { onDuty: true, reportsTo: 'chief' })
  const idle = card('idle', 12, { onDuty: true, reportsTo: 'chief' })
  const hire = card('hire', 20, { reportsTo: 'lead' })
  const reviewer = card('reviewer', 30, { reportsTo: 'hire' })
  const crews = pastCrews(floor([chief, lead, idle]), [hire, reviewer])
  assert.deepEqual(lines(crews), ['CHIEF', '  LEAD', '    HIRE', '      REVIEWER'])
  assert.equal(pastSize(crews), 2)
  assert.deepEqual(lines(pastMatching(crews, ['reviewer'])), ['REVIEWER'])
  assert.deepEqual(lines(pastMatching(crews, ['lead'])), [], 'a hirer on duty stays only over a crew that matches')
})

test('a filter keeps the crew order: a matching hire of a worker that does not match takes its place', () => {
  const chief = card('chief', 10)
  const a = card('a', 20, { reportsTo: 'chief' })
  const a1 = card('a1', 40, { reportsTo: 'a' })
  const crews = pastCrews(floor([]), [chief, a, a1])
  assert.deepEqual(lines(pastMatching(crews, ['a1'])), ['A1'])
  assert.deepEqual(lines(pastMatching(crews, ['prompt'])), lines(crews))
  const lifted = pastMatching(crews, ['a'])
  assert.deepEqual(lines(lifted), ['A', '  A1'])
})

test("a filter finds a worker by its session id or a conversation's id, as well as by its callsign and words", () => {
  const found = card('20261106-182202-ab12', 10, { callsign: 'ODIN-07', conversations: [{ id: '5f0c2e9a-conv', prompt: 'build it' }] } as Partial<Card>)
  const other = card('20261106-190000-cd34', 20, { callsign: 'LOKI-11', conversations: [{ id: '9a1d-conv', prompt: 'review it' }] } as Partial<Card>)
  const crews = pastCrews(floor([]), [found, other])
  assert.deepEqual(lines(pastMatching(crews, ['ab12'])), ['ODIN-07'])
  assert.deepEqual(lines(pastMatching(crews, ['5f0c2e9a'])), ['ODIN-07'])
  assert.deepEqual(lines(pastMatching(crews, ['odin', 'build'])), ['ODIN-07'])
  assert.deepEqual(lines(pastMatching(crews, ['20261106-182202'])), ['ODIN-07'])
  assert.deepEqual(lines(pastMatching(crews, ['1106'])), [], 'a number inside a session id matches no worker by its date')
  assert.deepEqual(lines(pastMatching(crews, ['b12'])), [], 'nor letters inside one of its parts')
})
