import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { board } from '../src/bridge/board.ts'
import { conversationsOf } from '../src/bridge/conversation.ts'
import { factsOf } from '../src/bridge/facts.ts'
import { turnsByConversation } from '../src/bridge/turns.ts'
import { foldLog } from '../src/checkpoints.ts'
import { checkedEdit } from '../src/config-edit.ts'
import { loadRuntime } from '../src/runtime-modules.ts'
import { Manifest } from '../src/shared/extensions.ts'
import { runtimeLabel } from '../src/shared/health.ts'
import { EVERY_PART, EVERY_PLACE } from '../src/shared/launch.ts'
import { coreFlags, spawnRequest } from '../src/shared/launches.ts'
import type { Config, SessionLog } from '../src/shared/model.ts'
import { HOST_PROTOCOL } from '../src/shared/protocol.ts'
import { contributeRuntime, contributedRuntime, withdrawRuntime, type ContributedRuntime } from '../src/shared/runtimes.ts'
import { fixture, timeline } from './replay.ts'
import { viewOf } from './view.ts'

/**
 * A runtime an extension contributes (decision `runtime-extensions`), held to its contract by the example under
 * `examples/extensions/echo`: its sessions recorded on a sandbox, spawned, prompted, killed and resumed through the
 * tower, read back through the registry as the tower and the CLI read them.
 */

const ECHO = path.join(import.meta.dirname, '..', 'examples', 'extensions', 'echo')

const manifestIn = (dir: string) => Manifest.parse(JSON.parse(readFileSync(path.join(dir, 'extension.json'), 'utf8')))

const echo = await loadRuntime({ id: 'echo', dir: ECHO, manifest: manifestIn(ECHO) }, 'test')

/** `body` run with the echo runtime contributed, withdrawn after. */
const withEcho = async <T>(body: () => T | Promise<T>): Promise<T> => {
  contributeRuntime(echo)
  try {
    return await body()
  } finally {
    withdrawRuntime(echo)
  }
}

const turnsOf = (log: SessionLog) =>
  Object.values(turnsByConversation(log)).flat().map((t) => [t.prompt, t.steps.map((s) => (s.t === 'tool' ? `${s.tool} ${s.outcome}: ${s.line}` : s.t)), t.answer])

const CONFIG = { runtimes: { claude: { argv: ['claude'] }, echo: { argv: ['node', 'agent.mjs'] } }, env: {}, projects: { lab: { name: 'lab', hub: '/tmp/tower-pi-69/lab', repos: [] } } } as unknown as Config

const boardOf = (log: SessionLog) => board(viewOf(CONFIG, { sessions: [{ header: log.header, facts: factsOf(log) }], host: { ids: new Set([log.header.id]), protocol: HOST_PROTOCOL } }))

test('a contributed runtime: each turn runs from idle to done, its prompts, tool calls and answers read by its module', () =>
  withEcho(() => {
    const log = fixture('echo-basic')
    assert.deepEqual(timeline(log), [['idle', 0.042], ['working', 0.043], ['done', 0.044], ['working', 12.746], ['done', 12.747], ['exited', 14.801]])
    const facts = factsOf(log)
    assert.deepEqual([facts.model, facts.turns, facts.runtimeRelease, facts.broken], ['echo', 2, '1.0.0', undefined])
    assert.deepEqual(turnsOf(log), [
      ['hello from the fixture', ['count ok: hello from the fixture'], 'You said: hello from the fixture (22 characters)'],
      ['a second prompt', ['count ok: a second prompt'], 'You said: a second prompt (15 characters)'],
    ])
  }))

test('a contributed runtime: a resume continues the conversation it names, as the same worker', () =>
  withEcho(() => {
    const log = fixture('echo-resume')
    assert.deepEqual(timeline(log), [['idle', 0.047], ['working', 0.049], ['done', 0.049], ['exited', 229.581]])
    assert.deepEqual(conversationsOf(log).map(({ id, prompt, answer, resumed }) => [id, prompt, answer, resumed]), [
      ['ea01bc29-c8a2-4d15-9995-3d8edf0df7df', 'after the resume', 'You said: after the resume (16 characters)', true],
    ])
    assert.deepEqual(conversationsOf(fixture('echo-basic')).map((c) => c.id), ['ea01bc29-c8a2-4d15-9995-3d8edf0df7df'])
  }))

test('a contributed runtime is on the board as its manifest declares it, while it is contributed and the config names it', async () => {
  const log = fixture('echo-basic')
  const on = await withEcho(() => boardOf(log))
  assert.deepEqual(on.runtimes.echo, {
    label: 'Echo',
    tested: { lowest: '1.0.0', highest: '1.0.0' },
    statuses: ['booting', 'idle', 'working', 'done', 'exited', 'lost'],
    absent: ['rateLimits', 'watching', 'peers', 'callsignInTui', 'slashCommands', 'modelList'],
    models: [],
    defaults: { model: 'echo', effort: undefined },
    untested: [],
  })
  assert.deepEqual(Object.keys(on.floors[0].runtimes), ['claude', 'echo'])
  const off = boardOf(log)
  assert.deepEqual([Object.keys(off.runtimes), Object.keys(off.floors[0].runtimes)], [['claude'], ['claude']])
  const [card] = off.floors[0].cards
  assert.equal(card.broken?.message, 'no reader for runtime "echo": the tower reads claude, opencode, codex logs, and the extension that contributes "echo" is off, missing or not running (tower extensions)')
  assert.deepEqual([runtimeLabel(on, card.runtime), runtimeLabel(off, card.runtime)], ['Echo', 'echo'])
})

test("a session of a runtime no extension contributes breaks where it is read, and is folded again from its start once one does", async () => {
  const cache = mkdtempSync(path.join(os.tmpdir(), 'tower-runtime-'))
  const log = path.join(import.meta.dirname, 'fixtures', 'echo-basic.jsonl')
  assert.match(foldLog(cache, log)!.session.facts.broken!.message, /^no reader for runtime "echo"/)
  assert.equal(foldLog(cache, log)!.session.facts.broken?.code, 'h', 'the checkpoint of a broken fold holds while nothing contributes the runtime')
  await withEcho(() => {
    const { facts } = foldLog(cache, log)!.session
    assert.deepEqual([facts.broken, facts.turns], [undefined, 2])
  })
  rmSync(cache, { recursive: true })
})

test("a contributed runtime's module composes its sessions' arguments; the core adds the command and the callsign's fact", () =>
  withEcho(() => {
    const started = spawnRequest({ ...EVERY_PART, runtime: 'echo', kind: 'spawn', launch: { prompt: 'hi', command: 'work' } }, EVERY_PLACE)
    assert.deepEqual([started.runtime, started.command, started.args[0], started.args[2], started.args.at(-1)], ['echo', 'work', '--name', '--brief', 'hi'])
    assert.deepEqual(started.facts.find((f) => f.hook_event_name === 'tower.named'), { hook_event_name: 'tower.named', callsign: EVERY_PART.name })
    assert.deepEqual(coreFlags('echo'), ['--name', '--brief', '--resume'])
  }))

test('a runtime no extension contributes composes no session', () => {
  assert.throws(() => spawnRequest({ ...EVERY_PART, runtime: 'echo', kind: 'spawn', launch: {} }, EVERY_PLACE), /^Error: no runtime "echo": no running extension contributes it$/)
})

test('a runtime module that lacks a part of the contract is refused as it loads, naming the part', async () => {
  const dir = path.join(mkdtempSync(path.join(os.tmpdir(), 'tower-runtime-')), 'echo')
  cpSync(ECHO, dir, { recursive: true })
  const file = path.join(dir, 'runtime.ts')
  writeFileSync(file, readFileSync(file, 'utf8').replace(/\n {2}spawn: .*\n/, '\n'))
  await assert.rejects(loadRuntime({ id: 'echo', dir, manifest: manifestIn(dir) }, 'lacking'), /^Error: runtime\.ts lacks spawn: its default export is the runtime/)
  rmSync(path.dirname(dir), { recursive: true })
})

test("an extension's next version replaces its runtime before the last one halts, and the last one's halt leaves it", () => {
  const next: ContributedRuntime = { ...echo, hash: 'next' }
  contributeRuntime(echo)
  contributeRuntime(next)
  withdrawRuntime(echo)
  assert.equal(contributedRuntime('echo'), next)
  withdrawRuntime(next)
  assert.equal(contributedRuntime('echo'), undefined)
})

test("turning off the extension that contributes a runtime the config names is a config edit like any other", () => {
  const config = { runtimes: { claude: { argv: ['claude'] }, echo: { argv: ['node', 'agent.mjs'] } }, extensions: { echo: { path: ECHO } } } as unknown as Config
  assert.equal(checkedEdit(config, { t: 'add', key: ['extensions', 'echo', 'off'], value: true }).t, 'added')
  assert.match(JSON.stringify(checkedEdit(config, { t: 'add', key: ['runtimes', 'gemini'], value: { argv: ['gemini'] } })), /runtimes\.gemini: names no runtime the tower runs/)
})
