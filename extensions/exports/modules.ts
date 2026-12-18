import path from 'node:path'
import { build, type BuildFailure, type Plugin } from 'esbuild'
import { originOf, type Carried, type Left, type ModuleEntry, type ModuleGraph, type Unresolved } from './embed.ts'
import { bare, mapped, placeIn } from './pages.ts'

/** The namespace of a carried file, by its path below the page. */
const CARRIED = 'carried'
/** The namespace of the page's inline modules, by their place among its module scripts. */
const PAGE = 'page'
/** The namespace of the one module that imports, in order, every module script of a page that joins its graph. */
const JOINT = 'joint'

const utf8 = new TextDecoder()

const isBuildFailure = (e: unknown): e is BuildFailure => e instanceof Error && Array.isArray((e as Partial<BuildFailure>).errors)

/**
 * An import esbuild would expand into every file a pattern matches: a template literal or a string joined to something,
 * starting `./` or `../` (``import(`./x/${n}.js`)``, `import('../x/' + n)`, the same with `require`). Such a pattern
 * never reaches a plugin, so a module holding one is refused before esbuild reads it. A computed name with any other
 * start (an address, a variable) stays an `import()` that runs as written.
 */
const COMPUTED = /\b(?:import|require)\s*\(\s*(?:`\.\.?\/|(["'])\.\.?\/[^"'\n]*\1\s*\+)/

/** What a page's module scripts need to be bundled: the page's path, the files carried, and its import map's `imports`. */
export type Bundling = { target: string; carried: Carried; imports: Readonly<Record<string, string>> }

/** How one import resolves: a carried file or an inline module to read, or a specifier left as written. */
type Resolve = (spec: string, namespace: string, importer: string, unresolved: Unresolved[]) => { path: string; namespace?: string; external?: boolean }

/** What one build gave: its text and the carried files it read, or why it failed and what it had read by then. */
type Built = { t: 'built'; text: string; used: readonly string[]; unresolved: readonly Unresolved[] } | { t: 'failed'; why: string; used: readonly string[] }

/**
 * One esbuild build whose only entry is `contents`, every import answered by `resolve` and every module read from the
 * carried bytes or the page's inline text. Nothing is read from disk: no module is given a `resolveDir`, and a module
 * holding an import esbuild would expand from a pattern is refused (`COMPUTED`).
 */
const built = async (contents: string, page: Bundling, entries: readonly ModuleEntry[], resolve: Resolve): Promise<Built> => {
  const used = new Set<string>()
  const unresolved: Unresolved[] = []
  const load = (text: string, file: string) => {
    const at = text.search(COMPUTED)
    if (at < 0) return { contents: text, loader: 'js' as const }
    return { errors: [{ text: 'an import of a computed name', location: { file, line: text.slice(0, at).split('\n').length } }] }
  }
  const plugin: Plugin = {
    name: 'carried-only',
    setup(b) {
      b.onResolve({ filter: /.*/ }, (a) => a.kind === 'entry-point' ? { path: 'entry', namespace: JOINT } : resolve(a.path, a.namespace, a.importer, unresolved))
      b.onLoad({ filter: /.*/, namespace: JOINT }, () => ({ contents, loader: 'js' }))
      b.onLoad({ filter: /.*/, namespace: PAGE }, (a) => {
        const entry = entries[Number(a.path)]!
        return load(entry.t === 'inline' ? entry.text : '', 'itself')
      })
      b.onLoad({ filter: /.*/, namespace: CARRIED }, (a) => {
        used.add(a.path)
        return load(utf8.decode(page.carried.get(a.path)!.bytes), a.path)
      })
    },
  }
  try {
    const { outputFiles } = await build({ entryPoints: ['entry'], bundle: true, write: false, format: 'esm', logLevel: 'silent', plugins: [plugin] })
    return { t: 'built', text: outputFiles[0].text, used: [...used], unresolved }
  } catch (e) {
    if (!isBuildFailure(e)) throw e
    const [first] = e.errors
    const file = first.location?.file
    const where = file === undefined ? '' : ` (${file.startsWith(`${PAGE}:`) ? 'itself' : file.replace(/^[a-z]+:/, '')}, line ${first.location!.line})`
    return { t: 'failed', why: first.text + where, used: [...used] }
  }
}

/** How a module script joins a page's graph: by the carried file it names, by its own inline text, or by an address that loads online. */
type Joining = { t: 'carried'; below: string } | { t: 'inline' } | { t: 'online'; src: string }

/**
 * A page's module scripts bundled from the carried files alone, as one graph, so that a module two of them import runs
 * once, as it does in the browser. Each script is first bundled alone, to learn whether it can run: one whose graph
 * imports something the export doesn't hold, or that doesn't parse, is left as written, with why; a script by `src`
 * that is neither carried nor online stays as written. The rest are imported in document order by one module, bundled
 * once. Every import is resolved as the browser would (a bare name through the import map, the rest relative to the
 * file that wrote it) and taken only when it names a carried script; an address elsewhere whose origin the export lets
 * in stays as written, to load online. No bundle when none of the scripts uses a carried file. Nothing is read from disk.
 */
export const bundleModules = async (entries: readonly ModuleEntry[], page: Bundling): Promise<ModuleGraph> => {
  const isScript = (below: string) => page.carried.get(below)?.type === 'text/javascript'
  const fileOf = (below: string) => path.posix.join(path.posix.dirname(page.target), below)
  const online = (ref: string) => 'origin' in originOf(ref)

  const joining = entries.map((e): Joining | undefined => {
    if (e.t === 'inline') return { t: 'inline' }
    const place = placeIn(page.target, page.target, e.src)
    if (place.t === 'file' && isScript(place.below)) return { t: 'carried', below: place.below }
    return place.t === 'remote' && online(e.src) ? { t: 'online', src: e.src } : undefined
  })

  const resolve: Resolve = (spec, namespace, importer, unresolved) => {
    if (namespace === JOINT) {
      const j = joining[Number(spec)]!
      return j.t === 'carried' ? { path: j.below, namespace: CARRIED } : j.t === 'inline' ? { path: spec, namespace: PAGE } : { path: j.src, external: true }
    }
    const fromPage = namespace === PAGE
    const by = fromPage ? 'page' : importer
    const module = bare(spec)
    const ref = module ? mapped(spec, page.imports) : spec
    if (ref === undefined) {
      unresolved.push({ spec, importer: by, key: spec })
      return { path: spec, external: true }
    }
    const place = placeIn(page.target, module || fromPage ? page.target : fileOf(importer), ref)
    if (place.t === 'file' && isScript(place.below)) return { path: place.below, namespace: CARRIED }
    if (!(place.t === 'remote' && online(ref))) unresolved.push({ spec, importer: by, key: place.t === 'file' ? place.below : ref })
    return { path: spec, external: true }
  }
  const importing = (ks: readonly number[]) => ks.map((k) => `import ${JSON.stringify(String(k))}`).join('\n')

  const left = new Map<number, Left>()
  const joined: number[] = []
  for (const [k, j] of joining.entries()) {
    if (!j) continue
    if (j.t === 'online') {
      joined.push(k)
      continue
    }
    const alone = await built(importing([k]), page, entries, resolve)
    if (alone.t === 'failed') left.set(k, { t: 'failed', why: alone.why, reached: alone.used })
    else if (alone.unresolved.length) left.set(k, { t: 'unresolved', unresolved: alone.unresolved, reached: alone.used })
    else joined.push(k)
  }
  if (!joined.some((k) => joining[k]!.t !== 'online')) return { bundle: undefined, left }
  const whole = await built(importing(joined), page, entries, resolve)
  if (whole.t === 'failed') {
    for (const k of joined) if (joining[k]!.t !== 'online') left.set(k, { t: 'failed', why: whole.why, reached: whole.used })
    return { bundle: undefined, left }
  }
  return whole.used.length ? { bundle: { text: whole.text, joined, used: whole.used }, left } : { bundle: undefined, left }
}
