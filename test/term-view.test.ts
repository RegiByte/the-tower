import assert from 'node:assert/strict'
import { test } from 'node:test'
import { termHandlers, termOpening, type TermEffect, type TermEvent, type TermView } from '../src/shared/term-view.ts'

const handlers = termHandlers()

/** Runs events from `from`, each step's state carried on: the last state and the effects of the last event. */
function run(from: TermView, ...events: TermEvent[]): [TermView, TermEffect[]] {
  let s = from
  let effects: TermEffect[] = []
  for (const e of events) {
    effects = (handlers[e.type] as (s: TermView, e: TermEvent) => TermEffect[])(s, e)
    for (const f of effects) if (f.type === 'state') s = f.state
  }
  return [s, effects.filter((f) => f.type !== 'state')]
}

const snapshot = (others: boolean, exited = false): TermEvent => ({ type: 'snapshot', data: 'screen', cols: 80, rows: 24, exited, others })
const owning: TermView = { t: 'owning', pty: { cols: 100, rows: 30 }, asked: [{ cols: 100, rows: 30 }] }

test('term view: a terminal nobody else views takes the size, one beside another watches, an exited one is read-only', () => {
  const opened = { type: 'open', data: 'screen', cols: 80, rows: 24, exited: false }
  assert.deepEqual(run(termOpening(), snapshot(false)), [{ t: 'watching', pty: { cols: 80, rows: 24 } }, [opened, { type: 'fit', then: '' }]])
  const [taken, sized] = run(termOpening(), snapshot(false), { type: 'fitted', cols: 100, rows: 30, then: '' })
  assert.deepEqual([taken, sized], [
    owning,
    [{ type: 'resize', cols: 100, rows: 30 }, { type: 'mode', mode: { t: 'owning', cols: 100, rows: 30 } }],
  ])
  assert.deepEqual(run(taken, { type: 'resized', cols: 100, rows: 30 }), [{ ...owning, asked: [] }, []])
  assert.deepEqual(run(termOpening(), snapshot(true)), [{ t: 'watching', pty: { cols: 80, rows: 24 } }, [opened, { type: 'mode', mode: { t: 'watching' } }]])
  const [exited, effects] = run(termOpening(), snapshot(false, true))
  assert.equal(exited.t, 'exited')
  assert.deepEqual(effects.at(-1), { type: 'mode', mode: { t: 'exited' } })
  assert.deepEqual(run(exited, { type: 'typed', data: 'x' }), [exited, []])
})

test('term view: a resize from someone else hands control back, the view follows, and a press takes it again', () => {
  assert.deepEqual(run({ ...owning, asked: [] }, { type: 'resized', cols: 100, rows: 30 })[0].t, 'watching')
  const [watching, followed] = run(owning, { type: 'resized', cols: 90, rows: 20 })
  assert.deepEqual(watching, { t: 'watching', pty: { cols: 90, rows: 20 } })
  assert.deepEqual(followed, [{ type: 'follow', cols: 90, rows: 20 }, { type: 'mode', mode: { t: 'watching' } }])
  assert.deepEqual(run(watching, { type: 'resized', cols: 100, rows: 30 })[0], { t: 'watching', pty: { cols: 100, rows: 30 } })
  assert.deepEqual(run(watching, { type: 'pressed' }), [watching, [{ type: 'fit', then: '' }]])
  const [taken, sized] = run(watching, { type: 'pressed' }, { type: 'fitted', cols: 100, rows: 30, then: '' }, { type: 'typed', data: 'a' })
  assert.deepEqual([taken, sized], [{ t: 'owning', pty: { cols: 100, rows: 30 }, asked: [{ cols: 100, rows: 30 }] }, [{ type: 'send', data: 'a' }]])
  assert.deepEqual(run(owning, { type: 'pressed' }), [owning, []])
  assert.deepEqual(run(owning, { type: 'typed', data: 'b' }), [owning, [{ type: 'send', data: 'b' }]])
})

test("term view: what a watching terminal sends on its own (the pointer passing over, xterm.js's answers to the program) neither reaches the PTY nor takes it", () => {
  const watching: TermView = { t: 'watching', pty: { cols: 90, rows: 20 } }
  for (const data of ['\x1b[<35;10;5M', '\x1b[<0;10;5m', '\x1b[?1;2c', '\x1bP>|xterm.js(5.5.0)\x1b\\']) assert.deepEqual(run(watching, { type: 'typed', data }), [watching, []])
})

test('term view: text the user gives a watching terminal with no key pressed (a menu paste, dictation) takes the size and is sent after the resize', () => {
  const watching: TermView = { t: 'watching', pty: { cols: 90, rows: 20 } }
  for (const data of ['é', '\x1b[200~pasted\x1b[201~']) {
    assert.deepEqual(run(watching, { type: 'typed', data }), [watching, [{ type: 'fit', then: data }]])
    assert.deepEqual(run(watching, { type: 'fitted', cols: 100, rows: 30, then: data })[1], [
      { type: 'resize', cols: 100, rows: 30 },
      { type: 'send', data },
      { type: 'mode', mode: { t: 'owning', cols: 100, rows: 30 } },
    ])
  }
})

test('term view: a wheel scrolls the program from a watching terminal too, and takes nothing', () => {
  const watching: TermView = { t: 'watching', pty: { cols: 90, rows: 20 } }
  const data = '\x1b[<65;10;5M'
  assert.deepEqual(run(watching, { type: 'wheeled', data }), [watching, [{ type: 'send', data }]])
  assert.deepEqual(run(owning, { type: 'wheeled', data }), [owning, [{ type: 'send', data }]])
  assert.deepEqual(run({ t: 'exited', pty: { cols: 90, rows: 20 } }, { type: 'wheeled', data })[1], [])
})

test('term view: a stream that reconnects keeps a watching view watching, and an owning one holding only while nobody resized the PTY meanwhile', () => {
  const watching: TermView = { t: 'watching', pty: { cols: 80, rows: 24 } }
  const opened = { type: 'open', data: 'screen', cols: 80, rows: 24, exited: false }
  assert.deepEqual(run(watching, snapshot(false))[1], [opened, { type: 'mode', mode: { t: 'watching' } }])
  const held: TermView = { t: 'owning', pty: { cols: 80, rows: 24 }, asked: [] }
  assert.deepEqual(run(held, snapshot(true))[1], [opened, { type: 'fit', then: '' }])
  assert.deepEqual(run(owning, snapshot(false)), [watching, [opened, { type: 'mode', mode: { t: 'watching' } }]])
})

test('term view: a focus report from a watching view reaches the PTY and leaves it watching', () => {
  const watching: TermView = { t: 'watching', pty: { cols: 90, rows: 20 } }
  for (const data of ['\x1b[I', '\x1b[O']) assert.deepEqual(run(watching, { type: 'typed', data }), [watching, [{ type: 'send', data }]])
})

test('term view: a pane settles before it redraws, and a pane or font change fits the PTY only while this view holds it', () => {
  assert.deepEqual(run(owning, { type: 'pane' })[1], [{ type: 'timer/start', id: 'pane', ms: 120, fire: { type: 'settled' } }])
  const watching: TermView = { t: 'watching', pty: { cols: 90, rows: 20 } }
  for (const type of ['settled', 'font'] as const) {
    assert.deepEqual(run(owning, { type })[1], [{ type: 'fit', then: '' }])
    assert.deepEqual(run(watching, { type })[1], [{ type: 'follow', cols: 90, rows: 20 }])
    assert.deepEqual(run(termOpening(), { type })[1], [])
  }
})

test('term view: a pane with no box sizes nothing, and takes the size it was owed once the box is back, unless someone else resized the PTY', () => {
  const [hidden, effects] = run(termOpening(), snapshot(false), { type: 'unfitted', then: '' })
  assert.deepEqual([hidden, effects], [{ t: 'watching', pty: { cols: 80, rows: 24 }, owed: '' }, []])
  assert.deepEqual(run(hidden, { type: 'settled' })[1], [{ type: 'fit', then: '' }])
  assert.deepEqual(run(hidden, { type: 'resized', cols: 90, rows: 20 }, { type: 'settled' })[1], [{ type: 'follow', cols: 90, rows: 20 }])
  assert.deepEqual(run(hidden, snapshot(false))[1].at(-1), { type: 'fit', then: '' })
  assert.deepEqual(run(hidden, snapshot(true))[1].at(-1), { type: 'mode', mode: { t: 'watching' } })
  assert.deepEqual(run(owning, { type: 'unfitted', then: '' }), [owning, []])
})

test('term view: the echo of its own earlier resize, arriving after a later fit, keeps this view in control', () => {
  const [refit] = run(owning, { type: 'settled' }, { type: 'fitted', cols: 90, rows: 25, then: '' })
  assert.deepEqual(refit, { t: 'owning', pty: { cols: 90, rows: 25 }, asked: [{ cols: 100, rows: 30 }, { cols: 90, rows: 25 }] })
  const [late] = run(refit, { type: 'resized', cols: 100, rows: 30 })
  assert.deepEqual(late, { t: 'owning', pty: { cols: 90, rows: 25 }, asked: [{ cols: 90, rows: 25 }] })
  assert.deepEqual(run(late, { type: 'resized', cols: 90, rows: 25 })[0], { ...late, asked: [] })
  assert.equal(run({ ...late, asked: [] }, { type: 'resized', cols: 100, rows: 30 })[0].t, 'watching')
})

test('term view: a PTY that exits while viewed leaves the view read-only, so a later pane change or key sizes nothing', () => {
  const watching: TermView = { t: 'watching', pty: { cols: 90, rows: 20 } }
  for (const view of [owning, watching]) {
    const [ended, effects] = run(view, { type: 'ended' })
    assert.deepEqual([ended, effects], [{ t: 'exited', pty: view.pty }, [{ type: 'mode', mode: { t: 'exited' } }]])
    assert.deepEqual(run(ended, { type: 'settled' })[1], [{ type: 'follow', ...view.pty }])
    assert.deepEqual(run(ended, { type: 'typed', data: 'a' })[1], [])
    assert.deepEqual(run(ended, { type: 'fitted', cols: 100, rows: 30, then: '' })[1], [])
  }
})
