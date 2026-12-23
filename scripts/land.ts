/**
 * npm run tool:land <pr-number>  (git, authenticated gh and tower on PATH)
 *
 * On the coordinator's word, in a clean lander's worktree with npm ci installed.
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
import { parseThread, resolvedIn, resolvesOf, verdictOf } from '../extensions/reviews/client/reviews.ts'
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

function reviewProblems(checkout: string, text: string) {
  if (text.startsWith(`No notes on checkout ${checkout} yet.`)) return []
  const thread = parseThread(text)
  if (thread.checkout !== checkout || !thread.messages.length) throw new Error(`Could not read review thread for ${checkout}`)
  const resolved = resolvedIn(thread)
  const last = thread.messages.findLast(m => verdictOf(m))
  const ship = last && verdictOf(last) === 'ship' ? last : undefined
  const open = thread.messages.filter(m => m !== ship && !resolved.has(m.n) && !resolvesOf(m).length)
  return open.map(m => `n${m.n} ${m.author}: ${m.body.split('\n')[0]}`)
}

function reviewed(checkout: string) {
  const text = read('tower', 'x', 'reviews', 'thread', checkout, '--project', 'the-tower')
  const problems = reviewProblems(checkout, text)
  if (problems.length) throw new Error(`Unresolved on ${checkout}:\n` + problems.join('\n'))
}

const generated = ['test/served-exports.json', 'src/shared/board.schema.json']
const documents = ['docs/extending/extensions.md', 'docs/extending/library.md', 'docs/extending/library-names.md']
const marker = /^<<<<<<< /m

/** The old version declaration became a read of a separate stamp. Carry the
 * branch's literal there so unstamp can compare it with the release record. */
function migrateVersion(text: string) {
  const old = /^<<<<<<< HEAD\n(export const API_VERSION = readStamps\(API_STAMP\))\n\|{7} .*\nexport const API_VERSION = '\d+\.\d+'\n=======\nexport const API_VERSION = '(\d+)\.(\d+)'\n>>>>>>> .*$/m
  const match = old.exec(text)
  if (!match) return text
  const stamp = new RegExp(`^export const API_STAMP = '${match[2]}\\.(\\d+|%NEXT:tower%)'$`, 'm')
  const current = stamp.exec(text)
  if (!current || Number(current[1]) >= Number(match[3])) return text
  return text.replace(old, '$1').replace(stamp, `export const API_STAMP = '${match[2]}.${match[3]}'`)
}

function resolveGenerated(file: string) {
  if (generated.includes(file)) {
    // Preserve main's historical since values. served:update stamps additions from the merged sources.
    run('git', 'restore', '--ours', '--worktree', '--', file)
  } else if (file === 'src/shared/api.ts' || documents.includes(file)) {
    const text = readFileSync(file, 'utf8')
    const fixed = file === 'src/shared/api.ts' ? migrateVersion(text) :
      text.replace(/(<!-- (regions|lib-ui|names|palette|scales|character): [^\n]*-->\n)([\s\S]*?)(<!-- \/\2 -->)/g,
        (block, start, _name, table, end) => marker.test(table) && /^>>>>>>> /m.test(table) ? start + end : block)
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
  const stamps = git('diff', '--name-only', '-z').split('\0').filter(Boolean)
  run('npm', 'run', 'served:update')
  run('npm', 'run', 'tool:stamps', '--', 'check')
  run('npm', 'run', 'schema:board')
  run('node', '.claude/skills/kb/tool/kb.mjs', 'render')
  run('git', 'add', '-u', '--', ...stamps, ...generated, ...documents)
  if (git('diff', '--cached', '--name-only')) run('git', 'commit', '-m', 'Refresh pending stamps, served contracts and board schema after rebase')
  clean()
  run('npm', 'run', 'tool:stamps', '--', 'added', base)
  run('npm', 'run', 'check')
  clean()
}

type Check = { name: string; workflowName: string; detailsUrl: string }
async function waitForCI(number: string, head: string) {
  const until = Date.now() + 30 * 60_000
  console.log(`Waiting for ci on ${head}`)
  while (Date.now() < until) {
    const pr: { headRefOid: string; statusCheckRollup: Check[] } = JSON.parse(read('gh', 'pr', 'view', number, '--json', 'headRefOid,statusCheckRollup'))
    if (pr.headRefOid !== head) throw new Error('PR head changed during CI')
    const check = pr.statusCheckRollup.find(c => c.workflowName === 'ci' && c.name === 'check')
    const id = check?.detailsUrl.match(/\/actions\/runs\/(\d+)/)?.[1]
    if (id) {
      const run = JSON.parse(read('gh', 'run', 'view', id, '--json', 'status,conclusion,headSha,event,url'))
      if (run.headSha === head && run.event === 'pull_request' && run.status === 'completed') {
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
  clean()
  const start = git('symbolic-ref', '--short', 'HEAD')
  const pr = pull(number)
  const checkout = checkoutOf(pr)
  reviewed(checkout)
  const ref = 'refs/heads/' + pr.headRefName
  run('git', 'fetch', 'origin', 'main', pr.headRefName)
  const base = sha('origin/main')
  if (sha('origin/' + pr.headRefName) !== pr.headRefOid) throw new Error('PR changed during fetch')
  const push = ['push', `--force-with-lease=${ref}:${pr.headRefOid}`, 'origin', 'HEAD:' + ref]
  console.log('After resolving and checking manually: git', ...push)
  run('git', 'switch', '--detach', pr.headRefOid)
  rebase(base)
  regenerate(base)
  const head = sha('HEAD')
  reviewed(checkout)
  run('git', ...push)
  await waitForCI(number, head)
  const latest = pull(number)
  if (checkoutOf(latest) !== checkout || latest.headRefOid !== head) throw new Error('PR changed before merge')
  run('git', 'fetch', 'origin', 'main')
  if (sha('origin/main') !== base) throw new Error('main advanced during landing. Switch back and rerun.')
  reviewed(checkout)
  run('gh', 'pr', 'merge', number, '--rebase', '--match-head-commit', head)
  if (pull(number).state !== 'MERGED') throw new Error(`${pr.url} did not report MERGED`)
  console.log('Merged', pr.url)
  run('git', 'switch', start)
}

land(process.argv[2]).catch(error => {
  console.error('tool:land stopped:', error.message)
  process.exitCode = 1
})
