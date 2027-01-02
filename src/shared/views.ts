import type { Board, Card } from '../bridge/board.ts'
import { findCard } from './crews.ts'
import type { ExtensionView, ExtensionViewEntry, Words } from './extensions.ts'
import type { Renderer } from './model.ts'
import type { Tower } from './shelf-page.ts'
import type { SpawnSource } from './spawn.ts'
import type { TermViewHandle } from './term-view.ts'
import type { Notice } from './toasts.ts'
import { PANES } from './keymap.ts'
import { accepted } from './media.ts'
import { fitsRegion, overflowOf, type KitMember, type Layout, type LayoutEntry, type Overflow, type Region, type Scale } from './regions.ts'
import { ADDRESS_TYPE, SETTINGS_TABS, onKind, parentOf, shownSubject, subjectAt, type SettingsTab, type Subject, type Text } from './subjects.ts'

export * from './fill.ts'

/**
 * Views (decision `ui-model`): modules that draw one subject into an element a region gives them, the core's and
 * extensions' alike, picked by the layout and reached through locations and display. Pure: every renderer that hosts
 * views reads them the same way.
 */

/**
 * A view as a renderer offers it: `id` `<cap>/<name>`, the kinds it mounts `on` and those it `shows`, the media types
 * it `accepts`, the `scales` it draws at, the kit members it `needs`, the regions it declares inside it. A core view
 * with no `module` is drawn by the renderer's own route for it until its module ships.
 */
export type View = Omit<ExtensionViewEntry, 'module' | 'export'> & { cap: string; module?: string; export?: string; off?: string[] }

/**
 * Where a renderer is: the view in its main region and the subject it is on, by key; `pane`, the tab open in that
 * view's tabs region; `args`, the view's own (a shelf entry's file).
 */
export type Location = { view: string; subject?: string; pane?: Pane; args?: string[] }

/**
 * A tab of a view's tabs region, as a location names it: its view and the subject it is on; `shows`, the key of a
 * subject below that one the tab shows (a file in a worker's Files tab), and `args`, where in it (a link's fragment).
 * `shows` and `args` @since 1.124
 */
export type Pane = { view: string; subject?: string; shows?: string; args?: string[] }

/**
 * What a view is handed as it mounts. `state` is `tower.store` under `view.<id>.<key>`, the view's own; `scale`, the
 * scale of the region it is mounted in, where that region declares one (@since 1.112); `args`, its location's (a shelf entry's file).
 * `scope` names this mount, unique on the page (`v7`), and stays its own across its redraws: a view that can be mounted
 * twice at once puts it first in each id's place, `domId(scope + '/row', key)` spelling `v7/row:<key>` (@since 2.18).
 * `kept` is what the view answered `Mounted.kept` with when the viewer last left it where it is mounted again (Back to a
 * document), which it draws as it was, where the renderer keeps such a thing (@since 2.77).
 */
export type ViewCtx = {
  tower: Tower
  board: Board
  subject: Subject
  kit: Kit
  state: { get(key: string): Promise<unknown>; set(key: string, value: unknown): void }
  options: Record<string, unknown>
  scale?: Scale
  scope: string
  args?: string[]
  kept?: unknown
}

/**
 * A mounted view. `update`: each board while it is mounted, its subject as it stands now; `show`: display handed it a
 * subject below the one it is on, true when it took it; `visible`: another tab was shown over it, or it came back;
 * `options`: its options as they stand now, drawn in place (@since 1.113). A view without `options` is mounted afresh.
 * `kept`: what it keeps of itself to be drawn as the viewer left it, plain data a structured clone keeps (a scroll, the
 * folds open), handed back as `ctx.kept` when it is mounted there again; a renderer with history keeps it on the entry
 * the viewer leaves. A view that can be left without the renderer hearing it (a link pressed in a frame where nothing
 * runs) dispatches a bubbling `kept` event on its host once what it keeps settles, for the renderer to read it then
 * (@since 2.77).
 */
export type Mounted = {
  update(board: Board, subject: Subject): void
  show?(subject: Subject): boolean
  visible?(on: boolean): void
  tab?(): TabWords | undefined
  options?(options: Record<string, unknown>): void
  kept?(): unknown
  close(): void
}

/**
 * What a view's tab says beside its label in a tabs region: a tally (`text`, its own `tip`, `tone` `unseen` drawn
 * louder) and the tab's tip (`hint`, over the view's words). A view's `tab` export answers it from the board alone, and
 * `undefined` where the view has no tab on the subject; a mounted view's `tab()` answers it from what it read, and the
 * view dispatches a bubbling `tab` event on its host when that changes, for the region to draw its tab again. @since 1.111
 */
export type TabWords = { text?: string; tip?: string; tone?: 'unseen'; hint?: string }

/** A view's `tab` export. @since 1.111 */
export type Tab = (board: Board, subject: Subject) => TabWords | undefined

/** A view's module's export: mounts the view into `host`, the renderer's element, which the view draws only inside. */
export type Mount = (host: HTMLElement, ctx: ViewCtx) => Mounted | Promise<Mounted>

/**
 * The viewer subjects a renderer page holds (decision `ui-model`): what its views drew that the board never carries, a
 * brief's prompts and answers, a document's sections, each published under the subject it is of. `publish` a subject
 * that now stands, of the subject its view is on (a key); `clear` it; `at` a key; `under` a subject, of a kind; `on` a
 * kind, heard as a subject of it stands or is cleared (`undefined`), until the function it returns is called.
 * @since 1.118
 *
 * `mark` a key with what is happening to it now, as one capability says it (`cap`), or `undefined` to lift that mark;
 * `marks` of a key, each capability's in the order they were put. A mark is held by key, whether or not a subject of it
 * stands, so a view that draws the subject again draws its marks; `onMark` of the key's kind is told the key as a mark
 * on it is put or lifted, until the function it returns is called. @since 1.128
 */
export type Bus = {
  publish(subject: Subject, of: string): void
  clear(key: string): void
  at(key: string): Subject | undefined
  under(of: string, kind?: string): Subject[]
  on(kind: string, fn: (subject: Subject | undefined) => void): () => void
  mark(key: string, cap: string, mark: Mark | undefined): void
  marks(key: string): (Mark & { cap: string })[]
  onMark(kind: string, fn: (key: string) => void): () => void
}

/**
 * What a capability says is happening to a viewer subject now, drawn by the view that draws it: "Listening". `hot`, the
 * user points at it now, drawn stronger where the view draws a mark on its words (a passage's, @since 2.180). @since 1.128
 */
export type Mark = { label: string; hot?: boolean }

/**
 * A renderer page's one bus: a map of keys to subjects, and listeners. Each `publish` is cleared once: a subject two
 * views publish (one document in two grid cells) stands until both clear it. @since 1.118
 */
export const busOf = (): Bus => {
  const held = new Map<string, { subject: Subject; of: string; count: number }>()
  const marked = new Map<string, Map<string, Mark>>()
  const heard = new Map<string, Set<(subject: Subject | undefined) => void>>()
  const markHeard = new Map<string, Set<(key: string) => void>>()
  const tell = (kind: string, subject: Subject | undefined) => heard.get(kind)?.forEach((fn) => fn(subject))
  return {
    publish(subject, of) {
      held.set(subject.key, { subject, of, count: (held.get(subject.key)?.count ?? 0) + 1 })
      tell(subject.kind, subject)
    },
    clear(key) {
      const at = held.get(key)
      if (!at) return
      if (at.count > 1) return void held.set(key, { ...at, count: at.count - 1 })
      held.delete(key)
      tell(at.subject.kind, undefined)
    },
    at: (key) => held.get(key)?.subject,
    under: (of, kind) => [...held.values()].filter((h) => h.of === of && (kind === undefined || h.subject.kind === kind)).map((h) => h.subject),
    on(kind, fn) {
      const fns = heard.get(kind) ?? new Set()
      heard.set(kind, fns.add(fn))
      return () => void fns.delete(fn)
    },
    mark(key, cap, mark) {
      const by = marked.get(key) ?? new Map<string, Mark>()
      if (mark) by.set(cap, mark)
      else by.delete(cap)
      if (by.size) marked.set(key, by)
      else marked.delete(key)
      const at = key.indexOf(':')
      markHeard.get(at < 0 ? key : key.slice(0, at))?.forEach((fn) => fn(key))
    },
    marks: (key) => [...(marked.get(key) ?? [])].map(([cap, mark]) => ({ ...mark, cap })),
    onMark(kind, fn) {
      const fns = markHeard.get(kind) ?? new Set()
      markHeard.set(kind, fns.add(fn))
      return () => void fns.delete(fn)
    },
  }
}

/**
 * What a renderer lends a view: a terminal mounted with its xterm, font, scheme and keymap; `region`, one of the
 * renderer's regions inside the view, on `subject`, filled the renderer's way and run by its presses; `run` a keymap
 * command or an extension's `<cap>/<name>` on a subject or the one in focus; `display` a subject, or its key; `go` to
 * a location; `bus`, the page's viewer subjects (@since 1.118); a toast; a confirm whose button says `verb`; `href`, the
 * hash of the renderer's page that displays a subject, or goes to a location, when a link takes the page there, for a
 * link in a frame where nothing runs (@since 1.121); `showing`, told by a view that shows a subject below its own (a
 * file its Files tab opened), which the renderer's location then names, so a reload or a link lands on it (@since
 * 1.124); `location`, where the renderer is now, read-only, for a view that marks what is open (a tray's row), told
 * again through `update` as it changes (@since 1.125); `spawn`, the renderer's new-worker form on the floor `on` is or
 * is of (a subject with text to prompt with: on that text) for a view that keeps its place: the id of the worker it started, which the renderer
 * awaits as it arrives, or nothing once it closed without one or the view closed first (the renderer then goes to the
 * worker), or when `on` is of no floor on the board; a form already open is brought back, answering nothing (@since
 * 1.146); `run('spawn', on)` opens the same form and goes to the worker; `now`, the renderer's clock, in ms since the
 * epoch, which a view stamps what it reads with, so a renderer whose clock is pinned (a fixture, a page opened at an
 * instant) shows how long ago it read the same on every load (@since 2.8); `displays`, whether `display` with the same
 * arguments would show the subject here, for a view that offers a way somewhere only where the renderer has it (a
 * worker's terminal: a phone has none) (@since 2.67); `menuArea`, a subject's markup made the place its menu opens (a
 * right-click, the context-menu key on what is focused in it, a long press), `place` naming where it is drawn, lent by a
 * renderer that draws subject menus (@since 2.188); `menuButton`, the ⋯ that opens the subject menu for `key` on a press or
 * the keyboard, named `label`, `place` naming where it is drawn, lent by the same renderers (@since 2.190); `close`, closing
 * the region over the page that holds the view (`board.dialog`), for a view that finishes what it was opened for (a form
 * saved), lent only to a view that region holds (@since 2.193). A renderer lends what its `renderer.json` kit
 * names; a view uses `href`, `showing`, `location`, `spawn`, `now`, `displays`, `menuArea`, `menuButton` and `close`
 * when they are lent, so a renderer without
 * them still hosts the views that do.
 */
export type Kit = {
  /** `job/<id>`: a job's screen, read only, following the job's size (@since 1.150). */
  terminal(host: HTMLElement, path: `terminal/${string}` | `shell/${string}` | `job/${string}`): TermViewHandle
  /**
   * The region `id` drawn in `host` on `subject`. In a region holding one view, what `host` holds as it is asked for is
   * its fallback: drawn while no view is offered there, set aside while one is, and left in `host` as the region closes
   * (@since 2.209).
   */
  region(host: HTMLElement, id: string, subject: Subject, options?: RegionOptions): RegionHandle
  run(command: string, on?: Subject): Promise<boolean>
  display(subject: Subject | string, opts?: DisplayOpts): void
  displays?(subject: Subject | string, opts?: DisplayOpts): boolean
  go(location: Location): void
  bus: Bus
  toast(text: string, action?: { label: string; run(): void }): void
  notice(text: string, action?: { label: string; run(): void }): Notice
  confirm(text: string, verb: string): Promise<boolean>
  href?(to: Subject | Location): string
  showing?(subject: Subject): void
  location?(): Readonly<Location> | undefined
  spawn?(on: Subject): Promise<string | undefined>
  now?(): number
  menuArea?(place: string, key: string, html: string): string
  menuButton?(place: string, key: string, label: string): string
  close?(): void
}

/**
 * How `display` shows a subject: by `view` when given; `options`, handed to that view where a region over the page opens
 * it (`board.dialog`), as it mounts or, when it is open already, to its `options` (`tower/settings` opens at `{ tab }`).
 * `options` @since 2.47
 */
export type DisplayOpts = { view?: string; options?: Record<string, unknown> }

/**
 * What a view asks a region for beside its subject: one holding views takes each view's options by view id, laid over
 * the layout's; one holding contributions takes `omit`, the commands (`<cap>/<name>`) it leaves out. @since 1.113
 */
export type RegionOptions = Record<string, Record<string, unknown>> | { omit: string[] }

/**
 * A region a view asked the kit for: `update` with its subject as it stands; one holding views is handed `show`, a
 * subject below its own, true when a view in it took it (a tabs region opens that view's tab), `visible`, whether
 * the view holding it is seen, which it passes to the views it shows (@since 1.111), and `options`, the options it
 * was asked with as they stand now (@since 1.113). A region of contributions may take `visible` too: a renderer that
 * marks what is new there forgets what it marked while the view is hidden.
 */
export type RegionHandle = { update(subject: Subject): void; show?(subject: Subject): boolean; visible?(on: boolean): void; options?(options: RegionOptions): void; close(): void }

/**
 * What a renderer lends a command as `ctx.kit`. Where offered, `hire` opens its new-worker dialog with an editable
 * prompt, on a floor or asking for one, without navigating. `from` names the source recorded on the hire. Returns
 * false if the form is busy or the floor unavailable. Calls `started` once per successful start, including each
 * Start and stay, until the dialog closes. Dismissal starts nothing. @since 2.%NEXT:tower% for hire
 */
export type CommandKit = Pick<Kit, 'display' | 'toast' | 'notice' | 'confirm' | 'run' | 'bus'> & {
  hire?(request: { prompt: string; project?: string; from?: Omit<SpawnSource, 'text'>; started(id: string): void }): boolean
}

const core = (id: string, on: string[], scales: Scale[], words: Words): View => ({ id, cap: 'tower', on, scales, words })

/** The core's view of a `renderer` subject: the renderer framed, at the hash its location's one arg holds. @since 2.114 */
export const RENDERER_VIEW = 'tower/renderer'

/** The location of the renderer `name` framed at its own `hash` (without its `#`), `''` for where it opens. @since 2.114 */
export const rendererLocation = (name: string, hash = ''): Location => ({ view: RENDERER_VIEW, subject: `renderer:${name}`, ...(hash && { args: [hash] }) })

/** A core view whose module the tower serves at `/x/tower/<name>.js`, its export `mount`, lent the kit members it `needs`. */
const served = (view: View, needs: KitMember[]): View => ({ ...view, module: `${view.id.slice('tower/'.length)}.js`, export: 'mount', needs })

/** The kinds the core's views by type draw: what a worker showed, a document by home, a file of its checkout and every collection's item. */
const BY_TYPE_ON = ['shown', 'file', 'doc', 'item.*']

/** A core view on what a worker showed and every collection's item that draws the media types it `accepts`, in a pane and at a glance. */
const byType = (name: string, accepts: string[], words: Words): View => served({ ...core(`tower/${name}`, BY_TYPE_ON, ['pane', 'glance'], words), accepts }, ['region', 'display', 'toast', 'confirm'])

/** A core view drawn in a worker's tabs, on its card, handed the kinds in `shows`. */
const pane = (name: string, shows: string[], words: Words, needs: KitMember[]): View => served({ ...core(`tower/${name}`, ['card'], ['pane'], words), ...(shows.length && { shows }) }, needs)

/**
 * A section of the settings dialog: a view of `src/views/settings.ts`, its export `name`, on a tab of the dialog and
 * asking for the region of `tab`.
 */
const setting = (name: string, tab: SettingsTab, words: Words): View => ({
  ...core(`tower/settings-${name}`, ['settings'], ['list'], words),
  module: 'settings.js',
  export: name,
  needs: [],
  optsInto: [`settings.${tab}`],
})

/** The settings dialog's own sections, in the order each tab draws them. */
const SETTINGS_SECTIONS: View[] = [
  setting('scheme', 'appearance', { label: 'Scheme', hint: 'light, dark, or as this computer shows' }),
  setting('type', 'appearance', { label: 'Type', hint: 'the faces of text, headings and code, and the terminal size' }),
  setting('size', 'appearance', { label: 'Text size', hint: "every panel's text, over this browser's" }),
  {
    ...core('tower/settings-theme', ['settings'], ['list'], { label: 'Theme', hint: "every theme on the page's own parts: draw one on this screen, or make it the tower's" }),
    module: 'themes.js',
    export: 'mount',
    needs: ['toast'],
    optsInto: ['settings.appearance'],
  },
  setting('access', 'access', { label: 'Motion, contrast and waits', hint: "over this computer's settings" }),
  {
    ...setting('context', 'alerts', { label: 'Context budget', hint: 'the share of its context window a worker is meant to use' }),
    needs: ['toast'],
  },
  setting('notifications', 'alerts', { label: 'Notifications', hint: 'what this browser shows while the tower is out of sight' }),
  setting('sound', 'alerts', { label: 'Sound', hint: 'when a worker waits on you, or a policy offers a slot' }),
  setting('tips', 'alerts', { label: 'Tips', hint: 'what the tower can do, one at a time' }),
  setting('sections', 'layout', { label: 'Sections', hint: 'choose which sections to open, collapse or hide' }),
  setting('screen', 'layout', { label: 'Buttons on screen', hint: "the rest stay in each ⋯ and ⌘K" }),
  setting('menus', 'layout', { label: 'Menus', hint: 'where each action says what it does' }),
  setting('workers', 'layout', { label: 'Workers open on', hint: 'the tab a worker opens on when you go to it' }),
  setting('brief', 'layout', { label: 'Brief', hint: 'prompts and answers rendered, or as written' }),
  setting('changes', 'layout', { label: 'Changes', hint: 'files beside the diffs' }),
  setting('documents', 'layout', { label: 'Documents', hint: "the sides of a document's contents and section actions" }),
  {
    ...core('tower/settings-extensions', ['settings'], ['list'], { label: "Extensions' settings", hint: 'the settings each extension offers in this tab, kept in the config' }),
    module: 'settings.js',
    export: 'extensions',
    needs: ['toast'],
    optsInto: SETTINGS_TABS.map((tab) => `settings.${tab}`),
  },
]

/**
 * The core's views, in the order that picks among them: the worker view first among those on a card, then its tabs,
 * the archive first among those on a floor. The views by type follow, `tower/file` the fallback, accepting none, and
 * `tower/link` for an address a worker showed.
 */
export const CORE_VIEWS: readonly View[] = [
  { ...served(core('tower/skyline', ['board'], ['pane'], { label: 'Skyline', hint: 'every floor and who works on it' }), ['region', 'display', 'run']), regions: ['board.skyline'] },
  served({ ...core('tower/card', ['card'], ['pane', 'cell'], { label: 'Worker', hint: "the worker's head and its tabs" }), regions: ['card.panes'] }, ['region', 'run', 'display', 'toast', 'confirm']),
  pane('terminal', [], { label: 'Terminal', hint: 'the session in its terminal' }, ['terminal']),
  { ...pane('brief', ['conversation', 'said'], { label: 'Brief', hint: 'the last prompts and answers of each conversation, in full' }, ['region', 'bus', 'toast']), regions: ['card.composer', 'passage.acts'], tab: 'tab' },
  { ...pane('shown', [], { label: 'Shown', hint: 'everything the worker showed, each once, as a list or a grid' }, ['display']), tab: 'tab' },
  { ...pane('changes', ['lines'], { label: 'Changes', hint: "what changed in the worker's repos, as git reads it" }, ['region', 'toast']), regions: ['lines.acts'], tab: 'tab' },
  served(core('tower/archive', ['floor'], ['pane'], { label: 'Past workers', hint: "the floor's past workers" }), ['display', 'toast']),
  { ...served(core('tower/waiting', ['board'], ['list'], { label: 'Waiting on you', hint: 'visit workers waiting on you first, with questions at the front, then requests' }), ['display', 'go']), tab: 'tab' },
  { ...served(core('tower/settings', ['board'], ['dialog'], { label: 'Settings', hint: "every setting in one place, a tab each: this browser's and the tower's" }), ['region']), regions: SETTINGS_TABS.map((tab) => `settings.${tab}`) },
  ...SETTINGS_SECTIONS,
  served(core('tower/themes', ['board'], ['dialog', 'pane'], { label: 'Theme', hint: 'every theme on the page\'s own parts: draw one on this screen, or make it the tower\'s' }), ['toast']),
  served(core('tower/extensions', ['board'], ['pane'], { label: 'Extensions', hint: 'every extension the tower found: its state, what it declares and its problems' }), ['display']),
  { ...served(core('tower/stats', ['board', 'floor'], ['pane'], { label: 'Stats', hint: 'spend, work and waits, from the logs' }), ['display', 'toast']), optsInto: ['board.nav'] },
  served(core('tower/collection', ['collection'], ['pane'], { label: 'Collection', hint: "a collection's items" }), ['display']),
  served(core('tower/tray', ['collection'], ['row'], { label: 'Tray', hint: "open to see the latest items in this collection" }), ['display']),
  { ...served(core('tower/shelf', ['shelf'], ['pane'], { label: 'Shelf', hint: 'a shelf entry' }), ['region', 'bus', 'display', 'go', 'toast']), shows: ['section', 'subsection', 'passage'], regions: ['document.head', 'document.foot', 'section.acts', 'subsection.acts', 'passage.acts'] },
  { ...byType('document', ['text/markdown'], { label: 'Document', hint: 'the markdown drawn as a document' }), shows: ['section', 'subsection', 'passage'], regions: ['document.head', 'document.foot', 'section.acts', 'subsection.acts', 'passage.acts'], needs: ['region', 'bus', 'display', 'toast', 'confirm'] },
  { ...byType('html', ['text/html'], { label: 'Page', hint: 'the page, running framed at an origin of its own' }), shows: ['passage'], regions: ['document.head', 'document.foot', 'passage.acts'], needs: ['region', 'bus', 'display', 'toast', 'confirm'] },
  byType('image', ['image/*'], { label: 'Image', hint: 'the image' }),
  byType('video', ['video/*'], { label: 'Video', hint: 'the video, playing' }),
  byType('pdf', ['application/pdf'], { label: 'PDF', hint: "the document in the browser's viewer" }),
  { ...byType('text', ['text/*', 'application/json', 'application/x-ndjson'], { label: 'Text', hint: 'its text as written' }), shows: ['passage'], regions: ['document.foot', 'passage.acts'], needs: ['region', 'bus', 'display', 'toast', 'confirm'] },
  byType('file', [], { label: 'File', hint: 'the file, left to Finder and the editor' }),
  served({ ...core('tower/link', ['shown'], ['pane'], { label: 'Link', hint: 'the address the worker showed, framed, or a page to open it from' }), accepts: [ADDRESS_TYPE] }, []),
  served(core(RENDERER_VIEW, ['renderer'], ['pane'], { label: 'Renderer', hint: 'another renderer of the tower, framed where the page shows it' }), ['display', 'go', 'showing']),
]

/**
 * The view a renderer opens where it offers core view `id` as a place to go: the one view of a started extension that
 * replaces it (`replaces`), else `id` itself. When the tower found claimants in conflict, each carries a `conflict`
 * problem at that view's `replaces`, and `id` opens whatever state each claimant is in now, so the page never opens
 * what the board says nothing opens. @since 2.144
 */
export const replacingView = (extensions: readonly Pick<ExtensionView, 'state' | 'views' | 'problems'>[], id: string): string => {
  const claims = extensions.flatMap((e) => e.views.filter((v) => v.replaces === id).map((v) => ({ e, v })))
  const conflict = claims.some(({ e, v }) => e.problems.some((p) => p.code === 'conflict' && p.path === `views.${v.id.slice(v.id.indexOf('/') + 1)}.replaces`))
  const started = claims.filter(({ e }) => e.state === 'started')
  return !conflict && started.length === 1 ? started[0]!.v.id : id
}

/** The core's view by type for a subject of `kind` of type `type`: the most specific `accepts`, else the fallback. */
const coreViewOn = (kind: string, type: string): View => {
  const on = CORE_VIEWS.filter((v) => onKind(v.on, kind) && v.accepts !== undefined)
  return bestFit(on.filter((v) => fit(v.accepts, type)), type) ?? (on.find((v) => !v.accepts?.length) as View)
}

/** The core's view by type for an item of type `type`: the most specific `accepts`, else the fallback. */
export const coreViewOf = (type: string): View => coreViewOn('item.*', type)

/** Every view: the core's, then each started extension's, in the board's order. */
export const viewsOf = (board: Board): View[] => [
  ...CORE_VIEWS,
  ...board.extensions
    .filter((e) => e.state === 'started')
    .flatMap((e) => e.views.map((v): View => ({ ...v, cap: e.provides, ...(e.off?.length && { off: e.off }) }))),
]

/**
 * The pins of a region's layers, lowest first, as one list (decision `region-overflow`): each layer's pins, the
 * highest layer's first, an id once, less every id a layer above it names in its `unpinned`.
 */
const pinsOf = (at: LayoutEntry[]): string[] => [
  ...new Set(
    at
      .map((e, n) => (e.pinned ?? []).filter((id) => !at.slice(n + 1).some((above) => above.unpinned?.includes(id))))
      .reverse()
      .flat(),
  ),
]

/**
 * The ids a region's layers unpin that a layer below still pins and no layer above pins again, the highest layer's
 * first: an unpin of nothing pinned, or of what is pinned anew above it, is dropped.
 */
const unpinsOf = (at: LayoutEntry[]): string[] => [
  ...new Set(
    at
      .map((e, n) =>
        (e.unpinned ?? []).filter((id) => at.slice(0, n).some((below) => below.pinned?.includes(id)) && !at.slice(n + 1).some((above) => above.pinned?.includes(id))),
      )
      .reverse()
      .flat(),
  ),
]

/**
 * The layout a renderer draws by, three layers each over the one before: its own (`renderer.json`), the config's, the
 * viewer's (`tower.store`'s `layout.<renderer>`). For each region, each field is the highest layer's that sets it,
 * every view's options apart (`order` and `folded` taken whole); `hidden` is the layers' union, less each id a higher layer names in its `order` or pins
 * where that pin stands in the merge; `pinned` is the layers' union, the highest's first, less what a higher layer names in `unpinned`; and
 * `unpinned`, what a layer unpins that a lower one pins.
 */
export const layoutOf = (declared: Layout, configured: Layout, stored: Layout | undefined): Layout => {
  const layers = [declared, configured, stored ?? {}]
  const regions = [...new Set(layers.flatMap((l) => Object.keys(l)))]
  return Object.fromEntries(
    regions.map((id) => {
      const at = layers.map((l) => l[id] ?? {})
      const last = <K extends keyof LayoutEntry>(field: K) => at.findLast((e) => e[field] !== undefined)?.[field]
      const pinned = pinsOf(at)
      const hidden = at.flatMap((e, n) => (e.hidden ?? []).filter((v) => !at.slice(n + 1).some((above) => above.order?.includes(v) || (above.pinned?.includes(v) && pinned.includes(v)))))
      const unpinned = unpinsOf(at)
      const options = Object.assign({}, ...at.map((e) => e.options ?? {}))
      const entry: LayoutEntry = {
        ...(last('order') && { order: last('order') }),
        ...(hidden.length && { hidden: [...new Set(hidden)] }),
        ...(last('open') && { open: last('open') }),
        ...(Object.keys(options).length && { options }),
        ...(pinned.length && { pinned }),
        ...(unpinned.length && { unpinned }),
        ...(last('overflow') && { overflow: last('overflow') }),
        ...(last('lines') !== undefined && { lines: last('lines') }),
        ...(last('badges') !== undefined && { badges: last('badges') }),
        ...(last('actions') !== undefined && { actions: last('actions') }),
        ...(last('views') !== undefined && { views: last('views') }),
        ...(last('onScreen') !== undefined && { onScreen: last('onScreen') }),
        ...(last('folded') && { folded: last('folded') }),
      }
      return [id, entry]
    }),
  )
}

/** Each view and command of `extensions` hidden in the regions it names in its `optsOut`, by its id. */
const optedOut = (extensions: Board['extensions']): Layout => {
  const asked = extensions.flatMap((e) =>
    [...e.views, ...e.commands.map((c) => ({ id: `${e.provides}/${c.name}`, optsOut: c.optsOut }))].flatMap(({ id, optsOut = [] }) => optsOut.map((region) => ({ region, id }))),
  )
  return Object.fromEntries([...Map.groupBy(asked, (a) => a.region)].map(([region, out]) => [region, { hidden: out.map((a) => a.id) }]))
}

/**
 * The layout a renderer declares, `declared` (its `renderer.json`'s), over what started extensions say of it: at the
 * bottom, each view and command hidden in the regions it opts out of (`optsOut`, @since 2.84), then the defaults they
 * give the regions they declare. The config's and the viewer's lie over it (`layoutOf`), so a user who orders or pins
 * what opted out has it drawn. The board carries no extension's layout of a region a renderer declares (since 1.138,
 * decision `region-overflow`). @since 1.114
 */
export const declaredLayout = (board: Board, declared: Layout): Layout => {
  const started = board.extensions.filter((e) => e.state === 'started')
  return layoutOf(optedOut(started), Object.assign({}, ...started.map((e) => e.layout ?? {})), declared)
}

/** Where `tower.store` keeps the viewer's own layout of renderer `name`'s regions: the top layer `layoutOf` lays. @since 1.142 */
export const layoutKey = (name: string) => `layout.${name}`

/**
 * The config's layout for a renderer as it draws by it, the layer `layoutOf` takes as `configured`: `configLayout`
 * less each region a `fail` among `layoutProblems` is about, a problem whose key names one of that region's fields.
 * Such a region is drawn by its default (`Renderer`). @since 1.142
 */
export const usableConfigLayout = ({ name, configLayout, layoutProblems = [] }: Pick<Renderer, 'name' | 'configLayout' | 'layoutProblems'>): Layout => {
  const failsAt = (id: string) => {
    const at = `renderers.${name}.layout.${id}.`
    return layoutProblems.some((p) => p.level === 'fail' && p.key.startsWith(at) && !p.key.slice(at.length).includes('.'))
  }
  return Object.fromEntries(Object.entries(configLayout).filter(([id]) => !failsAt(id)))
}

/** Whether a view's `on` holds `subject`: its kind, `item.*` for any collection's item, `collection.<id>` for that one collection. */
export const viewOn = (on: readonly string[], subject: Pick<Subject, 'kind' | 'value'>) =>
  onKind(on, subject.kind) || (subject.kind === 'collection' && on.includes(`collection.${(subject.value as { id: string }).id}`))

/**
 * The views `region` offers on `subject`: those on it (`viewOn`), at the region's scale, needing only what `kit`
 * lends, asking for it by name when it is opt-in (`Region.optIn`, since 2.35), not hidden there, on a floor their
 * extension is on. A view that declares the region (`View.regions`) holds it, so it is never offered inside itself:
 * a worker's tabs (`card.panes`) don't offer the worker view (since 2.88).
 */
export const offeredIn = (views: View[], region: Region, layout: Layout, kit: readonly KitMember[], subject: Subject): View[] =>
  views.filter(
    (v) =>
      viewOn(v.on, subject) &&
      fitsRegion(v, region, kit) &&
      !layout[region.id]?.hidden?.includes(v.id) &&
      !(subject.project !== undefined && v.off?.includes(subject.project)),
  )

/** `views` in a region's layout `order`, the rest after in their own. */
export const ordered = (views: View[], order: string[] | undefined) =>
  order ? [...order.flatMap((id) => views.filter((v) => v.id === id)), ...views.filter((v) => !order.includes(v.id))] : views

/**
 * The views a region of arity `all` draws, each as a section of its own (`board.sections`): those it offers on the
 * board, in its layout's `order`, the rest after in their own. @since 2.32
 */
export const sectionViews = (p: Placing, region: Region): View[] => {
  const board = subjectAt(p.board, 'board') as Subject
  return ordered(offeredIn(p.views, region, p.layout, p.kit, board), p.layout[region.id]?.order)
}

/**
 * The entries a region that opens its views elsewhere (`Region.opens`) draws in place, and those behind its menu
 * (decision `region-overflow`): the views it offers, the pinned first in their pinned order, then the rest in the
 * region's order. Under `menu` with a `views` budget, the pinned and that many of the rest are in place; otherwise
 * every one is. @since 2.35
 */
export const placedEntries = (p: Placing, region: Region): { inPlace: View[]; tucked: View[] } => {
  const entry = p.layout[region.id]
  const offered = sectionViews(p, region)
  const pinned = (entry?.pinned ?? []).flatMap((id) => offered.filter((v) => v.id === id))
  const rest = offered.filter((v) => !pinned.includes(v))
  const budget = region.overflows?.length && overflowOf(region as Region & { overflows: Overflow[] }, entry) === 'menu' ? entry?.views : undefined
  return budget === undefined ? { inPlace: [...pinned, ...rest], tucked: [] } : { inPlace: [...pinned, ...rest.slice(0, budget)], tucked: rest.slice(budget) }
}

/** The capability whose extension declares the collection `subject` is, or is an item of, when its floor carries one. */
const ownerOf = (board: Board, subject: Subject): string | undefined => {
  if (subject.kind === 'collection') return (subject.value as { by?: string }).by
  const { collection, project } = subject.value as { collection?: string; project?: string }
  return board.floors.find((f) => f.id === project)?.collections.find((c) => c.id === collection)?.by
}

/** The kind a view is on when it is on `subject` alone: an item's own collection's (`item.<id>`), a collection's `collection.<id>`. */
const exactKind = (subject: Subject) => (subject.kind === 'collection' ? `collection.${(subject.value as { id: string }).id}` : subject.kind)

/** A media type's specificity in `accepts`: 2 exact, 1 by its top-level type's wildcard, 0 none. */
const fit = (accepts: string[] | undefined, type: string) => (accepts?.includes(type) ? 2 : accepted(accepts ?? [], type) ? 1 : 0)

/** The view among `views` whose `accepts` fits `type` most specifically, the first in order among equals. */
const bestFit = (views: View[], type: string) => [...views].sort((a, b) => fit(b.accepts, type) - fit(a.accepts, type))[0]

/** The view the user picked to open files of `type` in (`board.openWith`), among `views`: none while they picked none, or `views` lacks it. @since 2.209 */
export const pickedFor = (board: Board, views: View[], type: string): View | undefined => {
  const id = board.openWith[type]
  return id === undefined ? undefined : views.find((v) => v.id === id)
}

/**
 * A choice "Open with…" offers on a subject bearing a type: `view`, a view on its kind that accepts the type at `pane`
 * scale; `picked`, whether it is the user's pick for the type. @since 2.209
 */
export type OpenWith = { view: View; picked: boolean }

/**
 * What "Open with…" offers on `subject`: every view on its kind that draws its type at `pane` scale, on its floor, in
 * `viewsOf` order; none for a subject bearing no type, or with fewer than two to choose between. @since 2.209
 */
export const openWithChoices = (board: Board, views: View[], subject: Subject): OpenWith[] => {
  const type = (subject.value as Text).type
  if (type === undefined) return []
  const drawing = views.filter((v) => viewOn(v.on, subject) && v.scales.includes('pane') && fit(v.accepts, type) && !(subject.project !== undefined && v.off?.includes(subject.project)))
  if (drawing.length < 2) return []
  return drawing.map((view) => ({ view, picked: board.openWith[type] === view.id }))
}

/**
 * The view that draws `subject` among those a region offers (`offered`, in `viewsOf` order), by `order`, the region's
 * layout order. A subject bearing a type: the view the user picked for that type (`pickedFor`), when the region offers
 * it and it accepts the type; else the first in order that accepts it; else the view of the extension declaring
 * the subject's collection, on that exact kind; else the core view accepting it most specifically; else the most specific `accepts`; else
 * a fallback, a view accepting nothing. One bearing none (a floor, a collection): the first in order; the owner's on its exact kind (`exactKind`); the first.
 */
export const pickView = (board: Board, offered: View[], order: string[] | undefined, subject: Subject): View | undefined => {
  const type = (subject.value as Text).type
  const owner = ownerOf(board, subject)
  const owned = offered.find((v) => v.cap === owner && v.on.includes(exactKind(subject)))
  const firstIn = (views: View[]) => order?.map((id) => views.find((v) => v.id === id)).find((v) => v !== undefined)
  if (type === undefined) return firstIn(offered) ?? owned ?? offered[0]
  const accepting = offered.filter((v) => fit(v.accepts, type))
  return (
    pickedFor(board, accepting, type) ??
    firstIn(accepting) ??
    (owned && fit(owned.accepts, type) ? owned : undefined) ??
    bestFit(accepting.filter((v) => v.cap === 'tower'), type) ??
    bestFit(accepting, type) ??
    offered.find((v) => !v.accepts?.length)
  )
}

/** Everything display reads to place a subject: the board, every view, the regions declared, the layout and the kit. */
export type Placing = { board: Board; views: View[]; regions: Region[]; layout: Layout; kit: readonly KitMember[]; main: Region }

/** The views a level's main region offers on `subject`, the layout's order first. */
const mainViews = (p: Placing, subject: Subject) => ordered(offeredIn(p.views, p.main, p.layout, p.kit, subject), p.layout[p.main.id]?.order)

/** The subject `subject` is of, as the board holds it now. */
const parent = (board: Board, subject: Subject) => {
  const key = parentOf(subject)
  return key === undefined ? undefined : subjectAt(board, key)
}

/** `subject` and each subject it is of, outward to the board. */
const chainOf = (board: Board, subject: Subject): Subject[] => {
  const up = parent(board, subject)
  return [subject, ...(up ? chainOf(board, up) : [])]
}

/**
 * A tab of a tabs region in `host` on `level` that has a view for `below`, by `pick`: the region's own subject's, or
 * `below`'s. `below` is `level` itself or a subject of it; a view showing a kind is a tab only for a subject below the
 * level, so one showing the level's own kind (a grid showing cards) is never a tab of it. `pick` chooses among the
 * views showing `below`'s kind first, a tab that hosts it (the files example's explorer for a `file`), and among the
 * rest when none answers.
 */
const tabFor = (p: Placing, host: View, level: Subject, below: Subject, pick: (offered: View[]) => View | undefined): Pane | undefined =>
  (host.regions ?? [])
    .map((id) => p.regions.find((r) => r.id === id && r.arity === 'tabs' && onKind([r.subject], level.kind)))
    .flatMap((region) => {
      if (!region) return []
      const offered = p.views.filter(
        (v) =>
          (viewOn(v.on, below) || (below.key !== level.key && onKind(v.shows ?? [], below.kind))) &&
          (!region.scale || v.scales.includes(region.scale)) &&
          !v.regions?.includes(region.id) &&
          !p.layout[region.id]?.hidden?.includes(v.id),
      )
      const all = ordered(offered, p.layout[region.id]?.order)
      const hosting = all.filter((v) => below.key !== level.key && onKind(v.shows ?? [], below.kind))
      const view = (hosting.length ? pick(hosting) : undefined) ?? pick(all)
      if (!view) return []
      if (!viewOn(view.on, level)) return [{ view: view.id, subject: below.key }]
      return [{ view: view.id, subject: level.key, ...(hosting.includes(view) && paneShows(below)) }]
    })[0]

/** What a tab hosting `subject` below its own shows, as its pane names it: its key, and where in it, its `fragment`. */
export const paneShows = (subject: Subject): Pick<Pane, 'shows' | 'args'> => {
  const { fragment } = subject.value as { fragment?: string }
  return { shows: subject.key, ...(fragment && { args: [fragment] }) }
}

/**
 * The subject a pane `shows`, as the location names it, for the tab's view's `show`: its key, and `value` holding only
 * its `fragment`. A view that shows a kind reads what it needs from the key. @since 1.124
 */
export const shownOf = (pane: Pane & { shows: string }, project: string | undefined): Subject => ({
  kind: pane.shows.slice(0, pane.shows.indexOf(':')),
  key: pane.shows,
  ...(project !== undefined && { project }),
  value: { ...(pane.args?.[0] !== undefined && { fragment: pane.args[0] }) },
})

/**
 * Where display puts `subject` (§9 of the UI model): up its chain, itself first, to the nearest level whose main view
 * hosts the level below as a tab, else `subject` itself when a main view is on it, else the nearest level up its chain
 * with a main view that `shows` the level below; that view mounted on that level, the tab opened, on the subject it
 * shows when it hosts it (`shows`). `view` narrows the walk: the deepest level offering it, as a tab before as the main
 * view. `undefined` when no level offers what was asked. A renderer hands the main view `show(subject)` when it is on a
 * subject above it.
 */
export const displayed = (p: Placing, subject: Subject, view?: string): Location | undefined => {
  const chain = chainOf(p.board, subject)
  const hostAt = (n: number) => {
    const level = chain[n]
    const offered = mainViews(p, level)
    return { level, offered, main: pickView(p.board, offered, p.layout[p.main.id]?.order, level) }
  }
  if (view) {
    for (let n = 0; n < chain.length; n++) {
      const { level, main } = hostAt(n)
      const tab = main && main.id !== view ? tabFor(p, main, level, chain[Math.max(n - 1, 0)], (o) => o.find((v) => v.id === view)) : undefined
      if (tab) return { view: main!.id, subject: level.key, pane: tab }
    }
    const at = chain.find((level) => mainViews(p, level).some((v) => v.id === view))
    return at && { view, subject: at.key }
  }
  for (let n = 1; n < chain.length; n++) {
    const { level, main } = hostAt(n)
    const tab = main && tabFor(p, main, level, chain[n - 1], (o) => pickView(p.board, o, undefined, chain[n - 1]))
    if (tab) return { view: main!.id, subject: level.key, pane: tab }
  }
  for (let n = 0; n < chain.length; n++) {
    const { level, offered, main } = hostAt(n)
    if (n === 0) {
      if (main) return { view: main.id, subject: level.key }
      continue
    }
    const hosting = offered.filter((v) => onKind(v.shows ?? [], chain[n - 1].kind))
    const picked = hosting.length ? pickView(p.board, hosting, p.layout[p.main.id]?.order, level) : undefined
    if (picked) return { view: picked.id, subject: level.key }
  }
  return undefined
}

/**
 * The views a region holding commands on `subject` draws as "Open <label>": each on its kind that the main region
 * offers, accepting its type when it bears one, and none already on screen for it: not `picked`, the one drawing it,
 * nor `beside`, the view hosting the region or a tab on the same subject.
 */
export const openable = (p: Placing, subject: Subject, beside: readonly string[]): View[] => {
  const type = (subject.value as Text).type
  const offered = mainViews(p, subject)
  const picked = pickView(p.board, offered, p.layout[p.main.id]?.order, subject)
  return offered.filter((v) => v !== picked && !beside.includes(v.id) && (type === undefined || fit(v.accepts, type) > 0))
}

/**
 * The title of a region over the page (`board.dialog`) holding `view` on `subject`: the view's label, and on a worker
 * its callsign after it, so a dialog about one worker names it ("Export HYPATIA-08"). @since 2.101
 */
export const dialogLabel = (view: View, subject: Subject): string =>
  subject.kind === 'card' ? `${view.words.label} ${(subject.value as Card).callsign}` : view.words.label

const segment = (part: string) => encodeURIComponent(part)

/**
 * The hash naming `location`, by its grammar: `#v/<cap>/<name>[/<key>[/<arg>…]][;<cap>/<name>[/<key>[/<shows>[/<arg>…]]]]`,
 * every key and arg one encoded segment, so `;` never appears in one; a renderer framed, `#r/<name>[/<its own hash>]`
 * (since 2.114).
 */
export const hashOf = (location: Location): string => {
  if (location.view === RENDERER_VIEW && location.subject?.startsWith('renderer:') && !location.pane) {
    const hash = location.args?.[0]
    return `#r/${encodeURIComponent(location.subject.slice('renderer:'.length))}${hash ? `/${hash}` : ''}`
  }
  const main = [location.view, ...(location.subject === undefined ? [] : [segment(location.subject), ...(location.args ?? []).map(segment)])].join('/')
  const at = location.pane
  const shows = at?.shows === undefined ? [] : [at.shows, ...(at.args ?? [])]
  const pane = at && [at.view, ...(at.subject === undefined ? [] : [at.subject, ...shows].map(segment))].join('/')
  return `#v/${main}${pane ? `;${pane}` : ''}`
}

/** The page's panes before views, and the view each is now. */
const PANE_VIEWS: Record<string, string> = Object.fromEntries(PANES.map((p) => [p.name, p.view]))

/** The latest showing of `target` on the card `id`, as the board holds it. */
const latestShown = (board: Board, id: string, target: string) => {
  const card = findCard(board, id)
  const shown = card?.shown.filter((s) => s.target === target).at(-1)
  return card && shown && shownSubject(card, shown)
}

/**
 * A renderer's location by its short form, `r/<name>[/<its own hash>]`: the hash is the framed renderer's, as it
 * wrote it, everything after the name's slash.
 */
const rendererForm = (body: string): Location | undefined => {
  const at = body.indexOf('/')
  const name = decodeURIComponent(at < 0 ? body : body.slice(0, at))
  return name ? rendererLocation(name, at < 0 ? '' : body.slice(at + 1)) : undefined
}

/**
 * A worker's location by its short form, `<id>`, `<id>/<pane>` or `<id>/shown:<target>` (the target's latest
 * showing, read on `board`): the form Tower.app and notifications open. A tab it doesn't know opens the worker alone;
 * more segments name no location.
 */
const cardForm = (body: string, board: Board): Location | undefined => {
  const [id, pane, ...more] = body.split('/')
  if (!id || more.length) return undefined
  const card = { view: 'tower/card', subject: `card:${id}` }
  if (pane === undefined) return card
  const named = decodeURIComponent(pane)
  if (PANE_VIEWS[named]) return { ...card, pane: { view: PANE_VIEWS[named] } }
  if (!named.startsWith('shown:')) return card
  const shown = latestShown(board, id, named.slice('shown:'.length))
  return shown ? { ...card, pane: { view: coreViewOn('shown', (shown.value as Text).type!).id, subject: shown.key } } : card
}

/**
 * The location `hash` names (`location.hash`, with or without its `#`): by the grammar `hashOf` writes, or a worker's
 * short form (`cardForm`), which `board` resolves where it names a showing by its target. `undefined` for the empty
 * hash, the skyline's, and for one that names no view.
 */
export const locationOf = (hash: string, board: Board): Location | undefined => {
  const body = hash.replace(/^#/, '')
  if (!body) return undefined
  if (body.startsWith('r/')) return rendererForm(body.slice(2))
  if (!body.startsWith('v/')) return cardForm(body, board)
  const [main, pane] = body.slice(2).split(';')
  const [cap, name, key, ...args] = main.split('/')
  if (!cap || !name) return undefined
  const [paneCap, paneName, paneKey, shows, ...paneArgs] = pane?.split('/') ?? []
  return {
    view: `${cap}/${name}`,
    ...(key !== undefined && { subject: decodeURIComponent(key) }),
    ...(paneCap &&
      paneName && {
        pane: {
          view: `${paneCap}/${paneName}`,
          ...(paneKey !== undefined && { subject: decodeURIComponent(paneKey) }),
          ...(shows !== undefined && { shows: decodeURIComponent(shows) }),
          ...(paneArgs.length && { args: paneArgs.map(decodeURIComponent) }),
        },
      }),
    ...(args.length && { args: args.map(decodeURIComponent) }),
  }
}
