/**
 * Extensions (decision `extensions`): a folder holding `extension.json`, the manifest, and optionally a server module
 * whose default export is `start`. An extension provides one capability, and the core is the capability `tower`, at
 * `API_VERSION`. The manifest is strict: a key this tower doesn't know refuses the extension, so later keys arrive as
 * API minors. The tower parses every manifest with `Manifest`, serves it at `/schema` as `extension`, and holds its
 * key paths, the ctx members and the core's names to `test/served-exports.json`.
 */
import type { OfferedSetting } from './settings-offered.ts'
import { z } from 'zod'
import type { Board, Card } from '../bridge/board.ts'
import type { StreamFact } from '../bridge/streams.ts'
import { cronProblem, isZone, periodProblem, type When } from './slots.ts'
import { RUNTIMES, type Runtime } from './model.ts'
import { FACT_KINDS } from './rate-limits.ts'
import { chordProblem } from './keymap.ts'
import { HOLDS, KIT_MEMBERS, REGION_ID, SCALES, type ExtensionLayoutEntry, type Region } from './regions.ts'
import { ICON, SVG_PATH } from './icons.ts'
import { readStamps } from './versions.ts'

export type { StreamFact }

/**
 * The version every manifest key and ctx member arrived in, as `x-since` and `CTX_SINCE` mark it: a manifest below
 * major 2 is refused as too old, so the 1.x minors those keys arrived in are never read. A 2.x minor marks its own.
 */
const SINCE = '2.0'

/**
 * One of the built-ins' old names and what it is `now`, since the minor it moved in: `stream` a folder under
 * `streams/` and the stream's name (`quota.reads`), whose facts stay in the old folder for good.
 */
export type LegacyEntry = { kind: 'stream'; old: string; now: string; since: string }

/** The built-ins' old names that outlive 2.0, each with what it is now: the moved streams, whose folders hold what was written. */
export const LEGACY: readonly LegacyEntry[] = [
  { kind: 'stream', old: 'probe.quota', now: 'quota.reads', since: '1.90' },
  { kind: 'stream', old: 'runs', now: 'policies.runs', since: '1.91' },
  { kind: 'stream', old: 'approvals', now: 'policies.approvals', since: '1.91' },
]

/** The entries `kind`'s applier reads. */
export const legacyOf = (kind: LegacyEntry['kind']): LegacyEntry[] => LEGACY.filter((e) => e.kind === kind)

/** The folder a stream (`<cap>.<name>`) keeps its facts in: its old name when it moved there, else its own. */
export const streamFolder = (stream: string): string => legacyOf('stream').find((e) => e.now === stream)?.old ?? stream

/** `id` and `provides`: lowercase words of letters and digits joined by single dashes, 2 to 32 long. */
export const NAME = /^(?=.{2,32}$)[a-z][a-z0-9]*(-[a-z0-9]+)*$/

/**
 * The names no extension may be, id or capability: every first segment the core serves, names it may want, the agent
 * runtimes and the core's subject kinds. A new one arrives at an API minor: a user's extension of that name is then
 * refused until it is renamed, the refusal saying so, and the release's notes name it (`config`, 1.147). A segment the core
 * no longer serves (`probe`, `review`, `policy`, `runs`) stays reserved: freeing a name is an addition any minor can
 * make, and taking one back refuses whoever took it.
 */
export const RESERVED = [
  ...['spawn', 'resume', 'keys', 'submit', 'interrupt', 'resize', 'kill', 'let-go', 'probe', 'reap', 'open', 'reveal', 'edit', 'shell', 'collection', 'review', 'worktree', 'branch', 'tidy', 'config'],
  ...['policy', 'mux', 'schema', 'board', 'origins', 'patterns', 'renderers', 'archive', 'conversations', 'changes', 'screen', 'terminal', 'stats', 'landing', 'runs', 'shelf', 'run', 'r', 'shown', 'x'],
  ...['tower', 'core', 'user', 'extension', 'extensions', 'slot', 'slots', 'fact', 'facts', 'stream', 'streams', 'hook', 'hooks', 'view', 'views', 'region', 'regions'],
  ...['ask', 'asks', 'adds', 'subject', 'subjects', 'command', 'commands'],
  ...['runtime', 'runtimes', 'claude', 'codex', 'opencode'],
  ...['item', 'card', 'floor', 'conversation'],
  ...['messaging', 'crew'],
] as const

/**
 * The capabilities the bundled extensions take, each by an extension of the same id: no other extension has that id,
 * and a user's replaces one by providing it on purpose. A new one that doesn't act once it ships is an addition, so it
 * arrives at an API minor: a user's extension of that id is then refused until it is renamed or provides the capability
 * on purpose, said in the release's notes. One that acts once it ships, changing the system or the user's work unasked (a
 * policy that tidies, a fold that kills), arrives at an API major. A view that draws, and sends only on the user's
 * press, doesn't act: it arrives at a minor.
 */
export const BUNDLED = ['reviews', 'policies', 'quota', 'drafts', 'autotidy', 'floors', 'guides', 'pins', 'themes', 'chat', 'inbox', 'phone', 'tower3d', 'exports', 'comms', 'registries', 'perf', 'quote', 'titles', 'machine'] as const

/**
 * The bundled extensions that ship off: each stays off until the config's `extensions.<id>.off` is `false`. One that
 * would act once it starts ships here, so it arrives at an API minor and acts only once the user turns it on.
 */
export const OFF_UNTIL_ON: readonly (typeof BUNDLED)[number][] = ['registries']


/** Every problem an extension can have, by what it is. */
export const PROBLEM_CODES = ['invalid', 'mismatch', 'too-new', 'too-old', 'unmet', 'cycle', 'conflict', 'skipped', 'failed', 'under-declared', 'not-yet', 'threw', 'shape', 'deprecated', 'slow', 'hook', 'paused', 'contract', 'cli', 'read-past'] as const
export type ProblemCode = (typeof PROBLEM_CODES)[number]

/**
 * Where a problem arose: reading the manifests, starting an extension, halting it, a call of a verb or a read, a fold,
 * a link of a chain it wraps, an answer to a hook, a slot or the board trigger, a launch it contributed to.
 */
export type ProblemLane = 'load' | 'start' | 'halt' | 'verb' | 'read' | 'fold' | 'around' | 'hook' | 'trigger' | 'launch'

/**
 * Why an extension, or a part of it, doesn't run as declared. `error`s keep it from starting, or failed a call; `warn`s
 * leave it running; `info` says how it runs (without an extension it wants). `at`: epoch ms, when it was last found.
 * `count`: how many times. `path`: where in the manifest, `settings.every`.
 */
export type ExtensionProblem = {
  lane: ProblemLane
  level: 'error' | 'warn' | 'info'
  code: ProblemCode
  message: string
  at: number
  count: number
  path?: string
  /** The subject a fold failed on, by its key: `card:<id>`. @since 1.84 */
  subject?: string
}

/**
 * `started`; `refused` at load (its manifest, its versions, its dependencies); `failed` at start; `skipped` because
 * something it requires doesn't run; `off` in the config; `restarting` while it is restarted, its calls unavailable.
 */
export type ExtensionState = 'started' | 'refused' | 'failed' | 'skipped' | 'off' | 'restarting'

/** `system`: a verb or read of the whole system; `project`: one floor's, refused on a floor where its capability is off. */
export type Scope = 'system' | 'project'

/** A name in words, as a menu or the CLI offers it. */
export type Words = { label: string; hint?: string; destructive?: true }

/**
 * A command's words: `icon`, where a renderer draws it as a glyph alone, is one of the core's icons by name (`icons.ts`)
 * or an SVG of its client folder, a path ending `.svg` below it. @since 1.130
 */
export type CommandWords = Words & { icon?: string }

/** A verb's words: `icon` as a command's, where a renderer draws the verb as a glyph alone, its label and hint the tip. @since 2.197 */
export type VerbWords = Words & { icon?: string }

/** A view's words: `icon` as a command's, where a renderer draws the view as a button that opens it (a region of arity `toolbar`). @since 2.49 */
export type ViewWords = Words & { icon?: string }

/** A name on its way out: since its provider's version `since`, with what to `use` instead, qualified, and `why`. */
export type Deprecated = { since: string; use?: string; why?: string }

/** One of an extension's verbs as the board shows it: its qualified name, scope and words. */
export type ExtensionVerb = { name: string; scope: Scope; description?: string; words?: VerbWords; deprecated?: Deprecated }

/** One of an extension's reads as the board shows it: its path below the capability, `GET /<capability>/<path>`. */
export type ExtensionRead = { path: string; scope: Scope; description?: string; deprecated?: Deprecated }

/** One of an extension's session facts as the board shows it: `writable`, who writes it through its door, when it has one. */
export type ExtensionFact = { name: string; description?: string; writable?: Writer[] }

/**
 * One of an extension's own subject kinds as the board shows it: `kind`, qualified (`reviews.thread`), its entries the
 * keyed ones at `list` in its own part of each subject of kind `in`. A kind that only claims links has no `list`
 * (@since 2.198): the board holds none of its subjects. `threads`: its manifest declares that messaging threads open at
its subjects' keys (@since 2.206).
 */
export type ExtensionSubject = { kind: string; in: 'board' | 'floor' | 'card'; list?: string; threads?: true }

/** How many of an extension's problems the board left out, by level. @since 2.%NEXT:tower% */
export type ProblemsLeft = Partial<Record<ExtensionProblem['level'], number>>

/** One of an extension's slots as the board shows it: `slots.ts` says its rule in words and finds its next slot. */
export type ExtensionSlot = { name: string; scope: Scope; when: When }

/**
 * An extension as the board shows it. `id` names the implementation, `provides` the capability every outward name is
 * qualified by. `off`: the floors it is off on, set there or because a capability it requires is. `problems`: errors,
 * then warnings, then notes, each level newest first, at most 20 (ordered by level @since 2.%NEXT:tower%).
 */
export type ExtensionView = {
  id: string
  provides: string
  version: string
  title: string
  bundled: boolean
  /**
   * The folder it is read from, when it has one: the config's `extensions.<id>.path` as written, or the checkout's
   * `extensions/<id>` for a bundled one. @since 2.135
   */
  path?: string
  /** A bundled extension that ships off: it is off until the config's `extensions.<id>.off` is `false`. @since 2.136 */
  offUntilOn?: true
  state: ExtensionState
  off?: string[]
  /** Its settings as they stand on the system, its schema's defaults filled in, when it declares a schema: what every view and renderer reads with `settingsOf`. @since 1.154 */
  settings?: unknown
  /** The settings of each floor that sets its own, by floor, over the system's: `floorSettingsOf` reads them. @since 1.154 */
  floorSettings?: Record<string, unknown>
  /** The settings its schema marks with `x-settings`, drawn in that tab of the settings dialog. @since 2.47 */
  offeredSettings?: OfferedSetting[]
  problems: ExtensionProblem[]
  /** How many problems of each level `problems` left out, when it left any out. @since 2.%NEXT:tower% */
  problemsLeft?: ProblemsLeft
  /** Its manifest's verbs, by qualified name. @since 1.82 */
  verbs: ExtensionVerb[]
  /** Its manifest's reads, by path below its capability. @since 1.126 */
  reads: ExtensionRead[]
  /** Its manifest's session facts, the writable ones with their door at `facts/<name>`. @since 1.126 */
  facts: ExtensionFact[]
  /** Its manifest's client commands, by name: what renderers that import modules run. @since 1.84 */
  commands: ExtensionCommand[]
  /** Its manifest's slots. @since 1.86 */
  slots: ExtensionSlot[]
  /** Its manifest's own subject kinds. @since 1.98 */
  subjects: ExtensionSubject[]
  /** Its manifest's views, each `<provides>/<name>`. @since 1.104 */
  views: ExtensionViewEntry[]
  /** The regions its views declare inside them. @since 1.104 */
  regions: Region[]
  /** The default layout of the regions it declares, by region id, when it gives one. @since 1.114 */
  layout?: Record<string, ExtensionLayoutEntry>
  /** What it adds to the spawn form, when it adds anything. @since 1.87 */
  spawn?: { fields: SpawnFieldView[] }
  /** What it tells the workers, the config's over its manifest's, when either says anything. @since 1.129 */
  guidance?: Guided
  /**
   * Its folder changed on disk since the tower read it: what runs is still what was read, and `extension/restart`
   * (`tower extensions restart <id>`) reads the folder as it is now. Information, not a problem. @since 2.138
   */
  changedOnDisk?: true
  /** Themes by renderer and name. @since 2.156 */
  themes?: Record<string, Record<string, { title: string; file: string }>>
  /** Names of the skills found in its skills directory. @since 2.156 */
  skills?: string[]
  /** Additions by subject, including projected contributions. @since 2.156 */
  adds?: Record<string, Add[]>
  /** The opt-in regions its folds ask their contributions be drawn in, by subject kind (`Region.optIn`). @since 2.204 */
  optsInto?: Record<string, string[]>
  /** The events it listens for. @since 2.156 */
  triggers?: string[]
  /** Collections it keeps. @since 2.156 */
  collections?: string[]
  /** Renderer names listed by the manifest. @since 2.156 */
  renderers?: string[]
  /** Top-level keys in its settings schema. @since 2.156 */
  settingKeys?: string[]
  /**
   * A fingerprint of the shapes of the data it declares, served at `/schema` as `shapes` and by capability at
   * `/schema/shapes/<capability>`: it moves when one of them does, so a reader refetches only that capability's. Left
   * out when it declares none. @since 2.209
   */
  shapesFingerprint?: string
}

/**
 * `GET /schema/shapes/<capability>`: the shapes of the data a running capability declares, by `<capability>/<name>` as
 * `/schema`'s `shapes` holds them, and their fingerprint, as its `board.extensions` entry carries it, when it declares
 * any. @since 2.209
 */
export type ShapesRead = { provides: string; shapesFingerprint?: string; shapes: Record<string, unknown> }

/**
 * What resolving the config makes of one extension, started nothing: `accepted`, it would start; else the state it
 * would be in, `refused`, `skipped` or `off`. `problems`: what loading it finds, those of an accepted one warnings and
 * notes. @since 2.137
 */
export type PreviewOutcome = { id: string; state: 'accepted' | 'refused' | 'skipped' | 'off'; problems: Omit<ExtensionProblem, 'at' | 'count'>[] }

/**
 * `GET /extensions/preview`: a candidate extension resolved with the config as it is now, nothing started: its own
 * outcome, and each other extension whose outcome it would change, with the state it is in without it (`was`). @since 2.137
 */
export type ExtensionPreview = PreviewOutcome & { contributions?: Omit<ExtensionView, 'state' | 'problems' | 'bundled'>; affected: (PreviewOutcome & { was: PreviewOutcome['state'] })[] }

/** The entry holding the settings of `cap`: a provider turned off and replaced by another holds none, whatever its place on the board. */
const settingsHolder = (board: { extensions: readonly ExtensionView[] }, cap: string) => board.extensions.find((e) => e.provides === cap && e.settings !== undefined)

/** The settings of the extension providing `cap`, as they stand on the system. @since 1.154 */
export const settingsOf = (board: { extensions: readonly ExtensionView[] }, cap: string): unknown => settingsHolder(board, cap)?.settings

/** The settings of the extension providing `cap` on one floor: its own where it sets any, else the system's. @since 1.154 */
export const floorSettingsOf = (board: { extensions: readonly ExtensionView[] }, cap: string, floor: string): unknown => {
  const holder = settingsHolder(board, cap)
  return holder?.floorSettings?.[floor] ?? holder?.settings
}

/**
 * A spawn field the form draws, by name: its value goes in a spawn's `x.<cap>.<name>`. `options`: where its choices
 * are, a path into the extension's own floor part (`floor.x.roles.options`), each `{value, label, hint?}`; without one,
 * it is typed. `words.icon`: its glyph, as a command's (@since 2.193), drawn on its chip alone while it is
 * empty, its label the tip.
 */
export type SpawnFieldView = { name: string; words: SpawnFieldWords; options?: string }

/** A spawn field's words: `icon` as a command's. @since 2.193 */
export type SpawnFieldWords = Words & { icon?: string }

/** A spawn field's choice, as an extension's floor part lists it. */
export type SpawnOption = { value: string; label: string; hint?: string }

/**
 * One of an extension's client commands as the board shows it: the export of a module served at `/x/<cap>/<module>`,
 * and `on`, the subject kinds every subject of which is offered it (`item.*`: every collection's items), those whose
 * `value.type` is one of `accepts` (since 1.98) when it has one; `optsOut`, the regions it asks to be left out of, as a
 * view's (since 2.84).
 */
export type ExtensionCommand = { name: string; module: string; export: string; words: CommandWords; on?: string[]; accepts?: string[]; keys?: string[]; optsOut?: string[]; deprecated?: Deprecated }

/**
 * One of an extension's views as the board shows it: `id`, `<provides>/<name>`, the export of a module served at
 * `/x/<cap>/<module>` that mounts it, on the kinds in `on` at the `scales` it draws in, handed the kinds in `shows`;
 * `keys`, its default chords, which `board.keys` holds as they stand. @since 1.104
 */
export type ExtensionViewEntry = {
  id: string
  module: string
  export: string
  on: string[]
  shows?: string[]
  accepts?: string[]
  scales: string[]
  needs?: string[]
  regions?: string[]
  options?: Record<string, unknown>
  words: ViewWords
  keys?: string[]
  tab?: string
  /** The opt-in regions it asks to be offered in (`Region.optIn`): `board.nav`, the tower page's sidebar entries. @since 2.35 */
  optsInto?: string[]
  /** The regions it asks to be left out of, hidden there under every layout (`declaredLayout`): `floor.section`. @since 2.84 */
  optsOut?: string[]
  /** The core view it stands in for: a renderer offering that view as a place to go opens this one in its place (`replacingView`). @since 2.144 */
  replaces?: string
  /** How the region over the page draws it: `fit`, as tall as what it holds, for a short form. Absent, the tall dialog. @since 2.193 */
  size?: 'fit'
}

/** What a fold may contribute beside its own part: the `adds` a manifest's fold declares. */
export const ADDS = ['actions', 'badges', 'tidy', 'lines', 'asks', 'slots', 'marks', 'title', 'hue'] as const
export type Add = (typeof ADDS)[number]

/** How a badge reads, as a card's attention does. */
export const BADGE_TONES = ['quiet', 'working', 'needs', 'offered', 'ready', 'broken'] as const
export type BadgeTone = (typeof BADGE_TONES)[number]

/** A verb offered on a subject with its input (`call`), qualified: `pulse/ping`. Its words its own (since 1.98), else its provider's. */
export type VerbAction = { verb: string; call: unknown; words?: Words }

/** One of the extension's own client commands offered on a subject, by name, with what it is handed as `args`; its words its own (since 1.98), else its command's. */
export type CommandAction = { command: string; args?: unknown; words?: Words }

/** What an extension offers to do on a subject: one of its verbs with its call, or a command a renderer runs. */
export type Action = VerbAction | CommandAction

/**
 * A word shown beside a subject: `href` a page it links to. `icon`: a glyph drawn with it in its ink, one of the core's
 * icons by name or an SVG of its extension's client folder, as a command's `words.icon` is (since 2.36). `usual`: it
 * says what most subjects of its kind are (a worker's default role), so a place that names many subjects close
 * together, such as the authors in Messages, may leave it out, and what differs stands out; the subject's own card,
 * row and head draw it (since 2.125).
 */
export type Badge = { label: string; tone?: BadgeTone; hint?: string; href?: string; icon?: string; usual?: boolean }

/**
 * A mark on lines a worker changed, drawn beside them wherever its Changes are: `repo` named as the Changes name it
 * (the main checkout's folder), `path` from the repo's root, lines `line` to `to` as the file counts them now, `label`
 * what it reads (`n3`), `hint` what it says on hover. `display`: a subject key a click on it shows, for a renderer that
 * can show it. A card's only. @since 1.116
 */
export type Mark = { repo: string; path: string; line: number; to?: number; label: string; tone?: BadgeTone; hint?: string; display?: string }

/**
 * Something a floor's Tidy would do for an extension, by `key`: listed with the core's, applied by its owner. `does`:
 * what applying it does, in a few words; `kind`: what it is, counted, in Tidy's line (`1 landed thread`). `checkout`:
 * the checkout it belongs to (a worktree's name, or `main`), so what acts for that checkout's workers (the autotidy
 * extension) knows it is theirs; the core reads nothing in it (since 1.105). @since 1.94
 */
export type TidyEntry = { key: string; label: string; hint?: string; does?: string; kind?: { one: string; many: string }; checkout?: string }

/**
 * Where going to an ask leads, when that is a view and not the ask's subject: a view by its id, and the core subject's key
 * to open it on, the board with none. A viewer already there is at the ask, so the next one waiting moves past it. @since 1.156
 */
export type AskOpens = { view: string; subject?: string }

/**
 * Something asking for the user, in the attention order beside the waits. `key`: this ask alone, as `Wait.key` names a
 * wait. `subject`: the subject key it is about. `since`, `until`: epoch ms; it is gone past `until`. `sound`: it rings
 * as a wait does, or as an offer. `hint`: more about it in words, which renderers draw on hover (since 1.132).
 */
export type Ask = { key: string; subject: string; title: string; hint?: string; since: number; until?: number; sound: 'wait' | 'offer'; actions: Action[]; opens?: AskOpens }

/** A slot a fold gives its subject: `key`, which of the extension's subjects it is for, and its rule. */
export type FoldedSlot = { key: string; when: When }

/**
 * What a worker is for, drawn as its card's first line above its callsign: `text`, and `by` who set it (`user` or a
 * worker's session) when that is known. A card's only, one per card. @since 2.193
 */
export type Title = { text: string; by?: string }

/**
 * A worker's identity colour on its card: `hue`, one of the design's named hues or `#rrggbb`, which each renderer fits to
 * its theme (`hueOn`, `hueTextOn`); `look`, its title in the colour (`title`, since 2.203) or that and a pastel
 * wash over the card (`wash`), which a card that needs the user never draws. `swatch` is deprecated until 3.0 and drawn
 * as `title`: a dot beside a worker's name is its status. `head`, whether the worker's head (its header, the page's
 * and the phone's) takes the colour too (since 2.203); without it the head is the theme's. A card's only, one
 * per card. @since 2.193
 */
export type Hue = { hue: string; look: 'title' | 'wash' | 'swatch'; head?: boolean }

/** What one fold returns for one subject: its own part `x`, and what it adds to the subject and the board. */
export type Part = { x?: unknown; actions?: Action[]; badges?: Badge[]; tidy?: TidyEntry[]; lines?: string[]; asks?: Ask[]; slots?: FoldedSlot[]; marks?: Mark[]; title?: Title; hue?: Hue }

/** A contribution as the board carries it: tagged with the capability that made it. */
export type Added<T> = T & { cap: string }

export type AddedAction = (VerbAction | CommandAction) & { cap: string }
export type AddedBadge = Badge & { cap: string }
/** A tidy entry, with the capability that adds it. */
export type AddedTidy = TidyEntry & { cap: string }
/** A line an extension adds to a subject, with the capability that adds it. */
export type AddedLine = { text: string; cap: string }
export type AddedSlot = FoldedSlot & { cap: string }
export type AddedMark = Mark & { cap: string }
/** A card's title, with the capability that adds it. @since 2.193 */
export type AddedTitle = Title & { cap: string }
/** A card's hue, with the capability that adds it. @since 2.193 */
export type AddedHue = Hue & { cap: string }

/**
 * What extensions added to one subject, in fold order. `lines`: what `tower whoami` prints for a card's worker.
 * `slots`: a floor's or the board's, which the tower's slot loop fires through each one's `slots['*']`. `marks`: a
 * card's, on the lines its worker changed (@since 1.116). `title`: a card's, the first extension's in fold order to add one
 * (@since 2.193). `hue`: a card's, the first extension's in fold order to add one (@since 2.193).
 */
export type Adds = { actions?: AddedAction[]; badges?: AddedBadge[]; tidy?: AddedTidy[]; lines?: AddedLine[]; slots?: AddedSlot[]; marks?: AddedMark[]; title?: AddedTitle; hue?: AddedHue }

/** An ask as the board carries it: its `key` qualified by its capability, `<cap>:<key>`, and its actions tagged. */
export type BoardAsk = Omit<Ask, 'actions'> & { cap: string; actions: AddedAction[] }

/**
 * What a fold gets beside its subject: `board`, the core's, frozen; `settings`, the floor's (the system's for the
 * board's and a subject on no floor); `own`, its stores on the subject's floor, as `StartCtx.own` reads them: each
 * stream's reduce state (a project stream's on that floor; system streams alone for the board), each collection's
 * parsed items (none for the board), and on a card its facts over the worker's lineage.
 */
export type FoldCtx = {
  now: number
  settings: unknown
  board: Board
  /** The callsign of the worker a session ran as, any session the tower has known, archived ones too. */
  callsignOf: (session: string) => string | undefined
  /**
   * Every card the system holds, the ones the board leaves out included, as the core built them for this board: no
   * extension's part, frozen. What a fold needs of a worker gone from the board, such as when it went home. @since 2.75
   */
  cards(): Card[]
  /**
   * The card of the session `session`, as `cards()` holds it, built alone; none for a session no log holds. A continued
   * session's card names who carries it on (`continuedBy`). @since 2.188
   */
  card(session: string): Card | undefined
  /**
   * The cards `cards()` holds of the workers on duty or gone home at or after `at` (epoch ms): when the user let them go,
   * else when they ended. What a fold needs of the workers gone home lately, built without every card. @since 2.188
   */
  cardsSince(at: number): Card[]
  own: { streams: Record<string, unknown>; collections: Record<string, ParsedItem[]>; facts?: SessionFact[] }
}

/**
 * A fold of one subject kind: pure and synchronous, over frozen inputs. `value` is the thing itself, as the board holds it
 * (a `card` fold takes a `Card`, a `board` fold the `Board`), where a command's `target` is a `Subject` holding it.
 */
export type Fold = (value: any, ctx: FoldCtx) => Part

/** What a subject of an extension's own kind is, by key, as a read of messages names it: its name, and its badges. A key left out is drawn as its link. */
export type SubjectViews = (keys: string[]) => Record<string, { name?: string; badges?: Badge[] }>

/** An item of a collection, as `ctx.collections` lists it. `modifiedAt`: its version, epoch ms. */
export type Item = { id: string; tag: string; size: number; modifiedAt: number }

/** An item with what its collection's `parse` made of it; `undefined` without a `parse`. */
export type ParsedItem = Item & { parsed: unknown }

/**
 * Who a call is for, carried by every call. `t`: `user`, `worker` (`id` its session), `extension` (`id` its capability)
 * or `tower` (`id` the lane: `slot`); an open set, so a `t` a reader doesn't know is the strictest case it knows.
 * `via`: how it arrived. `within`: the qualified verbs this call is a step of, outermost first. Over HTTP the caller is
 * what the CLI's headers claim, not authenticated.
 */
export type Caller = {
  t: 'user' | 'worker' | 'extension' | 'tower' | (string & {})
  id?: string
  /** A `tower` caller's extension, by the capability it provides: a slot's or a board trigger's. @since 2.107 */
  of?: string
  via: 'http' | 'cli' | 'ctx' | 'loop' | (string & {})
  within: string[]
  /**
   * The extension code that makes the call, set by the tower where it runs that code and never taken from a request:
   * the call of a verb's handler is its own extension's, whoever called the verb. Absent for a call no extension's code
   * made. @since 2.209
   */
  as?: Boundary
}

/**
 * Where an extension's code runs, as the tower runs it: `cap` the capability it provides, `at` the manifest's place of
 * what runs (`verbs.<name>`, `reads.<path>`, `answers.<hook>`, `around.<target>`, `triggers.board`, `slots.<name>`), or
 * `start` for code outside them, which `start` and what it registers run. `writer`: the implementation that runs it,
 * `<extension id>@<version>`, so a message an extension wrote still says whose it was once another implementation
 * replaces it; a message written before it carries none, its writer unknown. The rule reads only `cap` and `at`.
 * @since 2.209
 */
export type Boundary = { cap: string; at: string; writer?: string }

/**
 * What a launch contributor is asked about: a spawn, a resume, or a fork (a resume as a new worker). `runtime`: the
 * session's. `hire`: whether a spawn is a worker's hire; `by`: the session of the worker that asked for it, a hire's
 * hirer. A resume or fork is never a hire and has no `by`, as `tower/spawn.gate` weighs it. `model`, `effort`: what a spawn asked for. `fields`: the
 * spawn's values of the extension's own fields.
 * `facts`: the extension's facts over the worker's lineage, a spawn's being the ones about to be logged, a fork's the
 * copies of its source's.
 */
export type LaunchRequest = {
  kind: 'spawn' | 'resume' | 'fork'
  runtime: Runtime
  /** @since 1.166 */
  hire: boolean
  /** @since 1.166 */
  by?: string
  project: string
  /** Where the session runs: on a cut, the worktree it is cut into, which may not exist yet. */
  cwd: string
  model?: string
  effort?: string
  fields?: Record<string, unknown>
  facts: SessionFact[]
}

/**
 * What a launch contributor adds, as intents the session's runtime places. `systemPrompt`: after the tower's brief, its
 * parts together and set apart from the brief and from other contributors' by a rule.
 * `prompt`: after the first prompt. `env`: through the parent-session scrub. `defaults`: a model or effort, when the
 * spawn leaves it out. `args`: a runtime's own flags, each `--flag` or `--flag=value`, placed before the core's.
 * `exempt`: out of the floor's hiring limits, logged as `tower.exempt`. `reportsTo`: the callsign of the worker whose
 * crew it joins, logged as `tower.reports-to`. `stays`, with `reportsTo`: when that lead is sent home, the worker moves up to
 * the lead's own lead instead of going home with it (`crew/move`). `fields`: values for the contributor's own spawn fields the spawn left
 * unset, each parsed by its field's schema and logged as the spawn's are (`tower.x.<cap>.<field>`). `restricts`: the
 * contributor restricted this launch, logged as `tower.restricted`. `prompt`, `defaults`, `exempt`, `reportsTo`, `stays` and
 * `fields` are a spawn's only.
 */
export type LaunchParts = {
  systemPrompt?: string[]
  prompt?: string[]
  /**
   * Placed in Claude's `--settings`, so logged with the session's argv in its log's header, for good: no place for
   * secrets. A key the config's `env` sets refuses the launch.
   */
  env?: Record<string, string>
  defaults?: { model?: string; effort?: string }
  args?: Partial<Record<Runtime, string[]>>
  exempt?: 'hiring'[]
  reportsTo?: string
  /** @since 2.187 */
  stays?: true
  /** @since 1.167 */
  fields?: Record<string, unknown>
  /**
   * What it gave confines the session (a locked-down profile): a resume or fork of the lineage is refused, with the fix,
   * unless this contributor runs on the floor and restricts that launch too, so an extension that is off, broken or
   * throwing never lets the session go on under the user's own settings. @since 2.187
   */
  restricts?: true
}

/** What a launch contributor reads with: the floor's settings, the reads it may make, and its own collections. */
export type LaunchCtx = {
  settings: unknown
  read: StartCtx['read']
  collections: Pick<StartCtx['collections'], 'list' | 'read'>
}

/** The most calls one call may be nested in: a deeper one is refused, its chain named. */
export const MAX_DEPTH = 8

/** A qualified name split at its first `/`: the capability, the core's `tower`, and the provider's own name. */
export const qualifiedOf = (name: string): { cap: string; name: string } | undefined => {
  const at = name.indexOf('/')
  const cap = name.slice(0, at)
  return at > 0 && at < name.length - 1 && (cap === 'tower' || NAME.test(cap)) ? { cap, name: name.slice(at + 1) } : undefined
}

/** The caller of a call made inside the handler of `verb`: the handler's own, with `verb` appended to `within`. */
export const nestedIn = (caller: Caller, verb: string): Caller => ({ ...caller, within: [...caller.within, verb] })

/** Why `caller` may not call `verb`: the call would be nested more than `MAX_DEPTH` deep. */
export const tooDeep = (caller: Caller, verb: string): string | undefined =>
  caller.within.length >= MAX_DEPTH ? `${verb} would be nested more than ${MAX_DEPTH} calls deep: ${[...caller.within, verb].join(' → ')}` : undefined

/** A read's name as the manifest writes it: words and `<param>`s joined by `/`, `beats/<project>`. */
export const READ_PATH = /^[a-z][a-z0-9-]*(\/(<[a-z]+>|[a-z][a-z0-9-]*))*(\/<[a-z]+\.\.\.>)?$/

/** The params a read's name holds, in order: `project` of `beats/<project>`, `file` of `raw/<file...>`. */
export const paramsOf = (read: string): string[] => [...read.matchAll(/<([a-z]+)(?:\.\.\.)?>/g)].map((m) => m[1])

/**
 * The params of `read` in a request's path below its capability, decoded; `undefined` when the path isn't the read's.
 * A trailing rest param (`<file...>`) takes every segment left, one or more, joined by `/`, each decoded.
 */
export const matchRead = (read: string, path: string): Record<string, string> | undefined => {
  const parts = read.split('/')
  const got = path.split('/')
  const rest = /^<([a-z]+)\.\.\.>$/.exec(parts.at(-1)!)?.[1]
  if (rest === undefined ? parts.length !== got.length : got.length < parts.length) return undefined
  const params: Record<string, string> = {}
  for (const [i, part] of parts.entries()) {
    if (rest !== undefined && i === parts.length - 1) {
      const tail = got.slice(i)
      if (tail.some((segment) => !segment)) return undefined
      params[rest] = tail.map(decodeURIComponent).join('/')
      continue
    }
    const param = /^<([a-z]+)>$/.exec(part)?.[1]
    if (param === undefined ? part !== got[i] : !got[i]) return undefined
    if (param !== undefined) params[param] = decodeURIComponent(got[i])
  }
  return params
}

/**
 * Another capability's verbs and reads as functions, made from its provider's manifest: `deps.chime.ring(input)` is
 * `ctx.call('chime/ring', input)`, and `deps.chime.read['rings/<project>'](params, query)` is `ctx.read('chime/rings/<project>', …)`.
 */
export type Client = { read: Record<string, (params?: Record<string, string>, query?: Record<string, string>) => Promise<unknown>> } & Record<
  string,
  (input?: unknown) => Promise<unknown>
>

/**
 * A session fact `tower.x.<cap>.<name>` as an extension reads it: `name`, the part after `tower.x.<cap>.`; `at`, epoch
 * ms; `session`, the session that logged it. `by`: who wrote it, `user` or a worker's session, on a fact written through
 * its door or given on a spawn's field (@since 2.193); none on one the extension logged itself.
 */
export type SessionFact = { name: string; value: unknown; at: number; session: string; by?: string }

/**
 * One answer to a hook, by the capability that gave it: its answer, checked against the hook's `answer` schema, or why
 * there is none (an `ApiError` it chose, `internal` when it threw or answered off the schema, `unavailable` while it restarts).
 */
export type Answered<A = unknown> = { cap: string; ok: true; answer: A } | { cap: string; ok: false; code: string; message: string }

/**
 * A command `ctx.run` ran to its end: `exit` its code, `null` when a signal ended it (`signal`); `timedOut` when the
 * tower killed it at its timeout. Each stream is kept up to 64 KiB, stdout's beginning and stderr's end.
 */
export type RunResult = { exit: number | null; signal?: string; stdout: string; stderr: string; ms: number; timedOut: boolean }

/** Where a stream is: a `project` stream's facts are each floor's own; a `system` stream's are the tower's. */
export type StreamAt = { project?: string }

/** What `start` gets: who it is, its settings, timers and a log the tower clears and closes at halt, the board, and the calls. */
export type StartCtx = {
  /** @since 1.81 */
  id: string
  /** @since 1.81 */
  provides: string
  /** @since 1.81 */
  version: string
  /** The extension's folder. @since 1.81 */
  dir: string
  /**
   * `<root>/installations/`, shared by every extension: where installations live, the versions of extensions a registry
   * put in place, each a folder written once, never edited, and removed when nothing names it. Stored state, not a
   * cache. The tower doesn't make it. @since 2.139
   */
  installationsDir: string
  /**
   * `<root>/cache/x/<capability>/`, its own: what it computed or fetched to skip doing it again, which the user may delete
   * at any time, so nothing in it is the only copy of anything. It outlives every version of the extension and passes to
   * what replaces its capability, so what is kept there is keyed by the code or format that made it. The tower doesn't
   * make it. @since 2.139
   */
  cacheDir: string
  /** @since 1.81 */
  tower: { version: string }
  /** The system's settings, parsed by the manifest's `settings` schema; `undefined` without one. @since 1.81 */
  settings: unknown
  /** A floor's settings, shallow-merged over the system's and parsed by the same schema, as the config holds them now. @since 1.81 */
  settingsOf(project: string): unknown
  /** Whether it is on, on that floor, as the config says now. @since 1.81 */
  on(project: string): boolean
  /** Calls `fn` every `ms` until halt. A throw goes to the tower's log. @since 1.81 */
  every(ms: number, fn: () => void | Promise<void>): void
  /** A line in the tower's log, tagged with the id. @since 1.81 */
  log(message: string): void
  /** Aborted as its halt begins, before the calls under way are let end. @since 1.81 */
  signal: AbortSignal
  /** The board as it is now. @since 1.81 */
  board(): Board
  /**
   * Calls a verb through the tower's one dispatch by its qualified name: the core's (`tower/spawn`), its own, and those of
   * what it requires or wants (`chime/ring`). Resolves to the verb's reply, or to an `ApiError` as a value. @since 1.82
   */
  call(verb: string, input?: unknown): Promise<unknown>
  /**
   * Reads by qualified name (`tower/conversations/<id>`, `chime/rings/<project>`) what `call` reaches. A core read that
   * serves a file (`tower/shown/…`, `tower/shelf/…`, `tower/collection/…`) answers a text file's text as a string, and
   * any other file as `ReadBytes`, up to `READ_BYTES_LIMIT` (@since 2.94; before, refused as `invalid`). @since 1.82
   */
  read(read: string, params?: Record<string, string>, query?: Record<string, string>): Promise<unknown>
  /** Each capability it requires, and each it wants (`undefined` while missing), as functions. @since 1.82 */
  deps: Record<string, Client | undefined>
  /**
   * Raises one of its own hooks by name: the payload checked against its schema, then each answerer's answer, in fold
   * order, each on its own. What a failed answer does to the call raising it is the hook's `failure`. @since 1.85
   */
  raise(hook: string, payload: unknown): Promise<Answered[]>
  /** Its own streams, each fact checked against its code's schema; a stream's months are read in a window of epoch ms. @since 1.83 */
  streams: {
    append(stream: string, at: StreamAt, code: string, fact: unknown): Promise<void>
    read(stream: string, at: StreamAt, window?: { from?: number; to?: number }): AsyncIterable<StreamFact>
  }
  /** Logs `tower.x.<cap>.<name>` in a session's log, its value checked against the fact's schema. @since 1.83 */
  facts: { append(session: string, name: string, value: unknown): Promise<void> }
  /**
   * Its own collections, on floors where it is on, and its tower-wide ones with the project `_tower` (since 2.13):
   * the only writer of those it owns. @since 1.83
   */
  collections: {
    list(project: string, name: string): Item[]
    read(project: string, name: string, id: string): Promise<string>
    create(project: string, name: string, item: { name: string; ext: string; content: string }): Promise<Item>
    /** Refused when the item changed since `modifiedAt`. */
    write(project: string, name: string, id: string, content: string, modifiedAt: number): Promise<Item>
    /** An item by an id of its owner's, made or replaced whole. @since 1.93 */
    put(project: string, name: string, id: string, content: string): Promise<Item>
    /** An item moved to the id `to`, in one step: refused when `to` is taken. @since 1.94 */
    rename(project: string, name: string, id: string, to: string): Promise<Item>
    delete(project: string, name: string, id: string): Promise<void>
  }
  /**
   * Runs a command to its end from `cwd`: its env the tower's with the parent session scrubbed, `env` set over it (since
   * 1.90), its process group killed by pid at `timeoutMs` (60 s when left out) and at halt. Rejects when it can't start.
   * @since 1.86
   */
  run(argv: string[], opts: { cwd: string; timeoutMs?: number; stdin?: string; env?: Record<string, string> }): Promise<RunResult>
  /**
   * Jobs owned by the capability (`tower/job/start`, `tower/job/cancel`): a command run to its end by the jobs daemon,
   * outside the tower, so it outlives a restart of the tower or the extension, which `run` does not. What happened to it
   * is on the board's `jobs`; a reaction reads it there and records what it did in a stream of its own. `argv` is kept
   * in the jobs log, read by every renderer and worker; `env` and the output never are. Each rejects with an Error whose
   * `code` is the API's. @since 1.149
   */
  jobs: {
    start(argv: string[], opts: { cwd: string; env?: Record<string, string>; label: string }): Promise<{ id: string }>
    cancel(id: string): Promise<void>
  }
  /**
   * How the config starts a session of `runtime`, as it says now, by its default command: the one a spawn naming none
   * gets. The command before the arguments the tower adds, and the env set over the scrubbed one. What runs the runtime
   * outside a session (`ctx.run`) runs it the same way. A runtime the tower doesn't know throws. @since 1.90
   */
  runtime(runtime: Runtime): { argv: string[]; env: Record<string, string> }
  /**
   * Every command the config names for `runtime`, as it says now, in `argv`'s order, the default first, each as `runtime`
   * says one; `name`, absent when `argv` is the single array. A runtime the tower doesn't know throws. @since 1.152
   */
  commands(runtime: Runtime): { name?: string; argv: string[]; env: Record<string, string> }[]
  /** Its own stores as the tower folds them, read-only: what folds get as `own`. @since 1.83 */
  own: {
    /** A stream's `reduce` state: a `project` stream's on that floor; its `init` before any fact. */
    streams(name: string, project?: string): unknown
    /** A collection's items on a floor, each with its `parse` result, parsed again only when its file changes. */
    collections(project: string, name: string): ParsedItem[]
    /** Its facts in the session's lineage, oldest first, each once. */
    facts(session: string): SessionFact[]
  }
}

/**
 * A stream's fold: `step` takes each fact in order, from `init`. The state it gets is frozen, shared by every reader:
 * it returns a new one. A stream is its capability's, so it may hold facts another implementation wrote: `step` gets
 * only those that hold to its own manifest's schema for their code, and the rest are read past, counted as a
 * `read-past` problem. @since 2.208
 */
export type Reduce = { init: unknown; step(state: any, fact: StreamFact): unknown }

/**
 * A file a core read serves, of a type that isn't text, as `ctx.read` answers it: its media type and its bytes, for a
 * file of at most `READ_BYTES_LIMIT`. @since 2.94. Also what a read declaring `serves: "bytes"` answers, of any size,
 * and what `ctx.read` of such a read gives back. @since 2.95
 */
export type ReadBytes = { t: 'bytes'; type: string; bytes: Uint8Array }

/**
 * The most `ctx.read` answers of a file that isn't text, in bytes: 20 MB, the most the user lets an export take from one
 * file. A larger one is refused as `invalid`, its size and this limit named; GET of the read's path serves it whole.
 * @since 2.94
 */
export const READ_BYTES_LIMIT = 20 * 1024 * 1024

/** What a verb's or read's handler gets: the ctx, whose calls carry the handler's caller with its verb in `within`. */
export type CallCtx = StartCtx & {
  /** Who the call is for. @since 1.82 */
  caller: Caller
  /** Every card the system holds, the ones the board leaves out included, as the core builds them: no extension's part. @since 1.107 */
  cards(): Card[]
  /** The card of the session `session`, as `cards()` holds it, built alone; none for a session no log holds. @since 2.188 */
  card(session: string): Card | undefined
  /** The cards `cards()` holds of the workers on duty or gone home at or after `at` (epoch ms), as `FoldCtx.cardsSince`. @since 2.188 */
  cardsSince(at: number): Card[]
}

/** A verb's handler: its input parsed by the manifest's schema, its reply checked against it. */
export type VerbHandler = (input: any, ctx: CallCtx) => unknown

/** A read's handler: its path's params, and its query parsed by the manifest's schema; its reply checked against it. */
export type ReadHandler = (req: { params: Record<string, string>; query: any }, ctx: CallCtx) => unknown

/**
 * A link of the chain around a verb or hook: it calls `next` with the input to pass on (parsed again by the target's
 * schema), or answers without calling it. What it answers is checked against the target's reply; a throw fails the call.
 */
export type AroundHandler = (input: any, next: (input: unknown) => Promise<unknown>, ctx: CallCtx) => unknown

/** An answer to a hook: the payload, as its schema parsed it; what it returns is checked against the hook's `answer`. */
export type AnswerHandler = (payload: any, ctx: CallCtx) => unknown

/**
 * A slot as its handler gets it: the slot's `name`, `at` (epoch ms), the floor of a `project`-scoped slot, and `key`,
 * the subject a fold's slot is for.
 */
export type Slot = { name: string; at: number; project?: string; key?: string }

/** What fires at a slot, called as the tower for its extension (`{t: 'tower', id: 'slot', of: <capability>, via: 'loop'}`). */
export type SlotHandler = (slot: Slot, ctx: CallCtx) => void | Promise<void>

/** A call a trigger asks for: a verb by its qualified name, and its input. */
export type TriggerCall = { verb: string; input?: unknown }

/**
 * The board trigger: the calls a change between two boards asks for, pure and synchronous. Both boards are frozen, and
 * hold only the floors where its capability is on.
 */
export type BoardTrigger = (prev: Board, next: Board) => TriggerCall[]

/**
 * What `start` returns: a handler for every verb and read the manifest declares, no more and no fewer, and `halt`, called
 * before the tower clears what ctx opened. A handler answers an `ApiError` (`{t: 'error', code, message}`) to refuse.
 */
export type Started = {
  /** @since 1.82 */
  verbs?: Record<string, VerbHandler>
  /** @since 1.82 */
  reads?: Record<string, ReadHandler>
  halt?: () => void | Promise<void>
  /** Per collection, what an item's text means, cached by its version. @since 1.83 */
  parse?: Record<string, (text: string, item: Item) => unknown>
  /** Per stream, its fold. @since 1.83 */
  reduce?: Record<string, Reduce>
  /** Per subject kind its manifest folds, its fold. @since 1.84 */
  folds?: Record<string, Fold>
  /**
   * Per subject kind of its own whose manifest claims `links`, what a read of messages says of each key named:
   * synchronous, answered from what it already holds, never a call out. Being called is how it learns that someone
   * reads those subjects now. @since 2.196. Also per kind with a `list`: a key it names is drawn by that name over its
   * board entry's, and never as gone when the board holds no entry for it (since 2.207).
   */
  views?: Record<string, SubjectViews>
  /** A link per verb or hook its manifest's `around` names. @since 1.85 */
  around?: Record<string, AroundHandler>
  /** An answer per hook its manifest's `answers` names. @since 1.85 */
  answers?: Record<string, AnswerHandler>
  /** Per slot its manifest declares, what fires at it, and `'*'` for the slots its floor and board folds give. @since 1.86 */
  slots?: Record<string, SlotHandler>
  /** What a board change asks for, when its manifest declares `triggers.board`. @since 1.86 */
  board?: BoardTrigger
  /** Its launch contributor, when its manifest says `spawn.launch`: called for every spawn, resume and fork on floors where it is on. @since 1.87 */
  launch?: (request: LaunchRequest, ctx: LaunchCtx) => LaunchParts | Promise<LaunchParts>
}

/** The default export of an extension's server module. */
export type Start = (ctx: StartCtx) => Started | Promise<Started>

/** Each ctx member by lane, with the minor it arrived in: the `ctx` list of `test/served-exports.json`. */
type SinceOf<T> = {
  [K in keyof T]-?: T[K] extends (...args: never[]) => unknown
    ? string
    : T[K] extends AbortSignal | readonly unknown[]
      ? string
      : T[K] extends object
        ? string extends keyof T[K]
          ? string
          : SinceOf<T[K]>
        : string
}

export const CTX_SINCE: {
  start: SinceOf<StartCtx>
  call: SinceOf<Pick<CallCtx, 'caller' | 'cards' | 'card' | 'cardsSince'>>
  fold: SinceOf<Omit<FoldCtx, 'board'>> & { board: string }
  launch: SinceOf<LaunchCtx>
} = {
  start: {
    id: SINCE,
    provides: SINCE,
    version: SINCE,
    dir: SINCE,
    installationsDir: '2.139',
    cacheDir: '2.139',
    tower: { version: SINCE },
    settings: SINCE,
    settingsOf: SINCE,
    on: SINCE,
    every: SINCE,
    log: SINCE,
    signal: SINCE,
    board: SINCE,
    call: SINCE,
    read: SINCE,
    deps: SINCE,
    raise: SINCE,
    streams: { append: SINCE, read: SINCE },
    facts: { append: SINCE },
    collections: { list: SINCE, read: SINCE, create: SINCE, write: SINCE, put: SINCE, rename: SINCE, delete: SINCE },
    own: { streams: SINCE, collections: SINCE, facts: SINCE },
    run: SINCE,
    jobs: { start: SINCE, cancel: SINCE },
    runtime: SINCE,
    commands: SINCE,
  },
  call: { caller: { t: SINCE, id: SINCE, of: '2.107', via: SINCE, within: SINCE, as: '2.209' }, cards: SINCE, card: '2.188', cardsSince: '2.188' },
  fold: { now: SINCE, settings: SINCE, board: SINCE, callsignOf: SINCE, cards: '2.75', card: '2.188', cardsSince: '2.188', own: { streams: SINCE, collections: SINCE, facts: SINCE } },
  launch: { settings: SINCE, read: SINCE, collections: { list: SINCE, read: SINCE } },
}

/** The keys `start` may return. */
export const STARTED_KEYS = ['halt', 'verbs', 'reads', 'parse', 'reduce', 'folds', 'views', 'around', 'answers', 'slots', 'board', 'launch'] as const

const sinceAt =
  (version: string) =>
  <T extends z.ZodType>(schema: T) =>
    schema.meta({ 'x-since': readStamps(version) })
const since = sinceAt(SINCE)
const since213 = sinceAt('2.13')
const since230 = sinceAt('2.30')
const since282 = sinceAt('2.82')
const since285 = sinceAt('2.85')
const since287 = sinceAt('2.87')
const since295 = sinceAt('2.95')
const sinceNext = sinceAt('2.193')
const sinceMessage = sinceAt('2.209')

const Name = z
  .string()
  .regex(NAME, 'lowercase words of letters and digits joined by single dashes, 2 to 32 long')
  .refine((name) => !(RESERVED as readonly string[]).includes(name), { message: 'a name the core keeps (RESERVED at /schema): rename it' })
  .meta({ not: { enum: [...RESERVED] } })
const Capability = z.string().regex(NAME, 'a capability: lowercase words of letters and digits joined by single dashes')
const Version = z.string().regex(/^(0|[1-9]\d*)\.(0|[1-9]\d*)$/, '"major.minor", such as "1.0"')
const Path = z
  .string()
  .min(1)
  .regex(/^(?!\/)(?!.*\.\.)/, 'a path inside the folder: relative, without ".."')
const Schema = z.record(z.string(), z.unknown()).describe('A JSON Schema 2020-12, as /schema serves the API\'s.')

const Brief = z.string().min(1).max(200).regex(/^[^\n]*$/, 'one line')
const Full = z.string().min(1).max(4000)
const Guidance = z.strictObject({
  brief: since(Brief.describe('One line a worker reads in `tower whoami`: what the extension is for and when to reach for it.')),
  full: since(Full.optional().describe('What `tower x <capability>` prints: when to use it, when not, and how, with the exact commands. Markdown.')),
})

/** What the config sets over an extension's guidance: `brief` and `full` replace the manifest's, `also` is added after the full text. */
export const GuidanceConfig = z.strictObject({ brief: Brief.optional(), full: Full.optional(), also: Full.optional() })
export type GuidanceConfig = z.infer<typeof GuidanceConfig>

/** An extension's guidance for agents as the tower serves it: the manifest's, with the config's over it. */
export type Guided = { brief: string; full?: string }
const SubjectKind = z.string().regex(/^(card|floor|board|conversation|shown|collection|shelf|item\.[a-z][a-z0-9.-]*|collection\.[a-z][a-z0-9-]*|[a-z][a-z0-9]*(-[a-z0-9]+)*\.[a-z][a-z0-9-]*)$/)
const Words = z.strictObject({ label: since(z.string()), hint: since(z.string().optional()), destructive: since(z.literal(true).optional()) })
/** A name in words as a manifest or a fold's action gives them. */
export const WordsShape = Words
/** A glyph as a command's words or a badge name it: one of the core's icons, or an SVG of the extension's client folder. */
export const IconShape = z.union([
  z.enum(Object.keys(ICON) as [keyof typeof ICON, ...(keyof typeof ICON)[]]).describe("One of the core's icons, by name: ICON of /lib/view.js."),
  z.string().regex(SVG_PATH, 'a core icon name, or a path ending .svg below the client folder').describe('An SVG of its client folder, below it: drawn as a mask in the ink of the control it marks.'),
])
const CommandWordsShape = Words.extend({ icon: since(IconShape.optional().describe('Its glyph, where a renderer draws the command as an icon alone, its label and hint the tip.')) })
const ViewWordsShape = Words.extend({ icon: sinceAt('2.49')(IconShape.optional().describe('Its glyph, where a renderer draws the view as a button that opens it (a region of arity toolbar), its label the tip.')) })
const Word = z.string().regex(/^[a-z][a-z0-9.-]{0,47}$/, 'a lowercase word of letters, digits, dots and dashes, at most 48 long')
const Chords = z.array(
  z.string().superRefine((chord, ctx) => {
    const problem = chordProblem(chord)
    if (problem) ctx.addIssue({ code: 'custom', message: problem })
  }),
)
const MediaTypes = z.array(z.string().regex(/^[a-z]+\/([a-z0-9][a-z0-9.+-]*|\*)$/, 'a media type, text/markdown, or a top-level type\'s every subtype, image/*')).min(1)
/**
 * A viewer subject's kind, which only a renderer page holds (a file of a worker's checkout, lines picked in its
 * Changes, a brief's prompt or answer, a document's section or sub-section, text picked in a document, a tab of the settings dialog,
 * a renderer the tower serves, framed on the page's stage, a composer and the draft it writes)
 * or one command's limits, which the board carries with no place for a fold's part: views, commands and regions are on
 * one, and no fold is.
 */
const ViewerKind = z.union([since(z.literal('file')), since(z.literal('lines')), since(z.enum(['said', 'section'])), since(z.literal('passage')), sinceAt('2.47')(z.literal('settings')), sinceAt('2.73')(z.literal('subsection')), sinceAt('2.84')(z.literal('limits')), sinceAt('2.114')(z.literal('renderer')), sinceAt('2.161')(z.literal('doc')), sinceAt('2.162')(z.literal('document')), sinceAt('2.175')(z.enum(['thread', 'direct'])), sinceAt('2.190')(z.literal('message')), sinceAt('2.201')(z.literal('composer'))])
/** A kind a view or a command is on: a board subject's or a viewer subject's. */
const OnKind = z.union([SubjectKind, z.literal('item.*'), ViewerKind])
const Kinds = z.array(OnKind).min(1)
const ReadPath = z.string().regex(READ_PATH, 'words and <param>s joined by /, such as rings/<project>, the last maybe a rest param, raw/<file...>')
const Scope = z.enum(['system', 'project'])
const Deprecated = z.strictObject({
  since: since(Version.describe("The provider's version it was deprecated in.")),
  use: since(z.string().optional().describe('What to use instead, qualified: chime/ring.')),
  why: since(z.string().optional()),
})
const OptsOut = sinceAt('2.84')(
  z
    .array(z.string().regex(REGION_ID))
    .min(1)
    .optional()
    .describe('The regions it is not offered in, by id, though they would draw it: where its extension already has a way in, or it would crowd the rest. A user whose layout names it in that region\'s order has it drawn.'),
)
const Cli = z.strictObject({
  stdin: since(z.string().min(1).optional().describe('The string field that receives stdin verbatim when it is a pipe or a file; without it the word takes nothing on stdin.')),
  positional: since(z.array(z.string().min(1)).min(1).optional().describe('The fields taken without a flag, in order; only the last may be an array, which takes all that is left.')),
  print: since(z.string().min(1).optional().describe('The reply field to print, a string or lines; without it the reply prints as JSON.')),
  usage: since(z.string().min(1).optional().describe('Its one line of usage, starting with its word; made from its fields when left out.')),
  word: since(Word.optional().describe('What it is typed as under `tower x <capability>`: a verb that types better under another name, or a read, which is a word only when it names one.')),
})
/** The `x.<provides>` block a message written at a manifest place carries: none declared, its code writes none. */
const MessageShape = sinceMessage(
  Schema.optional().describe(
    "The JSON Schema of the `x.<provides>` block each message its code posts or replies carries: a block it writes off this shape, or where none is declared, is refused (warned for a manifest requiring a tower before this key).",
  ),
)
const Verb = z.strictObject({
  input: since(Schema.describe("The input's JSON Schema: a project-scoped verb's requires `project`, a string.")),
  message: MessageShape,
  reply: since(Schema),
  scope: since(Scope.describe("`project`: refused on a floor where the capability is off, the floor its input's `project`.")),
  description: since(z.string().optional()),
  words: since(Words.extend({ icon: sinceAt('2.197')(IconShape.optional().describe('Its glyph, where a renderer draws the verb as an icon alone, its label and hint the tip.')) }).optional()),
  deprecated: since(Deprecated.optional()),
  cli: since(Cli.optional().describe('How it is typed under `tower x <capability>`, beyond the flags its input gives it with no declaration.')),
})
const Read = z.strictObject({
  query: since(Schema.optional().describe("The query's JSON Schema; every value arrives as a string.")),
  message: MessageShape,
  reply: since(Schema.optional().describe('Its reply\'s JSON Schema: required, unless it serves a file or bytes.')),
  serves: since(
    z
      .union([z.literal('file'), since295(z.literal('bytes'))])
      .optional()
      .describe("`file`: its handler answers `{file}`, an absolute path, which the tower serves sandboxed as it serves a shown file; which paths it serves is the handler's to confine. `bytes` (since 2.95): its handler answers `ReadBytes`, bytes it made, which the tower sends with their type under the same sandbox headers."),
  ),
  scope: since(Scope.describe("`project`: refused on a floor where the capability is off, the floor its `<project>` param, or its query's `project`.")),
  description: since(z.string().optional()),
  deprecated: since(Deprecated.optional()),
  cli: since(Cli.optional().describe('Makes it a word under `tower x <capability>`, named by `word`: its flags are its path\'s params and its query\'s fields.')),
})
/** A verb or read by its provider's capability, the core as `tower`: `reviews/append`, `tower/collection/<project>/<collection>/<item>`. */
const Qualified = z
  .string()
  .regex(/^[a-z][a-z0-9]*(-[a-z0-9]+)*(\/(<[a-z]+>|[a-z][a-z0-9.-]{0,47}))+$/, 'a verb or read qualified by its capability: reviews/append, tower/board')
const Door = z.union([
  Qualified.describe('The verb or read others reach the store by.'),
  z.strictObject({ none: since(z.string().min(1).describe('Why the domain has no such act.')) }),
])
const Doors = z.strictObject({ list: since(Door), read: since(Door), create: since(Door), edit: since(Door), delete: since(Door) })
const Collection = z
  .strictObject({
    label: since(z.string()),
    description: since(z.string()),
    owned: since(z.boolean().optional().describe('Only its owner writes it: the generic writes are refused, naming the create door.')),
    doors: since(Doors.optional().describe('How others reach it: each a verb or read, or why the domain has none. An owned collection declares all five.')),
    palette: since285(z.boolean().optional().describe("Its items are listed in a renderer's palette, by title, each opening where the renderer displays it.")),
    order: since285(z.number().optional().describe("Where its tray sorts among its floor's: the lowest first, those with none after. The viewer's layout outweighs it.")),
    scope: since213(
      z
        .literal('system')
        .optional()
        .describe("`system`: one tower-wide collection, kept under the collections root's `_tower/`, on no floor. Unset, it joins each floor the extension is on."),
    ),
  })
  .refine((c) => c.scope === undefined || (c.palette === undefined && c.order === undefined), { message: 'a tower-wide collection is on no floor: it takes no palette and no order', path: ['scope'] })
  .refine((c) => !c.owned || c.doors !== undefined, { message: 'an owned collection declares its doors: list, read, create, edit, delete', path: ['doors'] })
  .meta({ if: { properties: { owned: { const: true } }, required: ['owned'] }, then: { required: ['doors'] }, not: { required: ['scope'], anyOf: [{ required: ['palette'] }, { required: ['order'] }] } })
const Stream = z.strictObject({
  scope: since(z.enum(['system', 'project']).describe("`system`: the tower's one stream; `project`: one per floor.")),
  description: since(z.string().optional()),
  facts: since(
    z
      .record(
        z.string().regex(/^[a-z]$/, 'a fact code is one lowercase letter'),
        z.strictObject({
          schema: since(Schema),
          kind: since(Qualified.optional().describe(`A kind the core folds, its facts holding to the kind's schema too: ${FACT_KINDS.join(', ')}.`)),
          description: since(z.string().optional()),
        }),
      )
      .describe('Its fact codes, each with the JSON Schema its facts hold to.'),
  ),
  doors: since(z.strictObject({ read: since(Door), append: since(Door) }).optional().describe('How others read it and append to it, through its owner.')),
})
/** What a writable fact's door is named by below its capability, before the fact's name: `tabline/facts/line`. A verb's name holds no `/`, so none takes it. */
export const FACT_DOOR = 'facts/'

/**
 * Who may write a fact through its door: `user`, a caller with no session; `self`, a worker writing its own; `workers`,
 * any worker on any worker's session, its own included (@since 2.193).
 */
export const WRITERS = ['user', 'self', 'workers'] as const
export type Writer = (typeof WRITERS)[number]
const Fact = z.strictObject({
  schema: since(Schema),
  description: since(z.string().optional()),
  writable: since(
    z
      .array(z.union([since(z.enum(['user', 'self'])), sinceNext(z.literal('workers'))]))
      .min(1)
      .refine((by) => new Set(by).size === by.length, { message: 'each writer once' })
      .optional()
      .describe(
        'Who writes it through its door, POST /<capability>/facts/<name>: user, a caller with no session; self, a worker writing its own; workers, any worker on any worker\'s session, its own included.',
      ),
  ),
})
const Hook = z.strictObject({
  payload: since(Schema.describe('What the provider raises it with.')),
  answer: since(Schema.describe('What each answerer answers.')),
  failure: since(z.enum(['refuses', 'reported']).describe('What a failed answer does to the call that raised the hook: refuses it, or is named in its reply.')),
  description: since(z.string().optional()),
  deprecated: since(Deprecated.optional()),
})
const Around = z.strictObject({
  before: since(z.array(Capability).optional().describe('The capabilities whose links it runs outside of: it sees the input before them and the reply after.')),
  after: since(z.array(Capability).optional().describe('The capabilities whose links it runs inside of.')),
  message: MessageShape,
})
const Cron = z.string().superRefine((cron, ctx) => {
  const problem = cronProblem(cron)
  if (problem) ctx.addIssue({ code: 'custom', message: problem })
})
const Period = z
  .string()
  .regex(/^\d+(s|m|h)$/)
  .superRefine((every, ctx) => {
    const problem = periodProblem(every)
    if (problem) ctx.addIssue({ code: 'custom', message: problem })
  })
export const WhenShape = z.union([
  z.strictObject({
    cron: since(z.array(Cron).min(1).describe('Crons in the subset the tower says in words: their slots are the union of theirs.')),
    tz: since(z.string().refine(isZone, 'an IANA zone, like Europe/Lisbon').optional().describe("The zone the crons are read in; the tower machine's when left out.")),
  }),
  z.strictObject({
    every: since(
      Period.describe("A period aligned to the UTC clock: 5m fires at each multiple of 5 minutes since the epoch. The tower's 30 s loop bounds it: below 30s fires at most every 30 s."),
    ),
  }),
])
const SlotSpec = z.strictObject({
  when: since(WhenShape.describe('Its slots: crons, or a period.')),
  message: MessageShape,
  scope: since(Scope.optional().describe('`system`: one slot for the tower, the default; `project`: one per floor where it is on, the floor named.')),
})
const Check = z
  .strictObject({
    words: since(Words.describe('What it checks, as `tower doctor` prints it.')),
    run: since(z.array(z.string()).min(1).optional().describe('A command run from its folder, env scrubbed, killed at 10 s: exit 0 passes.')),
    read: since(ReadPath.optional().describe('One of its reads that takes no params: it passes when it answers. The tower must be up.')),
    fix: since(z.string().optional().describe('What to do when it fails.')),
  })
  .refine((c) => (c.run === undefined) !== (c.read === undefined), { message: 'a check holds exactly one of run and read' })
  .meta({ oneOf: [{ required: ['run'] }, { required: ['read'] }] })

/** How others reach a store: a verb or read qualified by its capability, or why the domain has no such act. */
export type Door = string | { none: string }
export type Doors = { list: Door; read: Door; create: Door; edit: Door; delete: Door }
export type Collection = z.infer<typeof Collection>
/** A line `tower doctor` prints: a command run from the extension's folder, or one of its reads. */
export type Check = z.infer<typeof Check>

const SubjectDecl = z.strictObject({
  description: since(z.string().optional()),
  in: since(z.enum(['board', 'floor', 'card']).describe('Where its subjects sit: in its own part of the board, a floor or a card.')),
  list: since(
    z
      .string()
      .min(1)
      .optional()
      .describe('The array in its own x at `in` whose entries are the subjects; each has a `key`. A kind that claims `links` may leave it out (since 2.198): the board then holds none of its subjects, and its `views` name them.'),
  ),
  links: sinceAt('2.196')(
    z
      .array(z.string().regex(/^https:\/\/[a-z0-9.-]+(\/(:[a-z]+|[A-Za-z0-9._~-]+))+$/, 'https://<host>/<segment or :name>/…'))
      .min(1)
      .optional()
      .describe('URLs it claims as its subjects, wherever a message links one: `https://github.com/:owner/:repo/pull/:n` reads as `<cap>.<kind>:<in>/github.com/<owner>/<repo>/<n>`.'),
  ),
  threads: sinceAt('2.206')(
    z
      .boolean()
      .optional()
      .describe("Whether messaging threads open at its subjects' keys, as at a channel's: `tower m send <cap>.<kind>:<key>` posts there, and anyone may follow it. A kind that leaves it out is talked about elsewhere, linked from the words."),
  ),
})
  .refine((s) => s.list !== undefined || s.links !== undefined, { message: 'a subject kind declares the list its subjects sit in, the links it claims, or both' })
  .meta({ anyOf: [{ required: ['list'] }, { required: ['links'] }] })
const Projection = z.strictObject({
  from: since(z.string().regex(/^fact:[a-z][a-z0-9.-]{0,47}$/, 'fact:<name>, one of its facts').describe('The fact it shows: fact:<name>.')),
  pick: since(z.literal('last').describe('Its newest value over the card\'s lineage: a blank string or null shows none.')),
})
const FoldSpec = z.strictObject({
  project: since(
    z
      .strictObject({ lines: since(Projection).optional(), title: sinceNext(Projection).optional() })
      .refine((p) => Object.keys(p).length > 0, { message: 'project at least one kind' })
      .optional()
      .describe(
        "A card's fold with no code: each contribution kind the newest value of one of its facts, and its x those values by their facts' names, each by its fact's schema, for the extensions that require or want it to read. A kind it projects declares no x or adds, and start returns no fold for it.",
      ),
  ),
  x: since(Schema.optional().describe("Its own part's JSON Schema, at subject.x.<capability>: on a card, a floor, the board, or an item of a collection it declares.")),
  adds: since(z.array(z.enum(ADDS)).refine((adds) => new Set(adds).size === adds.length, { message: 'each add once' }).optional().describe('What it contributes beside its part.')),
  optsInto: sinceAt('2.204')(
    z
      .array(z.string().regex(REGION_ID))
      .min(1)
      .optional()
      .describe("The opt-in regions it asks its badges be drawn in, by id: a region declared opt-in draws only the contributions of the folds that name it here, as Messages' card.author, beside a worker's name where it wrote, does."),
  ),
})
const Command = z.strictObject({
  module: since(Path.describe('Its module, below the client folder: served at /x/<capability>/<module>.')),
  export: since(z.string().min(1)),
  words: since(CommandWordsShape),
  on: since(z.array(OnKind).optional().describe('The subject kinds every subject of which is offered it, with no fold needed: item.* is every collection\'s items, lines those picked in a worker\'s Changes, said a brief\'s prompts and answers, section a document\'s sections.')),
  accepts: since(
    z
      .array(z.string().regex(/^[a-z]+\/([a-z0-9][a-z0-9.+-]*|\*)$/, 'a media type, text/markdown, or a top-level type\'s every subtype, image/*'))
      .min(1)
      .optional()
      .describe("The media types of the subjects it is offered on, matched against a subject's value.type: a subject with no type isn't offered it."),
  ),
  keys: since(Chords.optional().describe("Default chords that run it on the subject in focus: the config's keys replace them.")),
  optsOut: OptsOut,
  deprecated: since(Deprecated.optional()),
})

const SpawnField = z.strictObject({
  schema: since(Schema.describe("Its value's JSON Schema: a spawn's value is parsed by it, then logged as `tower.x.<provides>.<field>`.")),
  words: since(Words.extend({ icon: sinceNext(IconShape.optional().describe("Its glyph, drawn on its chip in the new-worker form: alone while the field is empty, its label and hint the tip, beside the value once one is chosen.")) })),
  form: since(z.boolean().optional().describe('Drawn on every spawn form (the default), or set only by calls.')),
  options: since(
    z
      .strictObject({ from: since(z.string().describe('A path into its own floor part, `floor.x.<provides>.…`: an array of {value, label, hint?}.')) })
      .optional()
      .describe('Where the form reads its choices.'),
  ),
})
const Spawn = z.strictObject({
  launch: since(z.boolean().optional().describe('`start` returns `launch`, a contributor to every spawn, resume and fork on floors where it is on.')),
  fields: since(z.record(Word, SpawnField).optional().describe('Its spawn fields: a spawn sets them in `x.<provides>`, each logged as a session fact before the worker starts.')),
})

const View = z.strictObject({
  module: since(Path.describe('Its module, below the client folder: served at /x/<capability>/<module>.')),
  export: since(z.string().min(1).describe('The export that mounts it: mount(host, ctx) returning { update, show?, visible?, close }.')),
  on: since(Kinds.describe('The subject kinds it mounts on: a region offers it on these, at a scale it has.')),
  shows: since(Kinds.optional().describe('The kinds it is handed through show while mounted on an ancestor, never mounted on.')),
  accepts: since(MediaTypes.optional().describe("The media types of a file-bearing subject it draws, matched against the subject's value.type.")),
  scales: since(z.array(z.enum(SCALES)).min(1).describe('The room it can draw in: chip, row, cell, pane, dialog (2.31: over the page, modal; list pane too, for a renderer that draws no dialog), list (2.32: a section in a stack of them, under a heading with its tally), side (2.114: a sidebar column, what a rail entry draws, listing the places it opens in the main pane).')),
  needs: since(z.array(z.enum(KIT_MEMBERS)).optional().describe("The kit members it can't draw without: a renderer whose kit lacks one doesn't offer it.")),
  regions: since(z.array(z.string()).optional().describe("The regions it declares inside it, each one of the manifest's regions.")),
  options: since(Schema.optional().describe("Its options' JSON Schema, as a region's layout sets them.")),
  words: since(ViewWordsShape.describe('Its name, as a palette offers "Open <label>".')),
  keys: since(Chords.optional().describe("Default chords that display the subject in focus with it, or open its tab where it is a worker's tab: the config's keys replace them.")),
  tab: since(
    z
      .string()
      .min(1)
      .optional()
      .describe("An export of its module, (board, subject) => { text?, tip?, tone?, hint? } | undefined, read from the board alone: in a tabs region, whether it has a tab on the subject and the tab's tally; in a region of arity all (2.32), whether its section is drawn and the tally on its heading."),
  ),
  optsInto: sinceAt('2.35')(
    z
      .array(z.string().regex(REGION_ID))
      .min(1)
      .optional()
      .describe("The opt-in regions it asks to be offered in, by id: a region a renderer declares opt-in offers only the views that name it here, as the tower page's board.nav, the sidebar's entries, does."),
  ),
  optsOut: OptsOut,
  replaces: sinceAt('2.144')(
    z
      .string()
      .regex(/^tower\/[a-z][a-z0-9-]*$/)
      .optional()
      .describe("A core view this view stands in for, by id (`tower/extensions`), on a view's entry alone: where a renderer offers that view as a place to go, it opens this one in its place, handed the same subject and args, and the core view stays reachable by its own id. Two started extensions replacing one view are both a problem on the board, and neither replaces it."),
  ),
  size: sinceNext(z.enum(['fit']).optional().describe('How the region over the page (board.dialog) draws it: fit, as tall as what it holds and a column wide, for a short form; absent, the tall dialog. The same word the dialog element of the tower takes for its size.')),
})
const RegionDecl = z.strictObject({
  subject: since(z.union([SubjectKind, ViewerKind])),
  holds: since(z.array(z.enum(HOLDS)).min(1)),
  scale: since(z.enum(SCALES).optional()),
  arity: since(z.enum(['one', 'tabs']).optional()),
  description: since(z.string().min(1).optional()),
  label: sinceAt('2.25')(z.string().min(1).optional().describe("What the viewer calls the buttons drawn here when they choose to keep them on screen or in the menu only.")),
  optIn: sinceAt('2.35')(z.boolean().optional().describe('Offers only the views that ask for it in their optsInto, and (since 2.204) draws only the badges of the folds that ask for it in theirs.')),
  layout: since(
    z
      .strictObject({
        order: since(z.array(z.string()).optional()),
        hidden: since(z.array(z.string()).optional()),
        options: since(z.record(z.string(), z.record(z.string(), z.unknown())).optional()),
      })
      .optional()
      .describe("Its default layout, the bottom layer, under the renderer's own, the config's and the viewer's: `order` and `hidden` of view ids, and each view's `options`."),
  ),
})

/** One of a manifest's views, by its name. */
export type ViewDecl = z.infer<typeof View>

export const Manifest = z
  .strictObject({
    $schema: since(z.string().optional()),
    meta: since(z.record(z.string(), z.unknown()).optional().describe("The author's own data: the tower never reads it.")),
    id: since(Name.describe('The implementation: the config names it by this.')),
    provides: since(Name.optional().describe('The capability every outward name is qualified by; the id when left out.')),
    version: since(Version.describe("The capability's contract version: a dependent's requires is met at this major, at its minor or newer.")),
    title: since(z.string().min(1)),
    description: since(z.string().optional()),
    requires: since(
      z
        .record(Capability, Version)
        .refine((requires) => Object.hasOwn(requires, 'tower'), { message: 'holds the tower version it is written for: "tower": "2.0"', path: ['tower'] })
        .meta({ required: ['tower'] })
        .describe('Hard dependencies by capability, the core as `tower`: refused unless each is met.'),
    ),
    wants: since(z.record(Name, Version).optional().describe('Optional dependencies: it starts without one that is missing.')),
    settings: since(Schema.optional().describe('What the config may set, as JSON Schema; no settings are taken without it.')),
    server: since(Path.optional().describe("The module whose default export is `start`; none, no code.")),
    message: sinceMessage(
      Schema.optional().describe(
        "The JSON Schema of the `x.<provides>` block each message posted or replied by its code outside its verbs, reads, answers, around, triggers and slots carries: `start` and what it registers (`on`, `every`). Each of those declares its own `message`.",
      ),
    ),
    verbs: since(z.record(Word, Verb).optional().describe('Its verbs by name: POST /<capability>/<name>, ctx.call, tower x.')),
    reads: since(z.record(ReadPath, Read).optional().describe('Its reads by path: GET /<capability>/<path>, ctx.read.')),
    hooks: since(z.record(Word, Hook).optional().describe('Its own hooks, raised inside its verbs with ctx.raise: a hook shares one namespace with its verbs and reads.')),
    answers: since(
      z
        .record(Qualified, z.strictObject({ message: MessageShape }))
        .optional()
        .describe("The hooks it answers, qualified: tower/discard.record. Each one's capability is its own, the core's or one it requires or wants."),
    ),
    around: since(
      z
        .record(Qualified, Around)
        .optional()
        .describe("The verbs and hooks it wraps, qualified: tower/spawn, chime/ring. Each one's capability is its own, the core's or one it requires or wants."),
    ),
    collections: since(z.record(Word, Collection).optional().describe('Its collections, each named `<provides>` or `<provides>.<name>`.')),
    items: since213(
      z
        .record(Word, Path)
        .optional()
        .describe(
          "Items it contributes, by collection: a folder of its own whose files join the collection, read in place and never written. The collection is its own, the config's, or one of a capability it requires or wants; one another capability owns is refused.",
        ),
    ),
    renderers: since213(
      z
        .record(
          Word,
          z.strictObject({
            root: Path.describe('The folder of its built files, inside the extension: all served below /r/<name>/.'),
            entry: Path.optional().describe('Its page in the root, index.html unless set.'),
            settings: z.record(z.string(), z.unknown()).optional().describe('Its own configuration, passed through unread: the config\'s renderers.<name>.settings replaces it.'),
            listed: since287(z.boolean().optional().describe("False leaves it out of the lists of renderers drawn to the user. Its root's renderer.json, where that declares for this entry, outweighs it.")),
          }),
        )
        .optional()
        .describe(
          "Renderers it contributes, each named `<provides>` or `<provides>.<name>`, as the config's renderers declares one: served at /r/<name>/ while it is accepted. The config's renderers.<name> overrides its fields; a built-in's name is refused.",
        ),
    ),
    themes: since230(
      z
        .record(
          z.string().regex(/^[\w-]+(\.[\w-]+)?$/, "a renderer's name: page, week, doc or an extension's"),
          z.record(
            z.string().regex(NAME, 'a theme name: lowercase words of letters and digits joined by single dashes'),
            z.strictObject({
              title: z.string().min(1).describe('What a picker calls it.'),
              file: Path.describe('Its stylesheet, inside the extension: the only file of it served.'),
            }),
          ),
        )
        .optional()
        .describe(
          "Themes it offers, by renderer and name, each `<provides>/<name>` outside it: offered while it is accepted, loaded only when the config's renderers.<name>.theme names one. The active theme's stylesheet is imported into a layer of its own after the renderer's own sheet and before the config's renderers.<name>.themes, so it outweighs the tower's rules whatever its selectors weigh, and names no layer. Offered by name since 2.34; 2.30 to 2.33 loaded every listed stylesheet.",
        ),
    ),
    shelf: since213(
      z
        .array(
          z.union([
            z.strictObject({ label: z.string().min(1), renderer: z.string().min(1) }),
            z.strictObject({ label: z.string().min(1), item: z.string().regex(/^[^/]+\/[^/]+$/, '"<collection>/<id>"') }),
            z.strictObject({ label: z.string().min(1), url: z.string().regex(/^https?:\/\//, 'an http(s) URL') }),
            z.strictObject({ label: z.string().min(1), link: z.string().regex(/^https?:\/\//, 'an http(s) URL') }),
          ]),
        )
        .optional()
        .describe(
          "Shelf entries it contributes, after the config's on each floor where it is on: a renderer, an item of a collection the floor keeps (`<collection>/<id>`, never a tower-wide collection's), a URL framed or a link opened, as projects.<p>.shelf takes them. A page is a renderer or an item, so no entry names a path.",
        ),
    ),
    streams: since(z.record(Word, Stream).optional().describe('Its streams, `streams/{system|projects/<p>}/<provides>.<name>/`: always its own to write.')),
    facts: since(z.record(Word, Fact).optional().describe('Its session facts, logged as `tower.x.<provides>.<name>`.')),
    client: since(Path.optional().describe('Its folder of files served at /x/<capability>/: its commands\' modules.')),
    subjects: since(z.record(Word, SubjectDecl).optional().describe('Its own subject kinds, `<provides>.<kind>`, that others contribute to: where they sit in its part.')),
    folds: since(z.record(SubjectKind, FoldSpec).optional().describe('Per subject kind it folds: the x it makes and what it adds.')),
    commands: since(z.record(Word, Command).optional().describe('Its client commands: a module\'s export run by renderers that import modules.')),
    slots: since(z.record(Word, SlotSpec).optional().describe("Its time triggers: start returns slots.<name>, which the tower's loop calls at each slot due.")),
    triggers: since(
      z
        .strictObject({ board: since(z.strictObject({ message: MessageShape }).optional().describe('start returns board(prev, next), called after each board build from the second on.')) })
        .optional()
        .describe('Its change triggers.'),
    ),
    checks: since(z.record(Word, Check).optional().describe('Lines `tower doctor` prints: a command, or one of its reads.')),
    spawn: since(Spawn.optional().describe('Its spawn fields, and whether it contributes to launches.')),
    skills: since282(
      Path.optional().describe(
        "Its folder of skills, each `<name>/SKILL.md` with a name and a description in its frontmatter: given to every session, whatever its runtime, as `<provides>:<name>`, on floors where it is on.",
      ),
    ),
    runtimes: since(
      z
        .partialRecord(
          z.enum(RUNTIMES),
          z.strictObject({
            plugins: Path.optional().describe("What only the runtime's own harness loads, such as hooks: for claude, a Claude plugin's folder, passed with --plugin-dir on floors where it is on. Skills go in `skills`."),
          }),
        )
        .optional()
        .describe('What serves each runtime\'s own harness, by runtime: the config\'s `runtimes` keyed the same.'),
    ),
    views: since(z.record(Word, View).optional().describe('Its views by name, `<capability>/<name>`: modules a renderer mounts into a region it gives them.')),
    guidance: since(Guidance.optional().describe('What it tells the workers: when to use its doors, verbs and reads, and how. The config may replace or add to it.')),
    regions: since(
      z
        .record(
          z.string().regex(REGION_ID, 'a subject kind and a place: card.cell, reviews.thread.head'),
          RegionDecl.refine((r) => r.label === undefined || !r.holds.includes('views'), {
            message: 'a region holding views takes no label: only buttons are kept on screen or in the menu only',
            path: ['label'],
          }),
        )
        .optional()
        .describe('The regions its views declare inside them, by id: two declarations of one id agree field for field.'),
    ),
  })
  .describe('An extension\'s manifest, `extension.json`: unknown keys refuse it.')
export type Manifest = z.infer<typeof Manifest>

/** The manifest's JSON Schema, served at `/schema` as `extension`. */
export const MANIFEST_SCHEMA = { $id: 'tower:extension', ...z.toJSONSchema(Manifest, { io: 'input' }) }

/**
 * The `message` a manifest declares at `at`, a `Boundary`'s place: the JSON Schema of the `x.<provides>` block the
 * messages its code there writes carry, or `undefined` where it declares none. `start` is the manifest's root.
 * @since 2.209
 */
export const messageShapeAt = (manifest: Manifest, at: string): Record<string, unknown> | undefined => {
  if (at === 'start') return manifest.message
  const dot = at.indexOf('.')
  const name = at.slice(dot + 1)
  switch (at.slice(0, dot)) {
    case 'verbs':
      return manifest.verbs?.[name]?.message
    case 'reads':
      return manifest.reads?.[name]?.message
    case 'answers':
      return manifest.answers?.[name]?.message
    case 'around':
      return manifest.around?.[name]?.message
    case 'slots':
      return manifest.slots?.[name]?.message
    case 'triggers':
      return name === 'board' ? manifest.triggers?.board?.message : undefined
  }
  return undefined
}

/** Every `message` a manifest declares, by the place of the code that writes it, as `messageShapeAt` reads them. @since 2.209 */
export const messageShapes = (manifest: Manifest): [at: string, shape: Record<string, unknown>][] => {
  const places: [string, Record<string, { message?: Record<string, unknown> }> | undefined][] = [
    ['verbs', manifest.verbs],
    ['reads', manifest.reads],
    ['answers', manifest.answers],
    ['around', manifest.around],
    ['triggers', manifest.triggers],
    ['slots', manifest.slots],
  ]
  return [
    ...(manifest.message ? [['start', manifest.message] as [string, Record<string, unknown>]] : []),
    ...places.flatMap(([place, decls]) => Object.entries(decls ?? {}).flatMap(([name, decl]): [string, Record<string, unknown>][] => (decl?.message ? [[`${place}.${name}`, decl.message]] : []))),
  ]
}

/**
 * The implementation that writes a stream line or a message, as both record it: `<extension id>@<version>`, the
 * version resolved (`triage-pro@1.2`). @since 2.209
 */
export const stampOf = (id: string, version: string): `${string}@${string}` => `${id}@${version}`

/** The capability an extension provides: its `provides`, or its id. */
export const capabilityOf = (manifest: Pick<Manifest, 'id' | 'provides'>): string => manifest.provides ?? manifest.id

/** A version as numbers. */
export const versionOf = (version: string): [major: number, minor: number] => version.split('.').map(Number) as [number, number]

/** Whether `provided` meets `required`: the same major, at its minor or newer. */
export const meets = (provided: string, required: string): boolean => {
  const [pm, pn] = versionOf(provided)
  const [rm, rn] = versionOf(required)
  return pm === rm && pn >= rn
}
