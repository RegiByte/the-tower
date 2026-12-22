/**
 * Putting an entry in place, each act one verb: `install` a new id, `adopt` an id the config names by a path no act put
 * in place, `update` it to another reviewed version of the same
 * source and folder, `repair` it (the same content into a new folder), `rollback` to a folder an earlier act wrote,
 * `uninstall` it; `verify` the installed folders, `sweep` what nothing names. An act runs in order, each refusal with
 * its code: the verdict that stands for the content must be the one named and no block; the caller is never the
 * verdict's reviewer, a resume of it or a worker it hired; the act's shape (an id free, or the folder the caller saw);
 * the core's preview of the candidate and its declared folders; the `install.gate` hook, which fails closed. Then the
 * folder is written into the installations, prepared (`npm ci` as a job when it has dependencies), the verdict and the
 * caller checked again, so a block given meanwhile stops the act, its path written while the config still holds what
 * the caller read, and an `i` recorded. Acts on one id run one at a time.
 */
import { existsSync, readdirSync, readFileSync, rmSync, statSync, chmodSync } from 'node:fs'
import path from 'node:path'
import { apiError, isApiError, type ApiError, type CallCtx, type Config, type StartCtx } from '/lib/extension.js'
import { manifestRead, pathsIn } from './copy.ts'
import {
  baseOf, dependenciesOf, isAlias, misstated, reviewerActRefusal, givenOf, installOf, lockedLine, lockedOf, lockProblem, managedOf, missingFolders, needsPrepare, preparingOf, REGISTRY, reviewerChain,
  type Act, type Dependencies, type InstallFact, type InstallsState, type Listed, type Origin, type Preparing,
} from './installs.ts'
import { coveringVerdict, type Given, type ReviewsState } from './reviews.ts'
import { offeredOf, type SeenState } from './seen.ts'
import { normalUrl, sourceAt, withoutUserinfo, type Source } from './sources.ts'
import { widenedKeys } from './summary.ts'
import { oneLine } from './views.ts'
import { contentIdOf, materialize, removeFolder, setWritable, TreeRefused, type Entry, type Git } from './tree.ts'

/**
 * npm run inertly: no user config, a global config at a path no one but root may create, the npm registry alone, no
 * scripts, no audit or notices. npm refuses one file named for both.
 */
export const NPM_ENV: Record<string, string> = {
  NPM_CONFIG_USERCONFIG: '/dev/null',
  NPM_CONFIG_GLOBALCONFIG: '/var/empty/npmrc',
  NPM_CONFIG_REGISTRY: REGISTRY,
  NPM_CONFIG_IGNORE_SCRIPTS: 'true',
  NPM_CONFIG_AUDIT: 'false',
  NPM_CONFIG_FUND: 'false',
  NPM_CONFIG_UPDATE_NOTIFIER: 'false',
}

export const NPM_CI = ['npm', 'ci', '--ignore-scripts', '--omit=dev', '--no-audit', '--no-fund']

/** What the acts are given by the extension: its stores, its git, its review copies. */
export type InstallDeps = {
  ctx: StartCtx
  sources: () => Source[]
  seenNow: () => SeenState
  reviewsNow: () => ReviewsState
  installsNow: () => InstallsState
  /** Appends to the `installs` stream, read back at once by `installsNow`. */
  appendInstall: (code: string, fact: Record<string, unknown>) => Promise<void>
  gitOf: (url: string) => Git
  holds: (url: string, commit: string) => Promise<boolean>
  entryAt: (url: string, commit: string, dir: string) => Entry | undefined
  /** A fresh review copy of the entry, for the preview and the gate to read. */
  copyOf: (origin: { url: string; dir: string; commit: string }) => Promise<{ folder: string } | ApiError>
  /** The folders of review copies in use, by reviewers on duty: never swept. */
  liveCopies: () => Set<string>
  /** Whether a review is writing its copies and hiring its reviewer now: its `r`, which names the copies, comes after. */
  reviewsStarting: () => boolean
  reviewsDir: string
  /** Where each review copy's parts are rendered, by the copy's folder name. */
  partsDir: string
}

type Cards = Parameters<typeof reviewerChain>[0]

type Placed = { t: Act; id: string; folder: string; content: string; ref: string; commit: string; verdict: string; preparing?: string; dependencies?: Dependencies }

/**
 * The acknowledgement that the code of the dependencies npm installs is not reviewed: `install` and `update` bring new
 * content and take it from their caller (`by`, the user or the worker acting for them), or have none; `repair` and
 * `rollback` put content in place again that an earlier act brought (`earlier`).
 */
type Acknowledged = { by: string } | 'earlier' | undefined

const refusedConfig = (reply: ApiError): ApiError => (reply.code === 'changed' ? apiError('changed', `stale: the config changed since it was read: ${reply.message}`) : reply)

export const installer = ({ ctx, sources, seenNow, reviewsNow, installsNow, appendInstall, gitOf, holds, entryAt, copyOf, liveCopies, reviewsStarting, reviewsDir, partsDir }: InstallDeps) => {
  /** The ids an act runs on now: the rest of an act, once its job started, is held by its `p` fact. */
  const locked = new Set<string>()
  /** Jobs being read now, and those read since the extension started: the board trigger may hand one on again before its fact is folded. */
  const reading = new Set<string>()
  const read = new Set<string>()

  const listed = (): Listed[] => ctx.board().extensions.map((e) => ({ id: e.id, ...(e.path !== undefined && { path: e.path }), state: e.state, title: e.title }))

  const configEntry = async (c: CallCtx, id: string): Promise<{ path?: string; [key: string]: unknown } | undefined | ApiError> => {
    const config = (await c.read('tower/config')) as Config | ApiError
    if (isApiError(config)) return config
    return config.extensions?.[id] as { path?: string } | undefined
  }

  /**
   * The verdict an act on `content` rests on: the one standing for it (as an update from `base` when there is one),
   * which must be `named` when a caller named one, and no block.
   */
  const standingVerdict = (content: string, base: string | undefined, named: string | undefined): Given | ApiError => {
    const reviews = reviewsNow()
    if (named !== undefined && !givenOf(reviews, named)) return apiError('not_found', `No verdict was given on review ${named}: \`tower x registries reports\` lists the verdicts`)
    const standing = coveringVerdict(reviews, content, base)
    if (!standing) return apiError('not_found', `No verdict covers ${content}${base ? ` as an update from ${base}` : ''}: review it first (\`tower x registries review\`)`)
    if (standing.verdict === 'block') return apiError('refused', `blocked: review ${standing.review} blocked ${content}: read its report (\`tower x registries reports\`); only the user lifts a block`)
    if (named !== undefined && standing.review !== named)
      return apiError('changed', `stale: the verdict that stands for ${content}${base ? ` as an update from ${base}` : ''} is review ${standing.review} (${standing.verdict}), not ${named}: act on it`)
    return standing
  }

  /** Why the worker session `session` may not act on `verdict`: it is its reviewer, a resume or fork of it, or a worker it hired at any depth. */
  const chainRefusal = (cards: Cards, session: string | undefined, verdict: Given): ApiError | undefined => {
    const hired = reviewsNow().hired[verdict.review]
    if (!session || !hired) return undefined
    if (reviewerChain(cards, hired.session).has(session))
      return apiError('refused', `blocked: a reviewer, its resumes and the workers it hired never install on its own verdict (review ${verdict.review})`)
    return undefined
  }

  /** Who gave `acceptDependencies`: the user, or the worker by its callsign (its session when it has no card). */
  const acknowledgement = (c: CallCtx, accepted: boolean | undefined): Acknowledged => {
    if (accepted !== true) return undefined
    const session = workerOf(c)
    return { by: session ? (c.cards().find((card) => card.id === session)?.callsign ?? session) : c.caller.t }
  }

  const workerOf = (c: CallCtx): string | undefined => (c.caller.t === 'worker' && c.caller.id ? c.caller.id : undefined)

  const callerRefusal = (c: CallCtx, verdict: Given): ApiError | undefined => chainRefusal(c.cards(), workerOf(c), verdict)

  /** Why the caller may not run `act` at all: it is in a reviewer's chain. */
  const reviewerRefusal = (c: CallCtx, act: string): ApiError | undefined => {
    const refused = reviewerActRefusal(c.cards(), reviewsNow().hired, workerOf(c), act)
    return refused ? apiError('refused', refused) : undefined
  }

  /**
   * Why an act may no longer write its path, checked once everything before the write has run: no verdict covers its
   * content now, or a block does, or the verdict that stands now is the caller's own.
   */
  const stillCleared = (cards: Cards, session: string | undefined, content: string, base: string | undefined): ApiError | undefined => {
    const now = standingVerdict(content, base, undefined)
    if (isApiError(now)) return apiError(now.code, `${now.message} (given while the act ran: nothing was put in place)`)
    return chainRefusal(cards, session, now)
  }

  /** The ref that offers `commit` for `dir`: a version tag, or the branch followed. */
  const offeringRef = (source: Source, dir: string, commit: string): string | undefined => {
    const seen = seenNow()[normalUrl(source.url)]
    return seen ? offeredOf(seen, source.follow)[dir]?.versions.find((v) => v.commit === commit)?.ref : undefined
  }

  /**
   * The preflight of a copy: its manifest's id, its declared folders, its lockfile, then the core's preview of it
   * switched on, so an extension the config keeps off is checked as it would run once switched on, and the act keeps
   * it off.
   */
  const preflight = async (c: CallCtx, id: string, copy: string): Promise<{ manifest: Record<string, unknown>; dependencies?: Dependencies } | ApiError> => {
    const view = manifestRead(copy)
    if (!view.manifest) return apiError('invalid', `unsupported: ${view.manifestProblem ?? 'extension.json is no manifest'}`)
    if (view.manifest.id !== id) return apiError('invalid', `The entry's manifest names the id ${JSON.stringify(view.manifest.id)}, not ${id}`)
    const isFolder = (rel: string) => {
      const at = path.resolve(copy, rel)
      return at.startsWith(`${copy}${path.sep}`) && existsSync(at) && statSync(at).isDirectory()
    }
    const missing = missingFolders(view.manifest, isFolder)
    if (missing.length) return apiError('refused', `preflight: ${missing.join('; ')}`)
    const json = (file: string) => (existsSync(path.join(copy, file)) ? (JSON.parse(readFileSync(path.join(copy, file), 'utf8')) as Record<string, unknown>) : undefined)
    let lock: string | undefined
    let dependencies: Dependencies | undefined
    try {
      const pkg = json('package.json')
      const lockfile = json('package-lock.json')
      lock = lockProblem(pkg, lockfile, pathsIn(copy))
      if (!lock && needsPrepare(pkg)) dependencies = dependenciesOf(lockedOf(lockfile!))
    } catch (err) {
      lock = `unsupported: package.json or package-lock.json is no JSON: ${(err as Error).message}`
    }
    if (lock) return apiError('invalid', lock)
    const preview = (await c.read('tower/extensions/preview', {}, { id, path: copy, entry: '{"off":false}' })) as
      | { state: string; problems: { code?: string; message: string }[]; affected: { id: string; state: string; was: string; problems: { message: string }[] }[] }
      | ApiError
    if (isApiError(preview)) return preview
    if (preview.state !== 'accepted') return apiError('refused', `preflight: the tower would leave ${id} ${preview.state}: ${preview.problems.map((p) => p.message).join('; ') || 'no reason given'}`)
    const broken = preview.affected.filter((a) => a.was === 'accepted' && a.state !== 'accepted')
    if (broken.length) return apiError('refused', `preflight: ${id} would leave ${broken.map((a) => `${a.id} ${a.state} (${a.problems.map((p) => p.message).join('; ')})`).join(', ')}`)
    return { manifest: view.manifest, ...(dependencies && { dependencies }) }
  }

  /**
   * The refusal of content whose dependencies the caller didn't acknowledge: their code is never reviewed. Every alias
   * is named, however many packages there are, since a package under another's name is what a short list would hide.
   */
  const unacknowledged = (id: string, dependencies: Dependencies): ApiError => {
    const { packages } = dependencies
    const aliases = packages.filter(({ at, ...l }) => isAlias(at, l)).length
    const shown = packages.slice(0, Math.max(8, packages.filter(({ at, ...l }) => misstated(at, l) > 0).length))
    const named = shown.map(({ at, ...l }) => oneLine(lockedLine(at, l), 160)).join('; ')
    return apiError(
      'refused',
      `blocked: npm would install ${packages.length} package${packages.length === 1 ? '' : 's'} for ${id} whose code no review read${aliases ? `, ${aliases} of them under another package's name` : ''} (${named}${packages.length > shown.length ? '; …' : ''}). The verdict covers its own folder only. --acceptDependencies is the caller's acknowledgement that this code is not reviewed, recorded with who gave it: give it once the list was read (the review's summary, under Dependencies), and a worker on the user's word`,
    )
  }

  /** The `install.gate` hook: every answerer must answer `{ok: true}`, and a failed answer refuses. */
  const gate = async (payload: Record<string, unknown>): Promise<ApiError | undefined> => {
    const answers = await ctx.raise('install.gate', payload)
    for (const a of answers) {
      if (!a.ok) return apiError('refused', `blocked: the install gate failed in ${a.cap}, which refuses the install: ${a.message}`)
      const answer = a.answer as { ok: boolean; message?: string }
      if (answer.ok !== true) return apiError('refused', `blocked: ${a.cap} refused the install: ${answer.message ?? 'no reason given'}`)
    }
    return undefined
  }

  /** The path written: `config/add` of the entry for a new id, else `config/set` of its path while it is still `was`. */
  const writePath = async (c: CallCtx | StartCtx, id: string, folder: string, was: string | null): Promise<ApiError | undefined> => {
    const reply = was === null ? await c.call('tower/config/add', { key: ['extensions', id], value: { path: folder } }) : await c.call('tower/config/set', { key: ['extensions', id, 'path'], value: folder, was })
    return isApiError(reply) ? refusedConfig(reply) : undefined
  }

  /**
   * The act's common steps after its own checks: the preview and the gate on a fresh review copy, then the folder
   * written into the installations, prepared and named by the config. The id is held throughout.
   */
  const putInPlace = async (c: CallCtx, act: Act, id: string, origin: Origin, verdict: Given, base: string | undefined, was: string | null, acknowledged: Acknowledged, installedManifest?: Record<string, unknown>): Promise<Placed | ApiError> => {
    if (locked.has(id)) return apiError('refused', `busy: an act on ${id} is running: wait for it to end`)
    const waiting = preparingOf(installsNow(), id)
    if (waiting) return apiError('refused', `busy: ${id}'s ${waiting.act} waits on npm ci (job ${waiting.job}): wait for it to end`)
    locked.add(id)
    let dependencies: Dependencies | undefined
    try {
      const copy = await copyOf(origin)
      if (isApiError(copy)) return copy
      try {
        const checked = await preflight(c, id, copy.folder)
        if (isApiError(checked)) return checked
        if (checked.dependencies && acknowledged === undefined) return unacknowledged(id, checked.dependencies)
        dependencies = checked.dependencies
        const refused = await gate({
          act,
          id,
          url: origin.url,
          ref: origin.ref,
          commit: origin.commit,
          dir: origin.dir,
          content: origin.content,
          path: copy.folder,
          manifest: checked.manifest,
          widening: installedManifest ? widenedKeys(installedManifest, checked.manifest) : [],
          verdict: { review: verdict.review, verdict: verdict.verdict, ...(verdict.base && { base: verdict.base }) },
        })
        if (refused) return refused
      } finally {
        removeFolder(copy.folder)
      }
      let folder: string
      try {
        folder = await materialize(gitOf(origin.url), origin.commit, origin.dir, origin.content, ctx.installationsDir)
      } catch (err) {
        if (err instanceof TreeRefused) return apiError(err.code === 'mismatch' ? 'mismatch' : 'invalid', err.message)
        throw err
      }
      const facts = { id, act, folder, ...origin, verdict: verdict.review, ...(dependencies && typeof acknowledged === 'object' && { acknowledgedBy: acknowledged.by }) }
      if (needsPrepare(json(folder, 'package.json'))) {
        chmodSync(folder, statSync(folder).mode | 0o200)
        const { id: job } = await ctx.jobs.start(NPM_CI, { cwd: folder, env: NPM_ENV, label: `Prepare ${id} (npm ci)` })
        const by = workerOf(c)
        await appendInstall('p', { ...facts, job, was, ...(base && { base }), ...(by && { by }) })
        return { t: act, id, folder, content: origin.content, ref: origin.ref, commit: origin.commit, verdict: verdict.review, preparing: job, ...(dependencies && { dependencies }) }
      }
      const failed = stillCleared(c.cards(), workerOf(c), origin.content, base) ?? (await writePath(c, id, folder, was))
      if (failed) {
        removeFolder(folder)
        return failed
      }
      await appendInstall('i', facts)
      return { t: act, id, folder, content: origin.content, ref: origin.ref, commit: origin.commit, verdict: verdict.review, ...(dependencies && { dependencies }) }
    } finally {
      locked.delete(id)
    }
  }

  const sourceFor = (url: string): Source | ApiError =>
    sourceAt(sources(), url)?.source ?? apiError('not_found', `${withoutUserinfo(url)} is not a source: add it again (\`tower x registries add\`), then check it`)

  /** The entry an act installs, at a commit the source offers for its folder. */
  const offeredEntry = (source: Source, dir: string, commit: string): { entry: Entry; ref: string } | ApiError => {
    const entry = entryAt(source.url, commit, dir)
    if (!entry) return apiError('not_found', `No entry ${JSON.stringify(dir)} at ${commit} of ${withoutUserinfo(source.url)} was seen: \`tower x registries catalog <key>\` lists what each source offers`)
    if (entry.invalid !== undefined || entry.id === undefined) return apiError('invalid', `unsupported: the entry at ${commit} has no valid manifest: ${entry.invalid ?? 'it names no id'}`)
    const ref = offeringRef(source, dir, commit)
    if (!ref) return apiError('refused', `${commit} is not offered for ${JSON.stringify(dir)}: only a version the source's tags (or its followed branch) offer is installed`)
    return { entry, ref }
  }

  const install = async ({ url, dir, commit, verdict: named, acceptDependencies }: { url: string; dir: string; commit: string; verdict: string; acceptDependencies?: boolean }, c: CallCtx): Promise<Placed | ApiError> => {
    const reviewer = reviewerRefusal(c, 'install')
    if (reviewer) return reviewer
    const source = sourceFor(url)
    if (isApiError(source)) return source
    const offered = offeredEntry(source, dir, commit)
    if (isApiError(offered)) return offered
    const id = offered.entry.id!
    const verdict = standingVerdict(offered.entry.content, undefined, named)
    if (isApiError(verdict)) return verdict
    const caller = callerRefusal(c, verdict)
    if (caller) return caller
    const held = await configEntry(c, id)
    if (isApiError(held)) return held
    if (held !== undefined || ctx.board().extensions.some((e) => e.id === id))
      return apiError('exists', `The id ${id} is held already${held?.path ? ` by ${held.path}` : ''}: \`update\` a managed one, \`adopt\` one it names by a folder of its own, or uninstall it first`)
    return putInPlace(c, 'install', id, { url: normalUrl(source.url), ref: offered.ref, commit, dir, content: offered.entry.content }, verdict, undefined, null, acknowledgement(c, acceptDependencies))
  }

  /**
   * An entry put in place for an id the config already names by a folder no registry act put there (a copy of an
   * example, a checkout): only its path is rewritten, so its settings, guidance and every other key stay.
   */
  const adopt = async ({ url, dir, commit, from, verdict: named, acceptDependencies }: { url: string; dir: string; commit: string; from: string; verdict: string; acceptDependencies?: boolean }, c: CallCtx): Promise<Placed | ApiError> => {
    const reviewer = reviewerRefusal(c, 'adopt')
    if (reviewer) return reviewer
    const source = sourceFor(url)
    if (isApiError(source)) return source
    const offered = offeredEntry(source, dir, commit)
    if (isApiError(offered)) return offered
    const id = offered.entry.id!
    const verdict = standingVerdict(offered.entry.content, undefined, named)
    if (isApiError(verdict)) return verdict
    const caller = callerRefusal(c, verdict)
    if (caller) return caller
    const held = await configEntry(c, id)
    if (isApiError(held)) return held
    if (held?.path === undefined) return apiError('not_found', `The config names no folder for ${id}: \`install\` a new one`)
    if (held.path !== from) return apiError('changed', `stale: ${id} runs ${held.path} now, not ${from}: read it again`)
    if (installOf(installsNow(), id, held.path)) return apiError('invalid', `${id} runs ${held.path}, which a registry act put in place: \`update\` it`)
    return putInPlace(c, 'adopt', id, { url: normalUrl(source.url), ref: offered.ref, commit, dir, content: offered.entry.content }, verdict, undefined, held.path, acknowledgement(c, acceptDependencies), manifestOf(held.path))
  }

  /** The managed install `id` runs, read with the folder the config names now, which must be `from` when given. */
  const managed = async (c: CallCtx, id: string, from: string | undefined): Promise<{ install: InstallFact; path: string } | ApiError> => {
    const held = await configEntry(c, id)
    if (isApiError(held)) return held
    if (held?.path === undefined) return apiError('not_found', `No extension ${id} is installed from a folder: \`tower extensions\` lists them`)
    if (from !== undefined && held.path !== from) return apiError('changed', `stale: ${id} runs ${held.path} now, not ${from}: read it again`)
    const install = installOf(installsNow(), id, held.path)
    if (!install) return apiError('refused', `${id} runs ${held.path}, which no registry act put in place: \`adopt\` a reviewed version of it first`)
    return { install, path: held.path }
  }

  const manifestOf = (folder: string) => (existsSync(folder) ? manifestRead(folder).manifest : undefined)

  const update = async ({ id, from, commit, verdict: named, acceptDependencies }: { id: string; from: string; commit: string; verdict: string; acceptDependencies?: boolean }, c: CallCtx): Promise<Placed | ApiError> => {
    const reviewer = reviewerRefusal(c, 'update')
    if (reviewer) return reviewer
    const now = await managed(c, id, from)
    if (isApiError(now)) return now
    const source = sourceFor(now.install.url)
    if (isApiError(source)) return source
    const offered = offeredEntry(source, now.install.dir, commit)
    if (isApiError(offered)) return offered
    if (offered.entry.id !== id) return apiError('invalid', `The entry at ${commit} names the id ${offered.entry.id}, not ${id}: changing an id is uninstall, then install`)
    if (offered.entry.content === now.install.content) return apiError('invalid', `${id} holds ${now.install.content} already: \`repair\` writes it again`)
    const verdict = standingVerdict(offered.entry.content, now.install.content, named)
    if (isApiError(verdict)) return verdict
    const caller = callerRefusal(c, verdict)
    if (caller) return caller
    return putInPlace(c, 'update', id, { url: now.install.url, ref: offered.ref, commit, dir: now.install.dir, content: offered.entry.content }, verdict, now.install.content, now.path, acknowledgement(c, acceptDependencies), manifestOf(now.path))
  }

  /** The verdict an earlier act's content still stands on: its own scope's, no block. */
  const stillStanding = (install: InstallFact): Given | ApiError => standingVerdict(install.content, baseOf(reviewsNow(), install), undefined)

  const repair = async ({ id }: { id: string }, c: CallCtx): Promise<Placed | ApiError> => {
    const reviewer = reviewerRefusal(c, 'repair')
    if (reviewer) return reviewer
    const now = await managed(c, id, undefined)
    if (isApiError(now)) return now
    const verdict = stillStanding(now.install)
    if (isApiError(verdict)) return verdict
    const caller = callerRefusal(c, verdict)
    if (caller) return caller
    if (!(await holds(now.install.url, now.install.commit))) return apiError('not_found', `The cache no longer holds ${now.install.commit} of ${now.install.url}: check the source again`)
    const { url, ref, commit, dir, content } = now.install
    return putInPlace(c, 'repair', id, { url, ref, commit, dir, content }, verdict, baseOf(reviewsNow(), now.install), now.path, 'earlier')
  }

  const rollback = async ({ id, to }: { id: string; to: string }, c: CallCtx): Promise<Placed | ApiError> => {
    const reviewer = reviewerRefusal(c, 'roll back')
    if (reviewer) return reviewer
    const now = await managed(c, id, undefined)
    if (isApiError(now)) return now
    if (to === now.path) return apiError('invalid', `${id} runs ${to} already`)
    const earlier = installOf(installsNow(), id, to)
    if (!earlier) return apiError('not_found', `No act put ${to} in place for ${id}: its history on the board lists the folders`)
    const verdict = stillStanding(earlier)
    if (isApiError(verdict)) return verdict
    const caller = callerRefusal(c, verdict)
    if (caller) return caller
    const { url, ref, commit, dir, content } = earlier
    let intact = false
    try {
      intact = existsSync(to) && (await contentIdOf(to)) === content
    } catch (err) {
      if (!(err instanceof TreeRefused)) throw err
    }
    if (!intact) {
      if (!(await holds(url, commit))) return apiError('not_found', `${to} is gone or changed, and the cache no longer holds ${commit} of ${url}: check the source again`)
      return putInPlace(c, 'rollback', id, { url, ref, commit, dir, content }, verdict, baseOf(reviewsNow(), earlier), now.path, 'earlier', manifestOf(now.path))
    }
    if (locked.has(id) || preparingOf(installsNow(), id)) return apiError('refused', `busy: an act on ${id} is running: wait for it to end`)
    locked.add(id)
    try {
      const checked = await preflight(c, id, to)
      if (isApiError(checked)) return checked
      const refused = await gate({ act: 'rollback', id, url, ref, commit, dir, content, path: to, manifest: checked.manifest, widening: widenedKeys(manifestOf(now.path), checked.manifest), verdict: { review: verdict.review, verdict: verdict.verdict, ...(verdict.base && { base: verdict.base }) } })
      if (refused) return refused
      const failed = stillCleared(c.cards(), workerOf(c), content, baseOf(reviewsNow(), earlier)) ?? (await writePath(c, id, to, now.path))
      if (failed) return failed
      await appendInstall('i', { id, act: 'rollback', folder: to, url, ref, commit, dir, content, verdict: verdict.review })
      return { t: 'rollback', id, folder: to, content, ref, commit, verdict: verdict.review }
    } finally {
      locked.delete(id)
    }
  }

  /** The live workers whose session started while `id` was installed: they may still run its skills and plugins. */
  const stillRunning = (c: CallCtx, id: string): string[] => {
    const first = installsNow().installs.find((i) => i.id === id)?.at
    if (first === undefined) return []
    return c.cards().filter((card) => card.live && (card.lineage.at(-1)?.startedAt ?? 0) >= first).map((card) => card.callsign)
  }

  const uninstall = async ({ id, from }: { id: string; from: string }, c: CallCtx) => {
    const reviewer = reviewerRefusal(c, 'uninstall')
    if (reviewer) return reviewer
    const held = await configEntry(c, id)
    if (isApiError(held)) return held
    if (held === undefined) return apiError('not_found', `No extension ${id} is in the config`)
    if (held.path !== from) return apiError('changed', `stale: ${id} runs ${held.path ?? 'no folder of its own'} now, not ${from}: read it again`)
    if (locked.has(id) || preparingOf(installsNow(), id)) return apiError('refused', `busy: an act on ${id} is running: wait for it to end`)
    const reply = await c.call('tower/config/remove', { key: ['extensions', id], was: held })
    if (isApiError(reply)) return refusedConfig(reply)
    await appendInstall('u', { id, folder: from })
    return { t: 'uninstalled' as const, id, folder: from, running: stillRunning(c, id) }
  }

  /** What a folder holds now against its `i`: `ok`, `missing`, or the content it holds instead. */
  const driftOf = async (install: InstallFact): Promise<{ ok: boolean; content?: string; missing?: true }> => {
    if (!existsSync(install.folder)) return { ok: false, missing: true }
    let content: string
    try {
      content = await contentIdOf(install.folder)
    } catch (err) {
      if (!(err instanceof TreeRefused)) throw err
      content = 'unsupported'
    }
    return content === install.content ? { ok: true } : { ok: false, content }
  }

  const verify = async () => {
    const state = installsNow()
    const drifted: string[] = []
    const managedNow = managedOf(state, listed())
    for (const install of managedNow) {
      const found = await driftOf(install)
      const was = state.drift[install.folder]
      if (!found.ok) drifted.push(install.id)
      const same = was ? was.ok === found.ok && was.content === found.content && was.missing === found.missing : found.ok
      if (!same) await appendInstall('d', { id: install.id, folder: install.folder, ...found })
    }
    return { t: 'verified' as const, checked: managedNow.length, drifted }
  }

  /**
   * When `folder` was the path of its id: from the newest `i` naming it to the next act or uninstall after it (`until`
   * undefined while it still is). A folder no `i` named never was.
   */
  const namedBetween = (state: InstallsState, folder: string): { from: number; until?: number } | undefined => {
    const named = state.installs.findLast((i) => i.folder === folder)
    if (!named) return undefined
    const after = [...state.installs.filter((i) => i.id === named.id && i.at > named.at && i.folder !== folder), ...state.uninstalls.filter((u) => u.id === named.id && u.at > named.at)]
    return { from: named.at, ...(after.length && { until: Math.min(...after.map((a) => a.at)) }) }
  }

  /**
   * Installed folders that no config path names, no act waits on, and no live worker started while they were named (it
   * may run their skills and plugins); and review copies no reviewer on duty reads. Refused while an act or a review
   * writes a folder, which nothing names until it ends.
   */
  const sweep = async (_input: unknown, c: CallCtx) => {
    const reviewer = reviewerRefusal(c, 'sweep')
    if (reviewer) return reviewer
    if (locked.size || reviewsStarting()) return apiError('refused', `busy: ${locked.size ? `an act on ${[...locked].join(', ')} is` : 'a review is'} writing a folder: sweep once it ends`)
    const state = installsNow()
    const paths = new Set(listed().flatMap((e) => (e.path ? [path.resolve(e.path)] : [])))
    const waiting = new Set(Object.values(state.preparing).map((p: Preparing) => p.folder))
    const starts = c.cards().filter((card) => card.live).map((card) => card.lineage.at(-1)?.startedAt ?? card.startedAt)
    const removed: string[] = []
    const kept: { folder: string; why: string }[] = []
    for (const name of existsSync(ctx.installationsDir) ? readdirSync(ctx.installationsDir) : []) {
      const folder = path.join(ctx.installationsDir, name)
      if (paths.has(folder)) continue
      if (waiting.has(folder)) {
        kept.push({ folder, why: 'an act waits on its npm ci' })
        continue
      }
      const named = namedBetween(state, folder)
      if (named && (named.until === undefined || starts.some((s) => s >= named.from && s < named.until!))) {
        kept.push({ folder, why: 'a live worker started while it was installed' })
        continue
      }
      removeFolder(folder)
      removed.push(folder)
    }
    const live = liveCopies()
    let copies = 0
    for (const name of existsSync(reviewsDir) ? readdirSync(reviewsDir) : []) {
      if (live.has(name)) continue
      removeFolder(path.join(reviewsDir, name))
      copies++
    }
    for (const name of existsSync(partsDir) ? readdirSync(partsDir) : []) if (!live.has(name)) rmSync(path.join(partsDir, name), { recursive: true, force: true })
    return { t: 'swept' as const, removed, kept, copies }
  }

  /**
   * An act's `npm ci` ended: its folder made read-only again, checked against its content id, and its path written
   * while the config still holds what the act read; else `x` with why, and the folder left for sweep.
   */
  const prepared = async ({ job }: { job: string }, c: CallCtx) => {
    if (read.has(job)) return { t: 'read' as const, job }
    const p = installsNow().preparing[job]
    if (!p) return apiError('not_found', `No act of registries waits on job "${job}"`)
    const ran = c.board().jobs.find((j) => j.id === job)
    if (ran?.state === 'running') return apiError('refused', `busy: npm ci for ${p.id} (job ${job}) is still running`)
    if (reading.has(job)) return apiError('refused', `busy: npm ci for ${p.id} (job ${job}) is being read`)
    reading.add(job)
    try {
      read.add(job)
      const end = async (code: ApiError['code'], message: string) => {
        await appendInstall('x', { id: p.id, act: p.act, folder: p.folder, job, code, message })
        return apiError(code, message)
      }
      if (!ran || ran.state !== 'ended' || ran.exit !== 0) {
        const how = !ran ? 'is gone from the board' : ran.state === 'ended' ? `ended with ${ran.signal ?? `exit ${ran.exit}`}` : `was ${ran.state}`
        return end('unavailable', `prepare-failed: npm ci for ${p.id} (job ${job}) ${how}: its screen (/job/${job}/screen) shows what npm said while the jobs daemon holds it`)
      }
      let content: string
      try {
        setWritable(p.folder, false)
        content = await contentIdOf(p.folder)
      } catch (err) {
        return end('invalid', `unsupported: after npm ci, ${p.folder} can't be read as an entry: ${(err as Error).message}`)
      }
      if (content !== p.content) return end('mismatch', `mismatch: after npm ci, ${p.folder} holds ${content}, not ${p.content}`)
      const failed = stillCleared(c.cards(), p.by, p.content, p.base) ?? (await writePath(c, p.id, p.folder, p.was))
      if (failed) return end(failed.code, failed.message)
      const { at: _at, was: _was, base: _base, by: _by, ...facts } = p
      await appendInstall('i', facts)
      return { t: p.act, id: p.id, folder: p.folder, content: p.content, ref: p.ref, commit: p.commit, verdict: p.verdict }
    } finally {
      reading.delete(job)
    }
  }

  return { install, adopt, update, repair, rollback, uninstall, verify, sweep, prepared, listed }
}

const json = (folder: string, file: string): Record<string, unknown> | undefined => {
  try {
    return JSON.parse(readFileSync(path.join(folder, file), 'utf8')) as Record<string, unknown>
  } catch {
    return undefined
  }
}
