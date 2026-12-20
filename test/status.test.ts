import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { NormalEvent } from '../src/bridge/events.ts'
import { BOOTING, nextState, type SessionState } from '../src/bridge/status.ts'
import { asksTimeline, fixture, normalized, stopsTimeline, timeline } from './replay.ts'

test('a turn the API rejects fails, with no Stop to end it', () => {
  assert.deepEqual(timeline(fixture('api-error')), [
    ['idle', 1.161],
    ['working', 14.402],
    ['failed', 15.308],
    ['exited', 37.469],
  ])
})

test('tool turns run to done', () => {
  assert.deepEqual(timeline(fixture('tool-turn')), [
    ['idle', 0.852],
    ['working', 10.343],
    ['done', 18.298],
    ['working', 39.53],
    ['done', 43.595],
    ['exited', 247.364],
  ])
})

test('Esc and a denied permission leave the session idle', () => {
  assert.deepEqual(timeline(fixture('interrupts')), [
    ['idle', 106.883],
    ['working', 123.264],
    ['idle', 127.448],
    ['working', 130.444],
    ['needs_input', 132.475],
    ['idle', 154.643],
    ['working', 158.627],
    ['done', 159.731],
    ['exited', 176.73],
  ])
})

test("Esc stops Claude's turn as the user: a denied permission's turn ends answered, with no stop", () => {
  assert.deepEqual(stopsTimeline(fixture('interrupts')), [[127.448, 'user']])
  assert.deepEqual(stopsTimeline(fixture('interrupt-says')), [[6.194, 'user']])
  assert.deepEqual(stopsTimeline(fixture('permission-denied')), [])
})

test("a session blocked on the trust dialog, then an answered permission prompt: it waits on you until the call's result is in, then works on to done", () => {
  assert.deepEqual(timeline(fixture('permission-answered')), [
    ['blocked', 0.312],
    ['idle', 18.656],
    ['working', 18.717],
    ['needs_input', 21.405],
    ['working', 49.013],
    ['done', 50.09],
    ['exited', 84.059],
  ])
})

test("Claude's asks name the call its permission check named, and end with that call", () => {
  assert.deepEqual(asksTimeline(fixture('permission-answered')), [[21.405, ['permission toolu_01F2D9gCAiRU9fPFsUz2DUeG']], [49.013, []]])
  assert.deepEqual(asksTimeline(fixture('question-dialogs')), [
    [2.605, ['question toolu_01HePghqXhi9k6AvTGPfofzn']],
    [10.21, []],
    [13.937, ['question toolu_0129rpG7Sn6rbhAee2uiUmLp']],
    [20.041, []],
    [23.154, ['question toolu_01MXBWrLwkb88XZRPWDjCzsk']],
    [26.287, []],
  ])
})

test("parallel calls that each ask: Claude raises each check's ask after it, and each names its own call", () => {
  const log = fixture('ask-parallel')
  assert.deepEqual(timeline(log), [
    ['idle', 0.348],
    ['working', 0.403],
    ['needs_input', 1.779],
    ['working', 7.888],
    ['done', 8.917],
    ['exited', 9.858],
  ])
  assert.deepEqual(asksTimeline(log), [
    [1.779, ['permission toolu_01HxSpSmKEg8vDwMwHGaXMmA']],
    [1.87, ['permission toolu_01HxSpSmKEg8vDwMwHGaXMmA', 'permission toolu_01BQq5uPBgvsNxnGoQTwbkHo']],
    [4.872, ['permission toolu_01BQq5uPBgvsNxnGoQTwbkHo']],
    [7.888, []],
  ])
})

/** The calls each ask names after each of `events`, folded from a fresh session. */
const askedAfter = (events: object[]) =>
  events
    .map((happening, i) => [i + 1, 'e', happening] as unknown as NormalEvent)
    .reduce<SessionState[]>((states, event) => [...states, nextState(states.at(-1)!, event)], [{ status: 'idle', since: 0 }])
    .slice(1)
    .map((state) => state.asks?.map((ask) => ask.call ?? '?'))

const SKILL = { t: 'tool.call', id: 'X', tool: 'Skill', input: { skill: 'fruit' } }
const WRITE = { t: 'tool.call', id: 'W', tool: 'Write', input: { file_path: 'a.txt', content: 'a' } }
const checked = (id: string) => ({ t: 'tool.checked', id, result: { decision: 'ask' } })
const requested = (tool: string, input: object) => ({ t: 'permission.requested', kind: 'permission', asked: { tool, input } })
const ended = (id: string) => ({ t: 'tool.result', id })

test("Claude's ask names the call its request's tool and input name, whatever ends first: a check that says ask and raises no dialog (Skill, SendMessage in peer-sender) never takes it", () => {
  const before = [{ t: 'turn.started' }, SKILL, WRITE, checked('X'), checked('W'), requested('Write', { content: 'a', file_path: 'a.txt' })]
  assert.deepEqual(askedAfter([...before, ended('X'), ended('W')]).slice(-3), [['W'], ['W'], undefined])
  assert.deepEqual(askedAfter([...before, ended('W'), ended('X')]).slice(-3), [['W'], undefined, undefined])
})

test("calls alike, one tool and one input, leave their asks naming no call until all but one have ended", () => {
  const read = (id: string) => ({ t: 'tool.call', id, tool: 'Read', input: { file_path: '/elsewhere/a.txt' } })
  const asked = requested('Read', { file_path: '/elsewhere/a.txt' })
  assert.deepEqual(askedAfter([{ t: 'turn.started' }, read('A'), read('B'), checked('A'), checked('B'), asked, asked, ended('A'), ended('B')]).slice(-4), [
    ['?'],
    ['?', '?'],
    ['B'],
    undefined,
  ])
})

test("a subagent's permission holds its worker as the main loop's does, then it goes back to what its main loop did meanwhile", () => {
  const log = fixture('subagent-permission')
  assert.deepEqual(timeline(log), [
    ['blocked', 0.162],
    ['idle', 1.963],
    ['working', 2.007],
    ['needs_input', 5.478],
    ['watching', 7.101],
    ['working', 8.778],
    ['done', 9.949],
    ['exited', 10.769],
  ])
  assert.deepEqual(asksTimeline(log), [[5.478, ['permission toolu_01SHNMF566NtcRiswW1wt8vT a75d48632c34a4016']], [7.101, []]])
})

test('a resumed session boots idle on its old conversation', () => {
  assert.deepEqual(timeline(fixture('resumed')), [
    ['idle', 0.627],
    ['working', 14.761],
    ['done', 16.505],
    ['exited', 90.744],
  ])
})

test('a manual /compact works between turns from its PreCompact and leaves the session idle', () => {
  assert.deepEqual(timeline(fixture('compact-manual')), [
    ['idle', 1.156],
    ['working', 1.328],
    ['done', 2.505],
    ['working', 21.208],
    ['idle', 24.128],
    ['exited', 63.402],
  ])
})

test('automatic compactions mid-turn, one that gives up and two that finish, keep the turn working', () => {
  assert.deepEqual(timeline(fixture('compact-auto')), [
    ['blocked', 0.363],
    ['idle', 15.867],
    ['working', 15.918],
    ['done', 35.891],
    ['exited', 86.151],
  ])
})

test("a manual /compact while watching a subagent goes back to watching, here when the subagent's own compaction ends", () => {
  assert.deepEqual(timeline(fixture('compact-subagent')), [
    ['idle', 0.872],
    ['working', 0.947],
    ['watching', 3.847],
    ['working', 9.798],
    ['watching', 13.912],
    ['working', 23.089],
    ['done', 26.26],
    ['exited', 71.65],
  ])
})

test("a subagent's compaction that ends during a manual /compact, carrying agent_id, leaves the main loop's to end it", () => {
  assert.deepEqual(timeline(fixture('compact-subagent-overlap')), [
    ['idle', 0.304],
    ['working', 0.776],
    ['watching', 4.539],
    ['working', 8.266],
    ['watching', 18.328],
    ['working', 39.058],
    ['done', 42.023],
    ['exited', 42.853],
  ])
})

test('the autocompact breaker ends the turn in error with no PreCompact or Stop: it fails', () => {
  assert.deepEqual(timeline(fixture('compact-thrashing')), [
    ['blocked', 0.533],
    ['idle', 20.285],
    ['working', 20.404],
    ['failed', 42.303],
    ['exited', 92.816],
  ])
})

test("outside an organization the mod's session.compact starts a compaction too", () => {
  assert.deepEqual(timeline(fixture('compact-manual-outside-org')), [
    ['idle', 0.796],
    ['working', 2.085],
    ['done', 3.146],
    ['working', 7.471],
    ['idle', 21.574],
    ['exited', 25.908],
  ])
  assert.deepEqual(timeline(fixture('compact-auto-outside-org')), [
    ['idle', 0.761],
    ['working', 2.114],
    ['done', 93.18],
    ['exited', 98.131],
  ])
})

test("Claude's workspace trust dialog blocks the session until it is answered and Claude starts", () => {
  assert.deepEqual(timeline(fixture('trust-dialog')), [
    ['blocked', 0.281],
    ['idle', 23.675],
    ['exited', 44.965],
  ])
  const events = normalized(fixture('trust-dialog'))
  assert.equal(events.filter((e) => e[0] < 23.675).reduce(nextState, BOOTING).blocked, 'trust')
})

test("Claude's first-run setup blocks the session on login until it exits", () => {
  const events = normalized(fixture('login-screen'))
  assert.deepEqual(timeline(fixture('login-screen')), [
    ['blocked', 0.917],
    ['exited', 32.963],
  ])
  assert.equal(events.slice(0, -1).reduce(nextState, BOOTING).blocked, 'login')
})

test('a permission answered No abandons the tool call: the session is idle, then a new prompt runs to done', () => {
  assert.deepEqual(timeline(fixture('permission-denied')), [
    ['blocked', 0.298],
    ['idle', 9.522],
    ['working', 9.571],
    ['needs_input', 12.283],
    ['idle', 22.536],
    ['working', 41.346],
    ['done', 42.637],
    ['exited', 49.375],
  ])
})

test('a tool call that fails keeps the turn working through PostToolUseFailure to done', () => {
  assert.deepEqual(timeline(fixture('tool-error')), [
    ['idle', 0.825],
    ['working', 0.893],
    ['done', 4.937],
    ['exited', 12.802],
  ])
})

test('Esc after Claude has said something in the turn leaves the session idle', () => {
  assert.deepEqual(timeline(fixture('interrupt-says')), [
    ['idle', 0.679],
    ['working', 0.729],
    ['idle', 6.194],
    ['exited', 21.067],
  ])
})

test("a background subagent's tool calls after the main loop's Stop leave the session watching until it wakes it", () => {
  assert.deepEqual(timeline(fixture('subagent-background')), [
    ['idle', 0.772],
    ['working', 0.865],
    ['watching', 6.556],
    ['working', 12.03],
    ['done', 13.941],
    ['exited', 34.473],
  ])
})

test('a background shell keeps the session watching until its notification wakes a turn that ends done', () => {
  assert.deepEqual(timeline(fixture('background-shell')), [
    ['blocked', 0.344],
    ['idle', 23.245],
    ['working', 23.374],
    ['watching', 32.447],
    ['working', 43.974],
    ['done', 47.22],
    ['exited', 67.405],
  ])
})

test('a Monitor wakes a turn per event and keeps the session watching until its command exits', () => {
  assert.deepEqual(timeline(fixture('monitor')), [
    ['idle', 0.777],
    ['working', 0.918],
    ['watching', 9.312],
    ['working', 14.389],
    ['watching', 15.539],
    ['working', 20.221],
    ['done', 21.477],
    ['exited', 52.363],
  ])
})

test("a /loop on an interval watches between its cron's turns until the cron is deleted", () => {
  assert.deepEqual(timeline(fixture('loop-cron')), [
    ['idle', 0.759],
    ['working', 0.937],
    ['watching', 12.427],
    ['working', 70.44],
    ['watching', 71.663],
    ['working', 130.514],
    ['watching', 131.521],
    ['working', 143.276],
    ['done', 147.308],
    ['exited', 262.108],
  ])
})

test('a self-paced /loop watches while a ScheduleWakeup is pending, and is done on the turn that schedules none', () => {
  assert.deepEqual(timeline(fixture('loop-wakeup')), [
    ['idle', 0.99],
    ['working', 1.071],
    ['watching', 14.747],
    ['working', 129.571],
    ['watching', 135.295],
    ['working', 249.829],
    ['done', 254.611],
    ['exited', 262.379],
  ])
})

test('a background task stopped from /tasks raises no event: the session stays watching until it exits', () => {
  assert.deepEqual(timeline(fixture('task-stopped')), [
    ['idle', 0.635],
    ['working', 0.684],
    ['watching', 7.857],
    ['exited', 220.096],
  ])
})

test("the main loop's turn end ends every call in flight but one a standing ask is about", () => {
  const input = { file_path: '/w/sub.txt', content: 'S' }
  const asked = (agent: string): NormalEvent[] => [
    [1, 'e', { t: 'turn.started' }],
    [2, 'e', { t: 'tool.call', agent, id: `call-${agent}`, tool: 'Write', input }],
    [3, 'e', { t: 'tool.checked', id: `call-${agent}`, result: { decision: 'ask' } }],
    [4, 'e', { t: 'permission.requested', agent, kind: 'permission', asked: { tool: 'Write', input } }],
  ]
  const after = (events: NormalEvent[]) => events.reduce(nextState, { status: 'idle', since: 0 } as SessionState)
  const background = after([...asked('bg'), [5, 'e', { t: 'turn.stopped', wakes: true }]])
  assert.deepEqual([background.asks?.map((a) => a.call), background.calls?.map((c) => c.call)], [['call-bg'], ['call-bg']])
  const interrupted = after([...asked('fg'), [5, 'e', { t: 'turn.stopped', agent: 'fg', wakes: false }], [6, 'e', { t: 'turn.ended', reason: 'aborted' }]])
  assert.deepEqual([interrupted.asks, interrupted.calls], [undefined, undefined])
  const leftOver = after([...asked('fg').slice(0, 3), [5, 'e', { t: 'turn.ended', reason: 'aborted' }]])
  assert.equal(leftOver.calls, undefined)
})
