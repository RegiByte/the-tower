import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Board, Card } from '../src/bridge/board.ts'
import type { MessageView } from '../extensions/comms/client/model.ts'
import { workerMentions } from '../src/shared/mention-offers.ts'

const worker = (callsign: string, project: string, onDuty: boolean, enteredAt: number) =>
  ({ id: callsign, callsign, project, onDuty, enteredAt, lineage: [{ id: callsign }] }) as Card

const message = (card: Card, n: number, root = n): MessageView => ({
  author: { w: card.callsign, name: card.callsign, onDuty: card.onDuty, live: card.onDuty },
  n, root, t: n === root ? 'post' : 'reply',
  home: 'channel:1', at: new Date(n * 1000).toISOString(), text: '',
})

test('mentions rank thread participants, on-duty followers and floor workers, and past channel authors', () => {
  const root = worker('ALPHA-01', 'lab', false, 8000)
  const reply = worker('BRAVO-02', 'other', false, 0)
  const follower = worker('CHARLIE-03', 'other', true, 20000)
  const local = worker('DELTA-04', 'lab', true, 6000)
  const older = worker('ECHO-05', 'lab', false, 30000)
  const newer = worker('FOXTROT-06', 'other', false, 0)
  const unrelated = worker('GOLF-07', 'other', true, 40000)
  const board = { floors: [
    { name: 'Lab', cards: [root, local, older] },
    { name: 'Other', cards: [reply, follower, newer, unrelated] },
  ], adds: { [`card:${local.id}`]: { badges: [{ label: 'reviewer' }, { label: 'pinned' }] } } } as unknown as Board
  const thread = { root: message(root, 1), replies: [message(reply, 2, 1)] }
  const place = { floor: 'lab', followers: new Set([follower.callsign]), history: [
    thread.root, ...thread.replies, message(older, 3), message(newer, 4),
  ], thread: [thread.root, ...thread.replies] }

  const items = workerMentions(board, place)
  assert.deepEqual(items.map((item) => item.label), [
    reply.callsign, root.callsign, follower.callsign, local.callsign, newer.callsign, older.callsign, unrelated.callsign,
  ])
  assert.deepEqual(items.filter((item) => item.queryOnly).map((item) => item.label), [unrelated.callsign])
  assert.deepEqual(items.find((item) => item.label === local.callsign)?.keywords, ['reviewer', 'pinned'])
  assert.equal(workerMentions(board, { ...place, thread: [] })[0].label, follower.callsign)
})
