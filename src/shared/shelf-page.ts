/**
 * The tower's renderer API, and the protocol that carries it to the `html` shelf pages the tower frames.
 *
 * The API is the tower server's HTTP routes: every renderer, the tower page included, drives the system through
 * them. A renderer at `/r/<name>/`, and a page served by the tower at `/run/<project>/<n>/`, call them directly. A shelved page runs at an opaque
 * origin and can't, so it speaks to the framing tower over `postMessage`, which relays each request to the route it
 * names. `/tower.js` hides the difference.
 */
import type { WorkerContext, WorkerDirectory } from '../bridge/workers.ts'
import type { Board, Card } from '../bridge/board.ts'
import type { KeysChange } from './board-patch.ts'
import type { Stats, StatsQuery } from '../bridge/stats.ts'
import type { LandingRead } from '../bridge/worktrees.ts'
import type { Brief, ToolCall } from '../bridge/turns.ts'
import type { SessionTimeline } from '../bridge/timeline.ts'
import type { RepoChanges } from './repo-changes.ts'
import type { API_VERSION, BoardSummary, MachineRead, ServerTimings, StreamOpens, Call, ErrorCode, Replies, Verb, Verbs } from './api.ts'
import type { Scheme } from './design.ts'
import type { ExtensionPreview, ExtensionView, ShapesRead } from './extensions.ts'
import type { Field } from './fields.ts'
import type { Word } from './cli-words.ts'
import type { Headline } from './titles.ts'
import type { Pattern } from './capabilities.ts'
import type { Config, Renderer } from './model.ts'
import type { LaunchText } from './launch.ts'
import type { Prefs } from './prefs.ts'
import type { ShellStream } from './terms.ts'
import type { Job } from '../bridge/jobs.ts'
import type { MessagingReads } from '../messaging/reads.ts'
import type { Enriched } from '../messaging/fold.ts'
import type { Subject } from './subjects.ts'
import type { Location } from './views.ts'

/** A scheme of `/design.css`, or `''` for whichever the system's appearance picks. */
export type SchemeChoice = '' | 'light' | 'dark'

/**
 * GET `/<path>`: reads, JSON as data and anything else as text (`tower.text` reads any of them as text, `tower.blob` as
 * a Blob of its type).
 */
export type Reads = MessagingReads & {
  'conversations/<id>': Brief[]
  /** One saved conversation of the session as `conversations/<id>` lists it, with every one of its turns: those of the sessions it resumed first. @since 1.133 */
  'conversations/<id>/<conversation>': Brief
  /** One tool call of the session, by its `Step` id: its input as logged, the permission check it met, how it ended, how long it ran. @since 1.133 */
  'conversations/<id>/tool/<call>': ToolCall
  /**
   * Each session the worker ran as up to this one, oldest first, with each status it entered and each change of its
   * context use, read from the logs when asked (`SessionTimeline`). @since 2.185
   */
  'timeline/<id>': SessionTimeline[]
  /** A project's cards the board leaves out (`onBoard`), newest first: the same cards, read again when `board.archiveAt` or the floor's `archived` moves. */
  'archive/<project>': Card[]
  /**
   * The board as a summary, `board/summary?project` (`Queries['board/summary']`): the health, then each floor (the one
   * named) with its counts and compact cards, every string a worker's turn writes clipped. @since 2.103
   */
  'board/summary': BoardSummary
  /** Crews by floor, with contact and activity details. @since 2.183 */
  'board/workers': WorkerDirectory
  /** The working context of one session on the board. @since 2.183 */
  'board/workers/<id>': WorkerContext
  /** Recent server timings in memory. @since 2.183 */
  perf: ServerTimings
  /** The board streams opened since the tower started (`StreamOpens`). @since 2.199 */
  'perf/streams': StreamOpens
  /** The machine's memory and volumes, and every owner's memory and CPU, read fresh (`MachineRead`). @since 2.198 */
  machine: MachineRead
  /** Every job the jobs log holds, newest first, each in its state: `board.jobs` keeps only the recent ones. @since 1.149 */
  jobs: Job[]
  /** What changed in each of the session's repos, as git reads it now, `changes/<id>?scope` (`Queries['changes/<id>']`): all since the base, uncommitted, or one commit. */
  'changes/<id>': RepoChanges[]
  /** Stats over every session's log, `stats?from&to&bucket&project` (`Queries['stats']`, parsed by its schema). */
  stats: Stats
  /** What landing changed on a carried branch, `landing?project&branch` (`Queries['landing']`): each commit landed edited, its copy and `git range-diff`. */
  landing: LandingRead
  /** The text a Claude worker spawned now on the floor would be launched with, by part, `runtimes/claude/launch?project` (`Queries['runtimes/claude/launch']`). @since 2.196 */
  'runtimes/claude/launch': LaunchText
  /** The text a Codex worker spawned now on the floor would be launched with, by part, `runtimes/codex/launch?project` (`Queries['runtimes/codex/launch']`). @since 2.198 */
  'runtimes/codex/launch': LaunchText
  /** The text an opencode worker spawned now on the floor would be launched with, by part, `runtimes/opencode/launch?project` (`Queries['runtimes/opencode/launch']`). @since 2.198 */
  'runtimes/opencode/launch': LaunchText
  /** Every field the board holds, or one subject's, `fields?subject` (`Queries['fields']`), as `fieldsOf` reads them. @since 2.209 */
  fields: Field[]
  /** The shapes of the data a running capability declares, and their fingerprint (`ShapesRead`). @since 2.209 */
  'schema/shapes/<cap>': ShapesRead
  /** A candidate extension resolved with the config as it is now, nothing started, `extensions/preview?id&path&entry` (`Queries['extensions/preview']`). @since 2.137 */
  'extensions/preview': ExtensionPreview
  /** One extension turned off or on, resolved with the config as it is now, nothing started, `extensions/preview/toggle?id&off` (`Queries['extensions/preview/toggle']`). @since 2.%NEXT:tower% */
  'extensions/preview/toggle': ExtensionPreview
  /** Every renderer the tower serves at `/r/<name>/`, built-ins first, and `default`, the name of the one `/` opens, which is none of them while nothing serves it. */
  renderers: { default: string; renderers: Renderer[] }
  /** The web page of each project directory's origin remote, by directory. */
  origins: Record<string, string>
  /**
   * The config file as it holds it now, parsed: what the config verbs edit, and the value a `config/set` or
   * `config/remove` names as its `was`. @since 1.147
   */
  config: Config
  /** What users found doing with the tower, one story each, from the checkout's `docs/patterns/` (`capabilities.ts`). */
  patterns: Pattern[]
  /** The files of a project's nth shelf entry, relative to its hub. */
  'shelf/<project>/<n>': string[]
  /** One of them as text. */
  'shelf/<project>/<n>/<file>': string
  /**
   * Each file of a project's nth shelf entry as a list names it, in the entry's order: its title, its first line after
   * the title, when it last changed (`Headline`, `id` the file relative to the hub). @since 2.71
   */
  'titles/shelf/<project>/<n>': Headline[]
  /** Each item of a collection as a list names it, by id (`Headline`): what the board's items carry no content to say. @since 2.71 */
  'titles/collection/<project>/<collection>': Headline[]
  /**
   * Each file a worker showed as a list names it, newest first, each once (`Headline`, `id` its absolute path, as
   * `card.shown` names it), with its `size` in bytes (@since 2.94); a file since gone is left out, and one the tower
   * can't read is named by its file name. One it may not even look at (in a folder it may not search, or one macOS
   * keeps from it) has no time or size, and says why in `refused` (@since 2.94), as does one `shown/<id>/<path>`
   * refuses (@since 2.96). @since 2.78
   */
  'titles/shown/<id>': ((Headline & { size: number }) | (Omit<Headline, 'modifiedAt'> & { refused: string }))[]
  /** A temporary image by the basename of the path returned by `upload`, while the OS keeps it. @since 2.176 */
  'upload/<name>': string
  /** One of a collection's files, as text (a `.json` item as data); the board lists them. */
  'collection/<project>/<collection>/<item>': string
  /**
   * A file a worker showed (`card.shown`, its absolute path), anything beside or below an html one, or an image beside
   * or below a markdown one, none of it hidden. Refused (`refused`, saying why) when the file at the path is no regular
   * file, when a shown file's path now leads elsewhere through a link, and when an image only markdown reports pull in leads, through its
   * links, out of the real folder of each of them or into something hidden there; what an html page pulls in is read
   * with its links followed. @since 2.96 for the refusals.
   */
  'shown/<id>/<path>': string
  /** A document by home, in the main checkout or a worker's worktree, confined to the repo. @since 2.161 */
  'document/<project>/<repo>/<path>': string
  /**
   * An image a worker showed (as `shown/<id>/<path>` serves it) as a PNG, its longer side at most 480 px, never larger
   * than the image: drawn once and cached by what made it. Refused (`invalid`) for a type it isn't drawn of (an SVG,
   * a document): read the file whole. @since 2.78
   */
  'thumbnail/<id>/<path>': string
  /**
   * Every extension the tower found, as `board.extensions` shows them, and its resources as braided starts them, each
   * extension's as `x:<cap>`: the order, the layers by depth, who depends on whom. `chains`: the capabilities whose
   * links wrap each verb or hook, outermost first; `answers`: each hook's answerers, in the order they answer;
   * `composites`: each core verb the core's composites call through the dispatch, with those composites.
   * `launchers`: the capabilities whose launch contributors run, in the order they contribute, each on the floors it is on.
   * Each extension's `words`: what `tower x` can call of it, and how it is typed, off the board since a client reads them
   * only when it types one.
   * `chains`, `answers` and `composites` @since 1.85; `launchers` @since 1.100; `words` @since 1.153
   */
  extensions: {
    extensions: (ExtensionView & { exempted: Exempted[]; words: Word[] })[]
    topology: Topology
    chains: Record<string, string[]>
    answers: Record<string, string[]>
    composites: Record<string, string[]>
    launchers: string[]
  }
}

/** A worker an extension's launch contributor exempted, by its current card, and from what. @since 1.85 */
export type Exempted = { session: string; callsign: string; from: 'hiring' }

/** A resource the tower runs: what it depends on, what depends on it, and its depth (0 when it depends on nothing). */
export type TopologyNode = { id: string; dependencies: string[]; dependents: string[]; depth: number }

/** The tower's resources as braided orders them: started in `startupOrder`, halted in `shutdownOrder`; `mermaid` draws the graph. */
export type Topology = {
  layers: { depth: number; resources: TopologyNode[] }[]
  /** Each resource's dependencies. */
  graph: Record<string, string[]>
  /** Each resource's dependents. */
  dependents: Record<string, string[]>
  depths: Record<string, number>
  totalResources: number
  maxDepth: number
  startupOrder: string[]
  shutdownOrder: string[]
  /** The graph as a Mermaid flowchart, an edge from each dependency to its dependent. */
  mermaid: string
}

/**
 * Why a renderer has no live board: the tower can't build it, `config` until the user fixes the config, `internal` for
 * a failure of its own; or `disconnected`, told by `/tower.js` (never by the tower) while the tower doesn't answer.
 */
export type BoardError = { code: ErrorCode | 'disconnected'; message: string }

/**
 * What the tower runs and serves, read as it starts: `id` changes with any file of its code and stays the same on a
 * start over the same files, so a page loaded with another runs code the tower no longer serves (`tower.stale()`);
 * `version` is the checkout's release as `git describe --tags --always` says it (`v1.87.1`, `v1.87.1-3-gabc1234`),
 * null outside git. @since 1.144
 */
export type Served = { id: string; version: string | null }

/** GET `/board` (SSE): the board, again whenever it changes, or why the tower can't build it until it can, with what the tower serves. @since 1.144 for `served` */
export type BoardMsg = { v: typeof API_VERSION; served: Served; board: Board } | { v: typeof API_VERSION; served: Served; error: BoardError }

/** A `/board/changes` event after its first: the board before it with `change` applied (`board-patch.ts`). A `BoardMsg` on that stream starts the chain again. */
export type ChangeMsg = { v: typeof API_VERSION; served: Served; change: KeysChange }

/** The messages of the screen stream, GET `/screen/<id>` (SSE). */
export type ScreenMsg =
  /** `exited`: the PTY no longer runs (exited, stopped with the host, or lost), so the screen is read-only. */
  | { t: 'snapshot'; data: string; cols: number; rows: number; exited: boolean }
  | { t: 'o'; data: string }
  /** The PTY's new size, `<cols>x<rows>`. */
  | { t: 'r'; size: string }
  | { t: 'x'; exitCode: number }

/**
 * The screen stream as an interactive terminal opens it: its snapshot says how many other terminals are open on the
 * session. The PTY has one size, so a terminal opened beside another leaves it until someone types.
 */
export type TerminalMsg = Exclude<ScreenMsg, { t: 'snapshot' }> | (Extract<ScreenMsg, { t: 'snapshot' }> & { terminals: number })

/** What a page asks of the tower page that frames it, not of the system. */
export type TowerVerb =
  | { verb: 'select'; id: string }
  | { verb: 'home' }
  | { verb: 'shelf'; project: string; n: number }
  /** The framing page at a location (`views.ts`), as a link to its hash would take it. @since 1.104 */
  | { verb: 'go'; location: Location }
  /** A subject, or its key, shown where the framing page's layout puts it, by `view` when one is given. @since 1.104 */
  | { verb: 'display'; subject: Subject | string; view?: string }
  /** Some of the viewer's appearance, kept by the tower page for every page of theirs and sent back as `prefs`. */
  | { verb: 'prefs'; prefs: Partial<Prefs> }
  /**
   * Where the framed page now is: its own hash, without its `#`, sent by `/tower.js` once it says hello and on each
   * change, so the framing page names it in its own location (`#r/<name>/<hash>`). @since 2.114
   */
  | { verb: 'at'; hash: string }

/** The shelf entry a page was opened from: the `n`th entry of `project`'s shelf. */
export type ShelfSelf = { project: string; n: number }

/** What a page framed by the tower posts to it. */
export type FromPage =
  | { t: 'hello' }
  /** The answer to `prove`, carrying the page's token and echoing its `nonce`: the document the tower framed is still the one there (@since 2.126). */
  | { t: 'here'; nonce: string }
  /** `id` is the page's own, echoed on the answer or on each event of a watch. */
  | { t: 'call'; id: number; verb: keyof Verbs; body: Verbs[keyof Verbs] }
  | { t: 'get'; id: number; path: string }
  | { t: 'text'; id: number; path: string }
  | { t: 'blob'; id: number; path: string }
  | { t: 'watch'; id: number; path: string }
  | { t: 'unwatch'; id: number }
  | ({ t: 'tower' } & TowerVerb)
  /** Keep a value for this page in the viewer's browser, such as where a walker stood; `recall` answers it. */
  | { t: 'remember'; value: unknown }
  | { t: 'recall'; id: number }
  /** Keep a value in the viewer's browser under a key every page shares, the tower page included; `stored` answers it. */
  | { t: 'store'; key: string; value: unknown }
  | { t: 'stored'; id: number; key: string }
  /**
   * A key pressed in the page that none of its handlers took, sent by `/frame-keys.js` (and `/tower.js`) with no
   * token: `key`, `code` and `mods` as the keymap reads them, `editable` whether its target took typing. The tower
   * hears it only from the frame holding focus, and runs only a global command for it.
   */
  | { t: 'key'; key: string; code: string; mods: ('Alt' | 'Ctrl' | 'Meta' | 'Shift')[]; editable: boolean }
  /**
   * The page's selection, sent by `/frame-picks.js` on each change: `sig` its ends, `quote` its words, and `rect`
   * where it is in the frame, with `first`, where its first line starts and ends; none of them when there is none.
   * `token` is the one `picks` gave the page. The page's word: the tower takes it only from a frame showing a worker's
   * file, with the token only the document the frame held at its first load was given, and a new selection only while
   * the frame holds the focus. `place`: the words of the nearest heading at or above its first picked character. @since 1.170;
   * `rect.right` and `rect.first` @since 2.49; `place` @since 2.188
   */
  | { t: 'pick'; token: string; sig?: string; quote?: string; rect?: { top: number; bottom: number; left: number; right: number; first: { left: number; right: number } }; place?: string }
  /**
   * The answer to `marks`, echoing its `asked`, and again as the page scrolls or resizes: `found`, how many times each
   * passage's words are drawn, by its key; `spots`, where the first line of each one lit is in the frame, with the left
   * of the column it is in. The page's word: it decides only where the marks' labels are drawn. @since 2.180
   */
  | { t: 'marked'; asked: number; found: Record<string, { times: number }>; spots: { key: string; top: number; bottom: number; left: number }[] }
  /**
   * The answer to `ground`, and again whenever the colour scheme changes: `colour`, the page's own background as computed
   * (the first opaque one of its body or root), null when neither paints one. The page's word: it decides only the colour of the band under it. @since 2.203
   */
  | { t: 'ground'; colour: string | null }

export type ToPage =
  /**
   * Sent with no token after each load of the frame, which WebKit fires on a same-document hash change too, with a
   * `nonce` new to that load: the page answers `here` echoing it and the relay goes on; a document the frame navigated to can't, and the relay stays paused (@since
   * 2.126).
   */
  | { t: 'prove'; nonce: string }
  /**
   * Sent after `hello`, then whenever the board changes: the board, or why the tower can't build it, and the code the
   * tower serves as the board said it (`BoardMsg`); `self`, the shelf entry the page is, left out for a renderer the
   * tower page frames on its own (since 2.114).
   */
  | { t: 'board'; v: typeof API_VERSION; served: Served; self?: ShelfSelf; board: Board }
  | { t: 'board'; v: typeof API_VERSION; served: Served; self?: ShelfSelf; error: BoardError }
  | { t: 'answer'; id: number; data: unknown }
  | { t: 'answer'; id: number; error: string; code: ErrorCode }
  /** One message of a watched stream. */
  | { t: 'event'; id: number; data: ScreenMsg | ShellStream }
  /**
   * The viewer's colour scheme choice, `''` to follow the system: sent to a `url` entry's frame alone, on each load and
   * change, and nothing else. A relayed page gets `prefs`.
   */
  | { t: 'scheme'; scheme: SchemeChoice }
  /** The viewer's whole appearance (`tower.prefs`): sent after `hello`, then whenever it changes. */
  | { t: 'prefs'; prefs: Prefs }
  /**
   * Whether the frame is shown where the framing page put it, false while that page keeps it hidden (`tower.visible`):
   * sent after `hello`, then whenever it changes. @since 2.133
   */
  | { t: 'visible'; visible: boolean }
  /** Clear the page's selection: what was picked in it is let go. Heard by `/frame-picks.js`. @since 1.170 */
  | { t: 'unpick' }
  /**
   * The token the page's `pick`s carry, sent once to the document a frame showing a worker's file holds at its first
   * load; a document the frame navigates to after it is never given one. Heard by `/frame-picks.js`, which says the selection again. @since 1.170
   */
  | { t: 'picks'; token: string }
  /**
   * Light the passages marked on the page (decision `passage-picks`), each the first place its words are drawn, with
   * `css`, the highlights' look on a light ground and on a dark one, the page choosing by its own ground; the last of
   * them pointed at (`hot`). Heard by `/frame-picks.js`, which answers `marked`. @since 2.180
   */
  | { t: 'marks'; asked: number; css: { light: string; dark: string }; marks: { key: string; quote: string; hot: boolean }[] }
  /** Scroll a marked passage into sight. Heard by `/frame-picks.js`. @since 2.180 */
  | { t: 'reveal'; key: string }
  /** Ask the page its own background, so the band under it can take it. Heard by `/frame-picks.js`, which answers `ground`. @since 2.203 */
  | { t: 'ground' }

/** The verbs a framed page moves its framing page's own view with; `go` and `display` (since 1.104) where the framing renderer hosts views. */
export type RelayedUi = { [V in 'select' | 'home' | 'shelf']: (fields: Extract<TowerVerb, { verb: V }>) => void } & {
  [V in 'go' | 'display' | 'at']?: (fields: Extract<TowerVerb, { verb: V }>) => void
}

/**
 * The messages of a version stream, `version/<read>` through `tower.watch`, of a read that serves a file
 * (`shown/<id>/<path>`, `shelf/<project>/<n>/<file>`, `collection/<project>/<collection>/<item>`): its version once
 * watching, then again each time the file at its path changes, written in place, replaced by a rename or deleted;
 * `modifiedAt` its modification time in epoch ms, null while there is no file. A shown html page's version covers the
 * module files bundled into it too: a change to one is a version, `modifiedAt` the latest of theirs and the page's. `error` ends it, its folder no longer
 * watched. A change may be said more than once. @since 2.9
 */
export type VersionMsg = { t: 'version'; modifiedAt: number | null } | { t: 'error'; message: string }

/** What a watch hands its callback: a stream's messages, or the error that ended it. */
export type StreamMsg = ScreenMsg | TerminalMsg | ShellStream

/** `window.tower`, from `/tower.js`. */
export type Tower = {
  framed: boolean
  version: typeof API_VERSION
  /**
   * This page's viewer id, new on every load, which its board stream names with the renderer it is, and which it says
   * the user acted on (`viewer/active`) as they focus it, press or type: the page whose id is the board's
   * `viewers.active` is the one the user is at, and `viewers.last[<renderer>]` the one of that renderer. Undefined in a
   * framed shelf page, which is its framing page's. @since 1.129
   */
  viewer: string | undefined
  /**
   * Say the worker this page has selected, its session id, or null for none (`viewer/selected`): the board's
   * `viewers.selected[<viewer>]` while this page's board stream is open, said again whenever the board doesn't carry
   * it, as after a tower restart. Nothing in a framed shelf page. @since 1.172
   */
  select(id: string | null): void
  /** What the tower served this page's `/tower.js` from: the code this page runs and its version. @since 1.144 */
  served: Served
  /**
   * What the tower serves now, while its `id` isn't the one this page loaded with: the page runs code the tower no
   * longer serves, until it is reloaded. Null while it is the same, and before the first board. @since 1.144
   */
  stale(): Served | null
  /** Called whenever `stale()` changes to code of another id, or to null, with what it is now; returns unsubscribe. @since 1.144 */
  onStale(fn: (served: Served | null) => void): () => void
  /**
   * Called with the board held, before `subscribe` returns, or with the first once the tower answers, then on every
   * change, once for the changes that arrive together (a resumed stream's). Returns unsubscribe.
   */
  subscribe(fn: (board: Board, self: ShelfSelf | undefined) => void): () => void
  /**
   * Called on each change to the board, before `subscribe`'s callbacks, with what moved (`board-patch.ts`), the new board
   * and the one before it: every part `change` doesn't name is the same object in both. Not called for a whole board
   * (the first, after an error or a reconnect), nor in a framed page, whose boards come whole. Returns unsubscribe.
   */
  onChange(fn: (change: KeysChange, board: Board, prev: Board) => void): () => void
  /** Why there is no live board, `code` config, internal or disconnected, until `subscribe` hands a board again. */
  onBoardError(fn: (err: Error & { code: BoardError['code'] }) => void): () => void
  conversations(session: string): Promise<Brief[]>
  /** One of the session's saved conversations with every one of its turns. @since 1.133 */
  conversation(session: string, conversation: string): Promise<Brief>
  /** One tool call of the session, by its id: its input as logged, its permission check, how it ended. @since 1.133 */
  toolCall(session: string, call: string): Promise<ToolCall>
  archive(project: string): Promise<Card[]>
  /** This page's renderer when it is served as one, at `/r/<name>/`, on its own or framed on a shelf; null for any other page. */
  renderer(): Promise<Renderer | null>
  stats(query?: Partial<StatsQuery & { project: string }>): Promise<Stats>
  /** What landing changed on a carried branch: each commit landed edited, its copy and `git range-diff`. */
  landing(query: { project: string; branch: string }): Promise<LandingRead>
  get<K extends keyof Reads>(path: K): Promise<Reads[K]>
  text(path: string): Promise<string>
  blob(path: string): Promise<Blob>
  call<K extends keyof Verbs>(verb: K, body: Verbs[K]): Promise<Replies[K]>
  run<V extends Verb>(call: Call<V>, fields?: Partial<Verbs[V]>): Promise<Replies[V]>
  keys(id: string, data: string): void
  shellKeys(id: string, data: string): void
  watch(path: string, fn: (msg: StreamMsg) => void): () => void
  /**
   * Each new version of the file `read` serves (`shown/<id>/<path>`, a shelf file, a kept item), its stream
   * `version/<read>` with a version said again left out: once watching, then on each change, or the error that ends
   * it. Returns unwatch. @since 2.9
   */
  versions(read: string, fn: (msg: VersionMsg) => void): () => void
  /**
   * Messaging's facts past the cursor `after`, in order and each once: those the log holds (`messaging/facts`), then
   * each as it is written (`messaging/live`), catching up again after a reconnect; or the error that ends it. Opens no
   * board. Returns unwatch. @since 2.107
   */
  messaging(after: number, fn: (msg: { t: 'fact'; fact: Enriched } | { t: 'error'; message: string }) => void): () => void
  remember(value: unknown): void
  recall(): Promise<unknown>
  /** `on` hears each key this page sets, a page it relays included. @since 1.108 */
  store: { set(key: string, value: unknown): void; get(key: string): Promise<unknown>; on(fn: (key: string) => void): () => void }
  ui<V extends TowerVerb['verb']>(verb: V, fields?: Omit<Extract<TowerVerb, { verb: V }>, 'verb'>): void
  /**
   * A shelf page framed by this page, given the board and the API: `ui` is this page's own view, `stored` hears each
   * key it sets in `store`; `visible` tells the page whether its frame is shown (@since 2.133).
   */
  relay(frame: HTMLIFrameElement, url: string, opts: { self?: ShelfSelf; ui: RelayedUi; stored(key: string): void }): { close(): void; visible(on: boolean): void }
  /**
   * Whether the page is shown: its document visible and, framed, its frame shown where the framing page put it, not
   * kept hidden there. `onVisible` is called whenever that changes; returns unsubscribe. @since 2.133
   */
  visible(): boolean
  onVisible(fn: (visible: boolean) => void): () => void
  /** The viewer's appearance, on the root before the page paints. */
  prefs: { get(): Prefs; set(patch: Partial<Prefs>): void; on(fn: (prefs: Prefs) => void): () => void; attributes(): string }
  scheme(): Scheme
  onScheme(fn: (scheme: Scheme) => void): () => void
  /** Called once a change of this renderer's themes has loaded, to read again what the page computes from the tokens. @since 2.30 */
  onThemes(fn: () => void): () => void
  /** This renderer's theme: the screen's choice over the tower's, set live. @since 2.39 */
  theme: ThemeApi
}

/**
 * A theme as a choice names it: the id of one an extension offers the renderer (`board.offeredThemes`), or `null` for
 * the renderer's own look.
 */
export type ThemePick = string | null

/** `tower.theme`: which base theme this renderer draws, the viewer's choice on this screen over the config's. @since 2.39 */
export type ThemeApi = {
  /**
   * `screen`, this screen's choice, `undefined` while it follows the tower's; `tower`, the config's
   * `renderers.<name>.theme` as the board shows it picked; `drawn`, the one the page draws: the screen's while an
   * extension offers it, else the tower's.
   */
  get(): { screen: ThemePick | undefined; tower: ThemePick; drawn: ThemePick }
  /** Draw `theme` on this screen, live, whatever the tower's: kept per renderer in `tower.store`. The config's tweak sheets stay on top. */
  use(theme: ThemePick): void
  /** Drop this screen's choice: draw the tower's again. */
  follow(): void
  /**
   * Make `theme` the tower's, the config's `renderers.<name>.theme` (`null` removes it), through `config/add`,
   * `config/set` or `config/remove` with the value as read: rejects with `changed` (or `exists`) when the config moved
   * in between, so read the board again.
   */
  pick(theme: ThemePick): Promise<void>
  /** The stylesheet this renderer's pages load for `theme` with the config's tweak sheets over it: what a frame links. */
  sheet(theme: ThemePick): string
}
