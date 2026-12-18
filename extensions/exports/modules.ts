import path from 'node:path'
import { bundleGraph, type ModulePlace, type Where } from '/lib/modules.js'
import { originOf, type Carried, type Left, type ModuleEntry, type ModuleGraph, type Unresolved } from './embed.ts'
import { placeIn } from './pages.ts'

/** What a page's module scripts need to be bundled: the page's path, the files carried, and its import map's `imports`. */
export type Bundling = { target: string; carried: Carried; imports: Readonly<Record<string, string>> }

const utf8 = new TextDecoder()

/**
 * A page's module scripts bundled from the carried files alone, as one graph (`bundleGraph`), so that a module two of
 * them import runs once, as it does in the browser. A reference is taken only when it names a carried script, by its
 * path below the page; an address elsewhere whose origin the export lets in stays as written, to load online; anything
 * else is left as written under the name the scan lists it by. A script by `src` that isn't carried stays as written,
 * an online one with its `integrity`. Nothing is read from disk.
 */
export const bundleModules = async (entries: readonly ModuleEntry[], page: Bundling): Promise<ModuleGraph> => {
  const isScript = (below: string) => page.carried.get(below)?.type === 'text/javascript'
  const fileOf = (below: string) => path.posix.join(path.posix.dirname(page.target), below)
  const place = (ref: string, from: string | null): ModulePlace<string> => {
    const at = placeIn(page.target, from === null ? page.target : fileOf(from), ref)
    if (at.t === 'file' && isScript(at.below)) return { t: 'file', file: at.below }
    if (at.t === 'remote' && 'origin' in originOf(ref)) return { t: 'online' }
    return { t: 'refused', reason: at.t === 'file' ? at.below : ref }
  }
  const graph = await bundleGraph(entries, page.imports, { place, read: (below) => utf8.decode(page.carried.get(below)!.bytes), name: (below) => below })
  const unresolved = (u: { spec: string; importer: string | null; why: { t: 'unmapped' } | { t: 'refused'; reason: string } }): Unresolved =>
    ({ spec: u.spec, importer: u.importer ?? 'page', key: u.why.t === 'refused' ? u.why.reason : u.spec })
  const failed = (why: string, where: Where | undefined) =>
    where === undefined ? why : `${why} (${where.file ?? 'itself'}${where.line === undefined ? '' : `, line ${where.line}`})`
  const left = new Map([...graph.left].map(([k, l]): [number, Left] => [k, l.t === 'failed'
    ? { t: 'failed', why: failed(l.why, l.where), reached: l.reached }
    : { ...l, unresolved: l.unresolved.map(unresolved) }]))
  return { bundle: graph.bundle, left }
}
