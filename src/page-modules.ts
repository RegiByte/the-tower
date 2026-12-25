/**
 * A page's module scripts read and bundled as one graph, from files a caller reaches its own way: the shown read's
 * files on disk, an export's carried bytes. Nothing here reads a file but through the caller's `read`, and esbuild is
 * given no folder to search.
 */
import { init as initLexer, parse as lexModule, type DynamicImport, type Import } from 'es-module-lexer'
import { build, transform, type BuildFailure, type Plugin, type TransformFailure } from 'esbuild'

/** A start tag as written: where it starts and ends in the page's text, and whether it closes itself (`/>`). */
export type Tag = { name: string; attrs: Map<string, string>; at: number; end: number; closed: boolean }
/** The text of a `<script>` or `<style>`: its tag, where the text starts, and where its end tag starts (the text's end when it has none). */
export type Body = { tag: Tag; attrs: Map<string, string>; text: string; at: number; close: number }

const NAMED: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: '\u00a0' }

/** An attribute's value as the browser reads it: the common named references and every numeric one decoded. */
export const entity = (s: string) => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|quot|apos|lt|gt|nbsp));/gi, (m, dec?: string, hex?: string, name?: string) =>
  dec ? String.fromCodePoint(Number(dec)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : NAMED[name!.toLowerCase()] ?? m)

const attrEsc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;')

/** A start tag written again from its attributes, as the browser reads them. */
export const tagText = (tag: Tag, attrs: ReadonlyMap<string, string>) => `<${tag.name}${[...attrs].map(([k, v]) => ` ${k}="${attrEsc(v)}"`).join('')}>`

/** Text blanked to spaces, its line breaks kept, so places in it are places in the text. */
const blank = (text: string) => text.replace(/[^\n]/g, ' ')

/**
 * A page's start tags, each with its attributes, outside comments; the text of each `<script>` and `<style>`, which is
 * read as text, not as tags, so a `<!--` in a script is the script's; and `markup`, the page with its comments and those
 * texts blanked, where an end tag found is one the parser reads as markup.
 */
export const tagsOf = (html: string) => {
  const tags: Tag[] = [], scripts: Body[] = [], styles: Body[] = []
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
      ;(name === 'script' ? scripts : styles).push({ tag, attrs, text: html.slice(next.lastIndex, close), at: next.lastIndex, close })
      markup += html.slice(kept, next.lastIndex) + blank(html.slice(next.lastIndex, close))
      kept = close
      next.lastIndex = close
    }
  }
  return { tags, scripts, styles, markup: markup + html.slice(kept) }
}

/** The elements whose content never runs as a script: a template's is inert, a noscript's and a textarea's is text. */
const INERT = ['template', 'noscript', 'textarea']

/** Whether a place in a page (`tagsOf`'s tags and markup) is inside an element whose scripts never run, by the start and end tags before it. */
const inert = (tags: readonly Tag[], markup: string, at: number) => INERT.some((name) =>
  tags.filter((t) => t.name === name && t.at < at).length > (markup.slice(0, at).match(new RegExp(`</${name}\\s*>`, 'gi'))?.length ?? 0))

/** Whether a script's attributes make it a module script. */
export const isModule = (attrs: ReadonlyMap<string, string>) => (attrs.get('type') ?? '').toLowerCase() === 'module'

/** A module script of a page: one it names by `src`, or an inline one. */
export type ModuleEntry = { t: 'src'; src: string } | { t: 'inline'; text: string }

/** A page's text with its line ends as the parser reads them. */
const parsed = (text: string) => text.replace(/\r\n?/g, '\n')

/**
 * The module scripts of a page that run, in document order, as `tagsOf` reads them: none inside a `<template>`, a
 * `<noscript>` or a `<textarea>`, whose scripts never run.
 */
export const moduleScripts = (html: string): Body[] => {
  const { tags, scripts, markup } = tagsOf(html)
  return scripts.filter((s) => isModule(s.attrs) && !inert(tags, markup, s.tag.at))
}

/** The module scripts of a page that run (`moduleScripts`), in document order, a `src` as the browser reads it, trimmed. */
export const moduleEntries = (text: string): ModuleEntry[] => moduleScripts(parsed(text)).map((s): ModuleEntry => {
  const src = s.attrs.get('src')
  return src === undefined ? { t: 'inline', text: s.text } : { t: 'src', src: src.trim() }
})

/** An import map's `imports` as written, or none when it isn't one: a map that doesn't parse resolves nothing. */
export const importsOf = (json: string): Record<string, string> => {
  try {
    const imports = (JSON.parse(json) as { imports?: unknown }).imports
    return imports && typeof imports === 'object' ? Object.fromEntries(Object.entries(imports).filter(([, v]) => typeof v === 'string')) as Record<string, string> : {}
  } catch {
    return {}
  }
}

/** Whether a module specifier is bare: no relative or absolute path and no address, so only an import map resolves it. */
export const bare = (specifier: string) => !/^(?:\.{0,2}\/|[a-z][a-z0-9+.-]*:)/i.test(specifier)

/**
 * Where an import map sends a bare module specifier, as the browser resolves it: its exact entry, else the longest
 * entry ending in `/` that it starts with; undefined when none does.
 */
export const mapped = (specifier: string, imports: Readonly<Record<string, string>>): string | undefined => {
  if (Object.hasOwn(imports, specifier)) return imports[specifier]
  const prefix = Object.keys(imports).filter((k) => k.endsWith('/') && specifier.startsWith(k)).sort((a, b) => b.length - a.length)[0]
  return prefix === undefined ? undefined : imports[prefix] + specifier.slice(prefix.length)
}

/**
 * Text for inside a `<script>`: no end tag and no comment opener the parser would read there. JavaScript reads both
 * escapes as the same characters in a string, a template and a regular expression of any flags, `u` and `v` included.
 */
export const scriptSafe = (js: string) => js.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '\\x3C!--')

const isTransformFailure = (e: unknown): e is TransformFailure => e instanceof Error && Array.isArray((e as Partial<TransformFailure>).errors)

/**
 * A module's text whose `import.meta` answers for `url`, the module's own address (relative to the page's, or whole), as it does when the browser loads
 * the module by itself, not for the page it is bundled into: its `url`, and its `resolve` for a relative name, any other
 * going to the page's own. esbuild replaces every `import.meta` as an expression, one held in a name included, which no
 * text in a string or a comment can look like, and a bundle renames the name the module is given, so two modules'
 * names never meet. A module that doesn't parse comes back as written, for its bundle to fail on and name the line.
 */
export const ownMeta = async (text: string, url: string): Promise<string> => {
  if (!text.includes('import.meta')) return text
  let code: string
  try {
    ;({ code } = await transform(text, { loader: 'js', define: { 'import.meta': '__towerModuleMeta' } }))
  } catch (e) {
    if (isTransformFailure(e)) return text
    throw e
  }
  return `const __towerModuleMeta = ((url) => ({ ...import.meta, url, resolve: (s) => /^\\.{0,2}\\//.test(s) ? new URL(s, url).href : import.meta.resolve(s) }))(new URL(${JSON.stringify(url)}, location.href).href);\n`
    + code
}

/**
 * Where a reference a module makes leads, as the caller reaches its files: a `file` it reads by the id given, an
 * address elsewhere left as written to load `online`, or `refused`, with the caller's reason.
 */
export type ModulePlace<R> = { t: 'file'; file: string } | { t: 'online' } | { t: 'refused'; reason: R }

/**
 * How a bundle reaches a page's files: `place` resolves a reference made by the page (`from` null) or by a file it
 * placed before, by its id; `read` gives a placed file's text, and fails that script's bundle when it throws, its
 * message said as it is; `name` is what a placed file is called wherever the bundle says it (its comments, esbuild's
 * messages), one name per file, which only the caller knows to keep free of what it shouldn't show.
 */
export type ModuleSource<R> = {
  place: (ref: string, from: string | null) => ModulePlace<R>
  read: (file: string) => string | Promise<string>
  name: (file: string) => string
}

/** An import left as written: its specifier, the file that wrote it (null for the page's inline module), and why: a bare name no import map entry maps, or the caller's refusal. */
export type Unresolved<R> = { spec: string; importer: string | null; why: { t: 'unmapped' } | { t: 'refused'; reason: R } }

/**
 * Why a module script is left as written: it imports what the caller won't give it, or it couldn't be bundled; with
 * the files its graph reached, which it alone needs.
 */
export type Left<R> = ({ t: 'unresolved'; unresolved: readonly Unresolved<R>[] } | { t: 'failed'; why: string; where: Where | undefined }) & { reached: readonly string[] }

/** Where a bundle failed, for the caller to name in its own words: the file by its id (null for the page's inline module) and the line, when esbuild says one. */
export type Where = { file: string | null; line: number | undefined }

/**
 * A page's module scripts bundled: the scripts that run, by their place among the entries, as one module that imports
 * them in order, and the files it read; and each script left as written, with why.
 */
export type ModuleGraph<R> = {
  bundle: { text: string; joined: readonly number[]; used: readonly string[] } | undefined
  left: ReadonlyMap<number, Left<R>>
}

/** The namespace of a file the caller placed, carried into the bundle by its id; never esbuild's own `file`, which reads from disk. */
const FILE = 'carried'
/** The namespace of the page's inline modules, by their place among its module scripts. */
const PAGE = 'page'
/** The namespace of the one module that imports, in order, every module script of a page that joins its graph. */
const JOINT = 'joint'

const isBuildFailure = (e: unknown): e is BuildFailure => e instanceof Error && Array.isArray((e as Partial<BuildFailure>).errors)

/** Why esbuild is given none of a module, and where in it. */
type Withheld = { why: string; at: number }

/** Whether a dynamic import's name is computed as it runs: not one string, and not a template with nothing to fill in. */
const computed = (i: Import): i is DynamicImport => i.type === 'dynamic' && (i.specifier === undefined || i.glob)

/** Whether a computed name starts from a relative path, which resolves against the page once bundled into it, not against the module. */
const relative = (i: DynamicImport, text: string) => i.glob ? i.specifier!.startsWith('.') : /^[(\s]*['"`]\./.test(text.slice(i.start, i.end))

/**
 * A module's text as esbuild is given it, or why it is withheld. esbuild expands an import of a pattern
 * (``import(`./x/${n}.js`)``, folded from `'' + './x/' + n` too) into every file below the module's folder that
 * matches it, read from disk without asking a plugin, from the folder the process started in when a module has none,
 * and a climb (`../`) reaches any folder from any. So every computed name passes through a function as it runs, which
 * esbuild never expands, and one that starts from a relative path is withheld. Only a name led by its relative
 * literal is withheld (one behind a ternary or folded from `'' + './'` is kept, to resolve against the page): the
 * wrap is what keeps esbuild off the disk, the withholding a best effort. A module the lexer can't read is given
 * as written when esbuild can't parse it either, since it then fails before resolving anything, in esbuild's words.
 */
const forBuild = async (text: string): Promise<{ t: 'text'; text: string } | { t: 'withheld'; withheld: Withheld }> => {
  await initLexer()
  let imports: readonly Import[]
  try {
    ;[imports] = lexModule(text)
  } catch (e) {
    try {
      await transform(text, { loader: 'js' })
    } catch (failure) {
      if (isTransformFailure(failure)) return { t: 'text', text }
      throw failure
    }
    return { t: 'withheld', withheld: { why: `its imports couldn't be read (${(e as Error).message})`, at: (e as { idx: number }).idx } }
  }
  const names = imports.filter(computed)
  const fromRelative = names.find((i) => relative(i, text))
  if (fromRelative) return { t: 'withheld', withheld: { why: 'an import of a computed name', at: fromRelative.start } }
  return { t: 'text', text: names.toReversed().reduce((t, i) => `${t.slice(0, i.start)}((name) => name)(${t.slice(i.start, i.end)})${t.slice(i.end)}`, text) }
}

/** The line of a place in a text, counted from 1. */
const lineAt = (text: string, at: number) => text.slice(0, at).split('\n').length

/** How one import resolves: a placed file or an inline module to read, or a specifier left as written. */
type Resolve<R> = (spec: string, namespace: string, importer: string, unresolved: Unresolved<R>[]) => { path: string; namespace?: string; external?: boolean }

/** What one build gave: its text and the files it read, or why it failed and what it had read by then. */
type Built<R> = { t: 'built'; text: string; used: readonly string[]; unresolved: readonly Unresolved<R>[] } | { t: 'failed'; why: string; where: Where | undefined; used: readonly string[] }

/**
 * One esbuild build whose only entry is `contents`, every import answered by `resolve` and every module read through
 * the source or from the page's inline text, as `forBuild` gives it, so esbuild reads nothing from disk on its own.
 * `require` is read as the global it is in a browser, never as an import esbuild resolves.
 */
const built = async <R>(contents: string, source: ModuleSource<R>, idOf: (name: string) => string, entries: readonly ModuleEntry[], resolve: Resolve<R>): Promise<Built<R>> => {
  const used = new Set<string>()
  const unresolved: Unresolved<R>[] = []
  const load = async (text: string, file: string) => {
    const given = await forBuild(text)
    return given.t === 'text' ? { contents: given.text, loader: 'js' as const }
      : { errors: [{ text: given.withheld.why, location: { file, line: lineAt(text, given.withheld.at) } }] }
  }
  const plugin: Plugin = {
    name: 'placed-only',
    setup(b) {
      b.onResolve({ filter: /.*/ }, (a) => a.kind === 'entry-point' ? { path: 'entry', namespace: JOINT } : resolve(a.path, a.namespace, a.importer, unresolved))
      b.onLoad({ filter: /.*/, namespace: JOINT }, () => ({ contents, loader: 'js' }))
      b.onLoad({ filter: /.*/, namespace: PAGE }, (a) => {
        const entry = entries[Number(a.path)]!
        return load(entry.t === 'inline' ? entry.text : '', `${PAGE}:${a.path}`)
      })
      b.onLoad({ filter: /.*/, namespace: FILE }, async (a) => {
        const file = idOf(a.path)
        used.add(file)
        let text: string
        try {
          text = await source.read(file)
        } catch (err) {
          return { errors: [{ text: (err as Error).message, detail: file }] }
        }
        return load(text, `${FILE}:${a.path}`)
      })
    },
  }
  try {
    const { outputFiles } = await build({ entryPoints: ['entry'], bundle: true, write: false, format: 'esm', logLevel: 'silent', define: { require: 'globalThis.require' }, plugins: [plugin] })
    return { t: 'built', text: outputFiles[0].text, used: [...used], unresolved }
  } catch (e) {
    if (!isBuildFailure(e)) throw e
    const [first] = e.errors
    const unread = typeof first.detail === 'string' ? first.detail : undefined
    const file = first.location?.file
    const where: Where | undefined = unread !== undefined ? { file: unread, line: undefined }
      : file === undefined ? undefined
        : { file: file.startsWith(`${PAGE}:`) ? null : idOf(file.replace(/^[a-z]+:/, '')), line: first.location!.line }
    return { t: 'failed', why: first.text, where, used: [...used] }
  }
}

/** How a module script joins a page's graph: by the file it names, or by its own inline text. */
type Joining = { t: 'file'; file: string } | { t: 'inline' }

/**
 * A page's module scripts bundled as one graph, so that a module two of them import runs once, as it does in the
 * browser. Each script is first bundled alone, to learn whether it can run: one whose graph imports what the source
 * refuses, or that doesn't parse, is left as written, with why; a script by `src` the source doesn't place as a file
 * stays as written, and shares any module it imports with the bundle through the browser's module map. The rest are
 * imported in document order by one module, bundled once. Every import is resolved as the browser would (a bare name
 * through the import map, the rest relative to the file that wrote it) by the source's `place`; an address it places
 * online stays as written. No bundle when none of the scripts reads a file.
 */
export const bundleGraph = async <R>(entries: readonly ModuleEntry[], imports: Readonly<Record<string, string>>, source: ModuleSource<R>): Promise<ModuleGraph<R>> => {
  const joining = entries.map((e): Joining | undefined => {
    if (e.t === 'inline') return { t: 'inline' }
    const place = source.place(e.src, null)
    return place.t === 'file' ? place : undefined
  })

  const ids = new Map<string, string>()
  const nameOf = (file: string) => {
    const name = source.name(file)
    ids.set(name, file)
    return name
  }
  const idOf = (name: string) => ids.get(name)!

  const resolve: Resolve<R> = (spec, namespace, importer, unresolved) => {
    if (namespace === JOINT) {
      const j = joining[Number(spec)]!
      return j.t === 'file' ? { path: nameOf(j.file), namespace: FILE } : { path: spec, namespace: PAGE }
    }
    const fromPage = namespace === PAGE
    const by = fromPage ? null : idOf(importer)
    const module = bare(spec)
    const ref = module ? mapped(spec, imports) : spec
    if (ref === undefined) {
      unresolved.push({ spec, importer: by, why: { t: 'unmapped' } })
      return { path: spec, external: true }
    }
    const place = source.place(ref, module ? null : by)
    if (place.t === 'file') return { path: nameOf(place.file), namespace: FILE }
    if (place.t === 'refused') unresolved.push({ spec, importer: by, why: place })
    return { path: spec, external: true }
  }
  const importing = (ks: readonly number[]) => ks.map((k) => `import ${JSON.stringify(String(k))}`).join('\n')

  const left = new Map<number, Left<R>>()
  const joined: number[] = []
  for (const [k, j] of joining.entries()) {
    if (!j) continue
    const alone = await built(importing([k]), source, idOf, entries, resolve)
    if (alone.t === 'failed') left.set(k, { t: 'failed', why: alone.why, where: alone.where, reached: alone.used })
    else if (alone.unresolved.length) left.set(k, { t: 'unresolved', unresolved: alone.unresolved, reached: alone.used })
    else joined.push(k)
  }
  if (!joined.length) return { bundle: undefined, left }
  const whole = await built(importing(joined), source, idOf, entries, resolve)
  if (whole.t === 'failed') {
    for (const k of joined) left.set(k, { t: 'failed', why: whole.why, where: whole.where, reached: whole.used })
    return { bundle: undefined, left }
  }
  return whole.used.length ? { bundle: { text: whole.text, joined, used: whole.used }, left } : { bundle: undefined, left }
}
