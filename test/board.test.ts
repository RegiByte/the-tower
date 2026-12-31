import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { foldLog } from '../src/checkpoints.ts'
import { factsOf } from '../src/bridge/facts.ts'
import { allCards, board, boardOf, cardReads, heardMovesAt, homeSince, onBoard, placedOn, presentBuild, presentCards, unresumableAt, type Card, type Floor } from '../src/bridge/board.ts'
import { bucketStart } from '../src/bridge/stats.ts'
import { heldBy, resumeName } from '../src/bridge/chains.ts'
import { CALLSIGNS, callsigns } from '../src/shared/callsign.ts'
import { gistLine, statusName, statusTitle } from '../src/shared/status-words.ts'
import { speechOf } from '../extensions/tower3d/renderer/src/cards.ts'
import type { Config, SessionLog } from '../src/shared/model.ts'
import type { BranchRead, RepoRead, TreeRead } from '../src/bridge/worktrees.ts'
import { HOST_PROTOCOL, type HostLive } from '../src/shared/protocol.ts'
import { tagOf } from '../src/shared/tags.ts'
import { CARRY_ON } from '../src/shared/launch.ts'
import { cardPart, floorHomes, floorThreads, type ThreadFile } from '../extensions/reviews/threads.ts'
import { fixture } from './replay.ts'
import { keptRead, reposOf, repoRead, treeRead } from './repos.ts'
import { viewOf } from './view.ts'
import { callsOf, verbsOf } from './actions.ts'
import { scratchDir } from './scratch.ts'

const SCRATCH = scratchDir('tower-board-')

const callsign = callsigns(CALLSIGNS)

const CONFIG: Config = {
  runtimes: { claude: { argv: ['claude'] } },
  env: {},
  projects: { tower: { name: 'tower', hub: '/hub', repos: [] }, lab: { name: 'lab', hub: '/lab', repos: [] }, t: { name: 't', hub: '/tmp/mct2/hub', repos: [] }, trust: { name: 'trust', hub: '/tmp/mc-sailor98/trustme', repos: [] }, rec: { name: 'rec', hub: '/tmp/mc-prometheus-30/work', repos: [] } },
}

const hostWith = (...ids: string[]): HostLive => ({ ids: new Set(ids), protocol: HOST_PROTOCOL })

/** A recorded session moved to its project's hub in `CONFIG`, where it can be resumed. */
const homed = (log: SessionLog, cwd = CONFIG.projects[log.header.project].hub): SessionLog => ({ ...log, header: { ...log.header, cwd } })

const cardsOf = (logs: SessionLog[], host = hostWith()) =>
  board(viewOf(CONFIG, { sessions: logs.map((log) => ({ header: log.header, facts: factsOf(log) })), host })).floors.flatMap((f) => f.cards)

test("boardOf: commands and each floor's preferred one are absent in single-command mode, present and resolved in multi", () => {
  const single = board(viewOf(CONFIG))
  assert.equal(single.runtimes.claude.commands, undefined)
  assert.equal(single.floors[0].runtimes.claude.command, undefined)
  const multiConfig: Config = { runtimes: { claude: { argv: { a: ['claude'], b: ['claude-mom'] } } }, env: {}, projects: { tower: { name: 'tower', hub: '/hub', repos: [], runtimes: { claude: { command: 'b' } } } } }
  const multi = board(viewOf(multiConfig))
  assert.deepEqual(multi.runtimes.claude.commands, ['a', 'b'])
  assert.equal(multi.floors[0].runtimes.claude.command, 'b')
})

test("a card's heardAt shows the start of the 5 s grain it was heard in, then its end, then holds", () => {
  const whole = fixture('tool-turn')
  const log = { ...whole, events: whole.events.filter((e) => e[0] <= 15) }
  const heard = log.header.startedAt + factsOf(log).heardAt! * 1000
  const start = heard - (heard % 5000)
  assert.notEqual(heard, start)
  const at = (now: number) => {
    const b = board(viewOf(CONFIG, { sessions: [{ header: log.header, facts: factsOf(log) }], host: hostWith(log.header.id), now }))
    return { heardAt: b.floors[0].cards[0].heardAt, moves: heardMovesAt(b, now) }
  }
  assert.deepEqual(at(heard), { heardAt: start, moves: start + 5000 })
  assert.deepEqual(at(start + 5000), { heardAt: start + 5000, moves: start + 10_000 })
  assert.deepEqual(at(start + 10_000), { heardAt: start + 5000, moves: undefined })
})

test('a runtime the config no longer runs stays on the board for the cards that ran it, marked unconfigured', () => {
  const log = fixture('codex-failed')
  const ran = board(viewOf(CONFIG, { sessions: [{ header: { ...log.header, project: 'lab' }, facts: factsOf(log) }], host: hostWith() }))
  assert.equal(ran.floors.flatMap((f) => f.cards)[0].runtime, 'codex')
  assert.deepEqual(Object.keys(ran.runtimes), ['claude', 'codex'])
  assert.equal(ran.runtimes.codex.unconfigured, true)
  assert.equal(ran.runtimes.codex.label, 'Codex')
  assert.equal(ran.runtimes.claude.unconfigured, undefined)
  assert.deepEqual(Object.keys(board(viewOf(CONFIG)).runtimes), ['claude'], 'nobody ran it: not listed')
})

test("a Claude worker whose tower mod didn't load is flagged: Claude raised its classic hooks, none of the mod's events", () => {
  const onTower = (log: SessionLog): SessionLog => ({ ...log, header: { ...log.header, project: 'tower' } })
  const [unloaded, loaded] = cardsOf([onTower(fixture('mod-unloaded')), onTower(fixture('tool-turn'))])
  assert.deepEqual([unloaded.pluginUnloaded, unloaded.runtimeRelease, loaded.pluginUnloaded], [true, undefined, false])
  assert.deepEqual([factsOf(fixture('mod-unloaded')).plugin, factsOf(fixture('tool-turn')).plugin], ['missing', 'started'])
})

test('a session card carries its prompt, context and cost', () => {
  const log = fixture('tool-turn')
  const [card] = board(viewOf(CONFIG, { sessions: [{ header: log.header, facts: factsOf(log) }], host: hostWith() })).floors[0].cards
  assert.equal(card.status, 'exited')
  assert.equal(card.conversations.at(-1)!.prompt, 'List the files in src/bridge with ls, then tell me in one sentence what status.ts does.')
  assert.equal(card.context, 22)
  assert.ok(card.costUsd! > 0)
  assert.equal(card.tool, 'Bash ls -la /Users/developer/code/learning/managing-claudes/src/bridge')
})

/** The log up to second `t`, the session still running. */
const until = (log: SessionLog, t: number): SessionLog => ({ ...log, events: log.events.filter((e) => e[0] <= t) })

test('a working card says what Claude told the user between tool calls, until its turn ends', () => {
  const log = fixture('step-answers')
  const live = hostWith(log.header.id)
  const says = (t: number) => cardsOf([until(log, t)], live)[0]
  assert.deepEqual(says(3.3).says, [])
  assert.deepEqual(says(3.4).says, ["Reading the project's package.json to understand the TypeScript setup."])
  assert.deepEqual(says(6.86).says, [
    "Reading the project's package.json to understand the TypeScript setup.",
    "Reading the project's tsconfig.json to find the TypeScript target.",
    'The project uses TypeScript target `es2024`.',
  ])
  assert.deepEqual(speechOf(says(6.86)), [
    "Reading the project's package.json to understand the TypeScript setup.",
    "Reading the project's tsconfig.json to find the TypeScript target.",
    'The project uses TypeScript target es2024.',
  ])
  assert.equal(says(6.9).status, 'done')
  assert.deepEqual(says(6.9).says, [])
})

test('Esc mid-answer ends the turn: what Claude said before it is cleared', () => {
  const log = fixture('interrupt-says')
  const says = (t: number) => cardsOf([until(log, t)], hostWith(log.header.id))[0]
  assert.deepEqual(says(6.19).says, ["I'll read facts.txt to see what inspiration awaits."])
  assert.equal(says(6.194).status, 'idle')
  assert.deepEqual(says(6.194).says, [])
})

test('steps logged without their text say nothing', () => {
  const log = fixture('tool-turn')
  assert.deepEqual(cardsOf([until(log, 18)], hostWith(log.header.id))[0].says, [])
})

test('the latest rate-limit reading of any session stands for the account', () => {
  const sessions = ['api-error', 'interrupts'].map(fixture).map((log) => ({ header: log.header, facts: factsOf(log) }))
  const latest = sessions.map((s) => s.facts.rateLimits!).sort((a, b) => b.at - a.at)[0]
  assert.deepEqual(board(viewOf(CONFIG, { sessions, host: hostWith() })).limits[0].rateLimits, latest.limits)
})

test('a session without a logged exit is lost once the host stops running it', () => {
  const log = fixture('interrupts')
  const running = { ...log, events: log.events.filter((e) => e[1] !== 'x') }
  const header = log.header
  assert.equal(board(viewOf(CONFIG, { sessions: [{ header, facts: factsOf(running) }], host: hostWith(header.id) })).floors[1].cards[0].status, 'done')
  assert.equal(board(viewOf(CONFIG, { sessions: [{ header, facts: factsOf(running) }], host: hostWith() })).floors[1].cards[0].status, 'lost')
  assert.equal(board(viewOf(CONFIG, { sessions: [{ header, facts: factsOf(running) }] })).hostUp, false)
  assert.equal(board(viewOf(CONFIG, { host: { ids: new Set(), protocol: HOST_PROTOCOL - 1 } })).hostOutdated, true)
})

test('a resumed session links to the session whose conversation it continues', () => {
  const [source, resumed] = [fixture('resume-source'), fixture('resumed')]
  const [sourceCard, resumedCard] = [source, resumed].map((log) => cardsOf([source, resumed]).find((c) => c.id === log.header.id)!)
  const [sourceConversation, resumedConversation] = [sourceCard.conversations, resumedCard.conversations].map((conversations) => {
    assert.equal(conversations.length, 1)
    return conversations[0]
  })
  assert.equal(sourceConversation.id, resumedConversation.id)
  assert.deepEqual(sourceConversation.resumedBy, { id: resumed.header.id, callsign: resumedCard.callsign, startedAt: resumed.header.startedAt })
  assert.equal(sourceConversation.resumes, undefined)
  assert.deepEqual(resumedConversation.resumes, { id: source.header.id, callsign: sourceCard.callsign, startedAt: source.header.startedAt })
  assert.equal(resumedConversation.resumedBy, undefined)
  assert.equal(resumedCard.model, 'claude-haiku-4-5-20251001')
  assert.equal(resumedCard.effort, undefined)
})

test('a conversation is held by the running session in it, from the moment its resume starts', () => {
  const [source, resumed] = [fixture('resume-source'), fixture('resumed')]
  const conversation = factsOf(source).conversations[0].id
  const sessionsOf = (logs: SessionLog[]) => logs.map((log) => ({ header: log.header, facts: factsOf(log) }))
  const id = resumed.header.id
  assert.equal(heldBy(conversation, sessionsOf([source, resumed]), new Set([id]))?.header.id, id)
  assert.equal(heldBy(conversation, sessionsOf([source, { ...resumed, events: [] }]), new Set([id]))?.header.id, id, 'before Claude reports it, by its --resume')
  assert.equal(heldBy(conversation, sessionsOf([source, resumed]), new Set()), undefined, 'nobody runs it')
})

test('a done session waits on you until someone types to it; moving the mouse over it is not typing', () => {
  const log = fixture('resumed')
  const until = (t: number) => ({ ...log, events: log.events.filter((e) => e[0] <= t) })
  const waiting = (t: number) => cardsOf([until(t)], hostWith(log.header.id))[0].waiting
  assert.equal(waiting(1), false)
  assert.equal(waiting(16.51), true)
  assert.equal(waiting(87.5), true)
  assert.equal(waiting(88.7), false)
})

test('waits: a screen that blocks first, then a question naming its call, then an answer, each keyed by its worker and when it began', () => {
  const logs = [until(fixture('resumed'), 20), until(fixture('interrupts'), 140), until(fixture('trust-dialog'), 10)]
  const { waiting } = board(viewOf(CONFIG, { sessions: logs.map((log) => ({ header: log.header, facts: factsOf(log) })), host: hostWith(...logs.map((l) => l.header.id)) }))
  assert.deepEqual(waiting, [
    { id: '20261006-215201-f54e', key: '20261006-215201-f54e@1791323522082', reason: 'blocked', since: 1791323522082, detail: 'trust' },
    { id: '20261002-024020-385b', key: '20261002-024020-385b@1790908953237', reason: 'asks', since: 1790908953237, detail: 'Write /Users/developer/mc-deny-probe.txt', ask: 'permission', call: 'toolu_01D5jm4u7TBBSKzjg7zWWnYk',
      asked: { t: 'permission', tool: 'Write', touches: { t: 'path', value: '/Users/developer/mc-deny-probe.txt' }, writes: { path: '/Users/developer/mc-deny-probe.txt', lines: 1 } },
    },
    { id: '20261003-115149-aee9', key: '20261003-115149-aee9@1791028325519', reason: 'done', since: 1791028325519 },
  ])
  const blocked = cardsOf([logs[2]], hostWith(logs[2].header.id))[0]
  assert.deepEqual([blocked.status, blocked.blocked, blocked.attention, verbsOf(blocked).includes('drive'), verbsOf(blocked).includes('submit')], ['blocked', 'trust', 'needs', true, false])
})

test('attention: working at a turn, needs you on a question, ready on an answer, quiet when idle, broken once lost or failed', () => {
  const log = fixture('interrupts')
  const attention = (t: number, live: string[]) =>
    cardsOf([{ ...log, events: log.events.filter((e) => e[0] <= t && e[1] !== 'x') }], hostWith(...live))[0].attention
  const id = [log.header.id]
  assert.equal(attention(110, id), 'quiet')
  assert.equal(attention(131, id), 'working')
  assert.equal(attention(140, id), 'needs')
  assert.equal(attention(140, []), 'broken')
  assert.equal(cardsOf([log])[0].attention, 'quiet')
  const failed = until(fixture('api-error'), 20)
  assert.deepEqual(cardsOf([failed], hostWith(failed.header.id)).map((c) => [c.waiting, c.attention]), [[true, 'broken']])
  const answered = until(fixture('resumed'), 20)
  assert.deepEqual(cardsOf([answered], hostWith(answered.header.id)).map((c) => [c.waiting, c.attention]), [[true, 'ready']])
})

test('a failed worker says what its turn failed with, when its runtime says, until its next prompt', () => {
  const until = (log: SessionLog, t: number) => ({ ...log, events: log.events.filter((e) => e[0] <= t) })
  const failureAt = (name: string, t: number) => {
    const { header, events } = until(fixture(name), t)
    return cardsOf([{ header: { ...header, project: fixture('api-error').header.project }, events }], hostWith(header.id))[0].failure
  }
  assert.match(failureAt('codex-failed', 1)!, /The fixture model refuses this request/)
  assert.equal(failureAt('codex-failed', 3), undefined)
  assert.equal(failureAt('codex-retried', 2), undefined)
  assert.equal(failureAt('opencode-failed', 5), 'The fixture model refuses every request.')
  assert.equal(failureAt('api-error', 20), undefined)
})

test('a resumed session shows its conversation’s last prompt and answer until it has its own', () => {
  const [source, resumed] = [fixture('resume-source'), fixture('resumed')]
  const until = (t: number) => cardsOf([source, { ...resumed, events: resumed.events.filter((e) => e[0] < t) }]).find((c) => c.id === resumed.header.id)!
  const latest = (t: number) => {
    const { prompt, answer } = until(t).conversations[0]
    return { prompt, answer }
  }
  assert.deepEqual(latest(14), { prompt: '-reply with exactly the word PONG and nothing else', answer: 'PONG' })
  assert.deepEqual(latest(15), { prompt: 'what single word did you answer before? reply with it lowercase', answer: 'PONG' })
  assert.deepEqual(latest(17), { prompt: 'what single word did you answer before? reply with it lowercase', answer: 'pong' })
})

test('a worker reused with /clear holds both conversations, each resumable on its own', () => {
  const [card] = cardsOf([fixture('clear')])
  assert.deepEqual(
    card.conversations.map(({ id, prompt, answer }) => [id, prompt, answer]),
    [
      ['526186c3-7066-4691-9d1c-065cdc2d62a8', 'reply with exactly the word PONG and nothing else', 'PONG'],
      ['8c9fb546-abf3-4905-9965-c35b35401235', 'reply with exactly the word PING and nothing else', 'PING'],
    ],
  )
})

test('sessions that never held a conversation resume nothing, and offer their Brief as every worker does', () => {
  const fresh = fixture('api-error')
  const unprompted = (id: string, startedAt: number) => ({ header: { ...fresh.header, id, startedAt }, events: fresh.events.filter((e) => e[0] < 14) })
  const cards = cardsOf([unprompted('first', 1000), unprompted('second', 2000)])
  assert.deepEqual(cards.map((c) => c.conversations), [[], []])
  assert.deepEqual(cards.map((c) => verbsOf(c)), [['brief'], ['brief']])
})

test('verbs: a live session is driven and killed, takes a prompt at its composer and at its prompt, and is briefed from its start', () => {
  const log = homed(fixture('interrupts'))
  const at = (t: number, live: string[]) => cardsOf([{ ...log, events: log.events.filter((e) => e[0] <= t && e[1] !== 'x') }], hostWith(...live))[0]
  const id = [log.header.id]
  assert.deepEqual(verbsOf(at(5, id)), ['drive', 'brief', 'kill', 'send-home'])
  assert.deepEqual(verbsOf(at(110, id)), ['drive', 'submit', 'prompt', 'clear-and-prompt', 'follow-up', 'brief', 'kill', 'send-home'])
  assert.deepEqual(verbsOf(at(140, id)), ['drive', 'brief', 'kill', 'send-home'])
  assert.deepEqual(at(140, id).conversations.map((c) => verbsOf(c)), [[]])
  assert.deepEqual(verbsOf(at(140, [])), ['resume', 'carry-on', 'brief', 'let-go'])
})

test('a leave survives a message or a notice arriving as its turn ends, and only the user typing cancels it', () => {
  const log = until(homed(fixture('interrupts')), 140)
  const live = hostWith(log.header.id)
  const after = (...added: SessionLog['events']) => {
    const [card] = cardsOf([{ ...log, events: [...log.events, ...added] }], live)
    return card.leaving
  }
  const left: SessionLog['events'][number] = [141, 'h', { hook_event_name: 'tower.leave' }]
  const prompted = (kind: string): SessionLog['events'][number] => [142, 'h', { hook_event_name: 'prompt.submit', origin: { kind }, text: 'x' }]
  assert.equal(after(left), true)
  for (const kind of ['unclassified', 'task-notification', 'peer']) assert.equal(after(left, prompted(kind)), true, kind)
  for (const kind of ['composer', 'bridge']) assert.equal(after(left, prompted(kind)), false, kind)
})

test('a key typed after an answer arrives, inside the same typing grain, still counts as read', () => {
  const whole = fixture('tool-turn')
  const cut = whole.events.find((e) => factsOf({ ...whole, events: whole.events.filter((x) => x[0] <= e[0]) }).state.status === 'done')![0]
  const log: SessionLog = { ...whole, events: whole.events.filter((e) => e[0] <= cut) }
  const state = factsOf(log).state
  const enteredAt = log.header.startedAt + state.since * 1000
  const startedAt = log.header.startedAt + (5000 - (enteredAt % 5000)) + 1000
  const typed: SessionLog = { header: { ...log.header, startedAt }, events: [...log.events, [state.since + 2, 'i', 'x']] }
  const [card] = cardsOf([homed(typed)], hostWith(log.header.id))
  assert.equal(card.waiting, false)
})

test('let go: a stranded worker leaves duty for the archive on the tower.letGo the host appends, its conversation still resumable', () => {
  const log = homed(fixture('interrupts'))
  const lost = { ...log, events: log.events.filter((e) => e[0] <= 140 && e[1] !== 'x') }
  const [stranded] = cardsOf([lost])
  assert.equal(stranded.onDuty, true)
  assert.deepEqual(callsOf(stranded)['let-go'], ['let-go', { id: log.header.id }])
  const [letGo] = cardsOf([{ ...lost, events: [...lost.events, [150, 'h', { hook_event_name: 'tower.letGo' }]] }])
  assert.equal(letGo.onDuty, false)
  assert.equal(letGo.letGoAt, log.header.startedAt + 150_000)
  assert.ok(verbsOf(letGo).includes('resume') && !verbsOf(letGo).includes('let-go'))
  assert.equal(letGo.heardAt, stranded.heardAt)
})

test('carry on: a worker the host stopped mid-turn is cut off, and offers a resume on a prompt telling it so; one stopped after its turn is not', () => {
  const midTurn = homed(fixture('host-stopped-mid-turn'))
  const [cut, done] = cardsOf([midTurn, homed(fixture('host-stopped-done'))])
  assert.deepEqual([cut.status, cut.stranded, cut.cutOff, statusName(cut)], ['exited', true, true, 'stopped mid-turn, resumable'])
  assert.ok(verbsOf(cut).includes('resume') && verbsOf(cut).includes('carry-on'))
  assert.deepEqual(callsOf(cut)['carry-on'], ['resume', { id: midTurn.header.id, conversation: 'dd49802c-3de0-416f-ac89-3711b7f03bb4', prompt: CARRY_ON }])
  assert.deepEqual([done.status, done.stranded, done.cutOff, statusName(done)], ['exited', true, false, 'stopped, resumable'])
  assert.ok(verbsOf(done).includes('resume') && !verbsOf(done).includes('carry-on'))
  const [letGo] = cardsOf([{ ...midTurn, events: [...midTurn.events, [20, 'h', { hook_event_name: 'tower.letGo' }]] }])
  assert.deepEqual([letGo.cutOff, verbsOf(letGo).includes('resume'), verbsOf(letGo).includes('let-go')], [true, true, false])
})

test('a worker killed by a signal from outside the tower, caught or not, is stranded like one the host stopped; one the tower killed has ended', () => {
  const midTurn = homed(fixture('host-stopped-mid-turn'))
  const exitingWith = (exit: { exitCode: number; signal?: number }) => ({ ...midTurn, events: midTurn.events.map((e) => (e[1] === 'x' ? ([e[0], 'x', exit] as SessionLog['events'][number]) : e)) })
  const [killed, killedHard, sentHome, sentHomeHard] = cardsOf([exitingWith({ exitCode: 143 }), exitingWith({ exitCode: 0, signal: 9 }), exitingWith({ exitCode: 129 }), exitingWith({ exitCode: 0, signal: 1 })])
  for (const card of [killed, killedHard]) {
    assert.deepEqual([card.stranded, card.cutOff, card.onDuty, statusName(card)], [true, true, true, 'stopped mid-turn, resumable'])
    assert.ok(verbsOf(card).includes('resume') && verbsOf(card).includes('carry-on'))
  }
  for (const card of [sentHome, sentHomeHard]) assert.deepEqual([card.stranded, card.onDuty], [false, false])
})

test("a stranded worker holds its worktree until it is resumed or let go: Tidy never offers the folder its resume needs, nor prunes a lost one its resume recuts", () => {
  const tree = treeRead('/lab', 'odin-42', { absorbed: true })
  const repos = (present: boolean, detached: boolean) =>
    reposOf(repoRead('/lab', { trees: [{ ...tree, ...(detached && { branch: undefined }), present }] }))
  const log = homed(fixture('interrupts'), tree.path)
  const lost = { ...log, events: log.events.filter((e) => e[0] <= 140 && e[1] !== 'x') }
  const letGo = { ...lost, events: [...lost.events, [150, 'h', { hook_event_name: 'tower.letGo' }] as SessionLog['events'][number]] }
  const floorOf = (session: SessionLog, present = true, host = hostWith(), detached = false) =>
    board(viewOf(CONFIG, { sessions: [{ header: session.header, facts: factsOf(session) }], host, repos: repos(present, detached) })).floors.find((f) => f.id === 'lab')!
  const said = (f: ReturnType<typeof floorOf>) => [f.worktrees[0].state, f.worktrees[0].sessions, f.tidy.worktrees]
  const id = log.header.id
  assert.deepEqual(said(floorOf(lost, true, hostWith(id))), ['live', [id], []])
  assert.deepEqual(said(floorOf(lost)), ['live', [id], []])
  assert.deepEqual(said(floorOf(letGo)), ['removable', [], ['odin-42']])
  assert.deepEqual(said(floorOf(log)), ['removable', [], ['odin-42']])
  const lostHeld = floorOf(lost, false)
  assert.deepEqual([...said(lostHeld), verbsOf(lostHeld.worktrees[0])], ['lost', [id], [], ['recut']], 'held for its resume: recut, never pruned')
  const lostLetGo = floorOf(lost, false, hostWith(), true)
  assert.deepEqual([...said(lostLetGo), verbsOf(lostLetGo.worktrees[0])], ['lost', [], [], ['recut', 'prune']], 'a stranded worker on a detached HEAD is unresumable, off duty')
})

test('verbs: a stopped session resumes its conversation; once resumed, it leads to whoever resumed it', () => {
  const [source, resumed] = [fixture('resume-source'), fixture('resumed')]
  const [sourceCard, resumedCard] = [source, resumed].map((log) => cardsOf([source, resumed]).find((c) => c.id === log.header.id)!)
  assert.deepEqual(verbsOf(sourceCard), ['goto', 'brief'])
  assert.deepEqual(sourceCard.conversations.map((c) => verbsOf(c)), [['goto']])
  assert.deepEqual(verbsOf(resumedCard), ['resume', 'brief'])
  assert.deepEqual(cardsOf([homed(fixture('clear'))])[0].conversations.map((c) => verbsOf(c)), [['resume'], ['resume']])
})

test('verbs: what a session left running makes it reapable', () => {
  const log = homed(fixture('tool-turn'))
  const leftover = { pid: 4242, session: log.header.id, command: 'npm run dev', ports: [3000], orphan: true }
  const [card] = board(viewOf(CONFIG, { sessions: [{ header: log.header, facts: factsOf(log) }], host: hostWith(), processes: [leftover] })).floors[0].cards
  assert.ok(verbsOf(card).includes('reap'))
})

test('a past worker can be resumed only where its floor still has its folder, or its resume can restore it: else it says why, offers no resume and is off duty', () => {
  const log = homed(fixture('tool-turn'))
  const tree = treeRead('/hub', 'odin-42', { absorbed: true })
  const kept = keptRead('tower/odin-42', { tree: 'odin-42', absorbed: true })
  const reads = (trees: TreeRead[], more: { originHead?: string; kept?: BranchRead[] } = {}) =>
    reposOf(repoRead('/hub', { bases: more.originHead ? [more.originHead] : [], originHead: more.originHead, trees, kept: more.kept ?? [] }))
  const cardAt = (session: SessionLog, repos: Map<string, RepoRead>) =>
    board(viewOf(CONFIG, { sessions: [{ header: session.header, facts: factsOf(session) }], host: hostWith(), repos })).floors[0].cards[0]
  const inTree = homed(log, tree.path)
  const said = (c: Card) => [c.unresumable, verbsOf(c).includes('resume'), c.conversations.map((conv) => verbsOf(conv))]
  assert.deepEqual(said(cardAt(log, new Map())), [undefined, true, [['resume']]])
  assert.deepEqual(said(cardAt(homed(log, '/moved/hub'), new Map())), ['outside', false, [[]]])
  assert.deepEqual(said(cardAt(inTree, new Map())), [undefined, true, [['resume']]])
  assert.deepEqual(said(cardAt(inTree, reads([{ ...tree, present: true }]))), [undefined, true, [['resume']]])
  assert.deepEqual(said(cardAt(inTree, reads([{ ...tree, present: false }]))), [undefined, true, [['resume']]], 'lost, recut from its branch')
  assert.deepEqual(said(cardAt(inTree, reads([{ ...tree, branch: undefined, present: false }]))), ['gone', false, [[]]], 'lost on a detached HEAD')
  assert.deepEqual(said(cardAt(inTree, reads([], { kept: [kept] }))), [undefined, true, [['resume']]], 'its kept branch checked out again')
  assert.deepEqual(said(cardAt(inTree, reads([], { kept: [kept, { ...kept, branch: 'tower/odin-42-b' }] }))), ['gone', false, [[]]], 'two kept branches cut under its name')
  assert.deepEqual(said(cardAt(inTree, reads([], { originHead: 'origin/main' }))), [undefined, true, [['resume']]], "cut afresh from origin's default")
  assert.deepEqual(said(cardAt(inTree, reads([]))), ['gone', false, [[]]], 'no default on origin')
  const running = { ...inTree, events: inTree.events.filter((e) => e[1] !== 'x') }
  const liveGone = board(viewOf(CONFIG, { sessions: [{ header: running.header, facts: factsOf(running) }], host: hostWith(running.header.id), repos: reads([]) })).floors[0].cards[0]
  assert.deepEqual([liveGone.live, liveGone.unresumable, liveGone.worktree?.gone], [true, undefined, true])
  const stranded = (cwd: string) => cardsOf([homed({ ...log, events: log.events.filter((e) => e[1] !== 'x') }, cwd)])[0]
  assert.deepEqual([stranded('/hub').onDuty, stranded('/moved/hub').onDuty], [true, false])
  const spanning = { name: 'tower', hub: '/hub', repos: ['/lib'] }
  const both = (libPresent: boolean) =>
    reposOf(
      repoRead('/hub', { trees: [{ ...tree, present: true }] }),
      repoRead('/lib', { trees: [{ ...tree, path: '/lib/.worktrees/odin-42', branch: undefined, present: libPresent }] }),
    )
  const readsOf = (repos: Map<string, RepoRead>) => [...repos.values()]
  assert.deepEqual([unresumableAt(spanning, tree.path, readsOf(both(true))), unresumableAt(spanning, tree.path, readsOf(both(false)))], [undefined, 'gone'])
  const [source, resumed] = [fixture('resume-source'), fixture('resumed')].map((l) => homed(l, '/moved/hub'))
  const moved = cardsOf([source, resumed])
  assert.deepEqual([source, resumed].map((l) => moved.find((c) => c.id === l.header.id)!.unresumable), [undefined, 'outside'])
})

test('actions: each verb that is a request comes with its call, a resume naming the conversation it continues', () => {
  const log = homed(fixture('clear'))
  const card = cardsOf([log])[0]
  const [first, latest] = card.conversations.map((c) => c.id)
  assert.deepEqual(callsOf(card), { resume: ['resume', { id: log.header.id, conversation: latest }] })
  assert.deepEqual(card.conversations.map((c) => callsOf(c)), [
    { resume: ['resume', { id: log.header.id, conversation: first }] },
    { resume: ['resume', { id: log.header.id, conversation: latest }] },
  ])
  const live = cardsOf([{ ...log, events: log.events.filter((e) => e[1] !== 'x') }], hostWith(log.header.id))[0]
  assert.deepEqual(callsOf(live), { submit: ['submit', { id: log.header.id }], prompt: ['submit/at-prompt', { id: log.header.id }], 'clear-and-prompt': ['submit/after-clear', { id: log.header.id }], 'follow-up': ['submit/follow-up', { id: log.header.id }], kill: ['kill', { id: log.header.id }], 'send-home': [['kill', { id: log.header.id }]] })
  assert.deepEqual(callsOf(board(viewOf(CONFIG, { host: hostWith() })).floors[0]), {
    spawn: ['spawn', { project: 'tower' }],
    shell: ['shell/spawn', { project: 'tower' }],
    editor: ['open', {}],
  })
})

test('verbs: a floor spawns while the host is up and opens shells while the terms daemon is', () => {
  const floorVerbs = (live: HostLive | undefined, shells: [] | undefined) => verbsOf(board(viewOf(CONFIG, { host: live, shells })).floors[0])
  assert.deepEqual(floorVerbs(hostWith(), []), ['spawn', 'shell', 'editor'])
  assert.deepEqual(floorVerbs(undefined, []), ['shell', 'editor'])
  assert.deepEqual(floorVerbs(hostWith(), undefined), ['spawn', 'editor'])
})

test('collections: a floor holds every project’s collections, then its own, each with only its own items', () => {
  const config: Config = { ...CONFIG, collections: { drafts: { label: 'Drafts' } } }
  config.projects = { ...CONFIG.projects, lab: { ...CONFIG.projects.lab, collections: { notes: { label: 'Notes' } } } }
  const item = (project: string, collection: string, id: string) => ({ project, collection, id, size: 3, modifiedAt: 1000 })
  const items = [item('tower', 'drafts', 'a.md'), item('lab', 'drafts', 'b.md'), item('lab', 'notes', 'c.edn'), item('lab', 'stray', 'd.md')]
  const floors = board(viewOf(config, { host: hostWith(), items })).floors
  const shape = (id: string) => floors.find((f) => f.id === id)!.collections.map((c) => [c.id, c.label, c.items.map((i) => i.id)])
  assert.deepEqual(shape('tower'), [['drafts', 'Drafts', ['a.md']]])
  assert.deepEqual(shape('lab'), [['drafts', 'Drafts', ['b.md']], ['notes', 'Notes', ['c.edn']]])
  const [notes] = floors.find((f) => f.id === 'lab')!.collections.slice(1)
  assert.deepEqual([notes.dir, notes.items[0].tag], ['/c/lab/notes', tagOf('c.edn')])
})

test('collections: one declared for every project and again for one of them is a config error', () => {
  const config: Config = { ...CONFIG, collections: { drafts: { label: 'Drafts' } } }
  config.projects = { ...CONFIG.projects, lab: { ...CONFIG.projects.lab, collections: { drafts: { label: 'Mine' } } } }
  assert.throws(() => board(viewOf(config, { host: hostWith() })), /projects.lab.collections.drafts in the config: "drafts" is declared under collections for every project already/)
})

test('a card carries what its worker showed, oldest first, a target shown again moved last', () => {
  const log = fixture('shown')
  const shown = (t: number) => cardsOf([until(log, t)])[0].shown.map(({ kind, target, title }) => ({ kind, target, title }))
  const lab = '/private/tmp/mc-sandbox/lab'
  assert.deepEqual(shown(9), [{ kind: 'file', target: `${lab}/report/index.html`, title: 'Bench report' }])
  assert.deepEqual(shown(10), [
    { kind: 'file', target: `${lab}/report/index.html`, title: 'Bench report' },
    { kind: 'url', target: 'https://example.com', title: undefined },
    { kind: 'link', target: 'https://claude.ai/code/artifact/abc', title: 'The artifact' },
    { kind: 'file', target: `${lab}/plan.md`, title: 'Plan, again' },
  ])
  assert.equal(shown(200).at(-1)!.target, `${lab}/findings.md`)
  assert.equal(cardsOf([log])[0].shown[0].at, log.header.startedAt + 8771)
})

test('a resume of the latest conversation continues the worker: its callsign, and what it showed', () => {
  const logs = ['lineage-root', 'lineage-heir', 'lineage-fork'].map(fixture)
  const [root, heir] = logs.map((log) => cardsOf(logs).find((c) => c.id === log.header.id)!)
  const report = { kind: 'file', target: '/tmp/mc-sandbox/lab/reports/lineage.html', title: 'Lineage report', session: root.id }
  assert.equal(heir.callsign, root.callsign)
  assert.deepEqual(root.continuedBy, { id: heir.id, callsign: root.callsign })
  assert.deepEqual(heir.shown.map(({ kind, target, title, session }) => ({ kind, target, title, session })), [report])
  assert.equal(heir.shown[0].at, root.shown[0].at)
  assert.deepEqual(heir.lineage, [{ id: root.id, startedAt: 1791198499292 }, { id: heir.id, startedAt: 1791198520998 }])
  assert.deepEqual(root.lineage, [{ id: root.id, startedAt: 1791198499292 }])
})

test('a resume of an earlier conversation forks a new worker, with nothing shown yet', () => {
  const logs = ['lineage-root', 'lineage-heir', 'lineage-fork'].map(fixture)
  const [root, , fork] = logs.map((log) => cardsOf(logs).find((c) => c.id === log.header.id)!)
  assert.notEqual(fork.callsign, root.callsign)
  assert.deepEqual(fork.shown, [])
  assert.equal(fork.continuedBy, undefined)
})

test('a real Claude resume of its latest conversation keeps the callsign', () => {
  const logs = [fixture('resume-source'), fixture('resumed')]
  const [source, resumed] = logs.map((log) => cardsOf(logs).find((c) => c.id === log.header.id)!)
  assert.equal(resumed.callsign, source.callsign)
  assert.deepEqual(source.continuedBy, { id: resumed.id, callsign: source.callsign })
})

test('a card counts the turns that ran to their Stop: an interrupt or a failure ends none', () => {
  assert.deepEqual(['tool-turn', 'interrupts', 'api-error', 'clear'].map((name) => cardsOf([fixture(name)])[0].turns), [2, 1, 0, 2])
})

test('a worker counts its turns across the sessions it ran as', () => {
  const logs = [fixture('resume-source'), fixture('resumed')]
  const [source, resumed] = logs.map((log) => cardsOf(logs).find((c) => c.id === log.header.id)!)
  assert.equal(source.turns, 1)
  assert.equal(resumed.turns, 2)
})

test('a resume runs under its worker’s callsign when it carries the worker on, under its own on a fork', () => {
  const logs = ['lineage-root', 'lineage-heir'].map(fixture)
  const sessions = logs.map((log) => ({ header: log.header, facts: factsOf(log) }))
  const [root, heir] = sessions
  const [first, latest] = root.facts.conversations.map((c) => c.id)
  const rootName = cardsOf(logs).find((c) => c.id === root.header.id)!.callsign
  assert.equal(resumeName(heir, latest, '20261005-120000-0000', sessions, callsign), rootName)
  assert.equal(resumeName(root, first, '20261005-120000-0000', sessions, callsign), callsign('20261005-120000-0000'))
  assert.notEqual(callsign('20261005-120000-0000'), rootName)
})

test('the config’s callsigns name every worker; a list that can’t name them is a config error', () => {
  const log = fixture('tool-turn')
  const named = (callsigns?: unknown) =>
    board(viewOf({ ...CONFIG, callsigns } as Config, { sessions: [{ header: log.header, facts: factsOf(log) }], host: hostWith() })).floors.flatMap((f) => f.cards)[0].callsign
  assert.equal(callsigns(['ALPHA', 'BRAVO'])('20261005-120000-0000'), 'ALPHA-51')
  assert.equal(callsigns(['ALPHA', 'BRAVO'])('20261008-141236-9772'), 'BRAVO-85')
  assert.equal(named(['ALPHA', 'BRAVO']), callsigns(['ALPHA', 'BRAVO'])(log.header.id))
  assert.equal(named(undefined), callsign(log.header.id))
  assert.throws(() => named([]), /at least one name/)
  assert.throws(() => named(['ALPHA', 'bravo']), /can't call a worker "bravo"/)
  assert.throws(() => named(['ALPHA', 'ALPHA']), /names ALPHA twice/)
})

test('a worker keeps the callsign it ran under, whatever the list says now; a continuation keeps its first session’s', () => {
  const named = (fixtures: string[], callsigns: string[]) =>
    board(viewOf({ ...CONFIG, callsigns } as Config, { sessions: fixtures.map(fixture).map((log) => ({ header: log.header, facts: factsOf(log) })), host: hostWith() })).floors.flatMap((f) => f.cards).map((c) => c.callsign)
  assert.deepEqual(named(['peer-receiver'], ['ALPHA', 'BRAVO']), ['BISHOP-44'])
  assert.deepEqual(named(['lineage-root', 'lineage-heir'], ['ALPHA', 'BRAVO']).sort(), ['MORIARTY-05', 'MORIARTY-05'])
})

test('a card says it compacts while Claude compacts, by /compact or inside a turn', () => {
  const at = (name: string, t: number) => {
    const log = fixture(name)
    return cardsOf([until(log, t)], hostWith(log.header.id))[0]
  }
  assert.equal(at('compact-auto', 18).compacting, false)
  assert.equal(at('compact-auto', 19).compacting, true)
  assert.equal(gistLine(at('compact-auto', 19)), 'compacting the conversation')
  assert.equal(at('compact-auto', 20.4).compacting, false)
  assert.equal(at('compact-auto', 22).compacting, true)
  assert.equal(at('compact-auto', 26).compacting, false)
  assert.equal(at('compact-auto', 26).status, 'working')
  assert.equal(at('compact-manual', 22).compacting, true)
  assert.equal(at('compact-manual', 25).compacting, false)
  assert.equal(at('compact-manual', 25).status, 'idle')
  assert.equal(at('compact-auto-outside-org', 20).compacting, true)
  assert.equal(at('compact-manual-outside-org', 10).compacting, true)
})

test('review threads: each checkout’s on its floor, what each worker hasn’t seen, and whether its work has landed', () => {
  const log = fixture('tool-turn')
  const me = callsign(log.header.id)
  const message = (author: string, n: number) => ({ author, at: '2026-10-06 15:00', n, anchors: [], body: 'x' })
  const files: Record<string, ThreadFile[]> = {
    tower: [{ id: 'main.md', thread: { checkout: 'main', messages: [message('user', 1), message(me, 2), message('user', 3), message('user', 4)] } }],
    lab: [{ id: 'odin-42.md', thread: { checkout: 'odin-42', messages: [message('user', 1)] } }],
  }
  const tree = (absorbed: boolean) => treeRead('/lab', 'odin-42', { unpushed: 1, absorbed })
  const repos = (dirty: number, absorbed: boolean) =>
    reposOf(repoRead('/hub', { main: { dirty, ahead: 0 } }), repoRead('/lab', { trees: [tree(absorbed)] }))
  const floors = (dirty: number, absorbed: boolean) => board(viewOf(CONFIG, { sessions: [{ header: log.header, facts: factsOf(log) }], host: hostWith(), repos: repos(dirty, absorbed) })).floors
  const threadsOn = (f: Floor) => floorThreads(f, files[f.id])
  const [tower, lab] = floors(0, true)
  assert.deepEqual([tower.cards[0].checkout, cardPart(tower.cards[0], tower, files.tower, undefined, 0).unseen], ['main', 2])
  const note = ['reviews/append', { project: 'tower', checkout: 'main' }]
  assert.deepEqual(threadsOn(tower), [{
    key: 'tower/main', checkout: 'main', id: 'main.md', tag: tagOf('main.md'), messages: 4, last: { author: 'user', at: '2026-10-06 15:00', n: 4 }, landed: true, resolved: [],
    state: { is: 'live' }, actions: [{ verb: 'note', call: note }],
  }])
  assert.deepEqual(threadsOn(lab).map((t) => [t.checkout, t.landed, t.state, verbsOf(t)]), [['odin-42', true, { is: 'landed' }, []]])
  assert.deepEqual(floorHomes(lab, threadsOn(lab)).map((h) => [h.key, h.state, verbsOf(h), 'tag' in h]), [['lab/main', { is: 'live' }, ['note'], false], ['lab/odin-42', { is: 'landed' }, [], true]], 'every checkout git knows has a review home, its thread where it has a file')
  assert.deepEqual(threadsOn(floors(0, false)[1]).map((t) => [t.state, verbsOf(t)]), [[{ is: 'live' }, ['note']]])
  assert.ok(verbsOf(lab).includes('tidy'))
  const [dirtyTower, unmergedLab] = floors(1, false)
  assert.deepEqual([threadsOn(dirtyTower)[0].landed, threadsOn(unmergedLab)[0].landed], [false, false])
  assert.deepEqual(tower.main, { dirty: 0, ahead: 0, changed: 0, inUse: false }, 'the floor says where its main checkouts stand')
})

test('a card says where its checkout’s work stands, and its thread’s, offering a note on it only while that work goes on', () => {
  const log = homed(fixture('tool-turn'))
  const tree: TreeRead = treeRead('/hub', 'odin-42', { unpushed: 1, absorbed: true, against: 'origin/main' })
  const reads = (trees: TreeRead[], kept: BranchRead[] = []) => reposOf(repoRead('/hub', { trees, kept }))
  const filed = (at: string): ThreadFile => ({ id: `odin-42@${at}.md`, thread: { checkout: 'odin-42', messages: [] } })
  const cardOf = (session: SessionLog, repos: Map<string, RepoRead>, files: ThreadFile[] = [], host = hostWith()) => {
    const floor = board(viewOf(CONFIG, { sessions: [{ header: session.header, facts: factsOf(session) }], host, repos })).floors[0]
    return { ...floor.cards[0], part: cardPart(floor.cards[0], floor, files, undefined, 0) }
  }
  const said = (c: ReturnType<typeof cardOf>) => [c.checkoutState, c.part.threadState, c.part.note !== undefined]
  const inTree = homed(log, tree.path)
  assert.deepEqual(said(cardOf(log, reads([]))), [{ is: 'live' }, { is: 'live' }, true])
  assert.deepEqual(cardOf(log, reads([])).part.note, ['reviews/append', { project: 'tower', checkout: 'main' }])
  assert.deepEqual(said(cardOf(inTree, new Map())), [{ is: 'live' }, { is: 'live' }, true])
  assert.deepEqual(said(cardOf(inTree, reads([{ ...tree, absorbed: false }]))), [{ is: 'live' }, { is: 'live' }, true])
  assert.deepEqual(said(cardOf(inTree, reads([tree]))), [{ is: 'landed', on: 'origin/main' }, { is: 'landed', on: 'origin/main' }, false])
  assert.deepEqual(cardOf(inTree, reads([{ ...tree, own: 2 }])).checkoutState, { is: 'landed', on: 'origin/main' })
  assert.deepEqual(cardOf(inTree, reads([{ ...tree, own: 0 }])).checkoutState, { is: 'landed', on: 'origin/main', empty: true })
  assert.deepEqual(cardOf(inTree, reads([{ ...tree, against: 'origin/tower/first', into: 'origin/main' }])).checkoutState, { is: 'landed', on: 'origin/main' }, 'a stacked lane absorbed into origin’s default says it landed there')
  const thread: ThreadFile = { id: 'odin-42.md', thread: { checkout: 'odin-42', messages: [{ author: 'user', at: '2026-10-06 15:00', n: 1, anchors: [], body: 'x' }] } }
  assert.deepEqual([cardOf(inTree, reads([{ ...tree, absorbed: false }]), [thread]).part.unseen, cardOf(inTree, reads([tree]), [thread]).part.unseen], [1, undefined])
  const running = { ...inTree, events: inTree.events.filter((e) => e[1] !== 'x') }
  assert.deepEqual(said(cardOf(running, reads([tree]), [], hostWith(running.header.id))), [{ is: 'live' }, { is: 'live' }, true])
  assert.deepEqual(said(cardOf(running, reads([tree]))), [{ is: 'live' }, { is: 'live' }, true])
  assert.deepEqual(said(cardOf(inTree, reads([{ ...tree, present: false }]))), [{ is: 'gone' }, { is: 'gone' }, false])
  assert.deepEqual(said(cardOf(inTree, reads([]))), [{ is: 'gone' }, { is: 'gone' }, false])
  const branch = (absorbed: boolean): BranchRead => ({ branch: 'tower/odin-42', head: 'abc', base: 'origin/main', tree: 'odin-42', unpushed: 1, absorbed, risk: [] })
  assert.deepEqual(cardOf(inTree, reads([], [branch(true)])).checkoutState, { is: 'landed', on: 'origin/main' })
  assert.deepEqual(cardOf(inTree, reads([], [branch(false)])).checkoutState, { is: 'gone' })
  assert.deepEqual(cardOf(inTree, reads([], [{ ...branch(true), own: 0 }])).checkoutState, { is: 'landed', on: 'origin/main', empty: true })
  const later = filed('2099-01-01-0000')
  const landedLater = { is: 'landed', filed: { id: later.id, tag: tagOf(later.id), at: '2099-01-01 00:00' } }
  const withFiled = cardOf(inTree, reads([]), [filed('2000-01-01-0000'), later])
  assert.deepEqual([withFiled.checkoutState, withFiled.part.threadState, withFiled.part.filed], [{ is: 'gone' }, landedLater, landedLater.filed], 'the core says gone; the thread Tidy filed after it began says landed')
  assert.deepEqual(cardOf(inTree, reads([]), [filed('2000-01-01-0000')]).part.threadState, { is: 'gone' })
})

test('a watching worker is quiet and waits on nobody; the turn that ends done waits on you', () => {
  const log = fixture('background-shell')
  const at = (t: number) => {
    const running = until(log, t)
    return board(viewOf(CONFIG, { sessions: [{ header: log.header, facts: factsOf(running) }], host: hostWith(log.header.id) }))
  }
  const watching = cardsOf([until(log, 40)], hostWith(log.header.id))[0]
  assert.deepEqual([watching.status, watching.waiting, watching.attention, verbsOf(watching).includes('submit')], ['watching', false, 'quiet', true])
  assert.deepEqual(at(40).waiting, [])
  assert.deepEqual(at(50).waiting.map((w) => w.reason), ['done'])
})

test('a hire’s answer to its hirer’s prompt waits on the hirer while it runs, or on its lead once moved under another; else, and for a prompt of the user’s, on you', () => {
  const answered = until(fixture('resumed'), 20)
  const prompt = factsOf(answered).conversations.at(-1)!.prompt!
  const hire = { ...answered, header: { ...answered.header, argv: [...answered.header.argv, '--', prompt] } }
  const idle = until(fixture('interrupts'), 110)
  const hirer = { ...idle, events: [...idle.events, [110, 'h', { hook_event_name: 'tower.hire', id: hire.header.id }]] } as SessionLog
  const at = (logs: SessionLog[], live: string[]) => {
    const b = board(viewOf(CONFIG, { sessions: logs.map((log) => ({ header: log.header, facts: factsOf(log) })), host: hostWith(...live) }))
    const card = b.floors.flatMap((f) => f.cards).find((c) => c.id === hire.header.id)!
    return { card, waits: b.waiting.map((w) => w.id) }
  }
  const both = [hire.header.id, hirer.header.id]
  const onHirer = at([hire, hirer], both)
  assert.deepEqual([onHirer.card.waiting, onHirer.card.waitsOn, onHirer.card.attention, onHirer.waits], [false, { id: hirer.header.id, callsign: callsign(hirer.header.id) }, 'ready', []])
  const hirerGone = at([hire, hirer], [hire.header.id])
  assert.deepEqual([hirerGone.card.waiting, hirerGone.card.waitsOn, hirerGone.waits], [true, undefined, [hire.header.id]])
  const usersPrompt = at([answered, { ...hirer, events: [...idle.events, [110, 'h', { hook_event_name: 'tower.hire', id: answered.header.id }]] } as SessionLog], both)
  assert.deepEqual([usersPrompt.card.waiting, usersPrompt.card.attention, usersPrompt.waits], [true, 'ready', [hire.header.id]])
  const lead = { ...idle, header: { ...idle.header, id: `${idle.header.id}-lead` } } as SessionLog
  const edge = (movedBy?: string) => ({ ...hire, events: [...hire.events, [20, 'h', { hook_event_name: 'tower.reports-to', callsign: callsign(lead.header.id), session: lead.header.id, by: 'tower', ...(movedBy && { movedBy }) }]] }) as SessionLog
  const moved = at([edge(hirer.header.id), hirer, lead], [...both, lead.header.id])
  assert.deepEqual([moved.card.waiting, moved.card.waitsOn, moved.card.reportsTo], [false, { id: lead.header.id, callsign: callsign(lead.header.id) }, lead.header.id])
  const leadGone = at([edge(hirer.header.id), hirer, lead], both)
  assert.deepEqual([leadGone.card.waiting, leadGone.card.waitsOn, leadGone.waits], [true, undefined, [hire.header.id]])
  const placed = at([edge(), hirer, lead], [...both, lead.header.id])
  assert.deepEqual([placed.card.waitsOn, placed.card.reportsTo], [{ id: hirer.header.id, callsign: callsign(hirer.header.id) }, lead.header.id])
})

test("a log that lost its header reads broken on the floor its directory is on, with a real time, offers nothing that needs its facts, and leaves other sessions alone", () => {
  const dir = mkdtempSync(path.join(SCRATCH, 'board-'))
  const file = path.join(dir, '20261002-023909-f6dc.jsonl')
  writeFileSync(file, `null\n[1,"h",${JSON.stringify({ hook_event_name: 'SessionStart', cwd: '/lab' })}]\n`)
  const lost = foldLog(path.join(dir, 'cache'), file)!.session
  const placed = placedOn(CONFIG)(lost)
  assert.equal(placed.header.project, 'lab')
  const healthy = homed(fixture('tool-turn'))
  const b = board(viewOf(CONFIG, { sessions: [placed, { header: healthy.header, facts: factsOf(healthy) }], host: hostWith(), now: lost.header.startedAt + 1000 }))
  const card = b.floors.find((f) => f.id === 'lab')!.cards[0]
  assert.equal(card.id, lost.header.id)
  assert.equal(card.attention, 'broken')
  assert.equal(statusName(card), 'broken')
  assert.deepEqual(card.broken, { message: "its first line isn't a session's header (null)", at: Date.UTC(2026, 9, 2, 2, 39, 9), code: 'header' })
  assert.equal(gistLine(card), "log unreadable from its start: its first line isn't a session's header (null)")
  assert.match(statusTitle(card), /nothing resumes it/)
  assert.equal(card.onDuty, false)
  assert.ok(!verbsOf(card).includes('resume') && !verbsOf(card).includes('let-go'))
  assert.equal(b.floors.find((f) => f.id === 'tower')!.cards.length, 1)
})

const UNFOLLOWABLE = 'the fold threw on purpose'

test("an event the fold can't follow breaks its session there: its facts stop, the card reads broken and why, and it can still be killed, then resumed", () => {
  const recorded = homed(fixture('stop-without-tasks'))
  const log = { ...recorded, events: recorded.events.map((e): SessionLog['events'][number] => (e[0] === 8.056 ? [8.056, 'h', { get hook_event_name(): string { throw new Error(UNFOLLOWABLE) } }] : e)) }
  const facts = factsOf(log)
  assert.deepEqual(facts.broken, { message: UNFOLLOWABLE, at: 8.056, code: 'h' })
  assert.equal(facts.state.status, 'working')
  assert.equal(facts.state.since, 0.061)
  assert.equal(facts.heardAt, 7.035)
  assert.equal(facts.hostStopped, undefined)

  const [running] = cardsOf([log], hostWith(log.header.id))
  assert.equal(running.status, 'working')
  assert.equal(running.attention, 'broken')
  assert.equal(running.waiting, false)
  assert.equal(running.stuck, false)
  assert.deepEqual(running.broken, { message: UNFOLLOWABLE, at: log.header.startedAt + 8056, code: 'h' })
  assert.equal(statusName(running), 'broken')
  assert.match(gistLine(running), /^log unreadable past a hook \(.+\): the fold threw on purpose$/)
  assert.deepEqual(speechOf(running), [])
  assert.deepEqual(verbsOf(running), ['drive', 'submit', 'follow-up', 'brief', 'kill', 'send-home'])

  const [killed] = cardsOf([log])
  assert.equal(killed.status, 'lost')
  assert.equal(killed.attention, 'broken')
  assert.deepEqual(verbsOf(killed), ['resume', 'brief', 'let-go'])
  const [letGo] = cardsOf([{ ...log, events: [...log.events, [20, 'h', { hook_event_name: 'tower.letGo' }]] }])
  assert.equal(letGo.onDuty, false)
  assert.equal(letGo.broken?.code, 'h')
})

test('presentCards and cardReads: the board cut from the cards that can be on it is the board cut from every card, a card built alone is its card among every card, and the cards since an instant are those of every card', () => {
  const names = readdirSync(path.join(import.meta.dirname, 'fixtures')).filter((f) => f.endsWith('.jsonl')).map((f) => f.slice(0, -'.jsonl'.length))
  const sessions = names.map(fixture).filter((log) => log.header.argv).map((log) => {
    const project = log.header.project in CONFIG.projects ? log.header.project : 'tower'
    const header = { ...log.header, project, cwd: CONFIG.projects[project].hub }
    return { header, facts: factsOf({ ...log, header }) }
  })
  const done = sessions.filter((s) => s.facts.state.status === 'exited' && s.header.project === 'tower')
  const running = sessions.filter((s) => s.facts.state.status !== 'exited')
  const [upper, lower, gone] = done
  const [lead, hire, orphan] = running
  gone.facts = { ...gone.facts, hired: [orphan.header.id], letGoAt: gone.facts.state.since + 86_400 * 2 }
  lead.facts = { ...lead.facts, hired: [upper.header.id] }
  upper.facts = { ...upper.facts, hired: [lower.header.id] }
  lower.facts = { ...lower.facts, hired: [hire.header.id] }
  const crewLive = [lead.header.id, hire.header.id, orphan.header.id]
  const tree = treeRead('/hub', 'w', { absorbed: true, against: 'origin/main' })
  for (const held of [lead, upper]) held.header = { ...held.header, project: 'tower', cwd: tree.path }
  const repos = reposOf(repoRead('/hub', { trees: [tree] }))
  const starts = sessions.map((s) => s.header.startedAt).sort((a, b) => a - b)
  const logFiles = new Map(sessions.map((s, i) => [s.header.id, { archived: i % 3 === 0, bytes: 1 }]))
  for (const now of [starts[0], starts[starts.length >> 1], starts.at(-1)! + 86_400_000 * 9])
    for (const host of [undefined, hostWith(...sessions.filter((_, i) => i % 2).map((s) => s.header.id)), hostWith(...crewLive)]) {
      const view = viewOf({ ...CONFIG, retention: { days: 3 } }, { sessions, host, logFiles, repos, processes: [{ pid: 1, session: sessions[5].header.id, command: 'node', ports: [], orphan: true }], now })
      assert.deepEqual(board(view), boardOf(view, presentBuild(view).indices, allCards(view)))
      const kept = onBoard(bucketStart(now, 'day'))
      const present = new Map(presentCards(view).map((c) => [c.id, c]))
      const every = allCards(view)
      for (const c of every.filter(kept)) assert.deepEqual(present.get(c.id), c)
      assert.deepEqual([...present.values()].filter((c) => c.live), every.filter((c) => c.live))
      const reads = cardReads(view)
      for (const c of every) assert.deepEqual(reads.card(c.id), c)
      const letGo = gone.header.startedAt + (gone.facts.state.since + 86_400) * 1000
      for (const at of [...starts.slice(0, 3), starts[starts.length >> 1], starts.at(-1)!, letGo, now - 86_400_000 * 3, now])
        assert.deepEqual(cardReads(view).cardsSince(at), every.filter(homeSince(at)))
    }
})

test('cardReads: an ended session sharing a worktree with an unrelated live worker gets the checkout state its card has among every card', () => {
  const names = readdirSync(path.join(import.meta.dirname, 'fixtures')).filter((f) => f.endsWith('.jsonl')).map((f) => f.slice(0, -'.jsonl'.length))
  const sessions = names.map(fixture).filter((log) => log.header.argv).map((log) => {
    const header = { ...log.header, project: 'tower', cwd: CONFIG.projects.tower.hub }
    return { header, facts: { ...factsOf({ ...log, header }), hired: [], reportsTo: undefined } }
  })
  const ended = sessions.find((s) => s.facts.state.status === 'exited')!
  const live = sessions.find((s) => s.facts.state.status !== 'exited')!
  const tree = treeRead('/hub', 'w', { absorbed: true, against: 'origin/main' })
  for (const s of [ended, live]) s.header = { ...s.header, cwd: tree.path }
  const view = viewOf(CONFIG, { sessions, host: hostWith(live.header.id), repos: reposOf(repoRead('/hub', { trees: [tree] })), now: live.header.startedAt })
  const every = allCards(view).find((c) => c.id === ended.header.id)!
  assert.deepEqual(cardReads(view).card(ended.header.id)?.checkoutState, every.checkoutState)
})

test("cardReads: an ended hirer the board's build holds only as a live hire's hirer gets the reportsTo its card has among every card", () => {
  const names = readdirSync(path.join(import.meta.dirname, 'fixtures')).filter((f) => f.endsWith('.jsonl')).map((f) => f.slice(0, -'.jsonl'.length))
  const sessions = names.map(fixture).filter((log) => log.header.argv).map((log) => {
    const header = { ...log.header, project: 'tower', cwd: CONFIG.projects.tower.hub }
    return { header, facts: { ...factsOf({ ...log, header }), hired: [] as string[], reportsTo: undefined } }
  })
  const [top, middle] = sessions.filter((s) => s.facts.state.status === 'exited')
  const hire = sessions.find((s) => s.facts.state.status !== 'exited')!
  top.facts = { ...top.facts, hired: [middle.header.id] }
  middle.facts = { ...middle.facts, hired: [hire.header.id] }
  const now = Math.max(top.header.startedAt, middle.header.startedAt, hire.header.startedAt) + 86_400_000 * 2
  const view = viewOf(CONFIG, { sessions, host: hostWith(hire.header.id), now })
  const every = allCards(view).find((c) => c.id === middle.header.id)!
  assert.equal(every.reportsTo, top.header.id)
  assert.equal(cardReads(view).card(middle.header.id)?.reportsTo, every.reportsTo)
})
