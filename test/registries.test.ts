import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync, mkdirSync, symlinkSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { namedFiles, pathIn, readmeNameIn, readmeOf } from '../extensions/registries/readme.ts'
import { INERT_ENV } from '../extensions/registries/server.ts'
import { entryTagsAt, isDue, NO_SEEN, noticesOf, offeredOf, refChanges, step, type SeenState } from '../extensions/registries/seen.ts'
import { touchesOf } from '../extensions/registries/views.ts'
import { gitWords, keyOf, lsRemoteRefs, normalUrl, urlProblem, versionTagOf, type Source } from '../extensions/registries/sources.ts'
import { caseClash, contentIdOf, entriesAt, materialize, removeFolder, TreeRefused, type Git } from '../extensions/registries/tree.ts'
import { runProcess } from '../src/run.ts'

test('a source URL git may be handed', () => {
  for (const url of ['https://github.com/o/r', 'ssh://git@github.com/o/r.git', 'git@github.com:o/r.git', 'file:///tmp/registry']) assert.equal(urlProblem(url), undefined, url)
  const refused: [string, RegExp][] = [
    ['-oProxyCommand=touch x', /starts with "-"/],
    ['ext::sh -c touch% /tmp/x', /transport/],
    ['ext::sh', /transport/],
    ['fd::17', /transport/],
    ['http://example.com/r', /http URLs aren't fetched/],
    ['https://token@github.com/o/r', /credentials/],
    ['ssh://git:secret@host/r', /credentials/],
    ['/Users/someone/repo', /file:\/\/\//],
    ['file://host/repo', /names a host/],
  ]
  for (const [url, why] of refused) assert.match(urlProblem(url) ?? '', new RegExp(`^unsupported: .*${why.source}`), url)
})

test('sources match by their normal URL, the scheme kept', () => {
  assert.equal(normalUrl('https://GitHub.com/o/r.git/'), 'https://github.com/o/r')
  assert.equal(normalUrl('git@GitHub.com:o/r.git'), 'git@github.com:o/r')
  assert.equal(keyOf('https://github.com/o/Tower-Extensions.git'), keyOf('https://GITHUB.com/o/Tower-Extensions/'))
  assert.notEqual(keyOf('https://github.com/o/r'), keyOf('ssh://git@github.com/o/r'))
  assert.match(keyOf('https://github.com/o/Tower-Extensions.git'), /^tower-extensions-[0-9a-f]{8}$/)
})

test('version tags: repo-wide and per entry, pre-releases none', () => {
  assert.deepEqual(versionTagOf('refs/tags/v1.2.0'), { ref: 'refs/tags/v1.2.0', version: 'v1.2.0', parts: [1, 2, 0] })
  assert.deepEqual(versionTagOf('refs/tags/1.2'), { ref: 'refs/tags/1.2', version: '1.2', parts: [1, 2, 0] })
  assert.deepEqual(versionTagOf('refs/tags/open-in/v1.1.0'), { ref: 'refs/tags/open-in/v1.1.0', id: 'open-in', version: 'v1.1.0', parts: [1, 1, 0] })
  for (const ref of ['refs/tags/v2.0.0-rc.1', 'refs/tags/a/b/v1', 'refs/tags/latest', 'refs/heads/v1.0.0', 'refs/tags//v1']) assert.equal(versionTagOf(ref), undefined, ref)
  assert.equal(gitWords("fatal: 'https://u:p@h/r' does not appear to be a git repository\nfatal: Could not read from remote repository.\n\nPlease make sure\nand the repository exists.\n"), "fatal: 'https://h/r' does not appear to be a git repository")
  assert.deepEqual(lsRemoteRefs('a1\trefs/tags/v1\nb2\trefs/tags/v1^{}\nc3\trefs/tags/v2\n'), { 'refs/tags/v1': 'b2', 'refs/tags/v2': 'c3' })
})

const C = (n: number) => String(n).repeat(40).slice(0, 40)
const T = (n: number) => `git-tree:${String(n).repeat(40).slice(0, 40)}`

test('the seen fold: offered versions, a rewritten release, outdated and removed sources', () => {
  const url = 'file:///r'
  const sources: Source[] = [{ t: 'git', url, follow: 'tags' }]
  const facts: [number, string, unknown][] = [
    ...refChanges(undefined, 'tags', { 'refs/tags/v1.0.0': C(1), 'refs/tags/b/v2.0.0': C(2) }).map((t, i) => [10 + i, 't', { url, ...t }] as [number, string, unknown]),
    [20, 'e', { url, commit: C(1), entries: [{ dir: 'a', content: T(3), id: 'a' }, { dir: 'b', content: T(4), id: 'b' }] }],
    [21, 'e', { url, commit: C(2), entries: [{ dir: 'a', content: T(5), id: 'a' }, { dir: 'b', content: T(6), id: 'b' }] }],
  ]
  let state: SeenState = facts.reduce((s, f) => step(s, f as never), NO_SEEN)
  const offered = offeredOf(state[url]!, 'tags')
  assert.deepEqual(offered.a!.versions.map((v) => [v.ref, v.content]), [['refs/tags/v1.0.0', T(3)]])
  assert.deepEqual(offered.b!.versions.map((v) => [v.ref, v.content]), [['refs/tags/b/v2.0.0', T(6)]], 'its own tag, not the repo-wide one')
  const tagsAt = (commit: string, dir: string) => entryTagsAt(state[url]!, commit, dir).map((t) => t.ref)
  assert.deepEqual(tagsAt(C(1), 'a'), ['refs/tags/v1.0.0'])
  assert.deepEqual(tagsAt(C(2), 'a'), [], "b's tag at the same commit is none of a's versions")
  assert.deepEqual(tagsAt(C(2), 'b'), ['refs/tags/b/v2.0.0'])
  assert.deepEqual(noticesOf(state, sources, []), [])

  const moved = refChanges(state[url], 'tags', { 'refs/tags/v1.0.0': C(2), 'refs/tags/b/v2.0.0': C(2) })
  assert.deepEqual(moved, [{ ref: 'refs/tags/v1.0.0', commit: C(2), moved: { from: C(1) } }])
  state = step(state, [30, 't', { url, ...moved[0] }])
  const [rewritten] = noticesOf(state, sources, [])
  assert.equal(rewritten!.t, 'rewritten')
  assert.deepEqual((rewritten as { dirs: string[] }).dirs, ['a'], 'b follows its own tag, so only a changed with v1.0.0')

  const installed = [{ id: 'a', folder: '/i/x-1', url, ref: 'refs/tags/v1.0.0', commit: C(1), dir: 'a', content: T(3) }]
  assert.deepEqual(noticesOf(state, sources, installed).map((n) => n.t), ['rewritten', 'outdated'])
  assert.deepEqual(noticesOf(state, [], installed).map((n) => n.t), ['source-removed'])

  const gone = refChanges(state[url], 'tags', { 'refs/tags/b/v2.0.0': C(2) })
  assert.deepEqual(gone, [{ ref: 'refs/tags/v1.0.0', commit: null, moved: { from: C(2) } }])
})

test('a branch follow offers its tip as unreleased, and never says moved', () => {
  const url = 'file:///r'
  const changes = refChanges(undefined, { branch: 'main' }, { 'refs/heads/main': C(1) })
  let state = changes.reduce((s: SeenState, t, i) => step(s, [i, 't', { url, ...t }]), NO_SEEN)
  state = step(state, [5, 'e', { url, commit: C(1), entries: [{ dir: '', content: T(3), id: 'solo' }] }])
  assert.deepEqual(offeredOf(state[url]!, { branch: 'main' })['']!.versions.map((v) => [v.version, v.unreleased]), [['unreleased (branch main)', true]])
  assert.deepEqual(refChanges(state[url], { branch: 'main' }, { 'refs/heads/main': C(2) }), [{ ref: 'refs/heads/main', commit: C(2) }])
})

test('names that differ only by case clash, folders included', () => {
  assert.deepEqual(caseClash(['a/X.md', 'a/y.md', 'a/x.md']), ['a/X.md', 'a/x.md'])
  assert.deepEqual(caseClash(['Lib/a.ts', 'lib/b.ts']), ['Lib', 'lib'])
  assert.equal(caseClash(['a/x.md', 'b/x.md']), undefined)
})

/** A throwaway repo, driven as the extension drives git: inert, scrubbed. */
const repoFixture = () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'registries-'))
  const sh = async (argv: string[], cwd = root, stdin?: string) => {
    const r = await runProcess(['git', '-c', 'user.name=t', '-c', 'user.email=t@t', ...argv], { cwd, timeoutMs: 10_000, env: INERT_ENV, ...(stdin !== undefined && { stdin }) })
    assert.equal(r.exit, 0, `git ${argv.join(' ')}: ${r.stderr}`)
    return r.stdout.trim()
  }
  const git: Git = (argv, cwd) => runProcess(['git', '-c', 'core.hooksPath=/dev/null', `--git-dir=${path.join(root, 'src', '.git')}`, ...argv], { cwd: cwd ?? root, timeoutMs: 10_000, env: INERT_ENV })
  return { root, sh, git }
}

const write = (file: string, text: string, mode?: number) => {
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, text, mode === undefined ? undefined : { mode })
}

test('a commit\'s entries, and an entry materialized blob by blob to its content id', async (t) => {
  const { root, sh, git } = repoFixture()
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const src = path.join(root, 'src')
  await sh(['init', '-q', src])
  write(path.join(src, 'open-in', 'extension.json'), JSON.stringify({ id: 'open-in', version: '1.0' }))
  write(path.join(src, 'open-in', 'client', 'open.ts'), 'export const x = 1\n')
  write(path.join(src, 'open-in', 'bin', 'run.sh'), '#!/bin/sh\n', 0o755)
  write(path.join(src, 'open-in', '.gitattributes'), '* text eol=crlf\n*.ts filter=evil\n')
  write(path.join(src, 'notes', 'extension.json'), '{ not json')
  write(path.join(src, '.hidden', 'extension.json'), '{}')
  write(path.join(src, 'deep', 'er', 'extension.json'), '{"id":"deep"}')
  await sh(['add', '-A'], src)
  await sh(['commit', '-qm', 'two'], src)
  const commit = await sh(['rev-parse', 'HEAD'], src)

  const entries = await entriesAt(git, commit)
  assert.deepEqual(entries.map((e) => [e.dir, e.id, e.invalid?.slice(0, 22)]), [['notes', undefined, 'extension.json is no J'], ['open-in', 'open-in', undefined]])
  const tree = await sh(['rev-parse', `${commit}:open-in`], src)
  assert.equal(entries[1]!.content, `git-tree:${tree}`)

  const into = await materialize(git, commit, 'open-in', entries[1]!.content, path.join(root, 'review'))
  assert.equal(path.basename(into), `${tree}-1`)
  assert.equal(await contentIdOf(into), entries[1]!.content)
  assert.equal(readFileSync(path.join(into, 'client', 'open.ts'), 'utf8'), 'export const x = 1\n', 'raw: eol=crlf would have made it CRLF')
  assert.equal(statSync(path.join(into, 'bin', 'run.sh')).mode & 0o777, 0o555, 'executable and read-only')
  assert.equal(statSync(path.join(into, 'extension.json')).mode & 0o777, 0o444)
  const wrong = `git-tree:${'0'.repeat(40)}`
  await assert.rejects(materialize(git, commit, 'open-in', wrong, path.join(root, 'review')), (err: TreeRefused) => err.code === 'mismatch')
  assert.throws(() => statSync(path.join(root, 'review', `${'0'.repeat(40)}-1`)), 'a refused copy is removed')
  removeFolder(into)
})

test('a hostile tree is refused: a symlink, a gitlink, a case clash, a committed node_modules', async (t) => {
  const { root, sh, git } = repoFixture()
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const src = path.join(root, 'src')
  await sh(['init', '-q', src])
  write(path.join(src, 'base', 'extension.json'), '{"id":"x"}')
  await sh(['add', '-A'], src)
  await sh(['commit', '-qm', 'base'], src)
  const blob = await sh(['rev-parse', 'HEAD:base/extension.json'], src)

  /** A commit whose `x/` holds the manifest and one more index entry, built with plumbing so the filesystem never has to hold it. */
  const hostile = async (extra: string[]) => {
    const index = path.join(root, `index-${extra.join('').replace(/\W/g, '')}`)
    const env = { ...INERT_ENV, GIT_INDEX_FILE: index }
    for (const info of [`100644,${blob},x/extension.json`, ...extra]) {
      const r = await runProcess(['git', 'update-index', '--add', '--cacheinfo', info], { cwd: src, timeoutMs: 10_000, env })
      assert.equal(r.exit, 0, r.stderr)
    }
    const tree = (await runProcess(['git', 'write-tree'], { cwd: src, timeoutMs: 10_000, env })).stdout.trim()
    const commit = await sh(['commit-tree', tree, '-m', 'hostile'], src)
    return { commit, content: `git-tree:${await sh(['rev-parse', `${commit}:x`], src)}` }
  }
  const link = await sh(['hash-object', '-w', '--stdin'], src, '../../../etc')
  const cases: [string[], RegExp][] = [
    [[`120000,${link},x/out`], /^unsupported: out is a symlink/],
    [[`160000,${'a'.repeat(40)},x/sub`], /^unsupported: sub is a submodule/],
    [[`100644,${blob},x/README.md`, `100644,${blob},x/readme.md`], /differ only by case/],
    [[`100644,${blob},x/node_modules/left/index.js`], /^unsupported: node_modules is committed/],
  ]
  for (const [extra, why] of cases) {
    const { commit, content } = await hostile(extra)
    const into = path.join(root, 'review', `${content.slice(9)}-1`)
    await assert.rejects(materialize(git, commit, 'x', content, path.join(root, 'review')), (err: TreeRefused) => err.code === 'unsupported' && why.test(err.message))
    assert.throws(() => statSync(into), 'nothing written')
  }

  const linked = path.join(root, 'linked')
  mkdirSync(linked)
  symlinkSync('/etc', path.join(linked, 'out'))
  await assert.rejects(contentIdOf(linked), /is a link/)
})

test('where an entry reaches: a policy item runs a command, a shelf entry opens in the browser', () => {
  assert.deepEqual(touchesOf({ items: { policies: 'policies' } }), ['context', 'processes'])
  assert.deepEqual(touchesOf({ shelf: [{ label: 'x', url: 'https://x' }] }), ['browser'])
  assert.deepEqual(touchesOf({ server: 's.ts', skills: 'skills' }), ['tower', 'context'])
})

test('a check is due about its period after the last, the listing time aside', () => {
  const seen = { refs: {}, moves: [], commits: {}, problems: {}, checkedAt: 3_600_000 + 4_000 }
  assert.equal(isDue(seen, 3_600_000, 7_200_000, false), true)
  assert.equal(isDue(seen, 3_600_000, 5_000_000, false), false)
  assert.equal(isDue(undefined, 3_600_000, 0, true), false, 'never while its fetch runs')
})

test('a tag deleted and pushed again where it was moves nothing', () => {
  const url = 'file:///r'
  let state: SeenState = step(NO_SEEN, [1, 't', { url, ref: 'refs/tags/v1.0.0', commit: C(1) }])
  const listings: Record<string, string>[] = [{}, { 'refs/tags/v1.0.0': C(1) }]
  for (const [i, listed] of listings.entries())
    for (const change of refChanges(state[url], 'tags', listed)) state = step(state, [2 + i, 't', { url, ...change }])
  assert.deepEqual(state[url]!.refs['refs/tags/v1.0.0'], { ref: 'refs/tags/v1.0.0', commit: C(1), at: 3 })
})

test('a README names files only inside its entry, and its html draws them through the read', () => {
  assert.equal(pathIn('docs/logo.png'), 'docs/logo.png')
  assert.equal(pathIn('./docs/a%20b.png?raw=1#x'), 'docs/a b.png', 'query and fragment dropped, the path decoded')
  for (const outside of ['../secret', 'docs/../../x', '%2e%2e/x', '/etc/passwd', 'https://example.com/a.png', '#usage', 'docs/', '//example.com/x'])
    assert.equal(pathIn(outside), undefined, outside)
  assert.equal(readmeNameIn(['extension.json', 'Readme.MD', 'README']), 'Readme.MD')
  const text = '<p align="center"><img src="logo.png"></p>\n\n# Clock\n\n![web](https://example.com/a.png) ![gone](gone.png) [docs](docs/usage.md) [page](docs/x.svg) [site](docs/index.html) ![chart](docs/x.svg)'
  const named = namedFiles(text, new Set(['logo.png', 'docs/usage.md', 'docs/x.svg', 'docs/index.html']))
  assert.deepEqual([...named.images], ['logo.png', 'docs/x.svg'], 'images it draws, an SVG among them')
  assert.deepEqual([...named.links], ['docs/usage.md'], 'a link to an SVG or an html page is never served: it would run at the tower\'s address')
  const shown = readmeOf('README.md', text, named, (rel) => `/f/${rel}`, false)
  assert.equal(shown.title, 'Clock', 'the first heading, past the logo')
  assert.deepEqual(shown.missing, ['gone.png'])
  assert.match(shown.html, /<img src="\/f\/logo.png" loading="lazy" decoding="async">/)
  assert.match(shown.html, / page site <img src="\/f\/docs\/x.svg" loading="lazy" decoding="async" alt="chart">/, 'links to them are their words')
  assert.match(shown.html, /<a href="https:\/\/example.com\/a.png"[^>]*>web<\/a>/, 'a web image is a link while remoteImages is false')
  assert.match(shown.html, /<a href="\/f\/docs\/usage.md"/)
})
