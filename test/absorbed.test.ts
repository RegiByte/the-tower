import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { discardable, pruneWorktree, readRepo, removeWorktree, tidyable } from '../src/worktrees.ts'
import { scratchDir } from './scratch.ts'

/** The reads keep copies of each checkout's index in the system root's cache: a throwaway one, never the user's. */
process.env.TOWER_CONFIG = path.join(scratchDir('tower-absorbed-system-'), 'config.json')

const IDENTITY = { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }

test('a kept branch is absorbed only when its every commit landed on its base as an equal patch', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'tower-absorbed-'))
  const git = (...args: string[]) => execFileSync('git', ['-C', dir, ...args], { env: { ...process.env, ...IDENTITY }, stdio: 'pipe' }).toString()
  const write = (file: string, text: string) => writeFileSync(path.join(dir, file), text)
  const commit = (message: string) => git('commit', '-qam', message)
  try {
    git('init', '-q', '-b', 'main')
    write('f', 'a\nb\nc\n')
    git('add', 'f')
    commit('init')

    git('checkout', '-qb', 'copied')
    write('f', 'a\nB1\nc\n')
    commit('b to B1')
    git('checkout', '-q', 'main')
    write('e', 'e\n')
    git('add', 'e')
    commit('elsewhere')
    git('cherry-pick', 'copied')
    write('f', 'a\nB2\nc\n')
    commit('B1 to B2')

    git('checkout', '-qb', 'resolved', 'main~3')
    write('f', 'A-branch\nb\nc\n')
    commit('a on the branch')
    git('checkout', '-q', 'main')
    write('f', 'A-main\nB2\nc\n')
    commit('a on main')
    assert.throws(() => git('cherry-pick', 'resolved'))
    write('f', 'A-both\nB2\nc\n')
    git('add', 'f')
    git('-c', 'core.editor=true', 'cherry-pick', '--continue')
    write('f', 'A-again\nB2\nc\n')
    commit('a edited again')

    git('checkout', '-qb', 'unlanded', 'main')
    write('g', 'work\n')
    git('add', 'g')
    commit('real work')

    git('checkout', '-qb', 'merged', 'main~3')
    write('h', 'h\n')
    git('add', 'h')
    commit('h')
    git('checkout', '-q', 'main')
    git('cherry-pick', 'merged')
    git('checkout', '-q', 'merged')
    git('merge', '-q', '--no-commit', 'main~1')
    write('f', 'resolution with work of its own\n')
    git('add', 'f')
    commit('merge from main, with work of its own')

    git('checkout', '-q', 'main')
    for (const branch of ['copied', 'resolved', 'unlanded', 'merged']) git('config', `branch.${branch}.towerbase`, 'main')

    const read = await readRepo(dir)
    assert.ok(read.git)
    assert.deepEqual(
      Object.fromEntries(read.kept.map((k) => [k.branch, k.absorbed])),
      { copied: true, resolved: false, unlanded: false, merged: false },
    )
    assert.deepEqual(
      Object.fromEntries(read.kept.map((k) => [k.branch, k.carried])),
      { copied: undefined, resolved: { commits: 1, edited: 1 }, unlanded: undefined, merged: undefined },
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("a stacked branch is absorbed once its every patch is in origin's default, though its base still stands on origin", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'tower-stacked-'))
  const git = (...args: string[]) => execFileSync('git', ['-C', dir, ...args], { env: { ...process.env, ...IDENTITY }, stdio: 'pipe' }).toString()
  const commit = (file: string) => {
    writeFileSync(path.join(dir, file), `${file}\n`)
    git('add', file)
    git('commit', '-qm', file)
  }
  try {
    git('init', '-q', '-b', 'main')
    commit('init')
    git('checkout', '-qb', 'tower/first')
    commit('first')
    git('update-ref', 'refs/remotes/origin/tower/first', 'tower/first')
    git('checkout', '-qb', 'tower/second')
    commit('second')
    git('checkout', '-qb', 'tower/third', 'tower/first')
    commit('third')
    git('checkout', '-q', 'main')
    git('cherry-pick', 'tower/first', 'tower/second')
    git('update-ref', 'refs/remotes/origin/main', 'main')
    git('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main')
    for (const branch of ['tower/second', 'tower/third']) git('config', `branch.${branch}.towerbase`, 'origin/tower/first')

    const read = await readRepo(dir)
    assert.ok(read.git)
    assert.deepEqual(
      Object.fromEntries(read.kept.map((k) => [k.branch, [k.against, k.absorbed, k.into]])),
      { 'tower/second': ['origin/tower/first', true, 'origin/main'], 'tower/third': ['origin/tower/first', false, undefined] },
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a branch is carried when its commits landed edited, never when amended on the branch after they landed', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'tower-carried-'))
  let clock = 1_800_000_000
  const at = () => `@${clock++} +0000`
  const git = (...args: string[]) => {
    const now = at()
    return execFileSync('git', ['-C', dir, ...args], { env: { ...process.env, ...IDENTITY, GIT_AUTHOR_DATE: now, GIT_COMMITTER_DATE: now }, stdio: 'pipe' }).toString()
  }
  const lander = (...args: string[]) => execFileSync('git', ['-C', dir, ...args], { env: { ...process.env, ...IDENTITY, GIT_COMMITTER_DATE: at() }, stdio: 'pipe' }).toString()
  const write = (file: string, text: string) => writeFileSync(path.join(dir, file), text)
  try {
    git('init', '-q', '-b', 'main')
    write('f', 'a\n')
    git('add', 'f')
    git('commit', '-qm', 'init')

    git('checkout', '-qb', 'edited')
    write('g', 'one\n')
    git('add', 'g')
    git('commit', '-qm', 'g')
    write('h', 'two\n')
    git('add', 'h')
    git('commit', '-qm', 'h')
    git('checkout', '-q', 'main')
    lander('cherry-pick', 'edited~1')
    lander('cherry-pick', 'edited')
    write('h', 'two, as landed\n')
    lander('commit', '-qa', '--amend', '--no-edit')

    git('checkout', '-qb', 'amended', 'main~2')
    write('k', 'first\n')
    git('add', 'k')
    git('commit', '-qm', 'k')
    git('checkout', '-q', 'main')
    lander('cherry-pick', 'amended')
    write('k', 'first, as landed\n')
    lander('commit', '-qa', '--amend', '--no-edit')
    git('checkout', '-q', 'amended')
    write('k', 'second\n')
    lander('commit', '-qa', '--amend', '--no-edit')

    git('checkout', '-q', 'main')
    for (const branch of ['edited', 'amended']) git('config', `branch.${branch}.towerbase`, 'main')
    const read = await readRepo(dir)
    assert.ok(read.git)
    assert.deepEqual(
      Object.fromEntries(read.kept.map((k) => [k.branch, [k.absorbed, k.carried]])),
      { edited: [false, { commits: 2, edited: 1 }], amended: [false, undefined] },
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("a new file reads uncommitted whatever the user's status.showUntrackedFiles", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'tower-untracked-'))
  const git = (...args: string[]) => execFileSync('git', ['-C', dir, ...args], { env: { ...process.env, ...IDENTITY }, stdio: 'pipe' }).toString()
  try {
    git('init', '-q', '-b', 'main')
    git('commit', '-q', '--allow-empty', '-m', 'init')
    git('worktree', 'add', '-q', '-b', 'tower/x', '.worktrees/x')
    git('config', 'status.showUntrackedFiles', 'no')
    writeFileSync(path.join(dir, '.worktrees/x/new'), 'work\n')
    const read = await readRepo(dir)
    assert.ok(read.git)
    assert.equal(read.trees.find((t) => t.name === 'x')!.risk[0], '?? new')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("a worktree whose index is corrupt reads unread, its neighbour still reads, no verb takes it, and it reads again once repaired", async () => {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), 'tower-unread-')))
  const git = (...args: string[]) => execFileSync('git', ['-C', dir, ...args], { env: { ...process.env, ...IDENTITY }, stdio: 'pipe' }).toString()
  const treeOf = async (name: string) => {
    const read = await readRepo(dir)
    assert.ok(read.git)
    return read.trees.find((t) => t.name === name)!
  }
  const project = { name: 'lab', hub: dir, repos: [] }
  const refused = { code: 'refused', message: /can't be read/ }
  try {
    git('init', '-q', '-b', 'main')
    git('commit', '-q', '--allow-empty', '-m', 'init')
    git('worktree', 'add', '-q', '-b', 'tower/bad', '.worktrees/bad')
    git('worktree', 'add', '-q', '-b', 'tower/good', '.worktrees/good')
    writeFileSync(path.join(dir, '.worktrees/bad/precious'), 'work\n')
    writeFileSync(path.join(dir, '.worktrees/good/new'), 'work\n')
    const index = path.join(dir, '.git/worktrees/bad/index')
    const intact = readFileSync(index)
    writeFileSync(index, 'garbage\n')

    const bad = await treeOf('bad')
    assert.match((bad as { unread: string }).unread, /index file/)
    assert.equal('dirty' in bad, false)
    assert.equal((await treeOf('good')).risk[0], '?? new')

    await assert.rejects(removeWorktree(project, 'lab', 'bad', []), refused)
    await assert.rejects(discardable(project, 'lab', 'bad', [], [{ dir, head: bad.head!, dirty: 1 }]), refused)
    await assert.rejects(tidyable(project, 'lab', [], { worktrees: ['bad'], branches: [] }), { code: 'refused', message: /worktree bad/ })

    writeFileSync(index, intact)
    assert.equal((await treeOf('bad')).risk[0], '?? precious')

    const link = path.join(dir, '.worktrees/bad/.git')
    const gitdir = readFileSync(link)
    rmSync(link)
    const unlinked = await treeOf('bad')
    assert.match((unlinked as { unread: string }).unread, /prunable though its folder is here/)
    assert.equal(unlinked.present, true)
    await assert.rejects(removeWorktree(project, 'lab', 'bad', []), refused)
    await assert.rejects(pruneWorktree(project, 'lab', 'bad', []), refused)
    writeFileSync(link, gitdir)
    assert.equal((await treeOf('bad')).risk[0], '?? precious')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
