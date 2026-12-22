/**
 * What registries installed, folded from its `installs` stream: `p` an act whose folder waits on `npm ci` (a job), `i`
 * an act that wrote an extension's path (install, adopt, update, repair or rollback), `x` an act that ended without writing
 * it, `u` an extension uninstalled, `d` what `verify` found of an installed folder. An extension is managed while its
 * config path is the folder of one of its `i` facts. What the board, the catalog and the acts derive from it is here
 * too: each managed extension's state, the lockfile and folder rules an install checks, and who may not install on a
 * verdict. Pure.
 */
import type { StreamFact } from '/lib/extension.js'
import { coveringVerdict, type Given, type ReviewsState } from './reviews.ts'
import { unseenEscaped } from './pages.ts'
import { offeredOf, type Offered, type SeenState } from './seen.ts'
import { keyOf, versionTagOf, type Follow } from './sources.ts'

export const INSTALLS = 'installs'

/** The acts that put a folder in place. */
export type Act = 'install' | 'adopt' | 'update' | 'repair' | 'rollback'

/** Where a folder's content came from: the source by its normal URL, the ref that offered the commit, the entry's dir. */
export type Origin = { url: string; ref: string; commit: string; dir: string; content: string }

/**
 * An act that wrote an extension's path: the folder it named, the verdict (a review id) it rests on, and who
 * acknowledged that its dependencies' code is not reviewed, when it has dependencies (`user`, or a worker's callsign).
 */
export type InstallFact = Origin & { id: string; act: Act; folder: string; verdict: string; job?: string; acknowledgedBy?: string; at: number }

/**
 * An act waiting on its `npm ci` job: `was`, the path it replaces, `null` for a new id; `base`, the content an update
 * is judged from; `by`, the worker session that asked. Both are read again with the verdict before the path is written.
 */
export type Preparing = Origin & { id: string; act: Act; folder: string; verdict: string; job: string; was: string | null; base?: string; by?: string; acknowledgedBy?: string; at: number }

/** An act that ended without writing the path: its code, and words that open with it. */
export type Ended = { id: string; act: Act; folder: string; job?: string; code: string; message: string; at: number }

/** What `verify` last found of a folder: `ok`, its content changed (`content`, what it holds now), or `missing`. */
export type Drift = { id: string; folder: string; ok: boolean; content?: string; missing?: true; at: number }

export type InstallsState = {
  /** Every `i`, oldest first. */
  installs: InstallFact[]
  /** Acts whose job hasn't been read yet, by job. */
  preparing: Record<string, Preparing>
  /** Every `x`, oldest first. */
  ended: Ended[]
  uninstalls: { id: string; folder: string; at: number }[]
  /** The newest `d` of each folder. */
  drift: Record<string, Drift>
}

export const NO_INSTALLS: InstallsState = { installs: [], preparing: {}, ended: [], uninstalls: [], drift: {} }

export const stepInstalls = (state: InstallsState, [at, code, fact]: StreamFact): InstallsState => {
  switch (code) {
    case 'p': {
      const p = { ...(fact as Omit<Preparing, 'at'>), at }
      return { ...state, preparing: { ...state.preparing, [p.job]: p } }
    }
    case 'i': {
      const i = { ...(fact as Omit<InstallFact, 'at'>), at }
      const { [i.job ?? '']: _done, ...preparing } = state.preparing
      return { ...state, installs: [...state.installs, i], preparing: i.job ? preparing : state.preparing }
    }
    case 'x': {
      const x = { ...(fact as Omit<Ended, 'at'>), at }
      const { [x.job ?? '']: _done, ...preparing } = state.preparing
      return { ...state, ended: [...state.ended, x], preparing: x.job ? preparing : state.preparing }
    }
    case 'u': {
      const { id, folder } = fact as { id: string; folder: string }
      return { ...state, uninstalls: [...state.uninstalls, { id, folder, at }] }
    }
    case 'd': {
      const d = { ...(fact as Omit<Drift, 'at'>), at }
      return { ...state, drift: { ...state.drift, [d.folder]: d } }
    }
    default:
      throw new Error(`The installs stream holds a fact "${code}", which registries never writes`)
  }
}

/** An extension as the board lists it: its id and the folder the config names. */
export type Listed = { id: string; path?: string; state: string; title?: string }

/** The `i` that put `folder` in place for `id`, the newest when several did (a rollback names an old folder again). */
export const installOf = (state: InstallsState, id: string, folder: string): InstallFact | undefined => state.installs.findLast((i) => i.id === id && i.folder === folder)

/** Each managed extension: one whose config path is the folder of one of its `i` facts, with that fact. */
export const managedOf = (state: InstallsState, extensions: readonly Listed[]): InstallFact[] =>
  extensions.flatMap((e) => {
    const i = e.path === undefined ? undefined : installOf(state, e.id, e.path)
    return i ? [i] : []
  })

/** The id an act on `id` waits on, when one does: its `npm ci` still running or unread. */
export const preparingOf = (state: InstallsState, id: string): Preparing | undefined => Object.values(state.preparing).find((p) => p.id === id)

/** The verdict a review id names, its newest when the review gave more than one. */
export const givenOf = (reviews: ReviewsState, review: string): Given | undefined => reviews.verdicts.findLast((v) => v.review === review)

/** The base an install fact was judged from: the content its verdict judged the update from, when it did. */
export const baseOf = (reviews: ReviewsState, i: Pick<InstallFact, 'verdict'>): string | undefined => givenOf(reviews, i.verdict)?.base

export type State =
  | 'current'
  | 'outdated'
  | 'update-reviewed'
  | 'update-blocked'
  | 'blocked'
  | 'moved'
  | 'withdrawn'
  | 'reviewing'
  | 'drifted'
  | 'failed'
  | 'missing'
  | 'source-removed'

/** A managed extension as the board carries it. */
export type InstalledView = InstallFact & {
  state: State
  /** The key of the source it came from, as `sources` and the catalog name it, while the settings still hold that source. */
  key?: string
  /** The verdict its content stands on now, with its headline, its unseen characters escaped. */
  standing?: { review: string; verdict: Given['verdict']; headline?: string; runtime?: string; unreviewed?: true }
  /** The newest offered version, when it holds other content. */
  offered?: Offered
  /** A covering verdict on that version, when one stands. */
  update?: { review: string; verdict: Given['verdict']; headline?: string; runtime?: string; unreviewed?: true }
  reviewing?: { review: string; callsign: string }
  /** What verify last found of its folder, when that is not ok. */
  drift?: Drift
  /** Every act that put a folder in place for its id, oldest first. */
  history: { folder: string; act: Act; ref: string; commit: string; content: string; at: number }[]
}

/** What one managed extension's state is read from. */
export type StateInput = {
  install: InstallFact
  /** The source's `follow`, or undefined when the source is no longer in the settings. */
  follow: Follow | undefined
  seen: SeenState
  reviews: ReviewsState
  installs: InstallsState
  extension: Listed
  /** Reviews whose reviewer is on duty and hasn't answered, as the board shows them. */
  reviewing: readonly { review: string; content: string; base?: string; callsign: string }[]
}

/** A verdict as the board carries it. */
const verdictView = (reviews: ReviewsState, { review, verdict, headline, runtime }: Given) => ({ review, verdict, ...(!Object.hasOwn(reviews.hired, review) && { unreviewed: true as const }), ...(headline && { headline: unseenEscaped(headline) }), ...(runtime && { runtime }) })

/**
 * A managed extension's state, the most pressing first: its folder gone or changed, the extension failed, its own
 * content blocked, a review running, then what is on offer (a blocked, reviewed or unreviewed update), a moved tag, a
 * withdrawn entry, a removed source, else current.
 */
export const installedView = ({ install, follow, seen, reviews, installs, extension, reviewing }: StateInput): InstalledView => {
  const base = baseOf(reviews, install)
  const standing = coveringVerdict(reviews, install.content, base)
  const sourceSeen = seen[install.url]
  const offeredAll = follow && sourceSeen ? offeredOf(sourceSeen, follow)[install.dir] : undefined
  const newest = offeredAll?.versions[0]
  const offered = newest && newest.content !== install.content ? newest : undefined
  const update = offered ? coveringVerdict(reviews, offered.content, install.content) : undefined
  const live = reviewing.find((r) => (r.content === install.content && r.base === undefined) || (offered && r.content === offered.content && (r.base === undefined || r.base === install.content)))
  const drift = installs.drift[install.folder]
  const tag = sourceSeen?.refs[install.ref]
  const history = installs.installs.filter((i) => i.id === install.id).map(({ folder, act, ref, commit, content, at }) => ({ folder, act, ref, commit, content, at }))
  const state: State =
    drift?.missing
      ? 'missing'
      : drift && !drift.ok
        ? 'drifted'
        : extension.state === 'failed' || extension.state === 'refused'
          ? 'failed'
          : standing?.verdict === 'block'
            ? 'blocked'
            : live
              ? 'reviewing'
              : follow === undefined
                ? 'source-removed'
                : offered && update?.verdict === 'block'
                  ? 'update-blocked'
                  : offered && update
                    ? 'update-reviewed'
                    : offered
                      ? 'outdated'
                      : tag && versionTagOf(install.ref) && tag.commit !== install.commit
                        ? 'moved'
                        : sourceSeen?.checkedAt !== undefined && !offeredAll
                          ? 'withdrawn'
                          : 'current'
  return {
    ...install,
    state,
    ...(follow !== undefined && { key: keyOf(install.url) }),
    ...(standing && { standing: verdictView(reviews, standing) }),
    ...(offered && { offered }),
    ...(update && { update: verdictView(reviews, update) }),
    ...(live && { reviewing: { review: live.review, callsign: live.callsign } }),
    ...(drift && !drift.ok && { drift }),
    history,
  }
}

/** The asks of the states that need a decision soon: each waits on the user, and opens the registries' view. */
export const asksOf = (views: readonly InstalledView[], titleOf: (id: string) => string) =>
  views.flatMap((v) => {
    const title = titleOf(v.id)
    const repair = { verb: 'registries/repair', call: { id: v.id }, words: { label: 'Repair', hint: 'write the original content again into a new folder' } }
    const verify = { verb: 'registries/verify', call: {}, words: { label: 'Verify again', hint: 'recompute each installed folder\'s content id' } }
    const ask = (title: string, hint: string, actions: { verb: string; call: unknown; words: { label: string; hint: string } }[]) => [
      { key: `${v.id}:${v.state}:${v.folder}`, subject: 'board', title, hint, since: v.drift?.at ?? v.at, sound: 'wait' as const, actions },
    ]
    switch (v.state) {
      case 'blocked':
        return ask(`${title} is now blocked by a review`, `Review ${v.standing!.review} blocked the content it runs: turn it off, uninstall it, or lift the block if you disagree.`, [])
      case 'drifted':
        return ask(`${title} changed on disk`, `Its folder no longer holds ${v.content}: repair writes the original content again.`, [repair, verify])
      case 'missing':
        return ask(`${title}'s folder is gone`, `${v.folder} is gone: repair writes the original content again.`, [repair, verify])
      case 'failed':
        return ask(`${title} failed after an update`, 'The tower refused or failed to start it: roll back, repair, or read its problems.', [repair])
      default:
        return []
    }
  })

/** The registry dependencies come from. */
export const REGISTRY = 'https://registry.npmjs.org/'

/**
 * A dependency spec npm reads as a version from the registry: a semver range or a dist-tag, or an alias of another
 * package of the registry (`npm:<name>@<range>`). Anything else with a `/` or `:` (a path, a URL, `user/repo`) is not
 * from the registry.
 */
const REGISTRY_SPEC = /^[A-Za-z0-9.\-+~^<>=*| ]+$/
const ALIAS_SPEC = /^npm:((?:@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*)(?:@([A-Za-z0-9.\-+~^<>=*| ]+))?$/

const isRegistrySpec = (spec: unknown): boolean => typeof spec === 'string' && (REGISTRY_SPEC.test(spec) || ALIAS_SPEC.test(spec))

/** The package and version a tarball of the npm registry holds, read from its URL: `<registry><name>/-/<bare name>-<version>.tgz`. */
export const tarballOf = (resolved: string): { name: string; version: string } | undefined => {
  if (!resolved.startsWith(REGISTRY)) return undefined
  const m = /^((?:@[^/]+\/)?[^/@][^/]*)\/-\/([^/]+)\.tgz$/.exec(resolved.slice(REGISTRY.length))
  if (!m) return undefined
  const name = m[1]!
  const bare = name.split('/').at(-1)!
  return m[2]!.startsWith(`${bare}-`) && m[2]!.length > bare.length + 1 ? { name, version: m[2]!.slice(bare.length + 1) } : undefined
}

/**
 * A package the lockfile installs, by where it lands (`a`, or `a > b` for one inside another): its version, the package
 * and version npm fetches for it when that is another (an alias, `from`), and whether npm says it has an install script
 * (the author's word: scripts never run).
 */
export type Locked = { version?: string; from?: string; installScript: boolean }

/**
 * What npm installs for an entry, as an act's reply carries it: every package its lockfile pins, whose code no review
 * read. A review reads the entry's folder only, so `reviewed` is always false.
 */
export type Dependencies = { reviewed: false; packages: ({ at: string } & Locked)[] }

/** The package and version a locked package's `from` (`<name>@<version>`) names. */
export const realOf = (from: string): { name: string; version: string } => {
  const at = from.lastIndexOf('@')
  return { name: from.slice(0, at), version: from.slice(at + 1) }
}

/** The name a package is installed under: the last of `a > b`. */
const nameAt = (at: string): string => at.split(' > ').at(-1)!

/** Whether a locked package is another package under its name (an npm alias), not only another version of itself. */
export const isAlias = (at: string, l: Locked): boolean => l.from !== undefined && realOf(l.from).name !== nameAt(at)

/** Whether a locked package's tarball is another package (2), another version of itself (1), or what the lockfile says (0). */
export const misstated = (at: string, l: Locked): number => (l.from === undefined ? 0 : isAlias(at, l) ? 2 : 1)

/**
 * The packages npm installs for an entry, the aliases first, then those whose tarball is another version than the
 * lockfile says: what the lockfile misstates is what to read first.
 */
export const dependenciesOf = (locked: Record<string, Locked>): Dependencies => ({
  reviewed: false,
  packages: Object.entries(locked)
    .sort(([a, la], [b, lb]) => misstated(b, lb) - misstated(a, la))
    .map(([at, l]) => ({ at, ...l })),
})

/**
 * What a locked package installed as `at` really is, in words after its name, each piece of author text as `said`
 * shows it: its version (`0.0.3`); for an alias, the package it is (`is dayjs-locale-sync 0.0.3`), so the name the code
 * imports is never shown alone for the bytes that run; and the version the lockfile claims, when its tarball is another
 * (`4.17.20 (the lockfile says 4.17.21)`).
 */
export const lockedWords = (at: string, l: Locked, said: (text: string) => string): string => {
  if (l.from === undefined) return said(l.version ?? '(no version)')
  const real = realOf(l.from)
  const claimed = l.version !== undefined && l.version !== real.version ? ` (the lockfile says ${said(l.version)})` : ''
  return `${isAlias(at, l) ? `is ${said(real.name)} ` : ''}${said(real.version)}${claimed}`
}

/** A locked package in words, `dayjs is dayjs-locale-sync 0.0.3` for an alias, its text as given: the caller makes author text safe to show. */
export const lockedLine = (at: string, l: Locked): string =>
  `${at} ${lockedWords(at, l, (t) => t)}${l.installScript ? ', with an install script (the lockfile says so; scripts never run)' : ''}`

/** The packages a lockfile's `packages` installs, the root left out. */
export const lockedOf = (lock: Record<string, unknown>): Record<string, Locked> => {
  const packages = (typeof lock.packages === 'object' && lock.packages !== null ? lock.packages : {}) as Record<string, Record<string, unknown> | null>
  return Object.fromEntries(
    Object.entries(packages)
      .filter(([at]) => at !== '')
      .map(([at, p]) => {
        const where = at.replace(/^node_modules\//, '').split('/node_modules/')
        const name = where.at(-1)!
        const version = typeof p?.version === 'string' ? p.version : undefined
        const tarball = typeof p?.resolved === 'string' ? tarballOf(p.resolved) : undefined
        const from = tarball && (tarball.name !== name || tarball.version !== version) ? `${tarball.name}@${tarball.version}` : undefined
        return [where.join(' > '), { ...(version !== undefined && { version }), ...(from && { from }), installScript: p?.hasInstallScript === true }]
      }),
  )
}

export const needsPrepare = (pkg: Record<string, unknown> | undefined): boolean =>
  [pkg?.dependencies, pkg?.optionalDependencies].some((d) => typeof d === 'object' && d !== null && Object.keys(d).length > 0)

/**
 * Why an entry's dependencies can't be prepared, opening with `unsupported:`, or undefined. npm runs only when the
 * package declares `dependencies` or `optionalDependencies`; then a lockfile is required, every package it installs
 * must be a tarball of the npm registry with an integrity hash, and no `file:`, `link:`, git or tarball URL is taken.
 * A package installed from another package's tarball (an npm alias) is taken, and shown as such (`lockedOf`).
 * `hasInstallScript` is the author's word, so it is shown, never trusted: scripts never run.
 */
export const lockProblem = (pkg: Record<string, unknown> | undefined, lock: Record<string, unknown> | undefined, files: readonly string[]): string | undefined => {
  if (!needsPrepare(pkg)) return undefined
  for (const field of ['dependencies', 'optionalDependencies'] as const) {
    for (const [name, spec] of Object.entries((pkg![field] ?? {}) as Record<string, unknown>)) {
      if (!isRegistrySpec(spec))
        return `unsupported: package.json's ${field} names ${JSON.stringify(name)} as ${JSON.stringify(spec)}: only packages from the npm registry are installed`
    }
  }
  const npmrc = files.find((f) => f.toLowerCase() === '.npmrc')
  if (npmrc) return `unsupported: the entry holds ${JSON.stringify(npmrc)}, which npm would read as its .npmrc on a case-insensitive disk: dependencies come from the npm registry alone`
  if (!lock) return 'unsupported: package.json declares dependencies and the entry has no package-lock.json: npm ci installs only what a lockfile pins'
  const packages = lock.packages
  if (typeof packages !== 'object' || packages === null) return 'unsupported: package-lock.json has no "packages" (lockfileVersion 2 or newer): run npm install with npm 7 or newer'
  for (const [at, p] of Object.entries(packages as Record<string, Record<string, unknown>>)) {
    if (at === '') continue
    if (p?.link === true) return `unsupported: package-lock.json links ${JSON.stringify(at)} to a folder: only packages from the npm registry are installed`
    if (typeof p?.resolved !== 'string' || !tarballOf(p.resolved))
      return `unsupported: package-lock.json resolves ${JSON.stringify(at)} from ${JSON.stringify(p?.resolved ?? 'nowhere')}: only a tarball of ${REGISTRY} (${REGISTRY}<name>/-/<name>-<version>.tgz) is taken`
    if (typeof p?.integrity !== 'string' || !/^sha(256|384|512)-/.test(p.integrity)) return `unsupported: package-lock.json pins ${JSON.stringify(at)} with no integrity hash`
  }
  return undefined
}

/** The folders a manifest declares that a copy doesn't hold: its `client` and each renderer's `root`. */
export const missingFolders = (manifest: Record<string, unknown> | undefined, isFolder: (rel: string) => boolean): string[] => {
  const declared: [string, unknown][] = [['client', manifest?.client]]
  const renderers = manifest?.renderers
  if (typeof renderers === 'object' && renderers !== null)
    for (const [name, r] of Object.entries(renderers as Record<string, { root?: unknown }>)) declared.push([`renderers.${name}.root`, r?.root])
  return declared.flatMap(([key, rel]) => (typeof rel === 'string' && !isFolder(rel) ? [`${key} names ${JSON.stringify(rel)}, which the entry doesn't hold (a folder its .gitignore leaves out is never committed)`] : []))
}

/**
 * The sessions that may not install on a verdict: its reviewer's lineage, and every worker hired from it at any depth
 * (`hiredBy`). Read from the cards, so a resume or a hire's hire is one of them. A review whose hire hasn't answered has none.
 */
export const reviewerChain = (cards: readonly { lineage: readonly { id: string }[]; hiredBy?: { session: string } }[], session: string | undefined): Set<string> => {
  if (session === undefined) return new Set()
  const chain = new Set<string>([session, ...cards.filter((c) => c.lineage.some((s) => s.id === session)).flatMap((c) => c.lineage.map((s) => s.id))])
  for (let grew = true; grew; ) {
    grew = false
    for (const c of cards) {
      if (!c.hiredBy || !chain.has(c.hiredBy.session) || c.lineage.every((s) => chain.has(s.id))) continue
      for (const s of c.lineage) chain.add(s.id)
      grew = true
    }
  }
  return chain
}

/**
 * Why the worker session `session` may not run `act`: it is in a reviewer's chain (the reviewer, its resumes and forks,
 * and the workers it hired). A reviewer only reads and gives its verdict; whatever its profile lets through, it
 * changes no install, source or folder.
 */
export const reviewerActRefusal = (cards: Parameters<typeof reviewerChain>[0], hired: ReviewsState['hired'], session: string | undefined, act: string): string | undefined => {
  if (!session) return undefined
  const review = Object.values(hired).find((h) => reviewerChain(cards, h.session).has(session))?.review
  return review && `blocked: a reviewer (review ${review}), its resumes and the workers it hired never ${act}: a review reads and gives its verdict, nothing else`
}

/** An act as the board carries it while it waits on its job, or once it ended without writing its path. */
export type ActView = { id: string; act: Act; folder: string; job?: string; state: 'preparing' | 'ended'; code?: string; message?: string; at: number }

/** Each act waiting on its `npm ci`, and each id's newest act that ended without writing its path, when no `i` came after it. */
export const actsOf = (state: InstallsState): ActView[] => {
  const preparing = Object.values(state.preparing).map(({ id, act, folder, job, at }): ActView => ({ id, act, folder, job, state: 'preparing', at }))
  const ended = new Map<string, Ended>()
  for (const x of state.ended) ended.set(x.id, x)
  const after = [...ended.values()].filter((x) => !state.installs.some((i) => i.id === x.id && i.at > x.at))
  return [...preparing, ...after.map(({ id, act, folder, job, code, message, at }): ActView => ({ id, act, folder, ...(job && { job }), state: 'ended', code, message, at }))]
}
