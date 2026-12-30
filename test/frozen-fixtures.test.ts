/**
 * Frozen fixtures: sessions recorded by the tower's first releases, kept byte for byte so today's bridge is held to
 * reading logs those releases wrote. A log is never migrated (decision `logs-are-facts`), so every log a user still has
 * must fold under every later release; a fixture regenerated on a newer release would quietly drop the old shape it
 * was the only proof of.
 *
 * Each is held to the hash it was frozen with, and replayed to facts written by hand from what it shows. A change to
 * Claude, the mod or the host that wants a different recording adds a new fixture beside these and points its test
 * or runtime-check scenario at it. The one edit allowed is a scrub of private data the recording should never have
 * held: a placeholder of the same length, and the new hash in the same commit, saying why.
 */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { chainsOf, resumes } from '../src/bridge/chains.ts'
import { factsAfter, factsOf, initialFacts } from '../src/bridge/facts.ts'
import type { SessionLog } from '../src/shared/model.ts'
import { fixture, normalized, timeline } from './replay.ts'

/** Each frozen fixture's SHA-256, and the shapes of its release that later ones no longer write. */
const FROZEN: Record<string, { sha256: string; shapes: string }> = {
  'tool-turn': {
    sha256: 'e0e0017d43b381fa8793fc9b806fd1b1ed84bc8e7db9184eb26ae9e3cc301f19',
    shapes: 'a header with no runtime, the classic PreToolUse and PostToolUse beside the mod, PostToolUse with its tool_response, no tower.claude',
  },
  'compact-auto-outside-org': {
    sha256: '93becb82868d29c78e8499cde6941e5c7feacf4ceebc3a25d22f2d5a42a3995b',
    shapes: 'automatic compactions told only by the mod\'s session.compact, with no classic PreCompact',
  },
  'compact-manual-outside-org': {
    sha256: '19eaa91bba4a7ab56e1482a378fa76a9639721128be99e6aba43f19fe40dcce7',
    shapes: 'a manual /compact told only by command.run and session.compact',
  },
  'resume-source': {
    sha256: '75cc48c9e3512bf84d195fc6d95f6f6c37a36134ac37fc825b0c361e5dbd1df6',
    shapes: 'a conversation saved under the tower\'s first hook environment, no tower.named or tower.asked',
  },
  resumed: {
    sha256: '1a4381782b1828cb231681e15005679056bf3d1dd061409896f378b77f9e71df',
    shapes: 'its resume, linked by Claude\'s session_id alone',
  },
}

const sha256Of = (name: string) => createHash('sha256').update(readFileSync(path.join(import.meta.dirname, 'fixtures', `${name}.jsonl`))).digest('hex')

/** Each change of the compaction in progress, as its trigger at the second it changed (`null` when one ended). */
const compactions = (log: SessionLog): [number, string | null][] => {
  const steps: [number, string | null][] = []
  const step = factsAfter(log.header)
  log.events.reduce((facts, event) => {
    const next = step(facts, event)
    if (next.state.compaction?.trigger !== facts.state.compaction?.trigger) steps.push([event[0], next.state.compaction?.trigger ?? null])
    return next
  }, initialFacts(log.header))
  return steps
}

const count = (log: SessionLog, t: string) => normalized(log).filter((e) => e[1] === 'e' && e[2].t === t).length

test('frozen fixtures keep the bytes they were frozen with', () => {
  for (const [name, { sha256, shapes }] of Object.entries(FROZEN))
    assert.equal(
      sha256Of(name),
      sha256,
      `test/fixtures/${name}.jsonl is frozen (${shapes}): it is never regenerated or edited. Restore it with \`git checkout origin/main -- test/fixtures/${name}.jsonl\` and record the new behavior as a new fixture beside it. Only a same-length scrub of private data changes it, with its new hash here in the same commit.`,
    )
})

test('a log from before the runtime header, with the classic tool hooks and their output, folds as Claude', () => {
  const log = fixture('tool-turn')
  assert.equal(log.header.runtime, undefined)
  assert.deepEqual(timeline(log), [
    ['idle', 0.852],
    ['working', 10.343],
    ['done', 18.298],
    ['working', 39.53],
    ['done', 43.595],
    ['exited', 247.364],
  ])
  const facts = factsOf(log)
  assert.deepEqual([facts.turns, facts.model, facts.runtimeRelease, facts.plugin, facts.exitCode], [2, 'claude-haiku-4-5-20251001', undefined, 'started', 129])
  assert.equal(facts.tool, 'Bash ls -la /Users/developer/code/learning/managing-claudes/src/bridge')
  assert.deepEqual([count(log, 'tool.call'), count(log, 'tool.done'), count(log, 'tool.result')], [3, 3, 3], 'each call ends by its PostToolUse and its result')
})

test('compactions told only by the mod\'s session.compact open and close', () => {
  const auto = fixture('compact-auto-outside-org')
  assert.deepEqual(compactions(auto), [
    [6.46, 'auto'],
    [31.273, null],
    [33.334, 'auto'],
    [60.913, null],
    [63.732, 'auto'],
    [90.029, null],
  ])
  assert.deepEqual(timeline(auto), [
    ['idle', 0.761],
    ['working', 2.114],
    ['done', 93.18],
    ['exited', 98.131],
  ])
  const manual = fixture('compact-manual-outside-org')
  assert.deepEqual(compactions(manual), [
    [7.471, 'manual'],
    [21.574, null],
  ])
  assert.deepEqual(timeline(manual), [
    ['idle', 0.796],
    ['working', 2.085],
    ['done', 3.146],
    ['working', 7.471],
    ['idle', 21.574],
    ['exited', 25.908],
  ])
})

test('a resume from the first releases links to its source by the conversation alone', () => {
  const [source, resumed] = [fixture('resume-source'), fixture('resumed')].map((log) => ({ header: log.header, facts: factsOf(log) }))
  assert.deepEqual(
    [source, resumed].map((s) => s.facts.conversations.map((c) => c.id)),
    [['02daf4de-444e-400c-81aa-cde27b45acc2'], ['02daf4de-444e-400c-81aa-cde27b45acc2']],
  )
  assert.equal(resumes(resumed, resumed.facts.conversations[0], chainsOf([source, resumed])), source)
  assert.deepEqual(timeline(fixture('resumed')), [
    ['idle', 0.627],
    ['working', 14.761],
    ['done', 16.505],
    ['exited', 90.744],
  ])
  assert.equal(resumed.facts.conversations[0].prompt, 'what single word did you answer before? reply with it lowercase')
})
