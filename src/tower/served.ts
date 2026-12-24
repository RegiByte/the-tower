/**
 * What the tower serves for renderers to build on, part of the renderer API's contract: `/tower.js`, `/design.css`
 * and the library. An export removed or renamed is an API major; one added, a minor. The names each one exports are
 * listed in test/served-exports.json, which test/served.test.ts holds them to.
 *
 * The library, `/lib/<module>.js`, is what code outside the core builds on: each module a file of `src/lib/` that names
 * what it re-exports. It is served like any other file, and `src/lent-modules.ts` lends it to server code at the same
 * specifier, so a module shared by an extension's server and client imports it one way.
 *
 * The tower's elements, `/lib-ui/<module>.js`, are the library's browser half for what a page draws as a tag: each module a
 * file of `src/lib-ui/` that defines its `tower-*` elements as it is imported and exports what each one takes and
 * fires as data (`elements`), which test/served-exports.json lists. They build the UI SDK's `ui-*` parts inside
 * themselves, from `/lib-ui/sdk.js`, which is internal: the SDK entries in use bundled once, packages inlined, so a
 * page has one SDK core. An element that stands on an engine of its own imports it the same way, bundled once and
 * internal (`/lib-ui/markdown-engine.js`). They import only the library, those bundles and each other, as an element
 * that draws another does, and nothing outside `/lib-ui/` imports them but a renderer or an extension's client.
 *
 * Every source file under `src/` that a page reaches is served once, at a URL of its own, so a module has one
 * instance on a page however many modules import it: a library module, a core view or a bundled client imports what
 * it reaches under `src/` by URL. Those URLs (`/shared/…`, `/src/…`, and each npm package at `/vendor/…`, and their
 * hashed forms a renderer's import map names) are internal, not contract: renderers import the library's names.
 */
import { execFileSync } from 'node:child_process'
import { build, type BuildOptions, type Metafile, type Plugin } from 'esbuild'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { moduleScripts, tagText, type Tag } from '../page-modules.ts'
import { API_VERSION } from '../shared/api.ts'
import type { Served } from '../shared/shelf-page.ts'
import { type } from '../shared/design.ts'
import { GENERIC_FACES, PREFS_DEFAULT, PREF_CHOICES, TERM_SIZES } from '../shared/prefs.ts'

const SRC = path.join(import.meta.dirname, '..')
const SHARED = path.join(SRC, 'shared')
const LIB = path.join(SRC, 'lib')
const LIB_UI = path.join(SRC, 'lib-ui')
const REPO = path.join(SRC, '..')

/** Where the library is served, and where server code imports it from. */
export const LIBRARY = '/lib/'

/** The library's URLs, one per file of `src/lib/`. */
export const libraryUrls = () => readdirSync(LIB).filter((f) => f.endsWith('.ts')).map((f) => `${LIBRARY}${f.replace(/\.ts$/, '.js')}`).sort()

/** Where the tower's elements are served. */
export const LIB_UI_PREFIX = '/lib-ui/'

/** The UI SDK as the elements use it, bundled once: internal, imported only by the modules beside it. */
export const UI_SDK = path.join(LIB_UI, 'sdk.ts')

/** The markdown editor's engine as `<tower-markdown-editor>` uses it, bundled once: internal, imported only by that element's module. */
export const MARKDOWN_ENGINE = path.join(LIB_UI, 'markdown-engine.ts')

/** The modules of `src/lib-ui/` served bundled, their packages inlined: internal, each imported only by the elements beside it. */
export const LIB_UI_BUNDLES = [UI_SDK, MARKDOWN_ENGINE]

/** The URLs of the tower's elements, one per module of `src/lib-ui/` but the bundles. */
export const libUiUrls = () =>
  readdirSync(LIB_UI)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts') && !LIB_UI_BUNDLES.includes(path.join(LIB_UI, f)))
    .map((f) => `${LIB_UI_PREFIX}${f.replace(/\.ts$/, '.js')}`)
    .sort()

/**
 * The tower's elements each browser library module draws, imported ahead of it as served, so a page importing the
 * module draws them defined: a `/lib/` file holds only re-exports (decision `library`). `/lib/view.js`, the host that
 * mounts views, defines what the core's views draw. `test/lib-ui.test.ts` names an entry missing here.
 */
export const LIB_DEFINES: Record<string, string[]> = {
  '/lib/answer.js': ['/lib-ui/tabs.js'],
  '/lib/brief.js': ['/lib-ui/choice.js'],
  '/lib/settings.js': ['/lib-ui/choice.js', '/lib-ui/combobox.js'],
  '/lib/spawn.js': ['/lib-ui/combobox.js'],
  '/lib/view.js': ['/lib-ui/choice.js', '/lib-ui/combobox.js', '/lib-ui/drawer.js', '/lib-ui/menu.js', '/lib-ui/popover.js', '/lib-ui/tabs.js', '/lib-ui/toolbar.js', '/lib-ui/zoom.js'],
}

/** Library modules that hold server code: a browser asking for one is told so (`serverOnlyModule`), and takes its types with `import type`. */
export const SERVER_ONLY = ['/lib/extension.js', '/lib/modules.js']

/** The core's view modules (`CORE_VIEWS`), served at `/x/tower/<name>.js`, the core being the capability `tower`. */
export const CORE_VIEWS_DIR = path.join(import.meta.dirname, '..', 'views')

/** Where the files below `src/` are served, by folder; the core's views at their `/x/tower/` URLs, the rest by their path. */
const SOURCE_DIRS: [dir: string, url: string][] = [
  [CORE_VIEWS_DIR, '/x/tower/'],
  [LIB, LIBRARY],
  [LIB_UI, LIB_UI_PREFIX],
  [SHARED, '/shared/'],
  [SRC, '/src/'],
]

/** The URL a TypeScript file below `src/` is served at. */
export function sourceUrl(file: string): string {
  const [dir, url] = SOURCE_DIRS.find(([dir]) => file.startsWith(dir + path.sep)) ?? []
  if (!dir || path.extname(file) !== '.ts') throw new Error(`${path.relative(REPO, file)} is reached by a served module, but only TypeScript files below src/ are served`)
  return url + path.relative(dir, file).split(path.sep).join('/').replace(/\.ts$/, '.js')
}

/** The file below `src/` a URL serves, if it is that file's own URL (`sourceUrl`). */
export const urlSource = (url: string): string | undefined =>
  SOURCE_DIRS.filter(([, prefix]) => url.startsWith(prefix) && url.endsWith('.js'))
    .map(([dir, prefix]) => path.join(dir, `${url.slice(prefix.length, -'.js'.length)}.ts`))
    .find((file) => file.startsWith(SRC + path.sep) && sourceUrl(file) === url && statSync(file, { throwIfNoEntry: false })?.isFile())

/** The URL an npm package's module (`marked`, `highlight.js/lib/core`) is served at, bundled as one ES module. */
export const vendorUrl = (specifier: string) => `/vendor/${specifier}.js`

/** The package specifier a `/vendor/` URL names, if it names one. */
export const urlVendor = (url: string): string | undefined => /^\/vendor\/((?:@[\w.-]+\/)?[\w.-]+(?:\/[\w.-]+)*)\.js$/.exec(url)?.[1]

/** What an import resolves to as served: esbuild's own resolution, then `served` deciding where the file it names comes from. */
const servedImports = (name: string, served: (file: string) => { path: string; external?: boolean }, bare: (specifier: string) => { path: string; external: true } | undefined): Plugin => ({
  name,
  setup(b) {
    b.onResolve({ filter: /.*/ }, async (args) => {
      if (args.kind === 'entry-point' || args.pluginData === name) return undefined
      if (!/^[./]/.test(args.path)) return bare(args.path)
      const found = await b.resolve(args.path, { kind: args.kind, resolveDir: args.resolveDir, importer: args.importer, pluginData: name })
      return found.errors.length ? { errors: found.errors } : served(found.path)
    })
  },
})

/** Every import of a file transpiled alone stays an import: of a file below `src/` at its URL, of a package at its `/vendor/` URL. */
const sourceImports = servedImports('source-imports', (file) => ({ path: sourceUrl(file), external: true }), (specifier) => ({ path: vendorUrl(specifier), external: true }))

/** An import of a URL the tower serves stays that URL, whatever a tsconfig path would make of it: the library, the tower's elements, `/tower.js` and an extension's client. */
const SERVED_URL = /^\/(?:lib\/|lib-ui\/|x\/|tower\.js$)/
const servedUrls: Plugin = {
  name: 'served-urls',
  setup(b) {
    b.onResolve({ filter: SERVED_URL }, (args) => ({ path: args.path, external: true }))
  },
}

/** A client imports what it reaches below `src/` by URL, and bundles its own modules and packages. */
const clientImports = servedImports('client-imports', (file) => (file.startsWith(SRC + path.sep) ? { path: sourceUrl(file), external: true } : { path: file }), () => undefined)

/** A served module's text, and the files it was built from: valid while none of them changed. */
type Built = { text: string; inputs: { file: string; mtimeMs: number }[] }
const builtCache = new Map<string, Built>()

const stamp = (file: string) => statSync(file, { throwIfNoEntry: false })?.mtimeMs

async function cached(key: string, make: () => Promise<{ text: string; metafile: Metafile }>): Promise<string> {
  const hit = builtCache.get(key)
  if (hit && hit.inputs.every((i) => stamp(i.file) === i.mtimeMs)) return hit.text
  const { text, metafile } = await make()
  const inputs = Object.keys(metafile.inputs).map((input) => path.resolve(REPO, input)).map((file) => ({ file, mtimeMs: stamp(file)! }))
  builtCache.set(key, { text, inputs })
  return text
}

const esm = async (options: BuildOptions) => {
  const { outputFiles, metafile } = await build({ ...options, absWorkingDir: REPO, bundle: true, format: 'esm', write: false, metafile: true })
  return { text: outputFiles![0].text, metafile: metafile! }
}

/** A file below `src/` transpiled alone, each of its imports the URL of what it names. */
export const sourceModule = (file: string) => cached(`source:${file}`, () => esm({ entryPoints: [file], plugins: [sourceImports] }))

/**
 * A library module that holds server code, as a browser gets it: it fails as it runs, saying why. It still exports its
 * names, or a browser would stop at the first import of one and say only that the name is missing.
 */
export const serverOnlyModule = (url: string) =>
  cached(`server-only:${url}`, async () => {
    const { metafile } = await esm({ entryPoints: [urlSource(url)!], plugins: [sourceImports] })
    const said = `${url} is for an extension's server code, which node runs, and a browser can't load it. A client takes its types with \`import type\`, which leaves no import behind.`
    const names = Object.values(metafile.outputs)[0]!.exports
    return { text: [`throw new Error(${JSON.stringify(said)})`, ...names.map((name) => `export const ${name} = undefined`)].join('\n') + '\n', metafile }
  })

/**
 * A bundle of `LIB_UI_BUNDLES`, its packages inlined and minified, a stylesheet it imports beside it as text:
 * `/lib-ui/sdk.js`, the UI SDK's entries the elements use, whose components share one core for their layers and
 * popups, and `/lib-ui/markdown-engine.js`, whose state package must be one instance on a page. Each is bundled once,
 * never reached through `/vendor/`, which bundles each package entry alone.
 */
export const bundledModule = (file: string) =>
  cached(`bundle:${file}`, () => esm({ entryPoints: [file], platform: 'browser', minify: true, target: 'es2023', loader: { '.css': 'text' } }))

/** An npm package's module bundled as one ES module. */
export const vendorModule = (specifier: string) => cached(`vendor:${specifier}`, () => esm({ entryPoints: [specifier], platform: 'browser' }))

/** A core view or a client's `.ts` module bundled with its own modules and packages, what it reaches below `src/` imported by URL, and the library, `/tower.js` and `/x/` kept as the URLs they are. */
export const clientModule = (file: string) => cached(`client:${file}`, () => esm({ entryPoints: [file], plugins: [servedUrls, clientImports] }))

/**
 * A module served at its own URL for the library, the tower's elements, core views and clients that import it: a file
 * below `src/` transpiled alone, a bundle of `LIB_UI_BUNDLES`, a library module of server code as a browser gets it, or an npm
 * package's module.
 */
export function servedModule(url: string): Promise<string> | undefined {
  if (SERVER_ONLY.includes(url)) return serverOnlyModule(url)
  const file = urlSource(url)
  if (file !== undefined && LIB_UI_BUNDLES.includes(file)) return bundledModule(file)
  if (file !== undefined) return LIB_DEFINES[url] ? sourceModule(file).then((text) => definesOf(url) + text) : sourceModule(file)
  const specifier = urlVendor(url)
  return specifier === undefined ? undefined : vendorModule(specifier)
}

/** The imports a library module is served with ahead of its own text: the elements it draws (`LIB_DEFINES`). */
const definesOf = (url: string) => LIB_DEFINES[url]!.map((element) => `import '${element}'\n`).join('')

/** `/frame-keys.js`: a framed page's keys sent to the tower framing it, run by every sandboxed html page and by `/tower.js`. */
export const FRAME_KEYS = path.join(import.meta.dirname, 'frame-keys.js')

/** `/frame-picks.js`: a framed page's selection sent to the tower framing it, run by every sandboxed html page. @since 1.170 */
export const FRAME_PICKS = path.join(import.meta.dirname, 'frame-picks.js')

/** The folders of the checkout whose files the tower runs or serves, and the lock that pins the packages it serves at `/vendor/`. */
const CODE = { dirs: ['src', 'renderers', 'extensions'], files: ['package-lock.json'] }

/**
 * An id of the code the tower runs and serves: a hash over every file of `CODE`, each by its path in the checkout and
 * its bytes, read as the tower starts. It changes with any of them and is the same on every start over the same files;
 * a page loaded with another id runs code the tower no longer serves (`tower.stale()` in `/tower.js`). A name starting
 * with a dot is left out, file or folder: what the system and editors drop there (`.DS_Store`, swap files) is no code,
 * and git-ignored files are kept, since a built renderer (`extensions/tower3d/renderer/out`) is served. A renderer or an
 * extension the config roots outside the checkout is not in it.
 */
export function servedCode(): string {
  const files = [
    ...CODE.files,
    ...CODE.dirs.flatMap((dir) =>
      readdirSync(path.join(REPO, dir), { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile())
        .map((e) => path.relative(REPO, path.join(e.parentPath, e.name)))
        .filter((file) => !file.split(path.sep).some((name) => name.startsWith('.'))),
    ),
  ].sort()
  const hash = createHash('sha256')
  for (const file of files) hash.update(`${file}\0`).update(readFileSync(path.join(REPO, file))).update('\0')
  return hash.digest('hex').slice(0, 16)
}

/**
 * The checkout's release as `git describe --tags --always` says it: `v1.87.1` on a tag, `v1.87.1-3-gabc1234` ahead of
 * one, the commit alone where no tag is reached. Null for a checkout outside git, which has none.
 */
export function servedVersion(): string | null {
  try {
    return execFileSync('git', ['describe', '--tags', '--always'], { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return null
  }
}

/** What the tower runs and serves, read once as it starts: the process runs that code until it restarts. */
export const servedNow = (): Served => ({ id: servedCode(), version: servedVersion() })

/**
 * `/tower.js` speaks the API version this tower serves, knows the code it was served from (`served`, from `servedNow`), starts a viewer from the default appearance and knows the shipped
 * faces: the script names each constant and it is filled in here, from api.ts, prefs.ts and design.ts. It sends a
 * framed page's keys as `/frame-keys.js` does, which runs first.
 */
export function towerClient(served: Served) {
  const filled: Record<string, unknown> = { API_VERSION, SERVED: served, PREFS_DEFAULT, PREF_CHOICES, TERM_SIZES, GENERIC_FACES, FACES: type }
  return Object.entries(filled).reduce((script, [name, value]) => {
    const declaration = new RegExp(`^(\\s*const \\w+ = )${name}$`, 'm')
    if (!declaration.test(script)) throw new Error(`tower.js no longer declares a constant as "${name}"`)
    return script.replace(declaration, (_, head) => head + JSON.stringify(value))
  }, readFileSync(FRAME_KEYS, 'utf8') + readFileSync(path.join(import.meta.dirname, 'tower.js'), 'utf8'))
}

/** Every import marked external as written, so a build reads a module's imports without resolving them. */
const asWritten: Plugin = { name: 'as-written', setup: (b) => b.onResolve({ filter: /.*/ }, (args) => (args.kind === 'entry-point' ? undefined : { path: args.path, external: true })) }

/**
 * Each page load walks the module graph. Reuse esbuild's parse only for the same source text at the same URL,
 * since relative imports resolve against it. Keep one parse per URL across edits. Dropping it only costs a reparse.
 */
const importsCache = new Map<string, { text: string; imports: string[] }>()

/** The URLs a module served at `url` imports statically (`import`, `export … from`), each resolved against `url`. */
export async function staticImports(url: string, text: string): Promise<string[]> {
  const hit = importsCache.get(url)
  if (hit?.text === text) return hit.imports
  const { metafile } = await build({ stdin: { contents: text, loader: 'js' }, bundle: true, format: 'esm', write: false, metafile: true, logLevel: 'silent', plugins: [asWritten] })
  const imports = Object.values(metafile.inputs)
    .flatMap((input) => input.imports)
    .filter((i) => i.kind === 'import-statement')
    .map((i) => new URL(i.path, `http://tower${url}`).pathname)
  importsCache.set(url, { text, imports })
  return imports
}

/**
 * Every module `entries` import statically, at any depth, each once: what a page loads before its scripts run.
 * `textOf` answers a URL's text as the tower serves it, or `undefined` for one it doesn't serve as a module.
 */
export async function moduleGraph(entries: string[], textOf: (url: string) => Promise<string | undefined>): Promise<Map<string, string>> {
  const seen = new Set<string>()
  const modules = new Map<string, string>()
  for (let wave = entries; wave.length; ) {
    wave.forEach((url) => seen.add(url))
    const imports = await Promise.all(
      wave.map(async (url) => {
        const text = await textOf(url)
        if (text === undefined) return []
        modules.set(url, text)
        return staticImports(url, text)
      }),
    )
    wave = [...new Set(imports.flat())].filter((url) => !seen.has(url))
  }
  return modules
}

type Entry = { url: URL; tag: Tag }

/** Local module scripts whose addresses the page resolves against its own URL. */
export const moduleEntries = (html: string, url: string): Entry[] =>
  moduleScripts(html).flatMap(({ tag }) => {
    const src = tag.attrs.get('src')
    if (!src) return []
    const address = new URL(src, `http://tower${url}`)
    return address.origin === 'http://tower' ? [{ url: address, tag }] : []
  })

/** A failed module graph cannot run the renderer's own reload notice. */
const bootNotice = `<script>
(() => {
  function failed(event) {
    const script = event.target
    if (!(script instanceof HTMLScriptElement) || script.type.toLowerCase() !== 'module' || !script.src.includes('?tower-hash=')) return
    document.removeEventListener('error', failed, true)
    const notice = document.createElement('div')
    notice.popover = 'manual'
    notice.setAttribute('role', 'alert')
    notice.style.cssText = 'padding:var(--sp-l,1rem);background:var(--panel,Canvas);color:var(--ink,CanvasText);border:1px solid var(--line);border-radius:var(--radius-card);font:var(--fs-m,1rem) var(--ui,system-ui)'
    const reload = document.createElement('button')
    reload.className = 'primary'
    reload.textContent = 'Reload'
    reload.onclick = () => location.reload()
    notice.append('The page could not load its modules. ', reload)
    document.documentElement.append(notice)
    notice.showPopover()
  }
  document.addEventListener('error', failed, true)
  window.addEventListener('load', () => document.removeEventListener('error', failed, true), { once: true })
})()
</script>`

/** Import maps resolve imports but not a script's src. The entry and its preload must request the same URL. */
export function withModuleUrls(html: string, entries: Entry[], imports: Record<string, string>): string {
  let first: number | undefined
  for (const { url, tag } of entries.toReversed()) {
    const hashed = imports[url.pathname]
    if (!hashed || !url.pathname.startsWith('/r/') || url.search || url.hash) continue
    first = tag.at
    const script = tagText(tag, new Map(tag.attrs).set('src', hashed))
    html = html.slice(0, tag.at) + script + html.slice(tag.end)
  }
  return first === undefined ? html : html.slice(0, first) + bootNotice + html.slice(first)
}

const contentHash = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 10)

/** A renderer can already ship files named with hashes of its own. Keep their paths intact. */
export const hashedUrl = (url: string, text: string) =>
  url.startsWith('/r/') ? `${url}?tower-hash=${contentHash(text)}` : url.replace(/\.js$/, `.${contentHash(text)}.js`)

/** The unhashed URL a hashed one names, if it is one. */
export const unhashedUrl = (url: string): string | undefined => /^(?<base>\/.+)\.[0-9a-f]{10}\.js$/.exec(url)?.groups?.base?.concat('.js')

/**
 * What a page loads by an import map, from its static module graph: each renderer module, file below `src/` and package at the
 * URL of its text's hash, a served module at its file's, so a page that loaded them once asks for none again until
 * one changes. Modules keep importing the unhashed URLs; the map resolves them, so each still has one record.
 */
export function importMap(modules: Map<string, string>): Record<string, string> {
  const own = (url: string) => /^\/(lib|lib-ui|shared|src|vendor|r)\//.test(url)
  return Object.fromEntries([...modules].filter(([url]) => own(url)).map(([url, text]) => [url, hashedUrl(url, text)]))
}

/** An html page that starts with `imports` as its import map, before its first script. */
export const withImportMap = (html: string, imports: Record<string, string>): string =>
  html.replace(/<script\b|<\/head>/, (tag) => `<script type="importmap">${JSON.stringify({ imports })}</script>\n${tag}`)

/** An html page asking for each module of `preloads` at once, with a `modulepreload` link at the end of its head. */
export const withPreloads = (html: string, preloads: string[]): string =>
  html.replace('</head>', `${preloads.map((m) => `<link rel="modulepreload" href="${m}">`).join('\n')}\n</head>`)
