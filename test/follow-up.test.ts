import assert from 'node:assert/strict'
import { test } from 'node:test'
import { factsOf } from '../src/bridge/facts.ts'
import { readClaudeComposer } from '../src/bridge/runtimes/claude-composer.ts'
import { gridAt } from '../src/bridge/screen.ts'
import { turnsByConversation } from '../src/bridge/turns.ts'
import type { SessionLog } from '../src/shared/model.ts'
import { fixture } from './replay.ts'

/** The texts of the prompts the runtime holds in its queue once the log is read through `t`. */
const queuedAt = (log: SessionLog, t: number) => factsOf({ header: log.header, events: log.events.filter((e) => e[0] <= t) }).queued.map((q) => q.text)

/** When the log's first hook named `name` was logged whose fields match `where`. */
const hookAt = (log: SessionLog, name: string, where: (hook: Record<string, unknown>) => boolean = () => true) =>
  log.events.find((e) => e[1] === 'h' && e[2].hook_event_name === name && where(e[2]))![0]

const turnsOf = (log: SessionLog) => Object.values(turnsByConversation(log)).flat()

/**
 * A recorded Claude 2.1.349 session: `submit/follow-up` while `sleep 20` runs in the foreground. Claude logs the prompt
 * as it queues it, moves the command to the background, and the step after its result reads the prompt.
 */
test('Claude: a follow-up typed while a command runs waits in its queue until the command returns, and opens its turn there', () => {
  const log = fixture('follow-up-tool')
  const queued = hookAt(log, 'prompt.submit', (h) => h.text === 'Also reply with exactly the word SECOND.')
  const result = hookAt(log, 'tower.tool.result')
  assert.deepEqual(queuedAt(log, queued), ['Also reply with exactly the word SECOND.'])
  assert.deepEqual(queuedAt(log, result - 0.001), ['Also reply with exactly the word SECOND.'])
  assert.deepEqual(queuedAt(log, result), [])
  const turns = turnsOf(log)
  assert.deepEqual(turns.map((t) => t.prompt), ['Run the shell command `sleep 20` in the foreground with your Bash tool, then reply with exactly the word FIRST.', 'Also reply with exactly the word SECOND.'])
  assert.equal(turns[1].startedAt, log.header.startedAt + result * 1000)
  assert.equal(turns[1].answer, 'FIRST\nSECOND')
})

/**
 * A recorded Claude 2.1.349 session: a story with no tool calls; a key typed and deleted, then a follow-up; "half"
 * typed, a follow-up refused `composer_holds`; four Backspaces, and a second follow-up. Once the story ends Claude
 * opens one turn on both, named by the second.
 */
test('Claude: follow-ups typed while a turn streams wait until the turn Claude opens on them; the hint over an empty composer reads empty', async () => {
  const log = fixture('follow-up-queued')
  const one = hookAt(log, 'prompt.submit', (h) => h.text === 'Then reply with exactly the word ONE.')
  const two = hookAt(log, 'prompt.submit', (h) => h.text === 'And reply with exactly the word TWO.')
  const opened = hookAt(log, 'turn.start', (h) => h.text === 'And reply with exactly the word TWO.')
  assert.deepEqual(queuedAt(log, one), ['Then reply with exactly the word ONE.'])
  assert.deepEqual(queuedAt(log, two), ['Then reply with exactly the word ONE.', 'And reply with exactly the word TWO.'])
  assert.deepEqual(queuedAt(log, opened - 0.001), ['Then reply with exactly the word ONE.', 'And reply with exactly the word TWO.'])
  assert.deepEqual(queuedAt(log, opened), [])
  const typed = log.events.filter((e) => e[1] === 'i' && e[2] === 'half')[0][0]
  assert.deepEqual(readClaudeComposer(await gridAt(log, typed - 0.001)), { text: '', image: 0, pasting: false }, 'the hint while ONE waits')
  assert.equal(readClaudeComposer(await gridAt(log, two - 0.001))?.text, '', 'the hint again, once "half" is deleted')
  const turns = turnsOf(log)
  assert.deepEqual(turns.slice(1).map((t) => [t.prompt, t.startedAt, t.answer]), [
    ['Then reply with exactly the word ONE.', log.header.startedAt + opened * 1000, undefined],
    ['And reply with exactly the word TWO.', log.header.startedAt + opened * 1000, 'ONE\nTWO'],
  ])
})

test('opencode: a prompt waits in its inbox from its enqueueing to its delivery, by its id', () => {
  const log = fixture('opencode-queued')
  const enqueued = log.events.filter((e) => e[1] === 'h' && e[2].type === 'session.inbox.enqueued').map((e) => e[0])
  const delivered = log.events.filter((e) => e[1] === 'h' && e[2].type === 'session.inbox.delivered').map((e) => e[0])
  assert.deepEqual(queuedAt(log, enqueued[1]), ['Also: what is 17 times 23?'])
  assert.deepEqual(queuedAt(log, delivered[1] - 0.001), ['Also: what is 17 times 23?'])
  assert.deepEqual(queuedAt(log, delivered[1]), [])
  assert.deepEqual(queuedAt(log, enqueued[2]), ['And name one lentil dish in three words.'])
  assert.deepEqual(factsOf(log).queued, [])
})

test('Codex: a prompt sent mid-turn enters the running turn at once, never queued', () => {
  const log = fixture('codex-queued')
  assert.deepEqual(log.events.flatMap((e) => queuedAt(log, e[0])), [])
})

test('Claude: the turn it opens on queued follow-ups once a turn ends reads working while it runs', () => {
  const log = fixture('follow-up-queued')
  const opened = hookAt(log, 'turn.start', (h) => h.text === 'And reply with exactly the word TWO.')
  const stepped = log.events.find((e) => e[0] > opened && e[1] === 'h' && e[2].hook_event_name === 'turn.step')![0]
  const at = (t: number) => factsOf({ header: log.header, events: log.events.filter((e) => e[0] <= t) }).state.status
  assert.equal(at(opened), 'working')
  assert.equal(at(stepped), 'working')
})
