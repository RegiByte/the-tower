import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { parseProcesses, registrationFile, sessionClaudes } from '../src/bridge/resources.ts'
import { registeredName } from '../src/machine.ts'

test("a session's Claude is registered in its own config dir, or ~/.claude without one", () => {
  const procs = parseProcesses(
    ' 1 0 9000 0.0 host\n 20 1 300000 1.5 claude\n 21 1 280000 0,4 claude\n 22 1 2000 0.0 shell\n 30 20 1000 0.0 tool\n',
    ' 20 claude TOWER_SESSION_ID=s-a CLAUDE_CONFIG_DIR=/home/u/.claude-work HOME=/home/u\n 21 claude TOWER_SESSION_ID=s-b HOME=/home/u\n 22 shell HOME=/home/u\n 30 tool TOWER_SESSION_ID=s-a\n',
  )
  const claudes = sessionClaudes(procs, new Set([1]))
  assert.deepEqual(claudes.map((claude) => claude.session), ['s-a', 's-b'])
  assert.deepEqual(
    claudes.map((claude) => registrationFile(claude, '/home/u')),
    ['/home/u/.claude-work/sessions/20.json', '/home/u/.claude/sessions/21.json'],
  )
})

test('a registration names its Claude; a missing, broken or relative one names no one', () => {
  const sessions = path.join(mkdtempSync(path.join(os.tmpdir(), 'claude-regs-')), 'sessions')
  mkdirSync(sessions)
  writeFileSync(path.join(sessions, '10.json'), JSON.stringify({ pid: 10, name: 'one' }))
  writeFileSync(path.join(sessions, '11.json'), '{')
  assert.equal(registeredName(path.join(sessions, '10.json')), 'one')
  assert.equal(registeredName(path.join(sessions, '11.json')), undefined)
  assert.equal(registeredName(path.join(sessions, '12.json')), undefined)
  assert.equal(registeredName(path.join(sessions, '10.json', 'x.json')), undefined)
  assert.equal(registeredName('relative/sessions/10.json'), undefined)
})
