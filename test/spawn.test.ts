import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawnClosed, spawnHandlers, type SpawnEffect, type SpawnEvent, type Spawning } from '../src/shared/spawn.ts'
import type { SpawnForm } from '../src/shared/spawn-form.ts'

const h = spawnHandlers<string>()
const form: SpawnForm = { runtime: 'claude', where: 'main', worktree: '', checkout: '/hub', callsign: '', name: '', branch: '', base: '', model: '', effort: '', command: '', prompt: 'go', x: {} }

/** Runs events from `state` as the loop does, answering the state they leave and every effect but `state`. */
function run(events: SpawnEvent<string>[], state: Spawning<string> = spawnClosed()) {
  const effects: SpawnEffect<string>['type'][] = []
  for (const e of events) {
    for (const f of (h[e.type] as (s: Spawning<string>, e: SpawnEvent<string>) => SpawnEffect<string>[])(state, e)) {
      if (f.type === 'state') state = f.state
      else effects.push(f.type)
    }
  }
  return { state, effects }
}

const open: SpawnEvent<string> = { type: 'open', project: 'p', on: 'draft', text: 'go' }

test('spawn: closing an unstarted form keeps its prompt; a started one closes without keeping', () => {
  assert.deepEqual(run([open, { type: 'cancel' }, { type: 'closed', text: 'go on' }]), { state: { t: 'closed' }, effects: ['show', 'close', 'keep', 'dismissed'] })
  const started = run([open, { type: 'start', form }, { type: 'started', reply: { t: 'spawned', id: 's1' } }, { type: 'closed', text: 'go' }])
  assert.deepEqual(started, { state: { t: 'closed' }, effects: ['show', 'draw', 'run', 'draw', 'close', 'started'] })
})

test('spawn: while Start waits nothing closes it but the browser, and it comes back as it was when asked to open or on a failure', () => {
  const starting = run([open, { type: 'start', form }, { type: 'cancel' }, { type: 'start', form }])
  assert.deepEqual(starting.effects, ['show', 'draw', 'run'])
  const failed = run([{ type: 'failed', message: 'refused' }], starting.state)
  assert.deepEqual(failed, { state: { t: 'editing', project: 'p', on: 'draft', error: 'refused' }, effects: ['draw'] })
  assert.deepEqual(run([{ type: 'closed', text: 'go' }], starting.state).effects, [], 'a second Esc while Start waits is no dismissal')
  const forced = run([{ type: 'closed', text: 'go' }, { type: 'failed', message: 'refused' }], starting.state)
  assert.deepEqual(forced, { state: { t: 'editing', project: 'p', on: 'draft', error: 'refused' }, effects: ['reshow', 'draw'] })
  const reopened = run([{ type: 'closed', text: 'go' }, { ...open, project: 'q' }], starting.state)
  assert.deepEqual(reopened, { state: { t: 'starting', project: 'p', on: 'draft', shown: true, stay: false }, effects: ['reshow'] })
})

test('spawn: opened on no floor, Start waits until one is picked; picking another floor redraws it on the same draft', () => {
  const floorless = run([{ type: 'open', project: undefined, on: undefined, text: '' }, { type: 'start', form }])
  assert.deepEqual(floorless, { state: { t: 'editing', project: undefined, on: undefined, error: '' }, effects: ['show'] })
  const picked = run([{ type: 'floor', project: 'q' }, { type: 'floor', project: 'q' }, { type: 'start', form }], floorless.state)
  assert.deepEqual(picked, { state: { t: 'starting', project: 'q', on: undefined, shown: true, stay: false }, effects: ['refloor', 'draw', 'run'] })
  const moved = run([open, { type: 'floor', project: 'q' }])
  assert.deepEqual(moved, { state: { t: 'editing', project: 'q', on: 'draft', error: '' }, effects: ['show', 'refloor'] })
  assert.deepEqual(run([{ type: 'floor', project: 'r' }], picked.state).effects, [], 'no floor changes while Start waits')
})

test('spawn: a start that stays leaves the form open on its choices, its prompt emptied and what it was opened on let go; closed meanwhile, it stays closed', () => {
  const reply = { t: 'spawned' as const, id: 's1' }
  const stayed = run([open, { type: 'start', form, stay: true }, { type: 'started', reply }])
  assert.deepEqual(stayed, { state: { t: 'editing', project: 'p', on: undefined, error: '' }, effects: ['show', 'draw', 'run', 'draw', 'clear', 'startedBehind'] })
  const closed = run([open, { type: 'start', form, stay: true }, { type: 'closed', text: 'go' }, { type: 'started', reply }])
  assert.deepEqual(closed, { state: { t: 'closed' }, effects: ['show', 'draw', 'run', 'startedBehind'] })
})
