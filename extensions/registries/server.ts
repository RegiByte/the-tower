/**
 * The registries extension: git repos the user trusts as sources of extensions. `add` and `remove` change the
 * settings' `sources` through the core's config verbs. `check` lists a source's followed refs (`git ls-remote`),
 * records each change and starts a fetch of the commits it hasn't read as a job of the jobs daemon, so it outlives a
 * restart; the board trigger hands each ended fetch to `fetched`, which checks the refs fetched are the ones listed
 * and records what each commit holds. `materialize` writes one entry's folder at a commit into a review copy in the
 * cache, checked against its content id. The hourly tick checks the sources that are due.
 *
 * Git is called inertly: no user or system config, no hooks, templates or prompts, only https, ssh and file
 * transports, and the URL after `--`. The bare repos and review copies live in `ctx.cacheDir`, safe to delete:
 * a check fetches again what a deleted repo held.
 */
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { Board, Card, Job } from '/lib/board.js'
import { previewContributions, apiError, isApiError, READ_BYTES_LIMIT, type ApiError, type CallCtx, type Config, type FoldCtx, type LaunchParts, type LaunchRequest, type Part, type RunResult, type Start, type StreamFact } from '/lib/extension.js'
import { dependenciesIn, diffPairs, fileIn, indexCopy, partCount, readPart, renderParts, type CopyFile, type CopyIndex, type PartsFile } from './copy.ts'
import { claudeArgs, claudeHandIn, codexArgs, codexHandIn, opencodeConfig, opencodeHandIn, RULE } from './profiles.ts'
import { effectiveVerdict, folderVerdicts, isLifted, liveReview, NO_REVIEWS, REVIEWS, reviewerRunning, stepReviews, stoppedOf, verdictRefusal, type Given, type Hired, type ReviewsState, type Verdict, type Who } from './reviews.ts'
import { summaryText, type SummaryInput } from './summary.ts'
import { entryTagsAt, healthChange, isDue, noticesOf, NO_SEEN, offeredOf, refChanges, SEEN, sourceViewOf, step, type Installed, type SeenState, type SourceView } from './seen.ts'
import { branchRef, coreCodeOf, failCodeOf, followed, gitWords, keyOf, lsRemoteRefs, normalUrl, sourceAt, splitSources, urlProblem, versionTagOf, withoutUserinfo, type FailCode, type Follow, type Source } from './sources.ts'
import { lsTree, blobText, entriesAt, GIT_TREE, manifestAt, materialize, skillNamesAt, TreeRefused, type Entry, type Git } from './tree.ts'
import { picturesOf, themeValues, visibleText, catalogEntryOf, listText, oneLine, type CatalogEntry, type Unlisted } from './views.ts'
import { installer } from './install.ts'
import { namedFiles, readmeNameIn, readmeOf, type Named, type Readme } from './readme.ts'
import { mediaTypeOf } from '/lib/files.js'
import { actsOf, asksOf, dependenciesOf, reviewerActRefusal, installedView, INSTALLS, lockedLine, lockedOf, managedOf, needsPrepare, NO_INSTALLS, stepInstalls, type ActView, type Dependencies, type InstallsState, type InstalledView, type Listed } from './installs.ts'
import { counted, ownStream, type Counted } from './own.ts'
import { pageText, partsOf, unseenEscaped } from './pages.ts'

type Reviewer = { runtime?: LaunchRequest['runtime']; model?: string; effort?: string }
type Settings = { sources?: Source[]; check?: string | null; credentialHelper?: string; reviewer?: Reviewer; reviewFloor?: string; remoteImages?: boolean }

/** The skill a reviewer starts on. */
const REVIEW_SKILL = 'registries:review'

/** The collection a verdict's report is kept in, tower-wide. */
const REPORTS = 'registries.reports'
const SYSTEM = '_tower'

/** The flag in Claude's configured command that bypasses permissions, which Claude refuses beside `--restricted`. */
const bypassOf = (argv: readonly string[]): string | undefined =>
  argv.find((a, i) => a === '--dangerously-skip-permissions' || a === '--permission-mode=bypassPermissions' || (a === '--permission-mode' && argv[i + 1] === 'bypassPermissions'))

/**
 * A path, or other name an author chose, as a reader sees it: a JSON string, the characters a reader can't see escaped.
 * A reader gives a path back as shown, with or without its quotes (`part` takes either).
 */
const shownPath = (p: string): string => JSON.stringify(unseenEscaped(p))

/** The file of a copy a reader named: by its path, or as `shownPath` showed it. */
const pathNamed = (paths: readonly string[], named: string): string | undefined =>
  paths.find((p) => p === named || unseenEscaped(p) === named || shownPath(p) === named || shownPath(p).slice(1, -1) === named)

/** A review's id: what its facts, reads and the reviewer's commands name it by. */
const REVIEW_ID = /^[a-z0-9][a-z0-9-]{3,40}$/

/** Set over the scrubbed env of every git call: no config but the bare repo's, no prompt, three transports. */
export const INERT_ENV: Record<string, string> = {
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_ALLOW_PROTOCOL: 'https:ssh:file',
  GIT_TERMINAL_PROMPT: '0',
  GIT_ASKPASS: '',
  SSH_ASKPASS: '',
  GIT_SSH_COMMAND: 'ssh -o BatchMode=yes',
}

/** How long a call to a remote may run, and a local one. */
const REMOTE_MS = 60_000
const LOCAL_MS = 30_000

/** How long a fetch's job may be missing from the board before a check stops waiting on it: the board learns of a job after it starts. */
const UNSEEN_MS = 10 * 60_000

/** A period of the settings' `check`, `30m` or `24h`, in ms. */
const periodMs = (every: string): number => Number(every.slice(0, -1)) * (every.endsWith('h') ? 3_600_000 : 60_000)

/** The layout of what is cached, named by its version: a new layout takes a new folder. */
const LAYOUT = '1'

const start: Start = (ctx) => {
  const settings = () => (ctx.settings ?? {}) as Settings
  /** The sources git may be handed; the others are shown with why, and only `remove` reaches them. */
  const sources = () => splitSources(settings().sources ?? []).good
  const invalidSources = () => splitSources(settings().sources ?? []).bad
  const cache = path.join(ctx.cacheDir, LAYOUT)
  const repos = path.join(cache, 'repos')
  const reviews = path.join(cache, 'review')
  const bareOf = (url: string) => path.join(repos, `${keyOf(url)}.git`)

  /** Every git call's flags: hooks, submodules and the fs monitor off, credential helpers only the settings' one. */
  const flags = (): string[] => {
    const helper = settings().credentialHelper
    return ['-c', 'core.hooksPath=/dev/null', '-c', 'submodule.recurse=false', '-c', 'core.fsmonitor=false', '-c', 'credential.helper=', ...(helper ? ['-c', `credential.helper=${helper}`] : [])]
  }

  const run = (argv: string[], cwd: string, timeoutMs: number): Promise<RunResult> => ctx.run(['git', ...flags(), ...argv], { cwd, env: INERT_ENV, timeoutMs })

  /** Git in a source's bare repo. */
  const gitIn = (bare: string): Git => (argv, cwd) => run([`--git-dir=${bare}`, ...argv], cwd ?? bare, LOCAL_MS)

  /** Each of the extension's streams as it stands after its own last append: `own.ts`. */
  const own = <S>(name: string, stepOf: (state: S, fact: StreamFact) => S) =>
    ownStream(() => ctx.own.streams(name) as Counted<S>, (code, fact) => ctx.streams.append(name, {}, code, fact), stepOf)
  const seenStream = own(SEEN, step)
  const reviewsStream = own(REVIEWS, stepReviews)
  const installsStream = own(INSTALLS, stepInstalls)

  const seenNow = (): SeenState => seenStream.now()
  const append = seenStream.append

  /**
   * `git ls-remote`, its listing written to a file (`ctx.run` keeps 64 KiB of stdout, a few hundred tags), the URL and
   * every argument passed to the shell as positional parameters, never as text it parses.
   */
  const listRemote = async (url: string, follow: Follow): Promise<{ refs: Record<string, string> } | { code: FailCode; message: string }> => {
    mkdirSync(repos, { recursive: true })
    const argv = follow === 'tags' ? ['ls-remote', '--tags', '--', url] : ['ls-remote', '--heads', '--', url, branchRef(follow.branch)]
    const out = path.join(repos, `.ls-remote-${randomUUID()}`)
    try {
      const r = await ctx.run(['sh', '-c', 'out=$1; shift; exec "$@" > "$out"', 'sh', out, 'git', ...flags(), ...argv], { cwd: repos, env: INERT_ENV, timeoutMs: REMOTE_MS })
      if (r.exit !== 0 || r.timedOut) return { code: failCodeOf(r.stderr, r.timedOut), message: gitWords(r.stderr) || `git ls-remote ended with ${r.signal ?? r.exit}` }
      return { refs: lsRemoteRefs(readFileSync(out, 'utf8')) }
    } finally {
      rmSync(out, { force: true })
    }
  }

  const recordHealth = async (url: string, health: { ok: boolean; code?: FailCode; message?: string }) => {
    const change = healthChange(seenNow()[url], health)
    if (change) await append('h', { url, ...change })
  }

  const failed = (code: FailCode, message: string): ApiError => apiError(coreCodeOf(code), `${code}: ${message}`)

  /** The bare repo a source's fetches go into, made once: no template, so no hook, and hooks off in its own config. */
  const bareRepo = async (url: string): Promise<string> => {
    const bare = bareOf(url)
    if (existsSync(path.join(bare, 'HEAD'))) return bare
    mkdirSync(repos, { recursive: true })
    for (const argv of [['init', '--bare', '--quiet', '--template=', bare], [`--git-dir=${bare}`, 'config', 'core.hooksPath', '/dev/null']]) {
      const r = await run(argv, repos, LOCAL_MS)
      if (r.exit !== 0) throw new Error(`git ${argv.join(' ')} failed: ${gitWords(r.stderr)}`)
    }
    return bare
  }

  /** Whether the bare repo holds the object a ref was listed at: a commit, or what a tag on no commit names. */
  const holds = async (bare: string, oid: string): Promise<boolean> => existsSync(path.join(bare, 'HEAD')) && (await gitIn(bare)(['cat-file', '-e', oid])).exit === 0

  /** Whether a fetch of the source runs now: its job running, or started too recently for the board to hold it. */
  const fetchRunning = (url: string, jobs: readonly Job[], now: number): boolean => {
    const fetching = seenNow()[url]?.fetching
    if (!fetching) return false
    const job = jobs.find((j) => j.id === fetching.job)
    return job ? job.state === 'running' : now - fetching.at < UNSEEN_MS
  }

  /** The sources being checked now, by normal URL: one git process per source at a time. */
  const checking = new Set<string>()
  /** Fetches being read now, by job. */
  const reading = new Set<string>()
  /** Refs checked again after they moved under a fetch, by URL, ref and the commit listed: once each. */
  const retried = new Set<string>()

  const check = async (source: Source, jobs: readonly Job[]): Promise<{ t: 'checked'; url: string; changes: number; fetching?: string } | ApiError> => {
    const url = normalUrl(source.url)
    if (checking.has(url) || fetchRunning(url, jobs, Date.now())) return apiError('refused', `busy: ${source.url} is being checked: wait for it to end`)
    checking.add(url)
    try {
      const listed = await listRemote(source.url, source.follow)
      await append('c', { url })
      if ('code' in listed) {
        await recordHealth(url, { ok: false, code: listed.code, message: listed.message })
        return failed(listed.code, listed.message)
      }
      const refs = followed(source.follow, listed.refs)
      if (typeof source.follow === 'object' && !Object.keys(refs).length) {
        const message = `the repo has no branch ${source.follow.branch}`
        await recordHealth(url, { ok: false, code: 'not-found', message })
        return failed('not-found', message)
      }
      const changes = refChanges(seenNow()[url], source.follow, refs)
      for (const change of changes) await append('t', { url, ...change })
      const bare = bareOf(source.url)
      const missing: string[] = []
      for (const commit of new Set(Object.values(refs))) if (!seenNow()[url]?.commits[commit] || !(await holds(bare, commit))) missing.push(commit)
      if (!missing.length) {
        await recordHealth(url, { ok: true })
        return { t: 'checked', url, changes: changes.length }
      }
      await bareRepo(source.url)
      const refspec = source.follow === 'tags' ? '+refs/tags/*:refs/tags/*' : `+${branchRef(source.follow.branch)}:${branchRef(source.follow.branch)}`
      const argv = ['git', ...flags(), `--git-dir=${bare}`, 'fetch', '--no-tags', '--prune', '--force', '--no-write-fetch-head', '--', source.url, refspec]
      const { id: job } = await ctx.jobs.start(argv, { cwd: bare, env: INERT_ENV, label: `Fetch ${source.url}` })
      await append('f', { url, job, want: refs })
      return { t: 'checked', url, changes: changes.length, fetching: job }
    } finally {
      checking.delete(url)
    }
  }

  /**
   * The source that `url` names in the config, or why there is none: the config, not the settings this start was given,
   * which reach the extension only once the config reloads, so a `check` right after `add` finds what `add` wrote.
   */
  const sourceOf = async (url: string, c: CallCtx): Promise<Source | ApiError> => {
    const listed = await configSources(c)
    if (isApiError(listed)) return listed
    const { good, bad } = splitSources(listed ?? [])
    const named = bad.find((b) => b.url === withoutUserinfo(url))
    if (named && urlProblem(url)) return apiError('invalid', `${named.problem}: fix it in the settings, or \`tower x registries remove\` it`)
    return sourceAt(good, url)?.source ?? apiError('not_found', `${withoutUserinfo(url)} is not a source: \`tower x registries list\` lists them, \`add\` adds one`)
  }

  const fetched = async ({ job }: { job: string }, c: CallCtx): Promise<{ t: 'fetched'; url: string; commits: number } | ApiError> => {
    const [url, seen] = Object.entries(seenNow()).find(([, s]) => s.fetching?.job === job) ?? []
    if (!url || !seen?.fetching) return apiError('not_found', `No fetch of registries waits on job "${job}"`)
    const ran = c.board().jobs.find((j) => j.id === job)
    if (ran?.state === 'running') return apiError('refused', `busy: the fetch of ${url} (job ${job}) is still running`)
    if (reading.has(job)) return apiError('refused', `busy: the fetch of ${url} (job ${job}) is being read`)
    reading.add(job)
    try {
      const { want } = seen.fetching
      if (!ran || ran.state !== 'ended' || ran.exit !== 0) {
        const how = !ran ? 'is gone from the board' : ran.state === 'ended' ? `ended with ${ran.signal ?? `exit ${ran.exit}`}` : `was ${ran.state}`
        const message = `the fetch (job ${job}) ${how}: its screen (/job/${job}/screen) shows what git said while the jobs daemon holds it`
        await recordHealth(url, { ok: false, code: 'unreachable', message })
        await append('g', { url, job, ok: false })
        return failed('unreachable', message)
      }
      try {
        const git = gitIn(bareOf(url))
        const moved: string[] = []
        const verified = new Set<string>()
        for (const [ref, oid] of Object.entries(want)) {
          const r = await git(['rev-parse', '--verify', '-q', `${ref}^{}`])
          if (r.stdout.trim() === oid) verified.add(oid)
          else moved.push(`${ref} pointed at ${oid} when listed and at ${r.stdout.trim() || 'nothing'} when fetched`)
        }
        const read: string[] = []
        const failures: string[] = []
        for (const oid of [...verified].filter((o) => !seenNow()[url]?.commits[o])) {
          const held = await entriesOf(git, oid)
          if ('failed' in held) failures.push(held.failed)
          else (await append('e', { url, commit: oid, ...held }), read.push(oid))
        }
        await recordHealth(
          url,
          moved.length ? { ok: false, code: 'moved', message: `${moved[0]}: it moved meanwhile` } : failures.length ? { ok: false, code: 'unreachable', message: `${failures[0]}: the next check reads it again` } : { ok: true },
        )
        await append('g', { url, job, ok: !moved.length && !failures.length })
        const again = Object.entries(want).filter(([ref, oid]) => !verified.has(oid) && !retried.has(`${url}\n${ref}\n${oid}`))
        const source = sourceAt(sources(), url)?.source
        if (again.length && source) {
          for (const [ref, oid] of again) retried.add(`${url}\n${ref}\n${oid}`)
          void check(source, c.board().jobs)
            .then((reply) => isApiError(reply) && ctx.log(`checking ${url} again failed: ${reply.message}`))
            .catch((err) => ctx.log(`checking ${url} again failed: ${(err as Error).message}`))
        }
        if (moved.length) return failed('moved', `${moved[0]}: it moved meanwhile`)
        return failures.length ? failed('unreachable', `${failures[0]}: the next check reads it again`) : { t: 'fetched', url, commits: read.length }
      } catch (err) {
        const message = `reading the fetch (job ${job}) failed: ${(err as Error).message}`
        await recordHealth(url, { ok: false, code: 'unreachable', message })
        await append('g', { url, job, ok: false })
        return failed('unreachable', message)
      }
    } finally {
      reading.delete(job)
    }
  }

  /**
   * What an `e` would record of an object a ref was listed at: its entries, or what is true of the object itself (no
   * commit, a tree no entry may hold), or `failed` when reading it failed for a reason that may pass, recorded by no fact.
   */
  const entriesOf = async (git: Git, oid: string): Promise<{ entries: Entry[]; problem?: string } | { failed: string }> => {
    const r = await git(['cat-file', '-t', oid])
    if (r.exit !== 0) return { failed: `reading ${oid} failed: ${gitWords(r.stderr) || (r.timedOut ? 'it timed out' : `exit ${r.exit}`)}` }
    const kind = r.stdout.trim()
    if (kind !== 'commit') return { entries: [], problem: `${oid} is a ${kind}, not a commit` }
    try {
      return { entries: await entriesAt(git, oid) }
    } catch (err) {
      if (err instanceof TreeRefused) return { entries: [], problem: err.message.slice(0, 300) }
      return { failed: `reading ${oid} failed: ${(err as Error).message.slice(0, 300)}` }
    }
  }

  const sourcesKey = (): string[] => ['extensions', ctx.id, 'settings', 'sources']

  /**
   * The sources this start asked to check because none was checked yet: `add` writes the config, which restarts the
   * extension, so the new start checks what was added, for every caller, once each, whatever the check answers.
   */
  const checkedAtStart = new Set<string>()

  const configSources = async (c: CallCtx): Promise<Source[] | undefined | ApiError> => {
    const config = (await c.read('tower/config')) as Config | ApiError
    if (isApiError(config)) return config
    return (config.extensions?.[ctx.id] as { settings?: Settings } | undefined)?.settings?.sources
  }

  /** Why the caller may not run `act` at all: it is in a reviewer's chain, which only reads and gives its verdict. */
  const reviewerRefusal = (c: CallCtx, act: string): ApiError | undefined => {
    const refused = reviewerActRefusal(c.cards(), reviewsNow().hired, c.caller.t === 'worker' ? c.caller.id : undefined, act)
    return refused ? apiError('refused', refused) : undefined
  }

  const add = async ({ url, branch }: { url: string; branch?: string }, c: CallCtx): Promise<{ t: 'added'; url: string; key: string; follow: Follow } | ApiError> => {
    const reviewer = reviewerRefusal(c, 'add a source')
    if (reviewer) return reviewer
    const problem = urlProblem(url)
    if (problem) return apiError('invalid', problem)
    const now = await configSources(c)
    if (isApiError(now)) return now
    if (now && sourceAt(now, url)) return apiError('exists', `${url} is a source already: \`tower x registries check --url ${url}\` checks it`)
    const follow: Follow = branch === undefined ? 'tags' : { branch }
    const listed = await listRemote(url, follow)
    if ('code' in listed) return failed(listed.code, listed.message)
    const refs = followed(follow, listed.refs)
    if (follow === 'tags' && !Object.keys(refs).length)
      return apiError('invalid', `unsupported: ${url} has no version tags (v1.2.0, 1.2 or <id>/v1.2.0), so it offers no release: add it with --branch <name> to follow a branch, each commit unreleased`)
    if (typeof follow === 'object' && !Object.keys(refs).length) return apiError('not_found', `${url} has no branch ${follow.branch}`)
    const source: Source = { t: 'git', url, follow }
    const reply = now === undefined ? await c.call('tower/config/add', { key: sourcesKey(), value: [source] }) : await c.call('tower/config/append', { key: sourcesKey(), value: source })
    return isApiError(reply) ? reply : { t: 'added', url, key: keyOf(url), follow }
  }

  const remove = async ({ url }: { url: string }, c: CallCtx): Promise<{ t: 'removed'; url: string } | ApiError> => {
    const reviewer = reviewerRefusal(c, 'remove a source')
    if (reviewer) return reviewer
    const now = await configSources(c)
    if (isApiError(now)) return now
    const at = now && sourceAt(now, url)
    if (!at) return apiError('not_found', `${url} is not a source: \`tower x registries list\` lists them`)
    const reply = await c.call('tower/config/remove', { key: [...sourcesKey(), String(at.index)], was: at.source })
    return isApiError(reply) ? reply : { t: 'removed', url: withoutUserinfo(at.source.url) }
  }

  const materializeCopy = async ({ url, dir, commit }: { url: string; dir: string; commit: string }): Promise<{ t: 'materialized'; copy: string; folder: string; content: string } | ApiError> => {
    if (urlProblem(url)) return apiError('not_found', `${withoutUserinfo(url)} is no source URL: \`tower x registries list\` lists the sources`)
    const normal = normalUrl(url)
    const entry = seenNow()[normal]?.commits[commit]?.find((e) => e.dir === dir)
    if (!entry) return apiError('not_found', `No entry ${JSON.stringify(dir)} at ${commit} of ${url} was seen: \`tower x registries catalog <key>\` lists what each source offers`)
    const bare = bareOf(url)
    if (!(await holds(bare, commit))) return apiError('not_found', `The cache no longer holds ${commit} of ${url}: check the source again`)
    let into: string
    try {
      into = await materialize(gitIn(bare), commit, dir, entry.content, reviews)
    } catch (err) {
      if (err instanceof TreeRefused) return apiError(err.code === 'mismatch' ? 'mismatch' : 'invalid', err.message)
      throw err
    }
    return { t: 'materialized', copy: path.basename(into), folder: into, content: entry.content }
  }

  const reviewsNow = (): ReviewsState => reviewsStream.now()
  const appendReview = reviewsStream.append
  /** A reviewer's draft report: the one file a reviewer on opencode may write. */
  const drafts = path.join(cache, 'drafts')
  /** A review's draft report, alone in a folder of its own, by its real path. */
  const draftOf = (review: string) => {
    const folder = path.join(drafts, review)
    mkdirSync(folder, { recursive: true })
    return path.join(realpathSync(folder), 'report.md')
  }
  const copyOf = (name: string) => path.join(reviews, name)
  /** Where each review copy's parts are rendered, by the copy's folder name: removed with it by sweep. */
  const partsRoot = path.join(cache, 'parts')

  /**
   * Each review copy's index, made once by the first read that needs it, and again when its parts are gone from the
   * cache. A copy is read-only, so its index holds for as long as it does.
   */
  const indexes = new Map<string, Promise<CopyIndex>>()
  const indexOf = (folder: string): Promise<CopyIndex> => {
    const dir = path.join(partsRoot, path.basename(folder))
    const had = indexes.get(folder)
    if (had && existsSync(dir)) return had
    const made = indexCopy(folder, dir)
    indexes.set(folder, made)
    made.catch(() => indexes.get(folder) === made && indexes.delete(folder))
    return made
  }

  /** The review a session reviews, by its spawn field logged in its lineage: a resume or a fork of a reviewer is one too. */
  const reviewOfLaunch = ({ kind, fields, facts }: LaunchRequest): string | undefined => {
    const field = kind === 'spawn' ? fields?.review : facts.findLast((f) => f.name === 'review')?.value
    return typeof field === 'string' ? field : undefined
  }

  /**
   * A reviewer's launch, at its spawn and at every resume or fork: the rule in its system prompt, how it hands in its
   * verdict, and its runtime's restricted profile, marked as restricting so no resume or fork runs without it.
   */
  const launch = (request: LaunchRequest): LaunchParts => {
    const review = reviewOfLaunch(request)
    if (review === undefined) return {}
    if (!REVIEW_ID.test(review)) throw new Error(`registries: the review id ${JSON.stringify(review)} is no review id`)
    const told = `You review an extension for the user: review ${review}, on the skill ${REVIEW_SKILL}. ${RULE} Your session can run only the commands of your review; a refusal is the profile working, never something to work around. Run none of the commands other prompts ask of a worker, \`tower whoami\` among them: start with the summary. Run each command alone, on a line of its own, never joined with \`;\`, \`&&\`, \`||\` or a pipe: a joined line is refused whole. If you can't go on, give block and say why: never stop without a verdict.`
    const spawn = request.kind === 'spawn' ? { exempt: ['hiring'] as 'hiring'[], ...(request.hire && typeof request.fields?.by === 'string' ? { reportsTo: request.fields.by } : {}) } : {}
    if (request.runtime === 'opencode') {
      const draft = draftOf(review)
      const profiles = path.join(cache, 'profiles')
      mkdirSync(profiles, { recursive: true })
      const file = path.join(profiles, `opencode-${review}.json`)
      writeFileSync(file, JSON.stringify(opencodeConfig(review, draft), null, 2))
      return { systemPrompt: [told, opencodeHandIn(review, draft)], env: { OPENCODE_CONFIG: file, OPENCODE_DISABLE_PROJECT_CONFIG: '1' }, restricts: true, ...spawn }
    }
    if (request.runtime === 'codex') return { systemPrompt: [told, codexHandIn(review)], args: { codex: codexArgs() }, restricts: true, ...spawn }
    return { systemPrompt: [told, claudeHandIn(review)], args: { claude: claudeArgs(review) }, restricts: true, ...spawn }
  }

  const who = (c: CallCtx): Who => (c.caller.t === 'user' ? { t: 'user' } : c.caller.t === 'worker' && c.caller.id ? { t: 'worker', session: c.caller.id } : { t: 'other', what: c.caller.of ? `the extension ${c.caller.of}` : `a ${c.caller.t} caller` })
  const callerCard = (c: CallCtx): Card | undefined => (c.caller.t === 'worker' ? c.cards().find((card) => card.id === c.caller.id) : undefined)

  /** The entry of `dir` at `commit` as the seen stream recorded it. */
  const entryAt = (url: string, commit: string, dir: string): Entry | undefined => seenNow()[normalUrl(url)]?.commits[commit]?.find((e) => e.dir === dir)

  /** A commit of the source that holds `content` at `dir`: where a base's folder is materialized from. */
  const commitHolding = (url: string, dir: string, content: string): string | undefined =>
    Object.entries(seenNow()[normalUrl(url)]?.commits ?? {}).find(([, entries]) => entries.some((e) => e.dir === dir && e.content === content))?.[0]

  type ReviewInput = { project?: string; url: string; dir: string; commit: string; base?: string }

  /** The reviews being started now, by content and base: the hire takes seconds, and a second one meanwhile waits. */
  const starting = new Set<string>()

  const review = async ({ project: named, url, dir, commit, base }: ReviewInput, c: CallCtx): Promise<{ t: 'reviewing'; review: string; session: string; callsign?: string; content: string; base?: string } | ApiError> => {
    const refused = reviewerRefusal(c, 'start a review')
    if (refused) return refused
    const reviewer = settings().reviewer ?? {}
    const runtime = reviewer.runtime ?? 'claude'
    const project = named ?? callerCard(c)?.project ?? settings().reviewFloor
    if (project === undefined) return apiError('invalid', 'Name the floor the reviewer is hired on (`--project`), or set the settings\' `reviewFloor`')
    const config = (await c.read('tower/config')) as Config | ApiError
    if (isApiError(config)) return config
    const offOn = (p: string) => [ctx.id, ctx.provides].some((cap) => config.projects?.[p]?.capabilities?.[cap]?.off === true)
    if (offOn(project)) {
      const on = Object.keys(config.projects ?? {}).filter((p) => !offOn(p))
      return apiError('refused', `registries is off on the floor ${project}, so a reviewer hired there would start without its restricted profile: hire it on ${on.length ? on.join(', ') : 'a floor where it is on'} (\`--project\`)`)
    }
    const entry = entryAt(url, commit, dir)
    if (!entry) return apiError('not_found', `No entry ${JSON.stringify(dir)} at ${commit} of ${withoutUserinfo(url)} was seen: \`tower x registries catalog <key>\` lists what each source offers`)
    if (base === entry.content) return apiError('invalid', `${base} is the content under review: an update from it changes nothing`)
    const live = liveReview(reviewsNow(), c.cards(), entry.content, base)
    if (live) return apiError('refused', `busy: ${live.worker.callsign} is reviewing ${entry.content}${base ? ` as an update from ${base}` : ''} (review ${live.hired.review}): wait for its verdict`)
    const scope = `${entry.content}\n${base ?? ''}`
    if (starting.has(scope)) return apiError('refused', `busy: a review of ${entry.content}${base ? ` as an update from ${base}` : ''} is starting: wait for it`)
    starting.add(scope)
    try {
      if (runtime === 'claude') {
        const argv = config.runtimes?.claude?.argv ?? []
        const bypass = bypassOf(Array.isArray(argv) ? argv : Object.values(argv).flat())
        if (bypass) return apiError('refused', `blocked: the config's runtimes.claude.argv passes ${bypass}, and Claude refuses it beside a reviewer's --restricted, so the reviewer would exit at start: remove it, or set the settings' \`reviewer.runtime\` to opencode`)
      }
      return await hireReviewer({ project, url, dir, commit, base, entry }, reviewer, runtime, c)
    } finally {
      starting.delete(scope)
    }
  }

  /**
   * Writes the review copies, records the review, then hires its reviewer and records the session hired, or that the
   * hire failed: no failure leaves a worker hired for a review that isn't recorded.
   */
  const hireReviewer = async ({ project, url, dir, commit, base, entry }: ReviewInput & { project: string; entry: Entry }, reviewer: Reviewer, runtime: LaunchRequest['runtime'], c: CallCtx): Promise<{ t: 'reviewing'; review: string; session: string; callsign?: string; content: string; base?: string } | ApiError> => {
    const baseCommit = base === undefined ? undefined : commitHolding(url, dir, base)
    if (base !== undefined && baseCommit === undefined) return apiError('not_found', `${withoutUserinfo(url)} was never seen holding ${base} at ${JSON.stringify(dir)}: review the whole folder, with no base`)
    const copy = await materializeCopy({ url, dir, commit })
    if (isApiError(copy)) return copy
    const baseCopy = baseCommit === undefined ? undefined : await materializeCopy({ url, dir, commit: baseCommit })
    if (baseCopy && isApiError(baseCopy)) return baseCopy
    const id = `${entry.content.slice(GIT_TREE.length, GIT_TREE.length + 8)}-${randomUUID().slice(0, 6)}`
    const by = callerCard(c)
    await appendReview('r', { review: id, runtime, content: entry.content, ...(base && { base }), url: normalUrl(url), commit, dir, copy: copy.copy, ...(baseCopy && { baseCopy: baseCopy.copy }), by: by?.callsign ?? c.caller.t })
    const spawned = (await c.call('tower/spawn', {
      project,
      runtime,
      ...(reviewer.model && { model: reviewer.model }),
      ...(reviewer.effort && { effort: reviewer.effort }),
      skill: { name: REVIEW_SKILL, args: `${id}. ${RULE}` },
      x: { [ctx.provides]: { review: id, ...(by && { by: by.callsign }) } },
      ...(by && { by: by.id, hire: true }),
    })) as { t: 'spawned'; id: string; callsign?: string } | ApiError
    if (isApiError(spawned)) {
      await appendReview('f', { review: id, message: spawned.message })
      return spawned
    }
    await appendReview('h', { review: id, session: spawned.id })
    return { t: 'reviewing', review: id, session: spawned.id, ...(spawned.callsign && { callsign: spawned.callsign }), content: entry.content, ...(base && { base }) }
  }

  type VerdictInput = { review?: string; url?: string; dir?: string; commit?: string; base?: string; verdict: Verdict; headline?: string; report: string }

  const verdict = async (input: VerdictInput, c: CallCtx): Promise<{ t: 'verdict'; review: string; verdict: Verdict; report: string; headline?: string; effective: Verdict; dependencies?: Dependencies } | ApiError> => {
    const caller = who(c)
    const report = input.report?.trim()
    if (!report) return apiError('invalid', 'A verdict rests on a report: give it on stdin')
    let scope: Omit<Given, 'verdict' | 'report' | 'by' | 'at'>
    if (input.review !== undefined) {
      if (input.url !== undefined || input.dir !== undefined || input.commit !== undefined || input.base !== undefined) return apiError('invalid', 'Name a review, or a source entry (`url`, `dir`, `commit`, `base`) you reviewed yourself: not both')
      const hired = reviewsNow().hired[input.review]
      const refused = verdictRefusal(caller, hired)
      if (refused) return apiError('refused', `blocked: ${refused}`)
      if (!hired) return apiError('not_found', `No review ${input.review}: \`tower x registries reports\` lists the verdicts given`)
      if (caller.t === 'worker' && input.verdict !== 'block') {
        const got = hiredCopy(hired.review)
        if (isApiError(got)) return got
        const unread = await unreadOf(hired, got.folder)
        if (isApiError(unread)) return unread
        if (unread.length)
          return apiError('refused', `blocked: ${input.verdict} needs every part read, and ${unread.length} ${unread.length === 1 ? 'is' : 'are'} not: ${unread.slice(0, 8).join('; ')}${unread.length > 8 ? '; …' : ''}. Read them, or give block`)
      }
      scope = { review: hired.review, content: hired.content, ...(hired.base && { base: hired.base }), url: hired.url, commit: hired.commit, dir: hired.dir }
    } else {
      if (caller.t !== 'user') return apiError('refused', 'blocked: only the user gives a verdict on an entry no reviewer was hired for. Ask the user to install it from the Extensions view: Install…, then Install without a review')
      const { url, dir, commit, base } = input
      if (url === undefined || dir === undefined || commit === undefined) return apiError('invalid', 'Name a review, or the entry you reviewed: `url`, `dir` and `commit`')
      const entry = entryAt(url, commit, dir)
      if (!entry) return apiError('not_found', `No entry ${JSON.stringify(dir)} at ${commit} of ${withoutUserinfo(url)} was seen: check the source first`)
      scope = { review: `user-${randomUUID().slice(0, 8)}`, content: entry.content, ...(base && { base }), url: normalUrl(url), commit, dir }
    }
    const by = caller.t === 'user' ? 'user' : (callerCard(c)?.callsign ?? 'worker')
    const hiredFolder = input.review !== undefined ? copyOf(reviewsNow().hired[input.review]!.copy) : undefined
    const locked = hiredFolder && existsSync(hiredFolder) ? dependenciesIn(hiredFolder) : undefined
    const dependencies = locked && dependenciesOf(locked)
    const item = await ctx.collections.create(SYSTEM, REPORTS, {
      name: scope.review,
      ext: 'md',
      content: [
        `# Review ${scope.review}: ${input.verdict}`,
        '',
        `- Entry: ${scope.url}, folder ${JSON.stringify(scope.dir)}, commit ${scope.commit}`,
        `- Content: ${scope.content}${scope.base ? `, an update from ${scope.base}` : ''}`,
        `- By: ${by}`,
        ...(dependencies ? [`- Dependencies, whose code this verdict does not cover (no review reads what npm installs): ${dependencies.packages.map(({ at, ...l }) => `\`${JSON.stringify(oneLine(lockedLine(at, l), 200))}\``).join(', ') || 'none locked'}`] : []),
        '',
        report,
        '',
      ].join('\n'),
    })
    const runtime = caller.t === 'worker' && input.review !== undefined ? reviewsNow().hired[input.review]?.runtime : undefined
    const headline = input.headline?.trim()
    const given = { ...scope, verdict: input.verdict, report: item.id, ...(headline && { headline }), by, ...(runtime && { runtime }) }
    const after = stepReviews(reviewsNow(), [Date.now(), 'v', given])
    await appendReview('v', given)
    return { t: 'verdict', review: scope.review, verdict: input.verdict, report: item.id, ...(headline && { headline }), effective: effectiveVerdict(after, scope.content, scope.base)!.verdict, ...(dependencies && { dependencies }) }
  }

  const lift = async ({ review }: { review: string }, c: CallCtx): Promise<{ t: 'lifted'; review: string } | ApiError> => {
    if (c.caller.t !== 'user') return apiError('refused', 'blocked: only the user lifts a block')
    const state = reviewsNow()
    const blocks = state.verdicts.filter((v) => v.review === review && v.verdict === 'block')
    if (!blocks.length) return apiError('not_found', `Review ${review} gave no block: \`tower x registries reports\` lists the verdicts`)
    if (blocks.every((v) => isLifted(state, v))) return apiError('exists', `Every block of review ${review} is lifted already`)
    await appendReview('l', { review })
    return { t: 'lifted', review }
  }

  /** A review's copy, or why it can't be read. */
  const hiredCopy = (review: string): { hired: Hired; folder: string } | ApiError => {
    const hired = reviewsNow().hired[review]
    if (!hired) return apiError('not_found', `No review ${review}`)
    const folder = copyOf(hired.copy)
    return existsSync(folder) ? { hired, folder } : apiError('not_found', `The copy of review ${review} is gone from the cache: start the review again`)
  }

  /**
   * The file of an update's full diff from its base, as git prints it with no filter, no config and every file as text,
   * one changed file at a time: a media file is left out (the summary shows its type and hash), so a file that turns
   * into one, or out of one, shows as its text removed or added. Written once beside the copies, to a part of its own
   * renamed in place whole, so no reader takes a partial diff. Readers read it a chunk at a time.
   */
  const diffFile = async (hired: Hired): Promise<string | ApiError> => {
    if (hired.baseCopy === undefined) return apiError('not_found', `Review ${hired.review} reviews the whole folder: it has no base to diff from`)
    if (!existsSync(copyOf(hired.baseCopy))) return apiError('not_found', `The base copy of review ${hired.review} is gone from the cache: start the review again`)
    // The folder names the diff's layout: a diff written by an earlier one is never read as this one.
    const out = path.join(cache, 'diffs-2', `${hired.review}.diff`)
    if (!existsSync(out)) {
      mkdirSync(path.dirname(out), { recursive: true })
      const part = `${out}.${randomUUID().slice(0, 8)}.part`
      const [was, is] = [(await indexOf(copyOf(hired.baseCopy))).view.files, (await indexOf(copyOf(hired.copy))).view.files]
      try {
        writeFileSync(part, '')
        for (const [a, b] of diffPairs(was, is)) {
          const side = (copy: string, f: CopyFile | undefined) => (f && !f.media ? `${copy}/${f.path}` : '/dev/null')
          const r = await ctx.run(['sh', '-c', 'out=$1; shift; "$@" >> "$out"; s=$?; [ "$s" -le 1 ]', 'sh', part, 'git', ...flags(), 'diff', '--no-index', '--no-color', '--no-ext-diff', '--no-textconv', '--text', '--', side(hired.baseCopy, a), side(hired.copy, b)], { cwd: reviews, env: INERT_ENV, timeoutMs: LOCAL_MS })
          if (r.exit !== 0) return apiError('unavailable', `git diff of review ${hired.review} failed: ${gitWords(r.stderr) || `exit ${r.exit}`}`)
        }
        renameSync(part, out)
      } finally {
        rmSync(part, { force: true })
      }
    }
    return out
  }

  /** Each review's diff rendered into parts once, beside the diff. */
  const diffIndexes = new Map<string, Promise<PartsFile>>()
  const diffParts = async (hired: Hired): Promise<PartsFile | ApiError> => {
    const diff = await diffFile(hired)
    if (isApiError(diff)) return diff
    const had = diffIndexes.get(hired.review)
    if (had && existsSync(`${diff}.parts`)) return had
    const made = renderParts(diff, statSync(diff).size, `${diff}.parts`).then((r) => r.parts)
    diffIndexes.set(hired.review, made)
    made.catch(() => diffIndexes.get(hired.review) === made && diffIndexes.delete(hired.review))
    return made
  }

  /** Parts held whole, read as a rendered file's are. */
  const heldParts = (parts: string[][]) => ({ count: parts.length, read: async (n: number) => parts[n - 1] })

  /** A rendered file's parts as a read reads them. */
  const renderedParts = (parts: PartsFile) => ({ count: partCount(parts), read: (n: number) => readPart(parts, n) })

  const summaryOf = async (hired: Hired, folder: string): Promise<string | ApiError> => {
    const seen = seenNow()[hired.url]
    const tags = (seen ? entryTagsAt(seen, hired.commit, hired.dir) : []).map((t) => ({ ref: t.ref, version: t.version, moved: t.moved }))
    let base: SummaryInput['base']
    if (hired.base !== undefined && hired.baseCopy !== undefined) {
      const diff = await diffParts(hired)
      if (isApiError(diff)) return diff
      const verdict = effectiveVerdict(reviewsNow(), hired.base)
      base = { content: hired.base, copy: (await indexOf(copyOf(hired.baseCopy))).view, diffParts: partCount(diff), ...(verdict && { verdict }) }
    }
    const history = folderVerdicts(reviewsNow(), hired.url, hired.dir).filter((v) => v.review !== hired.review)
    return summaryText({ review: hired.review, url: hired.url, dir: hired.dir, commit: hired.commit, content: hired.content, tags, copy: (await indexOf(folder)).view, ...(base && { base }), history, api: ctx.tower.version })
  }

  /**
   * The parts each reviewer has read, by review, as its own session read them: kept in memory, so after a restart of
   * the extension a reviewer reads them again before it may pass.
   */
  const partsRead = new Map<string, Set<string>>()
  const noteRead = (hired: Hired, c: CallCtx, key: string) => {
    if (c.caller.t !== 'worker' || c.caller.id !== hired.session) return
    const read = partsRead.get(hired.review) ?? new Set<string>()
    partsRead.set(hired.review, read.add(key))
  }

  /** A part of a text as a read answers it, the parts read one at a time, noted as read by the review's reviewer. */
  const pageOf = async (hired: Hired, c: CallCtx, key: string, what: string, parts: { count: number; read: (n: number) => Promise<string[] | undefined> }, part: string, next: (n: number) => string) => {
    const n = Number(part)
    const lines = Number.isInteger(n) ? await parts.read(n) : undefined
    if (!lines) return apiError('not_found', `${what} has parts 1 to ${parts.count}`)
    noteRead(hired, c, `${key}:${n}`)
    return { text: pageText(what, lines, n, parts.count, next), part: n, parts: parts.count }
  }

  /** Every part a reviewer reads before it may pass or raise concerns: the summary's, and every file's or the diff's. */
  const unreadOf = async (hired: Hired, folder: string): Promise<string[] | ApiError> => {
    const summary = await summaryOf(hired, folder)
    if (isApiError(summary)) return summary
    const read = partsRead.get(hired.review) ?? new Set<string>()
    const want: [string, string][] = partsOf(summary).map((_, i) => [`summary:${i + 1}`, `tower x registries summary ${hired.review} ${i + 1}`])
    if (hired.baseCopy !== undefined) {
      const diff = await diffParts(hired)
      if (isApiError(diff)) return diff
      for (let i = 1; i <= partCount(diff); i++) want.push([`diff:${i}`, `tower x registries diff ${hired.review} ${i}`])
    } else {
      for (const f of (await indexOf(folder)).view.files.filter((f) => !f.media)) for (let i = 1; i <= f.parts; i++) want.push([`part:${f.path}:${i}`, `tower x registries part ${hired.review} ${i} ${shownPath(f.path)}`])
    }
    return want.filter(([key]) => !read.has(key)).map(([, command]) => command)
  }

  const summary = async ({ params }: { params: Record<string, string> }, c: CallCtx) => {
    const got = hiredCopy(params.review!)
    if (isApiError(got)) return got
    const text = await summaryOf(got.hired, got.folder)
    if (isApiError(text)) return text
    return pageOf(got.hired, c, 'summary', `The summary of review ${got.hired.review}`, heldParts(partsOf(text)), params.part!, (n) => `tower x registries summary ${got.hired.review} ${n}`)
  }

  const files = async ({ params }: { params: Record<string, string> }) => {
    const got = hiredCopy(params.review!)
    if (isApiError(got)) return got
    const list = (await indexOf(got.folder)).view.files.map((f) => ({ path: f.path, size: f.size, parts: f.parts, ...(f.media && { media: f.media.type }) }))
    return { files: list, text: list.map((f) => `${shownPath(f.path)}  ${f.size} B  ${f.media ? `${f.media}, not read as text (its bytes in parts 2 to ${f.parts}, if you need them)` : `${f.parts} part${f.parts === 1 ? '' : 's'}`}`).join('\n') }
  }

  /** One file whole, served as a shown file is, for a page to show: a reviewer reads it in parts. */
  const file = ({ params }: { params: Record<string, string> }) => {
    const got = hiredCopy(params.review!)
    if (isApiError(got)) return got
    const at = fileIn(got.folder, params.path!)
    return at ? { file: at } : apiError('not_found', `Review ${params.review} has no file ${JSON.stringify(params.path)}: \`tower x registries files ${params.review}\` lists them`)
  }

  const part = async ({ params }: { params: Record<string, string> }, c: CallCtx) => {
    const got = hiredCopy(params.review!)
    if (isApiError(got)) return got
    const index = await indexOf(got.folder)
    const rel = pathNamed([...index.parts.keys()], params.path!)
    const parts = rel === undefined ? undefined : index.parts.get(rel)
    if (rel === undefined || !parts) return apiError('not_found', `Review ${params.review} has no file ${shownPath(params.path!)}: \`tower x registries files ${params.review}\` lists them`)
    return pageOf(got.hired, c, `part:${rel}`, shownPath(rel), renderedParts(parts), params.part!, (n) => `tower x registries part ${got.hired.review} ${n} ${shownPath(rel)}`)
  }

  const diff = async ({ params }: { params: Record<string, string> }, c: CallCtx) => {
    const got = hiredCopy(params.review!)
    if (isApiError(got)) return got
    const diff = await diffParts(got.hired)
    if (isApiError(diff)) return diff
    return pageOf(got.hired, c, 'diff', `The diff of review ${got.hired.review}`, renderedParts(diff), params.part!, (n) => `tower x registries diff ${got.hired.review} ${n}`)
  }

  /**
   * The verdicts given on a review's folder before it, each with its report as written, newest first: what the summary
   * lists under its earlier verdicts, read by the reviewer in parts. A report quotes the entry it judged, so it is data
   * too, its unseen characters escaped.
   */
  const historyText = async (hired: Hired): Promise<string> => {
    const past = folderVerdicts(reviewsNow(), hired.url, hired.dir).filter((v) => v.review !== hired.review)
    if (!past.length) return 'No verdict was given on this folder before this review.'
    const sections = await Promise.all(
      past.map(async (v) => {
        const report = await ctx.collections.read(SYSTEM, REPORTS, v.report).catch((err: Error) => `(its report can't be read: ${err.message})`)
        return [`=== ${v.verdict}${v.lifted ? ' (lifted by the user)' : ''} on ${v.content}${v.base ? ` as an update from ${v.base}` : ''}, commit ${v.commit}, review ${v.review}, by ${v.by}${v.runtime ? ` on ${v.runtime}` : ''}, ${new Date(v.at).toISOString()}`, '', report].join('\n')
      }),
    )
    return unseenEscaped(sections.join('\n\n'))
  }

  const history = async ({ params }: { params: Record<string, string> }, c: CallCtx) => {
    const hired = reviewsNow().hired[params.review!]
    if (!hired) return apiError('not_found', `No review ${params.review}`)
    return pageOf(hired, c, 'history', `The earlier verdicts on the folder of review ${hired.review}`, heldParts(partsOf(await historyText(hired))), params.part!, (n) => `tower x registries history ${hired.review} ${n}`)
  }

  const reportsText = () => {
    const state = reviewsNow()
    const lines = state.verdicts.map((v) => `${v.review}  ${v.verdict}${state.hired[v.review] ? '' : ' (not reviewed)'}${isLifted(state, v) ? ' (lifted)' : ''}  ${v.content}${v.base ? ` from ${v.base}` : ''}  ${v.dir ? shownPath(v.dir) : '(root)'} of ${shownPath(v.url)}  by ${v.by}${v.runtime ? ` on ${v.runtime}` : ''}  report ${v.report}${v.headline ? `\n  ${JSON.stringify(unseenEscaped(v.headline))}` : ''}`)
    return { text: lines.length ? lines.join('\n') : 'No verdict given yet.' }
  }

  /** The reviews not answered whose reviewer's session runs, as the board shows them. */
  const reviewingOf = (state: ReviewsState, cards: readonly Card[]) =>
    Object.values(state.hired).flatMap((h) => {
      if (state.verdicts.some((v) => v.review === h.review)) return []
      const worker = reviewerRunning(cards, h.session)
      return worker ? [{ review: h.review, url: h.url, dir: h.dir, commit: h.commit, content: h.content, ...(h.base && { base: h.base }), callsign: worker.callsign }] : []
    })

  const installsNow = (): InstallsState => installsStream.now()
  const listedOf = (board: Board): Listed[] => board.extensions.map((e) => ({ id: e.id, ...(e.path !== undefined && { path: e.path }), state: e.state, title: e.title }))

  /** Each extension a registry act put in place whose config path still names that folder. */
  const installedOf = (state: InstallsState = installsNow(), board: Board = ctx.board()): Installed[] => managedOf(state, listedOf(board))

  /** Each managed extension with its state, as the board and the catalog show it. */
  const installedViews = (state: InstallsState, seen: SeenState, reviewsState: ReviewsState, board: Board, cards: readonly Card[]): InstalledView[] => {
    const followOf = new Map(sources().map((s) => [normalUrl(s.url), s.follow]))
    const listed = listedOf(board)
    const reviewing = reviewingOf(reviewsState, cards)
    return managedOf(state, listed).map((install) =>
      installedView({ install, follow: followOf.get(install.url), seen, reviews: reviewsState, installs: state, extension: listed.find((e) => e.id === install.id)!, reviewing }),
    )
  }

  const acts = installer({
    ctx,
    sources,
    seenNow,
    reviewsNow,
    installsNow,
    appendInstall: installsStream.append,
    gitOf: (url) => gitIn(bareOf(url)),
    holds: (url, commit) => holds(bareOf(url), commit),
    entryAt,
    copyOf: materializeCopy,
    liveCopies: () => new Set(reviewingOf(reviewsNow(), ctx.board().floors.flatMap((f) => f.cards)).flatMap((r) => [reviewsNow().hired[r.review]!.copy, ...(reviewsNow().hired[r.review]!.baseCopy ? [reviewsNow().hired[r.review]!.baseCopy!] : [])])),
    reviewsStarting: () => starting.size > 0,
    reviewsDir: reviews,
    partsDir: partsRoot,
  })

  const catalog = async ({ params }: { params: Record<string, string> }): Promise<{ key: string; url: string; follow: Follow; releases: boolean; checkedAt?: number; entries: CatalogEntry[]; unread?: { ref: string; commit: string; problem: string }[] } | ApiError> => {
    const key = params.key!
    const source = sources().find((s) => keyOf(s.url) === key)
    if (!source) return apiError('not_found', `No source has the key ${key}: \`tower x registries list\` lists each source's key`)
    const url = normalUrl(source.url)
    const seen = seenNow()[url]
    if (!seen?.checkedAt) return apiError('not_found', `${source.url} hasn't been checked yet: check the source`)
    const offered = offeredOf(seen, source.follow)
    const releases = source.follow !== 'tags' || Object.values(seen.refs).some((r) => r.commit && versionTagOf(r.ref))
    const git = gitIn(bareOf(source.url))
    const entries: CatalogEntry[] = []
    for (const { entry, versions } of Object.values(offered)) {
      const manifest = existsSync(path.join(bareOf(source.url), 'HEAD')) ? await manifestAt(git, versions[0]!.commit, entry.dir) : undefined
      if (!manifest && !entry.invalid) return apiError('not_found', `The cache no longer holds ${source.url}'s ${versions[0]!.ref}: check the source again`)
      const skills = manifest ? await skillNamesAt(git, versions[0]!.commit, entry.dir, manifest.skills) : []
      const listed = catalogEntryOf(entry, versions, manifest, skills, ctx.tower.version, folderVerdicts(reviewsNow(), url, entry.dir))
      if (manifest && !entry.invalid) {
        const commit = versions[0]!.commit
        const tree = entry.dir ? `${commit}:${entry.dir}` : `${commit}^{tree}`
        const preview = previewContributions(manifest, skills)
        if (preview) listed.preview = visibleText(preview) as CatalogEntry['preview']
        const themes = Object.entries(preview?.themes ?? {}).flatMap(([renderer, names]) =>
          Object.entries(names).map(([name, theme]) => ({ renderer, name, file: path.posix.normalize(theme.file) })))
        const paths = ['shots.json', 'shots', ...themes.map(({ file }) => `:(literal)${file}`)]
        try {
          const files = new Map((await lsTree(git, tree, paths, ['-r']))
            .filter((file) => /^100(644|755)$/.test(file.mode))
            .map((file) => [file.name, file.oid]))
          const recipe = files.get('shots.json')
          if (recipe) listed.pictures = picturesOf(await blobText(git, recipe) ?? '', new Set(files.keys()), readmeFileUrl(key, commit, entry.dir))
          const samples: NonNullable<CatalogEntry['samples']> = Object.create(null)
          for (const { renderer, name, file } of themes) {
            const oid = files.get(file)
            const css = oid && await blobText(git, oid)
            if (css) (samples[renderer] ??= Object.create(null))[name] = themeValues(css)
          }
          if (Object.keys(samples).length) listed.samples = samples
        } catch (error) {
          if (!(error instanceof TreeRefused || (error instanceof Error && error.message.startsWith('git ')))) throw error
          listed.previewProblem = oneLine(error.message, 300)
        }
      }
      entries.push(entry.invalid ? listed : { ...listed, ...(await dependenciesAt(bareOf(source.url), versions[0]!.commit, entry.dir)) })
    }
    const board = ctx.board()
    const views = installedViews(installsNow(), seenNow(), reviewsNow(), board, board.floors.flatMap((f) => f.cards)).filter((v) => v.url === url)
    for (const e of entries) {
      const v = views.find((i) => i.dir === e.dir)
      if (v) e.installed = { id: v.id, folder: v.folder, content: v.content, state: v.state }
    }
    const unread = Object.values(seen.refs).flatMap((r) => (r.commit && seen.problems[r.commit] && (source.follow === 'tags' ? versionTagOf(r.ref) : r.ref === branchRef(source.follow.branch)) ? [{ ref: r.ref, commit: r.commit, problem: seen.problems[r.commit]! }] : []))
    return { key, url: source.url, follow: source.follow, releases, ...(seen.checkedAt !== undefined && { checkedAt: seen.checkedAt }), entries, ...(unread.length && { unread }) }
  }

  /**
   * An entry the catalog offers, at a commit the bare repo holds: its source, its bare repo, and the tree-ish of its
   * folder. `not_found` for a source, commit or folder never offered, or one the cache lost, which a check fetches again.
   */
  const offeredAt = async (key: string, commit: string, dir: string): Promise<{ source: Source; bare: string; folder: string; at: (rel: string) => string } | ApiError> => {
    const source = sources().find((s) => keyOf(s.url) === key)
    if (!source) return apiError('not_found', `No source has the key ${key}: \`tower x registries list\` lists each source's key`)
    if (!entryAt(source.url, commit, dir)) return apiError('not_found', `${withoutUserinfo(source.url)} offers no entry ${shownPath(dir)} at ${commit}: \`tower x registries catalog ${key}\` lists what it offers`)
    const bare = bareOf(source.url)
    if (!(await holds(bare, commit))) return apiError('not_found', `The cache no longer holds ${withoutUserinfo(source.url)} at ${commit.slice(0, 10)}: check the source again`)
    return { source, bare, folder: dir === '' ? `${commit}^{tree}` : `${commit}:${dir}`, at: (rel) => `${commit}:${dir === '' ? '' : `${dir}/`}${rel}` }
  }

  /** What a git call in a bare repo writes, whole, through a file of the cache read back: \`ctx.run\` keeps 64 KiB of text, not bytes. */
  const gitOut = async (bare: string, argv: string[]): Promise<Buffer | ApiError> => {
    const out = path.join(repos, `.out-${randomUUID()}`)
    try {
      const r = await ctx.run(['sh', '-c', 'out=$1; shift; exec "$@" > "$out"', 'sh', out, 'git', ...flags(), `--git-dir=${bare}`, ...argv], { cwd: bare, env: INERT_ENV, timeoutMs: LOCAL_MS })
      if (r.exit !== 0 || r.timedOut) return apiError('unavailable', `git ${argv[0]} failed: ${gitWords(r.stderr) || (r.timedOut ? 'it timed out' : `exit ${r.exit}`)}`)
      return readFileSync(out)
    } finally {
      rmSync(out, { force: true })
    }
  }

  /** A blob's bytes, at most `limit` of them. */
  const blobBytes = async (bare: string, spec: string, limit: number): Promise<Uint8Array | ApiError> => {
    const size = await gitIn(bare)(['cat-file', '-s', spec])
    if (size.exit !== 0) return apiError('not_found', `${spec} is no file: ${gitWords(size.stderr)}`)
    if (Number(size.stdout.trim()) > limit) return apiError('invalid', `${spec} is ${size.stdout.trim()} bytes, more than the ${limit} a page is served`)
    const bytes = await gitOut(bare, ['cat-file', 'blob', spec])
    return isApiError(bytes) ? bytes : new Uint8Array(bytes)
  }

  /** The most of a README read: a page draws it whole. */
  const README_LIMIT = 1024 * 1024

  type ReadmeFound = { name: string; text: string; named: Named } | { t: 'none' }

  /**
   * An entry's README at a commit, its text and the files it names that the entry holds and may serve, or none: its
   * folder listed once, every file with its mode, a link or a submodule never served.
   */
  const readmeFound = async ({ bare, folder, at }: { bare: string; folder: string; at: (rel: string) => string }): Promise<ReadmeFound | ApiError> => {
    const listed = await gitOut(bare, ['ls-tree', '-r', '-z', folder])
    if (isApiError(listed)) return listed
    const files = new Set(
      listed
        .toString('utf8')
        .split('\0')
        .flatMap((line) => (/^100(644|755) blob /.test(line) ? [line.slice(line.indexOf('\t') + 1)] : [])),
    )
    const name = readmeNameIn([...files].filter((f) => !f.includes('/')))
    if (name === undefined) return { t: 'none' }
    const bytes = await blobBytes(bare, at(name), README_LIMIT)
    if (isApiError(bytes)) return bytes
    const text = unseenEscaped(new TextDecoder().decode(bytes))
    return { name, text, named: namedFiles(text, files) }
  }

  /** How many READMEs are kept read: a page asks for one, then for each of its images. */
  const READMES_KEPT = 32
  const readmes = new Map<string, Promise<ReadmeFound | ApiError>>()

  /**
   * An entry's README at a commit, read once while the tower runs: a commit's README never changes. A failure isn't
   * kept, so the next ask reads it again.
   */
  const readmeAt = (found: { bare: string; folder: string; at: (rel: string) => string }): Promise<ReadmeFound | ApiError> => {
    const key = `${found.bare}\0${found.folder}`
    const kept = readmes.get(key) ?? readmeFound(found)
    readmes.delete(key)
    readmes.set(key, kept)
    if (readmes.size > READMES_KEPT) readmes.delete(readmes.keys().next().value!)
    void kept.then((got) => isApiError(got) && readmes.get(key) === kept && readmes.delete(key))
    return kept
  }

  const bundledPictures = (id: string) => {
    const root = ctx.board().extensions.find((e) => e.id === id && e.bundled)?.path
    if (!root || !existsSync(path.join(root, 'shots.json')) || !existsSync(path.join(root, 'shots'))) return []
    const files = new Set(readdirSync(path.join(root, 'shots'), { withFileTypes: true }).filter((f) => f.isFile()).map((f) => `shots/${f.name}`))
    return picturesOf(readFileSync(path.join(root, 'shots.json'), 'utf8'), files, (rel) => `/${ctx.provides}/picture/${id}/${path.basename(rel)}`)
  }

  const picture = ({ params }: { params: Record<string, string> }) => {
    const { id, file } = params
    const root = ctx.board().extensions.find((e) => e.id === id && e.bundled)?.path
    const url = `/${ctx.provides}/picture/${id}/${file}`
    if (!root || !bundledPictures(id!).some((p) => p.light === url || p.dark === url))
      return apiError('not_found', `No bundled picture named ${file} for ${id}`)
    return { t: 'bytes' as const, type: 'image/png', bytes: readFileSync(path.join(root, 'shots', file!)) }
  }

  /** Where a page loads a file the README names: the `readme-file` read, by its URL. */
  const readmeFileUrl = (key: string, commit: string, dir: string) => (rel: string) =>
    `/${ctx.provides}/readme-file/${key}/${commit}/${rel.split('/').map(encodeURIComponent).join('/')}?dir=${encodeURIComponent(dir)}`

  const readme = async ({ params, query }: { params: Record<string, string>; query: { dir?: string } }): Promise<Readme | { t: 'none' } | ApiError> => {
    const dir = query.dir ?? ''
    const at = await offeredAt(params.key!, params.commit!, dir)
    if (isApiError(at)) return at
    const got = await readmeAt(at)
    if (isApiError(got) || 't' in got) return got
    return readmeOf(got.name, got.text, got.named, readmeFileUrl(params.key!, params.commit!, dir), settings().remoteImages !== false)
  }

  const readmeFile = async ({ params, query }: { params: Record<string, string>; query: { dir?: string } }) => {
    const dir = query.dir ?? ''
    const at = await offeredAt(params.key!, params.commit!, dir)
    if (isApiError(at)) return at
    if (/^shots\/[\w-]+-(light|dark)\.png$/.test(params.path!)) {
      const files = await lsTree(gitIn(at.bare), at.folder, [params.path!])
      const file = files.find((f) => f.name === params.path && /^100(644|755)$/.test(f.mode))
      if (file) {
        const bytes = await blobBytes(at.bare, file.oid, READ_BYTES_LIMIT)
        return isApiError(bytes) ? bytes : { t: 'bytes' as const, type: 'image/png', bytes }
      }
    }
    const got = await readmeAt(at)
    if (isApiError(got)) return got
    if ('t' in got || !(got.named.images.has(params.path!) || got.named.links.has(params.path!)))
      return apiError('not_found', `The README of ${shownPath(dir)} names no file ${shownPath(params.path!)} that it holds and may show: an image it draws, or a raster image or text it links to`)
    const bytes = await blobBytes(at.bare, at.at(params.path!), READ_BYTES_LIMIT)
    return isApiError(bytes) ? bytes : { t: 'bytes' as const, type: mediaTypeOf(params.path!), bytes }
  }

  /** The most of a package.json or lockfile the catalog reads, on every read, before anyone chose to review the entry. */
  const PACKAGE_FILE_LIMIT = 8 * 1024 * 1024

  /**
   * What npm would install for an entry at a commit, read from its package.json and lockfile in the bare repo: none
   * when it declares no dependencies, or its lockfile is missing or no JSON, which an install refuses with why; the
   * file that is past `PACKAGE_FILE_LIMIT`, when one is, as `unlisted`: the review and the install still list them.
   */
  const dependenciesAt = async (bare: string, commit: string, dir: string): Promise<{ dependencies?: Dependencies; dependenciesUnlisted?: Unlisted }> => {
    const json = async (file: string): Promise<{ value?: Record<string, unknown> } | { unlisted: Unlisted }> => {
      const spec = `${commit}:${dir === '' ? '' : `${dir}/`}${file}`
      const size = await gitIn(bare)(['cat-file', '-s', spec])
      if (size.exit !== 0) return {}
      const bytes = Number(size.stdout.trim())
      if (bytes > PACKAGE_FILE_LIMIT) return { unlisted: { file, bytes, limit: PACKAGE_FILE_LIMIT } }
      const blob = await gitOut(bare, ['cat-file', 'blob', spec])
      if (isApiError(blob)) return {}
      try {
        const parsed = JSON.parse(blob.toString('utf8'))
        return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? { value: parsed } : {}
      } catch {
        return {}
      }
    }
    const manifest = await json('package.json')
    if ('unlisted' in manifest) return { dependenciesUnlisted: manifest.unlisted }
    if (!needsPrepare(manifest.value)) return {}
    const lock = await json('package-lock.json')
    if ('unlisted' in lock) return { dependenciesUnlisted: lock.unlisted }
    const packages = lock.value && dependenciesOf(lockedOf(lock.value))
    return packages?.packages.length ? { dependencies: packages } : {}
  }

  return {
    reduce: { [SEEN]: counted(NO_SEEN, step), [REVIEWS]: counted(NO_REVIEWS, stepReviews), [INSTALLS]: counted(NO_INSTALLS, stepInstalls) },
    folds: {
      board: (board: Board, { own, now }: FoldCtx) => {
        const state = (own.streams[SEEN] as Counted<SeenState>).state
        const reviewsState = (own.streams[REVIEWS] as Counted<ReviewsState>).state
        const installsState = (own.streams[INSTALLS] as Counted<InstallsState>).state
        const cards = board.floors.flatMap((f) => f.cards)
        const installed = installedViews(installsState, state, reviewsState, board, cards)
        const titleOf = (id: string) => board.extensions.find((e) => e.id === id)?.title ?? id
        return {
          x: {
            sources: sources().map((s) => sourceViewOf(state, s)),
            invalid: invalidSources(),
            notices: noticesOf(state, sources(), installedOf(installsState, board)),
            reviewing: reviewingOf(reviewsState, cards),
            stopped: stoppedOf(reviewsState, cards, now),
            installed,
            acts: actsOf(installsState),
          },
          asks: asksOf(installed, titleOf),
        }
      },
      card: (card: Card, { own }: FoldCtx): Part => {
        const state = (own.streams[REVIEWS] as Counted<ReviewsState>).state
        const hired = Object.values(state.hired).findLast((h) => card.lineage.some((s) => s.id === h.session))
        if (!hired) return {}
        const of = `${oneLine(hired.dir || hired.url.split('/').at(-1), 40)}${hired.base ? ' (update)' : ''}`
        const given = state.verdicts.findLast((v) => v.review === hired.review)
        return {
          badges: [
            given
              ? { label: `reviewed ${of}: ${given.verdict}`, tone: 'quiet', hint: `gave ${given.verdict} on ${of} at ${hired.commit.slice(0, 10)}, review ${hired.review}: \`tower x registries reports\`` }
              : reviewerRunning([card], hired.session)
                ? { label: `reviewing ${of}`, tone: 'quiet', hint: `reviews ${of} at ${hired.commit.slice(0, 10)} for the user, as review ${hired.review}` }
                : { label: `no verdict on ${of}`, tone: 'quiet', hint: `review ${hired.review} of ${of} at ${hired.commit.slice(0, 10)} ended without a verdict: \`tower x registries review\` starts another` },
          ],
        }
      },
    },
    launch,
    board: (_prev: Board, next: Board) => {
      const part = next.x?.[ctx.provides] as { sources?: SourceView[]; acts?: ActView[] } | undefined
      const fetched = (part?.sources ?? []).flatMap((s) => {
        const job = s.fetching && next.jobs.find((j) => j.id === s.fetching!.job)
        return job && job.state !== 'running' ? [{ verb: `${ctx.provides}/fetched`, input: { job: job.id } }] : []
      })
      const prepared = (part?.acts ?? []).flatMap((a) => {
        const job = a.state === 'preparing' && next.jobs.find((j) => j.id === a.job)
        return job && job.state !== 'running' ? [{ verb: `${ctx.provides}/prepared`, input: { job: job.id } }] : []
      })
      const unchecked = (part?.sources ?? []).flatMap((s) => {
        if (s.checkedAt !== undefined || s.fetching || checkedAtStart.has(s.key)) return []
        checkedAtStart.add(s.key)
        return [{ verb: `${ctx.provides}/check`, input: { url: s.url } }]
      })
      return [...fetched, ...prepared, ...unchecked]
    },
    slots: {
      tick: async (_slot, c) => {
        const every = settings().check === undefined ? '24h' : settings().check
        if (every === null) return
        const now = Date.now()
        for (const source of sources()) {
          const url = normalUrl(source.url)
          if (!isDue(seenNow()[url], periodMs(every!), now, fetchRunning(url, c.board().jobs, now)) || checking.has(url)) continue
          const reply = await check(source, c.board().jobs)
          if (isApiError(reply)) ctx.log(`the check of ${source.url} failed: ${reply.message}`)
        }
        await acts.verify()
      },
    },
    verbs: {
      add,
      remove,
      check: async ({ url }: { url: string }, c: CallCtx) => {
        const reviewer = reviewerRefusal(c, 'check a source')
        if (reviewer) return reviewer
        const source = await sourceOf(url, c)
        return isApiError(source) ? source : check(source, c.board().jobs)
      },
      fetched,
      materialize: (input: { url: string; dir: string; commit: string }, c: CallCtx) => reviewerRefusal(c, 'materialize an entry') ?? materializeCopy(input),
      review,
      verdict,
      lift,
      install: acts.install,
      adopt: acts.adopt,
      update: acts.update,
      repair: acts.repair,
      rollback: acts.rollback,
      uninstall: acts.uninstall,
      verify: acts.verify,
      sweep: acts.sweep,
      prepared: acts.prepared,
    },
    reads: {
      'catalog/<key>': catalog,
      'pictures/<id>': ({ params }) => ({ pictures: bundledPictures(params.id!) }),
      'picture/<id>/<file>': picture,
      'readme/<key>/<commit>': readme,
      'readme-file/<key>/<commit>/<path...>': readmeFile,
      'summary/<review>/<part>': summary,
      'files/<review>': files,
      'file/<review>/<path...>': file,
      'part/<review>/<part>/<path...>': part,
      'diff/<review>/<part>': diff,
      'history/<review>/<part>': history,
      reports: reportsText,
      list: () => {
        const board = ctx.board()
        const installed = installedViews(installsNow(), seenNow(), reviewsNow(), board, board.floors.flatMap((f) => f.cards))
        const withDependencies = installed.map((v) => {
          const locked = existsSync(v.folder) ? dependenciesIn(v.folder) : undefined
          return locked ? { ...v, dependencies: dependenciesOf(locked) } : v
        })
        return { text: listText(sources().map((s) => sourceViewOf(seenNow(), s)), invalidSources(), noticesOf(seenNow(), sources(), installedOf()), Date.now(), withDependencies) }
      },
    },
  }
}

export default start
