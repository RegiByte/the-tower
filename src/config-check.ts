/**
 * The config checked the way the tower reads it, each problem at its key path (`projects.my-app.shelf[0]`): what
 * `tower config check` prints and `tower doctor` sums up. It changes nothing. A `fail` is a value the tower can't take;
 * a `warn` is a key the tower doesn't know, which it ignores, often a misspelled one. Every key is documented in
 * `docs/config.md`.
 */
import { existsSync, statSync } from 'node:fs'
import path from 'node:path'
import { contributedRenderers, heldLine, heldRenderers, offeredThemes, guidanceOf, manifestOf, parseSettings, resolve, type Found, type HeldRenderer, type OfferedTheme, type Resolved } from './bridge/extensions.ts'
import { zodOf } from './shared/json-schema.ts'
import { discover } from './extensions.ts'
import { API_VERSION } from './shared/api.ts'
import { declaredOf, defaultRenderer, layoutProblems, layoutReachOf, renderersOf, themedAs, themesOf, unrooted } from './renderers.ts'
import type { Layout } from './shared/regions.ts'
import { GuidanceConfig, type ViewDecl } from './shared/extensions.ts'
import { SHELF_KINDS, shelfProblem } from './shelf.ts'
import {
  BRIEF_KEYS,
  CAPABILITY_KEYS,
  callsignsOf,
  COLLECTION_KEYS,
  commandNames,
  CONFIG_KEYS,
  ConfigError,
  configuredUser,
  EDITOR_KEYS,
  editorArgv,
  EXTENSION_KEYS,
  FLOOR_EXTENSION_KEYS,
  HIRING_KEYS,
  projectCollections,
  PROJECT_KEYS,
  PROJECT_RUNTIME_KEYS,
  RUNTIME_KEYS,
  RUNTIMES,
  isRuntime,
  RENDERER_KEYS,
  RETENTION_KEYS,
  towerHosts,
  openWithOf,
  towerPort,
  TOWER_WIDE,
  USER_KEYS,
  WORKTREES_KEYS,
  type Config,
  type EditorAction,
  type Project,
  type Renderer,
  type ShelfEntry,
} from './shared/model.ts'
import { keysProblems } from './shared/keymap.ts'
import { isObject, probesGone, readConfig, validArgv } from './system.ts'
import { movedKeys, movedLine } from './moved-keys.ts'

export type ConfigProblem = { level: 'fail' | 'warn'; key: string; problem: string }

/** Where every key of the config is documented, in the tower's checkout. */
export const CONFIG_DOCS = path.join(import.meta.dirname, '..', 'docs', 'config.md')


const EDITOR_VALUES: Record<EditorAction, Record<string, string>> = { window: { dir: '.' }, open: { path: '.' }, goto: { path: '.', line: '1' } }

const isDirectory = (dir: string): boolean => existsSync(dir) && statSync(dir).isDirectory()

const fail = (key: string, problem: string): ConfigProblem => ({ level: 'fail', key, problem })
const warn = (key: string, problem: string): ConfigProblem => ({ level: 'warn', key, problem })

/** A validator of the tower's own, run as the tower runs it: the config error it throws is the problem. */
const checked = (key: string, check: () => unknown): ConfigProblem[] => {
  try {
    check()
    return []
  } catch (err) {
    if (!(err instanceof ConfigError)) throw err
    return [fail(key, err.message)]
  }
}

const unknownKeys = (at: string, value: Record<string, unknown>, known: readonly string[]): ConfigProblem[] =>
  Object.keys(value)
    .filter((key) => !known.includes(key))
    .map((key) => ({ level: 'warn', key: `${at}${key}`, problem: `the tower reads no "${key}" here: known keys are ${known.join(', ')}` }))

/** The unknown keys of the object at `at`, when it is one. */
const unknownKeysAt = (at: string, value: unknown, known: readonly string[]): ConfigProblem[] => (isObject(value) ? unknownKeys(`${at}.`, value, known) : [])

/** The unknown keys of each object in a set of them by name, such as `renderers.<name>`. */
const unknownKeysEach = (at: string, value: unknown, known: readonly string[]): ConfigProblem[] =>
  isObject(value) ? Object.entries(value).flatMap(([name, each]) => unknownKeysAt(`${at}.${name}`, each, known)) : []

/** A shelf entry reads its `label`, its kind's key and, for `md`, its `order`. */
const shelfKeys = (entry: Record<string, unknown>): string[] => ['label', ...SHELF_KINDS.filter((kind) => kind in entry), ...('md' in entry ? ['order'] : [])]

/** An object of whole numbers, each of its `keys`. */
const counts = (at: string, value: unknown, keys: readonly string[]): ConfigProblem[] =>
  value === undefined
    ? []
    : !isObject(value)
      ? [fail(at, 'takes an object')]
      : [
          ...unknownKeys(`${at}.`, value, keys),
          ...keys.filter((key) => value[key] !== undefined && !(Number.isInteger(value[key]) && (value[key] as number) >= 0)).map((key) => fail(`${at}.${key}`, `${JSON.stringify(value[key])} is no whole number of 0 or more`)),
        ]

const contextProblems = (at: string, value: unknown): ConfigProblem[] => {
  const problems = counts(at, value, ['budget'])
  if (isObject(value) && typeof value.budget === 'number' && Number.isInteger(value.budget) && value.budget > 100)
    problems.push(fail(`${at}.budget`, 'takes a percentage from 0 to 100'))
  return problems
}

/** Only an archive has a screen part to trim, so `screenDays` needs `days`. */
const retentionProblems = (at: string, value: unknown): ConfigProblem[] => {
  const problems = counts(at, value, RETENTION_KEYS)
  if (isObject(value) && value.screenDays !== undefined && value.days === undefined)
    problems.push(fail(`${at}.screenDays`, 'trims the screen recordings of archived logs only: set retention.days too, or remove it'))
  return problems
}

/** A set of collections by id, each with the `label` it is shown by and an optional `description`, `palette` and `order`. */
const collections = (at: string, value: unknown): ConfigProblem[] => {
  if (value === undefined) return []
  if (!isObject(value)) return [fail(at, 'takes an object of collections by id, such as { "drafts": { "label": "Drafts" } }')]
  return Object.entries(value).flatMap(([id, collection]) => {
    if (!isObject(collection)) return [fail(`${at}.${id}`, `takes an object with a "label", not ${JSON.stringify(collection)}`)]
    return [
      ...unknownKeys(`${at}.${id}.`, collection, COLLECTION_KEYS),
      ...(typeof collection.label === 'string' && collection.label ? [] : [fail(`${at}.${id}.label`, 'takes the name the collection is shown by')]),
      ...(collection.description === undefined || typeof collection.description === 'string' ? [] : [fail(`${at}.${id}.description`, 'takes a sentence or two of text')]),
      ...(collection.palette === undefined || typeof collection.palette === 'boolean' ? [] : [fail(`${at}.${id}.palette`, 'takes true or false')]),
      ...(collection.order === undefined || typeof collection.order === 'number' ? [] : [fail(`${at}.${id}.order`, 'takes a number')]),
    ]
  })
}

const worktrees = (at: string, value: unknown): ConfigProblem[] => {
  if (value === undefined) return []
  if (!isObject(value)) return [fail(at, 'takes an object: branchPrefix, links, cutByDefault')]
  return [
    ...unknownKeys(`${at}.`, value, WORKTREES_KEYS),
    ...(value.branchPrefix === undefined || typeof value.branchPrefix === 'string' ? [] : [fail(`${at}.branchPrefix`, 'takes a string')]),
    ...(value.links === undefined || (isObject(value.links) && Object.values(value.links).every((v) => typeof v === 'string')) ? [] : [fail(`${at}.links`, 'takes an object of paths: a path inside each worktree → its source')]),
    ...(value.cutByDefault === undefined || typeof value.cutByDefault === 'boolean' ? [] : [fail(`${at}.cutByDefault`, 'takes true or false')]),
  ]
}

const directories = (at: string, dirs: unknown, what: string): ConfigProblem[] => {
  if (dirs === undefined) return []
  if (!Array.isArray(dirs)) return [fail(at, `takes a list of ${what}`)]
  return dirs.flatMap((dir, i) => (typeof dir === 'string' && path.isAbsolute(dir) && isDirectory(dir) ? [] : [fail(`${at}[${i}]`, `${JSON.stringify(dir)} is no absolute path of a directory`)]))
}

/** The extensions as the tower finds and resolves them, to check their settings against their manifests. */
type Extensions = { found: Found[]; resolved: Resolved }

/**
 * The options a renderer's layout in the config gives each view, parsed by the options schema of the view's manifest:
 * a view no extension that would start declares is a warning, and one that takes no options fails.
 */
const layoutOptionProblems = (renderer: string, layout: Layout, resolved: Resolved): ConfigProblem[] => {
  const views = new Map<string, ViewDecl>([...resolved.accepted.values()].flatMap(({ provides, manifest }) => Object.entries(manifest.views ?? {}).map(([name, v]) => [`${provides}/${name}`, v] as const)))
  return Object.entries(layout).flatMap(([region, { options = {} }]) =>
    Object.entries(options).flatMap(([id, given]): ConfigProblem[] => {
      const at = `renderers.${renderer}.layout.${region}.options.${id}`
      const view = views.get(id)
      if (!view) return id.startsWith('tower/') ? [] : [{ level: 'warn', key: at, problem: `no extension that would start declares a view ${id}` }]
      if (!view.options) return [fail(at, `${id} takes no options`)]
      const schema = zodOf(view.options)
      if (typeof schema === 'string') return []
      const parsed = parseSettings(schema, given, at)
      return parsed.ok ? [] : parsed.problems.map((p) => fail(p.path, p.message))
    }),
  )
}

/** The commands and views of the extensions that would start, by the ids `keys` binds them by: `<cap>/<name>`. */
const addedIds = (resolved: Resolved): string[] =>
  [...resolved.accepted.values()].flatMap(({ provides, manifest }) => [...Object.keys(manifest.commands ?? {}), ...Object.keys(manifest.views ?? {})].map((name) => `${provides}/${name}`))

/** Settings parsed by the settings schema of the manifest `found` holds, each problem at its key path below `at`. */
const settingsProblems = (at: string, found: Found | undefined, settings: unknown): ConfigProblem[] => {
  const manifest = found && manifestOf(found)
  if (!manifest) return []
  if (!manifest.settings) return [fail(at, `${manifest.id} takes no settings`)]
  const schema = zodOf(manifest.settings)
  if (typeof schema === 'string') return []
  const parsed = parseSettings(schema, settings, at)
  return parsed.ok ? [] : parsed.problems.map((p) => fail(p.path, p.message))
}

/** An extension's guidance in the config: its shape, and a brief to list it by, its manifest's or its own. */
const guidanceProblems = (at: string, found: Found | undefined, guidance: unknown): ConfigProblem[] => {
  const parsed = GuidanceConfig.safeParse(guidance)
  if (!parsed.success) return parsed.error.issues.map((i) => fail([at, ...i.path].join('.'), i.message))
  const guided = guidanceOf(found && manifestOf(found)?.guidance, parsed.data)
  return typeof guided === 'string' ? [fail(at, guided)] : []
}

/** A bundled extension's folder is the checkout's; a new one's is the absolute `path` holding its extension.json. */
const folderProblems = (at: string, found: Found, dir: unknown): ConfigProblem[] => {
  if (found.bundled) return dir === undefined ? [] : [{ level: 'warn', key: `${at}.path`, problem: `${found.id} is bundled, in the checkout, and runs from there: delete ${at}.path, which only a new extension reads` }]
  if (dir === undefined) return [fail(at, `${found.id} is no bundled extension: a new one takes path, the absolute folder holding its extension.json`)]
  if (typeof dir !== 'string' || !path.isAbsolute(dir) || !isDirectory(dir)) return [fail(`${at}.path`, `${JSON.stringify(dir)} is no absolute path of a directory: a new extension takes the folder holding its extension.json`)]
  return found.text === undefined ? [fail(`${at}.path`, `${dir} holds no extension.json`)] : []
}

/** A collection the config declares that an accepted extension keeps tower-wide: the two would name one id twice. */
const towerClashes = (config: Config, { resolved }: Extensions): ConfigProblem[] => {
  const wide = new Map([...resolved.accepted.values()].flatMap((a) => Object.entries(a.manifest.collections ?? {}).flatMap(([id, c]) => (c.scope === 'system' ? [[id, a.provides] as const] : []))))
  const declared = [
    ...Object.keys(isObject(config.collections) ? config.collections : {}).map((id) => ({ id, at: `collections.${id}` })),
    ...Object.entries(isObject(config.projects) ? config.projects : {}).flatMap(([p, project]) =>
      Object.keys(isObject(project) && isObject(project.collections) ? project.collections : {}).map((id) => ({ id, at: `projects.${p}.collections.${id}` })),
    ),
  ]
  return declared.flatMap(({ id, at }) => (wide.has(id) ? [fail(at, `"${id}" is ${wide.get(id)}'s tower-wide collection, kept for every floor alike: drop this one`)] : []))
}

/** The system's extensions by id: a new one's folder, and each one's settings by its manifest. */
const extensionEntries = (config: Config, { found }: Extensions): ConfigProblem[] => {
  if (config.extensions === undefined) return []
  if (!isObject(config.extensions)) return [fail('extensions', 'takes an object of extensions by id, such as { "roles": { "path": "/an/absolute/folder" } }')]
  return Object.entries(config.extensions).flatMap(([id, entry]) => {
    const at = `extensions.${id}`
    if (!isObject(entry)) return [fail(at, `takes an object: path, off, settings and guidance, not ${JSON.stringify(entry)}`)]
    const one = found.find((f) => f.id === id)!
    return [
      ...unknownKeys(`${at}.`, entry, EXTENSION_KEYS),
      ...folderProblems(at, one, entry.path),
      ...(entry.off === undefined || typeof entry.off === 'boolean' ? [] : [fail(`${at}.off`, 'takes true or false')]),
      ...(entry.settings === undefined ? [] : isObject(entry.settings) ? settingsProblems(`${at}.settings`, one, entry.settings) : [fail(`${at}.settings`, 'takes an object')]),
      ...(entry.guidance === undefined ? [] : guidanceProblems(`${at}.guidance`, one, entry.guidance)),
    ]
  })
}

/** A floor's extension settings, merged over the system's and parsed by the manifest's schema, and its capabilities turned off. */
const floorExtensions = (config: Config, at: string, project: Project, { found, resolved }: Extensions): ConfigProblem[] => {
  const settings =
    project.extensions === undefined
      ? []
      : !isObject(project.extensions)
        ? [fail(`${at}.extensions`, 'takes an object of extensions by id, each with its settings on this floor')]
        : Object.entries(project.extensions).flatMap(([id, entry]) => {
            const key = `${at}.extensions.${id}`
            if (!isObject(entry)) return [fail(key, 'takes an object: settings')]
            const provider = resolved.accepted.has(id)
              ? []
              : [{ level: 'warn' as const, key, problem: `${id} provides no capability the tower runs: its settings here are read by no one` }]
            const merged = isObject(entry.settings) ? { ...config.extensions?.[id]?.settings, ...entry.settings } : undefined
            return [
              ...unknownKeys(`${key}.`, entry, FLOOR_EXTENSION_KEYS),
              ...provider,
              ...(entry.settings === undefined ? [] : merged ? settingsProblems(`${key}.settings`, found.find((f) => f.id === id), merged) : [fail(`${key}.settings`, 'takes an object')]),
            ]
          })
  const capabilities =
    project.capabilities === undefined
      ? []
      : !isObject(project.capabilities)
        ? [fail(`${at}.capabilities`, 'takes an object of capabilities by name, such as { "github": { "off": true } }')]
        : Object.entries(project.capabilities).flatMap(([cap, entry]) => {
            const key = `${at}.capabilities.${cap}`
            if (cap === 'tower') return [fail(key, 'the core is the capability tower, and is never off')]
            if (!isObject(entry)) return [fail(key, 'takes an object: off')]
            return [...unknownKeys(`${key}.`, entry, CAPABILITY_KEYS), ...(entry.off === undefined || typeof entry.off === 'boolean' ? [] : [fail(`${key}.off`, 'takes true or false')])]
          })
  return [...settings, ...capabilities]
}

/**
 * The `runtimes` object at `at`: each entry a runtime the tower knows and an object of `known` keys, checked further
 * by `each`.
 */
const runtimesIn = (at: string, value: unknown, known: readonly string[], each: (key: string, entry: Record<string, unknown>, id: string) => ConfigProblem[]): ConfigProblem[] => {
  if (value === undefined || !isObject(value)) return value === undefined ? [] : [fail(at, 'takes an object by runtime, such as {"claude": {...}}')]
  return Object.entries(value).flatMap(([id, entry]) => {
    const key = `${at}.${id}`
    if (!isRuntime(id)) return [fail(key, `names no runtime the tower knows: it runs ${RUNTIMES.join(', ')}`)]
    if (!isObject(entry)) return [fail(key, `takes an object: ${known.join(', ')}`)]
    return [...unknownKeys(`${key}.`, entry, known), ...each(key, entry, id)]
  })
}

/** Codex loads a plugin only once it is installed into the user's `CODEX_HOME`, which the tower never writes. */
const codexPlugins = (key: string, id: string, plugins: unknown): ConfigProblem[] =>
  id === 'codex' && plugins !== undefined ? [fail(`${key}.plugins`, "Codex loads no plugin the tower names: install it with Codex's own `codex plugin add`, and drop this key")] : []

/** Only a Codex session runs behind an app-server the tower starts for it. */
const appServer = (key: string, id: string, value: unknown): ConfigProblem[] =>
  value === undefined
    ? []
    : id !== 'codex'
      ? [fail(`${key}.appServer`, 'is read for Codex alone: drop this key')]
      : typeof value === 'boolean'
        ? []
        : [fail(`${key}.appServer`, 'takes true or false')]

/** A project's `command` of Claude's: one of `runtimes.claude.argv`'s names, ignored when it names only one. */
const projectCommand = (config: Config, key: string, command: unknown): ConfigProblem[] => {
  if (command === undefined) return []
  if (typeof command !== 'string') return [fail(key, "takes the name of one of runtimes.claude.argv's commands")]
  if (!isObject(config.runtimes) || !isObject(config.runtimes.claude) || !validArgv(config.runtimes.claude.argv)) return []
  const names = commandNames(config, 'claude')
  if (names === undefined) return [warn(key, 'runtimes.claude.argv names only one command: this is ignored')]
  return names.includes(command) ? [] : [fail(key, `names no command of runtimes.claude.argv: they are ${names.join(', ')}`)]
}

const projectProblems = (config: Config, id: string, project: Project, renderers: Renderer[] | undefined, held: Record<string, HeldRenderer>, extensions: Extensions): ConfigProblem[] => {
  const at = `projects.${id}`
  if (id === TOWER_WIDE) return [fail(at, `"${TOWER_WIDE}" is the folder of the tower-wide collections, never a floor's id: pick another`)]
  if (!isObject(project)) return [fail(at, 'takes an object: name, hub and repos at least')]
  const shape = [
    ...(typeof project.name === 'string' && project.name ? [] : [fail(`${at}.name`, 'takes the name the floor is shown by')]),
    ...(typeof project.hub === 'string' && path.isAbsolute(project.hub) && isDirectory(project.hub) ? [] : [fail(`${at}.hub`, `${JSON.stringify(project.hub)} is no absolute path of a directory: sessions start in the hub`)]),
    ...(project.repos === undefined ? [fail(`${at}.repos`, 'takes a list of absolute directories, [] for none')] : directories(`${at}.repos`, project.repos, 'absolute directories')),
  ]
  if (shape.some((p) => p.key === `${at}.hub`)) return [...unknownKeys(`${at}.`, project, PROJECT_KEYS), ...shape]
  const served = renderers?.map((r) => r.name)
  /** The renderer an entry names, while the extension it is of doesn't run: the tower takes the entry, and shows it once that runs. */
  const heldIn = (entry: ShelfEntry): string | undefined =>
    'renderer' in entry && served && !served.includes(entry.renderer) && Object.hasOwn(held, entry.renderer) ? entry.renderer : undefined
  const collectionIds = [config.collections, project.collections].flatMap((c) => (isObject(c) ? Object.keys(c) : []))
  const shelf =
    project.shelf === undefined
      ? []
      : !Array.isArray(project.shelf)
        ? [fail(`${at}.shelf`, 'takes a list of entries')]
        : project.shelf.flatMap((entry, n) => {
            if (!isObject(entry)) return [fail(`${at}.shelf[${n}]`, `takes an object: a label and one of ${SHELF_KINDS.join(', ')}`)]
            const key = `${at}.shelf[${n}]`
            const name = heldIn(entry)
            const problem = served && shelfProblem(project, entry, name ? [...served, name] : served, collectionIds)
            return [...unknownKeysAt(key, entry, shelfKeys(entry)), ...(problem ? [fail(key, problem)] : name ? [warn(key, heldLine(name, held[name]))] : [])]
          })
  const onFloor = [...extensions.resolved.accepted.values()].filter((a) => !a.off.includes(id))
  const floorCollectionIds = [...collectionIds, ...onFloor.flatMap((a) => Object.entries(a.manifest.collections ?? {}).flatMap(([c, { scope }]) => (scope === 'system' ? [] : [c])))]
  const contributedShelf = onFloor.flatMap((a) =>
    (a.manifest.shelf ?? []).flatMap((entry, n) => {
      const name = heldIn(entry)
      const problem = name ? heldLine(name, held[name]) : served && shelfProblem(project, entry, served, floorCollectionIds)
      return problem ? [warn(`extensions.${a.id}.shelf[${n}]`, `on ${id}'s shelf: ${problem}`)] : []
    }),
  )
  return [
    ...unknownKeys(`${at}.`, project, PROJECT_KEYS),
    ...shape,
    ...shelf,
    ...contributedShelf,
    ...collections(`${at}.collections`, project.collections),
    ...(isObject(config.collections ?? {}) && isObject(project.collections ?? {}) ? checked(`${at}.collections`, () => projectCollections(config, id)) : []),
    ...worktrees(`${at}.worktrees`, project.worktrees),
    ...counts(`${at}.hiring`, project.hiring, HIRING_KEYS),
    ...counts(`${at}.brief`, project.brief, BRIEF_KEYS),
    ...contextProblems(`${at}.context`, project.context),
    ...runtimesIn(`${at}.runtimes`, project.runtimes, PROJECT_RUNTIME_KEYS, (key, r, id) => [
      ...directories(`${key}.plugins`, r.plugins, 'absolute plugin directories'),
      ...codexPlugins(key, id, r.plugins),
      ...projectCommand(config, `${key}.command`, r.command),
    ]),
    ...floorExtensions(config, at, project, extensions),
  ]
}

/**
 * A warning for each `theme` or `themes` of a renderer that draws in another's themes, which only the other's keys
 * change; for each other renderer's `theme` that no accepted extension offers; and for each theme to load, the active
 * one or the config's, whose stylesheet isn't a file: its pages load nothing for it.
 */
const themeProblems = (config: Config, offered: Record<string, OfferedTheme[]>, renderers: Renderer[]): ConfigProblem[] => {
  const drawsIn = new Map(renderers.map((r) => [r.name, themedAs(r)]))
  const elsewhere = (name: string) => (drawsIn.get(name) ?? name) !== name
  const unread = Object.entries(config.renderers ?? {}).flatMap(([name, r]): ConfigProblem[] =>
    !elsewhere(name)
      ? []
      : (['theme', 'themes'] as const)
          .filter((key) => r?.[key] !== undefined)
          .map((key) => {
            const of = drawsIn.get(name)!
            return { level: 'warn', key: `renderers.${name}.${key}`, problem: `${name} draws in ${of}'s themes (\`themesOf\` in its renderer.json), so this key changes nothing: set renderers.${of}.${key}, which ${of} draws in too` }
          }),
  )
  const unoffered = Object.entries(config.renderers ?? {}).flatMap(([name, r]): ConfigProblem[] => {
    if (elsewhere(name)) return []
    const theme: unknown = r?.theme
    if (typeof theme !== 'string' || (offered[name] ?? []).some((t) => t.id === theme)) return []
    const ids = (offered[name] ?? []).map((t) => t.id)
    return [{ level: 'warn', key: `renderers.${name}.theme`, problem: `${theme} is offered by no extension the tower accepted, so its pages load no theme for it: is its extension off, or the id mistyped? ${ids.length ? `Offered: ${ids.join(', ')}` : 'None is offered'}` }]
  })
  const themes = (() => {
    try {
      return themesOf(config, offered)
    } catch (err) {
      if (err instanceof ConfigError) return {}
      throw err
    }
  })()
  const missing = Object.entries(themes).flatMap(([name, files]) =>
    files.filter((file) => !statSync(file, { throwIfNoEntry: false })?.isFile()).map((file): ConfigProblem => ({ level: 'warn', key: `renderers.${name}.themes`, problem: `${file} is no file: its pages load nothing for it` })),
  )
  return [...unread, ...unoffered, ...missing]
}

/**
 * The extension folders a config names, the bundled ones with them, as they are on disk now: what its problems are
 * checked against. Read from `config.extensions` alone.
 */
export const extensionsFound = (config: Config): Found[] => discover(isObject(config.extensions) ? config : { ...config, extensions: undefined })

/** Every problem of a config read from its file, each at the key it is at. */
export const configProblems = (config: Config): ConfigProblem[] => configProblemsAmong(config, extensionsFound(config))

/** Every problem of `config`, its extensions as `found` (`extensionsFound`) has them. */
export const configProblemsAmong = (config: Config, found: Found[]): ConfigProblem[] => {
  const moved = movedKeys(config)
  const isMoved = (p: ConfigProblem) => p.level === 'warn' && moved.some((m) => m.key === p.key)
  const projects = isObject(config.projects) ? Object.entries(config.projects) : []
  const extensions: Extensions = { found, resolved: resolve(found, { ...config, projects: Object.fromEntries(projects) }, API_VERSION) }
  const contributed = contributedRenderers(extensions.resolved.accepted.values())
  const held = heldRenderers(extensions.resolved.refused.values())
  const renderers = (() => {
    try {
      return renderersOf(config, contributed)
    } catch (err) {
      if (err instanceof ConfigError) return undefined
      throw err
    }
  })()
  return [
    ...unknownKeys('', config, CONFIG_KEYS).filter((p) => p.key !== 'probes'),
    ...('probes' in config ? [fail('probes', probesGone(config.probes))] : []),
    ...moved.map((m) => fail(m.key, movedLine(m))),
    ...(isObject(config.runtimes) || moved.some((m) => m.key === 'argv') ? [] : [fail('runtimes', 'takes an object of runtimes, with claude.argv at least: {"claude": {"argv": ["claude"]}}')]),
    ...runtimesIn('runtimes', config.runtimes, RUNTIME_KEYS, (key, r, id) => [
      ...(validArgv(r.argv) ? [] : [fail(`${key}.argv`, 'takes the command sessions start with (["claude"]), or several named ones ({"claude": ["claude"], "mom": ["claude-mom"]})')]),
      ...directories(`${key}.plugins`, r.plugins, 'absolute plugin directories'),
      ...codexPlugins(key, id, r.plugins),
      ...appServer(key, id, r.appServer),
    ]),
    ...(isObject(config.runtimes) && !isObject(config.runtimes.claude) ? [fail('runtimes.claude', 'takes an object with argv, the command Claude sessions start with')] : []),
    ...(config.env === undefined || (isObject(config.env) && Object.values(config.env).every((v) => typeof v === 'string')) ? [] : [fail('env', 'takes an object of strings, {} for none')]),
    ...(projects.length ? [] : [fail('projects', 'names no project: add one, or `tower init` on a fresh system')]),
    ...unknownKeysAt('user', config.user, USER_KEYS),
    ...checked('user.name', () => configuredUser(config)),
    ...checked('callsigns', () => callsignsOf(config)),
    ...checked('port', () => towerPort(config)),
    ...checked('hosts', () => towerHosts(config)),
    ...checked('openWith', () => openWithOf(config)),
    ...checked('renderers', () => renderersOf(config, contributed)),
    ...unknownKeysEach('renderers', config.renderers, RENDERER_KEYS),
    ...checked('renderers', () => themesOf(config, {})),
    ...themeProblems(config, offeredThemes(extensions.resolved.accepted.values()), renderers ?? []),
    ...unrooted(config, contributed).map((name): ConfigProblem => ({ level: 'warn', key: `renderers.${name}`, problem: Object.hasOwn(held, name) ? heldLine(name, held[name]) : 'sets no "root", and no accepted extension contributes it: it serves nothing until one does, or give it the directory its built files are in' })),
    ...(renderers ?? []).flatMap((r): ConfigProblem[] => (r.problem ? [{ level: 'warn', key: `renderers.${r.name}`, problem: `${r.root}/${r.problem}: it declares no regions` }] : [])),
    ...(renderers ? checked('renderer', () => defaultRenderer(config, renderers, held)) : []),
    ...(renderers ?? []).flatMap((r) => layoutOptionProblems(r.name, r.configLayout, extensions.resolved)),
    ...(renderers ?? []).flatMap((r) => {
      const declared = declaredOf(r)
      return declared ? layoutProblems(r.name, r.configLayout, declared, layoutReachOf([...extensions.resolved.accepted.values()].map((a) => a.manifest))) : []
    }),
    ...unknownKeysAt('editor', config.editor, EDITOR_KEYS),
    ...(config.editor === undefined ? [] : (Object.keys(EDITOR_VALUES) as EditorAction[]).flatMap((action) => checked(`editor.${action}`, () => editorArgv(config, action, EDITOR_VALUES[action])))),
    ...collections('collections', config.collections),
    ...worktrees('worktrees', config.worktrees),
    ...counts('hiring', config.hiring, HIRING_KEYS),
    ...counts('brief', config.brief, BRIEF_KEYS),
    ...contextProblems('context', config.context),
    ...counts('messaging', config.messaging, ['cooldownSeconds']),
    ...retentionProblems('retention', config.retention),
    ...(config.keys === undefined ? [] : keysProblems(config.keys, addedIds(extensions.resolved)).map(({ level, at, problem }) => ({ level, key: `keys${at}`, problem }))),
    ...extensionEntries(config, extensions),
    ...towerClashes(config, extensions),
    ...projects.flatMap(([id, project]) => projectProblems(config, id, project, renderers, held, extensions)),
  ].filter((p) => !isMoved(p))
}

/** The config file's problems; a file it can't read, or JSON it can't parse, is the one problem. */
export const checkConfigFile = (file: string): ConfigProblem[] => {
  try {
    return configProblems(readConfig(file))
  } catch (err) {
    if (err instanceof ConfigError) return [fail('(the file)', err.message)]
    throw err
  }
}

const LABEL: Record<ConfigProblem['level'], string> = { fail: 'FAIL', warn: 'warn' }

export const problemLines = (problems: ConfigProblem[]): string[] => problems.map((p) => `${LABEL[p.level]}  ${p.key}: ${p.problem}`)
