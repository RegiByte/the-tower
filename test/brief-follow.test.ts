import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FOLLOWING, followHandlers, type Follow, type FollowEffect, type FollowEvent } from '../src/shared/brief-follow.ts'

/** Runs events from `from`, each step's state carried on: the last state and the effects of the last event. */
function run(from: Follow, ...events: FollowEvent[]): [Follow, FollowEffect[]] {
  let s = from
  let effects: FollowEffect[] = []
  for (const e of events) {
    effects = (followHandlers[e.type] as (s: Follow, e: FollowEvent) => FollowEffect[])(s, e)
    for (const f of effects) if (f.type === 'state') s = f.state
  }
  return [s, effects.filter((f) => f.type !== 'state')]
}

const drawn = (...said: string[]): FollowEvent => ({ type: 'drawn', said })

test('brief follow: each draw and growth keeps the end in view while following', () => {
  assert.deepEqual(run(FOLLOWING, drawn('a', 'b')), [{ t: 'following', last: 'b' }, [{ type: 'pin' }]])
  assert.deepEqual(run(FOLLOWING, drawn('a'), { type: 'grew' })[1], [{ type: 'pin' }])
  assert.deepEqual(run(FOLLOWING, drawn('a'), { type: 'scrolled', atEnd: true, up: false }), [{ t: 'following', last: 'a' }, []])
  assert.deepEqual(run(FOLLOWING, drawn('a'), { type: 'scrolled', atEnd: false, up: false }), [{ t: 'following', last: 'a' }, [{ type: 'pin' }]], 'content grew before its size was observed')
})

test('brief follow: scrolled up, it lets go and counts only the messages drawn since', () => {
  const [reading, none] = run(FOLLOWING, drawn('a', 'b'), { type: 'scrolled', atEnd: false, up: true })
  assert.deepEqual([reading, none], [{ t: 'reading', last: 'b', seen: 'b', n: 0 }, []])
  assert.deepEqual(run(reading, { type: 'grew' })[1], [])
  assert.deepEqual(run(reading, drawn('a', 'b'))[1], [], 'a redraw with no new message says nothing')
  assert.deepEqual(run(reading, drawn('a', 'b', 'c', 'd')), [{ t: 'reading', last: 'd', seen: 'b', n: 2 }, [{ type: 'pill', n: 2 }]])
  assert.deepEqual(run(reading, drawn('x', 'y', 'a', 'b', 'c'))[0], { t: 'reading', last: 'c', seen: 'b', n: 1 }, 'earlier turns read whole are not new')
})

test('brief follow: reaching the end or pressing the button follows again', () => {
  const [reading] = run(FOLLOWING, drawn('a'), { type: 'scrolled', atEnd: false, up: true }, drawn('a', 'b', 'c'))
  assert.deepEqual(run(reading, { type: 'scrolled', atEnd: true, up: false }), [{ t: 'following', last: 'c' }, [{ type: 'pill', n: 0 }]])
  assert.deepEqual(run(reading, { type: 'jump' }), [{ t: 'following', last: 'c' }, [{ type: 'pin' }, { type: 'pill', n: 0 }]])
})
