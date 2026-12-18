import path from 'node:path'

/** A reference a file makes to another, as written, and what makes it: an attribute, a CSS rule or an import. */
export type Ref = { ref: string; via: string }

/**
 * Something a script loads while it runs, which no reading of the page can name: the export can carry nothing for it,
 * so it is listed by what it is, the file that holds it (`page` for the page's own scripts, else its path below the
 * page) and its line there.
 */
export type Load = { kind: string; file: string; line: number }

/** What one file of a page references, and what its scripts load while they run. */
export type Scanned = { refs: Ref[]; loads: Load[] }

/** The attributes whose value loads a file, on any element but the ones that only navigate. */
const LOADING = new Set(['src', 'href', 'poster', 'data', 'background', 'xlink:href'])
/** The elements whose address is a place to go, never something the page loads. */
const NAVIGATING = new Set(['a', 'area', 'form', 'base'])
/** The kinds of `<link>` that load what they name. */
const LOADED_LINK = /(?:^|\s)(?:stylesheet|icon|apple-touch-icon|preload|modulepreload|manifest)(?:\s|$)/i

type Tag = { name: string; attrs: Map<string, string> }
type Body = { attrs: Map<string, string>; text: string }

const entity = (s: string) => s.replace(/&(amp|quot|#39|apos|lt|gt);/g, (_, e: string) => ({ amp: '&', quot: '"', '#39': "'", apos: "'", lt: '<', gt: '>' })[e]!)

/**
 * A page's start tags, each with its attributes, outside comments; and the text of each `<script>` and `<style>`,
 * which is read as text, not as tags.
 */
const tagsOf = (html: string) => {
  const tags: Tag[] = [], scripts: Body[] = [], styles: Body[] = []
  const src = html.replace(/<!--[\s\S]*?-->/g, '')
  const start = /<([a-zA-Z][\w:-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*\/?>/g
  let m: RegExpExecArray | null
  while ((m = start.exec(src))) {
    const name = m[1].toLowerCase()
    const attrs = new Map<string, string>()
    for (const a of m[2].matchAll(/([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) attrs.set(a[1].toLowerCase(), entity(a[2] ?? a[3] ?? a[4] ?? ''))
    tags.push({ name, attrs })
    if (name === 'script' || name === 'style') {
      const end = src.toLowerCase().indexOf(`</${name}`, start.lastIndex)
      ;(name === 'script' ? scripts : styles).push({ attrs, text: src.slice(start.lastIndex, end < 0 ? undefined : end) })
      if (end >= 0) start.lastIndex = end
    }
  }
  return { tags, scripts, styles }
}

/** The files a stylesheet loads: its `@import`s and every `url()`. */
export const cssRefs = (css: string): Ref[] => {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '')
  return [
    ...[...text.matchAll(/@import\s+(?:url\(\s*)?["']?([^"')\s;]+)/g)].map((m) => ({ ref: m[1], via: '@import' })),
    ...[...text.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)/g)].map((m) => ({ ref: m[1] ?? m[2] ?? m[3], via: 'url()' })),
  ].filter((r, _, all) => r.via === '@import' || !all.some((o) => o.via === '@import' && o.ref === r.ref))
}

/** The modules a script imports by a name written in it: `import … from`, `export … from`, a bare `import '…'` and `import('…')`. */
export const moduleRefs = (js: string): Ref[] => [
  ...[...js.matchAll(/(?:^|[;\n}])\s*(?:import|export)\s[^'"`;]*?\bfrom\s*["']([^"']+)["']/g)].map((m) => ({ ref: m[1], via: 'import' })),
  ...[...js.matchAll(/(?:^|[;\n}])\s*import\s*["']([^"']+)["']/g)].map((m) => ({ ref: m[1], via: 'import' })),
  ...[...js.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)].map((m) => ({ ref: m[1], via: 'import()' })),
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
]

/** What a script loads while it runs, each kind once per line, `file` naming where it is. */
export const loadsIn = (js: string, file: string, offset = 0): Load[] =>
  js.split('\n').flatMap((line, i) => RUNTIME.filter(([, re]) => re.test(line)).map(([kind]) => ({ kind, file, line: offset + i + 1 })))

/** The line a body of text starts on in the file that holds it. */
const lineAt = (whole: string, part: string) => {
  const at = whole.indexOf(part)
  return at < 0 ? 0 : whole.slice(0, at).split('\n').length - 1
}

/**
 * What a page references and what its own scripts load: every attribute that loads a file (a link only when it loads
 * what it names), each `srcset` candidate, the CSS in its `<style>`s and `style` attributes, and its inline modules'
 * imports. Addresses an `<a>` or a `<form>` goes to are places, not files it needs.
 */
export const pageRefs = (html: string): Scanned => {
  const { tags, scripts, styles } = tagsOf(html)
  const refs: Ref[] = []
  for (const { name, attrs } of tags) {
    if (NAVIGATING.has(name)) continue
    for (const [attr, value] of attrs) {
      if (LOADING.has(attr) && !(name === 'link' && !LOADED_LINK.test(attrs.get('rel') ?? ''))) refs.push({ ref: value.trim(), via: `<${name} ${attr}>` })
      if (attr === 'srcset' || attr === 'imagesrcset') for (const c of value.split(',')) refs.push({ ref: c.trim().split(/\s+/)[0], via: `<${name} ${attr}>` })
      if (attr === 'style') refs.push(...cssRefs(value).map((r) => ({ ...r, via: `style ${r.via}` })))
    }
  }
  for (const s of styles) refs.push(...cssRefs(s.text).map((r) => ({ ...r, via: `<style> ${r.via}` })))
  const loads: Load[] = []
  for (const s of scripts) {
    if (s.attrs.has('src')) continue
    if (s.attrs.get('type') === 'module') refs.push(...moduleRefs(s.text).map((r) => ({ ...r, via: `<script type=module> ${r.via}` })))
    loads.push(...loadsIn(s.text, 'page', lineAt(html, s.text)))
  }
  return { refs: refs.filter((r) => r.ref !== ''), loads }
}

/** What a file of a page references and loads, read by its kind as its name says it: a page, a stylesheet or a script. */
export const scanOf = (file: string, text: string, below: string): Scanned => {
  const ext = path.posix.extname(file).toLowerCase()
  if (ext === '.html' || ext === '.htm') {
    const { refs, loads } = pageRefs(text)
    return { refs, loads: loads.map((l) => ({ ...l, file: below })) }
  }
  if (ext === '.css') return { refs: cssRefs(text), loads: [] }
  if (ext === '.js' || ext === '.mjs') return { refs: moduleRefs(text), loads: loadsIn(text, below) }
  return { refs: [], loads: [] }
}

/** Whether a file is one a scan reads on: a page, a stylesheet or a script. */
export const scannable = (file: string) => /\.(?:html?|css|m?js)$/i.test(file)

/**
 * Where a reference made from `from` (a file of the page) points, by the bounds the shown read serves a page's files
 * in: a `file` beside or below the page's folder, by its absolute path and its path below that folder; `remote`, an
 * address elsewhere, which loads online and is never fetched by the export; `outside`, a path from the root of the
 * address the page was shown at, a `file:` address or a path above the page's folder; `refused`, a path through a
 * hidden folder or to a hidden file, which the shown read never serves; `missing`, a path that can't be decoded; or
 * `none`, nothing to load (a fragment, a `data:` or `blob:` address, the page itself).
 */
export const placeIn = (page: string, from: string, ref: string):
  { t: 'file'; file: string; below: string } | { t: 'remote' | 'outside' | 'refused' | 'missing' | 'none' } => {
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
  if (below.split('/').some((part) => part.startsWith('.'))) return { t: 'refused' }
  return { t: 'file', file, below }
}
