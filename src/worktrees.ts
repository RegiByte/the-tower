/**
 * The tower's worktrees, through git: reading them, cutting a name's worktree in every repo of a project, restoring a
 * lost one or a gone one under its old name, removing what would lose nothing or landed edited, and discarding what never landed. Git is the only store; what its output means is decided in
 * `src/bridge/worktrees.ts`.
 *
 * Every verb fetches first and re-checks what it was offered on: the board shows a change a second or so after it
 * settles (one the OS never reported, at a safety round), and its remote refs as old as the last fetch. Verbs at once
 * in a repo share its fetch (`fetchOrigin`). Only `discard` throws work away, as
 * shown and once its tips are noted: removal runs without `--force`, a branch is deleted only when it is absorbed into
 * its base or origin's default, or carried into its base, and a branch is rolled back only when it was cut in the same request. A branch is deleted
 * only while it is still at the commit the read judged; one that moved is kept and named in the verb's `kept`.
 */
import { createHash } from 'node:crypto'
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  carriedOf,
  copiesOf,
  floorBranches,
  floorWorktrees,
  isUnread,
  parseTowerRecords,
  parseWorktreeList,
  restoreOf,
  towerTreeName,
  wasRead,
  type BranchRead,
  type Exposure,
  type Mark,
  type FloorBranch,
  type FloorWorktree,
  type GitWorktree,
  type LandingRead,
  type MainRead,
  type Occupant,
  type ReadTree,
  type RepoRead,
  type CheckoutTip,
  type RefsRead,
  type TowerRecord,
  type TreeRead,
  type WorktreeState,
} from './bridge/worktrees.ts'
import { changedSince, sinceOf, type Git } from './changed-files.ts'
import { git, gitWith, GitTimeout, run, wholeTree } from './git.ts'
import { copyIndex, sweepIndexes, throughCopy } from './private-index.ts'
import { serial } from './queue.ts'
import type { RepoLayout, Stale } from './bridge/repo-changes.ts'
import type { ErrorCode } from './shared/api.ts'
import { worktreeBrief, type Restored, type WorktreeBrief } from './shared/launch.ts'
import { keepNewest } from './shared/newest.ts'
import { checkoutDirs, MAIN_CHECKOUT, projectDirs, worktreeName, worktreePath, WORKTREES_DIR, type Project } from './shared/model.ts'

/** A fetch longer than this counts as offline: a base must be fresh. */
const FETCH_TIMEOUT_MS = 10_000
/** Files and commits named per repo when work is at risk. */
const RISK_LINES = 5

/** A verb git or the tower refused, with the API error it answers as. */
export class WorktreeError extends Error {
  readonly code: ErrorCode

  constructor(code: ErrorCode, message: string) {
    super(message)
    this.code = code
  }
}

/** Git that answers yes (0) or no (1). */
const ask = async (dir: string, args: string[]): Promise<boolean> => {
  const r = await run(dir, args)
  if (r.code > 1) throw new Error(`git ${args.join(' ')} in ${dir}: ${r.stderr.trim()}`)
  return r.code === 0
}

/** Git whose any failure means no: whether a dir is a repo, has a remote, takes a branch name. */
const succeeds = async (dir: string, args: string[]): Promise<boolean> => (await run(dir, args)).code === 0

export const isRepo = async (dir: string) => existsSync(dir) && (await succeeds(dir, ['rev-parse', '--git-dir']))

const lines = (out: string) => out.split('\n').filter(Boolean)

/** A ref's object, `undefined` when there is no such ref. */
const resolve = async (dir: string, rev: string): Promise<string | undefined> => {
  const r = await run(dir, ['rev-parse', '-q', '--verify', rev])
  return r.code === 0 ? r.stdout.trim() : undefined
}

/** Merging `rev` into `base` would change nothing. A conflict is not absorbed. */
const mergesToNothing = async (dir: string, rev: string, base: string, baseTree: string): Promise<boolean> => {
  const merged = await run(dir, ['merge-tree', '--write-tree', base, rev])
  if (merged.code > 1) throw new Error(`git merge-tree ${base} ${rev} in ${dir}: ${merged.stderr.trim()}`)
  return merged.code === 0 && merged.stdout.split('\n')[0] === baseTree
}

/**
 * Every commit of `rev` missing from `base` and every commit only `base` has, marked (`Mark`): `=` an equal patch
 * (`git patch-id`) on the other side. A merge commit has no patch-id, so it is never `=`.
 */
const marksOf = async (dir: string, rev: string, base: string): Promise<Mark[]> =>
  lines(await git(dir, ['log', '--left-right', '--cherry-mark', '--date=raw', '--format=%m%x00%H%x00%ct%x00%an <%ae> %ad %s', `${base}...${rev}`])).map((l) => {
    const [side, commit, committed, made] = l.split('\0')
    return { side: side as Mark['side'], commit, committed: Number(committed), made }
  })

/** The commits of `rev` missing from `base`. */
const missingFrom = async (dir: string, rev: string, base: string) => Number(await git(dir, ['rev-list', '--count', `${base}..${rev}`]))

/** Whether `rev` is in `base`: `absorbed` exactly, or `carried` there as copies, some edited. */
type Landing = Pick<Exposure, 'absorbed' | 'carried' | 'into'>

/** Answers kept by each memory: every new commit, and every fetch, makes new keys. */
const REMEMBERED = 1024

/**
 * Answers kept by the commits and refs they were asked about, which always give the same answer. Past `REMEMBERED`,
 * the one asked for longest ago is forgotten.
 */
const remembered = <T>() => {
  const known = new Map<string, T>()
  return async (key: string, answer: () => Promise<T>): Promise<T> => keepNewest(known, key, known.has(key) ? known.get(key)! : await answer(), REMEMBERED)
}

/** Landings by `dir`, `rev`'s commit and its base's commit. */
const landings = remembered<Landing>()

/**
 * Commit `rev`'s changes are already in commit `base`: absorbed when merging it would change nothing, or each of its
 * commits landed there as an equal patch; else carried when each landed as an equal patch or a copy (`copiesOf`). No
 * base is neither.
 */
const landing = async (dir: string, rev: string, base: string | undefined): Promise<Landing> =>
  base ? landings(`${dir}\0${rev}\0${base}`, async () => landingNow(dir, rev, base, (await resolve(dir, `${base}^{tree}`))!)) : { absorbed: false }

const landingNow = async (dir: string, rev: string, base: string, baseTree: string): Promise<Landing> => {
  if (await mergesToNothing(dir, rev, base, baseTree)) return { absorbed: true }
  const marks = await marksOf(dir, rev, base)
  if (!marks.some((m) => m.side === '>')) return { absorbed: true }
  const carried = carriedOf(marks, await missingFrom(dir, rev, base))
  return carried ? { absorbed: false, carried } : { absorbed: false }
}

/**
 * The base a branch's absorbed check runs against: its recorded base while it exists, else origin's default, where an
 * integration branch's work has usually gone once origin deleted it.
 */
const againstOf = async (dir: string, base: string | undefined, originHead: string | undefined) => againstIn(await commitsOf(dir, [base]), base, originHead)

const againstIn = (commits: Map<string, string | undefined>, base: string | undefined, originHead: string | undefined) => (base && commits.get(base) ? base : originHead)

/** Each rev's commit, `undefined` for one that names none, asked once however many branches name it. */
const commitsOf = async (dir: string, revs: (string | undefined)[]): Promise<Map<string, string | undefined>> =>
  new Map(await Promise.all([...new Set(revs.filter((r) => r !== undefined))].map(async (rev) => [rev, await resolve(dir, `${rev}^{commit}`)] as const)))

/**
 * What one read of a repo asks git once: origin's default, the commit of every base its branches name, and its
 * remote refs (`<commit> <ref>` lines), on which every answer about unpushed commits depends.
 */
type Round = { dir: string; originHead: string | undefined; commits: Map<string, string | undefined>; remotes: string }

type Unpushed = { count: number; named: string[] }

/** Unpushed commits by `dir`, the commit, the commits known beside the remotes, and the remote refs. */
const unpushedAnswers = remembered<Unpushed>()

/** Commits of commit `rev` on no remote and in none of the commits `known`, a few of them named. */
const unpushedOf = ({ dir, remotes }: Round, rev: string, known: string[]): Promise<Unpushed> =>
  unpushedAnswers(`${dir}\0${rev}\0${known.join(' ')}\0${createHash('sha1').update(remotes).digest('hex')}`, async () => {
    const count = Number(await git(dir, ['rev-list', '--count', rev, '--not', '--remotes', ...known]))
    const named = count ? lines(await git(dir, ['log', `-n${RISK_LINES}`, '--format=%h %s', rev, '--not', '--remotes', ...known])) : []
    return { count, named }
  })

/**
 * Commit `rev`'s landing in `against`, or absorbed `into` origin's default when absorbed there instead: a branch cut from
 * another branch is checked against that one while origin keeps it, and origin keeps a merged branch until someone
 * deletes it, so a stacked branch's work reaches the default without ever reading landed in its own base.
 */
const landingIn = async ({ dir, commits, originHead }: Round, rev: string, against: string | undefined): Promise<Landing> => {
  const landed = await landing(dir, rev, against && commits.get(against))
  if (landed.absorbed || !originHead || against === originHead) return landed
  return (await landing(dir, rev, commits.get(originHead))).absorbed ? { absorbed: true, into: originHead } : landed
}

/**
 * Whether commit `rev` holds work found nowhere else. A fork's snapshot is its source's work, so only commits made on
 * top of it count, and a fork with none is absorbed: removing it loses nothing.
 */
const exposureOf = async (round: Round, rev: string, { fork }: TowerRecord, against: string | undefined) => {
  const unpushed = await unpushedOf(round, rev, fork ? [fork] : [])
  return { unpushed, ...(fork !== undefined && unpushed.count === 0 ? { absorbed: true } : await landingIn(round, rev, against)) }
}

/** Commits between two commits, by `dir` and the pair. */
const ownCounts = remembered<number>()

/** The oldest entry of `branch`'s reflog, `<commit> <branch>@{<epoch s>} <subject>`: where and when it was created, while the reflog still holds that. */
const creationOf = async (dir: string, branch: string): Promise<string | undefined> =>
  lines(await git(dir, ['reflog', 'show', '--date=unix', '--format=%H %gd %gs', `refs/heads/${branch}`])).at(-1)

const isCreation = (created: string | undefined): created is string => created?.includes(' branch: Created from ') === true

/** When a branch was created, in epoch ms, from its reflog's oldest entry: none once that is no creation. */
const createdAtOf = (created: string | undefined): { createdAt?: number } => {
  const secs = isCreation(created) ? /@\{(\d+)\} /.exec(created)?.[1] : undefined
  return secs === undefined ? {} : { createdAt: Number(secs) * 1000 }
}

/** Commits a branch at commit `head` gained since `created`, its reflog's oldest entry; `undefined` once that is no creation. */
const ownCommits = async (dir: string, created: string | undefined, head: string): Promise<number | undefined> => {
  if (!isCreation(created)) return undefined
  const from = created.split(' ')[0]
  return ownCounts(`${dir}\0${from}\0${head}`, async () => Number(await git(dir, ['rev-list', '--count', `${from}..${head}`])))
}

const recordOf = (entry: GitWorktree, records: Map<string, TowerRecord>): TowerRecord => (entry.branch && records.get(entry.branch)) || {}

/** What holds of a worktree whether or not it can be read. */
const listedTree = (round: Round, name: string, entry: GitWorktree, record: TowerRecord) => ({
  name,
  path: entry.path,
  branch: entry.branch,
  head: entry.head,
  base: record.base,
  from: record.from,
  against: againstIn(round.commits, record.base, round.originHead),
  present: !entry.prunable || existsSync(entry.path),
})

const treeRead = async (
  round: Round,
  name: string,
  entry: GitWorktree,
  records: Map<string, TowerRecord>,
  status: string[],
  created: string | undefined,
  counted: Counted | undefined,
): Promise<ReadTree> => {
  const record = recordOf(entry, records)
  const listed = listedTree(round, name, entry, record)
  const exposure = entry.head ? await exposureOf(round, entry.head, record, listed.against) : { unpushed: { count: 0, named: [] as string[] }, absorbed: false }
  return {
    ...listed,
    dirty: status.length,
    unpushed: exposure.unpushed.count,
    absorbed: exposure.absorbed,
    ...(exposure.carried && { carried: exposure.carried }),
    ...(exposure.into && { into: exposure.into }),
    own: entry.branch && entry.head ? await ownCommits(round.dir, created, entry.head) : undefined,
    ...(entry.branch && createdAtOf(created)),
    risk: [...status.slice(0, RISK_LINES), ...exposure.unpushed.named],
    ...(counted && { changed: counted.changed }),
  }
}

const branchRead = async (round: Round, branch: string, head: string, record: TowerRecord & { base: string }, created: string | undefined): Promise<BranchRead> => {
  const against = againstIn(round.commits, record.base, round.originHead)
  const { unpushed, absorbed, carried, into } = await exposureOf(round, head, record, against)
  return { branch, head, base: record.base, tree: record.name, against, unpushed: unpushed.count, absorbed, ...(carried && { carried }), ...(into && { into }), own: await ownCommits(round.dir, created, head), ...createdAtOf(created), risk: unpushed.named }
}

/** The upstream of `rev` (`@{upstream}` for HEAD's, `<branch>@{upstream}` for a branch's), `origin/<x>`; `undefined` when it tracks nothing. */
const upstreamAt = async (dir: string, rev: string) => {
  const r = await run(dir, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', rev])
  return r.code === 0 ? r.stdout.trim() : undefined
}

/** The branch checked out in `dir`'s upstream, `origin/<x>`; `undefined` on a detached HEAD or a branch tracking nothing. */
const upstreamOf = (dir: string) => upstreamAt(dir, '@{upstream}')

/**
 * The ref a checkout's work is counted from: its branch's recorded `base` while `commits` holds a commit for it, else
 * origin's default, else its `upstream`, so a commit not yet pushed is still work to review, else `HEAD`.
 */
export const againstChoice = (base: string | undefined, commits: Map<string, string | undefined>, originHead: string | undefined, upstream: string | undefined): string =>
  (base && againstIn(commits, base, originHead)) || upstream || 'HEAD'

/** The ref the checkout at `dir` counts its work from (`againstChoice`), as git reads it now. */
export const againstFor = async (dir: string): Promise<string> => {
  const branch = (await run(dir, ['symbolic-ref', '-q', '--short', 'HEAD'])).stdout.trim()
  return branch ? againstForBranch(dir, branch) : 'HEAD'
}

/** The ref `branch` counts its work from (`againstChoice`), as git reads it now in its repo at `dir`, wherever it is checked out, if anywhere. */
export const againstForBranch = async (dir: string, branch: string): Promise<string> => {
  const base = (await run(dir, ['config', '--get', `branch.${branch}.towerBase`])).stdout.trim() || undefined
  const [commits, originHead, upstream] = await Promise.all([commitsOf(dir, [base]), originHeadOf(dir), upstreamAt(dir, `${branch}@{upstream}`)])
  return againstChoice(base, commits, originHead, upstream)
}

/** Origin's default branch as `origin/<x>`, as of the last fetch; `undefined` when origin/HEAD isn't set. */
export const originHeadOf = async (dir: string) => (await run(dir, ['symbolic-ref', '-q', '--short', 'refs/remotes/origin/HEAD'])).stdout.trim() || undefined

/** Origin's branches as `origin/<x>`, its default first, from the remote refs' `<commit> <ref>` lines. */
const originBases = (remotes: string, head: string | undefined): string[] => {
  const branches = lines(remotes)
    .map((l) => l.slice(l.indexOf(' ') + 1))
    .filter((ref) => ref.startsWith('refs/remotes/origin/') && ref !== 'refs/remotes/origin/HEAD')
    .map((ref) => ref.slice('refs/remotes/'.length))
  return head ? [head, ...branches.filter((b) => b !== head)] : branches
}

/** Git prints resolved paths; the tower speaks the config's, which may pass through a symlink (`/tmp` on macOS). */
const inConfigTerms = (dir: string) => {
  const real = realpathSync(dir)
  return (p: string) => (p === real || p.startsWith(`${real}/`) ? `${dir}${p.slice(real.length)}` : p)
}

/** Every worktree git knows in the repo, the main checkout first, its paths in the config's spelling. */
const worktreeList = async (dir: string) => {
  const spelled = inConfigTerms(dir)
  return parseWorktreeList(await git(dir, ['worktree', 'list', '--porcelain'])).map((e) => ({ ...e, path: spelled(e.path) }))
}

/**
 * What a read of a repo's git found that its next read may keep: `layout`, where its git lives, for telling what a
 * change touched (`staleOf`); `facts`, what every worktree's read is judged on; `main`, the main checkout's status
 * lines; `statuses`, each present tower worktree's, by name; `created`, each read branch's oldest reflog entry;
 * `counted`, each checkout's changed files, by its name (`main` for the main checkout's). A checkout git couldn't read
 * has none of its own, so the next read asks it again.
 */
export type RepoParts = {
  layout: RepoLayout
  facts: RepoFacts
  main: string[] | undefined
  statuses: Map<string, string[]>
  created: Map<string, string | undefined>
  counted: Map<string, Counted>
}

/** A checkout's changed files (`changedSince`) as counted at `HEAD` commit `head`, from commit `since`. */
type Counted = { head: string; since: string; changed: number }

/** Where commit `head` left a commit it was counted from, by `dir` and the pair. */
const sinces = remembered<string | undefined>()

/**
 * The files the checkout at `path` changed (`changedSince`), from where its `HEAD`, commit `head`, left its
 * `againstChoice`; `undefined` when the two share no history. `last` is kept while neither its working tree
 * (`treeKept`) nor the refs (`refsKept`) changed, and recounted only when its working tree or `since` did. Its
 * upstream is asked only when no base answers, and `since` is remembered by commits wherever the base names one.
 */
const countedIn = async (
  round: Round,
  gitIn: () => Promise<Git>,
  path: string,
  branch: string | undefined,
  head: string,
  records: Map<string, TowerRecord>,
  last: Counted | undefined,
  treeKept: boolean,
  refsKept: boolean,
): Promise<Counted | undefined> => {
  const kept = last?.head === head ? last : undefined
  if (kept && treeKept && refsKept) return kept
  const base = branch && records.get(branch)?.base
  const upstream = base && againstIn(round.commits, base, round.originHead) ? undefined : await upstreamOf(path)
  const against = againstChoice(base, round.commits, round.originHead, upstream)
  const from = round.commits.get(against)
  const since = await (from ? sinces(`${path}\0${from}\0${head}`, () => sinceOf(path, from, head)) : sinceOf(path, against, head))
  if (since === undefined) return undefined
  if (kept && treeKept && kept.since === since) return kept
  return { head, since, changed: await changedSince(await gitIn(), path, since) }
}

/**
 * `at`: when they began to be read (epoch ms), which dates every read that keeps them; `heads`: each local branch's
 * commit; `remotes`: the remote refs as `<commit> <ref>` lines; `ahead`: the main checkout's commits its upstream
 * doesn't have (none without one).
 */
type RepoFacts = {
  at: number
  entries: GitWorktree[]
  records: Map<string, TowerRecord>
  heads: Map<string, string>
  originHead: string | undefined
  commits: Map<string, string | undefined>
  remotes: string
  ahead: number
}

/** One checkout's read, with the parts it leaves for the next; none when it failed. */
type MainReading = { read: MainRead; status?: string[]; counted?: Counted }
type TreeReading = { read: TreeRead; admin?: string; status?: string[]; created?: string; counted?: Counted }

/** A repo's read, and what its next read may keep; no parts for a dir that is no repo. */
export type RepoReading = { read: RepoRead; parts?: RepoParts }

/** The worktree's own git dir, the real path its `.git` file names; `undefined` when the worktree's folder is gone. */
const adminOf = (tree: string): string | undefined => {
  const file = path.join(tree, '.git')
  if (!existsSync(file)) return undefined
  return realpathSync(readFileSync(file, 'utf8').replace(/^gitdir: /, '').trim())
}

/** Where `dir`'s git lives, every path real; `undefined` when `dir` is no repo. */
const layoutOf = async (dir: string): Promise<Omit<RepoLayout, 'admins'> | undefined> => {
  if (!existsSync(dir)) return undefined
  const r = await run(dir, ['rev-parse', '--path-format=absolute', '--git-dir', '--git-common-dir'])
  if (r.code !== 0) return undefined
  const [gitDir, commonDir] = lines(r.stdout).map((p) => realpathSync(p))
  return { root: realpathSync(dir), gitDir, commonDir }
}

const factsOf = async (dir: string): Promise<RepoFacts> => {
  const at = Date.now()
  const entries = await worktreeList(dir)
  const records = parseTowerRecords((await run(dir, ['config', '--get-regexp', '^branch\\..*\\.tower(base|name|fork|from)$'])).stdout)
  const refs = lines(await git(dir, ['for-each-ref', '--format=%(objectname) %(refname) %(symref)', 'refs/heads', 'refs/remotes'])).map((l) => l.split(' '))
  const heads = new Map(refs.filter(([, ref]) => ref.startsWith('refs/heads/')).map(([commit, ref]) => [ref.slice('refs/heads/'.length), commit]))
  const remoteRefs = refs.filter(([, ref]) => ref.startsWith('refs/remotes/'))
  const originHead = remoteRefs.find(([, ref, symref]) => ref === 'refs/remotes/origin/HEAD' && symref)?.[2].slice('refs/remotes/'.length)
  const upstream = await upstreamOf(dir)
  const [commits, ahead] = await Promise.all([
    commitsOf(dir, [originHead, ...[...records.values()].map((r) => r.base)]),
    upstream ? git(dir, ['rev-list', '--count', `${upstream}..HEAD`]).then(Number) : 0,
  ])
  return { at, entries, records, heads, originHead, commits, remotes: remoteRefs.map(([commit, ref]) => `${commit} ${ref}\n`).join(''), ahead }
}

const statusOf = async (gitIn: Git, dir: string) => lines(await gitIn(dir, ['status', '--porcelain']))

/** A dir's refs read (`rereadRefs`): where its git lives and its own facts, which a checkouts read is judged on; none for a dir that is no repo. */
export type RefsReading = { read: Extract<RefsRead, { git: false }> } | RepoRefsReading
export type RepoRefsReading = { read: Extract<RefsRead, { git: true }>; layout: Omit<RepoLayout, 'admins'>; facts: RepoFacts }

/**
 * Where a project dir's git lives and its own facts, origin's branches among them, without fetching, read again from
 * `last` when `stale` keeps them: a few calls, which is all a cut is offered from.
 */
export const rereadRefs = async (dir: string, last: RepoParts | undefined, stale: Stale): Promise<RefsReading> => {
  const prior = stale === 'all' || stale.repo ? undefined : last
  const checked = Date.now()
  const layout = prior ? prior.layout : await layoutOf(dir)
  if (!layout) return { read: { dir, at: checked, git: false } }
  const facts = prior ? prior.facts : await factsOf(dir)
  return { read: { dir, at: facts.at, git: true, bases: originBases(facts.remotes, facts.originHead), originHead: facts.originHead }, layout, facts }
}

/**
 * What a project dir's git says about the tower's worktrees and branches, judged on its refs read (`rereadRefs`),
 * without fetching, read again from `last`: only the checkouts and branches `stale` names are asked of git, and the
 * rest are kept, but for a branch's reflog once it moved. With no `last`, or `stale` being `all`, everything is read.
 */
export const rereadCheckouts = async ({ read: { dir }, layout: located, facts }: RepoRefsReading, last: RepoParts | undefined, stale: Stale): Promise<RepoReading> => {
  const prior = stale === 'all' ? undefined : last
  const fresh = stale === 'all' ? undefined : stale
  const { at, entries, records, heads, originHead, commits, remotes } = facts
  const checkedOut = new Set(entries.flatMap((e) => (e.branch ? [e.branch] : [])))
  const towerEntries = entries.flatMap((e) => {
    const name = towerTreeName(dir, e.path)
    return name === undefined ? [] : [{ name, entry: e }]
  })
  const keptBranches = [...records].filter((r): r is [string, TowerRecord & { base: string }] => r[1].base !== undefined && heads.has(r[0]) && !checkedOut.has(r[0]))
  const keptStatus = (name: string) => prior && !fresh!.trees.includes(name) && prior.statuses.get(name)
  const keptCreation = (branch: string) =>
    prior && !fresh!.branches.includes(branch) && prior.created.has(branch) && prior.facts.heads.get(branch) === heads.get(branch)
  const creation = async (branch: string) => (keptCreation(branch) ? prior!.created.get(branch) : await creationOf(dir, branch))
  const round: Round = { dir, originHead, commits, remotes }
  const refsKept = prior !== undefined && !fresh!.repo

  const readMain = async (): Promise<MainReading> => {
    const mainEntry = entries[0]
    const bare = located.gitDir === located.root
    const keptMain = prior && !fresh!.main ? prior.main : undefined
    const { gitIn, release } = throughCopy(located.root, dir, located.gitDir)
    try {
      const status = keptMain ?? (bare ? [] : await statusOf(await gitIn(), dir))
      const counted = !bare && mainEntry?.head ? await countedIn(round, gitIn, dir, mainEntry.branch, mainEntry.head, records, prior?.counted.get(MAIN_CHECKOUT), keptMain !== undefined, refsKept) : undefined
      return { read: { dirty: status.length, ahead: facts.ahead, ...(counted && { changed: counted.changed }) }, status, counted }
    } catch (err) {
      return { read: { unread: (err as Error).message, ahead: facts.ahead } }
    } finally {
      await release()
    }
  }

  const readTree = async ({ name, entry }: { name: string; entry: GitWorktree }): Promise<TreeReading> => {
    const { path: tree, branch, head, prunable } = entry
    try {
      if (prunable && existsSync(tree)) throw new Error(`git lists ${tree} as prunable though its folder is here: its .git file is gone or names nothing`)
      const kept = keptStatus(name)
      const admin = prunable ? undefined : adminOf(tree)
      const copy = admin ? throughCopy(located.root, tree, admin) : undefined
      const gitIn = copy ? copy.gitIn : async () => git
      try {
        const status = prunable ? undefined : kept || (await statusOf(await gitIn(), tree))
        const created = branch && head ? await creation(branch) : undefined
        const counted = !prunable && head ? await countedIn(round, gitIn, tree, branch, head, records, prior?.counted.get(name), Boolean(kept), refsKept) : undefined
        return { read: await treeRead(round, name, entry, records, status ?? [], created, counted), admin, status, created, counted }
      } finally {
        await copy?.release()
      }
    } catch (err) {
      const why = (err as Error).message
      return { read: { ...listedTree(round, name, entry, recordOf(entry, records)), unread: why, risk: [why] } }
    }
  }

  sweepIndexes(located.root, [dir, ...towerEntries.map((t) => t.entry.path)])
  const [main, readings, keptReads] = await Promise.all([
    readMain(),
    Promise.all(towerEntries.map(readTree)),
    Promise.all(keptBranches.map(async ([branch, record]) => [branch, await creation(branch), record] as const)),
  ])
  const kept = await Promise.all(keptReads.map(([branch, created, record]) => branchRead(round, branch, heads.get(branch)!, record, created)))
  const trees = readings.map((r) => r.read)
  const named = readings.map((r) => [r.read.name, r] as const)
  const parts: RepoParts = {
    layout: { ...located, admins: Object.fromEntries(named.flatMap(([name, { admin }]) => (admin ? [[name, admin]] : []))) },
    facts,
    main: main.status,
    statuses: new Map(named.flatMap(([name, { status }]) => (status ? [[name, status]] : []))),
    created: new Map([
      ...readings.flatMap((r) => (r.read.branch && r.read.head && !isUnread(r.read) ? [[r.read.branch, r.created] as const] : [])),
      ...keptReads.map(([branch, created]) => [branch, created] as const),
    ]),
    counted: new Map([...named.flatMap(([name, { counted }]) => (counted ? [[name, counted] as const] : [])), ...(main.counted ? [[MAIN_CHECKOUT, main.counted] as const] : [])]),
  }
  return { read: { dir, at, git: true, bases: originBases(remotes, originHead), originHead, main: main.read, trees, kept }, parts }
}

/** What a project dir's git says about the tower's worktrees and branches, without fetching, read again from `last` as `rereadRefs` and `rereadCheckouts` do. */
const rereadRepo = async (dir: string, last: RepoParts | undefined, stale: Stale): Promise<RepoReading> => {
  const refs = await rereadRefs(dir, last, stale)
  return 'facts' in refs ? rereadCheckouts(refs, last, stale) : { read: refs.read }
}

/** What a project dir's git says about the tower's worktrees and branches, without fetching: every part read afresh. */
export const readRepo = async (dir: string): Promise<RepoRead> => (await rereadRepo(dir, undefined, 'all')).read

const readRepos = (dirs: string[]): Promise<RepoRead[]> => Promise.all(dirs.map(readRepo))

/**
 * The brief of the worktree `cwd` is, with the branch checked out there and its links' sources; `undefined` for a main
 * checkout. `links`: the config's `worktrees.links`.
 */
export const briefFor = async (project: Project, links: Record<string, string>, cwd: string): Promise<WorktreeBrief | undefined> => {
  if (worktreeName(project, cwd) === undefined) return undefined
  const branch = (await git(cwd, ['branch', '--show-current'])).trim()
  return worktreeBrief(project, cwd, branch || undefined, linkedSources(project, links))
}

/** The worktree names the repo's branches were cut under, kept branches included: a recut takes its name back. */
const recordedNames = async (dir: string) =>
  new Set([...parseTowerRecords((await run(dir, ['config', '--get-regexp', '^branch\\..*\\.towername$'])).stdout).values()].map((r) => r.name))

/** Whether `name` is free in every dir: as a worktree path, its default branch as a local branch, and as a branch's recorded name. */
export const nameIsFree = async (dirs: string[], name: string, branch: string): Promise<boolean> => {
  const free = await Promise.all(
    dirs.map(async (dir) => !existsSync(worktreePath(dir, name)) && !(await resolve(dir, `refs/heads/${branch}`)) && !(await recordedNames(dir)).has(name)),
  )
  return free.every(Boolean)
}

/** Git talking to origin: one longer than FETCH_TIMEOUT_MS throws `offline`. */
const fromOrigin = (dir: string, args: string[]) =>
  run(dir, args, FETCH_TIMEOUT_MS).catch((err) => {
    throw err instanceof GitTimeout ? new WorktreeError('offline', `origin didn't answer git ${args[0]} in ${dir} within ${FETCH_TIMEOUT_MS / 1000}s`) : err
  })

const fetchNow = async (dir: string, prune: boolean) => {
  if ((await run(dir, ['remote', 'get-url', 'origin'])).code !== 0) return
  const r = await fromOrigin(dir, ['fetch', ...(prune ? ['--prune'] : []), 'origin'])
  if (r.code !== 0) throw new WorktreeError('offline', `Couldn't fetch origin in ${dir}: ${r.stderr.trim()}`)
}

/**
 * How long a finished fetch stands for a new one: long enough for a burst of hires, each cutting in the same repos
 * within a second or two, to share one.
 */
const FETCH_FRESH_MS = 5_000

type Fetch = { prune: boolean; done: Promise<void>; at?: number }

/** Each repo's latest fetch of origin, in flight or finished at `at`. A failed one is forgotten as it fails. */
const fetches = new Map<string, Fetch>()

/**
 * Origin fetched into `dir`: callers share a fetch in flight or finished within FETCH_FRESH_MS, a pruning one
 * standing for a plain one; a fetch it can't stand for starts after it, so a repo runs one at a time. A failure fails
 * every caller sharing it, and the next call fetches again.
 */
const fetchOrigin = (dir: string, prune: boolean): Promise<void> => {
  const last = fetches.get(dir)
  if (last && (last.prune || !prune) && (last.at === undefined || Date.now() - last.at < FETCH_FRESH_MS)) return last.done
  const inFlight = last?.at === undefined ? last?.done.catch(() => undefined) : undefined
  const started: Fetch = { prune, done: inFlight ? inFlight.then(() => fetchNow(dir, prune)) : fetchNow(dir, prune) }
  fetches.set(dir, started)
  started.done.then(
    () => (started.at = Date.now()),
    () => fetches.get(dir) === started && fetches.delete(dir),
  )
  return started.done
}

/** The project's git dirs, each fetched (and its gone remote branches pruned), then read again. */
const fetchedReads = async (project: Project, prune: boolean): Promise<RepoRead[]> => {
  const dirs = projectDirs(project)
  const repos = await Promise.all(dirs.map(isRepo))
  await Promise.all(dirs.filter((_, i) => repos[i]).map((dir) => fetchOrigin(dir, prune)))
  return readRepos(dirs)
}

const isIgnored = (dir: string, key: string) => ask(dir, ['check-ignore', '-q', key])
const isTracked = (dir: string, key: string) => ask(dir, ['ls-files', '--error-unmatch', '--', key])

const linkSource = (dir: string, source: string) => (path.isAbsolute(source) ? source : path.join(dir, source))

/** The links whose source exists in `dir`, each with its source's absolute path. */
const presentLinks = (dir: string, links: Record<string, string>): [key: string, source: string][] =>
  Object.entries(links)
    .map(([key, source]) => [key, linkSource(dir, source)] as [string, string])
    .filter(([, source]) => existsSync(source))

/**
 * The directory sources of the links a cut makes in the project's repos, once each: where a worktree session's links
 * lead. A file link has none: Claude takes only directories as its own, and a file's is a main checkout.
 */
export const linkedSources = (project: Project, links: Record<string, string>): string[] => [
  ...new Set(
    projectDirs(project).flatMap((dir) =>
      presentLinks(dir, links)
        .map(([, source]) => source)
        .filter((source) => statSync(source).isDirectory()),
    ),
  ),
]

/**
 * The links that apply in `dir`: those whose source exists there. Each must be ignored and untracked, or the link would
 * show as an untracked file, or replace tracked ones.
 */
const linksIn = async (dir: string, links: Record<string, string>): Promise<[key: string, source: string][]> => {
  const present = presentLinks(dir, links)
  for (const [key] of present) {
    if (!(await isIgnored(dir, key))) throw new WorktreeError('refused', `The link "${key}" isn't ignored by git in ${dir}: add it to .gitignore or your global excludes`)
    if (await isTracked(dir, key)) throw new WorktreeError('refused', `The link "${key}" is tracked by git in ${dir}: a link would replace it`)
  }
  return present
}

/**
 * The ignored files the repo's `.worktreeinclude` names, copied, then the links made, each checked ignored as the
 * link it is: in the main checkout its source may be a directory, which a pattern ending in "/" matches.
 */
const furnish = async (dir: string, tree: string, links: [string, string][]) => {
  if (existsSync(path.join(dir, '.worktreeinclude'))) {
    const files = (await git(dir, ['ls-files', '-z', '--others', '--ignored', '--exclude-from=.worktreeinclude'])).split('\0').filter((f) => f && !f.startsWith(`${WORKTREES_DIR}/`))
    for (const file of files) {
      mkdirSync(path.dirname(path.join(tree, file)), { recursive: true })
      cpSync(path.join(dir, file), path.join(tree, file))
    }
  }
  for (const [key, source] of links) {
    mkdirSync(path.dirname(path.join(tree, key)), { recursive: true })
    symlinkSync(source, path.join(tree, key))
    if (!(await isIgnored(tree, key))) throw new Error(`git doesn't ignore the link "${key}" in ${tree}, so it would count as uncommitted work: a pattern ending in "/" matches directories only, never a link (write "${key}", not "${key}/")`)
  }
}

/** `.worktrees/` in the repo's own excludes, shared by all its worktrees: no file of the repo changes. */
const excludeWorktrees = async (dir: string) => {
  const exclude = path.join(path.resolve(dir, (await git(dir, ['rev-parse', '--git-common-dir'])).trim()), 'info', 'exclude')
  const current = existsSync(exclude) ? readFileSync(exclude, 'utf8') : ''
  const patterns = new Set([WORKTREES_DIR, `${WORKTREES_DIR}/`, `/${WORKTREES_DIR}`, `/${WORKTREES_DIR}/`])
  if (current.split('\n').some((line) => patterns.has(line.trim()))) return
  mkdirSync(path.dirname(exclude), { recursive: true })
  appendFileSync(exclude, `${current && !current.endsWith('\n') ? '\n' : ''}/${WORKTREES_DIR}/\n`)
}

type CutRequest = { name: string; branch: string; base: string | undefined }

/** What one repo got from a cut: rollback undoes exactly this. `baseCommit`: where the branch was cut, when this request cut it. */
export type Made = { dir: string; path: string; branch: string; baseCommit?: string }

type CutResult = { name: string; branch: string; made: Made[]; bases: { dir: string; base: string; why: string }[] }

/** Origin's default branch, set from origin when the clone never recorded it. */
const defaultBase = async (dir: string): Promise<string | undefined> =>
  (await originHeadOf(dir)) ?? ((await fromOrigin(dir, ['remote', 'set-head', 'origin', '--auto'])).code === 0 ? originHeadOf(dir) : undefined)

/** A new worktree's place in one repo, checked free, and the links it gets. */
type Planned = { dir: string; path: string; links: [string, string][] }

/** Where a new worktree's branch starts in one repo (`commit`), and the record it carries: the base and, for a fork, what it forked. */
type Start = { commit: string; record: TowerRecord & { base: string }; why: string }

const refuseMain = (name: string) => {
  if (name === MAIN_CHECKOUT) throw new WorktreeError('invalid', `"${MAIN_CHECKOUT}" names the main checkouts: pick another worktree name`)
}

/** Every check a worktree `name` on a new `branch` must pass in `dir` before anything is made. */
const preflight = async (dir: string, name: string, branch: string, links: Record<string, string>): Promise<Planned> => {
  if (!(await isRepo(dir))) throw new WorktreeError('refused', `${dir} is not a git repository: a worktree is cut in every directory of the project`)
  if (!(await succeeds(dir, ['check-ref-format', '--branch', branch]))) throw new WorktreeError('invalid', `"${branch}" is not a valid branch name`)
  const tree = worktreePath(dir, name)
  if (existsSync(tree)) throw new WorktreeError('exists', `${tree} already exists`)
  if ((await worktreeList(dir)).some((e) => e.path === tree)) throw new WorktreeError('exists', `"${name}" is a lost worktree in ${dir}: recut or forget it first`)
  if (await resolve(dir, `refs/heads/${branch}`)) throw new WorktreeError('exists', `The branch "${branch}" already exists in ${dir}`)
  return { dir, path: tree, links: await linksIn(dir, links) }
}

/**
 * Git refuses concurrent writers to a repo's `.git/config`. Every verb that records, cuts or deletes a branch goes
 * through here, and never from inside another: the inner one would wait on the outer forever.
 */
const writingConfig = serial()

const make = (name: string, branch: string, plan: (Planned & { start: Start })[]): Promise<Made[]> => writingConfig(() => makeNow(name, branch, plan))

/** Each planned worktree made on `branch` from its start, recorded and furnished; a failure rolls back what was made. */
const makeNow = async (name: string, branch: string, plan: (Planned & { start: Start })[]): Promise<Made[]> => {
  const made: Made[] = []
  let step = ''
  let at = ''
  try {
    for (const { dir, path: tree, links, start } of plan) {
      at = dir
      step = 'exclude .worktrees/'
      await excludeWorktrees(dir)
      step = 'worktree add'
      await wholeTree(dir, ['worktree', 'add', '--no-track', '-b', branch, tree, start.commit])
      made.push({ dir, path: tree, branch, baseCommit: start.commit })
      step = 'record the base'
      await record(dir, branch, { ...start.record, name })
      step = 'copy and link'
      await furnish(dir, tree, links)
    }
  } catch (err) {
    await undo(made)
    throw new WorktreeError('worktree_failed', `Making "${name}" failed at "${step}" in ${at}, and was rolled back: ${(err as Error).message}`)
  }
  return made
}

const cutResult = (name: string, branch: string, made: Made[], plan: { dir: string; start: Start }[]): CutResult => ({
  name,
  branch,
  made,
  bases: plan.map(({ dir, start }) => ({ dir, base: start.record.base, why: start.why })),
})

/**
 * A worktree named `name` on a new branch in every dir of the project, each cut from `base` on origin after a fetch.
 * Preflight checks every repo before anything is made; a failure while making rolls back what was made.
 */
export const cut = async (project: Project, links: Record<string, string>, { name, branch, base }: CutRequest): Promise<CutResult> => {
  refuseMain(name)
  const plan: Planned[] = []
  for (const dir of projectDirs(project)) {
    if ((await isRepo(dir)) && !(await succeeds(dir, ['remote', 'get-url', 'origin']))) throw new WorktreeError('refused', `${dir} has no origin remote to cut from`)
    plan.push(await preflight(dir, name, branch, links))
  }

  await Promise.all(plan.map(({ dir }) => fetchOrigin(dir, false)))
  const started: (Planned & { start: Start })[] = []
  for (const planned of plan) {
    const chosen = base ?? (await defaultBase(planned.dir))
    if (!chosen) throw new WorktreeError('refused', `origin has no default branch in ${planned.dir}: pick a base`)
    const commit = await resolve(planned.dir, `${chosen}^{commit}`)
    if (!commit) throw new WorktreeError('refused', `${planned.dir} has no "${chosen}" on origin: push it there first`)
    started.push({ ...planned, start: { commit, record: { base: chosen }, why: base ? 'asked for' : "origin's default branch" } })
  }
  return cutResult(name, branch, await make(name, branch, started), started)
}

/**
 * A commit of the checkout at `dir` as it is now: its HEAD with every staged, unstaged and untracked file on top, built
 * in a copy of its index so the checkout itself is never touched; its HEAD when nothing is on top. It is on no branch:
 * only a worktree forked from it keeps it.
 */
export const snapshot = async (dir: string, message: string): Promise<string> => {
  const head = (await git(dir, ['rev-parse', 'HEAD'])).trim()
  const scratch = mkdtempSync(path.join(tmpdir(), 'tower-snapshot-'))
  try {
    const index = path.join(scratch, 'index')
    copyIndex(path.resolve(dir, (await git(dir, ['rev-parse', '--git-path', 'index'])).trim()), index)
    const inCopy = gitWith({ GIT_INDEX_FILE: index })
    await inCopy(dir, ['add', '-A'])
    const tree = (await inCopy(dir, ['write-tree'])).trim()
    if (tree === (await git(dir, ['rev-parse', 'HEAD^{tree}'])).trim()) return head
    return (await git(dir, ['commit-tree', tree, '-p', head, '-m', message])).trim()
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

type ForkRequest = { name: string; branch: string; from: string }

/**
 * A worktree named `name` on a new branch in every dir of the project, each started from a snapshot of checkout `from`
 * as it is now, uncommitted work included, and counted from the base `from`'s work is counted from: its Changes start
 * as `from`'s did at the snapshot. Origin is fetched first, so that base, and which of the snapshot's commits are on
 * no remote, are read as origin has them now.
 */
export const fork = async (project: Project, links: Record<string, string>, { name, branch, from }: ForkRequest): Promise<CutResult> => {
  refuseMain(name)
  if (name === from) throw new WorktreeError('invalid', `A worktree can't be forked into its own name "${name}"`)
  const sources = checkoutDirs(project, from)
  const plan: (Planned & { source: string })[] = []
  for (const [i, dir] of projectDirs(project).entries()) {
    if (!existsSync(sources[i])) throw new WorktreeError('not_found', `Checkout "${from}" has no copy in ${dir} (${sources[i]})`)
    plan.push({ ...(await preflight(dir, name, branch, links)), source: sources[i] })
  }

  await Promise.all(plan.map(({ dir }) => fetchOrigin(dir, false)))
  const started: (Planned & { start: Start })[] = []
  for (const { source, ...planned } of plan) {
    const against = await againstFor(source)
    const base = against === 'HEAD' ? (await git(source, ['rev-parse', 'HEAD'])).trim() : against
    const commit = await snapshot(source, `Snapshot of ${from} for ${name}`)
    started.push({ ...planned, start: { commit, record: { base, fork: commit, from }, why: `a snapshot of ${from} (${commit.slice(0, 7)})` } })
  }
  return cutResult(name, branch, await make(name, branch, started), started)
}

/** A branch marked as the tower's: the base it was cut from, the worktree name it was cut under and, for a fork, its snapshot and source. */
const record = async (dir: string, branch: string, fields: TowerRecord) => {
  const keys = { base: 'towerBase', name: 'towerName', fork: 'towerFork', from: 'towerFrom' } as const
  for (const [field, key] of Object.entries(keys)) {
    const value = fields[field as keyof TowerRecord]
    if (value !== undefined) await git(dir, ['config', `branch.${branch}.${key}`, value])
  }
}

/** Undoes a cut: its worktrees, and the branches it cut while still at the commit they were cut from. */
export const rollback = (made: Made[]) => writingConfig(() => undo(made))

const undo = async (made: Made[]) => {
  for (const { dir, path: tree, branch, baseCommit } of made) {
    await wholeTree(dir, ['worktree', 'remove', '--force', tree])
    if (baseCommit !== undefined) await deleteAt(dir, branch, baseCommit)
  }
}

/** The repos of a worktree git read: all of them in every state but `unread` and `lost`. */
const readIn = (tree: FloorWorktree) => tree.repos.filter(wasRead)

/** The project's worktree `name` after a fetch, in one of the states `expected`, else a refusal that says why not. */
const worktreeIn = (reads: RepoRead[], projectId: string, name: string, occupants: Occupant[], expected: WorktreeState[]): FloorWorktree => {
  const tree = floorWorktrees(projectId, reads, occupants, false).find((w) => w.name === name)
  if (!tree) throw new WorktreeError('not_found', `"${projectId}" has no worktree "${name}"`)
  if (expected.includes(tree.state)) return tree
  if (tree.state === 'unread') {
    const why = tree.repos.filter(isUnread).map((r) => `${r.path}: ${r.unread}`)
    throw new WorktreeError('refused', `"${name}" can't be read, so nothing says what it holds. ${why.join('. ')}. Fix what git says there and the board reads it again`)
  }
  if (tree.state === 'at-risk') {
    const why = readIn(tree).filter((r) => r.atRisk).map((r) => `${r.dir}: ${r.dirty} uncommitted, ${r.unpushed} unpushed (${r.risk.join('; ')})`)
    throw new WorktreeError('would_lose', `"${name}" holds work found nowhere else. ${why.join('. ')}`)
  }
  if (tree.state === 'live') throw new WorktreeError('refused', `"${name}" is in use by ${tree.sessions.join(', ')}`)
  throw new WorktreeError('refused', `"${name}" is ${tree.state}, not ${expected.join(' or ')}`)
}

/**
 * Git's record of a worktree whose folder is gone, cleared for this one worktree alone: `git worktree prune` would clear
 * every lost worktree's, and with it the only sign that they are lost. With no folder, `--force` has nothing to lose.
 */
const forgetLost = (dir: string, tree: string) => wholeTree(dir, ['worktree', 'remove', '--force', tree])

/** A repo's branch as a read found it: `head`, the commit it was at; `base`, recorded when the tower cut it. */
type Read = { dir: string; branch?: string; head?: string; base?: string }

/** A repo that wasn't read has neither, so its branch stays. */
type Landed = Read & Partial<Pick<Exposure, 'absorbed' | 'carried'>>

/**
 * `branch` deleted with its config only while it is still at `head`, the commit the read judged: git refuses once it
 * moved, so a commit made since stays. Returns why it was kept, when it was.
 */
const deleteAt = async (dir: string, branch: string, head: string): Promise<string | undefined> => {
  const r = await run(dir, ['update-ref', '-d', `refs/heads/${branch}`, head])
  if (r.code !== 0) return `${branch} in ${dir}: kept, it moved since it was read (${r.stderr.trim()})`
  if (await ask(dir, ['config', '--get-regexp', `^branch\\.${regexQuoted(branch)}\\.`])) await git(dir, ['config', '--remove-section', `branch.${branch}`])
}

/** `text` matched literally in a regular expression. */
const regexQuoted = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Deletes each repo's branch the tower cut, still at its head as read; returns why each other one was kept. A branch
 * with no record of a cut is someone else's, checked out in the worktree by hand.
 */
const deleteBranches = (repos: Read[]) =>
  writingConfig(async () => {
    const kept: string[] = []
    for (const { dir, branch, head, base } of repos) {
      if (!branch) continue
      const why = base === undefined ? `${branch} in ${dir}: kept, the tower didn't cut it` : await deleteAt(dir, branch, head!)
      if (why) kept.push(why)
    }
    return kept
  })

/** Deletes the branch of each repo where it's absorbed: the work is in its base. Others are kept. */
const deleteAbsorbed = (repos: Landed[]) => deleteBranches(repos.filter((r) => r.absorbed))

/** Deletes the branch of each repo where it's absorbed or carried: the work is in its base, maybe edited. Others are kept. */
const deleteLanded = (repos: Landed[]) => deleteBranches(repos.filter((r) => r.absorbed || r.carried))

/**
 * Without `--force`: git's own guard runs again. Ignored files go with it; a link goes, never what it points to.
 * Returns why each branch it didn't delete was kept.
 */
const removeTree = async (tree: FloorWorktree) => {
  for (const repo of tree.repos) await wholeTree(repo.dir, ['worktree', 'remove', repo.path])
  return (tree.state === 'carried' ? deleteLanded : deleteAbsorbed)(tree.repos)
}

/** A worktree that would lose nothing, or whose work landed as copies: the press is one per worktree, never Tidy's. */
export const removeWorktree = async (project: Project, projectId: string, name: string, occupants: Occupant[]) =>
  removeTree(worktreeIn(await fetchedReads(project, true), projectId, name, occupants, ['removable', 'carried']))

/** A lost worktree forgotten, with its absorbed branches: never one someone is in, whose resume recuts it. */
export const pruneWorktree = async (project: Project, projectId: string, name: string, occupants: Occupant[]) => {
  const tree = worktreeIn(await fetchedReads(project, true), projectId, name, occupants, ['lost'])
  if (tree.sessions.length) throw new WorktreeError('refused', `"${name}" is in use by ${tree.sessions.join(', ')}, whose resume recuts it: let them go first`)
  const lost = tree.repos.filter((r) => !r.present)
  for (const r of lost) await forgetLost(r.dir, r.path)
  return deleteAbsorbed(lost)
}

/** What a repo's worktree held as the board showed it: its HEAD and its count of uncommitted files. */
export type Held = { dir: string; head: string; dirty: number }

/**
 * The at-risk worktree `name` after a fetch, each repo as `held` says the board showed it, with what each holds as a
 * tip: its HEAD, or a snapshot of it with its uncommitted files (`snapshot`), on no branch. Refused when any moved.
 * What is thrown away is counted on each checkout's own index, not the copy the reads go through.
 */
export const discardable = async (project: Project, projectId: string, name: string, occupants: Occupant[], held: Held[]): Promise<CheckoutTip[]> => {
  const tree = worktreeIn(await fetchedReads(project, true), projectId, name, occupants, ['at-risk'])
  const repos = await Promise.all(readIn(tree).map(async (r) => ({ ...r, dirty: (await statusOf(git, r.path)).length })))
  const moved = repos.filter((r) => !held.some((h) => h.dir === r.dir && h.head === r.head && h.dirty === r.dirty))
  if (moved.length || held.length !== repos.length)
    throw new WorktreeError('refused', `"${name}" moved since it was shown: ${moved.map((r) => `${r.dir} is at ${r.head?.slice(0, 7)} with ${r.dirty} uncommitted`).join(', ') || 'its repos changed'}`)
  return Promise.all(
    repos.map(async (r) => ({
      dir: r.dir,
      branch: r.branch,
      base: r.base,
      head: r.head!,
      dirty: r.dirty,
      tip: r.dirty ? await snapshot(r.path, `Uncommitted work of ${name}, discarded`) : r.head!,
      unpushed: lines(await git(r.dir, ['log', '--format=%h %s', r.head!, '--not', '--remotes'])),
    })),
  )
}

/** Each repo's worktree removed with `--force`, and its branch deleted at the head `discardable` read, once noted. */
export const discard = async (name: string, tips: CheckoutTip[]) => {
  for (const t of tips) await wholeTree(t.dir, ['worktree', 'remove', '--force', worktreePath(t.dir, name)])
  return deleteBranches(tips)
}

/** The lost folders of `name` checked out again from their branches, then furnished as a cut would. */
export const recutWorktree = async (project: Project, projectId: string, links: Record<string, string>, name: string, occupants: Occupant[]) => {
  const tree = worktreeIn(await fetchedReads(project, false), projectId, name, occupants, ['lost'])
  const lost = tree.repos.filter((r) => !r.present)
  const detached = lost.find((r) => !r.branch)
  if (detached) throw new WorktreeError('refused', `${detached.path} was on a detached HEAD: there is no branch to recut it from`)
  const plans = await Promise.all(lost.map(async (r) => ({ ...r, links: await linksIn(r.dir, links) })))
  for (const r of plans) {
    await forgetLost(r.dir, r.path)
    await wholeTree(r.dir, ['worktree', 'add', r.path, r.branch!])
    await furnish(r.dir, r.path, r.links)
  }
}

/** The worktree name a kept branch goes back to: the one recorded at its cut. */
const keptTreeName = (b: FloorBranch) => {
  const name = b.repos.find((r) => r.tree)?.tree
  if (!name) throw new WorktreeError('refused', `"${b.name}" has no worktree name on record: check it out by hand`)
  return name
}

/**
 * A kept branch checked out again at `<dir>/.worktrees/<name>` in every repo, under the name it was cut under, so the
 * workers that worked in it resume. A repo whose copy was deleted (absorbed there) gets the branch afresh from origin's
 * default. A failure rolls back what this request made, never the kept branch.
 */
export const recutBranch = async (project: Project, projectId: string, links: Record<string, string>, branch: string) => {
  const kept = floorBranches(projectId, await fetchedReads(project, false)).find((b) => b.name === branch)
  if (!kept) throw new WorktreeError('not_found', `"${projectId}" keeps no branch "${branch}"`)
  const name = keptTreeName(kept)
  const plan: { dir: string; tree: string; base?: string; links: [string, string][] }[] = []
  for (const dir of projectDirs(project)) {
    if (!(await isRepo(dir))) throw new WorktreeError('refused', `${dir} is not a git repository: a worktree is cut in every directory of the project`)
    const tree = worktreePath(dir, name)
    if (existsSync(tree) || (await worktreeList(dir)).some((e) => e.path === tree)) throw new WorktreeError('exists', `${tree} is taken: remove or forget that worktree first`)
    const has = kept.repos.some((r) => r.dir === dir)
    const base = has ? undefined : await defaultBase(dir)
    if (!has && !base) throw new WorktreeError('refused', `${dir} has no "${branch}" and origin has no default branch to cut it from`)
    plan.push({ dir, tree, base, links: await linksIn(dir, links) })
  }

  await writingConfig(async () => {
    const made: Made[] = []
    let at = ''
    try {
      for (const { dir, tree, base, links } of plan) {
        at = dir
        await excludeWorktrees(dir)
        if (base) {
          await wholeTree(dir, ['worktree', 'add', '--no-track', '-b', branch, tree, base])
          made.push({ dir, path: tree, branch, baseCommit: await resolve(dir, `${base}^{commit}`) })
          await record(dir, branch, { base, name })
        } else {
          await wholeTree(dir, ['worktree', 'add', tree, branch])
          made.push({ dir, path: tree, branch })
          await record(dir, branch, { name })
        }
        await furnish(dir, tree, links)
      }
    } catch (err) {
      await undo(made)
      throw new WorktreeError('worktree_failed', `Recutting "${branch}" as "${name}" failed in ${at}, and was rolled back: ${(err as Error).message}`)
    }
  })
}

/**
 * The gone worktree `name` brought back under its name, as `restoreOf` reads the project's git after a fetch: its lost
 * folders recut (`recutWorktree`), its kept branch checked out again (`recutBranch`), or, with nothing of it left, cut
 * afresh on `branch` from origin's default (`cut`). Refused, naming the fix, when none applies.
 */
export const restoreWorktree = async (project: Project, projectId: string, links: Record<string, string>, name: string, branch: string, occupants: Occupant[]): Promise<Restored> => {
  const restore = restoreOf(await fetchedReads(project, false), name)
  if (restore.t === 'none') throw new WorktreeError('lost', `The worktree "${name}" is gone and can't be recut by itself: ${restore.why}`)
  if (restore.t === 'fresh') {
    const made = await cut(project, links, { name, branch, base: undefined })
    return { name, how: 'fresh', repos: made.made.map((m) => ({ dir: m.dir, from: made.bases.find((b) => b.dir === m.dir)!.base, commit: m.baseCommit! })) }
  }
  if (restore.t === 'lost') await recutWorktree(project, projectId, links, name, occupants)
  else await recutBranch(project, projectId, links, restore.branch)
  const repos = await Promise.all(
    projectDirs(project).map(async (dir) => {
      const tree = worktreePath(dir, name)
      return { dir, from: (await git(tree, ['branch', '--show-current'])).trim(), commit: (await git(tree, ['rev-parse', 'HEAD'])).trim() }
    }),
  )
  return { name, how: restore.t, repos }
}

export const deleteBranch = async (project: Project, projectId: string, name: string) => {
  const branch = floorBranches(projectId, await fetchedReads(project, true)).find((b) => b.name === name)
  if (!branch) throw new WorktreeError('not_found', `"${projectId}" keeps no branch "${name}"`)
  if (!branch.repos.some((r) => r.absorbed || r.carried)) throw new WorktreeError('would_lose', `"${name}" isn't absorbed into its base, or carried there, in any repo`)
  return deleteLanded(branch.repos.map((r) => ({ ...r, branch: name })))
}

/**
 * Refuses, after one fetch, when a named worktree is no longer removable or a named kept branch no longer absorbed:
 * Tidy then touches none of them.
 */
export const tidyable = async (project: Project, projectId: string, occupants: Occupant[], named: { worktrees: string[]; branches: string[] }) => {
  const reads = await fetchedReads(project, true)
  const removable = floorWorktrees(projectId, reads, occupants, false).filter((w) => w.state === 'removable')
  const absorbed = floorBranches(projectId, reads).filter((b) => b.absorbed)
  const gone = [
    ...named.worktrees.filter((name) => !removable.some((w) => w.name === name)).map((name) => `worktree ${name}`),
    ...named.branches.filter((name) => !absorbed.some((b) => b.name === name)).map((name) => `branch ${name}`),
  ]
  if (gone.length) throw new WorktreeError('refused', `Tidy's list moved on: ${gone.join(', ')} no longer qualif${gone.length === 1 ? 'ies' : 'y'}`)
}

/**
 * What landing changed on `branch`, in each of the project's repos holding it: each commit that landed as an edited
 * copy in its base (`copiesOf`), with `git range-diff` between the two.
 */
export const landingOf = async (project: Project, branch: string): Promise<LandingRead> => {
  const repos = await Promise.all(
    projectDirs(project).map(async (dir) => {
      if (!(await isRepo(dir)) || !(await resolve(dir, `refs/heads/${branch}`))) return []
      const base = (await run(dir, ['config', '--get', `branch.${branch}.towerBase`])).stdout.trim()
      const against = await againstOf(dir, base || undefined, await originHeadOf(dir))
      if (!against) return []
      const copies = copiesOf(await marksOf(dir, `refs/heads/${branch}`, against)) ?? []
      const edits = await Promise.all(
        copies.map(async ({ commit, copy }) => ({
          commit,
          copy,
          subject: (await git(dir, ['log', '-1', '--format=%s', commit])).trim(),
          rangeDiff: await git(dir, ['range-diff', '--no-color', '--creation-factor=999', `${commit}^!`, `${copy}^!`]),
        })),
      )
      return [{ dir, against, edits }]
    }),
  )
  if (!repos.flat().length) throw new WorktreeError('not_found', `No repo of the project holds a branch "${branch}" with a base`)
  return { branch, repos: repos.flat() }
}
