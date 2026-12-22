/** A read that fails, and a recheck that cannot start, cost nothing lasting. */
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { NO_SEEN, offeredOf, step, type SeenState } from '../extensions/registries/seen.ts'
import start, { INERT_ENV } from '../extensions/registries/server.ts'
import { runProcess } from '../src/run.ts'

const fixture = async (t: { after(f: () => void): void }) => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'registries-recheck-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const src = path.join(root, 'src')
  const git = async (argv: string[]) => {
    const r = await runProcess(['git', '-c', 'user.name=t', '-c', 'user.email=t@t', ...argv], { cwd: existsSync(src) ? src : root, timeoutMs: 20_000, env: INERT_ENV })
    assert.equal(r.exit, 0, `git ${argv.join(' ')}: ${r.stderr}`)
    return r.stdout.trim()
  }
  await git(['init', '-q', '-b', 'main', src])
  mkdirSync(path.join(src, 'a'))
  writeFileSync(path.join(src, 'a', 'extension.json'), '{"id":"a"}')
  await git(['add', '-A'])
  await git(['commit', '-qm', 'one'])
  await git(['tag', 'v1.0.0'])
  const url = `file://${src}`
  let state: SeenState = NO_SEEN
  let count = 0
  const jobs: { id: string; state: 'ended'; exit: number | null }[] = []
  const ctx = {
    id: 'registries',
    provides: 'registries',
    settings: { sources: [{ t: 'git', url, follow: 'tags' }] },
    cacheDir: path.join(root, 'cache'),
    tower: { version: '2.140' },
    log: () => {},
    run: (argv: string[], o: { cwd: string; env: Record<string, string>; timeoutMs: number }) => runProcess(argv, o),
    own: { streams: () => ({ facts: count, state }) },
    streams: {
      append: async (_n: string, _at: unknown, code: string, fact: Record<string, unknown>) => {
        count++
        state = step(state, [Date.now(), code, fact] as never)
      },
    },
    jobs: {
      start: async (argv: string[], o: { cwd: string; env: Record<string, string> }) => {
        const r = await runProcess(argv, { ...o, timeoutMs: 20_000 })
        const id = `j${jobs.length + 1}`
        jobs.push({ id, state: 'ended', exit: r.exit })
        return { id }
      },
    },
  }
  const started = (start as (c: unknown) => any)(ctx)
  const call = { board: () => ({ jobs }), cards: () => [], caller: { t: 'user' }, read: async () => ({ extensions: { registries: { settings: ctx.settings } } }) }
  const seen = () => Object.values(state)[0]!
  const read = () => started.verbs.fetched({ job: seen().fetching!.job }, call)
  return { url, git, ctx, started, call, seen, read }
}

test('a read that fails once is read again at the next check', { timeout: 60_000 }, async (t) => {
  const f = await fixture(t)
  const real = f.ctx.run
  await f.started.verbs.check({ url: f.url }, f.call)
  f.ctx.run = async (argv, o) => (argv.includes('ls-tree') ? { exit: null, signal: 'SIGKILL', stdout: '', stderr: '', ms: o.timeoutMs, timedOut: true } : real(argv, o))
  await f.read()
  f.ctx.run = real
  await f.started.verbs.check({ url: f.url }, f.call)
  if (f.seen().fetching) await f.read()
  assert.equal(offeredOf(f.seen(), 'tags').a?.versions.length, 1, 'v1.0.0 is never offered: one timed-out read was recorded as the commit holding nothing')
})

test('a recheck that cannot start its job rejects nothing unhandled', { timeout: 60_000 }, async (t) => {
  const f = await fixture(t)
  const real = f.ctx.jobs.start
  let starts = 0
  f.ctx.jobs.start = async (argv, o) => {
    if (++starts > 1) throw new Error('the jobs daemon is not running')
    await f.git(['commit', '-q', '--allow-empty', '-m', 'two'])
    await f.git(['tag', '-f', 'v1.0.0'])
    return real(argv, o)
  }
  const unhandled: unknown[] = []
  const listeners = process.listeners('unhandledRejection')
  process.removeAllListeners('unhandledRejection')
  process.on('unhandledRejection', (err) => unhandled.push(err))
  t.after(() => {
    process.removeAllListeners('unhandledRejection')
    for (const l of listeners) process.on('unhandledRejection', l)
  })
  await f.started.verbs.check({ url: f.url }, f.call)
  await f.read()
  await new Promise((r) => setTimeout(r, 3000))
  assert.deepEqual(unhandled.map((e) => (e as Error).message), [])
})
