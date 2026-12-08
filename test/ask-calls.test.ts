import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { test } from 'node:test'
import { boardAskOf, type AskCall } from '../src/bridge/asks.ts'
import { firstAskOf } from '../src/bridge/board.ts'
import { claudeAskCall } from '../src/bridge/runtimes/claude.ts'
import { opencodeAskCall } from '../src/bridge/runtimes/opencode.ts'
import { factsAfter, initialFacts } from '../src/bridge/facts.ts'
import type { AskKind } from '../src/bridge/events.ts'
import { toolCallOf } from '../src/bridge/turns.ts'
import type { SessionLog } from '../src/shared/model.ts'
import { fixture } from './replay.ts'

/**
 * Each call a recorded session asked about, in the order asked: the call read as an ask, beside the kind its wait
 * named, which the ask's `t` repeats. A plan, and what a write writes, is cut to its first line.
 */
const asked = (log: SessionLog): AskCall[] => {
  const step = factsAfter(log.header)
  let facts = initialFacts(log.header)
  const calls = new Map<string, AskKind>()
  for (const event of log.events) {
    facts = step(facts, event)
    for (const ask of facts.state.asks ?? []) if (ask.call && !calls.has(ask.call)) calls.set(ask.call, ask.kind)
  }
  return [...calls].map(([call, kind]) => {
    const ask = toolCallOf(log, call)!.ask!
    assert.equal(ask.t, kind)
    if (ask.t === 'plan') return { ...ask, plan: ask.plan.split('\n')[0]! }
    if (ask.t === 'permission' && ask.writes && 'text' in ask.writes) return { ...ask, writes: { ...ask.writes, text: ask.writes.text.split('\n')[0]! } }
    return ask
  })
}

const options = (...labels: string[]) => labels.map((label) => ({ label }))

test("Claude's permissions read the path they write, and a write its text", async () => {
  assert.deepEqual(asked(await fixture('ask-permission')), [
    { t: 'permission', tool: 'Write', touches: { t: 'path', value: '/private/var/tmp/tower-freyja-cc/scenarios/ask-permission/hello.txt' }, writes: { path: '/private/var/tmp/tower-freyja-cc/scenarios/ask-permission/hello.txt', text: 'hi' } },
    { t: 'permission', tool: 'Write', touches: { t: 'path', value: '/private/var/tmp/tower-freyja-cc/scenarios/ask-permission/notes.txt' }, writes: { path: '/private/var/tmp/tower-freyja-cc/scenarios/ask-permission/notes.txt', text: 'hi' } },
  ])
})

test("Claude's questions read multiSelect as many, each with an answer of one's own, and drop a description that repeats its label", async () => {
  assert.deepEqual(asked(await fixture('ask-questions')), [
    {
      t: 'question',
      questions: [
        { header: 'Fruit', text: 'Which fruit?', options: options('Apple', 'Pear'), many: false, typed: true },
        { header: 'Toppings', text: 'Which toppings?', options: options('Honey', 'Nuts', 'Cream'), many: true, typed: true },
      ],
    },
    { t: 'question', questions: [{ header: 'Color', text: 'Which color?', options: options('Red', 'Blue'), many: false, typed: true }] },
  ])
})

test("Claude's plans read the plan they were called with, though ExitPlanMode runs with none", async () => {
  assert.deepEqual(asked(await fixture('ask-plan')), [
    { t: 'plan', plan: '# Plan: Add CONTRIBUTING.md' },
    { t: 'plan', plan: '# Plan: Add CONTRIBUTING.md' },
    {
      t: 'permission',
      tool: 'Write',
      touches: { t: 'path', value: '/var/tmp/tower-freyja-cc/scenarios/ask-plan/CONTRIBUTING.md' },
      writes: { path: '/var/tmp/tower-freyja-cc/scenarios/ask-plan/CONTRIBUTING.md', text: '# Contributing' },
    },
  ])
})

test("opencode's permissions read the command they run", async () => {
  assert.deepEqual(asked(await fixture('opencode-ask-permission')), [
    { t: 'permission', tool: 'shell', touches: { t: 'command', value: 'mkdir -p one' } },
    { t: 'permission', tool: 'shell', touches: { t: 'command', value: 'mkdir -p two' } },
  ])
})

test("opencode's questions read multiple as many, each with an answer of one's own", async () => {
  const [ask] = asked(await fixture('opencode-ask-questions'))
  assert.equal(ask?.t, 'question')
  assert.deepEqual(
    ask.t === 'question' && ask.questions.map(({ header, options, many, typed }) => ({ header, labels: options.map((o) => o.label), many, typed })),
    [
      { header: 'Lentil colour', labels: ['Red', 'Green', 'Brown'], many: false, typed: true },
      { header: 'Cooking method', labels: ['Boil', 'Pressure cook'], many: false, typed: true },
      { header: 'Spices', labels: ['Cumin', 'Turmeric', 'Chili'], many: true, typed: true },
    ],
  )
})

test("An edit's permission carries its old and new text; opencode's write its text", () => {
  assert.deepEqual(claudeAskCall('Edit', { file_path: '/w/README.md', old_string: 'lab', new_string: 'lab, edited', replace_all: false }), {
    t: 'permission',
    tool: 'Edit',
    touches: { t: 'path', value: '/w/README.md' },
    writes: { path: '/w/README.md', edits: [{ old: 'lab', new: 'lab, edited' }] },
  })
  assert.deepEqual(opencodeAskCall('write', { content: 'one\ntwo\n', path: 'notes.txt' }), {
    t: 'permission',
    tool: 'write',
    touches: { t: 'path', value: 'notes.txt' },
    writes: { path: 'notes.txt', text: 'one\ntwo\n' },
  })
})

test('A permission whose input names nothing it touches shows the whole input', () => {
  assert.deepEqual(claudeAskCall('mcp__chat__send', { channel: 'c1', text: 'hello' }), {
    t: 'permission',
    tool: 'mcp__chat__send',
    touches: { t: 'input', value: '{\n  "channel": "c1",\n  "text": "hello"\n}' },
  })
  assert.deepEqual(opencodeAskCall('websearch', { query: 'lentils' }), { t: 'permission', tool: 'websearch', touches: { t: 'input', value: '{\n  "query": "lentils"\n}' } })
})

test('A question or plan whose input holds none reads as no ask', () => {
  assert.equal(claudeAskCall('AskUserQuestion', {}), undefined)
  assert.equal(claudeAskCall('AskUserQuestion', { questions: [{ question: 'Which?' }] }), undefined)
  assert.equal(claudeAskCall('ExitPlanMode', {}), undefined)
  assert.equal(opencodeAskCall('question', { questions: 'red' }), undefined)
})

test("A wait's ask on the board is its call's read, what a permission writes said by its lines", () => {
  const runtimes = new Set<string>()
  for (const name of readdirSync(new URL('fixtures', import.meta.url)).filter((f) => f.endsWith('.jsonl')).map((f) => f.slice(0, -'.jsonl'.length))) {
    const log = fixture(name)
    const step = factsAfter(log.header)
    let facts = initialFacts(log.header)
    for (const event of log.events) {
      facts = step(facts, event)
      const ask = firstAskOf({ header: log.header, facts })
      if (ask?.call === undefined) continue
      const read = toolCallOf(log, ask.call)?.ask
      assert.deepEqual(ask.asked, read && boardAskOf(read), `${name}: ${ask.call}`)
      runtimes.add(log.header.runtime ?? 'claude')
    }
  }
  assert.deepEqual([...runtimes].sort(), ['claude', 'codex', 'opencode'])
})

test("The board says an edit by its replacements' lines and a write by its own, never their text", () => {
  assert.deepEqual(boardAskOf(claudeAskCall('Edit', { file_path: '/w/a.md', old_string: 'one\ntwo', new_string: 'three', replace_all: false })!), {
    t: 'permission',
    tool: 'Edit',
    touches: { t: 'path', value: '/w/a.md' },
    writes: { path: '/w/a.md', edits: 1, old: 2, new: 1 },
  })
  assert.deepEqual(boardAskOf(opencodeAskCall('write', { content: 'one\ntwo\n', path: 'notes.txt' })!), {
    t: 'permission',
    tool: 'write',
    touches: { t: 'path', value: 'notes.txt' },
    writes: { path: 'notes.txt', lines: 2 },
  })
})
