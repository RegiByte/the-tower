import assert from 'node:assert/strict'
import { test } from 'node:test'
import { factsOf, NOTICED, WAKE } from '../src/bridge/facts.ts'
import type { LogEvent, SessionLog } from '../src/shared/model.ts'
import { fold } from '../src/messaging/fold.ts'
import { wakeAt, coveredBy, NOTICE, noticeOf, takesNotices, wakeDue, type Wakeable } from '../src/messaging/wakes.ts'
import { fixture, stopsTimeline } from './replay.ts'

test('wakes: a new user message cuts through the cooldown once, even with newer worker mail', () => {
  const state = fold(['user', 'peer'].map((w, i) => ({
    month: '2026-12', offset: 0,
    fact: { t: 'post', n: i + 1, at: '2026-12-22T12:00:00Z', by: w, w, home: 'inbox:worker', text: 'Hello' },
  })))
  const worker: Wakeable = { w: 'worker', session: 'worker', status: 'working', notices: true, outstanding: false, userStopHolds: false, covered: 1 }
  assert.equal(wakeAt(state, worker, undefined), 0)
  const active = { ...worker, noticedAt: 1000 }
  assert.equal(wakeAt(state, active, undefined), 61000)
  assert.equal(wakeAt(state, active, { cooldownSeconds: 5 }), 6000)
  assert.equal(wakeAt(state, { ...active, covered: 0 }, undefined), 0)
})

test('wakes: stopping an opencode turn rolls back its cooldown and coverage together', () => {
  const log = fixture('opencode-wake')
  const at = (t: number) => factsOf({ ...log, events: log.events.filter((e) => 'unreadable' in e || e[0] <= t) })
  const running = at(289.306)
  assert.equal(running.takenNoticedAt, log.header.startedAt + 289306)
  assert.equal(coveredBy(running), 14)
  const resumed = at(313.731)
  assert.equal(resumed.takenNoticedAt, undefined)
  assert.equal(resumed.settledNoticedAt, log.header.startedAt + 187208)
  assert.equal(coveredBy(resumed), 12)
})

test("wakes: an opencode notice steered when the user stops the turn is undone with it, and the next wake comes after the user's prompt", () => {
  // The Esc restarts the execution with the steered notice; the plugin stops that one too, 3 ms later.
  const log = fixture('opencode-wake-esc')
  const at = (t: number) => factsOf({ ...log, events: log.events.filter((e) => 'unreadable' in e || e[0] <= t) })
  assert.deepEqual(stopsTimeline(log), [[41.32, 'user'], [41.323, 'user']])
  assert.deepEqual(at(41.0).outstanding, { wake: 1, through: 48 })
  assert.deepEqual([coveredBy(at(41.32)), at(41.32).outstanding], [48, undefined])
  const stopped = at(72.6)
  assert.deepEqual([coveredBy(stopped), stopped.userStopHolds, stopped.turnStartedAt], [0, true, undefined])
  assert.deepEqual(at(72.9).outstanding, { wake: 2, through: 48 })
  const read = factsOf(log)
  assert.deepEqual([read.coveredThrough, read.outstanding, read.userStopHolds], [48, undefined, undefined])
})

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
    assert.deepEqual([facts.wokeThrough, facts.noticedThrough, facts.outstanding], [through, through, undefined])
  }
})

test("wakes: a wake is outstanding until its runtime takes or refuses its notice", () => {
  const log = fixture('opencode-wake')
  assert.deepEqual(around(log, WAKE).map(({ after }) => after.outstanding), [1, 2, 3, 4].map((wake, i) => ({ wake, through: [8, 10, 12, 14][i] })))
  assert.deepEqual(around(log, NOTICED).map(({ after }) => after.outstanding), [undefined, undefined, undefined, undefined])
})

test('wakes: a notice is given while its worker still has mail no notice covers, never while the user\'s stop holds, and carries the mail as read', () => {
  const x = { status: 'idle' as const, userStopHolds: false, covered: 4 }
  const wake = { wake: 2, through: 5 }
  assert.deepEqual(noticeOf(x, wake, 7), { through: 7, wake: 2, text: NOTICE })
  assert.equal(noticeOf(x, wake, 4), undefined)
  assert.equal(noticeOf(x, undefined, 7), undefined)
  assert.equal(noticeOf({ ...x, userStopHolds: true }, wake, 7), undefined)
  assert.equal(noticeOf({ ...x, status: 'needs_input' }, wake, 7), undefined)
})

test("wakes: a notice the user's stop dropped or Claude refused covers its mail only until the user's next prompt, so the worker is woken after it", () => {
  // The mail lands mid-turn, the user presses Esc a second later, and Claude refuses the notice the mod submits then.
  const log = fixture('claude-wake-stopped')
  const at = (t: number) => factsOf({ ...log, events: log.events.filter((e) => 'unreadable' in e || e[0] <= t) })
  assert.deepEqual(stopsTimeline(log), [[42.563, 'user']])
  const refused = around(log, NOTICED)[0]
  assert.equal(refused.fact.drop, 'the session was stopped and nobody has sent input since')
  assert.deepEqual([coveredBy(refused.after), refused.after.userStopHolds], [1, true])
  const after = at(47.749)
  assert.deepEqual([coveredBy(after), after.userStopHolds, after.outstanding], [0, undefined, undefined])
  const worker: Wakeable = { session: log.header.id, w: log.header.id, notices: true, status: 'working', userStopHolds: false, outstanding: false, covered: coveredBy(after) }
  assert.equal(wakeDue(worker, 1), 1)
  // An Esc that pulls a queued notice out of the turn: the same, from the user's next prompt on.
  const earlier = fixture('claude-wake')
  const atEarlier = (t: number) => factsOf({ ...earlier, events: earlier.events.filter((e) => 'unreadable' in e || e[0] <= t) })
  assert.equal(coveredBy(atEarlier(383.18)), 7)
  assert.ok(coveredBy(atEarlier(801.536)) < 7)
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
