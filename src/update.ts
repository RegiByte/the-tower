/**
 * `tower update`: moves this checkout to the newest release, a tag `vX.Y.Z` here or on `origin`, and refuses while
 * the tower or the jobs daemon, which it restarts, runs from another checkout (`updateRefusal`). It shows the notes
 * of the releases it passes, from their tags' messages, moves the checkout there (refused while tracked files have changes): a branch the
 * release descends from is fast-forwarded, anything else is checked out at the tag. It installs, builds the renderers
 * that ship built (`npm run build`), and restarts the tower when it was running. The host is never restarted, since that
 * ends every session: when a file the host's code is built from changed after the running host started (its control
 * socket was made), the update says so, after this update or any before it. The jobs daemon is restarted when its code
 * changed so and it runs no job, since a restart ends every running job; while one runs, the update says so instead.
 */
import { execFileSync } from 'node:child_process'
import { statSync } from 'node:fs'
import path from 'node:path'
import { updateRefusal } from './checkouts.ts'
import { bringDown, bringUp, checkoutHere, daemonsNamed, heldJobs, hostLive, JOBS_SCRIPT, REPO, runningCheckouts, startedPid, type Daemon } from './machine.ts'
import { towerPort } from './shared/model.ts'
import type { SystemPaths } from './shared/model.ts'
import { readConfig } from './system.ts'
import { withoutParentSession } from './shared/env.ts'
import { git, run, wholeTree } from './git.ts'
import { CliError } from './cli-error.ts'

const RELEASE = 'v*.*.*'
// PENDING from shared/versions.ts in git grep's extended regular expressions.
const PENDING_STAMP = String.raw`(^|[^0-9.])(0|[1-9][0-9]*)\.%NEXT:[a-z][a-z0-9-]*%`

/** The releases after `from` up to `to`, oldest first, out of `tags` sorted as versions; every one up to `to` without `from`. */
export const releasesBetween = (tags: string[], from: string | undefined, to: string): string[] =>
  tags.slice(from === undefined ? 0 : tags.indexOf(from) + 1, tags.indexOf(to) + 1)

/** A release's tag, and its notes: empty for a tag whose message is one line, or that has no message of its own. */
export type Release = { tag: string; notes: string }

// A lightweight tag's `contents` are its commit's message, so only an annotated tag's are read.
const RELEASE_FORMAT = '%(refname:lstrip=2)%00%(if:equals=tag)%(objecttype)%(then)%(contents:body)%(end)%00'

/** `git for-each-ref` output in `RELEASE_FORMAT`, in its order. */
export const releasesOf = (refs: string): Release[] => {
  const fields = refs.split('\0')
  return Array.from({ length: (fields.length - 1) / 2 }, (_, i) => ({ tag: fields[2 * i].trim(), notes: fields[2 * i + 1].trim() }))
}

/** What the update shows of `releases`, given oldest first: newest first, each under its tag. */
export const notesFor = (releases: Release[]): string =>
  releases
    .toReversed()
    .map(({ tag, notes }) => `## ${tag}\n\n${notes || `Notes in CHANGELOG.md at this tag: git show ${tag}:CHANGELOG.md`}`)
    .join('\n\n')

/** Commits the release lacks, on the branch the checkout is on or on the detached HEAD it is at (`sha`). */
export type LeftBehind = { t: 'branch'; branch: string; ahead: number } | { t: 'detached'; sha: string; ahead: number }

/**
 * How the checkout reaches the release, out of the state it is in: a branch the release descends from moves along
 * (fast-forward), so it stays a branch; anything else is checked out at the release, and the commits it has that the
 * release lacks (`ahead`) are named, since they stay on the branch the checkout leaves or, on a detached HEAD, on no
 * branch at all.
 */
export type Move = { t: 'fast-forward'; branch: string } | { t: 'checkout'; leftBehind?: LeftBehind }

export const moveTo = (branch: string | undefined, sha: string, ahead: number): Move =>
  branch !== undefined && ahead === 0
    ? { t: 'fast-forward', branch }
    : { t: 'checkout', leftBehind: ahead === 0 ? undefined : branch === undefined ? { t: 'detached', sha, ahead } : { t: 'branch', branch, ahead } }

/** What a checkout that leaves commits behind tells the user, so they can find them again. */
export const leftBehindNote = (left: LeftBehind, release: string): string =>
  left.t === 'branch'
    ? `${left.branch} has ${left.ahead} commit(s) ${release} lacks, so it was not moved: they stay on ${left.branch}, which this checkout left. Merge or rebase it onto ${release} to bring them along.`
    : `HEAD was detached at ${left.sha}, ${left.ahead} commit(s) ahead of ${release}: they are on no branch now. Keep them with \`git branch <name> ${left.sha}\`.`

/** Every file a daemon's code is built from, relative to the checkout, read from the imports of its `script`. */
const sourcesOf = async (script: string): Promise<string[]> => {
  const { build } = await import('esbuild')
  const { metafile } = await build({
    entryPoints: [script],
    absWorkingDir: REPO,
    bundle: true,
    platform: 'node',
    format: 'esm',
    packages: 'external',
    write: false,
    metafile: true,
    logLevel: 'silent',
  })
  return Object.keys(metafile.inputs)
}

const npm = (...args: string[]) => execFileSync('npm', args, { cwd: REPO, stdio: 'inherit', env: withoutParentSession(process.env) })

export async function update(paths: SystemPaths): Promise<void> {
  const [jobs, tower] = daemonsNamed(paths, towerPort(readConfig(paths.config)), ['jobs', 'tower'])
  const refusal = updateRefusal(await runningCheckouts([jobs, tower]), checkoutHere())
  if (refusal) throw new CliError(refusal.message, refusal.fix)
  // From origin by name: a bare fetch reads the branch's upstream, which may be a fork without the releases' tags.
  if ((await run(REPO, ['remote', 'get-url', 'origin'])).code !== 0)
    throw new CliError(`No origin remote in ${REPO}: tower update reads the releases from origin`, 'git remote add origin <the tower repository URL>, or rename the remote that is the tower repository to origin')
  await git(REPO, ['fetch', 'origin', '--tags', '--quiet'])
  const releases = releasesOf(await git(REPO, ['for-each-ref', `refs/tags/${RELEASE}`, '--sort=v:refname', `--format=${RELEASE_FORMAT}`]))
  const tags = releases.map((release) => release.tag)
  const newest = tags.at(-1)
  if (newest === undefined) throw new CliError(`No release tag (${RELEASE}) in ${REPO} or on origin`)
  const tag = `refs/tags/${newest}`
  if ((await run(REPO, ['merge-base', '--is-ancestor', tag, 'HEAD'])).code === 0) return console.log(`Up to date: this checkout has ${newest}, the newest release.`)
  const pending = await run(REPO, ['grep', '-qIE', PENDING_STAMP, tag, '--'])
  if (pending.code === 0) throw new CliError(`Refusing to update to ${newest}: the tag contains a pending version stamp`, 'Run tower update again when a newer release is available')
  if (pending.code !== 1) throw new CliError(`Could not check ${newest} for pending version stamps: ${pending.stderr.trim()}`)
  const described = await run(REPO, ['describe', '--tags', '--abbrev=0', '--match', RELEASE])
  const from = described.code === 0 ? described.stdout.trim() : undefined
  const passed = releasesBetween(tags, from, newest)
  console.log(`${from ?? 'this checkout'} → ${newest}\n\n${notesFor(releases.filter((release) => passed.includes(release.tag)))}\n`)
  if ((await git(REPO, ['status', '--porcelain', '--untracked-files=no'])).trim()) throw new CliError(`${REPO} has uncommitted changes: commit or stash them, then update again`)

  const branch = await run(REPO, ['symbolic-ref', '--short', '--quiet', 'HEAD'])
  const ahead = Number(await git(REPO, ['rev-list', '--count', `${tag}..HEAD`]))
  const move = moveTo(branch.code === 0 ? branch.stdout.trim() : undefined, (await git(REPO, ['rev-parse', '--short', 'HEAD'])).trim(), ahead)

  const towerUp = (await tower.holder()).t === 'ours' || (await startedPid(tower)) !== undefined
  if (towerUp) console.log(`tower: ${await bringDown(tower)}`)
  try {
    if (move.t === 'fast-forward') {
      await wholeTree(REPO, ['merge', '--ff-only', '--quiet', tag])
      console.log(`fast-forwarded ${move.branch} to ${newest}`)
    } else {
      await wholeTree(REPO, ['checkout', '--quiet', tag])
      console.log(`checked out ${newest}`)
    }
    npm('ci')
    // `npm ci` builds as it ends, unless the user's npm is set to run no scripts.
    npm('run', '-s', 'build')
  } finally {
    if (towerUp) console.log(`tower: ${await bringUp(tower)} · ${tower.where}`)
  }

  if (move.t === 'checkout' && move.leftBehind) console.log(`\n${leftBehindNote(move.leftBehind, newest)}`)
  await updateJobs(paths, jobs)
  if (!(await hostLive(paths))) return
  const changed = await changedSince(paths.control, 'src/host/main.ts')
  if (changed.length)
    console.log(
      `\nThe running host is older than this checkout (${changed.join(', ')}): it updates when restarted (tower down, then tower up), which ends every session and shell. Restart it when no session is mid-turn; sessions can be resumed.`,
    )
}

/** The files `script` is built from that changed after the daemon serving at `socket` started, when it made the socket. */
const changedSince = async (socket: string, script: string): Promise<string[]> => {
  const started = statSync(socket).birthtimeMs
  return (await sourcesOf(script)).filter((file) => statSync(path.join(REPO, file)).mtimeMs > started)
}

/** Restarts the jobs daemon when its code changed since it started and it runs no job; says why not otherwise. */
const updateJobs = async (paths: SystemPaths, jobs: Daemon) => {
  const held = await heldJobs(paths)
  if (!held) return console.log(`jobs: not running · tower up starts it`)
  const changed = await changedSince(jobs.where, JOBS_SCRIPT)
  if (!changed.length) return
  const running = held.filter((job) => job.endedAt === undefined)
  if (!running.length) {
    console.log(`jobs: ${await bringDown(jobs)}`)
    return console.log(`jobs: ${await bringUp(jobs)} · ${jobs.where}`)
  }
  console.log(
    `\nThe running jobs daemon is older than this checkout (${changed.join(', ')}), and runs ${running.length} job(s): it updates when restarted (tower down jobs, then tower up jobs), which ends every running job. Restart it once they end.`,
  )
}
