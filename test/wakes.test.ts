import assert from 'node:assert/strict'
import { test } from 'node:test'
import { factsOf, NOTICED, WAKE } from '../src/bridge/facts.ts'
import type { LogEvent, SessionLog } from '../src/shared/model.ts'
import { noticeOf, takesNotices, wakeDue, type Wakeable } from '../src/messaging/wakes.ts'
import { fixture, stopsTimeline } from './replay.ts'

/** Each wake or notice the log holds, with the session's facts just before it and just after. */
const around = (log: SessionLog, name: string) =>
  log.events.flatMap((event, i) => {
    const e = event as LogEvent
    if (e[1] !== 'h' || e[2].hook_event_name !== name) return []
    return [{ at: e[0], fact: e[2], before: factsOf({ ...log, events: log.events.slice(0, i) }), after: factsOf({ ...log, events: log.events.slice(0, i + 1) }) }]
  })

test('wakes: a wake and its notice fold beside the runtime, so neither moves when the session was last heard', () => {
  const expected = { 'claude-wake': [10, 16], 'opencode-wake': [8, 14], 'codex-wake': [6, 21] }
  for (const [name, [seenCount, through]] of Object.entries(expected)) {
    const log = fixture(name)
    const seen = [...around(log, WAKE), ...around(log, NOTICED)]
    assert.equal(seen.length, seenCount)
    for (const { before, after } of seen) assert.equal(after.heardAt, before.heardAt)
    const facts = factsOf(log)
    assert.deepEqual([facts.wokeThrough, facts.noticedThrough], [through, through])
  }
})

test("wakes: a wake is the session's notice until its runtime takes or refuses it", () => {
  const log = fixture('opencode-wake')
  assert.deepEqual(around(log, WAKE).map(({ after }) => noticeOf(after)?.through), [8, 10, 12, 14])
  assert.deepEqual(around(log, NOTICED).map(({ after }) => noticeOf(after)), [undefined, undefined, undefined, undefined])
})

test("wakes: the tower's notice is never the user's prompt, and leaves a draft held in the composer", () => {
  // Claude raises no prompt for a mod's own submission: its five prompts are the ones typed.
  assert.deepEqual(factsOf(fixture('claude-wake')).prompts.map(([, origin]) => origin), ['composer', 'composer', 'composer', 'composer', 'composer'])
  assert.deepEqual(factsOf(fixture('opencode-wake')).prompts.map(([, origin]) => origin), [
    'composer', 'plugin', 'composer', 'plugin', 'plugin', 'composer', 'composer', 'plugin', 'composer',
  ])
  // Codex raises no prompt for a turn its app-server's client starts: its four prompts are the ones typed.
  assert.deepEqual(factsOf(fixture('codex-wake')).prompts.map(([, origin]) => origin), ['composer', 'composer', 'composer', 'composer'])
  for (const name of ['claude-wake', 'opencode-wake', 'codex-wake']) {
    const drafted = around(fixture(name), NOTICED).filter(({ before }) => before.heldSince !== undefined)
    assert.equal(drafted.length, 1)
    assert.equal(drafted[0].after.heldSince, drafted[0].before.heldSince)
  }
})

test('wakes: a stop is the user\'s unless a worker typed keys into the turn; Claude refuses a notice after either, and the mod logs why', () => {
  const log = fixture('claude-wake')
  assert.deepEqual(stopsTimeline(log), [[330.22, 'user'], [383.18, 'user'], [810.589, 'unknown']])
  assert.deepEqual(
    around(log, NOTICED).flatMap(({ at, fact }) => (fact.drop ? [[at, fact.drop]] : [])),
    [
      [383.16, 'the prompt was removed from the queue before it ran'],
      [815.592, 'the session was stopped and nobody has sent input since'],
    ],
  )
})

test('wakes: a worker is woken for mail newer than every wake of its lineage, one wake at a time, never after the user stopped it or while it asks', () => {
  const idle: Wakeable = { session: 's2', w: 's1', notices: true, status: 'idle', userStopHolds: false, outstanding: false, covered: 4 }
  assert.equal(wakeDue(idle, 5), 5)
  assert.equal(wakeDue({ ...idle, status: 'working' }, 5), 5)
  assert.equal(wakeDue(idle, 4), undefined)
  assert.equal(wakeDue({ ...idle, outstanding: true }, 5), undefined)
  assert.equal(wakeDue({ ...idle, userStopHolds: true }, 5), undefined)
  assert.equal(wakeDue({ ...idle, status: 'needs_input' }, 5), undefined)
  assert.equal(wakeDue({ ...idle, status: 'blocked' }, 5), undefined)
  assert.equal(wakeDue({ ...idle, notices: false }, 5), undefined)
})

test('wakes: on Codex the user\'s Esc is the user\'s stop and a denial is no one\'s; the notice is given after the denial', () => {
  const log = fixture('codex-wake')
  assert.deepEqual(stopsTimeline(log), [[61.375, 'user'], [143.553, 'unknown']])
  assert.deepEqual(around(log, WAKE).map(({ at, fact }) => [at, fact.through]), [[16.766, 17], [75.016, 19], [143.667, 21]])
})

test('wakes: a Codex takes the notice only behind its own app-server, as its header says', () => {
  const { header } = fixture('codex-wake')
  assert.equal(takesNotices(header), true)
  assert.equal(takesNotices({ ...header, argv: header.argv.slice(4) }), false)
  assert.equal(takesNotices({ runtime: 'claude', argv: ['claude'] }), true)
})

test("wakes: the user's stop holds wakes until the user's next prompt; a stop no one is known to have made holds none", () => {
  for (const name of ['claude-wake', 'opencode-wake', 'codex-wake']) {
    const log = fixture(name)
    const at = (t: number) => factsOf({ ...log, events: log.events.filter((e) => 'unreadable' in e || e[0] <= t) })
    for (const [t, by] of stopsTimeline(log)) assert.equal(at(t).userStopHolds, by === 'user' ? true : undefined, `${name} at ${t}`)
    assert.equal(factsOf(log).userStopHolds, undefined)
  }
})
