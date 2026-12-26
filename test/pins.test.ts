import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Card } from '../src/bridge/board.ts'
import { NO_PINS, shownPinsOf, step, type PinsState } from '../extensions/pins/pins.ts'

const fold = (...facts: [number, string, unknown][]): PinsState => facts.reduce(step, NO_PINS)

test('pins: a document is pinned with its worker, keeps when it was first pinned, and opens its latest showing on the card the worker is now', () => {
  const state = fold(
    [10, 'p', { session: 'A0', project: 'p' }],
    [20, 's', { session: 'A0', target: '/notes/plan.md', project: 'p' }],
    [30, 's', { session: 'A0', target: '/notes/plan.md', project: 'p', note: 'the plan' }],
    [40, 's', { session: 'A0', target: '/notes/gone.md', project: 'p' }],
    [50, 'x', { session: 'A0', target: '/notes/gone.md' }],
  )
  assert.deepEqual(Object.keys(state.workers), ['A0'], 'a document pin is no worker pin')
  const a = {
    id: 'A1',
    callsign: 'ADA-01',
    lineage: [{ id: 'A0', startedAt: 0 }, { id: 'A1', startedAt: 1 }],
    shown: [{ kind: 'file', target: '/notes/plan.md', at: 5, session: 'A0' }, { kind: 'file', target: '/notes/plan.md', title: 'The plan', at: 9, session: 'A1' }],
  } as Card
  const before = { ...a, id: 'A0', lineage: [a.lineage[0]], continuedBy: { id: 'A1', callsign: 'ADA-01' } } as Card
  const lookup = (cards: Card[]) => (id: string) => cards.find((c) => c.id === id)
  assert.deepEqual(shownPinsOf(state, lookup([before, a]), () => undefined), [
    { session: 'A0', target: '/notes/plan.md', project: 'p', note: 'the plan', at: 20, callsign: 'ADA-01', title: 'The plan', subject: 'shown:A1/9' },
  ])
  assert.deepEqual(shownPinsOf(state, lookup([]), () => 'ADA-01').map((p) => [p.title, p.subject]), [['plan.md', undefined]], 'no card holds it: titled by its target, nothing to open')
  assert.throws(() => fold([1, 'z', {}]), /"z", which pins never writes/)
})
