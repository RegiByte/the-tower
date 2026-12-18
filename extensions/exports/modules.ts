import path from 'node:path'
import { build, type BuildFailure, type Plugin } from 'esbuild'
import type { Carried, ModuleBundle, ModuleEntry, Unresolved } from './embed.ts'
import { bare, mapped, placeIn } from './pages.ts'

/** The namespace of a carried file, by its path below the page. */
const CARRIED = 'carried'
/** The namespace of the page's inline module, the one file of a bundle that isn't carried. */
const PAGE = 'page'
/** The inline module's path in its namespace, as esbuild names it in the bundle's comments (`// page:inline`). */
const INLINE = 'inline'

const utf8 = new TextDecoder()

const isBuildFailure = (e: unknown): e is BuildFailure => e instanceof Error && Array.isArray((e as Partial<BuildFailure>).errors)

/** What a page's module script needs to be bundled: the page's path, the files carried, and its import map's `imports`. */
export type Bundling = { target: string; carried: Carried; imports: Readonly<Record<string, string>> }

/**
 * A module script of a page bundled from the carried files alone: every import is resolved as the browser would (a bare
 * name through the import map, the rest relative to the file that wrote it) and taken only when it names a carried
 * script; anything else is left as written, so an address elsewhere still loads online through the page's import map,
 * and what is neither is listed as unresolved. Nothing is read from disk: esbuild sees only the carried bytes. Undefined
 * for a script by `src` that isn't a carried file, which stays as written.
 */
export const bundleModule = async (entry: ModuleEntry, page: Bundling): Promise<ModuleBundle | undefined> => {
  const isScript = (below: string) => page.carried.get(below)?.type === 'text/javascript'
  const start = entry.t === 'src' ? placeIn(page.target, page.target, entry.src) : undefined
  if (start && (start.t !== 'file' || !isScript(start.below))) return undefined

  const used = new Set<string>()
  const unresolved: Unresolved[] = []
  const fileOf = (below: string) => path.posix.join(path.posix.dirname(page.target), below)
  const carriedOnly: Plugin = {
    name: 'carried-only',
    setup(b) {
      b.onResolve({ filter: /.*/ }, (a) => {
        if (a.kind === 'entry-point') return start?.t === 'file' ? { path: start.below, namespace: CARRIED } : { path: INLINE, namespace: PAGE }
        const fromPage = a.namespace === PAGE
        const importer = fromPage ? PAGE : a.importer
        const module = bare(a.path)
        const ref = module ? mapped(a.path, page.imports) : a.path
        if (ref === undefined) {
          unresolved.push({ spec: a.path, importer, key: a.path })
          return { path: a.path, external: true }
        }
        const place = placeIn(page.target, module || fromPage ? page.target : fileOf(importer), ref)
        if (place.t === 'file' && isScript(place.below)) return { path: place.below, namespace: CARRIED }
        if (place.t !== 'remote' && place.t !== 'none') unresolved.push({ spec: a.path, importer, key: place.t === 'file' ? place.below : ref })
        return { path: a.path, external: true }
      })
      b.onLoad({ filter: /.*/, namespace: PAGE }, () => ({ contents: entry.t === 'inline' ? entry.text : '', loader: 'js' }))
      b.onLoad({ filter: /.*/, namespace: CARRIED }, (a) => {
        used.add(a.path)
        return { contents: utf8.decode(page.carried.get(a.path)!.bytes), loader: 'js' }
      })
    },
  }

  try {
    const { outputFiles } = await build({
      entryPoints: [start?.t === 'file' ? start.below : INLINE], bundle: true, write: false, format: 'esm', logLevel: 'silent', plugins: [carriedOnly],
    })
    return { t: 'bundled', text: outputFiles[0].text, used: [...used], unresolved }
  } catch (e) {
    if (!isBuildFailure(e)) throw e
    const [first] = e.errors
    const file = first.location?.file.replace(/^[a-z]+:/, '')
    return { t: 'failed', why: first.location ? `${first.text} (${first.location.file.startsWith(`${PAGE}:`) ? 'the page' : file}, line ${first.location.line})` : first.text }
  }
}
