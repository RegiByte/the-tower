import path from 'node:path'

/** The policy directive a page's load of a file is held to, for the kinds an export may let load online. */
export type Directive = 'script-src' | 'style-src' | 'font-src' | 'img-src' | 'media-src'

/**
 * A reference a file makes to another, as written, and what makes it: an attribute, a CSS rule or an import; `module`
 * when a script imports it as a module, whose name an import map may resolve; `directive`, the policy directive its
 * load is held to, when it is a script, a stylesheet, a font, an image or media (a frame, an object or a manifest
 * has none).
 */
export type Ref = { ref: string; via: string; module?: true; directive?: Directive }

/**
 * Something a script loads while it runs, which no reading of the page can name: the export can carry nothing for it,
 * so it is listed by what it is, the file that holds it (`page` for the page's own scripts, else its path below the
 * page) and its line there.
 */
export type Load = { kind: string; file: string; line: number }

/**
 * What one file of a page references, what its scripts load while they run, and for a page its import map's
 * `imports`, by which a module named bare resolves.
 */
export type Scanned = { refs: Ref[]; loads: Load[]; imports: Readonly<Record<string, string>> }

/** The attributes whose value loads a file, on any element but the ones that only navigate. */
const LOADING = new Set(['src', 'href', 'poster', 'data', 'background', 'xlink:href'])
/** The elements whose address is a place to go, never something the page loads. */
const NAVIGATING = new Set(['a', 'area', 'form', 'base'])
/** The kinds of `<link>` that load what they name. */
const LOADED_LINK = /(?:^|\s)(?:stylesheet|icon|apple-touch-icon|preload|modulepreload|manifest)(?:\s|$)/i

/** A start tag as written: where it starts and ends in the page's text, and whether it closes itself (`/>`). */
export type Tag = { name: string; attrs: Map<string, string>; at: number; end: number; closed: boolean }
/** The text of a `<script>` or `<style>`: its tag, where the text starts, and where its end tag starts (the text's end when it has none). */
export type Body = { tag: Tag; attrs: Map<string, string>; text: string; at: number; close: number }

const NAMED: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: '\u00a0' }

/** An attribute's value as the browser reads it: the common named references and every numeric one decoded. */
export const entity = (s: string) => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|quot|apos|lt|gt|nbsp));/gi, (m, dec?: string, hex?: string, name?: string) =>
  dec ? String.fromCodePoint(Number(dec)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : NAMED[name!.toLowerCase()] ?? m)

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

/** The files a stylesheet loads: its `@import`s and every `url()`. */
export const cssRefs = (css: string): Ref[] => {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const faces = [...text.matchAll(/@font-face\s*\{[^}]*\}/g)].map((m) => [m.index, m.index + m[0].length])
  const inFace = (at: number) => faces.some(([from, to]) => at >= from && at < to)
  return [
    ...[...text.matchAll(/@import\s+(?:url\(\s*)?["']?([^"')\s;]+)/g)].map((m): Ref => ({ ref: m[1], via: '@import', directive: 'style-src' })),
    ...[...text.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)/g)].map((m): Ref => ({ ref: m[1] ?? m[2] ?? m[3], via: 'url()', directive: inFace(m.index) ? 'font-src' : 'img-src' })),
  ].filter((r, _, all) => r.via === '@import' || !all.some((o) => o.via === '@import' && o.ref === r.ref))
}

/** The modules a script imports by a name written in it: `import … from`, `export … from`, a bare `import '…'` and `import('…')`. */
export const moduleRefs = (js: string): Ref[] => [
  ...[...js.matchAll(/(?:^|[;\n}])\s*(?:import|export)\s[^'"`;]*?\bfrom\s*["']([^"']+)["']/g)].map((m): Ref => ({ ref: m[1], via: 'import', module: true, directive: 'script-src' })),
  ...[...js.matchAll(/(?:^|[;\n}])\s*import\s*["']([^"']+)["']/g)].map((m): Ref => ({ ref: m[1], via: 'import', module: true, directive: 'script-src' })),
  ...[...js.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)].map((m): Ref => ({ ref: m[1], via: 'import()', module: true, directive: 'script-src' })),
]

/** What a script may load or need while it runs, by the words that do it. */
const RUNTIME: [string, RegExp][] = [
  ['fetch', /\bfetch\s*\(/],
  ['XMLHttpRequest', /\bXMLHttpRequest\b/],
  ['WebSocket', /\bnew\s+WebSocket\b/],
  ['EventSource', /\bnew\s+EventSource\b/],
  ['import() of a computed name', /\bimport\(\s*(?!["'\s])/],
  ['Worker', /\bnew\s+(?:Shared)?Worker\s*\(/],
  ['an address made from import.meta.url', /new\s+URL\([^)]*import\.meta\.url/],
  ['a src or href set by script', /\.(?:src|href)\s*=(?!=)/],
  ['eval or new Function', /\beval\s*\(|\bnew\s+Function\s*\(/],
  ['storage', /\b(?:localStorage|sessionStorage|indexedDB)\b/],
  ['WebRTC', /\bRTCPeerConnection\b/],
  ['a preconnect, dns-prefetch or prerender hint', /\b(?:preconnect|dns-prefetch|prerender)\b/],
]

/** What a script loads while it runs, each kind once per line, `file` naming where it is. */
export const loadsIn = (js: string, file: string, offset = 0): Load[] =>
  js.split('\n').flatMap((line, i) => RUNTIME.filter(([, re]) => re.test(line)).map(([kind]) => ({ kind, file, line: offset + i + 1 })))

/** The lines before a place in a file's text. */
const linesBefore = (whole: string, at: number) => whole.slice(0, at).split('\n').length - 1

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

/** What a `<link rel=preload>` loads, by its `as`. */
const PRELOADED: Record<string, Directive> = { script: 'script-src', style: 'style-src', font: 'font-src', image: 'img-src', audio: 'media-src', video: 'media-src', track: 'media-src' }

/**
 * The directive an element's attribute's load is held to: a script's `src`, a stylesheet, icon or preload link's
 * `href`, an image, poster or background, media and its tracks; none for a frame, an object or anything else.
 */
const directiveOf = (name: string, attr: string, attrs: ReadonlyMap<string, string>): Directive | undefined => {
  if (name === 'script' && attr === 'src') return 'script-src'
  if (name === 'link' && attr === 'href') {
    const rel = attrs.get('rel') ?? ''
    if (/(?:^|\s)stylesheet(?:\s|$)/i.test(rel)) return 'style-src'
    if (/(?:^|\s)modulepreload(?:\s|$)/i.test(rel)) return 'script-src'
    if (/(?:^|\s)(?:icon|apple-touch-icon)(?:\s|$)/i.test(rel)) return 'img-src'
    if (/(?:^|\s)preload(?:\s|$)/i.test(rel)) return PRELOADED[(attrs.get('as') ?? '').toLowerCase()]
    return undefined
  }
  if (attr === 'poster' || attr === 'background') return 'img-src'
  if (['img', 'image', 'input'].includes(name) && ['src', 'href', 'xlink:href'].includes(attr)) return 'img-src'
  if (['video', 'audio', 'source', 'track'].includes(name) && attr === 'src') return 'media-src'
  return undefined
}

/** A `srcset`'s candidates' addresses: split where a comma is followed by space or follows a descriptor, so a `data:` address keeps its comma. */
const candidates = (srcset: string) => srcset.split(/,\s+|(?<=\s[\d.]+[wx])\s*,\s*/).map((c) => c.trim().split(/\s+/)[0]).filter(Boolean)

/**
 * What a page references and what its own scripts load: every attribute that loads a file (a link only when it loads
 * what it names), each `srcset` candidate, the CSS in its `<style>`s and `style` attributes, and its inline modules'
 * imports. Addresses an `<a>` or a `<form>` goes to are places, not files it needs.
 */
export const pageRefs = (html: string): Scanned => {
  const { tags, scripts, styles } = tagsOf(html)
  const loads: Load[] = []
  const refs: Ref[] = []
  for (const { name, attrs } of tags) {
    if (name === 'base' && attrs.has('href')) loads.push({ kind: 'a <base href>, which moves every relative reference elsewhere', file: 'page', line: linesBefore(html, html.search(/<base\b/i)) + 1 })
    if (NAVIGATING.has(name)) continue
    for (const [attr, value] of attrs) {
      const directive = directiveOf(name, attr, attrs)
      if (LOADING.has(attr) && !(name === 'link' && !LOADED_LINK.test(attrs.get('rel') ?? ''))) refs.push({ ref: value.trim(), via: `<${name} ${attr}>`, ...(directive && { directive }) })
      if (attr === 'srcset' || attr === 'imagesrcset') for (const ref of candidates(value)) refs.push({ ref, via: `<${name} ${attr}>`, directive: 'img-src' })
      if (attr === 'style') refs.push(...cssRefs(value).map((r) => ({ ...r, via: `style ${r.via}` })))
    }
  }
  for (const s of styles) refs.push(...cssRefs(s.text).map((r) => ({ ...r, via: `<style> ${r.via}` })))
  let imports: Record<string, string> = {}
  for (const s of scripts) {
    if (s.attrs.has('src')) continue
    if (s.attrs.get('type') === 'importmap') {
      imports = { ...imports, ...importsOf(s.text) }
      continue
    }
    if (s.attrs.get('type') === 'module') refs.push(...moduleRefs(s.text).map((r) => ({ ...r, via: `<script type=module> ${r.via}` })))
    loads.push(...loadsIn(s.text, 'page', linesBefore(html, s.at)))
  }
  return { refs: refs.filter((r) => r.ref !== ''), loads: loads.sort((a, b) => a.line - b.line), imports }
}

/** What a file of a page references and loads, read by its kind as its name says it: a page, a stylesheet or a script. */
export const scanOf = (file: string, text: string, below: string): Scanned => {
  const ext = path.posix.extname(file).toLowerCase()
  if (ext === '.html' || ext === '.htm') {
    const { refs, loads, imports } = pageRefs(text)
    return { refs, loads: loads.map((l) => ({ ...l, file: below })), imports }
  }
  if (ext === '.css') return { refs: cssRefs(text), loads: [], imports: {} }
  if (ext === '.js' || ext === '.mjs') return { refs: moduleRefs(text), loads: loadsIn(text, below), imports: {} }
  return { refs: [], loads: [], imports: {} }
}

/** Whether a file is one a scan reads on: a page, a stylesheet or a script. */
export const scannable = (file: string) => /\.(?:html?|css|m?js)$/i.test(file)

/**
 * Where a reference made from `from` (a file of the page) points, by the bounds the shown read serves a page's files
 * in: a `file` beside or below the page's folder, by its absolute path and its path below that folder; `remote`, an
 * address elsewhere, which loads online and is never fetched by the export; `outside`, a path from the root of the
 * address the page was shown at, a `file:` address or a path above the page's folder; `refused`, a path through a
 * hidden folder or to a hidden file, which the shown read never serves; `missing`, a path that can't be decoded; or
 * `none`, nothing to load (a fragment, a `data:` or `blob:` address, the page itself). A page whose name doesn't end in
 * `.html` has every file beside it `refused`: the shown read serves the files beside a page only for `.html`.
 */
export const placeIn = (page: string, from: string, ref: string):
  { t: 'file'; file: string; below: string } | { t: 'refused'; why: string } | { t: 'remote' | 'outside' | 'missing' | 'none' } => {
  if (ref.startsWith('#') || /^(?:data|blob|about|javascript|mailto|tel):/i.test(ref)) return { t: 'none' }
  if (/^[a-z][a-z0-9+.-]*:/i.test(ref) && !/^file:/i.test(ref)) return { t: 'remote' }
  if (ref.startsWith('//')) return { t: 'remote' }
  if (ref.startsWith('/') || /^file:/i.test(ref)) return { t: 'outside' }
  let name: string
  try {
    name = decodeURI(ref.replace(/[?#].*$/, ''))
  } catch {
    return { t: 'missing' }
  }
  if (name === '') return { t: 'none' }
  const dir = path.posix.dirname(page)
  const file = path.posix.join(path.posix.dirname(from), name)
  const below = path.posix.relative(dir, file)
  if (below.startsWith('..') || path.posix.isAbsolute(below)) return { t: 'outside' }
  if (below === '' || file === page) return { t: 'none' }
  if (below.split('/').some((part) => part.startsWith('.'))) return { t: 'refused', why: 'hidden: the tower serves nothing hidden' }
  if (path.posix.extname(page) !== '.html') return { t: 'refused', why: 'the tower serves the files beside a page only when its name ends in .html' }
  return { t: 'file', file, below }
}
