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

let catalogs = new Map<string, CatalogState>()
let signature: string | undefined
const heard = new Set<() => void>()

/** The catalogs as read so far, by source key. */
export const catalogsNow = (): ReadonlyMap<string, CatalogState> => catalogs

/** Calls `fn` whenever a catalog arrives, until the function it returns is called. */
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
