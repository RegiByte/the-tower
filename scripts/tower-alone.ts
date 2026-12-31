/**
 * A tower alone (`src/tower/server.ts`) on a throwaway system root at a free port, for the boot checks: no host, terms
 * or sessions, only the tower's routes. The root is removed and the tower stopped after `use`, whatever it did.
 *
 * Its machine runs no process: `ps` and `lsof` come first on its PATH and list nothing. The tower reads a process's
 * session from the `TOWER_SESSION_ID` in its environment, machine-wide, so a process elsewhere carrying the id of a
 * log the root holds (another test acting as a recorded worker, a sandbox seeded from the same fixtures) would join
 * that session's card as a leftover, and what the tower sends would depend on what else the machine runs.
 */
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { freePort, sleep } from '../src/headless.ts'

const REPO = path.join(import.meta.dirname, '..')

/** A fresh folder holding a `ps` and an `lsof` that print nothing and succeed. */
function quietMachine(name: string): string {
  const bin = mkdtempSync(path.join(os.tmpdir(), `${name}-machine-`))
  for (const tool of ['ps', 'lsof']) writeFileSync(path.join(bin, tool), '#!/bin/sh\n', { mode: 0o755 })
  return bin
}

async function answers(url: string) {
  for (let i = 0; i < 100; i++) {
    if (await fetch(`${url}/renderers`).then((r) => r.ok, () => false)) return
    await sleep(100)
  }
  throw new Error(`the tower did not answer at ${url}`)
}

/**
 * Runs `use` on the URL of a tower over a fresh root holding `sessions/` and the config `seed` returns, `port` set;
 * `seed` writes whatever else the root holds (hubs, collection items) before the tower starts.
 */
export async function withTower<T>(name: string, seed: (root: string) => object, use: (url: string) => Promise<T>): Promise<T> {
  const root = mkdtempSync(path.join(os.tmpdir(), `${name}-`))
  const machine = quietMachine(name)
  const port = await freePort()
  mkdirSync(path.join(root, 'sessions'))
  writeFileSync(path.join(root, 'config.json'), JSON.stringify({ ...seed(root), port }))
  const tower = spawn(process.execPath, ['--import', 'tsx', 'src/tower/server.ts'], { cwd: REPO, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, PATH: `${machine}${path.delimiter}${process.env.PATH}`, TOWER_CONFIG: path.join(root, 'config.json') } })
  try {
    const url = `http://127.0.0.1:${port}`
    await answers(url)
    return await use(url)
  } finally {
    if (tower.exitCode === null) await new Promise((resolve) => (tower.once('exit', resolve), tower.kill()))
    rmSync(root, { recursive: true, force: true })
    rmSync(machine, { recursive: true, force: true })
  }
}
