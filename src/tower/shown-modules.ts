/**
 * A shown html page with its local module scripts bundled into it. The page runs sandboxed, at the null origin, where
 * a browser loads a module script, and every module it imports, in CORS mode; the shown read answers no CORS header,
 * so no module beside the page would load. Bundled, the page's local modules arrive inside the page itself, read
 * through the same rule the read serves them by, and nothing about who may read a shown file changes.
 */
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build, transform, type BuildFailure, type Plugin } from 'esbuild'

/**
 * A shown page: its absolute path, the address it is served under (`/shown/<session>`), why the shown read won't serve
 * a file to it as a module (undefined when it will), and a module file's text, read only once `refusal` let it.
 */
export type ShownPage = { file: string; base: string; refusal: (file: string) => string | undefined; read: (file: string) => string }

/** A start tag as written: where it starts and ends in the page's text, and whether it closes itself (`/>`). */
type Tag = { name: string; attrs: Map<string, string>; at: number; end: number; closed: boolean }
/** The text of a `<script>`: its tag, where the text starts, and where its end tag starts (the text's end when it has none). */
type Body = { tag: Tag; attrs: Map<string, string>; text: string; at: number; close: number }

const NAMED: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: '\u00a0' }

/** An attribute's value as the browser reads it: the common named references and every numeric one decoded. */
const entity = (s: string) => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|quot|apos|lt|gt|nbsp));/gi, (m, dec?: string, hex?: string, name?: string) =>
  dec ? String.fromCodePoint(Number(dec)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : NAMED[name!.toLowerCase()] ?? m)

/** Text blanked to spaces, its line breaks kept, so places in it are places in the text. */
const blank = (text: string) => text.replace(/[^\n]/g, ' ')

/**
 * A page's start tags outside comments, and the text of each `<script>`, read as text and not as tags; `markup` is the
 * page with its comments and script and style texts blanked, where an end tag found is one the parser reads as markup.
 */
const tagsOf = (html: string) => {
  const tags: Tag[] = [], scripts: Body[] = []
  const lower = html.toLowerCase()
  const next = /<!--[\s\S]*?(?:-->|$)|<([a-zA-Z][\w:-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/g
  let markup = ''
  let kept = 0
  let m: RegExpExecArray | null
  while ((m = next.exec(html))) {
    if (m[1] === undefined) {
      markup += html.slice(kept, m.index) + blank(m[0])
      kept = next.lastIndex
      continue
    }
    const name = m[1].toLowerCase()
    const attrs = new Map<string, string>()
    for (const a of m[2].matchAll(/([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) attrs.set(a[1].toLowerCase(), entity(a[2] ?? a[3] ?? a[4] ?? ''))
    const tag = { name, attrs, at: m.index, end: next.lastIndex, closed: m[3] === '/' }
    tags.push(tag)
    if (name === 'script' || name === 'style') {
      const end = lower.indexOf(`</${name}`, next.lastIndex)
      const close = end < 0 ? html.length : end
      if (name === 'script') scripts.push({ tag, attrs, text: html.slice(next.lastIndex, close), at: next.lastIndex, close })
      markup += html.slice(kept, next.lastIndex) + blank(html.slice(next.lastIndex, close))
      kept = close
      next.lastIndex = close
    }
  }
  return { tags, scripts, markup: markup + html.slice(kept) }
}

const isModule = (attrs: ReadonlyMap<string, string>) => (attrs.get('type') ?? '').toLowerCase() === 'module'

/** Whether a page has a module script, by `src` or inline: the only pages the shown read bundles. */
export const hasModuleScript = (html: string) => tagsOf(html).scripts.some((s) => isModule(s.attrs))

/** An import map's `imports` as written, or none when it isn't one: a map that doesn't parse resolves nothing. */
const importsOf = (json: string): Record<string, string> => {
  try {
    const imports = (JSON.parse(json) as { imports?: unknown }).imports
    return imports && typeof imports === 'object' ? Object.fromEntries(Object.entries(imports).filter(([, v]) => typeof v === 'string')) as Record<string, string> : {}
  } catch {
    return {}
  }
}

/** Whether a module specifier is bare: no relative or absolute path and no address, so only an import map resolves it. */
const bare = (specifier: string) => !/^(?:\.{0,2}\/|[a-z][a-z0-9+.-]*:)/i.test(specifier)

/**
 * Where an import map sends a bare module specifier, as the browser resolves it: its exact entry, else the longest
 * entry ending in `/` that it starts with; undefined when none does.
 */
const mapped = (specifier: string, imports: Readonly<Record<string, string>>): string | undefined => {
  if (Object.hasOwn(imports, specifier)) return imports[specifier]
  const prefix = Object.keys(imports).filter((k) => k.endsWith('/') && specifier.startsWith(k)).sort((a, b) => b.length - a.length)[0]
  return prefix === undefined ? undefined : imports[prefix] + specifier.slice(prefix.length)
}

/** The origin a page's addresses resolve against while bundling: no request is made to it. */
const TOWER = 'http://tower.invalid'

/**
 * Where an address a module names leads, resolved as the browser resolves it against the address of the file that
 * names it: a `file` the shown read serves under the page's base, by its absolute path; `online`, an address elsewhere
 * the browser loads as it does today; or `outside`, an address of the tower that isn't the page's session's shown read.
 */
const placeOf = (page: ShownPage, from: string, ref: string): { t: 'file'; file: string } | { t: 'online' } | { t: 'outside' } => {
  const base = TOWER + page.base + pathToFileURL(from).pathname
  if (!URL.canParse(ref, base)) return { t: 'outside' }
  const url = new URL(ref, base)
  if (url.origin !== TOWER) return /^(?:https?|data|blob):$/.test(url.protocol) ? { t: 'online' } : { t: 'outside' }
  if (!url.pathname.startsWith(page.base + '/')) return { t: 'outside' }
  try {
    return { t: 'file', file: fileURLToPath('file://' + url.pathname.slice(page.base.length)) }
  } catch {
    return { t: 'outside' }
  }
}

/** An import left as the page wrote it, which can't load in the tower: what it names, the file that names it, and why. */
export type Unresolved = { spec: string; importer: string; why: string }

/** Why a module script runs not at all, or only as far as its imports load: an import it can't load, or a bundle that failed. */
type Left = { t: 'unresolved'; unresolved: readonly Unresolved[] } | { t: 'failed'; why: string }

/** A module script of a page: one it names by `src`, or an inline one. */
type ModuleEntry = { t: 'src'; src: string } | { t: 'inline'; text: string }

/**
 * A module's text whose `import.meta.url` and `import.meta.resolve` answer for the module's own address, as they do
 * when the browser loads it by itself, not for the page it is bundled into. esbuild replaces each as an expression,
 * which no text in a string or a comment can look like, and the bundle renames the names the module is given, so two
 * modules' names never meet.
 */
const ownMeta = async (text: string, url: string): Promise<string> => {
  if (!text.includes('import.meta')) return text
  const { code } = await transform(text, { loader: 'js', define: { 'import.meta.url': '__towerShownUrl', 'import.meta.resolve': '__towerShownResolve' } })
  return `const __towerShownUrl = new URL(${JSON.stringify(url)}, location.href).href;\n`
    + 'const __towerShownResolve = (s) => /^\\.{0,2}\\//.test(s) ? new URL(s, __towerShownUrl).href : import.meta.resolve(s);\n'
    + code
}

/** The namespace of a module file of the page, by its absolute path. */
const FILE = 'shown'
/** The namespace of the page's inline modules, by their place among its module scripts. */
const PAGE = 'page'
/** The namespace of the one module that imports, in order, every module script of a page that joins its graph. */
const JOINT = 'joint'

const isBuildFailure = (e: unknown): e is BuildFailure => e instanceof Error && Array.isArray((e as Partial<BuildFailure>).errors)

/**
 * esbuild's failure for an import it would expand into every file a pattern matches (``import(`./x/${n}.js`)``): with
 * no `resolveDir` it has no folder to search, and names the pattern with a `*`.
 */
const GLOB = /^Could not resolve (?:import|require)\(".*\*.*"\)$/

/** How one import resolves: a module file or an inline module to read, or a specifier left as written. */
type Resolve = (spec: string, namespace: string, importer: string, unresolved: Unresolved[]) => { path: string; namespace?: string; external?: boolean }

/** What one build gave: its text and the files it read, or why it failed. */
type Built = { t: 'built'; text: string; used: readonly string[]; unresolved: readonly Unresolved[] } | { t: 'failed'; why: string }

/**
 * One esbuild build whose only entry is `contents`, every import answered by `resolve` and every module read through
 * the page's `read` or from its inline text. No module is given a `resolveDir`, so esbuild reads nothing from disk on
 * its own: an import it would expand from a pattern fails, named as an import of a computed name.
 */
const built = async (contents: string, page: ShownPage, entries: readonly ModuleEntry[], resolve: Resolve): Promise<Built> => {
  const used = new Set<string>()
  const unresolved: Unresolved[] = []
  const plugin: Plugin = {
    name: 'shown-only',
    setup(b) {
      b.onResolve({ filter: /.*/ }, (a) => a.kind === 'entry-point' ? { path: 'entry', namespace: JOINT } : resolve(a.path, a.namespace, a.importer, unresolved))
      b.onLoad({ filter: /.*/, namespace: JOINT }, () => ({ contents, loader: 'js' }))
      b.onLoad({ filter: /.*/, namespace: PAGE }, (a) => {
        const entry = entries[Number(a.path)]!
        return { contents: entry.t === 'inline' ? entry.text : '', loader: 'js' }
      })
      b.onLoad({ filter: /.*/, namespace: FILE }, async (a) => {
        used.add(a.path)
        return { contents: await ownMeta(page.read(a.path), page.base + pathToFileURL(a.path).pathname), loader: 'js' }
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
    const where = file === undefined ? '' : ` (${file.startsWith(`${PAGE}:`) ? 'itself' : path.basename(file.replace(/^[a-z]+:/, ''))}, line ${first.location!.line})`
    return { t: 'failed', why: (GLOB.test(first.text) ? 'an import of a computed name' : first.text) + where }
  }
}

/** The module scripts a page bundled into one, by their place among its module scripts, and each one left as written, with why. */
type ModuleGraph = { bundle: { text: string; joined: readonly number[] } | undefined; left: ReadonlyMap<number, Left> }

/**
 * A page's module scripts as one graph, so that a module two of them import runs once, as it does in the browser.
 * Each script is first bundled alone, to learn whether it can run: one whose graph imports what the shown read won't
 * serve it, or that doesn't parse, is left as written, with why; a script by an address elsewhere stays as written,
 * its `integrity` too, and loads as it does today. The rest are imported in document order by one module, bundled
 * once. Every import resolves as the browser would resolve it (a bare name through the import map, the rest against the
 * file that wrote it) and is taken only when the shown read serves it as a module; an address elsewhere stays as
 * written. No bundle when none of the scripts reads a file of the page.
 */
const moduleGraph = async (entries: readonly ModuleEntry[], imports: Readonly<Record<string, string>>, page: ShownPage): Promise<ModuleGraph> => {
  const why = (place: ReturnType<typeof placeOf>) => {
    if (place.t === 'outside') return 'an address the shown read doesn\'t serve this page'
    if (place.t === 'online') return undefined
    return page.refusal(place.file)
  }

  const joining = entries.map((e): { t: 'file'; file: string } | { t: 'inline' } | undefined => {
    if (e.t === 'inline') return { t: 'inline' }
    const place = placeOf(page, page.file, e.src)
    return place.t === 'file' && why(place) === undefined ? place : undefined
  })
  const leftAlone = new Map<number, Left>()
  for (const [k, e] of entries.entries()) {
    if (e.t !== 'src' || joining[k]) continue
    const place = placeOf(page, page.file, e.src)
    const reason = why(place)
    if (reason !== undefined) leftAlone.set(k, { t: 'unresolved', unresolved: [{ spec: e.src, importer: 'page', why: reason }] })
  }

  const resolve: Resolve = (spec, namespace, importer, unresolved) => {
    if (namespace === JOINT) {
      const j = joining[Number(spec)]!
      return j.t === 'file' ? { path: j.file, namespace: FILE } : { path: spec, namespace: PAGE }
    }
    const fromPage = namespace === PAGE
    const by = fromPage ? 'page' : importer
    const isBare = bare(spec)
    const ref = isBare ? mapped(spec, imports) : spec
    if (ref === undefined) {
      unresolved.push({ spec, importer: by, why: 'a bare name the page\'s import map doesn\'t map' })
      return { path: spec, external: true }
    }
    const place = placeOf(page, isBare || fromPage ? page.file : importer, ref)
    const reason = why(place)
    if (reason !== undefined) unresolved.push({ spec, importer: by, why: reason })
    if (place.t === 'file' && reason === undefined) return { path: place.file, namespace: FILE }
    return { path: spec, external: true }
  }
  const importing = (ks: readonly number[]) => ks.map((k) => `import ${JSON.stringify(String(k))}`).join('\n')

  const left = new Map<number, Left>(leftAlone)
  const joined: number[] = []
  for (const [k, j] of joining.entries()) {
    if (!j) continue
    const alone = await built(importing([k]), page, entries, resolve)
    if (alone.t === 'failed') left.set(k, alone)
    else if (alone.unresolved.length) left.set(k, { t: 'unresolved', unresolved: alone.unresolved })
    else if (alone.used.length) joined.push(k)
  }
  if (!joined.length) return { bundle: undefined, left }
  const whole = await built(importing(joined), page, entries, resolve)
  if (whole.t === 'failed') {
    for (const k of joined) left.set(k, whole)
    return { bundle: undefined, left }
  }
  return { bundle: { text: whole.text, joined }, left }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const attrEsc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;')

/**
 * Text for inside a `<script>`: no end tag and no comment opener the parser would read there. JavaScript reads both
 * escapes as the same characters in a string, a template and a regular expression of any flags, `u` and `v` included.
 */
const scriptSafe = (js: string) => js.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '\\x3C!--')

/** A start tag written again from its attributes, as the browser reads them. */
const tagText = (tag: Tag, attrs: ReadonlyMap<string, string>) => `<${tag.name}${[...attrs].map(([k, v]) => ` ${k}="${attrEsc(v)}"`).join('')}>`

/** The bar written at the top of a page whose module scripts can't all run in the tower, styled so the page's own CSS can't hide it. */
const barOf = (scripts: number, lines: readonly string[]) => {
  if (!lines.length) return ''
  const line = (text: string, bold = false) => `<span style="all:initial;display:block;font:inherit;color:inherit${bold ? ';font-weight:700' : ''}">${esc(text)}</span>`
  const head = line(`This page runs in the tower without ${scripts === 1 ? 'a module script' : `${scripts} module scripts`} it loads:`, true)
  return `<div role="note" aria-label="What this page can't load in the tower" style="all:initial;display:block;position:sticky;top:0;z-index:2147483647;box-sizing:border-box;width:100%;font:12px/1.45 system-ui,sans-serif;background:#fff3cd;color:#3d2e00;border-bottom:1px solid #d9b74a;padding:6px 10px">${head}${lines.map((l) => line(`· ${l}`)).join('')}</div>`
}

/** The elements whose content never runs as a script: a template's is inert, a noscript's and a textarea's is text. */
const INERT = ['template', 'noscript', 'textarea']

/** Whether a place in a page is inside an element whose scripts never run, by the start and end tags before it. */
const inert = (tags: readonly Tag[], markup: string, at: number) => INERT.some((name) =>
  tags.filter((t) => t.name === name && t.at < at).length > (markup.slice(0, at).match(new RegExp(`</${name}\\s*>`, 'gi'))?.length ?? 0))

/** A file named on the bar by its path below the page's folder, or the page itself. */
const named = (page: ShownPage, importer: string) => importer === 'page' ? 'the page' : path.relative(path.dirname(page.file), importer)

/**
 * A shown html page as the shown read serves it: its local module scripts, by `src` or inline, bundled into one inline
 * module at the place of the first, which runs them in document order; the others it joined removed. A module script
 * that imports what the shown read won't serve it, or that can't be bundled, stays as written and is named on a bar at
 * the top of the body, with why. An import map stays, and an address elsewhere loads as it does today. A page with
 * nothing to bundle and nothing to say comes back as it was.
 */
export const bundledPage = async (html: string, page: ShownPage): Promise<string> => {
  const { tags, scripts, markup } = tagsOf(html)
  const modules = scripts.filter((s) => isModule(s.attrs) && !inert(tags, markup, s.tag.at))
  const imports = Object.assign({}, ...scripts.filter((s) => !s.attrs.has('src') && (s.attrs.get('type') ?? '').toLowerCase() === 'importmap').map((s) => importsOf(s.text))) as Record<string, string>
  const entries = modules.map((s): ModuleEntry => {
    const src = s.attrs.get('src')
    return src === undefined ? { t: 'inline', text: s.text } : { t: 'src', src: src.trim() }
  })
  const { bundle, left } = await moduleGraph(entries, imports, page)

  const edits: { at: number; end: number; text: string }[] = []
  const lines: string[] = []
  for (const [k, s] of modules.entries()) {
    const label = s.attrs.get('src') ?? `the inline module at line ${html.slice(0, s.tag.at).split('\n').length}`
    const out = left.get(k)
    if (out?.t === 'failed') lines.push(`${label}: couldn't be bundled (${out.why}), so it doesn't run`)
    else if (out) lines.push(...out.unresolved.map((u) => `${label}: ${u.spec} in ${named(page, u.importer)} can't load here, ${u.why}`))
    if (!bundle?.joined.includes(k)) continue
    const end = s.close < html.length ? html.indexOf('>', s.close) + 1 : html.length
    if (bundle.joined[0] !== k) {
      edits.push({ at: s.tag.at, end, text: '' })
      continue
    }
    const attrs = new Map([...s.attrs].filter(([a]) => !['src', 'defer', 'async', 'integrity', 'crossorigin'].includes(a)))
    edits.push({ at: s.tag.at, end, text: `${tagText(s.tag, attrs)}${scriptSafe(bundle.text)}</script>` })
  }
  if (!edits.length && !lines.length) return html

  const body = tags.find((t) => t.name === 'body')
  const head = /<\/head\s*>/i.exec(markup)
  const root = tags.find((t) => t.name === 'html')
  const doctype = /^\s*<!doctype[^>]*>/i.exec(html)
  const barAt = body ? body.end : head ? head.index + head[0].length : root ? root.end : doctype ? doctype[0].length : 0
  edits.push({ at: barAt, end: barAt, text: barOf(left.size, lines) })

  let out = ''
  let at = 0
  for (const e of edits.toSorted((a, b) => a.at - b.at || a.end - b.end)) {
    out += html.slice(at, e.at) + e.text
    at = Math.max(at, e.end)
  }
  return out + html.slice(at)
}
