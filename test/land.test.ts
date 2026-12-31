import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { branchOf, carriesTo, checkoutOf, checkoutsOfBranch, holdsTo, reviewedAtAll, reviewRefusals, withinTo, type Pull } from '../scripts/land.ts'

const head = 'a'.repeat(40)

test('landing: a branch reads the thread of the checkout that wrote it, and refuses one it cannot place', () => {
  const pull = (headRefName: string): Pull => ({
    state: 'OPEN', isDraft: false, isCrossRepository: false, baseRefName: 'main', headRefName, headRefOid: head, url: 'pr',
  })
  assert.equal(branchOf(pull('tower/odin-42-topic')), 'odin-42-topic')
  assert.throws(() => branchOf(pull('feature/odin-42')), /expected an open, ready/)
  assert.deepEqual(checkoutsOfBranch('odin-42-two-words'), ['odin-42-two-words', 'odin-42-two', 'odin-42', 'odin'])
  assert.equal(checkoutOf('odin-42', ['odin-42']), 'odin-42')
  assert.equal(checkoutOf('odin-42-topic', ['odin-42']), 'odin-42')
  assert.equal(checkoutOf('wave-2-cleanup', ['wave-2-cleanup', 'wave-2']), 'wave-2-cleanup')
  assert.equal(checkoutOf('plucky-tulip-topic', ['plucky-tulip']), 'plucky-tulip')
  assert.equal(checkoutOf('odin-42', []), 'odin-42')
  assert.equal(checkoutOf('plucky-tulip', []), 'plucky-tulip')
  assert.throws(() => checkoutOf('wave-2-cleanup', []), /no review thread under wave-2-cleanup or wave-2 or wave/)
  assert.throws(() => checkoutOf('odin-42-topic', ['odin-42', 'odin']), /could belong to the review threads of odin-42, odin/)
})

test('landing: a verdict carries to a rebase that keeps every patch, and not past a changed one', (t) => {
  const repo = mkdtempSync(join(tmpdir(), 'land-'))
  const cwd = process.cwd()
  t.after(() => { process.chdir(cwd); rmSync(repo, { recursive: true, force: true }) })
  process.chdir(repo)
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { encoding: 'utf8' }).trim()
  const commit = (file: string, text: string) => { writeFileSync(file, text); git('add', file); git('commit', '-qm', file); return git('rev-parse', 'HEAD') }
  git('init', '-q', '-b', 'main')
  commit('base', 'base\n')
  git('switch', '-qc', 'pr')
  const reviewed = commit('change', 'one\n')
  git('switch', '-q', 'main')
  const main = commit('other', 'other\n')
  git('switch', '-q', 'pr')
  git('rebase', '-q', 'main')
  const rebased = git('rev-parse', 'HEAD')
  const carries = carriesTo(main, rebased)
  assert.equal(carries(reviewed), 'same')
  assert.equal(carries('f'.repeat(40)), 'missing')
  const added = commit('change', 'two\n')
  assert.equal(carriesTo(main, added)(reviewed), 'changed')
})

test('landing: a stacked verdict carries once the pull request below it lands, and not past a change of its own', (t) => {
  const repo = mkdtempSync(join(tmpdir(), 'land-'))
  const cwd = process.cwd()
  t.after(() => { process.chdir(cwd); rmSync(repo, { recursive: true, force: true }) })
  process.chdir(repo)
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { encoding: 'utf8' }).trim()
  const commit = (file: string, text: string) => { writeFileSync(file, text); git('add', file); git('commit', '-qm', file); return git('rev-parse', 'HEAD') }
  git('init', '-q', '-b', 'main')
  commit('base', 'base\n')
  git('switch', '-qc', 'below')
  const below = commit('below', 'below\n')
  git('switch', '-qc', 'above')
  const shipped = commit('above', 'above\n')
  git('switch', '-q', 'main')
  commit('other', 'other\n')
  git('cherry-pick', below)
  const main = git('rev-parse', 'HEAD')
  git('switch', '-q', 'above')
  git('rebase', '-q', main)
  const rebased = git('rev-parse', 'HEAD')
  assert.equal(git('rev-list', '--count', `${main}..${rebased}`), '1')
  assert.equal(carriesTo(main, rebased)(shipped), 'same')
  assert.equal(carriesTo(main, below)(shipped), 'changed')
  const fixed = commit('above', 'fixed\n')
  assert.equal(carriesTo(main, fixed)(shipped), 'changed')
})

test('landing: a verdict carries past kb reviewed bumps main already holds, and not past any other change', (t) => {
  const repo = mkdtempSync(join(tmpdir(), 'land-'))
  const cwd = process.cwd()
  t.after(() => { process.chdir(cwd); rmSync(repo, { recursive: true, force: true }) })
  process.chdir(repo)
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { encoding: 'utf8' }).trim()
  const entity = (reviewed: string, body: string) => `---\n{\n  "reviewed": "${reviewed}",\n  "type": "system"\n}\n---\n${body}\n`
  const commit = (files: Record<string, string>) => {
    for (const [file, text] of Object.entries(files)) { writeFileSync(file, text); git('add', file) }
    git('commit', '-qm', Object.keys(files).join(' '))
    return git('rev-parse', 'HEAD')
  }
  git('init', '-q', '-b', 'main')
  execFileSync('mkdir', ['-p', 'kb/entities'])
  const files = (date: string) => Object.fromEntries(['a', 'b', 'c'].map(name => [`kb/entities/${name}.md`, entity(date, `${name}.`)]))
  commit({ ...files('2026-12-01'), notes: '"reviewed": "2026-12-01",\n' })
  git('switch', '-qc', 'pr')
  const code = commit({ code: 'one\n' })
  commit({ 'kb/entities/a.md': entity('2026-12-29', 'a, changed.'), 'kb/entities/b.md': entity('2026-12-29', 'b.') })
  const review = commit({ 'kb/entities/c.md': entity('2026-12-29', 'c.') })
  git('switch', '-q', 'main')
  const main = commit({ 'kb/entities/b.md': entity('2026-12-29', 'b.'), 'kb/entities/c.md': entity('2026-12-29', 'c.'), other: 'other\n' })
  git('switch', '-q', 'pr')
  git('rebase', '-q', main)
  const rebased = git('rev-parse', 'HEAD')
  assert.equal(git('rev-list', '--count', `${main}..${rebased}`), '2')
  assert.equal(carriesTo(main, rebased)(review), 'same')
  assert.equal(carriesTo(main, rebased)(code), 'changed')
  assert.equal(carriesTo(main, commit({ 'kb/entities/a.md': entity('2026-12-29', 'a, fixed.') }))(review), 'changed')
  assert.equal(carriesTo(main, commit({ notes: '"reviewed": "2026-12-31",\n' }))(review), 'changed')
})

test('landing: a verdict carries past a reviewed bump main already holds when the same entity also changes near its top', (t) => {
  const repo = mkdtempSync(join(tmpdir(), 'land-'))
  const cwd = process.cwd()
  t.after(() => { process.chdir(cwd); rmSync(repo, { recursive: true, force: true }) })
  process.chdir(repo)
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { encoding: 'utf8' }).trim()
  const entity = (reviewed: string, summary: string) => `---\n{\n  "reviewed": "${reviewed}",\n  "type": "decision",\n  "name": "A",\n  "summary": "${summary}",\n  "in": "tower",\n  "status": "accepted",\n  "date": "2026-10-08",\n  "refs": []\n}\n---\nBody.\n`
  const commit = (file: string, text: string) => {
    writeFileSync(file, text); git('add', file); git('commit', '-qm', file)
    return git('rev-parse', 'HEAD')
  }
  git('init', '-q', '-b', 'main')
  execFileSync('mkdir', ['-p', 'kb/entities'])
  commit('kb/entities/a.md', entity('2026-12-01', 'old'))
  git('switch', '-qc', 'pr')
  const review = commit('kb/entities/a.md', entity('2026-12-29', 'new'))
  git('switch', '-q', 'main')
  const main = commit('kb/entities/a.md', entity('2026-12-29', 'old'))
  git('switch', '-q', 'pr')
  git('rebase', '-q', main)
  assert.equal(carriesTo(main, git('rev-parse', 'HEAD'))(review), 'same')
})

test('landing: a verdict carries past an API_STAMP main already holds, and not past another change to the API file', (t) => {
  const repo = mkdtempSync(join(tmpdir(), 'land-'))
  const cwd = process.cwd()
  t.after(() => { process.chdir(cwd); rmSync(repo, { recursive: true, force: true }) })
  process.chdir(repo)
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { encoding: 'utf8' }).trim()
  const pending = `2.%NEXT${':'}tower%`
  const api = (stamp: string, rest = 'export const other = 1') => `import { readStamps } from './versions.ts'\n\nexport const API_STAMP = '${stamp}'\n\n${rest}\n`
  const commit = (files: Record<string, string>) => {
    for (const [file, text] of Object.entries(files)) { writeFileSync(file, text); git('add', file) }
    git('commit', '-qm', Object.keys(files).join(' '))
    return git('rev-parse', 'HEAD')
  }
  git('init', '-q', '-b', 'main')
  execFileSync('mkdir', ['-p', 'src/shared'])
  commit({ 'src/shared/api.ts': api('2.195') })
  git('switch', '-qc', 'pr')
  const review = commit({ 'src/shared/api.ts': api(pending), feature: 'one\n' })
  git('switch', '-q', 'main')
  const main = commit({ 'src/shared/api.ts': api(pending), sibling: 'two\n' })
  git('switch', '-q', 'pr')
  git('rebase', '-q', main)
  const rebased = git('rev-parse', 'HEAD')
  assert.equal(git('diff', '--name-only', `${main}..${rebased}`), 'feature')
  assert.equal(carriesTo(main, rebased)(review), 'same')
  const major = commit({ 'src/shared/api.ts': api(pending.replace('2.', '3.')) })
  assert.equal(carriesTo(main, major)(review), 'changed', 'a stamp that changes the major is a change of its own')
  git('reset', '-q', '--hard', rebased)
  assert.equal(carriesTo(main, commit({ 'src/shared/api.ts': api(pending, 'export const other = 2') }))(review), 'changed')
})

test('landing: a finding holds a head that carries every patch of the commit it read, and not another pull request of the same checkout', (t) => {
  const repo = mkdtempSync(join(tmpdir(), 'land-'))
  const cwd = process.cwd()
  t.after(() => { process.chdir(cwd); rmSync(repo, { recursive: true, force: true }) })
  process.chdir(repo)
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { encoding: 'utf8' }).trim()
  const commit = (file: string, text: string) => { writeFileSync(file, text); git('add', file); git('commit', '-qm', file); return git('rev-parse', 'HEAD') }
  git('init', '-q', '-b', 'main')
  commit('base', 'base\n')
  git('switch', '-qc', 'a')
  const read = commit('a', 'a\n')
  git('switch', '-q', 'main')
  const main = commit('other', 'other\n')
  git('switch', '-q', 'a')
  git('rebase', '-q', main)
  const fixed = commit('a', 'fixed\n')
  assert.equal(holdsTo(main, fixed)(read), 'holds', 'a rebased and fixed head of the same pull request')
  git('switch', '-qc', 'b', main)
  const other = commit('b', 'b\n')
  assert.equal(holdsTo(main, other)(read), 'other', 'another pull request of the checkout')
  assert.equal(holdsTo(main, other)('f'.repeat(40)), 'missing')
})

test('landing: a review home holding only talk no reviews verb opened is refused, never read as unreviewed', () => {
  const review = { checkout: 'odin-42', home: 'reviews.thread:floor:t/t/odin-42', roots: [], talk: 1, file: false }
  assert.equal(reviewedAtAll(review), true)
  assert.throws(() => reviewRefusals(review, { repo: 'r', sha: head }, { carries: () => 'same', holds: () => 'holds', within: () => 'within' }), /no reviews verb opened, and no round: .*Open a round with a note/)
})

test("landing: a head is within the change a commit names while it brings no patch beyond it, the user's hold staying on it", (t) => {
  const repo = mkdtempSync(join(tmpdir(), 'land-'))
  const cwd = process.cwd()
  t.after(() => { process.chdir(cwd); rmSync(repo, { recursive: true, force: true }) })
  process.chdir(repo)
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { encoding: 'utf8' }).trim()
  const commit = (file: string, text: string) => { writeFileSync(file, text); git('add', file); git('commit', '-qm', file); return git('rev-parse', 'HEAD') }
  git('init', '-q', '-b', 'main')
  const main = commit('base', 'base\n')
  git('switch', '-qc', 'a')
  const prHead = commit('a', 'a\n')
  const held = commit('later', 'later\n')
  assert.equal(withinTo(main, prHead)(held), 'within', 'the pull request behind the head the user held')
  assert.equal(withinTo(main, held)(held), 'within', 'the head the user held')
  const fixed = commit('fix', 'fix\n')
  assert.equal(withinTo(main, fixed)(held), 'beyond', 'new commits since the hold')
  assert.equal(withinTo(main, fixed)('f'.repeat(40)), 'missing')
  git('switch', '-q', 'main')
  commit('elsewhere', 'elsewhere\n')
  git('switch', '-q', 'a')
  git('merge', '-q', '--no-edit', 'main')
  const merged = git('rev-parse', 'HEAD')
  assert.equal(withinTo(main, merged)(merged), 'within', 'the exact head, a merge in its series')
  assert.equal(withinTo(main, merged)(prHead), 'within', 'a series a merge makes incomparable fails closed')
})
