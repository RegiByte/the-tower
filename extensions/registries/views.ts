/**
 * What registries says of what it has seen: a catalog entry from an entry, its offered versions and its manifest, and
 * `tower x registries list`'s text. Author text (titles, descriptions) is data: kept to one line, the characters a
 * reader can't see escaped, and capped. Pure.
 */
import { lockedLine, type Dependencies, type InstalledView, type State } from './installs.ts'
import type { PastVerdict } from './reviews.ts'
import type { Notice, Offered, SourceView } from './seen.ts'
import type { BadSource } from './sources.ts'
import { unseenEscaped } from './pages.ts'
import type { Entry } from './tree.ts'

/** Where an entry's code runs or what it reaches, by the manifest keys that say so. */
export type Place = 'tower' | 'browser' | 'runtimes' | 'context' | 'processes'

/** The manifest keys that put code or text in each place. */
const PLACES: Record<Place, string[]> = {
  tower: ['server', 'folds', 'triggers', 'slots', 'around', 'answers', 'spawn'],
  browser: ['client', 'commands', 'views', 'renderers', 'themes'],
  runtimes: ['runtimes'],
  context: ['skills', 'guidance', 'items'],
  processes: ['checks'],
}

/** The places a manifest's keys reach: a policy item's `check` line runs as a command at its slots, a shelf entry opens in the browser. */
export const touchesOf = (manifest: Record<string, unknown>): Place[] => {
  const items = manifest.items as Record<string, unknown> | undefined
  const extra: Partial<Record<Place, boolean>> = {
    processes: typeof items === 'object' && items !== null && 'policies' in items,
    browser: manifest.shelf !== undefined,
  }
  return (Object.keys(PLACES) as Place[]).filter((place) => extra[place] || PLACES[place].some((key) => manifest[key] !== undefined))
}

/** The manifest keys that say who an entry is, or that the tower never reads, not what it adds. */
const IDENTITY = new Set(['id', 'version', 'title', 'description', 'requires', 'wants', 'provides', 'meta'])

const keysOf = (value: unknown): string[] => (typeof value === 'object' && value !== null && !Array.isArray(value) ? Object.keys(value) : [])

/** The names a manifest key holds: a map's keys, a list's strings or its items' `name`, `id`, `word` or `label`, none for a path or a flag. */
const namesOf = (value: unknown): unknown[] =>
  Array.isArray(value)
    ? value.map((v) => (typeof v === 'string' ? v : typeof v === 'object' && v !== null ? ((v as Record<string, unknown>).name ?? (v as Record<string, unknown>).id ?? (v as Record<string, unknown>).word ?? (v as Record<string, unknown>).label) : undefined))
    : keysOf(value)

/** The keys whose names sit one level down, a settings schema's properties, the themes under each renderer, the spawn fields, or nowhere: guidance is text for workers. */
const NAMED_BELOW: Record<string, (value: unknown) => unknown[]> = {
  settings: (value) => keysOf((value as { properties?: unknown } | undefined)?.properties),
  themes: (value) => keysOf(value).flatMap((renderer) => keysOf((value as Record<string, unknown>)[renderer])),
  spawn: (value) => keysOf((value as { fields?: unknown } | undefined)?.fields),
  guidance: () => [],
}

/**
 * What a manifest adds, by key: each key that isn't its identity, with the names under it (`namesOf`, or the level
 * below for the keys of `NAMED_BELOW`), none for a key that names nothing; `skills` names the skills its folder holds,
 * which the manifest doesn't (`skillNamesAt`). Names are author text, each kept to one line.
 */
export const contributesOf = (manifest: Record<string, unknown>, skills: string[]): Record<string, string[]> =>
  Object.fromEntries(
    Object.entries(manifest)
      .filter(([key]) => !IDENTITY.has(key))
      .map(([key, value]) => [key, (key === 'skills' ? skills : (NAMED_BELOW[key] ?? namesOf)(value)).flatMap((n) => oneLine(n, 120) ?? [])]),
  )

/** Author text as one line of at most `max` characters, control characters made spaces, the other characters a reader can't see escaped. */
export const oneLine = (text: unknown, max: number): string | undefined => {
  if (typeof text !== 'string') return undefined
  const line = unseenEscaped(text.replace(/[\s\x00-\x1f\x7f-\x9f]+/g, ' ').trim())
  return line.length > max ? `${line.slice(0, max - 1).toWellFormed()}…` : line || undefined
}

/** A version as compared with another: `v1.2.0`, `1.2.0` and `1.2` are one. */
export const bareVersion = (v: string): string => v.replace(/^v/, '').replace(/(\.0)+$/, '')

/** Whether a tower at API `running` meets `required`: the same major, at its minor or newer. */
export const meets = (running: string, required: string): boolean => {
  const [rm, rn] = running.split('.').map(Number)
  const [qm, qn] = required.split('.').map(Number)
  return rm === qm && rn! >= qn!
}

/** A file of an entry too large for the catalog to read before review, its size and the catalog's limit, in bytes. */
export type Unlisted = { file: string; bytes: number; limit: number }

export type CatalogEntry = {
  preview?: Omit<import('/lib/board.js').Board['extensions'][number], 'state' | 'problems' | 'bundled'>
  pictures?: Picture[]
  samples?: Record<string, Record<string, ReturnType<typeof themeValues>>>
  previewProblem?: string
  dir: string
  id?: string
  invalid?: string
  title?: string
  description?: string
  /** The manifest's own `version` at the newest offered version, shown beside the tag. */
  manifestVersion?: string
  /** The newest tag's version and the manifest's `version` disagree. */
  versionMismatch?: true
  requires?: string
  compatible: boolean
  touches: Place[]
  versions: Offered[]
  /** Every verdict given on this folder of the source, newest first, whatever content it judged. */
  verdicts?: PastVerdict[]
  /** What npm would install for its newest version, from its lockfile, the aliases first: no review reads their code. */
  dependencies?: Dependencies
  /** Its package.json or lockfile when that is too large for the catalog to read: its packages go unlisted until a review or an install lists them. */
  dependenciesUnlisted?: Unlisted
  /** What its newest version's manifest adds, by key, with the names under each (`contributesOf`). */
  contributes?: Record<string, string[]>
  /** The extension a registry act installed from this entry, with its state. */
  installed?: { id: string; folder: string; content: string; state: State }
}

/** An entry of the catalog, from its newest offered version's manifest, with the verdicts its folder was given. */
export const catalogEntryOf = (entry: Entry, versions: Offered[], manifest: Record<string, unknown> | undefined, skills: string[], api: string, verdicts: PastVerdict[]): CatalogEntry => {
  const newest = versions[0]!
  const requires = oneLine((manifest?.requires as { tower?: unknown } | undefined)?.tower, 20)
  const manifestVersion = oneLine(manifest?.version, 40)
  return {
    dir: entry.dir,
    ...(entry.id !== undefined && { id: entry.id }),
    ...(entry.invalid !== undefined && { invalid: oneLine(entry.invalid, 300) ?? '' }),
    ...(oneLine(manifest?.title, 80) && { title: oneLine(manifest?.title, 80) }),
    ...(oneLine(manifest?.description, 300) && { description: oneLine(manifest?.description, 300) }),
    ...(manifestVersion && { manifestVersion }),
    ...(manifestVersion && !newest.unreleased && bareVersion(manifestVersion) !== bareVersion(newest.version) && { versionMismatch: true as const }),
    ...(requires && { requires }),
    compatible: entry.invalid === undefined && requires !== undefined && /^\d+\.\d+$/.test(requires) && meets(api, requires),
    touches: manifest ? touchesOf(manifest) : [],
    ...(manifest && { contributes: contributesOf(manifest, skills) }),
    versions,
    ...(verdicts.length && { verdicts: verdicts.map((v) => (v.headline ? { ...v, headline: unseenEscaped(v.headline) } : v)) }),
  }
}

const ago = (at: number, now: number): string => {
  const minutes = Math.round((now - at) / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  return hours < 48 ? `${hours} h ago` : `${Math.round(hours / 24)} days ago`
}

/** Text a source's author or git wrote, safe to print on one line. */
const said = (text: string, max = 120): string => oneLine(text, max) ?? ''

const noticeLine = (n: Notice): string => {
  switch (n.t) {
    case 'rewritten':
      return `rewritten release: ${said(n.url)} ${said(n.ref)} ${n.commit ? `moved to ${n.commit.slice(0, 10)}` : 'was deleted'}${n.dirs.length ? `, changing ${n.dirs.map((d) => JSON.stringify(said(d))).join(', ')}` : ''}`
    case 'moved':
      return `moved: ${said(n.url)} ${said(n.ref)} now points at ${n.commit.slice(0, 10)}, with no entry's content changed`
    case 'outdated':
      return `outdated: ${said(n.id)} has ${said(n.offered.version)} on offer from ${said(n.url)}`
    case 'source-removed':
      return `source removed: ${said(n.id)} came from ${said(n.url)}, no longer a source`
  }
}

/** An installed extension as `list` shows it: with what npm installed for it, when it has dependencies. */
export type ListedInstall = InstalledView & { dependencies?: Dependencies }

/** One installed extension's line and what can be done next: the content it runs, the base an update's review takes, and each folder an earlier act put in place, which `rollback --to` names. */
const installedLines = (v: ListedInstall): string[] => [
  `${said(v.id)}  ${v.state}  ${said(v.ref)} (${v.commit.slice(0, 10)}) from ${said(v.url)}${v.dir ? ` ${JSON.stringify(said(v.dir))}` : ''}`,
  `  folder ${v.folder} (content ${v.content}); verdict ${v.standing ? `${v.standing.verdict} (${v.standing.unreviewed ? 'not reviewed, ' : ''}review ${v.standing.review}${v.standing.runtime ? `, on ${v.standing.runtime}` : ''})` : 'none standing'}`,
  ...(v.offered ? [`  on offer: ${said(v.offered.version)} (${v.offered.commit.slice(0, 10)})${v.update ? `, ${v.update.unreviewed ? 'not reviewed, verdict' : 'reviewed'} ${v.update.verdict} (review ${v.update.review}${v.update.runtime ? `, on ${v.update.runtime}` : ''})` : ', not reviewed'}`] : []),
  ...(v.reviewing ? [`  reviewing: ${said(v.reviewing.callsign)} (review ${v.reviewing.review})`] : []),
  ...v.history.filter((h) => h.folder !== v.folder).map((h) => `  earlier: ${h.act} ${said(h.ref)} (${h.commit.slice(0, 10)}), folder ${h.folder}, content ${h.content}`),
  ...(v.dependencies ? [`  dependencies, whose code no review read: ${v.dependencies.packages.map(({ at, ...l }) => said(lockedLine(at, l), 200)).join('; ') || 'none locked'}`] : []),
]

/** `tower x registries list`: each source, where it stands and its key, each source never checked and why, the installed extensions, then the notices. */
export const listText = (sources: readonly SourceView[], invalid: readonly BadSource[], notices: readonly Notice[], now: number, installed: readonly ListedInstall[]): string => {
  if (!sources.length && !invalid.length && !installed.length) return 'No sources. Add one: tower x registries add --url <git URL> [--branch <name>]\n'
  const lines = sources.flatMap((s) => {
    const follow = s.follow === 'tags' ? 'version tags' : `branch ${s.follow.branch} (unreleased)`
    const health = !s.health ? 'not checked yet' : s.health.ok ? 'answers' : `${s.health.code}: ${said(s.health.message ?? '', 300)}`
    return [
      `${s.key}  ${s.url}`,
      `  follows ${follow}; ${health}${s.checkedAt !== undefined ? `; checked ${ago(s.checkedAt, now)}` : ''}${s.fetching ? `; fetching (job ${s.fetching.job})` : ''}`,
      ...(s.tip ? [`  last change: ${said(s.tip.ref)} → ${s.tip.commit?.slice(0, 10) ?? 'gone'}${s.tip.moved ? ' (moved)' : ''}`] : []),
      `  catalog: tower x registries catalog ${s.key}`,
    ]
  })
  const bad = invalid.flatMap((b) => [`invalid  ${said(b.url, 300)}`, `  never checked: ${said(b.problem, 300)}`, `  remove it: tower x registries remove '${said(b.url, 300)}'`])
  const installs = installed.length ? ['', 'Installed:', ...installed.flatMap((v) => installedLines(v).map((l) => `  ${l}`))] : []
  return `${[...lines, ...bad, ...installs, ...(notices.length ? ['', 'Notices:', ...notices.map((n) => `  ${noticeLine(n)}`)] : [])].join('\n')}\n`
}

/** Author pictures are inert metadata. Only the scene name and its contribution are read from the recipe. */
export type Picture = { of: string; light?: string; dark?: string }

export const picturesOf = (text: string, files: Set<string>, url: (rel: string) => string): Picture[] => {
  let recipe
  try {
    recipe = JSON.parse(text)
  } catch {
    return []
  }
  if (!Array.isArray(recipe?.scenes)) return []
  return recipe.scenes.flatMap((scene: { name?: unknown; of?: unknown }) => {
    if (typeof scene?.of !== 'string' || !/^[a-z]+\.[a-z0-9_.-]+$/i.test(scene.of) || typeof scene.name !== 'string' || !/^[\w-]+$/.test(scene.name)) return []
    const light = `shots/${scene.name}-light.png`
    const dark = `shots/${scene.name}-dark.png`
    return files.has(light) || files.has(dark)
      ? [{ of: scene.of, ...(files.has(light) && { light: url(light) }), ...(files.has(dark) && { dark: url(dark) }) }] : []
  })
}

export const visibleText = (value: unknown): unknown => {
  if (typeof value === 'string') return unseenEscaped(value)
  if (Array.isArray(value)) return value.map(visibleText)
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [unseenEscaped(k), visibleText(v)]))
  return value
}

/** A sample forces one scheme. Media queries, nested rules and other selectors do not apply to it. */
export const themeValues = (css: string) => {
  const light: Record<string, string> = {}
  const dark: Record<string, string> = {}
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '')
  let start = 0
  let open = 0
  let depth = 0
  for (const token of text.matchAll(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[{};]/g)) {
    const i = token.index
    if (token[0] === ';' && !depth) start = i + 1
    if (token[0] === '{' && depth++ === 0) open = i
    if (token[0] !== '}' || !depth || --depth) continue
    const selector = text.slice(start, open).trim()
    start = i + 1
    const scheme = /^:root(?:\[data-scheme=['"]?(light|dark)['"]?\])?$/.exec(selector)
    if (!scheme) continue
    for (const declaration of text.slice(open + 1, i).split(';')) {
      const match = /^\s*(--[\w-]+)\s*:\s*(#[\da-f]{3,8}|[a-z-]+|[\d.]+(?:px|em|rem|%)?|var\(--[\w-]+\))\s*$/i.exec(declaration)
      if (!match) continue
      if (scheme[1] !== 'dark') light[match[1]!] = match[2]!
      if (scheme[1] !== 'light') dark[match[1]!] = match[2]!
    }
  }
  return { light, dark }
}
