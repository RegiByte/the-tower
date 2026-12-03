import assert from 'node:assert/strict'
import { test } from 'node:test'
import { moveOf, type Answer, type AskTable } from '../src/bridge/asks.ts'
import { factsAfter, initialFacts } from '../src/bridge/facts.ts'
import { gridAt } from '../src/bridge/screen.ts'
import { claudeAsks } from '../src/bridge/runtimes/claude-asks.ts'
import { opencodeAsks } from '../src/bridge/runtimes/opencode-asks.ts'
import type { SessionLog } from '../src/shared/model.ts'
import { fixture } from './replay.ts'

/**
 * Each key `ask/answer` sent in a recorded session, beside the move read off the screen as it stood just before it:
 * the verb chooses every key from the screen, so the same screens give the same keys. `answers` are the answers sent,
 * one per ask in the order asked, and the key the move says undoes it. Text typed while nothing is asked is a prompt,
 * not an answer.
 */
const replayed = async (log: SessionLog, table: AskTable, answers: Answer[]) => {
  const step = factsAfter(log.header)
  let facts = initialFacts(log.header)
  const calls: string[] = []
  const pairs: [read: string, sent: string, undo?: string | null][] = []
  for (const event of log.events) {
    const ask = facts.state.asks?.[0]
    if (event[1] === 'i' && ask?.call) {
      if (!calls.includes(ask.call)) calls.push(ask.call)
      const grid = await gridAt(log, event[0] - 0.001)
      const move = moveOf(ask.kind, answers[calls.indexOf(ask.call)], table.read(ask.kind, grid), table)
      pairs.push(move.t === 'keys' ? [move.data, event[2], move.undo] : [move.code, event[2]])
    }
    facts = step(facts, event)
  }
  assert.equal(calls.length, answers.length)
  return pairs
}

const keysMatch = (pairs: [string, string, unknown?][]) => assert.deepEqual(pairs.map(([read]) => read), pairs.map(([, sent]) => sent))

test('Claude: a permission denied with a reason typed after Tab, then the next one allowed', async () => {
  keysMatch(await replayed(fixture('ask-permission'), claudeAsks, [{ t: 'deny', reason: 'name it notes.txt instead' }, { t: 'allow' }]))
})

test('Claude: two questions, one taking several answers and one of your own, read back on the review; then one question answered with your own', async () => {
  keysMatch(await replayed(fixture('ask-questions'), claudeAsks, [{ t: 'pick', answers: [{ labels: ['Pear'] }, { labels: ['Nuts'], other: 'Maple' }] }, { t: 'pick', answers: [{ labels: [], other: 'Teal' }] }]))
})

test('Claude: a plan sent back with feedback, approved as manual, then its first edit denied', async () => {
  keysMatch(await replayed(fixture('ask-plan'), claudeAsks, [{ t: 'revise', feedback: 'Make it three steps' }, { t: 'approve', mode: 'manual' }, { t: 'deny' }]))
})

test('an answer an ask does not take, or a label its dialog does not offer, is refused before any key', async () => {
  const log = fixture('ask-permission')
  const asked = log.events.find((e) => e[1] === 'i')![0]
  const grid = await gridAt(log, asked - 0.001)
  const dialog = claudeAsks.read('permission', grid)
  assert.deepEqual(dialog?.options.map((o) => o.label), ['Yes', 'Yes, and switch to accept edits (auto-approve file edits and common file commands) for this session (shift+tab)', 'No'])
  assert.equal((moveOf('permission', { t: 'approve', mode: 'manual' }, dialog, claudeAsks) as { code: string }).code, 'no_option')
  assert.equal((moveOf('question', { t: 'pick', answers: [{ labels: ['Plum'] }] }, claudeAsks.read('question', grid), claudeAsks) as { code: string }).code, 'no_option')
  assert.equal((moveOf('permission', { t: 'deny', reason: 'why' }, opencodeAsks.read('permission', grid), opencodeAsks) as { code: string }).code, 'not_shown')
})

test('opencode: two permissions asked at once, the first allowed and the second rejected, each read by the odd colour', async () => {
  keysMatch(await replayed(fixture('opencode-ask-permission'), opencodeAsks, [{ t: 'allow' }, { t: 'deny' }]))
})

const OPENCODE_QUESTIONS: Answer[] = [{ t: 'pick', answers: [{ labels: ['Green'] }, { labels: [], other: 'Slow cooker' }, { labels: ['Cumin', 'Chili'], other: 'Paprika' }] }]

test('opencode: three questions on tabs, one answered with your own and one taking several with labels and your own, read back on the Submit tab', async () => {
  keysMatch(await replayed(fixture('opencode-ask-questions'), opencodeAsks, OPENCODE_QUESTIONS))
})

test('opencode: on a question taking several answers, a toggle is undone by toggling, an own answer by erasing and closing it, an arrow by the other', async () => {
  const pairs = await replayed(fixture('opencode-ask-questions'), opencodeAsks, OPENCODE_QUESTIONS)
  const from = pairs.findIndex(([, sent]) => sent === 'Slow cooker') + 2
  const to = pairs.findIndex(([, sent], i) => i > from && sent === '\t')
  const UP = '\x1b[A'
  const DOWN = '\x1b[B'
  assert.deepEqual(
    pairs.slice(from, to + 1).map(([read, , undo]) => [read, undo]),
    [['\r', '\r'], [DOWN, UP], [DOWN, UP], ['\r', '\r'], [DOWN, UP], ['Paprika', '\x7f'.repeat(7) + UP + DOWN], ['\t', null]],
  )
})

test('opencode: an own answer typed and then undone leaves its question as it was, and the answer after it finds nothing to put right', async () => {
  const log = fixture('opencode-ask-undo')
  const inputs = log.events.filter((e) => e[1] === 'i')
  const typed = inputs.findIndex((e) => e[2] === 'Sage')
  const dialogAt = async (i: number) => opencodeAsks.read('question', await gridAt(log, inputs[i][0] - 0.001))
  const before = await dialogAt(typed)
  const move = moveOf('question', { t: 'pick', answers: [{ labels: [], other: 'Sage' }] }, before, opencodeAsks)
  assert.deepEqual(move, { t: 'keys', data: 'Sage', undo: inputs[typed + 1][2] })
  assert.deepEqual(await dialogAt(typed + 2), before)
  const pairs = await replayed(log, opencodeAsks, [{ t: 'pick', answers: [{ labels: ['Basil'] }] }])
  keysMatch(pairs.slice(-3))
  assert.deepEqual(pairs.slice(-3).map(([, sent]) => sent), ['\r', '\t', '\r'])
})
