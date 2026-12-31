import { CALLSIGN_NAME, CALLSIGNS, callsigns } from './callsign.ts'
import { keymapOf, keysProblems, type Keys } from './keymap.ts'
import type { Declared, Layout, LayoutProblem } from './regions.ts'
import { checkoutDirs, MAIN_CHECKOUT, projectDirs, worktreePath, WORKTREES_DIR } from './repos.ts'

export { checkoutDirs, MAIN_CHECKOUT, projectDirs, worktreePath, WORKTREES_DIR }

/** A unit of work spanning one or more repositories. Sessions start in `hub`; `repos` are granted file access only (`additionalDirectories`). */
export type Project = {
  name: string
  hub: string
  repos: string[]
  /** A CSS color renderers mark the project's things with. */
  color?: string
  shelf?: ShelfEntry[]
  /** Collections only this project has, beside the ones every project has. */
  collections?: Record<string, CollectionType>
  worktrees?: WorktreesConfig
  hiring?: HiringConfig
  brief?: BriefConfig
  /** Each extension's settings on this floor, by id, shallow-merged over the system's (`ExtensionConfig`). */
  extensions?: Record<string, FloorExtensionConfig>
  /** Capabilities turned off on this floor, whichever extension provides them; `tower`, the core, never is. */
  capabilities?: Record<string, CapabilityConfig>
  context?: { budget?: number }
  /** What this project's sessions of each runtime start with, beside what every session of it does (`Config.runtimes`). */
  runtimes?: Partial<Record<Runtime, ProjectRuntimeConfig>>
}

/** A project's part of one runtime's config. */
export type ProjectRuntimeConfig = {
  /** Absolute plugin directories this project's sessions load, beside the ones every session loads. */
  plugins?: string[]
  /** The `argv` command this project starts with by default; ignored, falling back to `argv`'s first, when it names none of them or `argv` is a single command's array. */
  command?: string
}

/**
 * An extension the system runs (decision `extensions`), by id: a bundled one's fields overridden, or a new one in the
 * absolute folder `path`, which holds its `extension.json`. `off` turns it off everywhere; `settings` are parsed by its
 * manifest's settings schema; `guidance` replaces or adds to what its manifest tells the workers.
 */
export type ExtensionConfig = { path?: string; off?: boolean; settings?: Record<string, unknown>; guidance?: { brief?: string; full?: string; also?: string } }

/** An extension's settings on one floor. */
export type FloorExtensionConfig = { settings?: Record<string, unknown> }

/** A capability on one floor: `off` turns it off there, and every extension that requires it. */
export type CapabilityConfig = { off?: boolean }

/**
 * A kind of files a project keeps in the system root, `collections/<project>/<collection>/<item>`: the tower lists,
 * reads, writes and deletes them, and what they hold and mean is up to the renderers that use them. `description`:
 * what the collection is for, in a sentence or two, shown to the user and the workers wherever it is listed. `palette`:
 * its items are listed in a renderer's palette, by title. `order`: where its tray sorts among its floor's, the lowest
 * first, those with none after.
 */
export type CollectionType = { label: string; description?: string; palette?: boolean; order?: number }

/**
 * The folder under the collections root that holds the tower-wide collections, those of no one floor. It is never a
 * floor's id: a floor named so would share the folder with them. @since 2.188
 */
export const TOWER_WIDE = '_tower'

/**
 * A file in a collection. Its id is its file name, the extension included; `modifiedAt` is epoch ms. `from`: the
 * capability of the extension that contributes it, its `file` in that extension's folder, `within`, which the file
 * stays inside. `shadows`: a user's item over an extension's item of the same id, the capability it shadows.
 */
export type CollectionItem = { project: string; collection: string; id: string; size: number; modifiedAt: number; from?: string; file?: string; within?: string; shadows?: string }

/**
 * Something kept on a project's shelf, to read or use beside its sessions: a page the project builds (`html`),
 * a set of markdown files (`md`, a glob, in name order or `desc`), a web page shown in place (`url`), such
 * as a local server's UI, or one opened in a new tab (`link`), for pages that refuse to be framed, such as claude.ai
 * artifacts, a declared renderer framed as a page (`renderer`, its name), or an item of one of the project's
 * collections (`item`, `<collection>/<id>`, the id its file name): a markdown item is read like an `md` entry's file,
 * any other is framed like an `html` entry's page, alone. Paths are relative to the project's hub.
 */
export type ShelfEntry = { label: string } & (
  { html: string } | { md: string; order?: 'desc' } | { url: string } | { link: string } | { renderer: string } | { item: string }
)

/** A shelf entry as a floor shows it: the config's, or one an extension contributes, `from` its capability (since 2.13). */
export type FloorShelfEntry = ShelfEntry & { from?: string }

/** The collection and id an `item` entry names. */
export const shelfItem = (entry: { item: string }): { collection: string; id: string } => {
  const slash = entry.item.indexOf('/')
  return { collection: entry.item.slice(0, slash), id: entry.item.slice(slash + 1) }
}

/** A worktree's name is its folder name: one path segment, and a valid part of a branch name. */
export const WORKTREE_NAME = /^[a-z0-9][a-z0-9._-]*$/i

/** The name of the worktree `cwd` is, `d/.worktrees/<name>` for a project dir `d`; `undefined` for anything else. */
export const worktreeName = (project: Project, cwd: string): string | undefined =>
  projectDirs(project)
    .map((dir) => cwd.startsWith(`${dir}/${WORKTREES_DIR}/`) && cwd.slice(dir.length + WORKTREES_DIR.length + 2))
    .find((name): name is string => !!name && WORKTREE_NAME.test(name))


/** The project's dirs, or the same worktree of each of them when `cwd` is a worktree of one. */
const checkoutDirsAt = (project: Project, cwd: string): string[] => {
  const name = worktreeName(project, cwd)
  return name === undefined ? projectDirs(project) : projectDirs(project).map((dir) => worktreePath(dir, name))
}

/** Whether a session can work in `cwd`: a directory of the project, or a worktree of one (`sessionDirs`). */
export const inProject = (project: Project, cwd: string): boolean => checkoutDirsAt(project, cwd).includes(cwd)

/** Why no session works in `cwd`, `undefined` when one can. */
export const outsideProject = (project: Project, cwd: string): string | undefined =>
  inProject(project, cwd) ? undefined : `"${cwd}" is neither a directory of project "${project.name}" (${projectDirs(project).join(', ')}) nor a worktree of one (<dir>/${WORKTREES_DIR}/<name>)`

/** The floor a session in `cwd` works on. */
export const floorOf = (config: Pick<Config, 'projects'>, cwd: string): string | undefined =>
  Object.keys(config.projects).find((id) => inProject(config.projects[id], cwd))

/**
 * The directories a session in `cwd` works in, its own first: the project's dirs, or the same worktree of each of them.
 * A session in a worktree never reaches the main checkouts, which belong to other workers.
 */
export const sessionDirs = (project: Project, cwd: string): string[] => {
  const outside = outsideProject(project, cwd)
  if (outside) throw new Error(outside)
  return [cwd, ...checkoutDirsAt(project, cwd).filter((dir) => dir !== cwd)]
}

/**
 * How the tower cuts worktrees, at the top level and per project, merged per key with the project's winning.
 * `links`: a path inside each worktree → its source, relative to that repo's main checkout or absolute, symlinked in
 * every cut. `branchPrefix` starts every default branch name. `cutByDefault`: a new worker starts in a worktree of
 * its own unless told where (on by default); off, it starts in the hub's main checkout.
 */
export type WorktreesConfig = { branchPrefix?: string; links?: Record<string, string>; cutByDefault?: boolean }

export const DEFAULT_BRANCH_PREFIX = 'tower/'

export const worktreesConfig = (config: Config, projectId: string): Required<WorktreesConfig> => {
  const own = config.projects[projectId].worktrees
  return {
    branchPrefix: own?.branchPrefix ?? config.worktrees?.branchPrefix ?? DEFAULT_BRANCH_PREFIX,
    links: { ...config.worktrees?.links, ...own?.links },
    cutByDefault: own?.cutByDefault ?? config.worktrees?.cutByDefault ?? true,
  }
}

/**
 * How far workers hire workers through `tower hire`, at the top level and per project, the project's winning per key:
 * a guard against a chain of hires running away by accident, not a boundary (a worker can call `spawn` itself).
 * `depth`: how many hires deep a hired worker may stand, a worker started any other way standing at 0. `live`: how
 * many of a worker's hires may run at once. Reviews are never limited.
 */
export type HiringConfig = { depth?: number; live?: number }

/**
 * How much of a worker's history its brief shows, at the top level and per project, the project's winning:
 * `pairs`: the last that many turns of each conversation, each a prompt of the user with Claude's latest answer to it;
 * every turn while unset.
 * @deprecated until 3.0 (`pairs`, since 2.56): a brief shows each conversation whole.
 */
export type BriefConfig = { pairs?: number }

export const briefConfig = (config: Config, projectId: string): Required<BriefConfig> => ({
  pairs: config.projects[projectId].brief?.pairs ?? config.brief?.pairs ?? Infinity,
})

/**
 * How long a session's log stays plain: `days` after its worker ended, Tidy offers to archive it (gzip it in place),
 * and a stream's month file, an extension's or a policy's, `days` after its month closed. `screenDays` after its
 * worker ended, Tidy offers to trim an archived session's screen recording to its last frame. Unset: never offered.
 * `finishedDays` after a worker went home, an answer of it the user hasn't seen is no longer finished (`Board.finished`),
 * 3 when left out.
 */
export type RetentionConfig = { days?: number; screenDays?: number; finishedDays?: number }

/** The person running the tower, as renderers name them and review notes are signed: `name` is free text a message heading can carry. */
export type UserConfig = { name?: string }

/** A name a review note's heading can carry: no `·`, no line break, no space at either end. */
export const AUTHOR = /^[^\s·]([^\n·]*[^\s·])?$/

/** A config the tower can't read, or a value in it the tower can't take: the message names what to fix. */
export class ConfigError extends Error {}

/** The name the config gives the user, `undefined` when it gives none. A name no note could be signed with is a config error. */
export const configuredUser = (config: Config): string | undefined => {
  const name = config.user?.name
  if (name !== undefined && !AUTHOR.test(name))
    throw new ConfigError(`user.name ${JSON.stringify(name)} in the config can't sign a review note: give it some text, with no "·", no line break and no space at either end`)
  return name
}

/** The name notes the user writes are signed with, `user` unless the config names them. */
export const userName = (config: Config): string => configuredUser(config) ?? 'user'

/**
 * How the tower opens things in the user's editor, each an argv whose arguments may hold placeholders: `window` opens
 * `{dir}` in a new window, `open` opens `{path}` (a file or folder), `goto` opens the file `{path}` at `{line}`. All
 * three are VS Code's when the config sets no `editor`, and each is required when it does.
 */
export type EditorConfig = { window: string[]; open: string[]; goto: string[] }

export type EditorAction = keyof EditorConfig

/** VS Code's `code`, whose flags editors built on it share. */
const CODE: EditorConfig = {
  window: ['code', '--new-window', '{dir}'],
  open: ['code', '{path}'],
  goto: ['code', '--goto', '{path}:{line}'],
}

/**
 * The argv that does `action` in the user's editor, its placeholders filled from `values`. A set `editor` without the
 * action, or a placeholder with no value, is a config error.
 */
export const editorArgv = (config: Config, action: EditorAction, values: Record<string, string>): string[] => {
  const template = (config.editor ?? CODE)[action]
  if (!template) throw new ConfigError(`editor in the config has no "${action}": set window, open and goto, or leave editor out for VS Code's code`)
  return template.map((arg) =>
    arg.replace(/\{(\w+)\}/g, (_, key: string) => {
      if (!Object.hasOwn(values, key)) throw new ConfigError(`editor.${action} in the config uses {${key}}: it takes ${Object.keys(values).map((k) => `{${k}}`).join(' and ')}`)
      return values[key]
    }),
  )
}

/**
 * Every keymap command's chords, the config's `keys` over the keymap's defaults; `extensionIds`, the commands and views
 * of the extensions running, whose chords it checks beside them. Keys that can't be bound so are a config error.
 */
export const configuredKeys = (config: Config, extensionIds: readonly string[]): Keys => {
  const overrides = config.keys ?? {}
  const failed = keysProblems(overrides, extensionIds).find((p) => p.level === 'fail')
  if (failed) throw new ConfigError(`keys${failed.at} in the config: ${failed.problem}`)
  return keymapOf(overrides)
}

/** The user's names in a `callsigns` setting, under its key `at`: at least one, each a valid name, none twice. */
const validCallsigns = (at: string, names: unknown): readonly string[] => {
  if (!Array.isArray(names) || !names.length) throw new ConfigError(`${at} in the config must be a list of at least one name, not ${JSON.stringify(names)}`)
  const bad = names.find((name) => typeof name !== 'string' || !CALLSIGN_NAME.test(name))
  if (bad !== undefined) throw new ConfigError(`${at} in the config can't call a worker ${JSON.stringify(bad)}: a name is an upper case letter, then upper case letters and digits`)
  const twice = names.find((name, i) => names.indexOf(name) !== i)
  if (twice !== undefined) throw new ConfigError(`${at} in the config names ${twice} twice`)
  return names
}

const CALLSIGNS_KEYS = ['names', 'mode']

/** The names a `callsigns` setting puts in force: a list replaces `CALLSIGNS`; `{names, mode}` replaces them or, `mode: "add"`, joins them, a name in both taken once. */
const callsignsInForce = (setting: Callsigns): readonly string[] => {
  if (Array.isArray(setting)) return validCallsigns('callsigns', setting)
  if (typeof setting !== 'object' || setting === null) throw new ConfigError(`callsigns in the config must be a list of names, or {"names": [...], "mode": "add"} to add them to the tower's, not ${JSON.stringify(setting)}`)
  const unknown = Object.keys(setting).find((key) => !CALLSIGNS_KEYS.includes(key))
  if (unknown !== undefined) throw new ConfigError(`callsigns in the config has no key "${unknown}": it takes names and mode`)
  if (!Object.hasOwn(setting, 'names')) throw new ConfigError('callsigns in the config names no names: give {"names": [...]} the names to use')
  const names = validCallsigns('callsigns.names', setting.names)
  const mode = setting.mode ?? 'replace'
  if (mode === 'replace') return names
  if (mode === 'add') return [...new Set([...CALLSIGNS, ...names])]
  throw new ConfigError(`callsigns.mode in the config is "replace" (the default) or "add", not ${JSON.stringify(mode)}`)
}

/** The names workers are called by: those the config's `callsigns` puts in force, or `CALLSIGNS` when it names none. A setting that can't name workers is a config error. */
export const configuredCallsigns = (config: Config): readonly string[] => (config.callsigns == null ? CALLSIGNS : callsignsInForce(config.callsigns))

/** The loopback port the tower serves on: the config's `port`, 4317 when it names none. A port that isn't one is a config error. */
export const towerPort = (config: Config): number => {
  const port = config.port ?? 4317
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new ConfigError(`port in the config must be a whole number from 1 to 65535, not ${JSON.stringify(port)}`)
  return port
}

export const towerUrl = (config: Config): string => `http://127.0.0.1:${towerPort(config)}`

const HOST_NAME = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/

/** The names the tower answers to beside 127.0.0.1 and localhost: the config's `hosts`, none when it names none. A name that isn't a lower case host name is a config error. */
export const towerHosts = (config: Config): string[] => {
  const hosts = config.hosts ?? []
  if (!Array.isArray(hosts)) throw new ConfigError(`hosts in the config must be a list of host names, not ${JSON.stringify(hosts)}`)
  const bad = hosts.find((host) => typeof host !== 'string' || !HOST_NAME.test(host))
  if (bad !== undefined) throw new ConfigError(`hosts in the config can't hold ${JSON.stringify(bad)}: a host name is lower case letters, digits, hyphens and dots, with no port or scheme`)
  return hosts
}

const MEDIA_TYPE = /^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/

/**
 * The view a file of each media type opens in, by its exact type, as the user picked it: the config's `openWith`, none
 * when it names none. A key that isn't a lower case media type, or a value that isn't a view id, is a config error.
 */
export const openWithOf = (config: Config): Record<string, string> => {
  const picks: unknown = config.openWith ?? {}
  if (typeof picks !== 'object' || picks === null || Array.isArray(picks)) throw new ConfigError(`openWith in the config maps a media type to the view it opens in ({"text/markdown": "mdp/preview"}), not ${JSON.stringify(picks)}`)
  for (const [type, view] of Object.entries(picks)) {
    if (!MEDIA_TYPE.test(type)) throw new ConfigError(`openWith in the config can't hold ${JSON.stringify(type)}: a key is an exact media type in lower case, such as text/markdown`)
    if (typeof view !== 'string' || !view.includes('/')) throw new ConfigError(`openWith.${type} in the config takes a view's id, <capability>/<view> such as tower/text, not ${JSON.stringify(view)}`)
  }
  return picks as Record<string, string>
}

/** Each session's callsign by its id, from the config's names (`configuredCallsigns`). */
export const callsignsOf = (config: Config): ((id: string) => string) => callsigns(configuredCallsigns(config))

export const hiringConfig = (config: Config, projectId: string): Required<HiringConfig> => {
  const own = config.projects[projectId].hiring
  return {
    depth: own?.depth ?? config.hiring?.depth ?? 2,
    live: own?.live ?? config.hiring?.live ?? 3,
  }
}

/** The runtimes the config starts sessions of, in `RUNTIMES`' order: Claude's, and each other one it has a key for. */
export const configuredRuntimes = (config: Config): Runtime[] => RUNTIMES.filter((runtime) => config.runtimes[runtime] !== undefined)

/** `runtime`'s part of the config; a runtime the config leaves out is a config error naming the key to add. */
export const runtimeConfig = (config: Config, runtime: Runtime): RuntimeConfig => {
  const own = config.runtimes[runtime]
  if (own === undefined) throw new ConfigError(`runtimes.${runtime} in the config: the tower starts no ${runtime} sessions until it names their command, such as {"argv": ["${runtime}"]}`)
  return own
}

/** The commands `runtime`'s sessions start with (`RuntimeConfig.argv`). */
const argvOf = (config: Config, runtime: Runtime): RuntimeConfig['argv'] => runtimeConfig(config, runtime).argv

/** Every name `runtime`'s `argv` offers, in write order; `undefined` for the array shape (one unnamed command). */
export const commandNames = (config: Config, runtime: Runtime): string[] | undefined => {
  const argv = argvOf(config, runtime)
  return Array.isArray(argv) ? undefined : Object.keys(argv)
}

/** A command of the config's `argv`, by its name when `argv` names its commands, with the env its sessions run with. */
export type SessionCommand = { name?: string; argv: string[]; env: Record<string, string> }

/** Every command `runtime` starts with, in its `argv`'s order, the default first. A runtime the tower doesn't know is refused. */
export const runtimeCommands = (config: Config, runtime: Runtime): SessionCommand[] => {
  if (!RUNTIMES.includes(runtime)) throw new Error(`runtime ${JSON.stringify(runtime)} is none the tower knows: it runs ${RUNTIMES.join(', ')}`)
  const env = config.env ?? {}
  const all = argvOf(config, runtime)
  return Array.isArray(all) ? [{ argv: all, env }] : Object.entries(all).map(([name, argv]) => ({ name, argv, env }))
}

/** The command a session of `runtime` runs: the one `name` names, else the default (`resolvedCommandName`). */
export const sessionCommand = (config: Config, runtime: Runtime, name: string | undefined): SessionCommand => {
  const commands = runtimeCommands(config, runtime)
  const resolved = resolvedCommandName(config, runtime, name)
  return commands.find((c) => c.name === resolved) ?? commands[0]
}

/** The argv `runtime` actually runs: the array as-is, or the named command when valid, else the object's first. */
export const resolveCommand = (config: Config, runtime: Runtime, name: string | undefined): string[] => {
  const argv = argvOf(config, runtime)
  if (Array.isArray(argv)) return argv
  const names = Object.keys(argv)
  return argv[name && names.includes(name) ? name : names[0]]
}

/** The name `resolveCommand` actually resolves to: the named key when valid, else the object's first; `undefined` in single-command mode. */
export const resolvedCommandName = (config: Config, runtime: Runtime, name: string | undefined): string | undefined => {
  const names = commandNames(config, runtime)
  if (names === undefined) return undefined
  return name && names.includes(name) ? name : names[0]
}

/** The project's resolved preferred command name for `runtime`; `undefined` in single-command mode. */
export const projectPreferredCommand = (config: Config, projectId: string, runtime: Runtime): string | undefined =>
  resolvedCommandName(config, runtime, config.projects[projectId].runtimes?.[runtime]?.command)

/** The config's `callsigns`: a list of names in place of `CALLSIGNS`, or `{names, mode}`, whose `mode` (`"replace"` when left out) says whether they replace `CALLSIGNS` or are added to them. */
export type Callsigns = string[] | { names: string[]; mode?: 'replace' | 'add' }

/**
 * The whole system's configuration. The directory holding this file is the system's root:
 * session logs and the host sockets live next to it.
 */
export type Config = {
  /**
   * What serves each runtime's own harness, by runtime: its commands and its plugins. Claude's is required; a runtime
   * left out is one the tower doesn't start (`configuredRuntimes`).
   */
  runtimes: { claude: RuntimeConfig } & Partial<Record<Runtime, RuntimeConfig>>
  /** Added to every session's environment after the parent-session scrub. */
  env?: Record<string, string>
  projects: Record<string, Project>
  /** Collections every project has. */
  collections?: Record<string, CollectionType>
  worktrees?: WorktreesConfig
  hiring?: HiringConfig
  brief?: BriefConfig
  context?: Project['context']
  /** Seconds between worker mail notices, 60 by default. */
  messaging?: { cooldownSeconds?: number }
  retention?: RetentionConfig
  user?: UserConfig
  editor?: EditorConfig

  /** The names worker callsigns are drawn from, the same on every floor; `CALLSIGNS` when left out. */
  callsigns?: Callsigns
  /** The loopback port the tower serves on, 4317 when left out (`towerPort`). */
  port?: number
  /** Names the tower answers to beside 127.0.0.1 and localhost, such as `mini.localhost` (`towerHosts`). */
  hosts?: string[]
  /** Renderers served at `/r/<name>/`, beside the core's (`page`, `week`, `doc`): a new name adds one, a built-in's name overrides its fields. */
  renderers?: Record<string, RendererConfig>
  /** The renderer `/` opens, `page` unless set. */
  renderer?: string
  /** Chords that replace the keymap's defaults, by command id (`src/shared/keymap.ts`); null unbinds a command. */
  keys?: Record<string, string | string[] | null>
  /** The extensions the system runs beside the bundled ones, and the bundled ones' overrides, by id. */
  extensions?: Record<string, ExtensionConfig>
  /** The view a file of each media type opens in, the user's pick ahead of the tower's (`openWithOf`). @since 2.%NEXT:tower% */
  openWith?: Record<string, string>
}

/** One runtime's part of the config. */
export type RuntimeConfig = {
  /**
   * Command every session of the runtime starts with, before the arguments the host adds. A plain array names one
   * unnamed command. An object names several by key, in write order; a project's `command` picks among them
   * (`projectPreferredCommand`), and the New Worker form offers a picker when there is more than one. Each
   * command must be its own executable on PATH (e.g. `{"claude": ["claude"], "claude-mom": ["claude-mom"]}`),
   * not a shell alias or function: the host spawns it directly, with no shell to expand one. A variant that
   * should run Claude under different settings is typically a small wrapper bin that sets an env var (an
   * alternate `ANTHROPIC_*` config, say) and then execs the real `claude`.
   */
  argv: string[] | Record<string, string[]>
  /**
   * Absolute plugin directories every session of the runtime loads: each passed to Claude as `--plugin-dir`, read as
   * written (no `~` expanded, a relative path against the session's cwd); each named in opencode's config `plugins`,
   * a directory holding a v2 plugin's `index.js`.
   */
  plugins?: string[]
  /**
   * Codex only: each session runs behind its own app-server, its TUI connected to it (`tower codex`), so the tower's
   * notice reaches it. Off, a session runs `--no-daemon`. A running session moves on its next resume.
   */
  appServer?: boolean
}

/** Every key of `T`, from a list the typecheck holds to it: a key of `T` missing from the list, or one `T` lacks, fails it. */
const keysOf =
  <T>() =>
  <const K extends readonly (keyof T)[]>(keys: K & ([Exclude<keyof T, K[number]>] extends [never] ? unknown : { missing: Exclude<keyof T, K[number]> })): readonly string[] =>
    keys as readonly string[]

/** The keys the tower reads at the config's top level. */
export const CONFIG_KEYS = keysOf<Config>()(['runtimes', 'env', 'projects', 'collections', 'worktrees', 'hiring', 'brief', 'context', 'messaging', 'retention', 'user', 'editor', 'callsigns', 'renderers', 'renderer', 'port', 'hosts', 'keys', 'extensions', 'openWith'])

/** The keys the tower reads in a project. */
export const PROJECT_KEYS = keysOf<Project>()(['name', 'hub', 'repos', 'color', 'shelf', 'collections', 'worktrees', 'hiring', 'brief', 'context', 'runtimes', 'extensions', 'capabilities'])

/** The keys the tower reads in each object below the top level and a project's, by the type it is. */
export const COLLECTION_KEYS = keysOf<CollectionType>()(['label', 'description', 'palette', 'order'])
export const WORKTREES_KEYS = keysOf<WorktreesConfig>()(['branchPrefix', 'links', 'cutByDefault'])
export const HIRING_KEYS = keysOf<HiringConfig>()(['depth', 'live'])
export const BRIEF_KEYS = keysOf<BriefConfig>()(['pairs'])
export const RETENTION_KEYS = keysOf<RetentionConfig>()(['days', 'screenDays', 'finishedDays'])
export const USER_KEYS = keysOf<UserConfig>()(['name'])
export const EDITOR_KEYS = keysOf<EditorConfig>()(['window', 'open', 'goto'])
export const RUNTIME_KEYS = keysOf<RuntimeConfig>()(['argv', 'plugins', 'appServer'])
export const PROJECT_RUNTIME_KEYS = keysOf<ProjectRuntimeConfig>()(['plugins', 'command'])
export const RENDERER_KEYS = keysOf<RendererConfig>()(['root', 'entry', 'settings', 'layout', 'theme', 'themes'])
export const EXTENSION_KEYS = keysOf<ExtensionConfig>()(['path', 'off', 'settings', 'guidance'])
export const FLOOR_EXTENSION_KEYS = keysOf<FloorExtensionConfig>()(['settings'])
export const CAPABILITY_KEYS = keysOf<CapabilityConfig>()(['off'])

/**
 * A renderer the config declares or overrides: `root`, the absolute directory of its built files, all served below
 * `/r/<name>/`; `entry`, its page in it (`index.html` unless set); `settings`, its own configuration, which the core
 * passes through unread; `layout`, the default arrangement of its views, over its own (`renderer.json`); `theme`, the id
 * (`<provides>/<name>`) of the theme an accepted extension offers that its pages load after their own; `themes`, the
 * absolute paths of stylesheets its pages load after that one (`themesOf` in src/renderers.ts).
 */
export type RendererConfig = { root?: string; entry?: string; settings?: Record<string, unknown>; layout?: Layout; theme?: string; themes?: string[] }

/** The renderers the core declares, by name: no extension contributes one of these names. */
export const BUILT_IN_RENDERERS = ['page', 'week', 'doc'] as const

/**
 * A renderer an extension contributes: its root absolute, and `from`, the capability of the extension. `listed`: false
 * leaves it out of the lists drawn to the user, for one whose root's `renderer.json` declares for another entry (@since 2.87).
 */
export type ContributedRenderer = { root: string; entry?: string; settings?: Record<string, unknown>; listed?: boolean; from: string }

/**
 * A renderer as the tower serves it: `available` while its entry exists, which for a built renderer means it was built;
 * what its `renderer.json` declares (`Declared`, since 1.101) when it has one for its entry, or `problem`, why that
 * file declares nothing; `configLayout`, the config's `layout` for it (since 1.104), `{}` when it sets none;
 * `layoutProblems`, what is wrong with that layout against the regions it and the extensions that would start declare,
 * when it declares regions (since 1.138): a region with a failing key is drawn by its default. `from`: the capability of
 * the extension that contributes it (since 2.13).
 */
export type Renderer = {
  name: string
  from?: string
  root: string
  entry: string
  available: boolean
  settings: Record<string, unknown>
  problem?: string
  configLayout: Layout
  layoutProblems?: LayoutProblem[]
} & Partial<Declared>

/** A project's collections: every project's, then its own. A collection declared in both is a config error. */
export const projectCollections = (config: Config, projectId: string): Record<string, CollectionType> => {
  const own = config.projects[projectId].collections ?? {}
  const clash = Object.keys(own).find((id) => config.collections?.[id])
  if (clash) throw new ConfigError(`projects.${projectId}.collections.${clash} in the config: "${clash}" is declared under collections for every project already: drop one of them`)
  return { ...config.collections, ...own }
}

/** The plugin directories a project's sessions of `runtime` load: every such session's, then the project's own. */
export const runtimePlugins = (config: Config, projectId: string, runtime: Runtime): string[] => [
  ...(runtimeConfig(config, runtime).plugins ?? []),
  ...(config.projects[projectId].runtimes?.[runtime]?.plugins ?? []),
]

/** The agent runtimes the tower launches: a session runs one, fixed for its life and its whole resume chain. */
export const RUNTIMES = ['claude', 'opencode', 'codex'] as const
export type Runtime = (typeof RUNTIMES)[number]

export const isRuntime = (runtime: string): runtime is Runtime => (RUNTIMES as readonly string[]).includes(runtime)

/** The runtime a session runs, as its header labels it: a log from before runtimes were logged (host protocol 5) ran Claude. */
export const runtimeOf = (header: Pick<SessionHeader, 'runtime'>): string => header.runtime ?? 'claude'

/** First line of a session log: everything known about the session when it started. */
export type SessionHeader = {
  id: string
  project: string
  /**
   * The label the spawn gave, which the host never reads: one of `RUNTIMES` from the tower, any string from another
   * client. Absent in a log written before runtimes were logged: Claude's.
   */
  runtime?: string
  cwd: string
  argv: string[]
  /** The `argv` command this session was started under, by name; absent for the array shape (single-command mode). */
  command?: string
  startedAt: number
  cols: number
  rows: number
}

/** What Claude Code writes to a hook command's stdin. */
export type ClaudeHookInput = {
  hook_event_name: string
  session_id: string
  transcript_path: string
  cwd: string
  [field: string]: unknown
}

/** What the tower mod (`src/mod`) posts: the input of one of Claude's mod events, or a `tower.*` event the mod derives. */
export type ModEvent = {
  hook_event_name: string
  [field: string]: unknown
}

/** `t` is seconds since the session's `startedAt`. */
export type LogEvent =
  | [t: number, code: 'o', output: string]
  | [t: number, code: 'i', input: string]
  | [t: number, code: 'r', size: `${number}x${number}`]
  | [t: number, code: 'h', hook: ClaudeHookInput | ModEvent]
  /**
   * `signal`: the signal that ended the process, when one did and it didn't catch it (a caught one exits 128 plus its
   * number). `hostStopped`: the session ended because the host stopped, not by its own or a user's doing.
   */
  | [t: number, code: 'x', exit: { exitCode: number; signal?: number; hostStopped?: true }]

export type SessionLog = { header: SessionHeader; events: LogEvent[] }

/** Where a system keeps what it runs on, every path below its root (`systemPaths`). */
export type SystemPaths = {
  config: string
  sessions: string
  /** `<project>/<collection>/<item>`: the files of every project's collections. */
  collections: string
  /** What is computed from the stored state and kept to skip computing it again: safe to delete at any time. */
  cache: string
  /**
   * `<content>-<n>/`: the versions of extensions a registry put in place, each a folder written once and never edited,
   * removed when nothing names it. Stored state, not a cache: the tower loads it as it is, and its source may be gone.
   */
  installations: string
  /**
   * Logs of facts the tower observes that belong to no session, one writer each: `system/<stream>/YYYY-MM.jsonl`, the
   * system's (`probe.quota`), and `projects/<project>/<stream>/…`, a project's (`runs`, `approvals`).
   */
  streams: string
  /** The jobs log, `YYYY-MM.jsonl` in the streams' format, which the jobs daemon alone writes. */
  jobs: string
  /** The messaging log, `YYYY-MM.jsonl` by UTC month, which the tower alone writes (`src/messaging`). */
  messaging: string
  control: string
  hooks: string
  terms: string
  jobsSocket: string
  /** What the host, the terms daemon, the jobs daemon and the tower print, when `tower up` starts them. */
  hostLog: string
  termsLog: string
  jobsLog: string
  towerLog: string
  /** The pid of each daemon, written by `tower up` when it starts it, removed by `tower down`. */
  hostPid: string
  termsPid: string
  jobsPid: string
  towerPid: string
}
