import { createHash } from 'node:crypto'
import type { Asset } from './assets.ts'
import { isModule, moduleScripts, scriptSafe, tagsOf, type Tag } from '/lib/modules.js'
import { placeIn, type Directive, type Load } from './pages.ts'

export { moduleEntries, scriptSafe, type ModuleEntry } from '/lib/modules.js'

/** The files of a page an export carries, by their path below the page, each with its media type and bytes. */
export type Carried = ReadonlyMap<string, { type: string; bytes: Uint8Array }>

/** A file a page loads from an address elsewhere that an export lets load when it is opened: by its origin, under the directive its load is held to. */
export type Online = { ref: string; origin: string; directive: Directive }

/**
 * A page as an HTML export embeds it: its text with what it was given inlined and the bar written in, the CSP sources
 * that let its scripts and inline handlers run (`'sha256-…'`), what it loads online when the export is opened, and each
 * thing it was exported without, in words.
 */
export type Embedding = { html: string; scripts: string[]; handlers: string[]; online: Online[]; lost: string[] }

/**
 * A file of a page as the scan lists it, with the directive its load is held to when it is an address elsewhere, and
 * the files that name it (`page` for the page's own text, else each file's path below the page).
 */
export type Listed = Asset & { directive?: Directive; from?: readonly string[] }

/** A host the export may name in its policy: a dotted DNS name of letters, digits and hyphens, as the URL parser gives it (lowercased, punycode). */
const DNS_NAME = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/

/** Why a host means the reader's own machine or network: an IP literal, localhost, a `.local` name or a single label. */
const local = (host: string) => host.startsWith('[') || /^\d+$/.test(host.slice(host.lastIndexOf('.') + 1)) || host === 'localhost'
  || host.endsWith('.localhost') || host.endsWith('.local') || !host.includes('.')

/**
 * The origin an `https:` address lets into an export's policy, built from the parsed URL, never from the address as
 * written; or why it can't be: one with credentials, one whose host is local or an IP (an export is opened on other
 * machines, where those mean something else), or one whose host is no plain DNS name (a `*` would widen the policy to
 * every host).
 */
export const originOf = (ref: string): { origin: string } | { why: string } => {
  let url: URL
  try {
    url = new URL(ref)
  } catch {
    return { why: 'an address the export can\'t read' }
  }
  if (url.protocol !== 'https:') return { why: 'an address the export never loads' }
  if (url.username || url.password) return { why: 'an address with credentials: not let into the export\'s policy' }
  if (!url.hostname.startsWith('[') && !/^[a-z0-9.-]+$/.test(url.hostname)) return { why: 'an address the export can\'t name in its policy' }
  if (local(url.hostname)) return { why: 'a local or IP address: not let into the export\'s policy' }
  if (!DNS_NAME.test(url.hostname)) return { why: 'an address the export can\'t name in its policy' }
  return { origin: url.origin }
}

/**
 * Where a page's file loads online from an export: an `https:` address whose load a directive holds (a script, a
 * stylesheet, a font, an image or media), named by the page's own text or a file the export inlined (`placed`), whose
 * origin the policy may name. Anything else elsewhere (`http:`, a frame, a fetch, one only a file left out names)
 * loads nothing.
 */
export const onlineOf = (a: Listed, placed: (from: string) => boolean): Online | undefined => {
  if (a.state !== 'remote' || a.directive === undefined || !/^https:\/\//i.test(a.ref) || !(a.from ?? []).some(placed)) return undefined
  const found = originOf(a.ref)
  return 'origin' in found ? { ref: a.ref, origin: found.origin, directive: a.directive } : undefined
}


/** A module import a bundle left as written: its specifier, the file that wrote it (`page` for the page's inline module), and the name the scan lists it by. */
export type Unresolved = { spec: string; importer: string; key: string }

/**
 * Why a module script is left as written, since it can't run from the export: it imports what the export doesn't hold,
 * or it couldn't be bundled; with the carried files its graph reached, which it alone needs.
 */
export type Left = ({ t: 'unresolved'; unresolved: readonly Unresolved[] } | { t: 'failed'; why: string }) & { reached: readonly string[] }

/**
 * A page's module scripts as an export bundles them from the carried files: the scripts that run, by their place among
 * the page's module scripts (`moduleEntries`), as one module that imports them in order, and the carried files it
 * holds; and each script left as written, with why.
 */
export type ModuleGraph = {
  bundle: { text: string; joined: readonly number[]; used: readonly string[] } | undefined
  left: ReadonlyMap<number, Left>
}

/** A page whose module scripts stay as written. */
export const NO_MODULES: ModuleGraph = { bundle: undefined, left: new Map() }

/** A page's text with its line ends as the parser reads them. */
const parsed = (text: string) => text.replace(/\r\n?/g, '\n')


/**
 * What a page needs to be embedded: its path and text, what the scan found it loads, the files carried, the tower's
 * own files carried, by the absolute path a page names them by, and its module scripts as the export bundled them.
 */
export type Embeddable = {
  target: string
  text: string
  files: readonly Listed[]
  loads: readonly Load[]
  carried: Carried
  tower: ReadonlyMap<string, string>
  modules: ModuleGraph
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const attrEsc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;')

/** A CSP source admitting exactly this script text. */
export const hashSource = (text: string) => `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`

const utf8 = new TextDecoder()
const dataUri = (type: string, bytes: Uint8Array) => `data:${type};base64,${Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64')}`

/** Text for inside a `<style>`: no end tag; CSS reads `\/` as `/`. */
const styleSafe = (css: string) => css.replace(/<\/(style)/gi, '<\\/$1')

/** The script types a browser runs: classic JavaScript, a module, and an import map, which a page's policy also governs. */
const RUN = /^(?:|module|importmap|(?:text|application)\/(?:x-)?(?:java|ecma)script)$/i
/** The media types inlined as `data:` addresses where a page names them: what draws or plays, never a document or a script. */
const DRAWN = /^(?:image|font|audio|video)\//
/** The attributes on which a page names a file it draws or plays. */
const DRAWING = new Set(['src', 'href', 'poster', 'data', 'background', 'xlink:href'])
/** The elements whose address is a place to go, never something the page loads. */
const NAVIGATING = new Set(['a', 'area', 'form', 'base'])

/** A start tag written again from its attributes, as the browser reads them. */
const tagText = (tag: Tag) => `<${tag.name}${[...tag.attrs].map(([k, v]) => ` ${k}="${attrEsc(v)}"`).join('')}${tag.closed ? ' /' : ''}>`

/** Why a file the page loads isn't in the export, by what the scan found of it. */
const whyNot = (a: Listed, carried: boolean) => {
  switch (a.state) {
    case 'available': return carried ? 'carried, but an HTML export inlines only the images, fonts, media, stylesheets and scripts a page names, and the modules they import' : 'left out of this export'
    case 'missing': return a.reason ?? 'missing'
    case 'refused': return a.reason ?? 'the tower won’t read it'
    case 'remote': {
      if (a.ref.startsWith('http:')) return 'an http: address, which an export never loads'
      const found = a.directive !== undefined && /^https:\/\//i.test(a.ref) ? originOf(a.ref) : undefined
      return found && 'why' in found ? found.why : 'loads nothing in this file'
    }
    case 'outside': return a.ref.startsWith('/') ? 'a path from the tower’s root: not carried' : 'outside the page’s folder'
  }
}

/** The kinds of runtime load that reach the network from an embedded page all the same: no policy or sandbox flag closes them. */
const OPEN = new Set(['WebRTC', 'a preconnect, dns-prefetch or prerender hint'])

const loadLine = (l: Load) => `${l.kind} in ${l.file === 'page' ? 'the page' : l.file}, line ${l.line}${OPEN.has(l.kind) ? ': can still reach the network' : ''}`

/** A `<link>` that only hints the browser to connect, look up or load a page ahead: it reaches the host it names whatever the policy says, and nothing offline needs it. */
const HINT = /(?:^|\s)(?:preconnect|dns-prefetch|prerender)(?:\s|$)/i

/**
 * The block an `@import`'s conditions put around the sheet it imports: its `layer` or `layer(name)`, its `supports(…)`
 * and its media list, as written after the address.
 */
const imported = (conditions: string, inner: string) => {
  const m = /^(layer(?:\(\s*([^)]*?)\s*\))?)?\s*(?:supports\(((?:[^()]|\([^()]*\))*)\))?\s*([\s\S]*)$/i.exec(conditions.trim())!
  const [, layer, name, supports, media] = m
  const inMedia = media.trim() ? `@media ${media.trim()} {\n${inner}\n}` : inner
  const inSupports = supports !== undefined ? `@supports (${supports.trim()}) {\n${inMedia}\n}` : inMedia
  return layer ? `@layer${name ? ' ' + name : ''} {\n${inSupports}\n}` : inSupports
}

/** The bar the export writes at the top of an embedded page: what it lost and what it loads online, styled so the page's own CSS can't hide it. */
const barOf = (lost: readonly string[], online: readonly Online[], loads: readonly Load[]) => {
  if (!lost.length && !online.length && !loads.length) return ''
  const list = (items: string[]) => items.map((l) => `<span style="all:initial;display:block;font:inherit;color:inherit">· ${esc(l)}</span>`).join('')
  const head = lost.length ? `<span style="all:initial;display:block;font:inherit;color:inherit;font-weight:700">This page is exported without ${lost.length} thing${lost.length === 1 ? '' : 's'} it loads:</span>${list([...lost])}` : ''
  const running = loads.length ? `<span style="all:initial;display:block;font:inherit;color:inherit;font-weight:700${lost.length ? ';margin-top:4px' : ''}">Its scripts load while running, and nothing here answers:</span>${list(loads.map(loadLine))}` : ''
  const remote = online.length ? `<span style="all:initial;display:block;font:inherit;color:inherit;font-weight:700${lost.length || loads.length ? ';margin-top:4px' : ''}">It loads online, when the export is opened:</span>${list(online.map((o) => o.ref))}` : ''
  return `<div role="note" aria-label="What this export left out" style="all:initial;display:block;position:sticky;top:0;z-index:2147483647;box-sizing:border-box;width:100%;font:12px/1.45 system-ui,sans-serif;background:#fff3cd;color:#3d2e00;border-bottom:1px solid #d9b74a;padding:6px 10px">${head}${running}${remote}</div>`
}

/**
 * The script that keeps a page's links within itself: a frame's `srcdoc` resolves `href="#x"` against the export's own
 * address, so a click on one would load the export's file into the frame. On a click no handler of the page took, a
 * link or area whose `href` is a fragment alone sets the frame's own hash instead, which scrolls to its target and keeps
 * `:target` and `hashchange` as the page expects; on the hash it already has, it scrolls there again. It goes first in
 * the page, before any policy the page sets itself. Each click, seen first on the window as it starts, adds its handler
 * as that click's last listener, so every handler the page has, on the window too, runs before it and can take it.
 */
export const FRAGMENTS = `(() => {
  let last
  addEventListener('click', () => {
    if (last) removeEventListener('click', last)
    addEventListener('click', last = keep, { once: true })
  }, true)
  const keep = (e) => {
    last = undefined
    if (e.defaultPrevented) return
    const xlink = 'http://www.w3.org/1999/xlink'
    const a = e.composedPath().find((n) => n instanceof Element && (n.localName === 'a' || n.localName === 'area') && (n.hasAttribute('href') || n.hasAttributeNS(xlink, 'href')))
    if (!a || a.hasAttribute('download') || !/^(?:_self)?$/i.test(a.getAttribute('target') ?? '')) return
    const href = (a.getAttribute('href') ?? a.getAttributeNS(xlink, 'href')).trim()
    if (!href.startsWith('#')) return
    e.preventDefault()
    const url = new URL(href, location.href)
    if (url.href !== location.href) {
      location.hash = url.hash
      return
    }
    let id = ''
    try { id = decodeURIComponent(url.hash.slice(1)) } catch {}
    const target = id && (document.getElementById(id) ?? document.querySelector('a[name="' + CSS.escape(id) + '"]'))
    if (target) target.scrollIntoView()
    else if (!id || id.toLowerCase() === 'top') scrollTo(0, 0)
  }
})()`

/**
 * A page as an HTML export embeds it, from what it was given and nothing else: each carried file inlined where the page
 * names it plainly (a stylesheet as `<style>`, its `@import`s and `url()`s followed; a classic script as inline text,
 * a deferred one moved to the end of the body so it still runs after the page is parsed; an image, font or media file
 * as a `data:` address; a module script as its bundle, given in `bundles`), the tower's own files the same way, and every other reference kept as written, which the
 * export's policy then blocks. A hint to connect ahead (`preconnect`, `dns-prefetch`, `prerender`) is dropped, since it would reach its
 * host whatever the policy says. What the page loses is listed, and written in a bar at the top of its body. The hashes
 * are of the scripts and handlers the embedded text holds, so the policy around it lets exactly those run.
 */
export const embedPage = (page: Embeddable): Embedding => {
  const html = parsed(page.text)
  const used = new Set<string>()

  /**
   * What a reference made from `from` names that the export holds, of a type `fits` takes: a carried file, or one of the
   * tower's, marked as placed; undefined for anything else, which stays as written.
   */
  const take = (from: string, written: string, fits: (type: string) => boolean) => {
    const ref = written.trim()
    const named = ref.replace(/[?#].*$/, '')
    const found = page.tower.has(named)
      ? { key: named, file: named, type: 'text/css', bytes: new TextEncoder().encode(page.tower.get(named)!) }
      : (() => {
          const place = placeIn(page.target, from, ref)
          const file = place.t === 'file' ? page.carried.get(place.below) : undefined
          return file && place.t === 'file' ? { key: place.below, file: place.file, ...file } : undefined
        })()
    if (!found || !fits(found.type)) return undefined
    used.add(found.key)
    return { file: found.file, type: found.type, bytes: found.bytes, text: () => utf8.decode(found.bytes) }
  }

  const drawn = (from: string, ref: string) => {
    const found = take(from, ref, (type) => DRAWN.test(type))
    return found && dataUri(found.type, found.bytes)
  }

  const css = (text: string, from: string, seen: ReadonlySet<string>): string => text
    .replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)/g, (whole, a?: string, b?: string, c?: string) => {
      const uri = drawn(from, a ?? b ?? c ?? '')
      return uri ? `url("${uri}")` : whole
    })
    .replace(/@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?\s*\)?\s*([^;]*);/g, (whole, ref: string, media: string) => {
      const found = take(from, ref, (type) => type === 'text/css')
      if (!found || seen.has(found.file)) return whole
      return imported(media, css(found.text(), found.file, new Set([...seen, found.file])))
    })

  const { tags, scripts, styles, markup } = tagsOf(html)
  const hints: string[] = []
  const edits: { at: number; end: number; text: string }[] = []
  const deferred: string[] = []
  const unbundled: string[] = []
  const unresolved: Unresolved[] = []
  const quiet = new Set<string>()
  const { bundle, left } = page.modules
  for (const u of bundle?.used ?? []) used.add(u)
  let module = -1
  const live = new Set(moduleScripts(html).map((s) => s.tag.at))
  const bodies = new Set([...scripts, ...styles].map((b) => b.tag))

  for (const s of styles) edits.push({ at: s.at, end: s.close, text: styleSafe(css(s.text, page.target, new Set())) })
  for (const s of scripts) {
    const src = s.attrs.get('src')
    if (isModule(s.attrs)) {
      if (!live.has(s.tag.at)) continue
      module += 1
      const label = src ?? `the inline module at line ${html.slice(0, s.tag.at).split('\n').length}`
      const out = left.get(module)
      if (out) {
        for (const r of out.reached) quiet.add(r)
        if (out.t === 'failed') unbundled.push(`${label}: left as written, since the export couldn't bundle it (${out.why}); it runs only as far as its imports load`)
        else {
          unbundled.push(`${label}: left as written, since it imports what this export doesn't hold; it runs only as far as its imports load`)
          unresolved.push(...out.unresolved)
        }
        continue
      }
      if (!bundle?.joined.includes(module)) continue
      const end = s.close < html.length ? html.indexOf('>', s.close) + 1 : html.length
      if (bundle.joined[0] !== module) {
        edits.push({ at: s.tag.at, end, text: '' })
        continue
      }
      const attrs = new Map([...s.attrs].filter(([k]) => !['src', 'defer', 'async', 'integrity', 'crossorigin'].includes(k)))
      edits.push({ at: s.tag.at, end, text: `${tagText({ ...s.tag, attrs, closed: false })}${scriptSafe(bundle.text)}</script>` })
      continue
    }
    if (src === undefined || !RUN.test(s.attrs.get('type') ?? '')) continue
    const found = take(page.target, src, (type) => type === 'text/javascript')
    if (!found) continue
    const attrs = new Map([...s.attrs].filter(([k]) => !['src', 'defer', 'async', 'integrity', 'crossorigin'].includes(k)))
    const inline = `${tagText({ ...s.tag, attrs, closed: false })}${scriptSafe(found.text())}`
    const later = s.attrs.has('defer') || s.attrs.has('async')
    if (later) deferred.push(inline + '</script>')
    edits.push({ at: s.tag.at, end: s.close, text: later ? '' : inline })
    if (later) edits.push({ at: s.close, end: html.indexOf('>', s.close) + 1, text: '' })
  }
  for (const tag of tags) {
    if (NAVIGATING.has(tag.name) || (bodies.has(tag) && tag.name === 'script')) continue
    if (tag.name === 'link') {
      const rel = tag.attrs.get('rel') ?? ''
      const href = tag.attrs.get('href')
      if (HINT.test(rel)) {
        hints.push(href ?? '<link rel="' + rel + '">')
        edits.push({ at: tag.at, end: tag.end, text: '' })
        continue
      }
      if (href === undefined) continue
      if (/(?:^|\s)modulepreload(?:\s|$)/i.test(rel)) {
        const place = placeIn(page.target, page.target, href)
        if (place.t === 'file' && used.has(place.below)) edits.push({ at: tag.at, end: tag.end, text: '' })
        continue
      }
      if (/(?:^|\s)stylesheet(?:\s|$)/i.test(rel)) {
        const found = take(page.target, href, (type) => type === 'text/css')
        if (!found) continue
        const media = tag.attrs.get('media')
        const sheet = css(found.text(), found.file, new Set([found.file]))
        edits.push({ at: tag.at, end: tag.end, text: `<style${media ? ` media="${attrEsc(media)}"` : ''}>${styleSafe(sheet)}</style>` })
        continue
      }
      if (!/(?:^|\s)(?:icon|apple-touch-icon|preload)(?:\s|$)/i.test(rel)) continue
    }
    let changed = false
    const attrs = new Map(tag.attrs)
    for (const [name, value] of tag.attrs) {
      let next: string | undefined
      if (DRAWING.has(name)) next = drawn(page.target, value)
      else if (name === 'srcset' || name === 'imagesrcset') {
        const parts = value.split(/,\s+|(?<=\s[\d.]+[wx])\s*,\s*/).map((c) => c.trim()).filter(Boolean)
        const swapped = parts.map((c) => {
          const [u, ...rest] = c.split(/\s+/)
          return [drawn(page.target, u) ?? u, ...rest].join(' ')
        })
        if (swapped.some((c, k) => c !== parts[k])) next = swapped.join(', ')
      } else if (name === 'style') {
        const inlined = css(value, page.target, new Set())
        if (inlined !== value) next = inlined
      }
      if (next !== undefined) {
        attrs.set(name, next)
        changed = true
      }
    }
    if (changed) edits.push({ at: tag.at, end: tag.end, text: tagText({ ...tag, attrs }) })
  }

  const handlers = tags.flatMap((t) => [...t.attrs].filter(([k, v]) => /^on[a-z]+$/.test(k) && /&[a-z][a-z0-9]*;?/i.test(v)).map(([k]) => `<${t.name} ${k}>`))
  const placed = (from: string) => from === 'page' || used.has(from)
  const online = page.files.flatMap((a) => onlineOf(a, placed) ?? [])
  const lost = [
    ...page.files.flatMap((a) => (a.state === 'available' && (used.has(a.ref) || quiet.has(a.ref))) || (a.state === 'outside' && used.has(a.ref.replace(/[?#].*$/, ''))) || onlineOf(a, placed)
      ? [] : [`${a.ref}: ${whyNot(a, page.carried.has(a.ref))}`]),
    ...unbundled,
    ...[...new Map(unresolved.filter((u) => !page.files.some((a) => a.ref === u.key)).map((u) => [`${u.importer}\0${u.spec}`, u])).values()]
      .map((u) => `${u.spec} in ${u.importer === 'page' ? 'the page' : u.importer}: a module import the export can't resolve`),
    ...hints.map((href) => `${href}: a hint to connect ahead, dropped, since it would reach its host`),
    ...handlers.map((h) => `the handler of ${h}: holds a character reference the export can't read, so it may not run`),
  ]
  const bar = barOf(lost, online, page.loads)
  const body = tags.find((t) => t.name === 'body')
  const headStart = tags.find((t) => t.name === 'head')
  const head = /<\/head\s*>/i.exec(markup)
  const root = tags.find((t) => t.name === 'html')
  const doctype = /^\s*<!doctype[^>]*>/i.exec(html)
  const barAt = body ? body.end : head ? head.index + head[0].length : root ? root.end : doctype ? doctype[0].length : 0
  edits.push({ at: barAt, end: barAt, text: bar })
  const first = headStart ? headStart.end : root ? root.end : doctype ? doctype[0].length : 0
  edits.push({ at: first, end: first, text: `<script>${FRAGMENTS}</script>` })
  const bodyEnd = /<\/body\s*>/i.exec(markup)
  if (deferred.length) edits.push({ at: bodyEnd?.index ?? html.length, end: bodyEnd?.index ?? html.length, text: deferred.join('') })

  let out = ''
  let at = 0
  for (const e of edits.toSorted((a, b) => a.at - b.at || a.end - b.end)) {
    out += html.slice(at, e.at) + e.text
    at = Math.max(at, e.end)
  }
  out += html.slice(at)

  const final = tagsOf(out)
  const scriptHashes = final.scripts.filter((s) => !s.attrs.has('src') && RUN.test(s.attrs.get('type') ?? '') && s.text.trim() !== '').map((s) => hashSource(s.text))
  const handlerHashes = final.tags.flatMap((t) => [...t.attrs].filter(([k]) => /^on[a-z]+$/.test(k)).map(([, v]) => hashSource(v)))
  return { html: out, scripts: [...new Set(scriptHashes)], handlers: [...new Set(handlerHashes)], online, lost }
}
