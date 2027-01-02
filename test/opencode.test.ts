import assert from 'node:assert/strict'
import { test } from 'node:test'
import { board } from '../src/bridge/board.ts'
import { conversationsOf } from '../src/bridge/conversation.ts'
import { factsOf } from '../src/bridge/facts.ts'
import { turnsByConversation, type Step } from '../src/bridge/turns.ts'
import type { Config, LogEvent, SessionLog } from '../src/shared/model.ts'
import { HOST_PROTOCOL } from '../src/shared/protocol.ts'
import { asksTimeline, fixture, normalized, stopsTimeline, timeline } from './replay.ts'
import { viewOf } from './view.ts'

const turnsOf = (log: SessionLog) => Object.values(turnsByConversation(log)).flat()

const spentIn = (spend: [number, number][]) => spend.reduce((sum, [, usd]) => sum + usd, 0)

const stepWords = (steps: Step[]) => steps.map((s) => (s.t === 'tool' ? `${s.tool} ${s.outcome}: ${s.line}` : s.t))

test('opencode: a turn with tools runs from idle to done, with its model, cost and context', () => {
  const log = fixture('opencode-basic')
  assert.deepEqual(timeline(log), [['idle', 0.421], ['working', 1.365], ['done', 36.171], ['exited', 97.552]])
  const facts = factsOf(log)
  assert.deepEqual([facts.model, facts.effort, facts.costUsd, facts.context, facts.turns, facts.runtimeRelease], ['openrouter/google/gemini-4-argon', undefined, 0.028737600000000002, 1, 1, '2.2.5'])
  assert.deepEqual(facts.tokens.map(([, model, tokens]) => [model, tokens]), [
    ['openrouter/google/gemini-4-argon', { input: 10480, output: 38, cacheRead: 0, cacheWrite: 0 }],
    ['openrouter/google/gemini-4-argon', { input: 2738, output: 16, cacheRead: 8426, cacheWrite: 0 }],
  ])
  assert.deepEqual(conversationsOf(log).map(({ id, prompt, answer, resumed }) => [id, prompt, answer, resumed]), [
    ['ses_e202c54b1ffeFCLp4CmRTNuMFL', 'Run `ls` in the shell, then reply with one short sentence.', 'The directory contains a single `README.md` file.', false],
  ])
  assert.deepEqual(turnsOf(log).map((t) => stepWords(t.steps)), [['shell ok: ls', 'shell ok: tower whoami']])
})

test('opencode: prompts sent mid-turn open their turns where the running turn takes them in', () => {
  const log = fixture('opencode-queued')
  assert.deepEqual(timeline(log), [['idle', 0.363], ['working', 1.314], ['done', 63.827], ['exited', 73.414]])
  const turns = turnsOf(log)
  assert.deepEqual(turns.map((t) => [t.prompt.slice(0, 26), stepWords(t.steps)]), [
    ['Do these one at a time: re', ['read ok: README.md', 'write ok: notes.txt']],
    ['Also: what is 17 times 23?', ['grep ok: lentil']],
    ['And name one lentil dish i', ['shell error: ls nope-missing', 'read error: missing.txt', 'shell ok: which tower']],
  ])
  assert.ok(turns[2].answer?.startsWith('I read `README.md`'))
  const facts = factsOf(log)
  assert.deepEqual([facts.turns, facts.prompts.length, facts.failures.length], [1, 3, 1])
})

test('opencode: a turn a prompt delivered in the same execution follows is answered by what it said last', () => {
  // The worker says COUNTED, and the execution goes on with the tower's notice opencode delivered after it.
  const turns = turnsOf(fixture('opencode-wake'))
  const counted = turns.findIndex((t) => t.answer === 'COUNTED')
  assert.ok(turns[counted].prompt.startsWith('Run the shell command'))
  assert.equal(turns[counted + 1].origin, 'notice')
  assert.ok(turns[counted + 1].answer?.startsWith('Replied to `m10`'))
  assert.ok(turns[counted].answeredAt! < turns[counted + 1].startedAt)
  // Prompts delivered before anything was said leave their turns unanswered, the execution's answer on the last.
  const queued = fixture('opencode-queued')
  assert.deepEqual(turnsOf(queued).map((t) => t.answer !== undefined), [false, false, true])
  // Words said before the turn's calls answer it, and are drawn once: as the answer, not again among its steps.
  const saidAt = queued.events.findIndex((e) => 'unreadable' in e || e[0] > 8)
  type Said = [number, 'h', { hook_event_name: string; data: Record<string, unknown> }]
  const [, , said] = queued.events.find((e) => !('unreadable' in e) && e[1] === 'h' && e[2].hook_event_name === 'session.text.ended') as Said
  const spoken = { ...queued, events: queued.events.toSpliced(saidAt, 0, [8, 'h', { ...said, data: { ...said.data, text: 'I will read README.' } }] as LogEvent) }
  const first = turnsOf(spoken)[0]
  assert.equal(first.answer, 'I will read README.')
  assert.deepEqual(stepWords(first.steps), ['read ok: README.md', 'write ok: notes.txt'])
  assert.ok(!first.steps.some((step) => step.t === 'text'))
})

test('opencode: an ask holds the session until it is answered, whatever its other calls do meanwhile; a reject leaves it idle', () => {
  const log = fixture('opencode-permission')
  assert.deepEqual(timeline(log), [
    ['idle', 0.378],
    ['working', 1.322],
    ['needs_input', 7.376],
    ['working', 154.36],
    ['done', 159.34],
    ['working', 167.655],
    ['needs_input', 171.901],
    ['working', 181.464],
    ['done', 185.679],
    ['working', 189.128],
    ['needs_input', 194.439],
    ['working', 198.645],
    ['idle', 198.646],
    ['working', 205.611],
    ['needs_input', 213.736],
    ['working', 217.642],
    ['done', 221.84],
    ['exited', 231.153],
  ])
  assert.equal(factsOf(log).asks.length, 4)
  assert.deepEqual(turnsOf(log).map((t) => stepWords(t.steps)), [
    ['read ok: notes/shelf.md', 'shell ok: tower whoami'],
    ['read ok: README.md'],
    ['read abandoned: /tmp/tower-daedalus-18/outside/far.txt'],
    ['shell ok: echo hi'],
  ])
})

test("opencode: an ask names its call and is answered by its request's reply", () => {
  assert.deepEqual(asksTimeline(fixture('opencode-permission')), [
    [7.376, ['permission call_9145036042061359154']],
    [154.36, []],
    [171.901, ['permission call_10596550539627885780']],
    [181.464, []],
    [194.439, ['permission call_1955735653874241125']],
    [198.645, []],
    [213.736, ['permission call_9759686972365229355']],
    [217.642, []],
  ])
  assert.deepEqual(asksTimeline(fixture('opencode-question')), [[8.891, ['question call_8069959387530198262']], [105.094, []]])
})

test('opencode: two asks raised at once hold the session until both are answered', () => {
  const log = fixture('opencode-permission-parallel')
  assert.deepEqual(timeline(log), [['idle', 0.42], ['working', 1.338], ['needs_input', 14.846], ['working', 18.132], ['done', 28.121], ['exited', 30.48]])
  assert.deepEqual(asksTimeline(log), [
    [14.846, ['permission call_2182451938485363665']],
    [14.846, ['permission call_2182451938485363665', 'permission call_2182451938485363720']],
    [16.425, ['permission call_2182451938485363720']],
    [18.132, []],
  ])
})

test('opencode: a question form asks the user until it is answered', () => {
  const log = fixture('opencode-question')
  assert.deepEqual(timeline(log), [['idle', 0.374], ['working', 1.322], ['needs_input', 8.891], ['working', 105.094], ['done', 112.508], ['exited', 120.598]])
  assert.deepEqual(turnsOf(log).map((t) => t.steps.flatMap((s) => (s.t === 'tool' ? [s.tool] : []))), [['shell', 'question']])
})

test('opencode: a resumed conversation is named from the start; Esc abandons the call, and a /compact is no turn', () => {
  const log = fixture('opencode-resume')
  assert.deepEqual(timeline(log), [['idle', 0.376], ['working', 8.642], ['idle', 26.949], ['working', 31.922], ['idle', 45.627], ['exited', 76.708]])
  assert.deepEqual(conversationsOf(log).map(({ id, resumed }) => [id, resumed]), [['ses_e202c54b1ffeFCLp4CmRTNuMFL', true]])
  assert.deepEqual(turnsOf(log).map((t) => stepWords(t.steps)), [['shell abandoned: sleep 60 && echo done']])
  const facts = factsOf(log)
  assert.deepEqual([facts.turns, facts.turnSpans.length], [0, 1])
})

test("opencode: Esc stops the turn as the user (`user`); a rejected permission's interruption (`shutdown`) is not known to be the user's", () => {
  assert.deepEqual(stopsTimeline(fixture('opencode-resume')), [[26.961, 'user']])
  assert.deepEqual(stopsTimeline(fixture('opencode-permission')), [[198.657, 'unknown']])
})

test('opencode: a resumed session spends only what its own requests charged', () => {
  const resumed = factsOf(fixture('opencode-resume'))
  assert.equal(resumed.costUsd, 0.05922910000000001)
  assert.deepEqual(resumed.spend.map(([, usd]) => usd), [0.0055515, 0.02494])
  const before = factsOf(fixture('opencode-basic'))
  assert.equal((before.costUsd! + spentIn(resumed.spend)).toFixed(9), resumed.costUsd!.toFixed(9))
})

const SESSION = 'ses_e202c54b1ffeFCLp4CmRTNuMFL'
const hookLine = (at: number, type: string, data: Record<string, unknown>): LogEvent => [at, 'h', { type, data, hook_event_name: type }] as LogEvent
const NO_STEP_TOKENS = { input: 1, output: 1, reasoning: 0, cache: { read: 0, write: 0 } }
const hookIndex = (log: SessionLog, type: string) => log.events.findIndex((e) => e[1] === 'h' && (e[2] as { hook_event_name?: string }).hook_event_name === type)

test('opencode: a step after a compaction adds only its own charge', () => {
  const log = fixture('opencode-resume')
  const shutdown = hookIndex(log, 'location.shutdown')
  const before = factsOf(log)
  const after = factsOf({
    ...log,
    events: [
      ...log.events.slice(0, shutdown),
      hookLine(50, 'session.step.ended', { sessionID: SESSION, assistantMessageID: 'msg_x', cost: 0.01, tokens: NO_STEP_TOKENS }),
      hookLine(50.001, 'session.usage.updated', { sessionID: SESSION, cost: before.costUsd! + 0.01 }),
      ...log.events.slice(shutdown),
    ],
  })
  assert.equal(Number((spentIn(after.spend) - spentIn(before.spend)).toFixed(6)), 0.01)
})

test('opencode: a step refused by the provider charges nothing, and the next step still counts', () => {
  const log = fixture('opencode-failed')
  const failed = hookIndex(log, 'session.step.failed')
  const session = (log.events[failed][2] as unknown as { data: { sessionID: string } }).data.sessionID
  const facts = factsOf({
    ...log,
    events: [
      ...log.events.slice(0, failed + 1),
      hookLine(2, 'session.step.ended', { sessionID: session, assistantMessageID: 'msg_y', cost: 0.01, tokens: NO_STEP_TOKENS }),
      hookLine(2.001, 'session.usage.updated', { sessionID: session, cost: 0.01 }),
      ...log.events.slice(failed + 1),
    ],
  })
  assert.deepEqual(facts.spend.map(([, usd]) => usd), [0.01])
})

test('opencode: the effort a step ran at is its variant', () => {
  const facts = factsOf(fixture('opencode-variant'))
  assert.deepEqual([facts.model, facts.effort, facts.exitCode], ['openrouter/google/gemini-4-argon', 'high', 130])
  assert.deepEqual([factsOf(fixture('opencode-standalone')).model, factsOf(fixture('opencode-standalone')).effort], ['openrouter/google/gemini-4-hydrogen', undefined])
})

test('opencode: a provider error fails the turn; a retry keeps it working until its answer', () => {
  assert.deepEqual(timeline(fixture('opencode-failed')), [['idle', 0.374], ['working', 1.318], ['failed', 1.356], ['exited', 17.189]])
  assert.deepEqual(turnsOf(fixture('opencode-failed')).map((t) => [t.answer, t.error]), [[undefined, 'The fixture model refuses every request.']])
  const retry = fixture('opencode-retry')
  assert.deepEqual(timeline(retry), [['idle', 0.376], ['working', 1.329], ['done', 7.414], ['exited', 16.85]])
  assert.deepEqual(normalized(retry).flatMap((e) => (e[1] === 'e' && e[2].t === 'turn.retrying' ? [e[2].at] : [])), [1794757390718, 1794757394738])
  assert.deepEqual(turnsOf(retry).map((t) => t.answer), ['Fine, after a wait.'])
})

test('opencode: an automatic compaction runs inside its turn; one that fails fails the turn', () => {
  const log = fixture('opencode-compaction')
  assert.deepEqual(timeline(log), [['idle', 0.381], ['working', 1.332], ['done', 1.363], ['working', 3.756], ['done', 3.783], ['exited', 25.621]])
  assert.deepEqual(normalized(log).flatMap((e) => (e[1] === 'e' && e[2].t.startsWith('compaction.') ? [e[2].t] : [])), ['compaction.started', 'compaction.ended'])
  assert.equal(factsOf(log).turns, 2)
  assert.deepEqual(timeline(fixture('opencode-compaction-failed')), [['idle', 0.374], ['working', 1.315], ['done', 1.356], ['working', 3.822], ['failed', 3.827], ['exited', 31.52]])
})

test('opencode: a subagent runs in a child session: its spawn, its own calls and tokens, the cost of both', () => {
  const log = fixture('opencode-subagent')
  assert.deepEqual(timeline(log), [['idle', 0.386], ['working', 1.324], ['done', 28.404], ['exited', 32.516]])
  const facts = factsOf(log)
  assert.deepEqual(facts.subagentRuns.map(({ id, type, description, background, model, tokens, ended }) => ({ id, type, description, background, model, tokens, ended })), [{
    id: 'ses_e201c544fffe80lM0SieunJ9ZX', type: 'general', description: 'List files and read README.md', background: false, model: 'openrouter/google/gemini-4-argon',
    tokens: { input: 11997, output: 162, cacheRead: 7543, cacheWrite: 0 }, ended: 'ok',
  }])
  assert.equal(facts.costUsd, 0.0403009)
  const [turn] = turnsOf(log)
  assert.deepEqual(stepWords(turn.steps), ['shell ok: tower whoami', 'subagent ok: List files and read README.md'])
  assert.ok(turn.answer?.startsWith('The subagent found seven items'))
  assert.deepEqual(conversationsOf(log).map((c) => c.id), ['ses_e201c71d6ffeNa6W5MCwi8FXQ6'])
})

test('opencode: a session nobody prompts stays idle, an MCP server waiting on a login included', () => {
  assert.deepEqual(timeline(fixture('opencode-mcp-auth')), [['idle', 0.355], ['exited', 11.93]])
})

test('opencode: the board says what its workers can show and run, the models as its latest session reported them', () => {
  const logs = [fixture('opencode-basic'), fixture('opencode-failed')]
  const config = { runtimes: { claude: { argv: ['claude'] }, opencode: { argv: ['opencode'] } }, env: {}, projects: { lab: { name: 'lab', hub: '/hub/lab', repos: [] } } } as unknown as Config
  const { runtimes } = board(viewOf(config, { sessions: logs.map((log) => ({ header: log.header, facts: factsOf(log) })), host: { ids: new Set(), protocol: HOST_PROTOCOL } }))
  assert.deepEqual(runtimes.opencode.statuses, ['booting', 'idle', 'working', 'needs_input', 'done', 'failed', 'exited', 'lost'])
  assert.deepEqual(runtimes.opencode.absent, ['rateLimits', 'watching', 'peers', 'slashCommands', 'modelList'])
  assert.deepEqual(runtimes.opencode.models, [
    { id: 'openrouter/google/gemini-4-hydrogen', efforts: ['low', 'medium', 'high', 'xhigh'] },
    { id: 'openrouter/google/gemini-4-carbon', efforts: ['low', 'medium', 'high'] },
    { id: 'openrouter/google/gemini-4-argon', efforts: ['low', 'medium', 'high'] },
  ])
  assert.deepEqual([runtimes.claude.statuses.length, runtimes.claude.absent, runtimes.claude.models.map((m) => m.id)], [10, [], ['fable', 'opus', 'sonnet', 'haiku']])
})

test("opencode: its default model is the one a spawn that asked for none ran on, as the spawn's fact says", () => {
  const log = fixture('opencode-basic')
  const asked = (fact: Record<string, string>): SessionLog => ({ header: log.header, events: [[0, 'h', { hook_event_name: 'tower.asked', ...fact }], ...log.events] as LogEvent[] })
  const config = { runtimes: { claude: { argv: ['claude'] }, opencode: { argv: ['opencode'] } }, env: {}, projects: { lab: { name: 'lab', hub: log.header.cwd, repos: [] } } } as unknown as Config
  const defaultsOf = (log: SessionLog) => board(viewOf(config, { sessions: [{ header: log.header, facts: factsOf(log) }], host: { ids: new Set(), protocol: HOST_PROTOCOL } })).runtimes.opencode.defaults
  assert.ok(factsOf(log).model)
  assert.equal(defaultsOf(asked({})).model, factsOf(log).model)
  assert.equal(defaultsOf(asked({ model: 'openrouter/google/gemini-4-argon' })).model, undefined)
  assert.equal(defaultsOf(log).model, undefined)
})

test('a session whose command exited with an error before its runtime started says so on its card, naming the command', () => {
  const header = { ...fixture('opencode-basic').header, argv: ['opencode-missing', '--standalone'] }
  const config = { runtimes: { claude: { argv: ['claude'] }, opencode: { argv: ['opencode-missing'] } }, env: {}, projects: { lab: { name: 'lab', hub: header.cwd, repos: [] } } } as unknown as Config
  const cardOf = (events: unknown[]) => {
    const log = { header, events } as SessionLog
    return board(viewOf(config, { sessions: [{ header, facts: factsOf(log) }], host: { ids: new Set(), protocol: HOST_PROTOCOL } })).floors[0].cards[0]
  }
  const facts = [[0.001, 'h', { hook_event_name: 'tower.named', callsign: 'MORGAN-87' }], [0.001, 'h', { hook_event_name: 'tower.asked' }]]
  assert.match(cardOf([...facts, [0.005, 'x', { exitCode: 1 }]]).startFailure ?? '', /^opencode-missing exited with code 1 before opencode started: .*`tower doctor`/)
  assert.equal(cardOf([...facts, [0.2, 'o', 'error\r\n'], [0.3, 'x', { exitCode: 1 }]]).startFailure, undefined)
  assert.equal(cardOf([...facts, [0.005, 'x', { exitCode: 0 }]]).startFailure, undefined)
})

test('opencode: a worker is named by the callsign it was started under, which its TUI never shows', () => {
  const log = fixture('opencode-basic')
  const [header, ...events] = [log.header, ...log.events]
  const named: SessionLog = { header, events: [[0, 'h', { hook_event_name: 'tower.named', callsign: 'TYPED-7' }], ...events] as LogEvent[] }
  const config = { runtimes: { claude: { argv: ['claude'] }, opencode: { argv: ['opencode'] } }, env: {}, projects: { lab: { name: 'lab', hub: header.cwd, repos: [] } } } as unknown as Config
  const callsignOf = (log: SessionLog) =>
    board(viewOf(config, { sessions: [{ header: log.header, facts: factsOf(log) }], host: { ids: new Set(), protocol: HOST_PROTOCOL } })).floors.flatMap((f) => f.cards).find((c) => c.id === header.id)?.callsign
  assert.equal(callsignOf(named), 'TYPED-7')
  assert.notEqual(callsignOf(log), 'TYPED-7')
})

test('opencode: a worker the tower killed has gone home, one killed from outside is stranded, though both exit 130', () => {
  const config = { runtimes: { claude: { argv: ['claude'] }, opencode: { argv: ['opencode'] } }, env: {}, projects: { lab: { name: 'lab', hub: '/hub/lab', repos: [] } } } as unknown as Config
  const cardOf = (log: SessionLog) => {
    const { status, stranded, killed } = board(viewOf(config, { sessions: [{ header: log.header, facts: factsOf(log) }], host: { ids: new Set(), protocol: HOST_PROTOCOL } })).floors[0].cards[0]
    return { exit: factsOf(log).exitCode, status, stranded, killed }
  }
  assert.deepEqual(cardOf(fixture('opencode-sent-home')), { exit: 130, status: 'exited', stranded: false, killed: true })
  assert.deepEqual(cardOf(fixture('opencode-killed-outside')), { exit: 130, status: 'exited', stranded: true, killed: false })
})

test('opencode: a plugin whose subscribe loop died says on its card that the tower stopped hearing it', () => {
  const log = fixture('opencode-basic')
  const cut = log.events.findIndex((e) => e[1] === 'h' && (e[2] as { hook_event_name?: string }).hook_event_name === 'session.execution.started')
  const at = log.events[cut][0] as number
  const failed: SessionLog = { header: log.header, events: [...log.events.slice(0, cut + 1), [at, 'h', { hook_event_name: 'plugin.failed', message: 'Error: stream closed\n    at subscribe (index.js:90:11)' }]] as LogEvent[] }
  const config = { runtimes: { claude: { argv: ['claude'] }, opencode: { argv: ['opencode'] } }, env: {}, projects: { lab: { name: 'lab', hub: log.header.cwd, repos: [] } } } as unknown as Config
  const cardOf = (log: SessionLog) => board(viewOf(config, { sessions: [{ header: log.header, facts: factsOf(log) }], host: { ids: new Set([log.header.id]), protocol: HOST_PROTOCOL } })).floors[0].cards[0]
  const card = cardOf(failed)
  assert.equal(card.eventsLost, "The tower stopped hearing opencode's events (Error: stream closed): its status stands where they stopped. Kill it and resume its conversation to hear it again.")
  assert.equal(cardOf(log).eventsLost, undefined)
  const ended: SessionLog = { ...failed, events: [...failed.events, [at + 1, 'x', { exitCode: 0 }]] as LogEvent[] }
  assert.equal(cardOf(ended).eventsLost, "The tower stopped hearing opencode's events (Error: stream closed): its status stands where they stopped.")
})
