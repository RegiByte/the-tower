import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { build, type Plugin } from 'esbuild'
import path from 'node:path'
import { test } from 'node:test'
import { clientModule, CORE_VIEWS_DIR, LIB_DEFINES, LIB_UI_BUNDLES, LIB_UI_PREFIX, LIBRARY, libraryUrls, libUiUrls, moduleGraph, SERVER_ONLY, servedModule, sourceUrl, staticImports, urlSource } from '../src/tower/served.ts'
import { elementsOf, REPO } from './library.ts'

/** The bundles' URLs, `/lib-ui/sdk.js` first. */
const BUNDLES = LIB_UI_BUNDLES.map(sourceUrl)

/** A module's text as the tower serves it at `url`: a core view bundled as a client, any other as `servedModule` serves it. */
const textOf = async (url: string) => (url.startsWith('/x/tower/') ? clientModule(urlSource(url)!) : servedModule(url))

/** The URLs of every TypeScript file of a folder below `src/`, `.d.ts` aside. */
const urlsIn = (dir: string) =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts'))
    .map((f) => sourceUrl(path.join(dir, f)))

/** What the library, `src/shared` and the core's views load, as the tower serves each. */
const coreGraph = () => moduleGraph([...libraryUrls(), ...urlsIn(path.join(REPO, 'src', 'shared')), ...urlsIn(CORE_VIEWS_DIR)], textOf)

test('lib-ui: the library, src/shared and the core\'s views reach the tower\'s elements only through LIB_DEFINES', async () => {
  const modules = await coreGraph()
  const strays = (await Promise.all([...modules].map(async ([url, text]) => (url.startsWith(LIB_UI_PREFIX) ? [] : await staticImports(url, text)).filter((to) => to.startsWith(LIB_UI_PREFIX) && !LIB_DEFINES[url]?.includes(to)).map((to) => `${url} -> ${to}`)))).flat()
  assert.deepEqual(strays, [], "the core's modules import /lib-ui/: an element is drawn as a string (/lib/elements.js), and a library module defines the elements it draws through LIB_DEFINES in src/tower/served.ts")
})

/**
 * The elements a module draws: the tags left in it bundled alone, tree-shaken to what its exports reach, with the
 * library, the tower's elements, the tower's other URLs and packages left out. A core view's `/lib/` imports are drawn
 * by those modules, which the table covers on their own.
 */
async function drawnBy(file: string): Promise<string[]> {
  const outside: Plugin = { name: 'outside', setup: (b) => b.onResolve({ filter: /^(?:\/(?:lib|lib-ui|x)\/|\/tower\.js$|[^./])/ }, (args) => ({ path: args.path, external: true })) }
  const { outputFiles } = await build({ entryPoints: [file], absWorkingDir: REPO, bundle: true, format: 'esm', write: false, logLevel: 'silent', loader: { '.css': 'text' }, plugins: [outside] })
  return [...new Set([...outputFiles[0]!.text.matchAll(/<(tower-[a-z-]+)/g)].map(([, tag]) => tag!))]
}

test('lib-ui: a browser library module, and /lib/view.js for the core\'s views, defines every element it draws', async () => {
  const defining = new Map<string, string>()
  for (const url of libUiUrls()) for (const tag of Object.keys(await elementsOf(url))) defining.set(tag, url)
  const listed = (JSON.parse(readFileSync(path.join(REPO, 'test', 'served-exports.json'), 'utf8')) as { library: Record<string, { runtime: string }> }).library
  const browser = libraryUrls().filter((url) => listed[url]?.runtime === 'browser' && !SERVER_ONLY.includes(url))
  const generic = libraryUrls().filter((url) => listed[url]?.runtime === 'generic' && url !== `${LIBRARY}elements.js`)
  const genericDraws = (await Promise.all(generic.map(async (url) => (await drawnBy(urlSource(url)!)).map((tag) => `${url} draws <${tag}>`)))).flat()
  assert.deepEqual(genericDraws, [], 'a generic library module draws a tower element, which it cannot define, since it also runs in node: draw it from a browser module, which LIB_DEFINES defines it for, or leave the page to define it, as the builders of /lib/elements.js do')
  const needs = await Promise.all([
    ...browser.map(async (url) => [url, await drawnBy(urlSource(url)!)] as const),
    ...urlsIn(CORE_VIEWS_DIR).map(async (url) => [`${LIBRARY}view.js`, await drawnBy(urlSource(url)!)] as const),
  ])
  const seen = (url: string, tag: string) => needs.some(([at, tags]) => at === url && tags.includes(tag))
  assert.ok(seen('/lib/settings.js', 'tower-choice') && seen('/lib/view.js', 'tower-menu'), 'the scan found none of the elements the settings and the card view are known to draw: it reads nothing')
  const missing = [...new Set(needs.flatMap(([url, tags]) => tags.map((tag) => defining.get(tag) ?? `/lib-ui/ (no module defines <${tag}>)`).filter((element) => !LIB_DEFINES[url]?.includes(element)).map((element) => `add '${element}' to LIB_DEFINES in src/tower/served.ts for '${url}'`)))]
  assert.deepEqual(missing, [], 'a library module draws an element it does not define: a page importing it alone would draw it undefined')
})

test('lib-ui: an element module imports only the library, the bundles and other elements, and the bundles import nothing', async () => {
  const imports = await Promise.all(
    [...libUiUrls(), ...BUNDLES].map(async (url) => (await staticImports(url, (await servedModule(url))!)).map((imported) => `${url} -> ${imported}`)),
  )
  const strays = imports.flat().filter((line) => {
    const [from, to] = line.split(' -> ') as [string, string]
    return BUNDLES.includes(from) || !(BUNDLES.includes(to) || libraryUrls().includes(to) || libUiUrls().includes(to))
  })
  assert.deepEqual(strays, [], 'a /lib-ui/ module reaches past the library, the elements and the bundles of LIB_UI_BUNDLES: a package belongs in a bundle, a helper in /lib/')
})
