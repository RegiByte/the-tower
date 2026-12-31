/**
 * The tower's worktrees and branches as data: what git prints, parsed, and what every project dir's git says folded
 * into one entry per worktree name, with its state and the verbs it offers. Git is read, never mirrored: nothing here
 * is stored. The commands that produce the input are in `src/worktrees.ts`.
 */
import { WORKTREE_NAME, WORKTREES_DIR } from '../shared/model.ts'
import { branchOffers, worktreeOffers, type BranchAction, type WorktreeAction } from './verbs.ts'

/** One entry of `git worktree list --porcelain`. `head` and `branch` are missing on a bare entry, `branch` on a detached HEAD, `head` on an unborn branch. */
export type GitWorktree = { path: string; head?: string; branch?: string; prunable: boolean; locked: boolean }

/** What git lists as the HEAD of a branch with no commit yet. */
const NO_COMMIT = /^0+$/

export const parseWorktreeList = (porcelain: string): GitWorktree[] =>
  porcelain
    .split('\n\n')
    .filter((block) => block.startsWith('worktree '))
    .map((block) => {
      const lines = block.split('\n')
      const value = (key: string) => lines.find((l) => l.startsWith(`${key} `))?.slice(key.length + 1)
      const has = (key: string) => lines.some((l) => l === key || l.startsWith(`${key} `))
      const head = value('HEAD')
      return {
        path: value('worktree')!,
        head: head && !NO_COMMIT.test(head) ? head : undefined,
        branch: value('branch')?.replace(/^refs\/heads\//, ''),
        prunable: has('prunable'),
        locked: has('locked'),
      }
    })

/** The worktree's name when it is one the tower places, `<dir>/.worktrees/<name>`; others' worktrees are invisible. */
export const towerTreeName = (dir: string, path: string): string | undefined => {
  const prefix = `${dir}/${WORKTREES_DIR}/`
  const name = path.startsWith(prefix) ? path.slice(prefix.length) : undefined
  return name !== undefined && WORKTREE_NAME.test(name) ? name : undefined
}

/**
 * What the tower recorded on a branch it cut: the base it was cut from, and the worktree name it was cut under. A fork
 * also records the snapshot it started from (`fork`) and the checkout that snapshot is of (`from`).
 */
export type TowerRecord = { base?: string; name?: string; fork?: string; from?: string }

const RECORD_KEY = /^branch\.(.+)\.tower(base|name|fork|from)$/

/**
 * `git config --get-regexp '^branch\..*\.tower(base|name|fork|from)$'`: every branch the tower cut, with its record.
 * Git lowercases the key's last part, never the branch name, which may hold dots.
 */
export const parseTowerRecords = (out: string): Map<string, TowerRecord> => {
  const records = new Map<string, TowerRecord>()
  for (const line of out.split('\n').filter(Boolean)) {
    const [key, value] = line.split(' ')
    const [, branch, field] = RECORD_KEY.exec(key)!
    records.set(branch, { ...records.get(branch), [field]: value })
  }
  return records
}

/**
 * Whether work could be lost here: `dirty` uncommitted files (tracked or not), `unpushed` commits on no remote. A
 * branch is `absorbed` when merging it into `against` would change nothing (merged, rebased or squashed in), or each of
 * its commits is in `against` as an equal patch, or either holds of origin's default. It is `carried` when it isn't
 * absorbed but each of its commits is in `against` as an equal patch or as a copy (`carriedOf`), some of them edited
 * when they landed.
 * `against` is its recorded base, or origin's default once that base is gone; `undefined` when there is neither.
 * `into` is origin's default when the branch is absorbed there but not into `against`: where a stacked branch landed.
 * `risk` names a few of the files and commits, for people.
 */
export type Exposure = { dirty: number; unpushed: number; absorbed: boolean; carried?: Carried; against?: string; into?: string; risk: string[] }

/** A branch landed as copies: `commits` of it are in its base, `edited` of them a different patch from the branch's. */
export type Carried = { commits: number; edited: number }

/**
 * A commit of `git log --left-right --cherry-mark <base>...<branch>`: `side` `<` only in the base, `>` only in the
 * branch, `=` an equal patch on the other side. `made`: its author ident and date, which git keeps through cherry-pick,
 * rebase and amend, and its subject: every worker commits as the user, often within the same second. `committed`: its
 * committer date, epoch seconds.
 */
export type Mark = { side: '<' | '>' | '='; commit: string; committed: number; made: string }

/**
 * What landing changed on a branch: per repo holding it, the base it landed on and each commit that landed edited, with
 * its copy and `git range-diff` between them.
 */
export type LandingRead = { branch: string; repos: { dir: string; against: string; edits: (Copy & { subject: string; rangeDiff: string })[] }[] }

/** A branch commit and the copy of it its base holds. */
type Copy = { commit: string; copy: string }

/**
 * Each branch commit without an equal patch in the base, paired with a base commit made alike (author, date and subject)
 * and committed no earlier than it, one copy per commit; `undefined` when any has none. A commit amended on the branch after
 * an older version of it landed is committed later than that copy, so it stays unlanded.
 */
export const copiesOf = (marks: Mark[]): Copy[] | undefined => {
  const copies = marks.filter((m) => m.side === '<')
  const taken = new Set<string>()
  const pairs: Copy[] = []
  for (const m of marks.filter((m) => m.side === '>')) {
    const copy = copies.find((c) => !taken.has(c.commit) && c.made === m.made && c.committed >= m.committed)
    if (!copy) return undefined
    taken.add(copy.commit)
    pairs.push({ commit: m.commit, copy: copy.commit })
  }
  return pairs
}

/** `marks` as `Carried`; `undefined` when a commit has no copy. `commits`: the branch's commits missing from the base. */
export const carriedOf = (marks: Mark[], commits: number): Carried | undefined => {
  const pairs = copiesOf(marks)
  return pairs && { commits, edited: pairs.length }
}

/**
 * `own`: the commits its branch gained since it was cut (its reflog's first entry); `createdAt`: when that branch was
 * created, in epoch ms (@since 2.%NEXT:tower%). Each `undefined` once git no longer says.
 */
type Cut = { own?: number; createdAt?: number }

/** What git said when it couldn't read a checkout, in place of what the checkout holds. */
type Unread = { unread: string }

export const isUnread = <T extends object>(tree: T): tree is Extract<T, Unread> => 'unread' in tree

/** Work only this worktree holds, or a worktree git couldn't read, which nothing says holds none. */
const atRisk = (tree: Exposure | Unread) => isUnread(tree) || tree.dirty > 0 || (tree.unpushed > 0 && !tree.absorbed && !tree.carried)

/** Its unpushed work is in its base only as copies, some of them edited: nothing uncommitted, and not absorbed. */
const isCarried = (tree: Exposure | Unread) => !isUnread(tree) && tree.dirty === 0 && tree.unpushed > 0 && !tree.absorbed && tree.carried !== undefined

/**
 * What git's worktree list and the tower's records say of one of its worktrees in one repo, which hold whether or not
 * the worktree itself can be read. `present`: its folder exists; git's `prunable` alone doesn't say so, it also lists a folder that lost its `.git` file. `from`: the checkout
 * it was forked from, for a fork. `against`: as in `Exposure`.
 */
type ListedTree = { name: string; path: string; branch?: string; head?: string; base?: string; from?: string; against?: string; present: boolean }

/** A worktree as git read it. */
export type ReadTree = ListedTree &
  Exposure &
  Cut & {
    /**
     * Files changed against the merge-base with its counted-from ref (its base, origin's default once that's gone, its
     * upstream, or `HEAD`), committed plus uncommitted, untracked included up to 300: what its Changes count under scope
     * `all`. Absent when it has no commit, or shares no history with that ref. @since 1.119
     */
    changed?: number
  }

/**
 * A worktree whose own read failed: `unread` is what git said, and `risk` says the same for people. It has no `dirty`,
 * `unpushed` or `absorbed`: its files and commits are unknown, and a count of none would read as clean. @since 1.158
 */
type UnreadTree = ListedTree & Unread & { risk: string[] }

export type TreeRead = ReadTree | UnreadTree

/**
 * A branch the tower cut that no worktree has checked out. `head`: its commit as read; `tree`: the worktree name it was
 * cut under, when recorded.
 */
export type BranchRead = Omit<Exposure, 'dirty'> & Cut & { branch: string; head: string; base: string; tree?: string }

/** A project dir that is no git repository. */
type NoRepo = { dir: string; at: number; git: false }

/**
 * A repo's refs, read before its checkouts: `at` as in `RepoRead`; `bases`: origin's branches as `origin/<x>`, its
 * default first, empty without an origin; `originHead`: that default, when the clone recorded it (`origin/HEAD`).
 */
type RepoRefs = { dir: string; at: number; git: true; bases: string[]; originHead: string | undefined }

/** What a project dir's first few git calls say: whether it is a repo, and its origin's branches. What a cut is offered from. */
export type RefsRead = NoRepo | RepoRefs

/**
 * What one project dir's git says, read without fetching: remote refs are as of the last fetch. `at`: when the facts
 * worktrees are judged by (the worktree list, the records, the refs) began to be read, epoch ms; a partial read that
 * keeps the last facts keeps their date, so it says nothing of what was made after. `main`: the main checkout's own
 * work.
 */
export type RepoRead = NoRepo | (RepoRefs & { main: MainRead; trees: TreeRead[]; kept: BranchRead[] })

/**
 * A project dir not yet read in full: its refs once they are read (`RefsRead`), and what git said when its last read
 * failed, which is tried again.
 */
export type FirstRead = { refs?: RefsRead; failed?: string }

/**
 * The main checkout's unlanded work: `dirty` files (tracked or not), and commits `ahead` of its upstream (none without
 * one). `unread` in place of its files when git couldn't read them, saying what git said.
 */
export type MainRead =
  | {
      dirty: number
      ahead: number
      /**
       * Files changed against the merge-base with its counted-from ref (its base, origin's default once that's gone, its
       * upstream, or `HEAD`), committed plus uncommitted, untracked included up to 300: what its Changes count under scope
       * `all`. Absent when it has no commit, or shares no history with that ref. @since 1.119
       */
      changed?: number
    }
  | (Unread & { ahead: number })

/**
 * `carried`: clean, its work landed only as copies, some edited (`isCarried`): removed by its own `remove`, never by
 * Tidy. `unread`: git couldn't read it in some repo (`UnreadTree`), so nothing says what it holds and it offers no verb
 * until it can be read (@since 1.158).
 */
export type WorktreeState = 'live' | 'lost' | 'unread' | 'at-risk' | 'carried' | 'removable'

/** `atRisk`: work only this repo's worktree holds, or nothing says it holds none (`UnreadTree`); its `risk` names which. */
export type FloorWorktreeRepo = ReadRepo | (Omit<UnreadTree, 'name'> & { dir: string; atRisk: boolean })

/** A repo of a worktree, as git read it. */
export type ReadRepo = Omit<ReadTree, 'name'> & { dir: string; atRisk: boolean }

export const wasRead = (repo: FloorWorktreeRepo): repo is ReadRepo => !isUnread(repo)

/** A worktree of a floor: its repos as git read them, who works in it, and what can be done to it. */
export type FloorWorktree = {
  name: string
  /** Its `name`, by which a floor's worktrees are diffed one by one in the board's changes. @since 2.192 */
  id: string
  repos: FloorWorktreeRepo[]
  /** The workers on duty and the shells whose cwd is inside any of its paths. */
  sessions: string[]
  state: WorktreeState
  actions: WorktreeAction[]
}

/** A branch kept with no worktree, as its floor lists it. */
export type FloorBranch = {
  name: string
  /** Its `name`, by which a floor's kept branches are diffed one by one in the board's changes. @since 2.192 */
  id: string
  repos: (Omit<BranchRead, 'branch'> & { dir: string })[]
  /** Absorbed in every repo that has it: deleting it loses nothing. */
  absorbed: boolean
  /** Not absorbed, but absorbed or carried in every repo that has it: deleted by its own `delete`, never by Tidy. */
  carried: boolean
  actions: BranchAction[]
}

/** A worker on duty or a shell, by the directory it runs in. */
export type Occupant = { id: string; cwd: string }

const inside = (cwd: string, path: string) => cwd === path || cwd.startsWith(`${path}/`)

/**
 * Lost first: a worktree with a folder missing is `lost` whoever is in it, a stranded worker or a resume about to
 * recut it (`sessions`), which only keeps it from being pruned. Then unread, also whoever is in it: a worker there is
 * what most needs telling. Then live: a worktree in use is never offered for removal, whatever else is true of it.
 */
const stateOf = (repos: FloorWorktreeRepo[], sessions: string[]): WorktreeState => {
  if (repos.some((r) => !r.present)) return 'lost'
  if (repos.some(isUnread)) return 'unread'
  if (sessions.length) return 'live'
  if (repos.some((r) => r.atRisk)) return 'at-risk'
  if (repos.some(isCarried)) return 'carried'
  return 'removable'
}

const gitReads = <R extends RefsRead>(reads: R[]) => reads.filter((r): r is Extract<R, { git: true }> => r.git)

/** One entry per name, across the project's repos, in name order. */
export const floorWorktrees = (project: string, reads: RepoRead[], occupants: Occupant[], recordsDiscards: boolean): FloorWorktree[] => {
  const repos = gitReads(reads).flatMap(({ dir, trees }) => trees.map(({ name, ...tree }) => ({ name, repo: { dir, ...tree, atRisk: atRisk(tree) } })))
  const names = [...new Set(repos.map((r) => r.name))].sort()
  return names.map((name) => {
    const own = repos.filter((r) => r.name === name).map((r) => r.repo)
    const sessions = occupants.filter((o) => own.some((r) => inside(o.cwd, r.path))).map((o) => o.id)
    const state = stateOf(own, sessions)
    return { name, id: name, repos: own, sessions, state, ...worktreeOffers(project, name, state, sessions.length > 0, own, recordsDiscards) }
  })
}

/** Kept branches by name, across the project's repos, in name order. */
export const floorBranches = (project: string, reads: RepoRead[]): FloorBranch[] => {
  const kept = gitReads(reads).flatMap(({ dir, kept }) => kept.map(({ branch, ...rest }) => ({ branch, repo: { dir, ...rest } })))
  const names = [...new Set(kept.map((k) => k.branch))].sort()
  return names.map((name) => {
    const repos = kept.filter((k) => k.branch === name).map((k) => k.repo)
    const absorbed = repos.every((r) => r.absorbed)
    const carried = !absorbed && repos.every((r) => r.absorbed || r.carried)
    return { name, id: name, repos, absorbed, carried, ...branchOffers(project, name, absorbed || carried) }
  })
}

/** The first directory whose refs rule out a cut, once every directory's refs have been read. */
export const cutBlocker = (reads: RefsRead[]) => {
  for (const r of reads) {
    if (!r.git) return { dir: r.dir, reason: 'not-git' as const }
    if (!r.bases.length) return { dir: r.dir, reason: 'no-origin-branch' as const }
  }
  return undefined
}

/** Origin's default branch when every repo of the project has the same one recorded: where a cut naming no base starts each. */
export const sharedDefault = (reads: RefsRead[]): string | undefined => {
  const heads = new Set(reads.map((r) => (r.git ? r.originHead : undefined)))
  return heads.size === 1 ? [...heads][0] : undefined
}

/** The bases a cut can name for every repo at once: origin's branches every repo of the project has, in the hub's order. Empty when their defaults differ and no other branch is shared. */
export const commonBases = (reads: RefsRead[]): string[] => {
  const repos = gitReads(reads)
  if (repos.length !== reads.length || !repos.length) return []
  return repos[0].bases.filter((base) => repos.every((r) => r.bases.includes(base)))
}

/**
 * The project's dirs as git read them, in the order given; `undefined` until every one has been read once.
 */
export const projectReads = (dirs: string[], repos: Map<string, RepoRead>): RepoRead[] | undefined => {
  const reads = dirs.map((dir) => repos.get(dir))
  return reads.every((r) => r !== undefined) ? (reads as RepoRead[]) : undefined
}

/**
 * The project's dirs' refs, in the order given: each dir's full read, else its refs read on their own (`firsts`);
 * `undefined` until every one has either.
 */
export const projectRefs = (dirs: string[], repos: Map<string, RepoRead>, firsts: Map<string, FirstRead>): RefsRead[] | undefined => {
  const refs = dirs.map((dir) => repos.get(dir) ?? firsts.get(dir)?.refs)
  return refs.every((r) => r !== undefined) ? (refs as RefsRead[]) : undefined
}

/** The project's dirs not yet read in full, in the order given, each with what git said when its last read failed. */
export const projectReading = (dirs: string[], repos: Map<string, RepoRead>, firsts: Map<string, FirstRead>): { dir: string; failed?: string }[] =>
  dirs.filter((dir) => !repos.has(dir)).map((dir) => {
    const failed = firsts.get(dir)?.failed
    return failed === undefined ? { dir } : { dir, failed }
  })

/**
 * The project's reads as they speak for a session started at `startedAt`: `undefined` while any of them is dated
 * before it, when the worktree the session runs in may have been cut after that read, and its absence there says
 * nothing.
 */
export const readsSince = (reads: RepoRead[] | undefined, startedAt: number): RepoRead[] | undefined =>
  reads?.every((r) => r.at >= startedAt) ? reads : undefined

/**
 * How a worktree `name` whose folders are gone comes back, by what git reads of every dir of its project (`reads`):
 * `lost`, git still lists it, its folders checked out again from their branches; `kept`, its branch outlived it,
 * checked out again; `fresh`, nothing of it is left, so it is cut again from origin's default, which loses nothing
 * because only landed work is removed with its branch; `none`, why it can't come back by itself.
 */
type Restore = { t: 'lost' } | { t: 'kept'; branch: string } | { t: 'fresh' } | { t: 'none'; why: string }

export const restoreOf = (reads: RepoRead[], name: string): Restore => {
  const repos = gitReads(reads)
  const bare = reads.find((r) => !r.git)
  if (bare) return { t: 'none', why: `${bare.dir} is not a git repository, so "${name}" can't be recut there` }
  const trees = repos.flatMap((r) => r.trees.filter((t) => t.name === name))
  if (trees.length) {
    if (trees.length < repos.length) return { t: 'none', why: `"${name}" is gone from some repos of its floor and lost in others: forget it from its floor, then try again` }
    const detached = trees.find((t) => !t.present && !t.branch)
    if (detached) return { t: 'none', why: `${detached.path} was on a detached HEAD, with no branch to recut it from: forget "${name}" from its floor, then try again` }
    return { t: 'lost' }
  }
  const kept = [...new Set(repos.flatMap((r) => r.kept.filter((k) => k.tree === name).map((k) => k.branch)))]
  if (kept.length > 1) return { t: 'none', why: `Several kept branches were cut as "${name}" (${kept.join(', ')}): recut one from its floor, then try again` }
  if (kept.length === 1) return { t: 'kept', branch: kept[0] }
  const headless = repos.find((r) => !r.originHead)
  if (headless) return { t: 'none', why: `${headless.dir} has no default branch of origin to recut "${name}" from: run \`git remote set-head origin --auto\` there, then try again` }
  return { t: 'fresh' }
}

/** The worktree a session in `cwd` works in, and the branch its repo has checked out there. */
export const treeAt = (reads: RepoRead[], cwd: string): TreeRead | undefined =>
  gitReads(reads)
    .flatMap((r) => r.trees)
    .find((t) => t.path === cwd)

/**
 * Where a checkout stands in one repo: its branch, its commits and what they leave unpushed. `tip` is its `head` itself
 * or a commit of its `dirty` uncommitted files on top of it; `unpushed` names the commits of it on no remote. `base`:
 * recorded when the tower cut `branch`; a branch it didn't cut is kept.
 */
export type CheckoutTip = { dir: string; branch?: string; base?: string; tip: string; head: string; dirty: number; unpushed: string[] }

