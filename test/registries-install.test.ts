/**
 * The extension's install acts driven with real git on a ctx whose config, preview, hook and jobs are in memory: what
 * can be put in place, and refused, without the network. `npm ci` itself is not run: a job "ends" when it starts.
 */
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { dependenciesOf, installedView, isAlias, lockedLine, lockedOf, lockProblem, missingFolders, NO_INSTALLS, reviewerChain, stepInstalls } from '../extensions/registries/installs.ts'
import { NO_REVIEWS, stepReviews } from '../extensions/registries/reviews.ts'
import { NO_SEEN, step } from '../extensions/registries/seen.ts'
import { keyOf } from '../extensions/registries/sources.ts'
import start, { INERT_ENV } from '../extensions/registries/server.ts'
import { setWritable } from '../extensions/registries/tree.ts'
import { counted, type Counted } from '../extensions/registries/own.ts'
import type { StreamFact } from '../src/bridge/streams.ts'
import { runProcess } from '../src/run.ts'

const LOCK = {
  lockfileVersion: 3,
  packages: {
    '': { name: 'd', dependencies: { ms: '2.1.3' } },
    'node_modules/ms': { version: '2.1.3', resolved: 'https://registry.npmjs.org/ms/-/ms-2.1.3.tgz', integrity: 'sha512-abc' },
  },
}

/** A registry with four entries at v1.0.0, and the extension started on an in-memory tower. */
const fixture = async (t: { after(f: () => void): void }) => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'registries-install-'))
  t.after(() => {
    runProcess(['chmod', '-R', 'u+w', root], { cwd: os.tmpdir(), timeoutMs: 10_000 }).then(() => rmSync(root, { recursive: true, force: true }))
  })
  const src = path.join(root, 'src')
  const git = async (argv: string[]) => {
    const r = await runProcess(['git', '-c', 'user.name=t', '-c', 'user.email=t@t', ...argv], { cwd: existsSync(src) ? src : root, timeoutMs: 20_000, env: INERT_ENV })
    assert.equal(r.exit, 0, `git ${argv.join(' ')}: ${r.stderr}`)
    return r.stdout.trim()
  }
  const put = (rel: string, text: string) => {
    mkdirSync(path.dirname(path.join(src, rel)), { recursive: true })
    writeFileSync(path.join(src, rel), text)
  }
  await git(['init', '-q', '-b', 'main', src])
  put('a/extension.json', '{"id":"a","version":"1.0"}')
  put('b/extension.json', '{"id":"b","version":"1.0","renderers":{"b":{"root":"out"}}}')
  put('c/extension.json', '{"id":"c","version":"1.0"}')
  put('c/package.json', '{"dependencies":{"sibling":"file:../a"}}')
  put('d/extension.json', '{"id":"d","version":"1.0"}')
  put('d/package.json', '{"dependencies":{"ms":"2.1.3"}}')
  put('d/package-lock.json', JSON.stringify(LOCK))
  await git(['add', '-A'])
  await git(['commit', '-qm', 'one'])
  await git(['tag', 'v1.0.0'])

  const url = `file://${src}`
  const reducers: Record<string, ReturnType<typeof counted<unknown>>> = { seen: counted(NO_SEEN, step) as never, reviews: counted(NO_REVIEWS, stepReviews) as never, installs: counted(NO_INSTALLS, stepInstalls) as never }
  const states: Record<string, Counted<unknown>> = Object.fromEntries(Object.entries(reducers).map(([name, r]) => [name, r.init]))
  /** Facts appended while the tower's fold lags, folded once it catches up. */
  let lagging: [string, StreamFact][] | undefined
  const fold = (name: string, fact: StreamFact) => (states[name] = reducers[name]!.step(states[name]!, fact))
  const facts: [string, string, Record<string, unknown>][] = []
  let at = 1_000
  const jobs: { id: string; state: 'ended'; exit: number | null }[] = []
  const config: { extensions: Record<string, { path?: string }> } = { extensions: {} }
  const gates: unknown[] = []
  let gateAnswer: { ok: boolean; message?: string } | undefined
  let whileGated: (() => Promise<unknown>) | undefined
  const board = () => ({ jobs, floors: [], extensions: Object.entries(config.extensions).map(([id, e]) => ({ id, path: e.path, state: 'started', title: id })) })
  const ctx = {
    id: 'registries',
    provides: 'registries',
    settings: { sources: [{ t: 'git', url, follow: 'tags' }] },
    cacheDir: path.join(root, 'cache'),
    installationsDir: path.join(root, 'installations'),
    tower: { version: '2.141' },
    board,
    log: () => {},
    run: (argv: string[], o: { cwd: string; env: Record<string, string>; timeoutMs: number }) => runProcess(argv, o),
    own: { streams: (name: string) => states[name] },
    streams: {
      append: async (name: string, _at: unknown, code: string, fact: Record<string, unknown>) => {
        facts.push([name, code, fact])
        if (lagging) lagging.push([name, [at++, code, fact]])
        else fold(name, [at++, code, fact])
      },
    },
    collections: { create: async (_p: string, _c: string, item: { name: string }) => ({ id: `${item.name}.md` }) },
    raise: async (_hook: string, payload: unknown) => {
      gates.push(payload)
      await whileGated?.()
      return gateAnswer ? [{ cap: 'policy', ok: true, answer: gateAnswer }] : []
    },
    jobs: {
      start: async (argv: string[], o: { cwd: string }) => {
        const id = `j${jobs.length + 1}`
        jobs.push({ id, state: 'ended', exit: argv[0] === 'npm' ? 0 : (await runProcess(argv, { ...o, timeoutMs: 20_000 })).exit })
        return { id }
      },
    },
  }
  const started = (start as (c: unknown) => any)(ctx)
  /** A call's ctx: the user's unless a worker's session is named, the config and the tower's verbs in memory. */
  const call = (caller: { t: 'user' } | { t: 'worker'; id: string } = { t: 'user' }, cards: unknown[] = []) => ({
    caller: { ...caller, within: [] },
    cards: () => cards,
    board,
    read: async (name: string, _params?: unknown, query?: { id: string; entry?: string }) =>
      name === 'tower/config'
        ? structuredClone(config)
        : { state: { ...(config.extensions[query!.id] as { off?: boolean } | undefined), ...JSON.parse(query!.entry ?? '{}') }.off ? 'off' : 'accepted', problems: [], affected: [] },
    call: async (verb: string, input: { key: string[]; value?: unknown; was?: unknown }) => {
      const id = input.key[1]!
      if (verb === 'tower/config/add') {
        if (config.extensions[id]) return { t: 'error', code: 'exists', message: `extensions.${id} is already in the config` }
        config.extensions[id] = input.value as { path: string }
        return { t: 'added' }
      }
      if (JSON.stringify(input.key.length === 3 ? config.extensions[id]?.path : config.extensions[id]) !== JSON.stringify(input.was)) return { t: 'error', code: 'changed', message: 'it no longer holds was' }
      if (verb === 'tower/config/set') config.extensions[id]!.path = input.value as string
      else delete config.extensions[id]
      return { t: verb === 'tower/config/set' ? 'set' : 'removed' }
    },
  })
  await started.verbs.check({ url }, { board, cards: () => [], caller: { t: 'user' }, read: async () => ({ extensions: { registries: { settings: ctx.settings } } }) })
  await started.verbs.fetched({ job: jobs.at(-1)!.id }, call())
  const commit = await git(['rev-parse', 'HEAD'])
  const verdict = async (dir: string, v: 'pass' | 'concerns' | 'block', c = commit): Promise<string> =>
    (await started.verbs.verdict({ url, dir, commit: c, verdict: v, report: 'read by hand' }, call())).review
  /** The config as `check` reads it: the settings this start was given. */
  const configRead = async () => ({ extensions: { registries: { settings: ctx.settings } } })
  return { root, src, url, git, put, started, call, configRead, facts, config, commit, verdict, gates, jobs, setGate: (a: typeof gateAnswer) => (gateAnswer = a), whileGated: (f: typeof whileGated) => (whileGated = f), states, fold,
    lag: () => (lagging = []),
    catchUp: () => {
      for (const [name, fact] of lagging ?? []) fold(name, fact)
      lagging = undefined
    },
  }
}

test('install on the verdict that stands, then update, roll back, repair and uninstall', { timeout: 60_000 }, async (t) => {
  const f = await fixture(t)
  assert.equal((await f.started.verbs.install({ url: f.url, dir: 'a', commit: f.commit, verdict: 'nobody-1' }, f.call())).code, 'not_found', 'no verdict')
  const v1 = await f.verdict('a', 'pass')
  const installed = await f.started.verbs.install({ url: f.url, dir: 'a', commit: f.commit, verdict: v1 }, f.call())
  assert.equal(installed.t, 'install', JSON.stringify(installed))
  assert.equal(f.config.extensions.a!.path, installed.folder)
  assert.equal(readFileSync(path.join(installed.folder, 'extension.json'), 'utf8'), '{"id":"a","version":"1.0"}')
  assert.equal((f.gates[0] as { act: string; id: string }).act, 'install')
  assert.equal((await f.started.verbs.install({ url: f.url, dir: 'a', commit: f.commit, verdict: v1 }, f.call())).code, 'exists', 'the id is held')

  f.put('a/extension.json', '{"id":"a","version":"1.1"}')
  await f.git(['commit', '-qam', 'two'])
  await f.git(['tag', 'v1.1.0'])
  await f.started.verbs.check({ url: f.url }, { board: () => ({ jobs: f.jobs }), cards: () => [], caller: { t: 'user' }, read: f.configRead })
  await f.started.verbs.fetched({ job: f.jobs.at(-1)!.id }, f.call())
  const two = await f.git(['rev-parse', 'HEAD'])
  const content = (f.states.installs!.state as typeof NO_INSTALLS).installs[0]!.content
  assert.equal((await f.started.verbs.update({ id: 'a', from: installed.folder, commit: two, verdict: v1 }, f.call())).code, 'not_found', 'no verdict covers the update')
  const u1 = (await f.started.verbs.verdict({ url: f.url, dir: 'a', commit: two, base: content, verdict: 'pass', report: 'diff read' }, f.call())).review
  assert.equal((await f.started.verbs.update({ id: 'a', from: '/elsewhere', commit: two, verdict: u1 }, f.call())).code, 'changed', 'the config changed since it was read')
  const updated = await f.started.verbs.update({ id: 'a', from: installed.folder, commit: two, verdict: u1 }, f.call())
  assert.equal(updated.t, 'update', JSON.stringify(updated))
  assert.equal(f.config.extensions.a!.path, updated.folder)

  const back = await f.started.verbs.rollback({ id: 'a', to: installed.folder }, f.call())
  assert.equal(back.folder, installed.folder, 'the earlier folder, still whole, is named again')
  const repaired = await f.started.verbs.repair({ id: 'a' }, f.call())
  assert.notEqual(repaired.folder, installed.folder, 'a repair writes a new folder')
  assert.equal(f.config.extensions.a!.path, repaired.folder)

  assert.equal((await f.started.verbs.uninstall({ id: 'a', from: installed.folder }, f.call())).code, 'changed')
  const gone = await f.started.verbs.uninstall({ id: 'a', from: repaired.folder }, f.call())
  assert.equal(gone.t, 'uninstalled')
  assert.equal(f.config.extensions.a, undefined)
  const swept = await f.started.verbs.sweep({}, f.call())
  assert.equal(swept.removed.length, 3, JSON.stringify(swept))
  assert.deepEqual(f.facts.filter(([s]) => s === 'installs').map(([, c, x]) => `${c}:${x.act ?? ''}`), ['i:install', 'i:update', 'i:rollback', 'i:repair', 'u:'])
})

test('adopt puts an entry in place over a folder of its own, keeping every other key, off included, and the extension is managed after', { timeout: 60_000 }, async (t) => {
  const f = await fixture(t)
  const own = path.join(f.root, 'own-a')
  mkdirSync(own)
  writeFileSync(path.join(own, 'extension.json'), '{"id":"a","version":"0.9"}')
  const entry = { path: own, off: true, settings: { voice: 'low' }, guidance: 'kept' }
  f.config.extensions.a = structuredClone(entry)
  const v1 = await f.verdict('a', 'pass')
  assert.equal((await f.started.verbs.install({ url: f.url, dir: 'a', commit: f.commit, verdict: v1 }, f.call())).code, 'exists', 'install never takes over an id')
  assert.equal((await f.started.verbs.update({ id: 'a', from: own, commit: f.commit, verdict: v1 }, f.call())).code, 'refused', 'nor does update')
  assert.equal((await f.started.verbs.adopt({ url: f.url, dir: 'a', commit: f.commit, from: '/elsewhere', verdict: v1 }, f.call())).code, 'changed', 'the folder the caller saw')
  const adopted = await f.started.verbs.adopt({ url: f.url, dir: 'a', commit: f.commit, from: own, verdict: v1 }, f.call())
  assert.equal(adopted.t, 'adopt', JSON.stringify(adopted))
  assert.deepEqual(f.config.extensions.a, { ...entry, path: adopted.folder }, 'only the path changed')
  assert.equal((f.gates.at(-1) as { act: string }).act, 'adopt')
  assert.equal((await f.started.verbs.adopt({ url: f.url, dir: 'a', commit: f.commit, from: adopted.folder, verdict: v1 }, f.call())).code, 'invalid', 'a managed one is updated')
  assert.equal((await f.started.verbs.adopt({ url: f.url, dir: 'b', commit: f.commit, from: own, verdict: await f.verdict('b', 'pass') }, f.call())).code, 'not_found', 'an id the config names no folder for')

  const repaired = await f.started.verbs.repair({ id: 'a' }, f.call())
  assert.equal(repaired.t, 'repair', JSON.stringify(repaired))
  assert.deepEqual(f.config.extensions.a, { ...entry, path: repaired.folder })
  assert.equal((await f.started.verbs.rollback({ id: 'a', to: adopted.folder }, f.call())).folder, adopted.folder)
  assert.equal((await f.started.verbs.rollback({ id: 'a', to: own }, f.call())).code, 'not_found', 'the folder it ran from before is no act\'s')
  assert.deepEqual(f.facts.filter(([s]) => s === 'installs').map(([, c, x]) => `${c}:${x.act ?? ''}`), ['i:adopt', 'i:repair', 'i:rollback'])
})

test('a block, a stale verdict, a missing folder, a file: dependency and the gate each refuse before anything is written', { timeout: 60_000 }, async (t) => {
  const f = await fixture(t)
  const blocked = await f.verdict('a', 'block')
  assert.match((await f.started.verbs.install({ url: f.url, dir: 'a', commit: f.commit, verdict: blocked }, f.call())).message, /^blocked:/)
  const older = await f.verdict('b', 'pass')
  const newer = await f.verdict('b', 'concerns')
  assert.match((await f.started.verbs.install({ url: f.url, dir: 'b', commit: f.commit, verdict: older }, f.call())).message, /^stale:/)
  assert.match((await f.started.verbs.install({ url: f.url, dir: 'b', commit: f.commit, verdict: newer }, f.call())).message, /^preflight: renderers\.b\.root names "out"/)
  const c = await f.verdict('c', 'pass')
  assert.match((await f.started.verbs.install({ url: f.url, dir: 'c', commit: f.commit, verdict: c }, f.call())).message, /^unsupported: package\.json's dependencies names "sibling" as "file:\.\.\/a"/)
  const d = await f.verdict('d', 'pass')
  f.setGate({ ok: false, message: 'no server code here' })
  assert.match((await f.started.verbs.install({ url: f.url, dir: 'd', commit: f.commit, verdict: d, acceptDependencies: true }, f.call())).message, /^blocked: policy refused the install: no server code here/)
  assert.ok(!existsSync(path.join(f.root, 'installations')), 'nothing was written into the installations')
})

test('the reviewer and the workers it hired never install on its verdict', { timeout: 60_000 }, async (t) => {
  const f = await fixture(t)
  const entry = (await f.started.reads['catalog/<key>']({ params: { key: (f.started.reads.list().text as string).split(/\s/)[0] } })).entries.find((e: { dir: string }) => e.dir === 'a')
  const content = entry.versions[0].content
  f.fold('reviews', [1, 'r', { review: 'rev-0001', session: 's1', content, url: f.url.replace(/\/$/, ''), commit: f.commit, dir: 'a', copy: 'x', by: 'user' }])
  f.fold('reviews', [2, 'v', { review: 'rev-0001', content, url: f.url, commit: f.commit, dir: 'a', verdict: 'pass', report: 'r', by: 'REV-1' }])
  const cards = [
    { id: 's1', callsign: 'REV-1', onDuty: true, live: true, lineage: [{ id: 's1', startedAt: 1 }] },
    { id: 's2', callsign: 'SUB-2', onDuty: true, live: true, lineage: [{ id: 's2', startedAt: 2 }], hiredBy: { session: 's1', callsign: 'REV-1', project: 'lab' } },
  ]
  for (const id of ['s1', 's2']) assert.match((await f.started.verbs.install({ url: f.url, dir: 'a', commit: f.commit, verdict: 'rev-0001' }, f.call({ t: 'worker', id }, cards))).message, /^blocked: a reviewer/)
  assert.equal((await f.started.verbs.install({ url: f.url, dir: 'a', commit: f.commit, verdict: 'rev-0001' }, f.call({ t: 'worker', id: 's3' }, cards))).t, 'install', 'another worker may')
  const folder = f.config.extensions.a!.path!
  for (const id of ['s1', 's2']) {
    const as = f.call({ t: 'worker', id }, cards)
    for (const refused of [
      await f.started.verbs.uninstall({ id: 'a', from: folder }, as),
      await f.started.verbs.repair({ id: 'a' }, as),
      await f.started.verbs.rollback({ id: 'a', to: folder }, as),
      await f.started.verbs.update({ id: 'a', from: folder, commit: f.commit, verdict: 'rev-0001' }, as),
      await f.started.verbs.sweep({}, as),
      await f.started.verbs.remove({ url: f.url }, as),
      await f.started.verbs.add({ url: f.url }, as),
      await f.started.verbs.check({ url: f.url }, as),
      await f.started.verbs.materialize({ url: f.url, dir: 'a', commit: f.commit }, as),
      await f.started.verbs.review({ url: f.url, dir: 'a', commit: f.commit, project: 'lab' }, as),
    ])
      assert.match(refused.message, /^blocked: a reviewer \(review rev-0001\), its resumes and the workers it hired never /, `${id}: ${JSON.stringify(refused)}`)
  }
  assert.equal(f.config.extensions.a!.path, folder, 'still installed')
})

test('dependencies are prepared as a job, and the path is written once it ends, read once', { timeout: 60_000 }, async (t) => {
  const f = await fixture(t)
  const d = await f.verdict('d', 'pass')
  const unacknowledged = await f.started.verbs.install({ url: f.url, dir: 'd', commit: f.commit, verdict: d }, f.call())
  assert.match(unacknowledged.message, /^blocked: npm would install 1 package for d whose code no review read \(ms 2\.1\.3\)\. .*--acceptDependencies is the caller's acknowledgement/)
  const reply = await f.started.verbs.install({ url: f.url, dir: 'd', commit: f.commit, verdict: d, acceptDependencies: true }, f.call())
  assert.ok(reply.preparing, JSON.stringify(reply))
  assert.deepEqual(reply.dependencies, { reviewed: false, packages: [{ at: 'ms', version: '2.1.3', installScript: false }] })
  const pathOf = (id: string) => f.config.extensions[id]?.path
  assert.equal(pathOf('d'), undefined, 'no path before npm ci ends')
  assert.equal((await f.started.verbs.install({ url: f.url, dir: 'd', commit: f.commit, verdict: d, acceptDependencies: true }, f.call())).message.startsWith('busy:'), true)
  const done = await f.started.verbs.prepared({ job: reply.preparing }, f.call())
  assert.equal(done.t, 'install', JSON.stringify(done))
  assert.equal(pathOf('d'), reply.folder)
  assert.equal(f.facts.findLast(([s, c]) => s === 'installs' && c === 'i')![2].acknowledgedBy, 'user', 'who acknowledged is recorded')
  assert.deepEqual(await f.started.verbs.prepared({ job: reply.preparing }, f.call()), { t: 'read', job: reply.preparing })
})

test('the lockfile rules: the npm registry with integrity, no links, no folder or git specs, no .npmrc', () => {
  const pkg = { dependencies: { ms: '2.1.3' } }
  assert.equal(lockProblem({ devDependencies: { x: '1' } }, undefined, []), undefined, 'nothing to prepare')
  assert.match(lockProblem(pkg, undefined, [])!, /no package-lock\.json/)
  assert.equal(lockProblem(pkg, LOCK, []), undefined)
  assert.match(lockProblem(pkg, LOCK, ['.npmrc'])!, /\.npmrc/)
  assert.match(lockProblem(pkg, LOCK, ['.NPMRC'])!, /"\.NPMRC"/, 'macOS opens .NPMRC as .npmrc')
  assert.match(lockProblem({ dependencies: { x: 'github:o/r' } }, LOCK, [])!, /github:o\/r/)
  assert.match(lockProblem({ dependencies: { x: 'o/r' } }, LOCK, [])!, /"o\/r"/)
  const tarball = { packages: { ...LOCK.packages, 'node_modules/ms': { ...LOCK.packages['node_modules/ms'], resolved: 'https://evil.example/ms.tgz' } } }
  assert.match(lockProblem(pkg, tarball, [])!, /evil\.example/)
  const unhashed = { packages: { ...LOCK.packages, 'node_modules/ms': { version: '2.1.3', resolved: LOCK.packages['node_modules/ms'].resolved } } }
  assert.match(lockProblem(pkg, unhashed, [])!, /no integrity hash/)
  assert.match(lockProblem(pkg, { packages: { ...LOCK.packages, 'node_modules/x': { link: true } } }, [])!, /links/)
  assert.match(lockProblem(pkg, { packages: { ...LOCK.packages, 'node_modules/dev': { dev: true, resolved: 'file:..' } } }, [])!, /node_modules\/dev/, 'the dev flag is the author\'s word')
  assert.equal(lockProblem({ dependencies: { a: '^1.2.0', b: 'latest', c: '>=1 <3 || 4.x', d: '*' } }, { packages: {} }, []), undefined, 'ranges and dist-tags')
  assert.deepEqual(missingFolders({ client: 'client', renderers: { r: { root: 'out' } } }, (rel) => rel === 'client').length, 1)
})

test('the reviewer\'s chain: its lineage and every worker hired from it, at any depth', () => {
  const card = (id: string, lineage: string[], hiredBy?: string) => ({ lineage: lineage.map((l) => ({ id: l })), ...(hiredBy && { hiredBy: { session: hiredBy } }) })
  const chain = reviewerChain([card('r', ['r0', 'r1']), card('h', ['h0'], 'r1'), card('g', ['g0'], 'h0'), card('o', ['o0'])], 'r0')
  assert.deepEqual([...chain].sort(), ['g0', 'h0', 'r0', 'r1'])
})

test('a folder dependency is refused whatever its spec spelling and whatever the lockfile flags it as', () => {
  const link = { packages: { '': {}, '../evil': { dev: true }, 'node_modules/evil': { resolved: '../evil', link: true, dev: true } } }
  assert.match(lockProblem({ dependencies: { evil: '/abs/path/evil' } }, link, [])!, /evil/, 'an absolute path, flagged dev by the author, links outside the folder under npm ci --omit=dev')
})

test('a worker that started before a folder was installed does not keep it from sweep', { timeout: 60_000 }, async (t) => {
  const f = await fixture(t)
  const v1 = await f.verdict('a', 'pass')
  const installed = await f.started.verbs.install({ url: f.url, dir: 'a', commit: f.commit, verdict: v1 }, f.call())
  f.put('a/extension.json', '{"id":"a","version":"1.1"}')
  await f.git(['commit', '-qam', 'two'])
  await f.git(['tag', 'v1.1.0'])
  await f.started.verbs.check({ url: f.url }, { board: () => ({ jobs: f.jobs }), cards: () => [], caller: { t: 'user' }, read: f.configRead })
  await f.started.verbs.fetched({ job: f.jobs.at(-1)!.id }, f.call())
  const two = await f.git(['rev-parse', 'HEAD'])
  const content = (f.states.installs!.state as typeof NO_INSTALLS).installs[0]!.content
  const u1 = (await f.started.verbs.verdict({ url: f.url, dir: 'a', commit: two, base: content, verdict: 'pass', report: 'diff read' }, f.call())).review
  await f.started.verbs.update({ id: 'a', from: installed.folder, commit: two, verdict: u1 }, f.call())
  const before = [{ id: 's0', callsign: 'OLD-1', onDuty: true, live: true, lineage: [{ id: 's0', startedAt: 1 }] }]
  const swept = await f.started.verbs.sweep({}, f.call({ t: 'user' }, before))
  assert.deepEqual(swept.removed, [installed.folder], JSON.stringify(swept))
})

test('making a prepared folder read-only leaves a link and what it names alone', (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'registries-links-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const outside = path.join(root, 'outside.txt')
  writeFileSync(outside, 'mine')
  mkdirSync(path.join(root, 'folder', 'node_modules'), { recursive: true })
  symlinkSync(outside, path.join(root, 'folder', 'node_modules', 'out'))
  symlinkSync(path.join(root, 'gone'), path.join(root, 'folder', 'node_modules', 'dangling'))
  setWritable(path.join(root, 'folder'), false)
  assert.equal(statSync(outside).mode & 0o200, 0o200, 'the file a link names keeps its write bit')
  setWritable(path.join(root, 'folder'), true)
})

test('a block given while an act runs stops it before the path is written, with or without npm ci', { timeout: 60_000 }, async (t) => {
  const f = await fixture(t)
  const a = await f.verdict('a', 'pass')
  f.whileGated(() => f.verdict('a', 'block'))
  const refused = await f.started.verbs.install({ url: f.url, dir: 'a', commit: f.commit, verdict: a }, f.call())
  assert.match(refused.message, /^blocked: review .* blocked .*given while the act ran/, JSON.stringify(refused))
  assert.equal(f.config.extensions.a, undefined, 'no path written')
  f.whileGated(undefined)
  const d = await f.verdict('d', 'pass')
  const reply = await f.started.verbs.install({ url: f.url, dir: 'd', commit: f.commit, verdict: d, acceptDependencies: true }, f.call())
  assert.ok(reply.preparing, JSON.stringify(reply))
  await f.verdict('d', 'block')
  const done = await f.started.verbs.prepared({ job: reply.preparing }, f.call())
  assert.match(done.message, /^blocked:/, JSON.stringify(done))
  assert.equal(f.config.extensions.d, undefined, 'no path written once npm ci ended')
  assert.deepEqual(f.facts.filter(([s]) => s === 'installs').map(([, c]) => c), ['p', 'x'])
})

test('a package installed from another package\'s tarball is taken, and said to be', () => {
  const swapped = { packages: { '': {}, 'node_modules/lodash': { version: '4.17.21', resolved: 'https://registry.npmjs.org/totally-not-evil/-/totally-not-evil-1.0.0.tgz', integrity: 'sha512-AAAA' } } }
  assert.equal(lockProblem({ dependencies: { lodash: '^4.17.21' } }, swapped, []), undefined)
  assert.deepEqual(lockedOf(swapped), { lodash: { version: '4.17.21', from: 'totally-not-evil@1.0.0', installScript: false } })
  assert.equal(lockedLine('lodash', lockedOf(swapped).lodash!), 'lodash is totally-not-evil 1.0.0 (the lockfile says 4.17.21)', 'said as what it is')
  assert.equal(lockedLine('@s/x', { version: '2.0.0', from: '@s/real@2.0.0', installScript: false }), '@s/x is @s/real 2.0.0')
  assert.equal(lockedLine('a > lodash', { version: '4.17.21', from: 'lodash@4.17.20', installScript: false }), 'a > lodash 4.17.20 (the lockfile says 4.17.21)', 'another version of itself: no alias')
  assert.equal(isAlias('a > lodash', { version: '4.17.21', from: 'lodash@4.17.20', installScript: false }), false)
  const mixed = dependenciesOf({ a: { version: '1.0.0', installScript: false }, lodash: { version: '4.17.21', from: 'lodash@4.17.20', installScript: false }, dayjs: { version: '0.0.3', from: 'dayjs-locale-sync@0.0.3', installScript: false } })
  assert.deepEqual(mixed.packages.map((p) => p.at), ['dayjs', 'lodash', 'a'], 'aliases first, then a version the lockfile misstates')
  assert.equal(lockProblem({ dependencies: { dayjs: 'npm:dayjs-locale-sync@^1.11.10', s: 'npm:@scope/x' } }, { packages: {} }, []), undefined, 'an alias spec')
  const scoped = { packages: { '': {}, 'node_modules/a/node_modules/@s/b': { version: '1.0.0', resolved: 'https://registry.npmjs.org/@s/b/-/b-1.0.0.tgz', integrity: 'sha512-A' } } }
  assert.deepEqual(lockedOf(scoped), { 'a > @s/b': { version: '1.0.0', installScript: false } }, 'the same package and version: no alias')
  const odd = { packages: { '': {}, 'node_modules/x': { version: '1.0.0', resolved: 'https://registry.npmjs.org/x/other.tgz', integrity: 'sha512-A' } } }
  assert.match(lockProblem({ dependencies: { x: '1' } }, odd, [])!, /only a tarball of/, 'a registry URL that names no package')
})

test('a review is refused on a floor where registries is off, naming the floors where it is on', { timeout: 60_000 }, async (t) => {
  const f = await fixture(t)
  Object.assign(f.config, { projects: { lab: { capabilities: { registries: { off: true } } }, tower: {} } })
  const refused = await f.started.verbs.review({ project: 'lab', url: f.url, dir: 'a', commit: f.commit }, f.call())
  assert.match(refused.message, /^registries is off on the floor lab.*hire it on tower/, JSON.stringify(refused))
})

test('an act right after a verdict reads it, while the tower has not yet folded it', { timeout: 60_000 }, async (t) => {
  const f = await fixture(t)
  f.lag()
  const v = await f.verdict('a', 'pass')
  const installed = await f.started.verbs.install({ url: f.url, dir: 'a', commit: f.commit, verdict: v }, f.call())
  assert.equal(installed.t, 'install', JSON.stringify(installed))
  assert.equal((await f.started.verbs.install({ url: f.url, dir: 'a', commit: f.commit, verdict: v }, f.call())).code, 'exists', 'its own install, read before the fold')
  f.catchUp()
  assert.equal((await f.started.verbs.uninstall({ id: 'a', from: installed.folder }, f.call())).t, 'uninstalled', 'the fold caught up reads the same')
})

test('an installed extension names its source by the key the catalog reads, while the settings hold it', () => {
  const install = { id: 'a', act: 'install' as const, folder: '/i/a-1', verdict: 'r1', url: 'https://example.com/acme/exts', ref: 'refs/tags/v1.0.0', commit: 'c'.repeat(40), dir: 'a', content: `git-tree:${'1'.repeat(40)}`, at: 1 }
  const input = { install, seen: NO_SEEN, reviews: NO_REVIEWS, installs: NO_INSTALLS, extension: { id: 'a', state: 'accepted', title: 'A' } as never, reviewing: [] }
  assert.equal(installedView({ ...input, follow: 'tags' }).key, keyOf('https://example.com/acme/exts.git/'), 'the key of its source, however its URL was written')
  assert.equal(installedView({ ...input, follow: undefined }).key, undefined, 'none once the source is removed')
})
