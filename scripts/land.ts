/**
 * npm run tool:land <pr-number>  (git, authenticated gh and tower on PATH)
 *
 * On the coordinator's word, in a clean lander's worktree with npm ci installed.
 * LAND_PROJECT names the tower floor (default the-tower).
 * For a trusted tower/<checkout> branch on origin targeting main. Runs its code.
 * Checks the tower review thread, rebases detached (the author can have the branch
 * checked out), regenerates, checks, pushes with a lease, waits up to 30 minutes
 * for CI and rebase-merges the checked commit. No deploy, restart, tag or release.
 *
 * Success returns to the starting branch. Failure leaves the checkout for inspection.
 * For a conflict, resolve and git rebase --continue or git rebase --abort. To keep
 * a manual resolution, push the completed rebase with the printed lease, switch
 * back to your branch and rerun. A fresh run always starts from the remote PR.
 */
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { parseThread, resolvedIn, resolvesOf, verdictOf, type Message } from '../extensions/reviews/client/reviews.ts'
import { withoutParentSession } from '../src/shared/env.ts'
import { WORKTREE_NAME } from '../src/shared/model.ts'

const env = withoutParentSession(process.env)
function read(command: string, ...args: string[]): string {
  const result = spawnSync(command, args, { env, timeout: 60_000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 16 << 20 })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error([command, ...args].join(' '))
  return result.stdout.trimEnd()
}

function run(command: string, ...args: string[]) {
  console.log('$', command, ...args)
  const result = spawnSync(command, args, { env, stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error([command, ...args].join(' '))
}

const git = (...args: string[]) => read('git', ...args)
const sha = (ref: string) => git('rev-parse', ref)
const clean = () => {
  const status = git('status', '--porcelain')
  if (status) throw new Error('Commit or clear changes first:\n' + status)
}

type Pull = {
  state: string
  isDraft: boolean
  isCrossRepository: boolean
  baseRefName: string
  headRefName: string
  headRefOid: string
  url: string
}

const pull = (number: string): Pull =>
  JSON.parse(read('gh', 'pr', 'view', number, '--json', 'state,isDraft,isCrossRepository,baseRefName,headRefName,headRefOid,url'))

function checkoutOf(pr: Pull) {
  const checkout = pr.headRefName.slice('tower/'.length)
  if (pr.state !== 'OPEN' || pr.isDraft || pr.isCrossRepository || pr.baseRefName !== 'main' || !pr.headRefName.startsWith('tower/') || !WORKTREE_NAME.test(checkout))
    throw new Error(`${pr.url}: expected an open, ready tower/<checkout> PR from this repository into main`)
  return checkout
}

const firstLine = (m: Message) => m.body.split('\n', 1)[0]
const callsign = /^[A-Z][A-Z0-9]*-\d+$/

// History also recognizes verdicts mentioned in prose. Only a standalone verdict line can clear a review.
const verdict = (m: Message) => {
  const line = firstLine(m)
  return !m.anchors.length && callsign.test(m.author) &&
    (line === '**fix first**' || line === '**rethink**' || /^\*\*ship\*\* [a-f0-9]{40}$/.test(line))
}

export function reviewProblems(checkout: string, head: string, text: string) {
  if (text.startsWith(`No notes on checkout ${checkout} yet.`)) return []
  const thread = parseThread(text)
  if (thread.checkout !== checkout || !thread.messages.length) throw new Error(`Could not read review thread for ${checkout}`)
  const author = checkout.toUpperCase()
  const byNumber = new Map<number, Message>()
  for (const m of thread.messages) {
    if (m.n !== byNumber.size + 1 || (m.re !== undefined && !byNumber.has(m.re)) || resolvesOf(m).some(n => !byNumber.has(n)))
      throw new Error(`Invalid review sequence at n${m.n} on ${checkout}`)
    byNumber.set(m.n, m)
  }
  const resolved = resolvedIn(thread)
  const last = thread.messages.findLast(m => verdictOf(m))
  const ship = last && callsign.test(author) && last.author !== author && verdict(last) && firstLine(last) === `**ship** ${head}` ? last : undefined
  const answered = new Set<number>()
  for (const m of thread.messages) {
    if (m === ship) break
    if (m.author === author && m.re !== undefined && m.body && !resolvesOf(m).length) answered.add(m.re)
  }
  const open = thread.messages.filter(m => {
    if (resolved.has(m.n) || resolvesOf(m).length) return false
    if (ship) return m.n > ship.n || !(m.author === author || verdict(m) || answered.has(m.n))
    if (m.author !== author || verdictOf(m)) return true
    let parent = m
    while (parent.re !== undefined) {
      parent = byNumber.get(parent.re)!
      const resolution = resolved.get(parent.n)
      if (resolution !== undefined) return m.n > resolution
    }
    return true
  })
  return open.map(m => `n${m.n} ${m.author}: ${firstLine(m)}`)
}

function reviewed(checkout: string, head: string) {
  const text = read('tower', 'x', 'reviews', 'thread', checkout, '--project', process.env.LAND_PROJECT ?? 'the-tower')
  const problems = reviewProblems(checkout, head, text)
  if (problems.length) throw new Error([
    `Unresolved on ${checkout}:`, ...problems,
    ...(callsign.test(checkout.toUpperCase()) ? [
      `Resolve open notes or have a reviewer post **ship** ${head} alone on the first line after checking that commit.`,
      `Each earlier finding needs a direct --re from ${checkout.toUpperCase()} or an explicit resolution. Later notes stay open.`,
    ] : ['Resolve open notes explicitly. Only a callsign checkout identifies the author for a ship verdict.']),
  ].join('\n'))
}

const generated = ['test/served-exports.json', 'src/shared/board.schema.json']
const documents = ['docs/extending/extensions.md', 'docs/extending/library.md', 'docs/extending/library-names.md']
const marker = /^<<<<<<< /m

// A legacy minor bump can have been overtaken by another release since branching.
function migrateVersion(text: string) {
  const old = /^<<<<<<< HEAD\n(export const API_VERSION = readStamps\(API_STAMP\))\n\|{7} .*\nexport const API_VERSION = '(\d+)\.(\d+)'\n=======\nexport const API_VERSION = '(\d+)\.(\d+)'\n>>>>>>> .*$/m
  const match = old.exec(text)
  if (!match) return text
  const [, declaration, major, base, branchMajor, minor] = match
  const stamp = /^export const API_STAMP = '(\d+)\.(?:\d+|%NEXT:tower%)'$/m
  if (branchMajor !== major || stamp.exec(text)?.[1] !== major || Number(minor) <= Number(base)) return text
  return text.replace(old, declaration).replace(stamp, `export const API_STAMP = '${major}.%NEXT:tower%'`)
}

const fixtures = 'extensions/tower3d/renderer/fixtures'
const clearTableConflicts = (text: string) =>
  text.replace(/(<!-- (regions|lib-ui|names|palette|scales|character): [^\n]*-->\n)([\s\S]*?)(<!-- \/\2 -->)/g,
    (block, start, _name, table, end) => marker.test(table) && /^>>>>>>> /m.test(table) ? start + end : block)

function resolveGenerated(file: string) {
  if (generated.includes(file) || file.startsWith(fixtures + '/')) {
    // Preserve main's historical since values. served:update stamps additions from the merged sources.
    run('git', 'restore', '--ours', '--worktree', '--', file)
  } else if (file === 'src/shared/api.ts' || documents.includes(file)) {
    const text = readFileSync(file, 'utf8')
    const fixed = file === 'src/shared/api.ts' ? migrateVersion(text) : clearTableConflicts(text)
    if (fixed === text || marker.test(fixed)) return
    writeFileSync(file, fixed)
  } else return
  run('git', 'add', '--', file)
}

const conflicts = () => git('diff', '--name-only', '--diff-filter=U', '-z').split('\0').filter(Boolean)
function rebase(base: string) {
  let step = base
  while (true) {
    try {
      run('git', '-c', 'core.editor=true', '-c', 'merge.conflictStyle=diff3', '-c', 'rebase.updateRefs=false', 'rebase', step)
      return
    } catch (error) {
      const files = conflicts()
      if (!files.length) throw error
      files.forEach(resolveGenerated)
      const left = conflicts()
      if (left.length) {
        run('git', 'diff', '--cc', '--', ...left)
        throw new Error(`Rebase stopped in ${left.join(', ')}. Resolve and git rebase --continue or git rebase --abort.`)
      }
      step = '--continue'
    }
  }
}

function regenerate(base: string) {
  clean()
  run('npm', 'run', 'tool:stamps', '--', 'unstamp')
  run('npm', 'run', 'served:update')
  run('npm', 'run', 'tool:stamps', '--', 'check')
  run('npm', 'run', 'schema:board')
  run('npm', 'run', 'tower3d:fixtures')
  // Only the fixture generator creates new paths. Leave unexpected files for the clean-tree check.
  if (git('status', '--porcelain')) {
    run('git', 'add', '-u')
    run('git', 'add', '-A', '--', fixtures)
    run('git', 'commit', '-m', 'Refresh pending stamps and generated files after rebase')
  }
  run('node', '.claude/skills/kb/tool/kb.mjs', 'render')
  clean()
  run('npm', 'run', 'tool:stamps', '--', 'added', base)
  run('npm', 'run', 'check')
  clean()
}

type Check = { name: string; workflowName: string; detailsUrl: string | null }
const ciRuns = (checks: Check[]) => checks.flatMap(c => {
  const id = c.workflowName === 'ci' && c.name === 'check' && c.detailsUrl?.match(/\/actions\/runs\/(\d+)/)?.[1]
  return id ? [id] : []
}).sort((a, b) => Number(b) - Number(a))

async function waitForCI(number: string, previous: string, head: string) {
  const until = Date.now() + 30 * 60_000
  console.log(`Waiting for ci on ${head}`)
  let seen = false
  while (Date.now() < until) {
    const pr: { headRefOid: string; statusCheckRollup: Check[] } = JSON.parse(read('gh', 'pr', 'view', number, '--json', 'headRefOid,statusCheckRollup'))
    if (pr.headRefOid === head) seen = true
    else if (seen || pr.headRefOid !== previous) throw new Error('PR head changed during CI')
    if (seen) {
      for (const id of ciRuns(pr.statusCheckRollup)) {
        const run = JSON.parse(read('gh', 'run', 'view', id, '--json', 'status,conclusion,headSha,event,url'))
        if (run.headSha !== head || run.event !== 'pull_request') continue
        if (run.status !== 'completed') break
        if (run.conclusion !== 'success') throw new Error(`CI ${run.conclusion}: ${run.url}`)
        return
      }
    }
    await sleep(15_000)
  }
  throw new Error(`Timed out waiting for ci on ${head}`)
}

async function land(number: string) {
  if (!/^[1-9]\d*$/.test(number) || process.argv.length !== 3) throw new Error('usage: npm run tool:land <pr-number>')
  const start = git('branch', '--show-current')
  if (!start) throw new Error('Detached HEAD. Inspect git status, finish or abort any rebase, save changes and git switch <your-branch> before retrying.')
  clean()
  const pr = pull(number)
  const checkout = checkoutOf(pr)
  reviewed(checkout, pr.headRefOid)
  const ref = 'refs/heads/' + pr.headRefName
  run('git', 'fetch', 'origin', 'main', pr.headRefName)
  const base = sha('origin/main')
  if (sha('origin/' + pr.headRefName) !== pr.headRefOid) throw new Error('PR changed during fetch')
  const push = ['push', `--force-with-lease=${ref}:${pr.headRefOid}`, 'origin', 'HEAD:' + ref]
  console.log('After resolving and checking manually: git', ...push)
  run('git', 'switch', '--detach', pr.headRefOid)
  let progress = 'No push attempted.'
  try {
    rebase(base)
    regenerate(base)
    const head = sha('HEAD')
    // The lease still names the original PR head. After pushing, only a verdict on the new head counts.
    reviewed(checkout, pr.headRefOid)
    progress = 'Push attempted. Verify the remote ref before retrying.'
    run('git', ...push)
    progress = `Pushed ${head} to origin/${pr.headRefName}.`
    await waitForCI(number, pr.headRefOid, head)
    const latest = pull(number)
    if (checkoutOf(latest) !== checkout || latest.headRefOid !== head) throw new Error('PR changed before merge')
    run('git', 'fetch', 'origin', 'main')
    if (sha('origin/main') !== base) throw new Error('main advanced during landing. Switch back and rerun.')
    reviewed(checkout, latest.headRefOid)
    run('gh', 'pr', 'merge', number, '--rebase', '--match-head-commit', head)
    if (pull(number).state !== 'MERGED') throw new Error(`${pr.url} did not report MERGED`)
    console.log('Merged', pr.url)
    run('git', 'switch', start)
  } catch (error) {
    console.error(`${progress} Inspect git status, finish or abort any rebase, save changes and git switch ${start} before retrying.`)
    throw error
  }
}

if (import.meta.main) land(process.argv[2]).catch(error => {
  console.error('tool:land stopped:', error.message)
  process.exitCode = 1
})
