import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Board } from '../src/bridge/board.ts'
import { applied, boardChange, change, changedBoard, type Change, type KeysChange } from '../src/shared/board-patch.ts'

/** A board as small as the shapes the change rule meets: floors and cards by id, plain lists, lists keyed otherwise. */
const card = (id: string, heardAt: number, extra: object = {}) => ({ id, heardAt, tool: ['Read'], actions: [{ verb: 'brief' }], ...extra })
const floor = (id: string, cards: object[], extra: object = {}) => ({ id, cards, worktrees: [{ name: 'main' }], collections: [{ id: 'drafts', items: [{ id: 'a.md' }] }], ...extra })
const board = (floors: object[], extra: object = {}) => ({ user: { name: 'u' }, floors, waiting: [], today: { spend: 1 }, ...extra }) as unknown as Board

const before = board([floor('lab', [card('s1', 100), card('s2', 100)]), floor('tower', [card('s3', 100)])])

/** Each next board, as a recorded sequence moves: a tick, a tool, a new card at the top, one gone, a key gone, a floor added. */
const steps: [string, Board][] = [
  ['a heartbeat', board([floor('lab', [card('s1', 105), card('s2', 100)]), floor('tower', [card('s3', 100)])])],
  ['a tool and a total', board([floor('lab', [card('s1', 105, { tool: ['Bash', 'Read'] }), card('s2', 100)]), floor('tower', [card('s3', 100)])], { today: { spend: 2 } })],
  ['a new card at the top', board([floor('lab', [card('s0', 110), card('s1', 105, { tool: ['Bash', 'Read'] }), card('s2', 100)]), floor('tower', [card('s3', 100)])])],
  ['a card gone', board([floor('lab', [card('s0', 110), card('s2', 100)]), floor('tower', [card('s3', 100)])])],
  ['a key gone and one added', board([floor('lab', [card('s0', 110), card('s2', 100)]), floor('tower', [card('s3', 100)])], { today: undefined, archiveAt: 5 })],
  ['a floor added, worktrees replaced', board([floor('lab', [card('s0', 110), card('s2', 100)], { worktrees: [{ name: 'main' }, { name: 'x' }] }), floor('tower', [card('s3', 100)]), floor('new', [])])],
  ['cards reordered', board([floor('lab', [card('s2', 100), card('s0', 110)]), floor('tower', [card('s3', 100)])])],
].map(([what, b]) => [what as string, JSON.parse(JSON.stringify(b)) as Board])

const onTheWire = (c: KeysChange) => JSON.parse(JSON.stringify(c)) as KeysChange

test('every change applied to the board before it gives the board after it', () => {
  let prev = before
  for (const [what, next] of steps) {
    const c = boardChange(prev, next)
    assert.ok(c, what)
    assert.deepEqual(changedBoard(prev, onTheWire(c)), next, what)
    prev = next
  }
})

test('equal boards have no change', () => {
  assert.equal(boardChange(before, JSON.parse(JSON.stringify(before))), undefined)
})

test('a part the change does not name is the same object after it', () => {
  const [[, prev], [, next]] = [steps[1]!, steps[2]!]
  const after = changedBoard(prev, onTheWire(boardChange(prev, next)!))
  const lab = (b: Board) => b.floors.find((f) => f.id === 'lab')!
  assert.equal(after.floors[1], prev.floors[1], 'an untouched floor')
  assert.equal(lab(after).cards[1], lab(prev).cards[0], 'an untouched card moved down by a new one')
  assert.equal(lab(after).collections, lab(prev).collections, 'an untouched list')
  assert.notEqual(lab(after), lab(prev))
  assert.equal(after.user, prev.user)
})

test('a card ticking names only what moved in it', () => {
  const [, next] = steps[0]!
  assert.deepEqual(boardChange(before, next), { keys: { floors: { items: { lab: { keys: { cards: { items: { s1: { keys: { heardAt: { to: 105 } } } } } } } } } } })
})

test('a new card at the top sends that card and the order, never the cards it moved', () => {
  const c = boardChange(steps[1]![1], steps[2]![1])!
  const cards = ((c.keys.floors as { items: Record<string, KeysChange> }).items.lab!.keys.cards as { items: Record<string, Change>; order: string[] })
  assert.deepEqual(Object.keys(cards.items), ['s0'])
  assert.deepEqual(cards.order, ['s0', 's1', 's2'])
})

test('a list without unique string ids is replaced whole', () => {
  assert.deepEqual(change([{ id: 'a', n: 1 }, { id: 'a', n: 2 }], [{ id: 'a', n: 1 }, { id: 'a', n: 3 }]), { to: [{ id: 'a', n: 1 }, { id: 'a', n: 3 }] })
  assert.deepEqual(change([{ id: 1, n: 1 }], [{ id: 1, n: 2 }]), { to: [{ id: 1, n: 2 }] })
  assert.deepEqual(change([{ name: 'a', n: 1 }], [{ name: 'a', n: 2 }]), { to: [{ name: 'a', n: 2 }] })
  assert.deepEqual(change([], [{ id: 'a' }]), { to: [{ id: 'a' }] })
})

test('a { to } is taken at any node', () => {
  const prev = { floors: [{ id: 'lab', cards: [{ id: 's1', x: 1 }] }], plain: { a: 1 } }
  assert.deepEqual(applied(prev, { to: 7 }), 7)
  assert.deepEqual(applied(prev, { keys: { floors: { to: [] }, plain: { to: null } } }), { floors: [], plain: null })
  assert.deepEqual(applied(prev, { keys: { floors: { items: { lab: { to: { id: 'lab' } } } } } }), { floors: [{ id: 'lab' }], plain: { a: 1 } })
})

test('a key that becomes undefined on the board the tower holds reaches a reader as gone', () => {
  const prev = board([floor('lab', [card('s1', 100, { promptBy: 'RANGER-14' }), card('s2', 100, { letGoAt: undefined })])])
  const next = board([floor('lab', [card('s1', 100, { promptBy: undefined }), card('s2', 100, { letGoAt: 7 })])])
  const c = boardChange(prev, next)!
  const cards = (c.keys.floors as { items: Record<string, KeysChange> }).items.lab!.keys.cards as { items: Record<string, KeysChange> }
  assert.deepEqual(cards.items.s1, { keys: {}, gone: ['promptBy'] })
  assert.deepEqual(cards.items.s2, { keys: { letGoAt: { to: 7 } } })
  assert.equal(boardChange(prev, board([floor('lab', [card('s1', 100, { promptBy: 'RANGER-14' }), card('s2', 100)])])), undefined)
  assert.deepEqual(changedBoard(JSON.parse(JSON.stringify(prev)) as Board, onTheWire(c)), JSON.parse(JSON.stringify(next)))
})
