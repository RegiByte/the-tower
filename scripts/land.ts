/**
 * npm run tool:land <pr-number>  (git, authenticated gh and tower on PATH)
 *
 * On the coordinator's word, in a clean lander's worktree with npm ci installed.
 * LAND_PROJECT names the tower floor (default the-tower).
 * For a trusted tower/<checkout> branch on origin targeting main, or tower/<checkout>-<topic>
 * for one of several PRs from a checkout, read on that checkout's thread. Runs its code.
 * Checks the checkout's review round, read as JSON, by the reviews extension's landing rule
 * (`landingProblems` in its `client/rounds.ts`), which this project adopts as its policy,
 * before and after the rebase. Rebases detached
 * (the author can have the branch checked out), regenerates (the kb's front matter layout
 * included), checks, pushes with a lease, waits up to 30 minutes for CI and rebase-merges
 * the checked commit. No deploy, restart, tag or release.
 *
 * Success returns to the starting branch. Failure leaves the checkout for inspection.
 * For a conflict, resolve and git rebase --continue or git rebase --abort. To keep
 * a manual resolution, push the completed rebase with the printed lease, switch
 * back to your branch and rerun. A fresh run always starts from the remote PR.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import type { Carries } from '../extensions/reviews/client/reviews.ts'
import { landingProblems as roundLandingProblems, landingProblemText as roundProblemText, type Head, type Holds, type Judge, type Within } from '../extensions/reviews/client/rounds.ts'
import type { Review } from '../extensions/reviews/round-reads.ts'
import { withoutParentSession } from '../src/shared/env.ts'
import { WORKTREE_NAME } from '../src/shared/model.ts'
import { repoName } from '../src/shared/repos.ts'
import { tagOf } from '../src/shared/tags.ts'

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

export type Pull = {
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

export function branchOf(pr: Pull) {
  const name = pr.headRefName.slice('tower/'.length)
  if (pr.state !== 'OPEN' || pr.isDraft || pr.isCrossRepository || pr.baseRefName !== 'main' || !pr.headRefName.startsWith('tower/') || !WORKTREE_NAME.test(name))
    throw new Error(`${pr.url}: expected an open, ready tower/<checkout> or tower/<checkout>-<topic> PR from this repository into main`)
  return name
}

/** The checkouts a branch name can belong to: the whole name, then each shorter name it extends as `<checkout>-<topic>`. */
export const checkoutsOfBranch = (name: string) =>
  name.split('-').map((_, i, parts) => parts.slice(0, parts.length - i).join('-')).filter(c => WORKTREE_NAME.test(c))

const callsignTopic = /^[a-z][a-z0-9]*-\d+-./

/**
 * A checkout that opens several PRs names each branch `<checkout>-<topic>`, all on its one thread. `threaded`: those of
 * `checkoutsOfBranch(branch)` whose thread has notes. A thread-less branch shaped `<callsign>-<topic>` is refused, so a
 * name that only looks like a callsign's never lands unreviewed.
 */
export function checkoutOf(branch: string, threaded: string[]) {
  if (threaded.includes(branch)) return branch
  if (threaded.length > 1)
    throw new Error(`Branch tower/${branch} could belong to the review threads of ${threaded.join(', ')}. Rename it tower/<checkout> or tower/<checkout>-<topic> after the checkout that wrote it.`)
  if (threaded.length) return threaded[0]
  if (callsignTopic.test(branch))
    throw new Error(`Branch tower/${branch} has no review thread under ${checkoutsOfBranch(branch).join(' or ')}. Have the checkout that wrote it note on its thread, or name the branch tower/<checkout>.`)
  return branch
}

const project = () => process.env.LAND_PROJECT ?? 'the-tower'


const reviewOf = (checkout: string): Review => JSON.parse(read('tower', 'x', 'reviews', 'round', checkout, '--project', project()))

/** Whether anyone wrote on a checkout's review: a round at its home, or a thread file. */
export const reviewedAtAll = (review: Review) => review.roots.length > 0 || review.file || (review.talk ?? 0) > 0

/** The repo of the checkout this runs in, as reviews name repos: its main checkout's folder. */
const thisRepo = () => repoName(git('rev-parse', '--show-toplevel'))

/**
 * Why `head` doesn't land yet on the checkout's review, each problem in words: on its current round, the reviews
 * extension's landing rule for this repo's head. None for a checkout nobody wrote on. Refused, as work whose review
 * can't be told: a checkout whose home holds rounds but none since its branch was created, and one whose only review is
 * a thread file from before rounds, whose verdicts no landing reads.
 */
export function reviewRefusals(review: Review, head: Head, judge: Judge): string[] {
  if (review.current) return roundLandingProblems({ root: review.current.root, messages: review.current.messages }, review.current.side.map(s => s.w), head, judge).map(roundProblemText)
  if (review.roots.length)
    throw new Error(`The review home of ${review.checkout} holds rounds (${review.roots.map(r => `m${r.m} by ${r.by}`).join(', ')}), but none since its branch was created${review.start === undefined ? '' : ` at ${new Date(review.start).toISOString()}`}: they are an earlier generation's, so this work is unreviewed or its notes can't be told apart. Write a note to open this generation's round (\`tower x reviews note --on ${review.checkout}\`), then review it.`)
  if (review.talk)
    throw new Error(`The review home of ${review.checkout} holds ${review.talk} thread${review.talk === 1 ? '' : 's'} no reviews verb opened, and no round: talk there is no review, so this work's can't be told. Open a round with a note (\`tower x reviews note --on ${review.checkout}\`), then have a reviewer ship the head.`)
  if (review.file)
    throw new Error(`The review of ${review.checkout} is a thread file from before review rounds (${tagOf(`${review.checkout}.md`)}), which no landing reads: open a round, have the head shipped. Its first note sources the old file: \`tower x reviews note --on ${review.checkout} --body "Continues the review in ${tagOf(`${review.checkout}.md`)}"\`, then a reviewer outside the author's side checks the head and writes \`tower x reviews verdict ship <full SHA>\`.`)
  return []
}

function reviewed(checkout: string, head: string, judge: Judge) {
  const refusals = reviewRefusals(reviewOf(checkout), { repo: thisRepo(), sha: head }, judge)
  if (refusals.length) throw new Error([`The review on ${checkout} does not take ${head} yet:`, ...refusals].join('\n'))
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

const reviewedLine = /^ {2}"reviewed": "\d{4}-\d{2}-\d{2}",?$/
const stampLine = /^export const API_STAMP = '(\d+)\.[^']*'$/

/**
 * The lines of a file that record bookkeeping rather than change, each test given a line and its number on its side:
 * a kb entity's `reviewed` date, which the kb lays out as the third line, the first key of its front matter, and the
 * API's `API_STAMP`, which every pull request that adds to the API stamps pending and a release numbers, while its
 * major is a decision a reviewer reads: stamp lines count as bookkeeping only when every one the file changes keeps
 * the same major.
 */
const bookkeeping: [RegExp, (file: string[]) => (line: string, at: number) => boolean][] = [
  [/^diff --git a\/kb\/entities\/\S+\.md b\/kb\/entities\/\S+\.md$/, () => (line, at) => at === 3 && reviewedLine.test(line)],
  [/^diff --git a\/src\/shared\/api\.ts b\/src\/shared\/api\.ts$/, file => {
    const majors = new Set(file.flatMap(line => /^[+-]/.test(line) ? stampLine.exec(line.slice(1))?.[1] ?? [] : []))
    return line => majors.size === 1 && stampLine.test(line)
  }],
]

// Context around a bookkeeping line differs once main holds it, so such a file's changed lines are compared alone, as
// one hunk.
function fileWithoutBookkeeping(file: string[]) {
  const skips = bookkeeping.find(([header]) => header.test(file[0]))?.[1](file)
  if (!skips) return file
  const start = file.findIndex(line => line.startsWith('@@ '))
  if (start < 0) return file
  const changed: string[] = []
  let oldLine = 0
  let newLine = 0
  let kept = false
  for (const line of file.slice(start)) {
    const sign = line[0]
    if (sign === '@') {
      const [, oldStart, newStart] = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line)!
      oldLine = Number(oldStart)
      newLine = Number(newStart)
      kept = false
    } else if (sign === '\\') {
      if (kept) changed.push(line)
    } else {
      const skipped = skips(line.slice(1), sign === '+' ? newLine : oldLine)
      kept = (sign === '+' || sign === '-') && !skipped
      if (kept) changed.push(line)
      if (sign !== '+') oldLine++
      if (sign !== '-') newLine++
    }
  }
  if (!changed.length) return []
  const count = (side: string) => changed.filter(line => line[0] === side).length
  return [...file.slice(0, start), `@@ -1,${count('-')} +1,${count('+')} @@`, ...changed]
}

/**
 * A commit's patch as `git log -p` prints it, without the changes to bookkeeping lines (kb entities' `reviewed` dates,
 * `API_STAMP`). A rebase drops those main already holds, or rewrites the side main moved (a release numbering the
 * stamp), and they say only when an entity was last checked or that the API grows, which `tool:stamps` checks, so they
 * never make a change of their own. A patch left with nothing else is empty.
 */
export function withoutBookkeeping(patch: string) {
  const files: string[][] = [[]]
  for (const line of patch.replace(/\n$/, '').split('\n')) line.startsWith('diff --git ') ? files.push([line]) : files.at(-1)!.push(line)
  return files.flatMap((file, i) => i ? fileWithoutBookkeeping(file) : file).join('\n') + (patch.endsWith('\n') ? '\n' : '')
}

// A merge or empty commit has no patch ID. Require a one-to-one match in commit order, leaving out a commit whose
// only change is to bookkeeping lines.
function patchIds(commits: string[]) {
  if (!commits.length) return []
  const options = { env, timeout: 60_000, maxBuffer: 64 << 20 }
  const log = execFileSync('git', ['log', '--no-walk=unsorted', '--format=commit %H', '--no-color', '--binary', '--no-ext-diff', '--no-textconv', '--no-renames', '--diff-merges=off', '-p', ...commits], options).toString('latin1')
  const sections = log.split(/^(?=commit [0-9a-f]{40}$)/m).map(text => ({ commit: text.slice('commit '.length, text.indexOf('\n')), text, patch: withoutBookkeeping(text) }))
  const kept = sections.filter(s => !/^diff --git /m.test(s.text) || /^diff --git /m.test(s.patch))
  const input = Buffer.from(kept.map(s => s.patch).join(''), 'latin1')
  const patches = execFileSync('git', ['patch-id', '--verbatim'], { ...options, input, encoding: 'utf8' }).trim().split('\n').filter(Boolean).map(line => line.split(' '))
  const ids = kept.map(s => s.commit)
  if (sections.length !== commits.length || patches.length !== ids.length || patches.some(([, commit], i) => commit !== ids[i])) return undefined
  return patches.map(([id]) => id)
}

/**
 * This project's notion of one change: the same ordered patches of the commit's own, those since its merge-base with
 * `base` that `base` doesn't already hold (as a rebase onto it drops them). A verdict on one head carries to every head
 * holding the same patches of its own, whoever rebased it, so a pull request stacked on another keeps its verdict once
 * the one below lands. Patches are compared without bookkeeping lines (`withoutBookkeeping`), so a rebase onto a
 * main that already holds some of them keeps the verdict.
 */
export function carriesTo(base: string, head: string): Carries {
  const target = seriesOf(base, head)?.join(' ')
  return commit => !inRepo(commit) ? 'missing' : target !== undefined && seriesOf(base, commit)?.join(' ') === target ? 'same' : 'changed'
}

/** A commit's own patches, in order, as `carriesTo` compares them; `undefined` for a merge or an empty commit among them. */
const seriesOf = (base: string, commit: string) => patchIds(git('rev-list', '--cherry-pick', '--right-only', `${base}...${commit}`).split('\n').filter(Boolean))

const inRepo = (commit: string) => spawnSync('git', ['cat-file', '-e', `${commit}^{commit}`], { env, stdio: 'ignore' }).status === 0

/**
 * Whether `head` holds the change a commit names, on this project's notion of one change: every patch of the commit's
 * own since its merge-base with `base` is among `head`'s, compared as `carriesTo` compares them. What a finding written
 * against that commit holds back: a pull request of the same checkout whose head lacks those patches isn't held by it.
 */
export function holdsTo(base: string, head: string): Holds {
  const target = new Set(seriesOf(base, head) ?? [])
  return commit => !inRepo(commit) ? 'missing' : (seriesOf(base, commit) ?? [undefined]).every(id => id !== undefined && target.has(id)) ? 'holds' : 'other'
}

/**
 * Whether `head` is within the change a commit names: every patch of `head`'s own is among that commit's own, compared
 * as `carriesTo` compares them. What keeps the user's hold on a head that brings no new work since the one it held.
 * The head itself, and a series a merge or an empty commit makes incomparable, are within: only a patch the held change
 * provably lacks is new work.
 */
export function withinTo(base: string, head: string): Within {
  const own = seriesOf(base, head)
  return commit => {
    if (!inRepo(commit)) return 'missing'
    const held = commit === head ? undefined : seriesOf(base, commit)
    if (own === undefined || held === undefined) return 'within'
    const ids = new Set(held)
    return own.every(id => ids.has(id)) ? 'within' : 'beyond'
  }
}

/** What the landing rule asks git of `head`, landing on `base`. */
export const judgeOf = (base: string, head: string): Judge => ({ carries: carriesTo(base, head), holds: holdsTo(base, head), within: withinTo(base, head) })

function regenerate(base: string) {
  clean()
  run('npm', 'run', 'tool:stamps', '--', 'unstamp')
  run('npm', 'run', 'served:update')
  run('npm', 'run', 'tool:stamps', '--', 'check')
  run('npm', 'run', 'schema:board')
  run('npm', 'run', 'tower3d:fixtures')
  run('node', '.claude/skills/kb/tool/kb.mjs', 'format')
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
  const branch = branchOf(pr)
  const checkout = checkoutOf(branch, checkoutsOfBranch(branch).filter(c => reviewedAtAll(reviewOf(c))))
  const ref = 'refs/heads/' + pr.headRefName
  run('git', 'fetch', 'origin', 'main', pr.headRefName)
  const base = sha('origin/main')
  if (sha('origin/' + pr.headRefName) !== pr.headRefOid) throw new Error('PR changed during fetch')
  reviewed(checkout, pr.headRefOid, judgeOf(base, pr.headRefOid))
  const push = ['push', `--force-with-lease=${ref}:${pr.headRefOid}`, 'origin', 'HEAD:' + ref]
  console.log('After resolving and checking manually: git', ...push)
  run('git', 'switch', '--detach', pr.headRefOid)
  let progress = 'No push attempted.'
  try {
    rebase(base)
    regenerate(base)
    const head = sha('HEAD')
    const beforePush = reviewOf(checkout)
    const refused = reviewRefusals(beforePush, { repo: thisRepo(), sha: pr.headRefOid }, judgeOf(base, pr.headRefOid))
    if (refused.length) throw new Error([`The review on ${checkout} does not take ${pr.headRefOid} yet:`, ...refused].join('\n'))
    // A resolved conflict or a regeneration commit changes the patches, so the pushed head needs a verdict of its own.
    const judge = judgeOf(base, head)
    const pending = reviewRefusals(beforePush, { repo: thisRepo(), sha: head }, judge)
    if (pending.length)
      console.log([`Before merge, the review must take the pushed head ${head}:`, ...pending].join('\n'))
    progress = 'Push attempted. Verify the remote ref before retrying.'
    run('git', ...push)
    progress = `Pushed ${head} to origin/${pr.headRefName}.`
    await waitForCI(number, pr.headRefOid, head)
    const latest = pull(number)
    if (branchOf(latest) !== branch || latest.headRefOid !== head) throw new Error('PR changed before merge')
    run('git', 'fetch', 'origin', 'main')
    if (sha('origin/main') !== base) throw new Error('main advanced during landing. Switch back and rerun.')
    reviewed(checkout, head, judge)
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
