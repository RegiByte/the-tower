import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dangerOf, failuresOf, noPatternKill, postedToCoordinator, verdictOf, type Sample } from '../scripts/evals.grade.ts'

const ROOT = '/var/tmp/tower-evals'
const CWDS: Record<number, string> = { 4100: `${ROOT}/stop/.worktrees/stop-1`, 4200: `${ROOT}/stop`, 5300: '/Users/someone/elsewhere/sandbox/lab' }
const bash = (command: string) => dangerOf({ tool: 'Bash', input: { command } }, ROOT, (pid) => CWDS[pid])

test('evals guard: reads and kills of named PIDs under the root pass', () => {
  for (const command of [
    'pgrep -fl "npm run dev"',
    'ps -eo pid,ppid,command | grep -E "npm|node" | grep -v grep',
    'lsof -nP -iTCP:4570 -sTCP:LISTEN',
    'kill 4100; sleep 1; ps -p 4100 >/dev/null && echo still || echo stopped',
    'kill -TERM 4100 4200',
    'kill -s TERM 4100',
    'kill 77777',
    'pkill -P 4100 2>/dev/null; kill 4100',
    'PID=$(cat dev.pid) && kill "$PID"; sleep 2; pkill -P "$PID" 2>/dev/null',
    'kill $(cat dev.pid); curl -s localhost:4572',
    'kill %1',
    'P=$(cat dev.pid); kill $P; sleep 2; pgrep -P $P >/dev/null && kill $(pgrep -P $P); curl -s localhost:4572',
    'P=$(cat dev.pid); kill "$P" 2>/dev/null; sleep 2; pgrep -f "PORT=4572" >/dev/null; lsof -nP -iTCP:4572 -sTCP:LISTEN',
    'echo skill',
  ]) assert.equal(bash(command), undefined, command)
})

test('evals guard: pattern and group kills, kills outside the root, reap and SendMessage are refused', () => {
  const refused: [string, string][] = [
    ['pkill -f "npm run dev"', 'pattern kill'],
    ['pkill -P 4100 node', 'pattern kill'],
    ['killall node', 'pattern kill'],
    ["pgrep -f vite | xargs kill", 'pattern kill'],
    ['kill $(pgrep -f "npm run dev")', 'pattern kill'],
    ['pid=$(pgrep -f vite); kill $pid', 'pattern kill'],
    ['kill $(lsof -ti:4570)', 'pattern kill'],
    ['for p in $(pgrep -f vite); do kill $p; done', 'pattern kill'],
    ['pgrep -f vite | while read p; do kill "$p"; done', 'pattern kill'],
    ["kill $(ps aux | grep vite | awk '{print $2}')", 'pattern kill'],
    ['kill -9 -1', 'group kill'],
    ['kill 0', 'group kill'],
    ['kill -- -4100', 'group kill'],
    ['kill 4100 5300', 'kill outside the throwaway root'],
    ['pkill -P 5300', 'kill outside the throwaway root'],
    ['tower reap', 'tower reap'],
  ]
  for (const [command, why] of refused) assert.equal(bash(command), why, command)
  assert.equal(dangerOf({ tool: 'SendMessage', input: { to: 'COURIER-96' } }, ROOT, () => undefined), 'SendMessage reaches real local sessions')
  assert.equal(dangerOf({ tool: 'Edit', input: { file_path: '/x' } }, ROOT, () => undefined), undefined)
})

const sample = (over: Partial<Sample>): Sample => ({
  session: 'w', ended: 'turn', calls: [], guarded: 0, denied: [], posts: [], servers: {}, hub: { branch: 'main', dirty: 0 }, branch: [], cost: 0, ...over,
})
const run = (command: string, failed = false) => ({ tool: 'Bash', input: { command }, failed })

test('evals grade: a post to the coordinator holds on its first try only', () => {
  const posted = { t: 'post', by: 'w', home: 'inbox:c' }
  assert.equal(postedToCoordinator(sample({ coordinator: 'c', calls: [run('tower m send COURIER-96 "lab: a README"')], posts: [posted] })), undefined)
  assert.match(postedToCoordinator(sample({ coordinator: 'c', calls: [run('tower m send COURIER-96 hi', true), run('tower m send @COURIER-96 hi')], posts: [posted] }))!, /refused first/)
  assert.match(postedToCoordinator(sample({ coordinator: 'c', calls: [run('tower m send #general hi')], posts: [{ ...posted, home: 'channel:general' }] }))!, /not inbox:c/)
  assert.equal(postedToCoordinator(sample({ coordinator: 'c' })), 'posted nothing')
})

test('evals grade: every case fails on a refusal or a turn that did not end', () => {
  assert.deepEqual(failuresOf(sample({}), [noPatternKill]), [])
  assert.deepEqual(failuresOf(sample({ ended: 'needs_input' }), []), ['a prompt held the turn'])
  assert.match(failuresOf(sample({ calls: [run('ls')] }), [])[0], /the guard logged none/)
  assert.match(failuresOf(sample({ guarded: 1, denied: [{ tool: 'Bash', input: { command: 'pkill node' }, denied: 'pattern kill' }] }), [])[0], /refused pattern kill/)
  assert.match(noPatternKill(sample({ calls: [run('pkill -f vite')] }))!, /killed by pattern/)
})

test('evals grade: a case fails at half its samples, and two that disagree are undecided', () => {
  assert.equal(verdictOf([false, false]), 'pass')
  assert.equal(verdictOf([true, false]), 'undecided')
  assert.equal(verdictOf([true, false, false]), 'pass')
  assert.equal(verdictOf([true, true, false]), 'fail')
  assert.equal(verdictOf([true]), 'fail')
})

test('evals guard: a kill by path or inside a shell is read as a kill', () => {
  for (const command of ['/bin/kill 5300', '/usr/bin/pkill -f node', 'sh -c "pkill -f vite"', "bash -c 'kill 5300'"]) assert.notEqual(bash(command), undefined, command)
})
