/**
 * What the Extensions view draws, derived from the board's `x.registries`, `board.extensions` and each source's catalog
 * (one read per source): every extension as a row in the group that says what the user must do with it, its mark, and
 * the presses its pane offers, each a registries verb or a config write. Pure.
 */
import type { Board } from '/lib/board.js'
import type { ActView, Dependencies, InstalledView } from '../installs.ts'
import type { PastVerdict } from '../reviews.ts'
import type { Notice, Offered, SourceView } from '../seen.ts'
import type { BadSource } from '../sources.ts'
import type { CatalogEntry } from '../views.ts'

/** An extension as the board lists it. */
export type ExtensionView = Board['extensions'][number]

/** A review whose reviewer is on duty and hasn't given its verdict, as the board shows it. */
export type Reviewing = { review: string; url: string; dir: string; commit: string; content: string; base?: string; callsign: string }

/** A review that stopped without a verdict, as the board shows it, and why: its hire refused, unanswered, or its reviewer ended. */
export type Stopped = { review: string; url: string; dir: string; commit: string; content: string; base?: string; at: number; why: { t: 'refused'; message: string } | { t: 'unanswered' } | { t: 'ended' } }

/** Why a review stopped, as a line of the view says it after "stopped:". */
export const stoppedWords = (s: Stopped): string =>
  s.why.t === 'refused' ? `its reviewer couldn\u2019t be hired: ${s.why.message}` : s.why.t === 'unanswered' ? 'its reviewer\u2019s hire went unanswered, so no reviewer ran' : 'the reviewer ended without a verdict'

/** Registries' part of the board. */
export type Part = {
  sources: SourceView[]
  invalid: BadSource[]
  notices: Notice[]
  reviewing: Reviewing[]
  installed: (InstalledView & { key?: string })[]
  acts: ActView[]
  stopped?: Stopped[]
}

/** A verdict as the catalog lists it. */
export type Verdict = PastVerdict

/** A catalog entry, with what npm installs for its newest version and what its manifest contributes. */
export type Entry = CatalogEntry & { dependencies?: Dependencies; dependenciesUnlisted?: Unlisted; contributes?: Record<string, string[]> }

/** A package.json or lockfile too large for the catalog to list from: the review and the install still list them. */
export type Unlisted = { file: string; bytes: number; limit: number }

/** What npm installs with an entry, when anything: the packages listed, or that they are too many to list before a review. */
export type Npm = { t: 'listed'; dependencies: Dependencies } | ({ t: 'unlisted' } & Unlisted)

/** What npm installs with an entry's newest version, from its catalog entry. */
export const npmOf = (entry: Entry): Npm | undefined =>
  entry.dependencies?.packages.length ? { t: 'listed', dependencies: entry.dependencies } : entry.dependenciesUnlisted ? { t: 'unlisted', ...entry.dependenciesUnlisted } : undefined

/** What `registries/catalog/<key>` answers. */
export type Catalog = { key: string; url: string; follow: SourceView['follow']; releases: boolean; checkedAt?: number; entries: Entry[] }

/** A source's catalog as the view holds it: being read, read, or refused with the tower's code and words. */
export type CatalogState = { t: 'reading' } | { t: 'read'; catalog: Catalog } | { t: 'failed'; code: string; message: string }

/** Registries' part of a board, when registries runs. */
export const partOf = (board: { x?: Record<string, unknown> }): Part | undefined => board.x?.registries as Part | undefined

/** The marks a row or a heading carries, each an icon with its label as the tip and the accessible name. */
export const MARKS = {
  blocked: { icon: 'shieldX', tone: 'bad', label: 'Failed review', tip: 'Something you run failed a review after you installed it', tab: 'review' },
  drifted: { icon: 'warn', tone: 'bad', label: 'Changed on disk', tip: 'Its files no longer match the installed version' },
  missing: { icon: 'warn', tone: 'bad', label: 'Folder gone', tip: 'Its installed folder was deleted' },
  failed: { icon: 'warn', tone: 'bad', label: 'Failed to start', tip: 'It stopped with an error' },
  updateBlocked: { icon: 'shieldX', tone: 'bad', label: 'Update failed review', tip: 'You keep the version you run', tab: 'review' },
  off: { icon: 'power', label: 'Off', tip: 'Installed and turned off' },
  rewritten: { icon: 'info', faint: true, label: 'Release rewritten', tip: 'Its author moved the release to other files' },
  withdrawn: { icon: 'info', faint: true, label: 'Withdrawn', tip: 'Its source no longer offers it' },
  sourceRemoved: { icon: 'info', faint: true, label: 'Source removed', tip: 'The source it came from is no longer one of yours' },
  reviewing: { icon: 'lamp', tone: 'warn', label: 'Reviewing', tip: 'A worker is reading it now', tab: 'review' },
  installing: { icon: 'lamp', tone: 'warn', label: 'Installing', tip: 'Its packages are being installed' },
  updating: { icon: 'lamp', tone: 'warn', label: 'Updating', tip: 'Its packages are being installed' },
  pass: { icon: 'shieldCheck', tone: 'ok', label: 'Reviewed', tip: 'No problem found', tab: 'review' },
  concerns: { icon: 'warn', tone: 'warn', label: 'Concerns', tip: 'Something to weigh before installing', tab: 'review' },
  block: { icon: 'shieldX', tone: 'bad', label: 'Failed review', tip: 'A reviewer found a problem', tab: 'review' },
  stopped: { icon: 'shieldDash', label: 'Review stopped', tip: 'It stopped without a verdict', tab: 'review' },
  newer: { icon: 'tower', faint: true, label: 'Needs newer tower', tip: 'It needs a newer tower than this one' },
  unreadable: { icon: 'info', faint: true, label: "Can't be read", tip: 'Open it to see why' },
} as const satisfies Record<string, Mark>

export type Mark = { icon: string; label: string; tip: string; tone?: 'bad' | 'ok' | 'warn'; faint?: true; tab?: Tab }
export type MarkKey = keyof typeof MARKS

/** How a source answers, as its heading marks it. */
export const HEALTH = {
  auth: { icon: 'warn', tone: 'warn', label: 'Asks to sign in', tip: 'It asked for a password or a key the tower can\u2019t give' },
  unreachable: { icon: 'warn', tone: 'warn', label: 'Can\u2019t reach it', tip: 'The last check couldn\u2019t reach it' },
  notFound: { icon: 'warn', tone: 'warn', label: 'Not found', tip: 'Nothing answers at its address' },
  checking: { icon: 'lamp', tone: 'warn', label: 'Checking', tip: 'Reading what it offers now' },
  moved: { icon: 'info', label: 'Check it again', tip: 'A release moved while it was read' },
  unchecked: { icon: 'info', label: 'Not checked yet', tip: 'Check it to see what it offers' },
  cleared: { icon: 'info', label: 'Check it again', tip: 'What it offered was cleared: check the source again' },
  invalid: { icon: 'warn', tone: 'bad', label: 'Can\u2019t be used', tip: 'Its address can\u2019t be handed to git' },
} as const satisfies Record<string, Mark>

export type HealthKey = keyof typeof HEALTH

/** The pane's tabs, README first. */
export const TABS = ['readme', 'review', 'contributions', 'versions'] as const
export type Tab = (typeof TABS)[number]

/** Where a row sits: what the user must do with it, then each source, then what ships with the tower. */
export type GroupKey = 'needs' | 'updates' | 'installed' | `source:${string}` | 'builtIn'

/**
 * One extension the view lists. `installed`: a registry act put it in place; `local`: the config names it by a folder
 * of its own; `offered`: a source offers it and it isn't installed; `builtIn`: it ships with the tower. `offer` is the
 * catalog entry for its id, when a source offers one.
 */
export type Row =
  | { t: 'installed'; id: string; title: string; view: InstalledView; ext?: ExtensionView; offer?: Offer }
  | { t: 'local'; id: string; title: string; ext: ExtensionView; offer?: Offer }
  | { t: 'offered'; id: string; title: string; offer: Offer }
  | { t: 'builtIn'; id: string; title: string; ext: ExtensionView }

/** A catalog entry with the source that offers it. */
export type Offer = { source: SourceView; entry: Entry }

/** A row as the column draws it: its focus key, its group and its mark. */
export type Placed = { row: Row; key: string; group: GroupKey; mark?: MarkKey }

/** The key a source's pane is focused by. */
export const sourceKey = (key: string) => `src:${key}`

/** The focus key of an entry a source offers: its source's key and its folder, one location arg (a `/` would split it in two). */
export const entryKey = (source: string, dir: string) => `${source}:${dir}`

/** A source's URL as registries matches it: the host lowercased, a trailing `/` and `.git` dropped. */
export const normalUrl = (url: string): string => {
  const trimmed = (p: string) => p.replace(/\/+$/, '').replace(/\.git$/, '')
  const scp = /^([^@/:]+)@([^:/]+):(.+)$/.exec(url)
  if (scp) return `${scp[1]}@${scp[2]!.toLowerCase()}:${trimmed(scp[3]!)}`
  const parsed = new URL(url)
  return `${parsed.protocol}//${parsed.username ? `${parsed.username}@` : ''}${parsed.host.toLowerCase()}${trimmed(decodeURIComponent(parsed.pathname))}`
}

/** The package and version an npm alias's `from` (`<name>@<version>`) names: what really installs under the alias. */
export const realOf = (from: string): { name: string; version: string } => {
  const at = from.lastIndexOf('@')
  return { name: from.slice(0, at), version: from.slice(at + 1) }
}

/** The newest version a source offers of an entry. */
export const newestOf = (entry: Entry): Offered => entry.versions[0]!

/** The verdict given on exactly `content`, reviewed whole, newest first. */
export const verdictOn = (entry: Entry, content: string): Verdict | undefined => entry.verdicts?.find((v) => v.content === content && v.base === undefined)

/** The review running on `content` (whole, or as an update from `base`). */
const reviewingOn = (part: Part, content: string, base?: string) => part.reviewing.find((r) => r.content === content && r.base === base)

/** The review of `content` (whole, or as an update from `base`) that ended without a verdict. */
export const stopOf = (part: Part, content: string, base?: string) => part.stopped?.find((s) => s.content === content && s.base === base)

/** A stopped review that is the state of `content`: none once a verdict was given on it, which wins. */
const stoppedOn = (part: Part, entry: Entry, content: string) => (verdictOn(entry, content) ? undefined : stopOf(part, content))

/** A stopped review of the update an installed extension is offered. */
export const updateStopped = (part: Part, view: InstalledView) => view.state === 'outdated' && view.offered !== undefined && stopOf(part, view.offered.content, view.content) !== undefined

/** The act preparing for an id: an install or update waiting on its packages. */
const preparingOf = (part: Part, id: string) => part.acts.find((a) => a.id === id && a.state === 'preparing')

/** The verb act's word while it prepares. */
const preparingMark = (act: ActView): MarkKey => (act.act === 'install' || act.act === 'adopt' ? 'installing' : 'updating')

/** Every catalog entry a source offers, with its source, from the catalogs read so far. */
const offersOf = (part: Part, catalogs: ReadonlyMap<string, CatalogState>): Offer[] =>
  part.sources.flatMap((source) => {
    const c = catalogs.get(source.key)
    return c?.t === 'read' ? c.catalog.entries.map((entry) => ({ source, entry })) : []
  })

/** Every extension the view lists, each once. */
export const rowsOf = (part: Part, extensions: readonly ExtensionView[], catalogs: ReadonlyMap<string, CatalogState>): Row[] => {
  const offers = offersOf(part, catalogs)
  const managed = new Set(part.installed.map((v) => v.id))
  const offerFor = (id: string) => offers.find((o) => o.entry.id === id)
  const installed = part.installed.map((view): Row => {
    const ext = extensions.find((e) => e.id === view.id)
    const offer = offers.find((o) => o.source.key === view.key && o.entry.dir === view.dir)
    return { t: 'installed', id: view.id, title: (view.state !== 'missing' && ext?.title) || offer?.entry.title || view.id, view, ...(ext && { ext }), ...(offer && { offer }) }
  })
  const held = new Set(extensions.map((e) => e.id))
  const local = extensions
    .filter((e) => !e.bundled && !managed.has(e.id))
    .map((ext): Row => {
      const offer = offerFor(ext.id)
      return { t: 'local', id: ext.id, title: ext.title, ext, ...(offer && { offer }) }
    })
  const offered = offers
    .filter((o) => !o.entry.installed && !(o.entry.id !== undefined && held.has(o.entry.id)))
    .map((offer): Row => ({ t: 'offered', id: offer.entry.id ?? offer.entry.dir, title: offer.entry.title ?? offer.entry.id ?? offer.entry.dir, offer }))
  const builtIn = extensions.filter((e) => e.bundled).map((ext): Row => ({ t: 'builtIn', id: ext.id, title: ext.title, ext }))
  return [...installed, ...local, ...offered, ...builtIn]
}

const NEEDS: InstalledView['state'][] = ['missing', 'drifted', 'failed', 'blocked']

const installedMark = (part: Part, row: Extract<Row, { t: 'installed' }>): MarkKey | undefined => {
  const { view } = row
  const act = preparingOf(part, view.id)
  switch (view.state) {
    case 'missing':
    case 'drifted':
    case 'failed':
    case 'blocked':
      return view.state
    case 'update-blocked':
      return act ? preparingMark(act) : 'updateBlocked'
    case 'outdated':
      return act ? preparingMark(act) : updateStopped(part, view) ? 'stopped' : row.ext?.state === 'off' ? 'off' : undefined
    case 'reviewing':
      return act ? preparingMark(act) : 'reviewing'
    case 'moved':
      return 'rewritten'
    case 'withdrawn':
      return 'withdrawn'
    case 'source-removed':
      return 'sourceRemoved'
    default:
      return act ? preparingMark(act) : row.ext?.state === 'off' ? 'off' : undefined
  }
}

// A user pass records an earlier decision. Each new act still needs its own warning and confirmation.
const forAction = <V extends { verdict: Verdict['verdict']; unreviewed?: true }>(v: V | undefined): V | undefined =>
  v?.unreviewed && v.verdict === 'pass' ? undefined : v

const offeredMark = (part: Part, offer: Offer): MarkKey | undefined => {
  const { entry } = offer
  if (entry.invalid !== undefined) return 'unreadable'
  if (!entry.compatible) return 'newer'
  const act = entry.id !== undefined ? preparingOf(part, entry.id) : undefined
  if (act) return preparingMark(act)
  const newest = newestOf(entry)
  if (reviewingOn(part, newest.content)) return 'reviewing'
  const verdict = forAction(verdictOn(entry, newest.content))
  if (verdict) return verdict.verdict
  return stoppedOn(part, entry, newest.content) ? 'stopped' : undefined
}

/** A row's place in the column: its focus key, its group and its mark. */
export const placeOf = (part: Part, row: Row): Placed => {
  switch (row.t) {
    case 'installed': {
      const mark = installedMark(part, row)
      const { state } = row.view
      const group: GroupKey = NEEDS.includes(state) ? 'needs' : row.view.offered && ['outdated', 'update-reviewed', 'update-blocked', 'reviewing'].includes(state) ? 'updates' : 'installed'
      return { row, key: row.id, group, ...(mark && { mark }) }
    }
    case 'local': {
      const broken = row.ext.state === 'failed' || row.ext.state === 'refused'
      const act = preparingOf(part, row.id)
      const live = row.offer && reviewingOn(part, newestOf(row.offer.entry).content)
      const mark: MarkKey | undefined = broken ? 'failed' : act ? preparingMark(act) : live ? 'reviewing' : row.ext.state === 'off' ? 'off' : undefined
      return { row, key: row.id, group: broken ? 'needs' : 'installed', ...(mark && { mark }) }
    }
    case 'offered': {
      const mark = offeredMark(part, row.offer)
      return { row, key: entryKey(row.offer.source.key, row.offer.entry.dir), group: `source:${row.offer.source.key}`, ...(mark && { mark }) }
    }
    case 'builtIn':
      return { row, key: row.id, group: 'builtIn', ...(row.ext.state === 'off' && { mark: 'off' as const }) }
  }
}

/** How many rows need the user: the rail's badge. */
export const needsCount = (placed: readonly Placed[]) => placed.filter((p) => p.group === 'needs').length

/** The focus key of a source the settings name by an address git can't be handed: its place among them. */
export const badKey = (index: number) => `bad:${index}`

/** A source's mark on its heading: a check running, how it last answered, or what its catalog read said. */
export const healthOf = (source: SourceView, catalog: CatalogState | undefined): HealthKey | undefined => {
  if (source.fetching) return 'checking'
  if (source.health && !source.health.ok) {
    switch (source.health.code) {
      case 'auth':
        return 'auth'
      case 'not-found':
        return 'notFound'
      case 'moved':
        return 'moved'
      default:
        return 'unreachable'
    }
  }
  if (source.checkedAt === undefined) return 'unchecked'
  return catalog?.t === 'failed' && catalog.code === 'not_found' ? 'cleared' : undefined
}

/** How long ago, in words: `just now`, `10 min ago`, `3 h ago`, `6 days ago`. */
export const agoWords = (ms: number): string => {
  const minutes = Math.round(ms / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  return hours < 48 ? `${hours} h ago` : `${Math.round(hours / 24)} days ago`
}

/** A version's words: the tag's version, else the ref's last part. */
export const versionWords = (ref: string, offers: readonly Offered[] = []): string => offers.find((o) => o.ref === ref)?.version ?? ref.split('/').at(-1) ?? ref

type Scope = { url: string; dir: string; commit: string; base?: string }

/**
 * What a press does, in order: a registries verb with its input, a config write turning an extension off or on, or a
 * review, whose floor the view asks for once when the settings name none.
 */
export type Step =
  | { t: 'own'; scope: Scope; lines: string[]; verb: 'install' | 'adopt' | 'update'; input: Record<string, unknown> }
  | { t: 'call'; verb: `registries/${string}`; input: Record<string, unknown> }
  | { t: 'off'; id: string; off: boolean }
  | { t: 'review'; input: Scope }

/** A verdict as an ask says it: its kind and the reviewer's one line, from the board or the catalog alike. */
export type Said = { verdict: Verdict['verdict']; headline?: string }

/** What a press asks before it runs: the packages npm installs, the concerns raised, a failed review overridden, or an uninstall. */
export type Ask =
  | { t: 'unreviewed'; title: string; lines: string[]; npm: Npm | undefined; review: Press | undefined }
  | { t: 'packages'; title: string; npm: Npm }
  | { t: 'concerns'; title: string; said: Said }
  | { t: 'anyway'; title: string; said: Said; running: boolean }
  | { t: 'uninstall'; id: string; title: string; instead?: Press }
  | { t: 'removeSource'; name: string }

/** A press the pane offers: its words, its steps, and what it asks first. `id`: a stable name, for the menu and the tests. */
export type Press = { id: string; label: string; tip?: string; steps: Step[]; asks?: Ask[] }

/** A pane's presses: the emphasized press, its quiet neighbor, and the rest for ⋯. */
export type Presses = { primary?: Press; beside?: Press; more: Press[] }

const call = (verb: string, input: Record<string, unknown>): Step => ({ t: 'call', verb: `registries/${verb}`, input })

/** The asks before installing content: its concerns, then its packages, each its own confirm. */
const installAsks = (title: string, said: Said | undefined, npm: Npm | undefined): Ask[] => [
  ...(said?.verdict === 'concerns' ? [{ t: 'concerns' as const, title, said }] : []),
  ...(npm ? [{ t: 'packages' as const, title, npm }] : []),
]

/** An act's input acknowledging the packages npm installs, given once its ask was accepted. */
const withPackages = (input: Record<string, unknown>, npm: Npm | undefined) => (npm ? { ...input, acceptDependencies: true } : input)

const scopeOf = ({ source, entry }: Offer) => ({ url: source.url, dir: entry.dir, commit: newestOf(entry).commit })

const reviewPress = (id: string, label: string, offer: Offer, base?: string): Press => {
  return { id, label, steps: [{ t: 'review', input: { ...scopeOf(offer), ...(base && { base }) } }] }
}

const reach: Record<Entry['touches'][number], string> = {
  tower: 'In the tower itself, it runs as you on this Mac: it can read and change your files, run programs and reach the network.',
  browser: 'In the tower page, it sees your workers and what they write, and can do anything you can do there.',
  context: 'It adds words to what your workers are told, which they may follow.',
  runtimes: 'It starts workers on a runtime of its own.',
  processes: 'It runs commands on a schedule.',
}

type UnreviewedAct = { verb: 'install' } | { verb: 'adopt'; from: string } | { verb: 'update'; view: InstalledView }

const withoutReview = (title: string, offer: Offer, act: UnreviewedAct, review: Press | undefined): Press => {
  const { source, entry } = offer
  const newest = newestOf(entry)
  const entryAt = scopeOf(offer)
  const scope = act.verb === 'update' ? { ...entryAt, base: act.view.content } : entryAt
  const input = act.verb === 'update' ? { id: act.view.id, from: act.view.folder, commit: newest.commit } : act.verb === 'adopt' ? { ...entryAt, from: act.from } : entryAt
  const label = act.verb === 'update' ? `Update to ${newest.version}` : act.verb === 'adopt' ? `Use ${source.name}’s version` : 'Install'
  const lines = entry.touches.map((place) => reach[place])
  const npm = npmOf(entry)
  return {
    id: 'unreviewed',
    label: `${label}…`,
    asks: [{ t: 'unreviewed', title, lines, npm, review }],
    steps: [{ t: 'own', scope, lines, verb: act.verb, input: withPackages(input, npm) }],
  }
}

const presses = (primary: Press | undefined, more: (Press | undefined)[]): Presses => {
  const rest = more.filter((p, i, all): p is Press => p !== undefined && p.id !== primary?.id && all.findIndex((q) => q?.id === p.id) === i)
  return primary ? { primary, more: rest } : { more: rest }
}

/** The presses of an entry on offer and not installed. */
const offeredPresses = (part: Part, row: Extract<Row, { t: 'offered' }>): Presses => {
  const { entry, source } = row.offer
  const newest = newestOf(entry)
  const verdict = forAction(verdictOn(entry, newest.content))
  const install = (label: string, v: Verdict): Press => {
    const asks = installAsks(row.title, v, npmOf(entry))
    return {
      id: 'install',
      label: asks.length && !label.endsWith('\u2026') ? `${label}\u2026` : label,
      steps: [call('install', withPackages({ url: source.url, dir: entry.dir, commit: newest.commit, verdict: v.review }, npmOf(entry)))],
      asks,
    }
  }
  const again = reviewPress('review', 'Review again', row.offer)
  const mark = offeredMark(part, row.offer)
  switch (mark) {
    case undefined:
    case 'stopped':
    case 'reviewing': {
      if (verdict) return presses(verdict.verdict === 'pass' ? install('Install', verdict) : undefined, [])
      const review = mark === 'reviewing' ? undefined : mark === 'stopped' ? again : reviewPress('review', 'Review', row.offer)
      return { ...presses(review, []), beside: withoutReview(row.title, row.offer, { verb: 'install' }, review) }
    }
    case 'pass':
      return presses(install('Install', verdict!), [again])
    case 'concerns':
      return presses(install('Install\u2026', verdict!), [again])
    case 'block':
      if (verdict!.lifted) return presses(install('Install', verdict!), [again])
      return presses(undefined, [
        {
          id: 'anyway',
          label: 'Install anyway\u2026',
          steps: [call('lift', { review: verdict!.review }), ...install('', verdict!).steps],
          asks: [{ t: 'anyway', title: row.title, said: verdict!, running: false }, ...installAsks(row.title, undefined, npmOf(entry))],
        },
        again,
      ])
    default:
      return presses(undefined, [])
  }
}

const turn = (id: string, off: boolean): Press => ({ id: off ? 'off' : 'on', label: off ? 'Turn off' : 'Turn on', steps: [{ t: 'off', id, off }] })

/** Uninstall, whose ask offers turning it off instead while it runs. */
const uninstall = (row: { id: string; title: string }, folder: string, on: boolean): Press => ({
  id: 'uninstall',
  label: 'Uninstall\u2026',
  steps: [call('uninstall', { id: row.id, from: folder })],
  asks: [{ t: 'uninstall', id: row.id, title: row.title, ...(on && { instead: turn(row.id, true) }) }],
})

/** The folder it ran before this one, to go back to: the newest earlier act's that holds other content. */
export const earlierOf = (view: InstalledView) => view.history.filter((h) => h.folder !== view.folder && h.content !== view.content).at(-1)

/** The presses of an extension a registry act put in place. Every ask is built from the board, so an unread catalog never skips one. */
const installedPresses = (part: Part, row: Extract<Row, { t: 'installed' }>): Presses => {
  const { view } = row
  const off = row.ext?.state === 'off'
  const versions = row.offer?.entry.versions ?? []
  const back = earlierOf(view)
  const backPress: Press | undefined = back && { id: 'rollback', label: `Go back to ${versionWords(back.ref, versions)}`, steps: [call('rollback', { id: view.id, to: back.folder })] }
  const repair: Press = { id: 'repair', label: 'Repair', tip: 'Puts back the original files', steps: [call('repair', { id: view.id })] }
  const update = forAction(view.update)
  const standing = view.standing
  const npm = row.offer && npmOf(row.offer.entry)
  const updatePress: Press | undefined =
    view.offered && update && update.verdict !== 'block'
      ? {
          id: 'update',
          label: `Update to ${view.offered.version}${update.verdict === 'concerns' || npm ? '\u2026' : ''}`,
          steps: [call('update', withPackages({ id: view.id, from: view.folder, commit: view.offered.commit, verdict: update.review }, npm))],
          asks: installAsks(row.title, update, npm),
        }
      : undefined
  const reviewUpdate = view.offered && row.offer ? reviewPress('review', 'Review the update', row.offer, view.content) : undefined
  const keep: Press | undefined =
    view.state === 'blocked' && standing
      ? { id: 'keep', label: 'Keep it anyway\u2026', steps: [call('lift', { review: standing.review })], asks: [{ t: 'anyway', title: row.title, said: standing, running: true }] }
      : undefined
  const toggle = turn(view.id, !off)
  const remove = uninstall(row, view.folder, !off)
  if (preparingOf(part, view.id)) return presses(undefined, [toggle, remove])
  switch (view.state) {
    case 'missing':
    case 'drifted':
      return presses(repair, [backPress, toggle, remove])
    case 'failed':
      return presses(backPress ?? turn(view.id, true), [backPress && turn(view.id, true), remove])
    case 'blocked':
      return presses(off ? undefined : turn(view.id, true), [keep, backPress, off ? turn(view.id, false) : undefined, remove])
    case 'update-reviewed':
    case 'outdated':
    case 'reviewing': {
      if (view.state === 'update-reviewed' && update) return presses(updatePress, [reviewUpdate && { ...reviewUpdate, label: 'Review the update again' }, backPress, toggle, remove])
      const review = view.state === 'reviewing' ? undefined : reviewUpdate && updateStopped(part, view) ? { ...reviewUpdate, label: 'Review the update again' } : reviewUpdate
      const actions = presses(review, [backPress, toggle, remove])
      return view.offered && row.offer?.entry.compatible && newestOf(row.offer.entry).commit === view.offered.commit && !update ? { ...actions, beside: withoutReview(row.title, row.offer, { verb: 'update', view }, review) } : actions
    }
    case 'update-blocked':
      return presses(undefined, [reviewUpdate && { ...reviewUpdate, label: 'Review the update again' }, backPress, toggle, remove])
    case 'current':
      return presses(off ? turn(view.id, false) : undefined, [standing?.unreviewed && row.offer ? reviewPress('review', 'Review', row.offer) : undefined, backPress, toggle, remove])
    default:
      return presses(undefined, [backPress, toggle, remove])
  }
}

/** The presses of an extension the config names by a folder of its own. */
const localPresses = (part: Part, row: Extract<Row, { t: 'local' }>): Presses => {
  const off = row.ext.state === 'off'
  const broken = row.ext.state === 'failed' || row.ext.state === 'refused'
  const offer = row.offer
  const newest = offer && newestOf(offer.entry)
  const verdict = offer && forAction(verdictOn(offer.entry, newest!.content))
  const live = offer && reviewingOn(part, newest!.content)
  const use: Press | undefined =
    offer && verdict && (verdict.verdict !== 'block' || verdict.lifted)
      ? {
          id: 'adopt',
          label: `${verdict.unreviewed ? `Use ${offer.source.name}’s version` : 'Use the reviewed version'}${installAsks(row.title, verdict, npmOf(offer.entry)).length ? '\u2026' : ''}`,
          tip: `Puts ${offer.source.name}\u2019s ${newest!.version} in place of your folder, keeping its settings`,
          steps: [call('adopt', withPackages({ url: offer.source.url, dir: offer.entry.dir, commit: newest!.commit, from: row.ext.path, verdict: verdict.review }, npmOf(offer.entry)))],
          asks: installAsks(row.title, verdict, npmOf(offer.entry)),
        }
      : undefined
  const review = offer && !verdict && !live ? reviewPress('review', 'Review', offer) : undefined
  if (broken) return presses(turn(row.id, true), [])
  if (off) return presses(turn(row.id, false), [])
  const actions = presses(use ?? review, [turn(row.id, true)])
  return offer && !verdict && !preparingOf(part, row.id) && offer.entry.compatible
    ? { ...actions, beside: withoutReview(row.title, offer, { verb: 'adopt', from: row.ext.path! }, review) }
    : actions
}

/** The presses a row's pane gives: its one emphasized press, when its state has one, and the rest for ⋯. */
export const pressesOf = (part: Part, row: Row): Presses => {
  switch (row.t) {
    case 'offered':
      return offeredPresses(part, row)
    case 'installed':
      return installedPresses(part, row)
    case 'local':
      return localPresses(part, row)
    case 'builtIn':
      return presses(undefined, [turn(row.id, row.ext.state !== 'off')])
  }
}

/** The column's groups as titled, in order: what needs the user, updates, what is installed, each source, then what ships with the tower. */
export const groupTitle = (group: GroupKey, sources: readonly SourceView[]): string => {
  switch (group) {
    case 'needs':
      return 'Needs you'
    case 'updates':
      return 'Updates'
    case 'installed':
      return 'Installed'
    case 'builtIn':
      return 'Built in'
    default:
      return sources.find((s) => `source:${s.key}` === group)?.name ?? group.slice('source:'.length)
  }
}

/** The groups in order, each with its rows by title; a source's group is listed even when it offers nothing. */
export const groupsOf = (part: Part, placed: readonly Placed[], query: string): { group: GroupKey; rows: Placed[] }[] => {
  const q = query.trim().toLowerCase()
  const shown = placed.filter((p) => !q || p.row.title.toLowerCase().includes(q) || p.row.id.toLowerCase().includes(q))
  const order: GroupKey[] = ['needs', 'updates', 'installed', ...part.sources.map((s): GroupKey => `source:${s.key}`), 'builtIn']
  return order.map((group) => ({ group, rows: shown.filter((p) => p.group === group).sort((a, b) => a.row.title.localeCompare(b.row.title, undefined, { numeric: true })) }))
}

/**
 * The row a focus key names. An install, adopt or uninstall moves an extension between an entry on offer (keyed
 * `<source>:<folder>`) and an installed one (keyed by its id), so a key that no longer names a row finds the same
 * extension under its other key: the pane stays on what the user just acted on, and a link to either key keeps working.
 */
export const placedAt = (placed: readonly Placed[], key: string): Placed | undefined =>
  placed.find((p) => p.key === key) ??
  placed.find((p) => (p.row.t === 'installed' || p.row.t === 'local') && p.row.offer && entryKey(p.row.offer.source.key, p.row.offer.entry.dir) === key) ??
  placed.find((p) => p.row.t === 'offered' && p.row.offer.entry.id === key)

/** What the pane shows when its location names nothing: adding a source while there is none, else the first row the column lists, what is built in aside. */
export const defaultFocus = (part: Part, placed: readonly Placed[]): string | undefined =>
  part.sources.length + part.invalid.length === 0 ? 'add' : groupsOf(part, placed, '').find((g) => g.group !== 'builtIn' && g.rows.length)?.rows[0]?.key
