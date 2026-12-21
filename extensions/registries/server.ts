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
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import type { Board, Job } from '/lib/board.js'
import { apiError, isApiError, type ApiError, type CallCtx, type Config, type FoldCtx, type RunResult, type Start } from '/lib/extension.js'
import { healthChange, isDue, noticesOf, NO_SEEN, offeredOf, refChanges, SEEN, sourceViewOf, step, type Installed, type SeenState, type SourceView } from './seen.ts'
import { branchRef, coreCodeOf, failCodeOf, followed, gitWords, keyOf, lsRemoteRefs, normalUrl, sourceAt, splitSources, urlProblem, versionTagOf, withoutUserinfo, type FailCode, type Follow, type Source } from './sources.ts'
import { entriesAt, manifestAt, materialize, TreeRefused, type Entry, type Git } from './tree.ts'
import { catalogEntryOf, listText, type CatalogEntry } from './views.ts'

type Settings = { sources?: Source[]; check?: string | null; credentialHelper?: string }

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

  const seenNow = (): SeenState => ctx.own.streams(SEEN) as SeenState
  const append = (code: string, fact: Record<string, unknown>) => ctx.streams.append(SEEN, {}, code, fact)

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

  /** The source in the settings that `url` names, or why there is none. */
  const sourceOf = (url: string): Source | ApiError => {
    const bad = invalidSources().find((b) => b.url === withoutUserinfo(url))
    if (bad && urlProblem(url)) return apiError('invalid', `${bad.problem}: fix it in the settings, or \`tower x registries remove\` it`)
    return sourceAt(sources(), url)?.source ?? apiError('not_found', `${withoutUserinfo(url)} is not a source: \`tower x registries list\` lists them, \`add\` adds one`)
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
        const message = `the fetch (job ${job}) ${how}: \`tower job screen ${job}\` shows what git said while the jobs daemon holds it`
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

  const configSources = async (c: CallCtx): Promise<Source[] | undefined | ApiError> => {
    const config = (await c.read('tower/config')) as Config | ApiError
    if (isApiError(config)) return config
    return (config.extensions?.[ctx.id] as { settings?: Settings } | undefined)?.settings?.sources
  }

  const add = async ({ url, branch }: { url: string; branch?: string }, c: CallCtx): Promise<{ t: 'added'; url: string; key: string; follow: Follow } | ApiError> => {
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

  /** Installs, as B2 will record them. None yet. */
  const installedOf = (): Installed[] => []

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
      entries.push(catalogEntryOf(entry, versions, manifest, ctx.tower.version))
    }
    const unread = Object.values(seen.refs).flatMap((r) => (r.commit && seen.problems[r.commit] && (source.follow === 'tags' ? versionTagOf(r.ref) : r.ref === branchRef(source.follow.branch)) ? [{ ref: r.ref, commit: r.commit, problem: seen.problems[r.commit]! }] : []))
    return { key, url: source.url, follow: source.follow, releases, ...(seen.checkedAt !== undefined && { checkedAt: seen.checkedAt }), entries, ...(unread.length && { unread }) }
  }

  return {
    reduce: { [SEEN]: { init: NO_SEEN, step } },
    folds: {
      board: (_board: Board, { own }: FoldCtx) => {
        const state = own.streams[SEEN] as SeenState
        return { x: { sources: sources().map((s) => sourceViewOf(state, s)), invalid: invalidSources(), notices: noticesOf(state, sources(), installedOf()) } }
      },
    },
    board: (_prev: Board, next: Board) => {
      const views = ((next.x?.[ctx.provides] as { sources?: SourceView[] } | undefined)?.sources) ?? []
      return views.flatMap((s) => {
        const job = s.fetching && next.jobs.find((j) => j.id === s.fetching!.job)
        return job && job.state !== 'running' ? [{ verb: `${ctx.provides}/fetched`, input: { job: job.id } }] : []
      })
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
      },
    },
    verbs: {
      add,
      remove,
      check: async ({ url }: { url: string }, c: CallCtx) => {
        const source = sourceOf(url)
        return isApiError(source) ? source : check(source, c.board().jobs)
      },
      fetched,
      materialize: materializeCopy,
    },
    reads: {
      'catalog/<key>': catalog,
      list: () => ({ text: listText(sources().map((s) => sourceViewOf(seenNow(), s)), invalidSources(), noticesOf(seenNow(), sources(), installedOf()), Date.now()) }),
    },
  }
}

export default start
