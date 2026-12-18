/**
 * A shown html page with its local module scripts bundled into it (`bundleGraph`). The page runs sandboxed, at the null
 * origin, where a browser loads a module script, and every module it imports, in CORS mode; the shown read answers no
 * CORS header, so no module beside the page would load. Bundled, the page's local modules arrive inside the page
 * itself, read through the same rule the read serves them by, and nothing about who may read a shown file changes.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { bundleGraph, importsOf, isModule, moduleEntries, moduleScripts, ownMeta, scriptSafe, tagsOf, type ModulePlace, type Tag, type Unresolved, type Where } from '../page-modules.ts'

/**
 * A shown page: its absolute path, the address it is served under (`/shown/<session>`), why the shown read won't serve
 * a file to it as a module (undefined when it will), and a module file's text, read only once `refusal` let it.
 */
export type ShownPage = { file: string; base: string; refusal: (file: string) => string | undefined; read: (file: string) => string }

/** A module file's text, or an error that says why by its code alone: a file system error's message names the file's path on disk. */
export const readModule = (file: string): string => {
  try {
    return readFileSync(file, 'utf8')
  } catch (err) {
    throw new Error(`can't be read: ${(err as NodeJS.ErrnoException).code}`, { cause: err })
  }
}

/** Whether a page has a module script, by `src` or inline: the only pages the shown read bundles. */
export const hasModuleScript = (html: string) => tagsOf(html).scripts.some((s) => isModule(s.attrs))

/** The origin a page's addresses resolve against while bundling: no request is made to it. */
const TOWER = 'http://tower.invalid'

/** The address a file is served at to the page, under its base. */
const urlOf = (page: ShownPage, file: string) => page.base + pathToFileURL(file).pathname

/**
 * Where an address a module names leads, resolved as the browser resolves it against the address of the file that
 * names it (the page's, for `from` null): a file the shown read serves the page as a module, by its absolute path; an
 * address elsewhere, which the browser loads as it does today; or refused, with why.
 */
const placeOf = (page: ShownPage, from: string | null, ref: string): ModulePlace<string> => {
  const outside: ModulePlace<string> = { t: 'refused', reason: 'an address the shown read doesn\'t serve this page' }
  const base = TOWER + urlOf(page, from ?? page.file)
  if (!URL.canParse(ref, base)) return outside
  const url = new URL(ref, base)
  if (url.origin !== TOWER) return /^(?:https?|data|blob):$/.test(url.protocol) ? { t: 'online' } : outside
  if (!url.pathname.startsWith(page.base + '/')) return outside
  let file: string
  try {
    file = fileURLToPath('file://' + url.pathname.slice(page.base.length))
  } catch {
    return outside
  }
  const why = page.refusal(file)
  return why === undefined ? { t: 'file', file } : { t: 'refused', reason: why }
}

/** Why an import can't load in the tower, in words. */
const whyOf = (u: Unresolved<string>) => u.why.t === 'unmapped' ? 'a bare name the page\'s import map doesn\'t map' : u.why.reason

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const attrEsc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;')

/** A start tag written again from its attributes, as the browser reads them. */
const tagText = (tag: Tag, attrs: ReadonlyMap<string, string>) => `<${tag.name}${[...attrs].map(([k, v]) => ` ${k}="${attrEsc(v)}"`).join('')}>`

/** The bar written at the top of a page whose module scripts can't all run in the tower, styled so the page's own CSS can't hide it. */
const barOf = (scripts: number, lines: readonly string[]) => {
  if (!lines.length) return ''
  const line = (text: string, bold = false) => `<span style="all:initial;display:block;font:inherit;color:inherit${bold ? ';font-weight:700' : ''}">${esc(text)}</span>`
  const head = line(`This page runs in the tower without ${scripts === 1 ? 'a module script' : `${scripts} module scripts`} it loads:`, true)
  return `<div role="note" aria-label="What this page can't load in the tower" style="all:initial;display:block;position:sticky;top:0;z-index:2147483647;box-sizing:border-box;width:100%;font:12px/1.45 system-ui,sans-serif;background:#fff3cd;color:#3d2e00;border-bottom:1px solid #d9b74a;padding:6px 10px">${head}${lines.map((l) => line(`· ${l}`)).join('')}</div>`
}

/** Where a bundle failed, named on the bar by the file's path below the page's folder: never a path on disk. */
const placed = (page: ShownPage, where: Where | undefined) =>
  where === undefined ? '' : ` in ${where.file === null ? 'itself' : named(page, where.file)}${where.line === undefined ? '' : `, line ${where.line}`}`

/** A file's path from the page's folder, `/`-separated: what the page's served text calls it, never its path on disk. */
const besidePage = (page: ShownPage, file: string) => path.relative(path.dirname(page.file), file).split(path.sep).join('/')

/** A file named on the bar by its path below the page's folder, or the page itself. */
const named = (page: ShownPage, importer: string | null) => importer === null ? 'the page' : besidePage(page, importer)

/**
 * A shown html page as the shown read serves it: its local module scripts, by `src` or inline, bundled into one inline
 * module at the place of the first, which runs them in document order; the others it joined removed. A module script
 * that imports what the shown read won't serve it, or that can't be bundled, stays as written and is named on a bar at
 * the top of the body, with why. An import map stays, and an address elsewhere loads as it does today. A page with
 * nothing to bundle and nothing to say comes back as it was.
 */
export const bundledPage = async (html: string, page: ShownPage): Promise<string> => {
  const { tags, scripts, markup } = tagsOf(html)
  const modules = moduleScripts(html)
  const imports = Object.assign({}, ...scripts.filter((s) => !s.attrs.has('src') && (s.attrs.get('type') ?? '').toLowerCase() === 'importmap').map((s) => importsOf(s.text))) as Record<string, string>
  const entries = moduleEntries(html)
  const source = {
    place: (ref: string, from: string | null) => placeOf(page, from, ref),
    read: async (file: string) => ownMeta(page.read(file), besidePage(page, file).split('/').map(encodeURIComponent).join('/')),
    name: (file: string) => besidePage(page, file),
  }
  const { bundle, left } = await bundleGraph(entries, imports, source)
  const refusedSrc = new Map(entries.flatMap((e, k): [number, string][] => {
    if (e.t !== 'src') return []
    const place = placeOf(page, null, e.src)
    return place.t === 'refused' ? [[k, place.reason]] : []
  }))

  const edits: { at: number; end: number; text: string }[] = []
  const lines: string[] = []
  for (const [k, s] of modules.entries()) {
    const label = s.attrs.get('src') ?? `the inline module at line ${html.slice(0, s.tag.at).split('\n').length}`
    const out = left.get(k)
    const refused = refusedSrc.get(k)
    if (refused !== undefined) lines.push(`${label}: can't load here, ${refused}`)
    if (out?.t === 'failed') lines.push(`${label}: couldn't be bundled (${out.why}${placed(page, out.where)}), so it doesn't run`)
    else if (out) lines.push(...out.unresolved.map((u) => `${label}: ${u.spec} in ${named(page, u.importer)} can't load here, ${whyOf(u)}`))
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
  edits.push({ at: barAt, end: barAt, text: barOf(left.size + refusedSrc.size, lines) })

  let out = ''
  let at = 0
  for (const e of edits.toSorted((a, b) => a.at - b.at || a.end - b.end)) {
    out += html.slice(at, e.at) + e.text
    at = Math.max(at, e.end)
  }
  return out + html.slice(at)
}
