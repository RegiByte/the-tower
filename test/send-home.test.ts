import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Card } from '../src/bridge/board.ts'
import { sendHomeActions } from '../src/bridge/verbs.ts'
import { crewsOf } from '../src/shared/crews.ts'

/** A card with only what `send-home` reads: its session, whether it runs, whom it reports to and whether its edge stays. */
const card = (id: string, reportsTo?: string, stays?: true): Card =>
  ({ id, status: 'idle', lineage: [{ id, startedAt: 0 }], ...(reportsTo && { reportsTo }), ...(stays && { crew: { callsign: '', session: reportsTo, by: 'x', stays } }) }) as Card

const sendHome = (cards: Card[], id: string) => {
  const crew = crewsOf(cards)
  const c = cards.find((c) => c.id === id)!
  const [action] = sendHomeActions([c, ...crew(c)], crew, cards.find((l) => l.id === c.reportsTo))
  return action && 'call' in action ? action.call : undefined
}

test('send-home moves a worker that stays up to its lead\'s lead before killing the rest, the deepest first', () => {
  const cards = [card('coordinator'), card('author', 'coordinator'), card('reviewer', 'author', true), card('helper', 'reviewer'), card('hire', 'author')]
  assert.deepEqual(sendHome(cards, 'author'), [
    ['crew/move', { id: 'reviewer', to: 'coordinator' }],
    ['kill', { id: 'hire' }],
    ['kill', { id: 'author' }],
  ])
})

test('send-home ends a worker that stays with the rest when nobody above takes it: a top-level lead, a lead gone, or a deeper lead', () => {
  const top = [card('author'), card('reviewer', 'author', true)]
  assert.deepEqual(sendHome(top, 'author'), [['kill', { id: 'reviewer' }], ['kill', { id: 'author' }]])
  const gone = [{ ...card('coordinator'), status: 'exited' } as Card, card('author', 'coordinator'), card('reviewer', 'author', true)]
  assert.deepEqual(sendHome(gone, 'author'), [['kill', { id: 'reviewer' }], ['kill', { id: 'author' }]])
  const deeper = [card('coordinator'), card('author', 'coordinator'), card('reviewer', 'author', true)]
  assert.deepEqual(sendHome(deeper, 'coordinator'), [['kill', { id: 'reviewer' }], ['kill', { id: 'author' }], ['kill', { id: 'coordinator' }]])
})
