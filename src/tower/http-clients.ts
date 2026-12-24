import { readFileSync, statSync } from 'node:fs'
import type http from 'node:http'
import path from 'node:path'
import { sendBody } from './encoding.ts'
import { REPO } from '../machine.ts'
import { fontFile } from '../packages.ts'
import { defaultName, defaultRenderer, layoutReachOf, rendererFile, renderersOf, themedAs, themeUrls, withLayoutProblems } from '../renderers.ts'
import { ERROR_STATUS } from '../shared/api.ts'
import { esc } from '../shared/format.ts'
import { designCss, fonts } from '../shared/design.ts'
import { BUNDLED_DIR, bundledClient, clientSource, isBundledDir } from '../extensions.ts'
import { inside } from '../inside.ts'
import { type Renderer } from '../shared/model.ts'
import type { Reads } from '../shared/shelf-page.ts'
import { mediaTypeOf } from '../shared/media.ts'
import { contributedRenderers, heldRenderers } from '../bridge/extensions.ts'
import type { ExtensionsResource } from './extensions.ts'
import { clientModule, CORE_VIEWS_DIR, hashedUrl, importMap, moduleEntries, moduleGraph, servedModule, unhashedUrl, withImportMap, withModuleUrls, withPreloads } from './served.ts'
import type { ConfigResource } from './spine.ts'
import { problemPage, ANY_ORIGIN, FRESH, revalidated, FILE_TYPES, htmlPage, keptFile, fail, type ReadReply, json, type WithConfig } from './http-replies.ts'
import type { httpThemes } from './http-themes.ts'

type Deps = {
  paths: ConfigResource['paths']
  readConfig: ConfigResource['read']
  extensions: ExtensionsResource
  withConfig: WithConfig
  themes: ReturnType<typeof httpThemes>
}

export const clientFiles = ({ paths, readConfig, extensions, withConfig, themes }: Deps) => {
  const { themesNow, withThemes, withThemesOf } = themes

  function design(req: http.IncomingMessage, res: http.ServerResponse, url: string) {
    if (url === '/design.css') return revalidated(req, res, 'text/css', designCss())
    const font = fonts.find((f) => url === `/fonts/${f.file}`)
    if (!font) return fail(res, 'not_found', `No face at "${url}"`)
    res
      .writeHead(200, { 'content-type': 'font/woff2', 'cache-control': 'max-age=86400', ...ANY_ORIGIN })
      .end(readFileSync(fontFile(font)))
  }

  /** The tower's own modules named by import maps, kept across changes for the life of the process. */
  const named = new Map<string, string>()

  /** A renderer build can change filenames too. Keep two distinct graphs per HTML page for loads in flight. */
  const rendererGraphs = new Map<string, Map<string, string>[]>()
  const remember = (page: string, imports: Record<string, string>, modules: Map<string, string>) => {
    const next = new Map<string, string>()
    for (const [plain, hashed] of Object.entries(imports)) {
      const texts = plain.startsWith('/r/') ? next : named
      texts.set(hashed, modules.get(plain)!)
    }
    const current = rendererGraphs.get(page)?.[0]
    if (!current && !next.size) return
    if (current && current.size === next.size && [...next.keys()].every((url) => current.has(url))) return
    rendererGraphs.set(page, current ? [next, current] : [next])
  }

  const immutableModule = (req: http.IncomingMessage, res: http.ServerResponse, text: string) =>
    sendBody(req, res, 200, { 'content-type': 'text/javascript', 'cache-control': 'max-age=31536000, immutable', ...ANY_ORIGIN }, text)

  /**
   * A file's URL answers its text as it is now; a hashed URL, the text it named, cached for good, or, for a hash this
   * tower never named (a page still open across a restart), the text as it is now, not cached.
   */
  async function served(req: http.IncomingMessage, res: http.ServerResponse, url: string) {
    const base = unhashedUrl(url)
    const now = base === undefined ? undefined : servedModule(base)
    if (!now) {
      const plain = servedModule(url)
      if (!plain) return fail(res, 'not_found', `The tower serves no module at "${url}"`)
      return revalidated(req, res, 'text/javascript', await plain)
    }
    const text = await now
    const kept = hashedUrl(base!, text) === url ? text : named.get(url)
    if (kept === undefined) return sendBody(req, res, 200, { 'content-type': 'text/javascript', ...FRESH, ...ANY_ORIGIN }, text)
    return immutableModule(req, res, kept)
  }

  /** `/`: the configured renderer, at its own URL, so its files resolve below its root. */
  const home = (res: http.ServerResponse, query: string) =>
    withConfig(res, (config) => res.writeHead(302, { location: `/r/${defaultRenderer(config, renderersOf(config, contributedRenderers(extensions.accepted())), heldRenderers(extensions.refused())).name}/${query}`, ...FRESH }).end())

  /** A declared renderer: trusted like the tower page, at the tower's origin, so `/tower.js` calls the routes directly. */
  const rendered = (req: http.IncomingMessage, res: http.ServerResponse, name: string, file: string | undefined, query: string) =>
    withConfig(res, (config) => {
      const renderers = renderersOf(config, contributedRenderers(extensions.accepted()))
      const renderer = renderers.find((r) => r.name === name)
      const built = renderers.filter((r) => r.available).map((r) => `<a href="/r/${esc(r.name)}/">${esc(r.name)}</a>`).join(', ')
      const held = heldRenderers(extensions.refused())
      if (!renderer && Object.hasOwn(held, name)) return htmlPage(res, ERROR_STATUS.unavailable, problemPage(`The renderer "${name}" isn't served`, held[name].why.replace(/^./, (c) => c.toUpperCase()), `What to do: ${esc(held[name].fix)}. Then reload this page, or open one that is built: ${built}.`))
      if (!renderer) return htmlPage(res, ERROR_STATUS.not_found, problemPage(`No renderer "${name}"`, `The renderers are ${renderers.map((r) => r.name).join(', ')}`, `Declare it in <code>renderers</code> in <code>${esc(paths.config)}</code>, or open one that is built: ${built}.`))
      if (file === undefined) return res.writeHead(302, { location: `/r/${name}/${query}`, ...FRESH }).end()
      if (!renderer.available) {
        const entry = path.join(renderer.root, renderer.entry)
        const how = isBundledDir(renderer.root) ? `Run <code>npm run build</code> in <code>${esc(REPO)}</code>` : 'Build the renderer into its root'
        return htmlPage(res, ERROR_STATUS.unavailable, problemPage(`${name} isn't built`, `${entry} doesn't exist`, `${how} and reload this page, or open one that is built: ${built}.`))
      }
      const full = servedFile(renderer, file || renderer.entry)
      const available = full && statSync(full, { throwIfNoEntry: false })?.isFile()
      if (file.endsWith('.js') && /^\?tower-hash=[0-9a-f]{10}$/.test(query)) {
        if (available) {
          for (const graphs of rendererGraphs.values()) {
            for (const graph of graphs) {
              const text = graph.get(req.url!)
              if (text !== undefined) return immutableModule(req, res, text)
            }
          }
        }
        res.setHeader('cache-control', 'no-store')
        return fail(res, 'not_found', `This revision of "${file}" is no longer available. Reload the page to load the current version.`)
      }
      if (!available) return fail(res, 'not_found', `The renderer "${name}" serves no "${file}"`)
      if (mediaTypeOf(full) !== 'text/html') return keptFile(req, res, full, ANY_ORIGIN)
      return preloaded(req, res, renderer, `/r/${name}/${file}`, full, themeUrls(themesNow(config))[themedAs(renderer)] ?? [])
    })

  /**
   * A renderer's html page with what its module scripts import, at any depth: an import map naming each file and
   * package at its hashed URL, so a reload asks only for what changed, unless the page has its own map; a
   * `modulepreload` link for each module, so the browser asks for them all at once, not one level of imports after
   * another; and, when the renderer has `themes` (their URLs), the stylesheet importing them, naming them, so the page
   * draws themed from its first frame and its scripts run once the themes have loaded (`/tower.js` follows a change of
   * them).
   */
  async function preloaded(req: http.IncomingMessage, res: http.ServerResponse, renderer: Renderer, url: string, file: string, themes: string[]) {
    const read = withThemesOf(readFileSync(file, 'utf8'), renderer)
    const html = themes.length ? withThemes(read, themedAs(renderer), themes) : read
    const own = `/r/${renderer.name}/`
    const textOf = (module: string) => {
      if (!module.startsWith(own)) return moduleText(module)
      const found = servedFile(renderer, decodeURIComponent(module.slice(own.length)))
      return Promise.resolve(found && path.extname(found) === '.js' && statSync(found, { throwIfNoEntry: false })?.isFile() ? readFileSync(found, 'utf8') : undefined)
    }
    const entries = moduleEntries(html, url)
    const modules = await moduleGraph(entries.map((e) => e.url.pathname), textOf)
    const mapped = /<script\b[^>]*\btype\s*=\s*["']?importmap/i.test(html)
    const imports = mapped ? {} : importMap(modules)
    remember(`${renderer.name}:${file}`, imports, modules)
    const preloads = withPreloads(withModuleUrls(html, entries, imports), [...new Set([...modules.keys()].map((m) => imports[m] ?? m))])
    return sendBody(req, res, 200, { 'content-type': FILE_TYPES['.html'], ...FRESH, ...ANY_ORIGIN }, mapped ? preloads : withImportMap(preloads, imports))
  }

  /** A module's text as the tower serves it at `url`, if it serves one there: what a page's imports reach. */
  async function moduleText(url: string): Promise<string | undefined> {
    const source = servedModule(url)
    if (source) return source
    const client = /^\/x\/(?<cap>[a-z][a-z0-9-]*)\/(?<file>.+)$/.exec(url)?.groups
    const found = client && (client.cap === 'tower' ? clientSource(CORE_VIEWS_DIR, client.file!) : clientFileOf(client.cap!, client.file!))
    if (!found) return undefined
    return path.extname(found) === '.ts' ? clientModule(found) : readFileSync(found, 'utf8')
  }

  /** The client folder of the extension providing `cap` and the extension's own folder: the running one's, else the bundled one's. */
  function clientDirOf(cap: string): { client: string; within: string } | undefined {
    const live = extensions.live(cap)
    if (live.t === 'up') return live.a.manifest.client === undefined ? undefined : { client: path.join(live.a.dir, live.a.manifest.client), within: live.a.dir }
    const client = bundledClient(cap)
    return client === undefined ? undefined : { client, within: path.join(BUNDLED_DIR, cap) }
  }

  /** The source the client folder of the extension providing `cap` serves at `file`, which stays inside the extension's folder. */
  function clientFileOf(cap: string, file: string): string | undefined {
    const dir = clientDirOf(cap)
    const source = dir && clientSource(dir.client, file)
    return source && inside(dir.within, source)
  }

  /**
   * A file of the client folder of the extension providing `cap`: the running one's, else the bundled one's, so a
   * renderer built on a bundled client keeps loading while that extension is off. A `.ts` source is served bundled.
   */
  async function clientFile(req: http.IncomingMessage, res: http.ServerResponse, cap: string, file: string) {
    if (cap === 'tower') return coreViewFile(req, res, file)
    if (!clientDirOf(cap)) return fail(res, 'not_found', `No running extension provides ${cap} with a client folder`)
    const source = clientFileOf(cap, file)
    if (!source) return fail(res, 'not_found', `${cap}'s client serves no "${file}"`)
    if (path.extname(source) === '.ts') {
      return sendBody(req, res, 200, { 'content-type': 'text/javascript', ...FRESH, ...ANY_ORIGIN }, await clientModule(source))
    }
    return keptFile(req, res, source, ANY_ORIGIN)
  }

  /** The folder of the accepted extension providing `cap`: what every file it serves stays inside. */
  const extensionDir = (cap: string): string | undefined => extensions.accepted().find((a) => a.provides === cap)?.dir

  /**
   * The file `renderer` serves at `file`: below its root, and inside the folder of the extension contributing it while
   * its root is still in that folder. A root the config sets elsewhere is the user's, measured against itself alone.
   */
  function servedFile(renderer: Renderer, file: string): string | undefined {
    const full = rendererFile(renderer, file)
    const extension = renderer.from && extensionDir(renderer.from)
    const rel = extension && path.relative(extension, renderer.root)
    const within = extension && !rel!.startsWith('..') && !path.isAbsolute(rel!) ? extension : undefined
    return full && within ? inside(within, full) : full
  }

  /** A module of the core's views (`CORE_VIEWS`, `views.ts`), served from `src/views/` as a client is. */
  async function coreViewFile(req: http.IncomingMessage, res: http.ServerResponse, file: string) {
    const source = clientSource(CORE_VIEWS_DIR, file)
    if (!source) return fail(res, 'not_found', `The core serves no view module "${file}"`)
    return sendBody(req, res, 200, { 'content-type': 'text/javascript', ...FRESH, ...ANY_ORIGIN }, await clientModule(source))
  }

  /** Every renderer, and the name of the one `/` opens, which says so itself when nothing serves that name. */
  function renderersRead(): ReadReply {
    const config = readConfig()
    const renderers = renderersOf(config, contributedRenderers(extensions.accepted()))
    const reach = layoutReachOf(extensions.accepted().map((a) => a.manifest))
    return json({ default: defaultName(config), renderers: withLayoutProblems(renderers, reach) } satisfies Reads['renderers'])
  }

  return { design, served, home, rendered, clientFile, renderersRead, extensionDir }
}
