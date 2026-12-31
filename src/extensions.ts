/**
 * The extension folders the tower finds: the bundled ones in the checkout's `extensions/<id>/`, then the ones the
 * config names by `path`. Each is read as it is now, its manifest and its contract, to be resolved (`src/bridge/extensions.ts`).
 */
import { buildSync } from 'esbuild'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync, type Dirent } from 'node:fs'
import path from 'node:path'
import { contributedRenderers, previewOf, resolve, type ClientRead, type Found } from './bridge/extensions.ts'
import type { ContributedItems } from './bridge/stores.ts'
import { fileBelow, type Contributed } from './renderers.ts'
import { API_VERSION } from './shared/api.ts'
import { BUNDLED, OFF_UNTIL_ON, type ExtensionPreview } from './shared/extensions.ts'
import type { Config, ExtensionConfig } from './shared/model.ts'
import { escapeOf, escapesIn, escapeWords } from './inside.ts'
import { skillsIn } from './skills.ts'
import { readStamps } from './shared/versions.ts'

/** Where the bundled extensions live: one folder each, named by its id. */
export const BUNDLED_DIR = path.join(import.meta.dirname, '..', 'extensions')

/** Whether `dir` is a bundled extension's: what ships built there, `npm run build` builds in this checkout. */
export const isBundledDir = (dir: string): boolean => dir.startsWith(BUNDLED_DIR + path.sep)

export const MANIFEST_FILE = 'extension.json'

export const CONTRACT_FILE = 'contract.json'
/** The stored shapes' schemas `tower extensions freeze` writes beside the contract, apart from it so an older tower reads the contract as before. */
export const SHAPES_FILE = 'contract.schemas.json'

/** What makes a folder a Claude plugin. */
const CLAUDE_PLUGIN_FILE = path.join('.claude-plugin', 'plugin.json')

const fileIn = (dir: string, name: string): string | undefined => {
  const file = path.join(dir, name)
  return existsSync(file) ? readFileSync(file, 'utf8') : undefined
}

/** A module of a client folder, served as JavaScript: a `.ts` source is served bundled, at its name with `.js`. */
const MODULE_FILE = /^(?!.*\.d\.ts$).*\.(js|ts)$/

/** The path a client source is served at below `/x/<cap>/`. */
export const servedAs = (file: string) => file.replace(/\.ts$/, '.js')

/** The names a module exports, and what it imports below `/x/` (static, and dynamic by a literal), read without running it. */
const shapeOf = (file: string): { exports: string[]; imports: string[] } => {
  const output = Object.values(buildSync({ entryPoints: [file], format: 'esm', write: false, metafile: true, logLevel: 'silent' }).metafile.outputs)[0]
  return { exports: output.exports, imports: [...new Set(output.imports.map((i) => i.path).filter((spec) => spec.startsWith('/x/')))] }
}

/** Every module of the client folder `dir`, by the path it is served at; a `.js` beside a `.ts` of the same name is the one served. */
const clientModules = (dir: string): Map<string, string> =>
  new Map(
    readdirSync(dir, { recursive: true, encoding: 'utf8' })
      .filter((file) => MODULE_FILE.test(file))
      .sort((a, b) => (a.endsWith('.js') ? 1 : 0) - (b.endsWith('.js') ? 1 : 0))
      .map((file) => [servedAs(file.split(path.sep).join('/')), path.join(dir, file)]),
  )

/** The SVG files of the client folder `dir`, by their paths below it. */
const clientSvgs = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.svg'))
    .map((file) => file.split(path.sep).join('/'))

/** What a client folder exports and imports from other extensions, module by module, why a module that doesn't parse can't be read, and its SVGs. */
const clientRead = (dir: string): ClientRead => {
  const read: ClientRead = { exports: {}, imports: {}, unreadable: {}, svgs: clientSvgs(dir) }
  for (const [module, file] of clientModules(dir)) {
    try {
      const shape = shapeOf(file)
      read.exports[module] = shape.exports
      if (shape.imports.length) read.imports[module] = shape.imports
    } catch (err) {
      read.unreadable[module] = (err as Error).message.split('\n')[0]
    }
  }
  return read
}

/** A manifest's keys, only peeked at here: one that isn't JSON has none, and the read of the manifest says why it is refused. */
const peeked = (text: string | undefined): { client?: unknown; items?: unknown; skills?: unknown; renderers?: unknown; themes?: unknown; runtimes?: { claude?: { plugins?: unknown } } } => {
  try {
    return text === undefined ? {} : (JSON.parse(text) ?? {})
  } catch {
    return {}
  }
}

/** The client folder a manifest names, inside `dir`, when it names one there. */
const clientDir = (dir: string, text: string | undefined): string | undefined => folderIn(dir, peeked(text).client)

/** A folder inside `dir` the manifest names, when it is one there. */
const folderIn = (dir: string, rel: unknown): string | undefined => {
  if (typeof rel !== 'string') return undefined
  const full = path.resolve(dir, rel)
  return full.startsWith(path.resolve(dir) + path.sep) && statSync(full, { throwIfNoEntry: false })?.isDirectory() ? full : undefined
}

/** The files of each items folder the manifest names that exists, dot files aside, in id order: read in place, never written. */
const itemsRead = (dir: string, text: string | undefined): ContributedItems | undefined => {
  const { items } = peeked(text)
  if (typeof items !== 'object' || items === null) return undefined
  return Object.fromEntries(
    Object.entries(items).flatMap(([collection, rel]) => {
      const folder = folderIn(dir, rel)
      if (!folder) return []
      const files = readdirSync(folder, { withFileTypes: true })
        .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
        .map((entry) => entry.name)
        .sort()
        .map((id) => {
          const stat = statSync(path.join(folder, id))
          return { id, size: stat.size, modifiedAt: Math.floor(stat.mtimeMs) }
        })
      return [[collection, { dir: folder, within: dir, items: files }]]
    }),
  )
}

/** What the Claude plugin a manifest names lacks, when it lacks anything: the folder, or the file that makes it a plugin. */
const claudePluginLack = (dir: string, text: string | undefined): Found['claudePluginLack'] => {
  const plugin = peeked(text).runtimes?.claude?.plugins
  if (typeof plugin !== 'string') return undefined
  if (!statSync(path.join(dir, plugin), { throwIfNoEntry: false })?.isDirectory()) return 'folder'
  return existsSync(path.join(dir, plugin, CLAUDE_PLUGIN_FILE)) ? undefined : 'plugin.json'
}

/** Why the skills folder a manifest names, or a folder in it, gives no skill; nothing when it names none. */
const skillInfo = (dir: string, text: string | undefined) => {
  const { skills } = peeked(text)
  return typeof skills === 'string' ? skillsIn(path.join(dir, skills)) : { skills: [], lacks: [] }
}

/** Each path a manifest names inside its folder, by the key that names it: what the tower serves, reads or hands a runtime from there. */
const declaredPaths = (text: string | undefined): [string, unknown][] => {
  const { client, skills, items, renderers, themes, runtimes } = peeked(text)
  const entries = (value: unknown): [string, unknown][] => (typeof value === 'object' && value !== null ? Object.entries(value) : [])
  return [
    ['client', client],
    ['skills', skills],
    ['runtimes.claude.plugins', runtimes?.claude?.plugins],
    ...entries(items).map(([collection, rel]): [string, unknown] => [`items.${collection}`, rel]),
    ...entries(renderers).map(([name, r]): [string, unknown] => [`renderers.${name}.root`, (r as { root?: unknown } | null)?.root]),
    ...entries(themes).flatMap(([renderer, named]) => entries(named).map(([name, t]): [string, unknown] => [`themes.${renderer}.${name}.file`, (t as { file?: unknown } | null)?.file])),
  ]
}

/** Each link by which a path the manifest names leaves `dir`, in words, with the key naming that path. */
const escapesOf = (dir: string, text: string | undefined): NonNullable<Found['escapes']> =>
  declaredPaths(text).flatMap(([key, rel]) => {
    if (typeof rel !== 'string') return []
    const full = path.resolve(dir, rel)
    if (full !== path.resolve(dir) && !full.startsWith(path.resolve(dir) + path.sep)) return []
    return escapesIn(dir, full).map((escape) => ({ key, message: escapeWords(escape, dir) }))
  })

/** The manifest and contract files of `dir` that a link takes outside it, in words: neither is read then. */
const ownEscapes = (dir: string): NonNullable<Found['escapes']> =>
  [MANIFEST_FILE, CONTRACT_FILE, SHAPES_FILE].flatMap((name) => {
    const escape = escapeOf(dir, path.join(dir, name))
    return escape ? [{ key: name, message: escapeWords(escape, dir) }] : []
  })

/**
 * A folder as found: its manifest, its contract, its client modules' exports, its skills and its Claude plugin, as they
 * are now. A folder a link leads out of is found with only its escapes: nothing outside it is read.
 */
export const foundIn = (id: string, bundled: boolean, dir: string): Found => {
  const own = ownEscapes(dir)
  if (own.length) return { id, bundled, dir, escapes: own }
  const manifest = fileIn(dir, MANIFEST_FILE)
  const text = manifest === undefined ? undefined : readStamps(manifest)
  const escapes = escapesOf(dir, text)
  if (escapes.length) return { id, bundled, dir, text, escapes }
  const contract = fileIn(dir, CONTRACT_FILE)
  const shapes = fileIn(dir, SHAPES_FILE)
  const client = clientDir(dir, text)
  const lack = claudePluginLack(dir, text)
  const { lacks, skills } = skillInfo(dir, text)
  const items = itemsRead(dir, text)
  return { id, bundled, dir, text, ...(contract !== undefined && { contract }), ...(shapes !== undefined && { shapes }), ...(client && { client: clientRead(client) }), ...(lack && { claudePluginLack: lack }), ...(skills.length && { skills: skills.map((s) => s.name) }), ...(lacks.length && { skillLacks: lacks }), ...(items && { items }) }
}

/** The client folder of the bundled extension that provides `cap`, when one does and has a client folder. */
export const bundledClient = (cap: string): string | undefined => {
  if (!(BUNDLED as readonly string[]).includes(cap)) return undefined
  const dir = path.join(BUNDLED_DIR, cap)
  return clientDir(dir, fileIn(dir, MANIFEST_FILE))
}

/** The source a client folder serves at `file`: that file, or for a `.js` it lacks, the `.ts` of the same name, served bundled. */
export const clientSource = (dir: string, file: string): string | undefined =>
  [file, ...(file.endsWith('.js') ? [file.replace(/\.js$/, '.ts')] : [])]
    .map((name) => fileBelow(dir, name))
    .find((full) => full !== undefined && statSync(full, { throwIfNoEntry: false })?.isFile())

/** A bundled extension's folder as found, marked when it ships off. */
const bundledIn = (id: string, dir: string): Found => ({ ...foundIn(id, true, dir), ...((OFF_UNTIL_ON as readonly string[]).includes(id) && { offUntilOn: true as const }) })

/** The bundled extensions, by folder; none while the checkout has no `extensions/`. */
const bundled = (root: string): Found[] =>
  existsSync(root)
    ? readdirSync(root, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => bundledIn(entry.name, path.join(root, entry.name)))
    : []

/** Every extension folder: the bundled ones in `root`, then each the config adds; a config entry with a bundled id overrides that one. */
export const discover = (config: Config, root = BUNDLED_DIR): Found[] => {
  const found = bundled(root)
  const added = Object.entries(config.extensions ?? {})
    .filter(([id]) => !found.some((f) => f.id === id))
    .map(([id, entry]) => configuredIn(id, entry))
  return [...found, ...added]
}

/** The folder a config entry adds by `path`, as found; an entry without an absolute path finds none. */
const configuredIn = (id: string, entry: ExtensionConfig | undefined): Found => {
  const dir = entry?.path
  return typeof dir === 'string' && path.isAbsolute(dir) ? foundIn(id, false, dir) : { id, bundled: false }
}

/** An extension the config doesn't hold yet, or a new folder for one it does: its id, its folder and the rest of its entry. */
type Candidate = { id: string; path: string; entry: Omit<ExtensionConfig, 'path'> }

/**
 * What the config would make of `candidate` added to it, read from disk and resolved as a reconcile would, with
 * nothing started: what `GET /extensions/preview` answers. Its entry is laid over the one the id has now, so a new
 * folder for an extension keeps its `off` and `settings` unless the candidate sets them.
 */
export const previewIn = (config: Config, { id, path: dir, entry }: Candidate): ExtensionPreview => {
  const withIt = withEntry(config, id, { ...config.extensions?.[id], ...entry, path: dir })
  return previewOf(resolve(discover(config), config, API_VERSION), resolve(discover(withIt), withIt, API_VERSION), id)
}

/**
 * What the config would make of the extension `id` turned off or on, with nothing started: what `GET
 * /extensions/preview/toggle` answers. Its folders are read once, since `off` moves none. Undefined for an id no
 * extension folder has.
 */
export const previewToggleIn = (config: Config, { id, off }: { id: string; off: boolean }): ExtensionPreview | undefined => {
  const found = discover(config)
  if (!found.some((f) => f.id === id)) return undefined
  return previewOf(resolve(found, config, API_VERSION), resolve(found, withEntry(config, id, { ...config.extensions?.[id], off }), API_VERSION), id)
}

/** The config with `entry` as the extension `id`'s entry. */
const withEntry = (config: Config, id: string, entry: ExtensionConfig): Config => ({ ...config, extensions: { ...config.extensions, [id]: entry } })

/** The renderers the extensions the config would accept contribute, as a process with no running tower reads them. */
export const contributedIn = (config: Config): Contributed => contributedRenderers(resolve(discover(config), config, API_VERSION).accepted.values())

/** What reading an entry below a stamped folder can meet: an error with a code, such as a link to itself or no access. */
const codeOf = (err: unknown): string => {
  const code = (err as NodeJS.ErrnoException).code
  if (typeof code !== 'string') throw err
  return code
}

/** A folder's entries, or the code of the error listing it met: a folder gone while it is read, as a `git pull` does, has none. */
const entriesOf = (dir: string): Dirent[] | string => {
  try {
    return readdirSync(dir, { withFileTypes: true })
  } catch (err) {
    const code = codeOf(err)
    return code === 'ENOENT' ? [] : code
  }
}

/** A file's size and modification time, or the code of the error reading them met; nothing for a link to nothing. */
const fileState = (file: string): string | undefined => {
  try {
    const stat = statSync(file, { throwIfNoEntry: false })
    return stat && `${stat.size}\0${stat.mtimeMs}`
  } catch (err) {
    return codeOf(err)
  }
}

/** What a folder gone from disk is stamped as. */
const GONE = 'gone'

/**
 * A digest of the files below `dir` as they are now, dot files and `node_modules` aside: each file's path, size and
 * modification time, so a file added, removed, renamed or rewritten changes it. A link to nothing is no file, a
 * folder removed while it is read, as a `git pull` does, is no folder, and an entry that can't be read (a link to
 * itself, no access) is stamped by its error's code: one broken entry never fails the read.
 */
export const folderStamp = (dir: string): string => {
  if (!existsSync(dir)) return GONE
  const hash = createHash('sha256')
  const walk = (at: string) => {
    const listed = entriesOf(at)
    if (typeof listed === 'string') return void hash.update(`${path.relative(dir, at)}/\0${listed}\n`)
    const entries = listed.filter((entry) => !entry.name.startsWith('.') && entry.name !== 'node_modules').sort((a, b) => (a.name < b.name ? -1 : 1))
    for (const entry of entries) {
      const full = path.join(at, entry.name)
      if (entry.isDirectory()) walk(full)
      else {
        const state = fileState(full)
        if (state !== undefined) hash.update(`${path.relative(dir, full)}\0${state}\n`)
      }
    }
  }
  walk(dir)
  return hash.digest('hex').slice(0, 16)
}
