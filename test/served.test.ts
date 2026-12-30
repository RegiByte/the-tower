import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import vm from 'node:vm'
import { API_STAMP, API_VERSION, HOOKS } from '../src/shared/api.ts'
import { RELEASED } from '../src/shared/released.ts'
import { designCss } from '../src/shared/design.ts'
import { CHARACTER_WORDS, PALETTE_WORDS, SCALE_WORDS, type TokenWords } from '../src/shared/design-words.ts'
import { ADDS, BADGE_TONES, BUNDLED, CTX_SINCE, MANIFEST_SCHEMA, PROBLEM_CODES, RESERVED } from '../src/shared/extensions.ts'
import { clientModule, staticImports, towerClient } from '../src/tower/served.ts'
import { FACT_KINDS } from '../src/shared/rate-limits.ts'
import { CLI_REGIONS, type Region } from '../src/shared/regions.ts'
import { declaredAt } from '../src/renderers.ts'
import { elementsOf, libraryNames, libraryNow, libUiNow, type Library, type LibUi } from './library.ts'
import { libUiUrls } from '../src/tower/served.ts'

/**
 * Holds what the tower serves to `test/served-exports.json`, and what extensions build on beside it: a removal without a
 * major, or any other difference from the list, fails. `npm run served:update` (`UPDATE_SERVED=1`) rewrites the list from what is served now, a
 * new library name stamped with `API_STAMP` (pending between releases, `src/shared/versions.ts`), and so is one listed
 * with the last release's number that origin/main, where the branch left it, doesn't list; any other keeps its
 * `since`; commit it.
 */

/** What renderers may build on, by URL, as of the API major it was written at: the tower's elements by tag. */
type Served = { major: number; served: Record<string, string[]>; library: Library; libUi: LibUi }

const REPO = path.join(import.meta.dirname, '..')
const LIST = path.join(import.meta.dirname, 'served-exports.json')
const UPDATE = 'npm run served:update'

/** `window.tower`'s members, a namespace's as `store.get`, read by running `/tower.js` in a page of its own at `/r/test/`. */
function towerMembers(): string[] {
  const listener = { addEventListener: () => {} }
  const page: Record<string, unknown> = {
    document: { currentScript: null, visibilityState: 'visible', ...listener, documentElement: { dataset: {}, style: { setProperty: () => {}, removeProperty: () => {} } } },
    location: { origin: 'http://127.0.0.1', pathname: '/r/test/', search: '' },
    matchMedia: () => ({ matches: false, ...listener }),
    localStorage: { getItem: () => null },
    crypto: globalThis.crypto,
    ...listener,
  }
  page.window = page
  page.parent = page
  vm.runInNewContext(towerClient({ id: 'test', version: null }), page)
  const tower = page.tower as Record<string, unknown>
  return Object.entries(tower).flatMap(([name, member]) =>
    typeof member === 'object' ? Object.keys(member as object).map((key) => `${name}.${key}`) : [name],
  )
}

/** A stylesheet's custom properties (`--ink`) and classes (`.needs`), the classes read from its selectors alone. */
function stylesheetNames(css: string): string[] {
  const selectors = css.replace(/\{[^{}]*\}/g, ' ')
  return [...new Set([...(css.match(/--[\w-]+(?=\s*:)/g) ?? []), ...(selectors.match(/\.[a-zA-Z][\w-]*/g) ?? [])])]
}

type SchemaNode = { properties?: Record<string, SchemaNode>; additionalProperties?: SchemaNode | boolean; anyOf?: SchemaNode[] }

/** Every key path of a JSON Schema, `*` for any key of a record, each branch of an `anyOf` at its place: `views.*.*.module`. */
function keyPaths(node: SchemaNode, at: string[] = []): string[] {
  const own = Object.entries(node.properties ?? {}).flatMap(([key, child]) => [[...at, key].join('.'), ...keyPaths(child, [...at, key])])
  const any = typeof node.additionalProperties === 'object' ? keyPaths(node.additionalProperties, [...at, '*']) : []
  return [...new Set([...own, ...any, ...(node.anyOf ?? []).flatMap((branch) => keyPaths(branch, at))])]
}

/** The leaf paths of an object: `start.tower.version`. */
const leafPaths = (value: object, at: string[] = []): string[] =>
  Object.entries(value).flatMap(([key, inner]) => (typeof inner === 'object' ? leafPaths(inner, [...at, key]) : [[...at, key].join('.')]))

/**
 * Every name served beside the library: `/tower.js`'s members, `/design.css`'s custom properties and classes,
 * and what extensions build on: the manifest's key paths, each lane's ctx members, and the core's problem codes, names,
 * adds, badge tones and hooks.
 */
function servedNow(): Record<string, string[]> {
  const served: Record<string, string[]> = {
    '/tower.js': towerMembers(),
    '/design.css': stylesheetNames(designCss()),
    'extension.json': keyPaths(MANIFEST_SCHEMA as SchemaNode),
    ctx: leafPaths(CTX_SINCE),
    core: [
      ...PROBLEM_CODES.map((code) => `problem.${code}`),
      ...RESERVED.map((name) => `reserved.${name}`),
      ...BUNDLED.map((name) => `bundled.${name}`),
      ...ADDS.map((add) => `adds.${add}`),
      ...BADGE_TONES.map((tone) => `tone.${tone}`),
      ...Object.keys(HOOKS).map((name) => `hook.tower/${name}`),
      ...FACT_KINDS.map((kind) => `kind.${kind}`),
    ],
  }
  return Object.fromEntries(Object.entries(served).map(([url, names]) => [url, [...names].sort()]))
}

/** Each name a module of `/lib-ui/` lists, as `<tag> <kind> <name>`. */
const elementNames = (tags: LibUi[string] | undefined): string[] =>
  Object.entries(tags ?? {}).flatMap(([tag, kinds]) => Object.entries(kinds).flatMap(([kind, names]) => Object.keys(names).map((name) => `${tag} ${kind} ${name}`)))

/**
 * `names` without the ones new since `base` that carry the last release's number: a name is an object with a `since`,
 * dropped when `base` has none at its place and its `since` is `RELEASED.tower`, so it is stamped again with
 * `API_STAMP`. That number is the one a name gets when listed before `API_STAMP` went pending; any other is kept, so a
 * stale `base` can at worst re-stamp names of the last release.
 */
const heldIn = <T>(names: T, base: unknown): T =>
  Object.fromEntries(
    Object.entries(names as Record<string, unknown>).flatMap(([key, value]) => {
      const was = (base as Record<string, unknown> | undefined)?.[key]
      if (typeof value !== 'object' || value === null) return [[key, value]]
      if ('since' in value) return was === undefined && value.since === RELEASED.tower ? [] : [[key, value]]
      return [[key, heldIn(value, was)]]
    }),
  ) as T

/** The list as this branch's base on origin/main holds it: a name it lacks is new on the branch, whatever `since` it was first written with. */
function baseList(): Served {
  const git = (...args: string[]) => execFileSync('git', args, { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  try {
    return JSON.parse(git('show', `${git('merge-base', 'HEAD', 'origin/main').trim()}:${path.relative(REPO, LIST)}`))
  } catch (err) {
    throw new Error(`${UPDATE} reads ${path.relative(REPO, LIST)} where this branch leaves origin/main, to tell a new name from a listed one, and git could not: ${(err as Error).message.trim()}. Fetch origin first.`)
  }
}

test('the served modules keep every export renderers may import, until the API major moves', async () => {
  const listed: Served = JSON.parse(readFileSync(LIST, 'utf8'))
  const now = servedNow()
  const major = Number(API_VERSION.split('.')[0])
  const base = process.env.UPDATE_SERVED ? baseList() : listed
  const library = libraryNow(heldIn(listed.library, base.library), API_STAMP)
  const libUi = await libUiNow(heldIn(listed.libUi, base.libUi), API_STAMP)
  const heldBy = (mod: Library[string] | undefined) => ({ ...mod?.values, ...mod?.types })
  const gone = [
    ...Object.entries(listed.served).flatMap(([url, names]) => names.filter((n) => !now[url]?.includes(n)).map((n) => `  ${url}  ${n}`)),
    ...Object.entries(listed.library).flatMap(([url, mod]) => Object.keys(heldBy(mod)).filter((n) => !(n in heldBy(library[url]))).map((n) => `  ${url}  ${n}`)),
    ...Object.entries(listed.libUi).flatMap(([url, tags]) => elementNames(tags).filter((n) => !elementNames(libUi[url]).includes(n)).map((n) => `  ${url}  ${n}`)),
  ]
  if (gone.length && major === listed.major) {
    assert.fail(
      [
        `What the tower serves no longer has what renderers may build on (listed in ${path.relative(process.cwd(), LIST)}):`,
        ...gone,
        'A renderer kept outside this checkout breaks on each. Either keep the name (an alias of what replaces it, marked',
        '@deprecated, will do), or move the major of API_VERSION in src/shared/api.ts and say in the release notes what to',
        `use instead (decision renderer-api-contract). Then \`${UPDATE}\` writes the new list.`,
      ].join('\n'),
    )
  }
  const written = `${JSON.stringify({ major, served: now, library, libUi } satisfies Served, null, 2)}\n`
  if (process.env.UPDATE_SERVED) return writeFileSync(LIST, written)
  assert.equal(readFileSync(LIST, 'utf8'), written, `${path.relative(process.cwd(), LIST)} is stale: what the tower serves changed. Run \`${UPDATE}\` and commit it.`)
})

/** The subject kinds the renderers table has a row for, in its order. */
const TABLE_KINDS = ['card', 'composer', 'conversation', 'floor', 'shown', 'lines', 'said', 'section', 'subsection', 'passage', 'item.*', 'collection', 'shelf', 'limits', 'board']

/** A shipped renderer's regions, from its source's `renderer.json`. */
function regionsAt(dir: string): Region[] {
  const declared = declaredAt(path.join(REPO, dir), 'index.html')
  assert.ok(declared && 'regions' in declared, `${dir}/renderer.json declares nothing: ${declared && 'problem' in declared ? declared.problem : 'no file'}`)
  return declared.regions
}

/** Who the renderers table names, by column: the shipped renderers' declarations from their sources, and the `tower` command's. */
const TABLE_DRAWERS: [string, Region[]][] = [
  ['The tower page (`page`)', regionsAt('renderers/page')],
  ['Tower 3D (`tower3d`)', regionsAt('extensions/tower3d/renderer')],
  ['The Week (`week`)', regionsAt('renderers/week')],
  ['The phone (`phone`)', regionsAt('extensions/phone/renderer')],
  ['The `tower` command (`cli`)', CLI_REGIONS],
]

const REGIONS_DOC = path.join(REPO, 'docs/extending/extensions.md')
const LIBRARY_DOC = path.join(REPO, 'docs/extending/library.md')
const TABLE = /(<!-- regions: [^\n]*-->\n)[\s\S]*?(<!-- \/regions -->)/

/** docs/extending/extensions.md's table of where each renderer draws each subject kind, as their declarations say. */
const regionsTable = (): string => {
  const cell = (regions: Region[], kind: string) =>
    regions
      .filter((r) => r.subject === kind && r.holds.length)
      .map((r) => `\`${r.id}\`${r.description ? `, ${r.description}` : ''}: ${r.holds.join(', ')}`)
      .join('<br>') || 'not drawn'
  return [
    `| Subject | ${TABLE_DRAWERS.map(([name]) => name).join(' | ')} |`,
    `|---|${TABLE_DRAWERS.map(() => '---|').join('')}`,
    ...TABLE_KINDS.map((kind) => `| \`${kind}\` | ${TABLE_DRAWERS.map(([, regions]) => cell(regions, kind)).join(' | ')} |`),
  ].join('\n')
}

test("docs/extending/extensions.md's renderers table is the renderers' declarations", () => {
  const docs = readFileSync(REGIONS_DOC, 'utf8')
  assert.match(docs, TABLE, 'docs/extending/extensions.md has no <!-- regions: … --> … <!-- /regions --> block')
  const written = docs.replace(TABLE, (_, open: string, close: string) => `${open}${regionsTable()}\n${close}`)
  if (process.env.UPDATE_SERVED) return writeFileSync(REGIONS_DOC, written)
  assert.equal(docs, written, `docs/extending/extensions.md's renderers table is stale: a renderer.json or cli.regions changed. Run \`${UPDATE}\` and commit it.`)
})

const ELEMENTS = /(<!-- lib-ui: [^\n]*-->\n)[\s\S]*?(<!-- \/lib-ui -->)/

/** docs/extending/library.md's table of the tower's elements: each tag's attributes, properties, events and states, as its module's `elements` says. */
async function elementsTable(): Promise<string> {
  const cell = (names: Record<string, string>) => Object.entries(names).map(([name, means]) => `\`${name}\`: ${means.replace(/\|/g, '\\|')}`).join('<br>') || 'none'
  const rows = await Promise.all(
    libUiUrls().map(async (url) =>
      Object.entries(await elementsOf(url)).map(([tag, c]) => `| \`<${tag}>\`, \`${url}\` | ${cell(c.attributes)} | ${cell(c.properties)} | ${cell(c.events)} | ${cell(c.states)} |`),
    ),
  )
  return ['| Element | Attributes | Properties | Events | States |', '|---|---|---|---|---|', ...rows.flat()].join('\n')
}

test("docs/extending/library.md's table of the tower's elements is what their modules export", async () => {
  const docs = readFileSync(LIBRARY_DOC, 'utf8')
  assert.match(docs, ELEMENTS, 'docs/extending/library.md has no <!-- lib-ui: … --> … <!-- /lib-ui --> block')
  const table = await elementsTable()
  const written = docs.replace(ELEMENTS, (_, open: string, close: string) => `${open}${table}\n${close}`)
  if (process.env.UPDATE_SERVED) return writeFileSync(LIBRARY_DOC, written)
  assert.equal(docs, written, `docs/extending/library.md's elements table is stale: an element's contract changed. Run \`${UPDATE}\` and commit it.`)
})

/** `docs` with what stands between `<!-- <name>: … -->` and `<!-- /<name> -->` replaced by `table`. */
const withTable = (docs: string, name: string, table: string): string => {
  const block = new RegExp(String.raw`(<!-- ${name}: [^\n]*-->\n)[\s\S]*?(<!-- /${name} -->)`)
  assert.match(docs, block, `the docs have no <!-- ${name}: … --> … <!-- /${name} --> block`)
  return docs.replace(block, (_, open: string, close: string) => `${open}${table}\n${close}`)
}

/** Each custom property a block of `/design.css` sets, by name. */
const setIn = (css: string, from: string) => {
  const at = css.indexOf(`${from} {`)
  return new Map([...css.slice(at, css.indexOf('\n}', at)).matchAll(/--([\w-]+): ([^;]*);/g)].map((m) => [m[1]!, m[2]!]))
}

test("docs/extending/library.md's tables of the design tokens hold every one /design.css sets, with its words and value", () => {
  const css = designCss()
  const [light, dark] = [setIn(css, ':root'), setIn(css, ":root[data-scheme='dark']")]
  const worded = [...PALETTE_WORDS, ...SCALE_WORDS, ...CHARACTER_WORDS].flatMap((w) => w.tokens)
  assert.deepEqual([...worded].sort(), [...light.keys()].sort(), 'src/shared/design-words.ts names each token of /design.css once')
  const tokens = (w: TokenWords) => w.tokens.map((t) => `\`--${t}\``).join(', ')
  /** Their values in order, said once where every one is the same. */
  const values = (w: TokenWords, set: Map<string, string>) => {
    const each = w.tokens.map((t) => `\`${set.get(t)}\``)
    return (new Set(each).size === 1 ? each.slice(0, 1) : each).join(', ')
  }
  const table = (words: TokenWords[], value: string) => [`| Token | What it sets | ${value} |`, '|---|---|---|', ...words.map((w) => `| ${tokens(w)} | ${w.sets} | ${values(w, light)} |`)].join('\n')
  const palette = ['| Token | What it sets | Light | Dark |', '|---|---|---|---|', ...PALETTE_WORDS.map((w) => `| ${tokens(w)} | ${w.sets} | ${values(w, light)} | ${values(w, dark)} |`)].join('\n')
  const docs = readFileSync(LIBRARY_DOC, 'utf8')
  const written = withTable(withTable(withTable(docs, 'palette', palette), 'scales', table(SCALE_WORDS, 'Value')), 'character', table(CHARACTER_WORDS, 'Default'))
  if (process.env.UPDATE_SERVED) return writeFileSync(LIBRARY_DOC, written)
  assert.equal(docs, written, `docs/extending/library.md's token tables are stale: /design.css changed. Run \`${UPDATE}\` and commit it.`)
})

const NAMES_DOC = path.join(REPO, 'docs/extending/library-names.md')

test('docs/extending/library-names.md lists every library name, its module and its line', () => {
  const names = libraryNames()
  assert.deepEqual(names.filter((n) => !n.line).map((n) => `${n.name} (${n.url})`), [], 'these say nothing of themselves: write a JSDoc over each declaration, its first sentence the line')
  const pointing = names.filter((n) => /\bsrc\/|\w\.ts\b|^`\w+`: /.test(n.line!)).map((n) => `${n.name} (${n.url}): ${n.line}`)
  assert.deepEqual(pointing, [], 'these name a source file an author does not have, or open on one member: name the library module, and say what the whole is first')
  const docs = readFileSync(NAMES_DOC, 'utf8')
  const written = withTable(docs, 'names', ['| Name | Module | What it is |', '|---|---|---|', ...names.map((n) => `| \`${n.name}\` | \`${n.url}\` | ${n.line!.replaceAll('|', '\\|')} |`)].join('\n'))
  if (process.env.UPDATE_SERVED) return writeFileSync(NAMES_DOC, written)
  assert.equal(docs, written, `docs/extending/library-names.md is stale: a library name or its JSDoc changed. Run \`${UPDATE}\` and commit it.`)
})

test("a bundled client's imports of the library, /tower.js and an extension's client stay those URLs, in the checkout or out of it", async () => {
  const source = [
    "import { esc } from '/lib/words.js'",
    "import { other } from '/x/other/o.js'",
    "import { own } from './own.ts'",
    "export const run = () => [esc, other, own, window.tower]",
    "import '/tower.js'",
  ].join('\n')
  const outside = mkdtempSync(path.join(os.tmpdir(), 'client-'))
  const inside = mkdtempSync(path.join(REPO, 'test', '.client-'))
  try {
    const texts = []
    for (const dir of [outside, inside]) {
      writeFileSync(path.join(dir, 'own.ts'), 'export const own = 1\n')
      writeFileSync(path.join(dir, 'client.ts'), source)
      texts.push(await clientModule(path.join(dir, 'client.ts')))
    }
    for (const text of texts) {
      for (const url of ['/lib/words.js', '/x/other/o.js', '/tower.js']) assert.match(text, new RegExp(`from "${url.replace(/\./g, '\\.')}"|import "${url.replace(/\./g, '\\.')}"`), url)
      assert.doesNotMatch(text, /src\/lib/)
      assert.match(text, /own = 1/)
    }
  } finally {
    rmSync(outside, { recursive: true })
    rmSync(inside, { recursive: true })
  }
})

test("a page module's static imports are what its page preloads, its dynamic imports of any shape left to run", async () => {
  const source = [
    "import { greet } from './static.js'",
    "import '/lib/words.js'",
    "export { b } from '../shared/b.js'",
    "export * from './all.js'",
    "const part = 'hello'",
    "await import(`./parts/${part}.js`)",
    "await import(`./${part}`)",
    "await import('./literal.js')",
    "console.log(import.meta.url, \"import './in-a-string.js'\")",
    "// import './in-a-comment.js'",
  ].join('\n')
  assert.deepEqual(await staticImports('/r/page/main.js', source), ['/r/page/static.js', '/lib/words.js', '/r/shared/b.js', '/r/page/all.js'])
})
