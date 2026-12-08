import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { claudeConfigDirs, parseProcesses, peers } from '../src/bridge/resources.ts'
import { claudeRegistrationsIn } from '../src/machine.ts'

const registered = (configDir: string, pid: number, name: string) => {
  mkdirSync(path.join(configDir, 'sessions'), { recursive: true })
  writeFileSync(path.join(configDir, 'sessions', `${pid}.json`), JSON.stringify({ pid, name }))
}

test('registrations are read from every config dir, once per pid, and a missing dir is no peers', () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'claude-regs-'))
  const [a, b] = [path.join(root, 'a'), path.join(root, 'b')]
  registered(a, 10, 'one')
  registered(a, 11, 'two')
  registered(b, 11, 'two-again')
  registered(b, 12, 'three')
  writeFileSync(path.join(b, 'sessions', 'broken.json'), '{')
  const read = claudeRegistrationsIn([a, path.join(root, 'missing'), 'relative/dir', b])
  assert.deepEqual(
    read.map(({ pid, name }) => [pid, name]),
    [[10, 'one'], [11, 'two'], [12, 'three']],
  )
})

test('a session whose Claude runs under another config dir is named by that dir', () => {
  const procs = parseProcesses(
    ' 1 0 host\n 20 1 claude\n 21 1 claude\n',
    ' 20 claude TOWER_SESSION_ID=s-a CLAUDE_CONFIG_DIR=/home/u/.claude-work HOME=/home/u\n 21 claude TOWER_SESSION_ID=s-b HOME=/home/u\n',
  )
  assert.equal(procs[1].configDir, '/home/u/.claude-work')
  assert.equal(procs[2].configDir, undefined)
  const hosts = new Set([1])
  assert.deepEqual(claudeConfigDirs(procs, hosts, '/home/u', undefined), ['/home/u/.claude', '/home/u/.claude-work'])
  assert.deepEqual(claudeConfigDirs(procs, hosts, '/home/u', '/home/u/.claude-work'), ['/home/u/.claude', '/home/u/.claude-work'])
  assert.deepEqual(peers(procs, [{ pid: 20, name: 'w' }, { pid: 21, name: 'x' }], hosts), [{ session: 's-a', name: 'w' }, { session: 's-b', name: 'x' }])
})
