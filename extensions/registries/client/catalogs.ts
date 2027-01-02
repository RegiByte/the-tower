import type { ViewCtx } from '/lib/view.js'
import type { Catalog, CatalogState, Part } from './model.ts'

/**
 * Each source's catalog, read once per source and shared by every view of the page: read again only when what the
 * board says of the source or of its reviews, installs and acts changes, since the catalog carries its verdicts and
 * what is installed from it.
 */

type Tower = ViewCtx['tower']

/** What the board says that a catalog depends on: when it last differs, every source's catalog is read again. */
const signatureOf = (part: Part): string =>
  JSON.stringify([
    part.sources.map((s) => [s.key, s.checkedAt, s.tip?.commit, s.fetching?.job, s.health?.ok]),
    part.reviewing.map((r) => r.review),
    part.stopped?.map((s) => s.review),
    part.installed.map((v) => [v.id, v.folder, v.state]),
    part.acts.map((a) => [a.id, a.state, a.at]),
  ])

const errorOf = (err: unknown): CatalogState => {
  const e = err as { code?: string; message?: string }
  return { t: 'failed', code: e.code ?? 'internal', message: e.message ?? String(err) }
}

const checking = new Set<string>()
let catalogs = new Map<string, CatalogState>()
let signature: string | undefined
const heard = new Set<() => void>()

/** The catalogs as read so far, by source key. */
export const catalogsNow = (): ReadonlyMap<string, CatalogState> => catalogs

/** Calls `fn` whenever a catalog arrives or a check starts or ends, until the function it returns is called. */
export const onCatalogs = (fn: () => void): (() => void) => (heard.add(fn), () => void heard.delete(fn))

/** Reads every source's catalog again when the board's part changed what they depend on; keeps what was read meanwhile. */
export const syncCatalogs = (tower: Tower, part: Part): void => {
  const next = signatureOf(part)
  if (next === signature) return
  signature = next
  const keys = new Set(part.sources.filter((s) => s.checkedAt !== undefined).map((s) => s.key))
  catalogs = new Map([...catalogs].filter(([key]) => keys.has(key)))
  for (const key of keys) {
    if (!catalogs.has(key)) catalogs.set(key, { t: 'reading' })
    const asked = signature
    ;(tower.get(`registries/catalog/${key}` as never) as Promise<Catalog>).then(
      (catalog) => settle(asked, key, { t: 'read', catalog }),
      (err) => settle(asked, key, errorOf(err)),
    )
  }
}

/** A catalog read lands unless a newer sync asked again meanwhile. */
const settle = (asked: string, key: string, state: CatalogState) => {
  if (asked !== signature) return
  catalogs = new Map(catalogs).set(key, state)
  heard.forEach((fn) => fn())
}

type Source = Part['sources'][number]

/** The page knows about its own requests before a fetch appears on the board. */
export const checkingSource = (source: Source): boolean => checking.has(source.key) || !!source.fetching

/** Returns what prevented the check, if anything, so a batch can report each source independently. */
export const checkSource = async (tower: Tower, source: Source): Promise<string | undefined> => {
  const skipped = `Skipped ${source.name} because it’s already being checked.`
  if (checkingSource(source)) return skipped
  checking.add(source.key)
  heard.forEach((fn) => fn())
  try {
    await tower.call('registries/check' as never, { url: source.url } as never)
  } catch (err) {
    const e = err as Error & { code?: string }
    return e.code === 'refused' && e.message.startsWith('busy:') ? skipped : `${source.name}: ${e.message}`
  } finally {
    checking.delete(source.key)
    heard.forEach((fn) => fn())
  }
}
