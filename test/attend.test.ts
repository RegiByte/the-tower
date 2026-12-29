import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Board, FinishedWait, Wait } from '../src/bridge/board.ts'
import type { BoardAsk } from '../src/shared/extensions.ts'
import { nextAttended } from '../src/shared/waits.ts'
import { attendNext, attending, eyeStep, watching, type AttendEffect, type AttendEvent, type AttendOut, type Attending } from '../src/shared/attend.ts'
import type { Ring } from '../src/shared/rings.ts'
import type { Viewer } from '../src/shared/viewer.ts'

const wait = (id: string, reason: Wait['reason'] = 'asks'): Wait => ({ id, key: `${id}:1`, reason, since: 0 })
/** A policy's slot offered, as the policies extension asks it. */
const offerAsk: BoardAsk = { key: 'policies:nightly:1', cap: 'policies', subject: 'item.policies:p/nightly', title: 'Nightly', since: 0, until: 1, sound: 'offer', actions: [] }
const boardOf = (waiting: Wait[], asks: BoardAsk[] = [], dismissed: string[] = [], finished: FinishedWait[] = []) =>
  ({ waiting, finished, asks, dismissed, snoozed: [], mail: [], floors: [{ cards: ['A', 'B'].map((id) => ({ id, callsign: `${id}-01`, turns: 3 })) }] }) as unknown as Board
/** The machine as a viewer sees it with the window focused and visible, watching `watched`. */
const watchingAs = (a: Attending, watched: string | undefined): Attending => ({ ...a, eye: { focused: true, visible: true }, at: watched })
const seeBoard = (a: Attending, board: Board, watched: string | undefined) => attendNext(watchingAs(a, watched), { type: 'board', board })
const remind = (a: Attending, watched: string | undefined) => attendNext(watchingAs(a, watched), { type: 'remind' })
const dismiss = (a: Attending, key: string) => attendNext(a, { type: 'dismiss', key })
const chooseRing = (a: Attending, ring: Ring) => attendNext(a, { type: 'ring', ring })
const stored = (a: Attending, viewer: Pick<Viewer, 'ring'>) => attendNext(a, { type: 'stored', viewer })
const kinds = (effects: (AttendEffect | AttendOut)[]) => effects.map((e) => (e.type === 'sound' ? `sound:${e.sound}` : e.type))

test('attend: the first board is silent, a wait that begins is said, notified and rung, and one that ends closes', () => {
  const [opened, first] = seeBoard(attending(), boardOf([wait('A')]), undefined)
  assert.deepEqual(first, [])
  const [asked, began] = seeBoard(opened, boardOf([wait('A'), wait('B', 'done')]), undefined)
  assert.deepEqual(kinds(began), ['announce', 'notify', 'sound:done'])
  assert.deepEqual(kinds(seeBoard(asked, boardOf([wait('B', 'done')]), undefined)[1]), ['unnotify'])
})

test("attend: the watched worker's wait is said but neither notified nor rung, and an offer rings beside it, said and notified", () => {
  const [opened] = seeBoard(attending(), boardOf([]), undefined)
  assert.deepEqual(kinds(seeBoard(opened, boardOf([wait('A')]), 'A')[1]), ['announce'])
  assert.deepEqual(kinds(seeBoard(opened, boardOf([wait('A')], [offerAsk]), 'A')[1]), ['announce', 'notify', 'sound:offer'])
})

test('attend: a ring set to off still notifies, and a dismissed wait is out of the way until the next', () => {
  const [silent] = chooseRing(seeBoard(attending(), boardOf([]), undefined)[0], 'off')
  assert.deepEqual(kinds(seeBoard(silent, boardOf([wait('A')]), undefined)[1]), ['announce', 'notify'])
  const [waited] = seeBoard(seeBoard(attending(), boardOf([]), undefined)[0], boardOf([wait('A')]), undefined)
  const [dismissed, effects] = dismiss(waited, 'A:1')
  assert.deepEqual(effects, [{ type: 'mark', keys: ['A:1'] }, { type: 'unnotify', key: 'A:1' }])
  assert.deepEqual(seeBoard(dismissed, boardOf([wait('A')]), undefined)[1], [])
})

test('attend: with remind, what is heeded rings again unless the tower is lost, and the reminder runs only while set', () => {
  const [opened] = seeBoard(attending(), boardOf([wait('A')]), undefined)
  const [reminding, armed] = stored(opened, { ring: 'remind' })
  assert.deepEqual(kinds(armed), ['timer/start'])
  assert.deepEqual(kinds(remind(reminding, undefined)[1]), ['sound:question', 'timer/start'])
  assert.deepEqual(kinds(remind(reminding, 'A')[1]), ['timer/start'])
  assert.deepEqual(kinds(remind({ ...reminding, lost: true }, undefined)[1]), ['timer/start'])
  assert.deepEqual(kinds(remind(seeBoard({ ...reminding, lost: true }, reminding.board!, undefined)[0], undefined)[1]), ['timer/start'], 'the board held while lost, seen again, leaves it lost')
  assert.deepEqual(kinds(remind(dismiss(reminding, 'A:1')[0], undefined)[1]), ['timer/start'])
  assert.deepEqual(kinds(chooseRing(reminding, 'once')[1]), ['keep', 'timer/cancel'])
  assert.deepEqual(remind(opened, undefined)[1], [])
})

test('attend: the worker in view is watched only while the window is focused and visible, as its events say', () => {
  const eye = { focused: true, visible: true }
  assert.equal(watching(eye, 'A'), 'A')
  assert.equal(watching(eyeStep(eye, { type: 'focus', focused: false }), 'A'), undefined)
  assert.equal(watching(eyeStep(eye, { type: 'visible', visible: false }), 'A'), undefined)
  assert.equal(watching(eyeStep(eyeStep(eye, { type: 'focus', focused: false }), { type: 'focus', focused: true }), 'A'), 'A')
  assert.equal(watching(eye, undefined), undefined)
})

test('attend: the viewer looks at a worker only as events tell it, and its waits ring for nobody while the window has their eye', () => {
  const [opened] = attendNext(attending(), { type: 'board', board: boardOf([]) })
  const run = (events: AttendEvent[]) => events.reduce(([a], e) => attendNext(a, e), [opened, []] as ReturnType<typeof attendNext>)
  const board = { type: 'board', board: boardOf([wait('A')]) } as const
  assert.deepEqual(kinds(run([{ type: 'watch', at: 'A' }, board])[1]), ['announce'])
  assert.deepEqual(kinds(run([{ type: 'watch', at: 'A' }, { type: 'focus', focused: false }, board])[1]), ['announce', 'notify', 'sound:question'])
  assert.deepEqual(kinds(run([{ type: 'watch', at: 'A' }, { type: 'visible', visible: false }, { type: 'visible', visible: true }, board])[1]), ['announce'])
  assert.deepEqual(kinds(run([{ type: 'watch', at: 'A' }, { type: 'watch', at: undefined }, board])[1]), ['announce', 'notify', 'sound:question'])
})

test('next waiting moves past an ask opening where the viewer stands, whichever extension asks it', () => {
  const opens = { view: 'pulse/beats', subject: 'floor:p' }
  const ask: BoardAsk = { key: 'pulse:beat', cap: 'pulse', subject: 'floor:p', title: 'Beat', since: 0, sound: 'offer', actions: [], opens }
  const attended = [ask, wait('A')]
  assert.equal(nextAttended(attended, new Set(), { at: opens }).to?.key, 'A:1')
  assert.equal(nextAttended(attended, new Set(), { at: { view: 'pulse/beats', subject: 'floor:q' } }).to?.key, 'pulse:beat')
  assert.equal(nextAttended(attended, new Set(), { at: { view: 'tower/archive', subject: 'floor:p' } }).to?.key, 'pulse:beat')
  assert.equal(nextAttended(attended, new Set(), {}).to?.key, 'pulse:beat')
})

test('an ask opening a view with no subject is the same place as that view on the board', () => {
  const ask = (opens: BoardAsk['opens']): BoardAsk => ({ key: 'pulse:beat', cap: 'pulse', subject: 'board', title: 'Beat', since: 0, sound: 'offer', actions: [], opens })
  assert.equal(nextAttended([ask({ view: 'p/wide' }), wait('A')], new Set(), { at: { view: 'p/wide', subject: 'board' } }).to?.key, 'A:1')
  assert.equal(nextAttended([ask({ view: 'p/wide', subject: 'board' }), wait('A')], new Set(), { at: { view: 'p/wide' } }).to?.key, 'A:1')
})

test('next waiting counts an ask with no view of its own as here only on its worker', () => {
  const ask: BoardAsk = { key: 'pulse:beat', cap: 'pulse', subject: 'card:A', title: 'Beat', since: 0, sound: 'wait', actions: [] }
  assert.equal(nextAttended([ask, wait('B')], new Set(), { id: 'A' }).to?.key, 'B:1')
  assert.equal(nextAttended([ask, wait('B')], new Set(), { id: 'B' }).to?.key, 'pulse:beat')
})

test('attend: a wait dismissed on another device is out of the way here once the board says so, its notification closed', () => {
  const [opened] = seeBoard(attending(), boardOf([]), undefined)
  const [waited] = seeBoard(opened, boardOf([wait('A')]), undefined)
  const [elsewhere, closed] = seeBoard(waited, boardOf([wait('A')], [], ['A:1']), undefined)
  assert.deepEqual(closed, [{ type: 'unnotify', key: 'A:1' }])
  assert.deepEqual(kinds(remind(chooseRing(elsewhere, 'remind')[0], undefined)[1]), ['timer/start'])
})

test('attend: the watched worker is seen once per answer while the board holds it finished, and only while the window has their eye', () => {
  const answer = (key = 'A@3'): FinishedWait => ({ id: 'A', key, reason: 'done', since: 0, unseen: 1 })
  const finished = (key?: string) => ({ type: 'board', board: boardOf([], [], [], [answer(key)]) }) as const
  const [opened] = attendNext(attending(), { type: 'board', board: boardOf([]) })
  const run = (events: AttendEvent[]) => events.reduce(([a, out], e) => { const [next, more] = attendNext(a, e); return [next, [...out, ...more]] as ReturnType<typeof attendNext> }, [opened, []] as ReturnType<typeof attendNext>)
  const seen = (events: AttendEvent[]) => run(events)[1].filter((e) => e.type === 'see')
  assert.deepEqual(seen([finished(), { type: 'watch', at: 'A' }]), [{ type: 'see', session: 'A', turns: 3 }], 'opening a finished worker sees it')
  assert.deepEqual(seen([{ type: 'watch', at: 'A' }, finished()]), [{ type: 'see', session: 'A', turns: 3 }], 'an answer that comes while it is open is seen')
  assert.equal(seen([{ type: 'watch', at: 'A' }, finished(), finished()]).length, 1, 'a board that does not carry the mark yet asks no other')
  assert.equal(seen([{ type: 'watch', at: 'A' }, finished(), finished('A@4')]).length, 2, 'its next answer is seen again')
  assert.deepEqual(seen([{ type: 'focus', focused: false }, { type: 'watch', at: 'A' }, finished()]), [], 'nothing is seen while the window lacks their eye')
  assert.equal(seen([{ type: 'focus', focused: false }, { type: 'watch', at: 'A' }, finished(), { type: 'focus', focused: true }]).length, 1, 'until it has it again')
  assert.deepEqual(seen([{ type: 'watch', at: 'B' }, finished()]), [], 'another worker open sees nothing')
})

test('attend: a finished answer seen on another device closes its notification here', () => {
  const answer: FinishedWait = { id: 'A', key: 'A:1', reason: 'done', since: 0, unseen: 1 }
  const [opened] = attendNext(attending(), { type: 'board', board: boardOf([]) })
  const [notified, began] = attendNext(opened, { type: 'board', board: boardOf([wait('A', 'done')], [], [], [answer]) })
  assert.ok(began.some((e) => e.type === 'notify'))
  const [, seen] = attendNext(notified, { type: 'board', board: boardOf([wait('A', 'done')]) })
  assert.deepEqual(seen.filter((e) => e.type === 'unnotify'), [{ type: 'unnotify', key: 'A:1' }], 'its done wait stands, its answer seen')
})

test('attend: a question held by a snooze with a time is asked again as the snooze ends, and snoozing it closes its notification', () => {
  const snoozed = (board: Board, until?: number) => ({ ...board, snoozed: [{ id: 'A', at: 5, ...(until !== undefined && { until }) }] }) as Board
  const [opened] = seeBoard(attending(), boardOf([wait('A')]), undefined)
  const [held, closing] = seeBoard(opened, snoozed(boardOf([wait('A')]), 100), undefined)
  assert.deepEqual(kinds(closing), ['unnotify'])
  assert.deepEqual(kinds(seeBoard(held, boardOf([wait('A')]), undefined)[1]), ['announce', 'notify', 'sound:question'], 'the snooze ended: it asks again')
})
