import assert from 'node:assert/strict'
import { test } from 'node:test'
import { conversationsOf } from '../src/bridge/conversation.ts'
import { factsOf, killedByHost } from '../src/bridge/facts.ts'
import { turnsByConversation, type Step } from '../src/bridge/turns.ts'
import { CODEX_HOOK, codexHookHash } from '../src/shared/launch-codex.ts'
import type { SessionLog } from '../src/shared/model.ts'
import { asksTimeline, fixture, stopsTimeline, timeline } from './replay.ts'

const turnsOf = (log: SessionLog) => Object.values(turnsByConversation(log)).flat()

const stepWords = (steps: Step[]) => steps.map((s) => (s.t === 'tool' ? `${s.tool} ${s.outcome}: ${s.line}` : s.t))

const THREAD = '00000000-0000-7000-8000-000000000001'

test("codex: the hook trust hash is Codex 0.174.0's, the timeout it gives an event declared without one included", () => {
  assert.equal(codexHookHash('Stop', CODEX_HOOK), 'sha256:11c2cfe530a327b37c999ccdd745e34e7a07e522f8bf258329a91c871451f181')
  assert.equal(codexHookHash('SessionEnd', CODEX_HOOK), 'sha256:ab0361f63a4d99ec7410b0875a9054f66da0713a4d395f725391853af13d795d')
})

test('codex: a turn with tools runs from idle to done, with its model, tokens, context and final answer', () => {
  const log = fixture('codex-basic')
  assert.deepEqual(timeline(log), [['idle', 0.272], ['working', 3.191], ['done', 7.4], ['exited', 10.276]])
  const facts = factsOf(log)
  assert.deepEqual([facts.model, facts.effort, facts.context, facts.turns], ['gpt-6.2-sol', undefined, 4, 1])
  assert.deepEqual(facts.tokens.map(([, , tokens]) => tokens), [
    { input: 18233, output: 55, cacheRead: 0, cacheWrite: 0 },
    { input: 1073, output: 12, cacheRead: 18048, cacheWrite: 0 },
  ])
  assert.deepEqual(conversationsOf(log).map(({ id, prompt, answer, resumed }) => [id, prompt, answer, resumed]), [
    [THREAD, 'Run `ls` in the shell, then reply with one short sentence.', '`ls` returned `README.md`.', false],
  ])
  assert.deepEqual(turnsOf(log).map((t) => stepWords(t.steps)), [['Bash ok: tower whoami', 'Bash ok: ls']])
})

test("codex: the models a spawn can name are those Codex listed as the session started, each with its efforts", () => {
  const models = factsOf(fixture('codex-basic')).models!
  assert.ok(models.length > 0)
  assert.deepEqual(models.find((m) => m.id === 'gpt-6.2-sol'), { id: 'gpt-6.2-sol', efforts: ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'], context: 500000 })
})

test('codex: a permission holds the worker until the user answers it, not until its call ends, tied to the call in flight with its tool and input', () => {
  const log = fixture('codex-permission')
  assert.deepEqual(factsOf(log).asks, [log.header.startedAt + 6986])
  assert.deepEqual(timeline(log), [['idle', 0.274], ['working', 2.42], ['needs_input', 6.986], ['working', 8.595], ['done', 10.662], ['exited', 13.57]])
  assert.deepEqual(asksTimeline(log), [[6.986, ['permission exec-0c9e6d2f-6f4d-4850-9bca-27c3a7b5b049']], [8.595, []]])
  assert.deepEqual(turnsOf(log).map((t) => stepWords(t.steps)), [['Bash ok: tower whoami', 'Bash ok: touch /var/tmp/tower-codex-check/allowed.txt']])
})

test('codex: an automatic permission review never waits on the user, even while the command keeps running', () => {
  const log = fixture('codex-permission')
  const events = log.events.filter(([at]) => at <= 6.982)
  events.push([306.982, 'o', 'running'])
  assert.deepEqual(asksTimeline({ ...log, events }), [])
  assert.equal(timeline({ ...log, events }).at(-1)?.[0], 'working')
  assert.deepEqual(factsOf({ ...log, events }).asks, [])
})

test('codex: a permission its automatic review allows draws no dialog and never waits on the user', () => {
  const log = fixture('codex-auto-review')
  assert.deepEqual(asksTimeline(log), [])
  assert.deepEqual(factsOf(log).asks, [])
  assert.deepEqual(timeline(log), [['idle', 0.277], ['working', 1.942], ['done', 10.821], ['exited', 15.664]])
  assert.deepEqual(turnsOf(log).map((t) => stepWords(t.steps)), [['Bash ok: tower whoami', 'Bash ok: touch /var/tmp/tower-codex-check/reviewed.txt']])
})

test('codex: a denied permission interrupts the turn, which ends idle with no answer, its call abandoned', () => {
  const log = fixture('codex-deny')
  assert.deepEqual(timeline(log), [['idle', 0.278], ['working', 2.432], ['needs_input', 7.563], ['working', 9.223], ['idle', 9.237], ['exited', 12.217]])
  assert.deepEqual(asksTimeline(log), [[7.563, ['permission exec-84cac0e9-1dfa-4599-bf1d-4a8034f9412d']], [9.223, []]])
  const [turn] = turnsOf(log)
  assert.equal(turn.answer, undefined)
  assert.deepEqual(stepWords(turn.steps), ['Bash ok: tower whoami', 'Bash abandoned: touch /var/tmp/tower-codex-check/denied.txt'])
})

test("codex: Esc stops a turn as the user, unless a call it asked permission about is in flight: a denial and Esc after an approval raise the same events", () => {
  assert.deepEqual(stopsTimeline(fixture('codex-interrupt')), [[6.387, 'user'], [10.8, 'user'], [21.038, 'unknown']])
  assert.deepEqual(stopsTimeline(fixture('codex-deny')), [[9.237, 'unknown']])
  const log = fixture('codex-interrupt')
  const next = log.events.findIndex((e) => e[0] > 6.387 && e[1] === 'h' && (e[2] as { hook_event_name?: string }).hook_event_name === 'UserPromptSubmit')
  assert.equal(factsOf({ ...log, events: log.events.slice(0, next) }).stoppedBy, 'user')
  assert.equal(factsOf({ ...log, events: log.events.slice(0, next + 1) }).stoppedBy, undefined)
})

test('codex: a question is its tool call, asked about until the user answers its dialog', () => {
  const log = fixture('codex-question')
  assert.deepEqual(timeline(log), [['idle', 0.276], ['working', 2.423], ['needs_input', 7.011], ['working', 9.792], ['done', 11.174], ['exited', 14.098]])
  const [[at, [ask]]] = asksTimeline(log)
  assert.deepEqual([at, ask.startsWith('question call_')], [7.011, true])
  const [turn] = turnsOf(log)
  assert.deepEqual([turn.answer, stepWords(turn.steps)], ['Blue', ['Bash ok: tower whoami', 'request_user_input ok: Colour: Which colour do you prefer, red or blue?']])
})

test('codex: a queued question is asked about after its call returns, until its own answer names it or the turn drops it', () => {
  const log = fixture('codex-queued')
  assert.deepEqual(timeline(log), [['idle', 0.282], ['working', 0.801], ['needs_input', 0.819], ['working', 8.576], ['done', 8.614], ['working', 9.782], ['needs_input', 9.802], ['done', 9.841], ['exited', 15.07]])
  const [colour, size] = ['question call_resp_0-0', 'question call_resp_0-1']
  assert.deepEqual(asksTimeline(log), [[0.819, [colour, size]], [6.303, [size]], [8.576, []], [9.802, ['question call_resp_4-0']], [9.841, []]])
  const turns = turnsOf(log)
  assert.deepEqual(turns.map((t) => [t.prompt, t.answer]), [['Ask two questions, and wait for both answers.', 'Both answered.'], ['Ask one, and end your turn.', 'Asked.']])
  assert.deepEqual(stepWords(turns[1].steps), ['request_user_input_async ok: Which shape do you prefer?'])
})

test('codex: a permission asked while a question is queued comes before it, and the question is asked again once it is answered', () => {
  const log = fixture('codex-queued')
  const asked = log.events.filter((e) => e[0] < 1)
  const hook = (hook_event_name: string) => ({ hook_event_name, tool_name: 'Bash', tool_use_id: 'exec-1', tool_input: { command: 'touch /tmp/a', ...(hook_event_name === 'PermissionRequest' && { description: 'May I?' }) } })
  const events = [...asked, [2, 'h', hook('PreToolUse')], [3, 'h', hook('PermissionRequest')], [3.1, 'o', '\x1b]7501;state=blocked:app=codex:kind=permission\x1b\\'], [4, 'h', hook('PostToolUse')]] as SessionLog['events']
  const queued = ['question call_resp_0-0', 'question call_resp_0-1']
  assert.deepEqual(asksTimeline({ ...log, events }).slice(1), [[3.1, ['permission exec-1', ...queued]], [4, queued]])
})

test('codex: a dialog closing answers the permission it showed, not the queued questions beneath it', () => {
  const log = fixture('codex-queued')
  const asked = log.events.filter((e) => e[0] < 1)
  const hook = (hook_event_name: string) => ({ hook_event_name, tool_name: 'Bash', tool_use_id: 'exec-1', tool_input: { command: 'touch /tmp/a', ...(hook_event_name === 'PermissionRequest' && { description: 'May I?' }) } })
  const state = (s: string, kind?: string) => `\x1b]7501;state=${s}:app=codex${kind ? `:kind=${kind}` : ''}\x1b\\`
  const events = [...asked, [2, 'h', hook('PreToolUse')], [3, 'h', hook('PermissionRequest')], [3.1, 'o', state('blocked', 'permission')], [3.5, 'o', state('working')], [3.6, 'o', state('done')]] as SessionLog['events']
  const queued = ['question call_resp_0-0', 'question call_resp_0-1']
  assert.deepEqual(asksTimeline({ ...log, events }).slice(1), [[3.1, ['permission exec-1', ...queued]], [3.5, queued]])
})

test('codex: a turn or a /compact that fails reads as failed until the next prompt, and a failed turn has no answer', () => {
  const log = fixture('codex-failed')
  assert.deepEqual(timeline(log), [['idle', 0.323], ['working', 0.506], ['failed', 0.523], ['working', 1.656], ['done', 1.687], ['working', 3.555], ['failed', 3.576], ['exited', 6.277]])
  assert.equal(factsOf(log).turns, 1)
  const refused = '{"error":{"message":"The fixture model refuses this request.","type":"invalid_request_error"}}'
  assert.deepEqual(turnsOf(log).map((t) => [t.answer, t.error]), [[undefined, refused], ['Fine, this time.', undefined]])
  assert.equal(factsOf(log).error, refused)
})

test('codex: a request Codex tries again never reads as failed', () => {
  const log = fixture('codex-retried')
  assert.deepEqual(log.events.flatMap((e) => (e[1] === 'h' && e[2].hook_event_name === 'PostModelRequest' ? [e[2].status] : [])), ['failed', 'failed', 'completed'])
  assert.deepEqual(timeline(log), [['idle', 0.273], ['working', 0.398], ['done', 2.461], ['exited', 5.162]])
  assert.deepEqual(turnsOf(log).map((t) => [t.answer, t.error]), [['Fine, this time.', undefined]])
})

test('codex: a failure that logs no failed request says nothing, and not an earlier turn’s recovered error', () => {
  const log = fixture('codex-retried')
  const events = log.events.filter((e) => e[1] !== 'x')
  const prompt = events.find((e) => e[1] === 'h' && e[2].hook_event_name === 'UserPromptSubmit')!
  const again = { ...log, events: [...events, [10, 'h', prompt[2]], [11, 'o', '\x1b]7501;state=error:app=codex\x1b\\']] } as SessionLog
  assert.equal(factsOf(again).state.status, 'failed')
  assert.equal(turnsOf(again).at(-1)!.error, undefined)
  assert.equal(factsOf(again).error, undefined)
})

test('codex: a worker sent home reads as killed by the tower', () => {
  const log = fixture('codex-sent-home')
  assert.deepEqual(timeline(log), [['idle', 0.27], ['working', 2.247], ['done', 8.26], ['exited', 9.304]])
  assert.ok(killedByHost(factsOf(log)))
})

test('codex: a worker spawned without a prompt is at its prompt once its composer is drawn, and takes one by keys', () => {
  const log = fixture('codex-boot')
  assert.deepEqual(timeline(log), [['idle', 0.279], ['working', 2.181], ['done', 7.317], ['exited', 10.75]])
  assert.deepEqual(conversationsOf(log).map(({ id, prompt }) => [id, prompt]), [[THREAD, 'Run `ls` in the shell, then reply with one short sentence.']])
})

test('codex: a manual /compact works between turns and leaves the worker idle', () => {
  const log = fixture('codex-compact')
  assert.deepEqual(timeline(log), [['idle', 0.277], ['working', 2.392], ['done', 7.336], ['working', 9.216], ['idle', 11.832], ['exited', 15.061]])
  assert.deepEqual(factsOf(log).turns, 1)
})

test('codex: an automatic compaction runs inside the turn, and one at the next prompt opens that turn', () => {
  const log = fixture('codex-compact-auto')
  assert.deepEqual(timeline(log), [['idle', 0.28], ['working', 4.275], ['done', 11.131], ['working', 15.164], ['done', 21.138], ['exited', 23.954]])
  assert.deepEqual(turnsOf(log).map((t) => [t.prompt, stepWords(t.steps)]), [
    ['Run `ls` in the shell, then reply with one short sentence.', ['Bash ok: ls', 'Bash ok: tower whoami']],
    ['Run `cat README.md` in the shell, then reply with one short sentence.', ['Bash ok: cat README.md']],
  ])
})

test('codex: a turn that ends with no reply, its Stop carrying none, ends done with no answer', () => {
  const log = fixture('codex-no-reply')
  assert.deepEqual(timeline(log), [['idle', 0.273], ['working', 2.587], ['done', 6.025], ['exited', 8.844]])
  const [turn] = turnsOf(log)
  assert.deepEqual([turn.answer, turn.answeredAt, stepWords(turn.steps)], [undefined, undefined, ['Bash ok: tower whoami']])
})

test('codex: two permissions asked at once each hold the worker while its dialog is up', () => {
  const log = fixture('codex-permission')
  const started = log.events.filter(([at]) => at < 6.5)
  const hook = (hook_event_name: string, id: string) => ({ hook_event_name, tool_name: 'Bash', tool_use_id: id, tool_input: { command: `touch /tmp/${id}`, ...(hook_event_name === 'PermissionRequest' && { description: 'May I?' }) } })
  const state = (s: string, kind?: string) => `\x1b]7501;state=${s}:app=codex${kind ? `:kind=${kind}` : ''}\x1b\\`
  const events = [
    ...started,
    [7, 'h', hook('PreToolUse', 'exec-a')], [7, 'h', hook('PreToolUse', 'exec-b')],
    [7.1, 'h', hook('PermissionRequest', 'exec-a')], [7.1, 'h', hook('PermissionRequest', 'exec-b')],
    [7.2, 'o', state('blocked', 'permission')],
    [8, 'o', state('working')],
    [8.01, 'o', state('blocked', 'permission')],
  ] as SessionLog['events']
  assert.equal(timeline({ ...log, events }).at(-1)?.[0], 'needs_input')
  assert.deepEqual(asksTimeline({ ...log, events }), [[7.2, ['permission exec-a']], [8, []], [8.01, ['permission exec-b']]])
})

test('codex: a permission asked while a question dialog is up is asked once its dialog shows after the question', () => {
  const log = fixture('codex-permission')
  const started = log.events.filter(([at]) => at < 6.5)
  const bash = (hook_event_name: string) => ({ hook_event_name, tool_name: 'Bash', tool_use_id: 'exec-a', tool_input: { command: 'touch /tmp/a', ...(hook_event_name === 'PermissionRequest' && { description: 'May I?' }) } })
  const question = (hook_event_name: string) => ({ hook_event_name, tool_name: 'request_user_input', tool_use_id: 'call-q', tool_input: { questions: [{ id: 'c', header: 'Colour', question: 'Red or blue?', options: [{ label: 'Red' }, { label: 'Blue' }] }] } })
  const state = (s: string, kind?: string) => `\x1b]7501;state=${s}:app=codex${kind ? `:kind=${kind}` : ''}\x1b\\`
  const events = [
    ...started,
    [7, 'h', question('PreToolUse')], [7.01, 'o', state('blocked', 'question')],
    [7.5, 'h', bash('PreToolUse')], [7.6, 'h', bash('PermissionRequest')],
    [8, 'o', state('working')], [8.01, 'h', question('PostToolUse')],
    [8.02, 'o', state('blocked', 'permission')],
  ] as SessionLog['events']
  assert.deepEqual(asksTimeline({ ...log, events }), [[7, ['question call-q']], [8, []], [8.02, ['permission exec-a']]])
  assert.equal(timeline({ ...log, events }).at(-1)?.[0], 'needs_input')
})
