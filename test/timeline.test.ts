import assert from 'node:assert/strict'
import { test } from 'node:test'
import { factsOf } from '../src/bridge/facts.ts'
import { timelineOf } from '../src/bridge/timeline.ts'
import type { SessionLog } from '../src/shared/model.ts'
import { fixture, timeline } from './replay.ts'

const alone = (log: SessionLog) => {
  const session = { header: log.header, facts: factsOf(log) }
  return timelineOf(session, [session], () => log.events)[0]
}

test('a session timeline holds every status its facts passed through, ending where they stand, and each change of its context', () => {
  for (const name of ['ask-permission', 'clear', 'codex-compact', 'api-error', 'opencode-basic', 'trust-dialog', 'compact-auto']) {
    const log = fixture(name)
    const facts = factsOf(log)
    const { status, context } = alone(log)
    const entered = timeline(log).map(([s, since]) => [s, log.header.startedAt + since * 1000])
    assert.deepEqual(status.slice(1).filter((c, i) => c.status !== status[i].status).map((c) => [c.status, c.at]), entered, name)
    assert.equal(status.at(-1)!.status, facts.state.status, name)
    assert.equal(context.at(-1)?.percent, facts.context, name)
    assert.ok(context.every((c, i) => i === 0 || c.percent !== context[i - 1].percent), name)
  }
})

test("a worker's timeline is each session of its lineage, oldest first", () => {
  const logs = [fixture('resume-source'), fixture('resumed')]
  const sessions = logs.map((log) => ({ header: log.header, facts: factsOf(log) }))
  const read = timelineOf(sessions[1], sessions, ({ header }) => logs.find((l) => l.header.id === header.id)!.events)
  assert.deepEqual(read.map((s) => s.id), logs.map((l) => l.header.id))
  assert.equal(read[0].status.at(-1)!.status, 'exited')
})
