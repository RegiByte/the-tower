import type { Board, Card, CardShown } from '../bridge/board.ts'
import { addedActions, badgesHtml, heldActions } from './adds.ts'
import { actionsHtml, drawnActions, heldIn, iconActionsHtml } from './action-region.ts'
import { shownFrom } from './brief.ts'
import { domId } from './dom-id.ts'
import { subjectAreaHtml, subjectButtonHtml } from './elements.ts'
import type { Action, Added } from './extensions.ts'
import { ago, esc } from './format.ts'
import { ICON } from './icons.ts'
import { panesOf } from './keymap.ts'
import { can } from './offered.ts'
import { morphPanel } from './panel-kit.ts'
import { overflowOf, type Overflow, type Region } from './regions.ts'
import { menuPins, subjectMenu, type MenuPin } from './subject-menu.ts'
import { cardSubject, parentOf, shownSubject, type Subject } from './subjects.ts'
import type { Hosted, HostDeps, ViewHost } from './view-host.ts'
import { keyedTip } from './view-parts.ts'
import { VIEWER_KEYS, WORKER_OPENS, type WorkerOpens } from './viewer.ts'
import { offeredIn, ordered, paneShows, pickView, shownOf, type Pane, type RegionHandle, type TabWords, type View } from './views.ts'
import { shownKey, shownTitles } from './worker-details.ts'

/** The worker tab row, showing controls, overflow forms and panels. @since 2.184 */
export const tabRegionsCss = `
.pane-tab { min-height: var(--control); padding: 0 var(--sp-m); font-size: var(--fs-s); color: var(--muted); }
.pane-tab .icon-btn { margin-block: -1px; }
.pane-tab .icon-btn .icon { width: var(--icon-s); height: var(--icon-s); }
.pane-tab:has(> .icon-btn:last-child) { padding-right: 0; }
.pane-tab.on { color: var(--ink); background: var(--selected-fill); }
.pane-tab small { margin-left: var(--sp-xs); color: var(--faint); font-variant-numeric: tabular-nums; }
.pane-tab small.unseen { color: var(--accent); font-weight: 700; }
/* A shown tab: the button that opens it, then its icons, the open one's ⋯ and its close, drawn as one tab. */
.pane-tab.shown-tab { padding-left: 0; font-weight: 700; cursor: pointer; }
.pane-tab.shown-tab:hover { background: var(--hover); }
.tab-row .shown-tab.on { grid-template-columns: minmax(2em, max-content); }
.shown-tab > .shown-pick { display: flex; align-items: center; min-width: 0; min-height: calc(var(--control) - 2px); padding: 0 var(--sp-2xs) 0 var(--sp-m); border: 0; background: none; color: inherit; font: inherit; }
.shown-pick > .shown-name { min-width: 0; max-width: 16em; overflow: hidden; text-overflow: ellipsis; }
.shown-pick > small { flex: none; }
.shown-pick:focus-visible { outline-offset: -2px; }
.shown-tab tower-menu-button button { min-width: calc(var(--control) - 2px); min-height: calc(var(--control) - 2px); }

/* A worker's tablist owns its tabs from an element of its own, which takes no room in the row and lies over all of
   it, so the tablist has a box around its tabs; presses go through it. */
.tab-row:has(> .tab-owner) { position: relative; }
.tab-row > .tab-owner { position: absolute; inset: 0; pointer-events: none; }

/* A worker's tabs in the scroll form: past the pane commands' tabs, the rest scroll above a thin scrollbar that always
   keeps its track, so the row is as tall whether or not they overflow, or there are any; its thumb shows while the
   pointer is over them, and they fade at an edge past which more hide. The tabs keep a focus ring's room on each side,
   the track below it. A head lends the room below its tab line (\`--tabs-room\`) to that ring and track; what it doesn't
   lend is matched above the tabs, so they stay level with the pane commands' tabs. */
.tab-row > .tab-set > .tab-scroll { --fade: 2.5em; --ring: 3px; --bar: 3px; --lent: min(calc(var(--ring) + var(--bar)), var(--tabs-room, 0px));
  flex: 0 1 auto; min-width: 3em; display: flex; gap: var(--sp-s); overflow-x: scroll; overflow-y: hidden; overscroll-behavior-x: contain; scroll-padding-inline: var(--fade);
  padding-block: calc(2 * var(--ring) + var(--bar) - var(--lent)) var(--ring); margin-block: calc(-1 * var(--ring)) calc(-1 * var(--lent));
  min-height: calc(var(--control) + 3 * var(--ring) + 2 * var(--bar) - var(--lent)); scrollbar-width: auto; scrollbar-color: auto; }
.tab-scroll .pane-tab { flex: none; max-width: 100%; }
.tab-row > .tab-set > .tab-scroll:empty { min-width: 0; }
/* A row too narrow for the panes' tabs and room for a tab past them, as a grid cell with heads hidden is: the scroller
   starts at that room, or its tabs' width when less, never gives any of it up and grows into what the panes' tabs leave,
   as wide as its tabs at most; the panes' tabs give way instead, their labels cut short, down to 3em each. */
.tab-row > .tab-set.tabs-scroll > .tab-scroll:not(:empty) { flex: 1 0 7em; max-width: max-content; }
.tab-row > .tab-set.tabs-scroll > .pane-tab { flex: 0 1 auto; min-width: 3em; display: inline-flex; align-items: center; overflow: hidden; }
.tabs-scroll > .pane-tab .tab-word { min-width: 1.5em; overflow: hidden; text-overflow: ellipsis; }
.tab-scroll::-webkit-scrollbar { height: var(--bar); }
.tab-scroll::-webkit-scrollbar-track { background: transparent; }
/* The thumb paints the scroller's color, which only its tabs' own colors hide: WebKit repaints a scrollbar when that
   color changes, not when the thumb's own style does. */
.tab-row > .tab-set > .tab-scroll { color: transparent; }
.tab-row > .tab-set > .tab-scroll:is(:hover, :focus-within) { color: var(--line-strong); }
.tab-scroll::-webkit-scrollbar-thumb { background: none; border-radius: 2px; box-shadow: inset 0 0 0 var(--bar); }
.tab-scroll::-webkit-scrollbar-thumb:hover { color: var(--muted); }
@supports not selector(::-webkit-scrollbar) {
  .tab-row > .tab-set > .tab-scroll { scrollbar-width: thin; scrollbar-color: transparent transparent; }
  .tab-row > .tab-set > .tab-scroll:is(:hover, :focus-within) { scrollbar-color: var(--line-strong) transparent; }
}
.tab-scroll:is(.more-before, .more-after) { mask-size: 100% calc(100% - var(--bar)), 100% var(--bar); mask-position: top, bottom; mask-repeat: no-repeat; }
.tab-scroll.more-after { mask-image: linear-gradient(to right, #000 calc(100% - var(--fade)), transparent), linear-gradient(#000, #000); }
.tab-scroll.more-before { mask-image: linear-gradient(to left, #000 calc(100% - var(--fade)), transparent), linear-gradient(#000, #000); }
.tab-scroll.more-before.more-after { mask-image: linear-gradient(to right, transparent, #000 var(--fade), #000 calc(100% - var(--fade)), transparent), linear-gradient(#000, #000); }

/* A worker's tabs in the menu form: those that fit on one row, the rest behind "+n ▾" after the tablist. */
.tab-row > .tab-set.tabs-menu { flex: 0 1 auto; min-width: 0; display: flex; gap: var(--sp-s); overflow: hidden; padding-block: 2px; margin-block: -2px; }
.tabs-menu .pane-tab { flex: none; max-width: 100%; }
.tab-row > .tab-set.tabs-menu.tight .pane-tab:not(.shown-tab) { flex: 0 1 auto; min-width: 3em; display: inline-flex; align-items: center; overflow: hidden; }
.tabs-menu.tight .tab-word { min-width: 1.5em; overflow: hidden; text-overflow: ellipsis; }
.tab-row > .tab-set.tabs-menu.tight .shown-tab { flex: 0 1 auto; min-width: min-content; }
.tab-row .tabs-more { color: var(--ink); }
tower-menu-button:has(button[hidden]) { display: none; }
.tabs-adds { display: contents; }
.tabs-adds > * { flex: none; }

/* A worker's tabs in the wrap form: every tab drawn, on as many rows as they take, the row growing. */
.tab-row > .tab-set.tabs-wrap { flex: 0 1 auto; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-xs) var(--sp-s); }
.tabs-wrap .pane-tab { flex: none; max-width: 100%; }
.pane-panel { position: absolute; inset: 0; display: flex; flex-direction: column; }
.pane-panel:not(.on) { visibility: hidden; }
`

/** How many tab rows have drawn their "+n ▾" menu on this page: each one's menu gets an id of its own. */
let tabMenus = 0

/** How many showings stay drawn at once across every worker, the least recently shown closed first. */
const SHOWN_KEPT = 8

/** The region inside an open shown tab: what the layout pins there of its subject menu's lines, drawn on the tab. */
const SHOWN_TAB = 'shown.tab'

/** A tab's key: its view and its subject. */
const tabKey = (view: string, subject: string) => `${view}|${subject}`


type MenuItem = { value: string; label: string; hint?: string }

/** The location owning a worker's current pane and receiving its tab picks. @since 2.184 */
export type PaneScope = { pane: () => { on: boolean; pane: Pane | undefined }; pick: (pane: Pane) => void }

/** A renderer's readers and handlers for the worker tab row. @since 2.184 */
export type TabRegionsDeps = Pick<HostDeps, 'board' | 'views' | 'layout' | 'declared' | 'kit'> & {
  /** The viewer's store (`tower.store`), where the tab a worker opens on is read (`VIEWER_KEYS.workerOpens`). @since 2.196 */
  store: Pick<HostDeps['tower']['store'], 'get' | 'set' | 'on'>
  hosting: () => Pick<ViewHost, 'tabWords' | 'mountView'>
  unshown: () => ReadonlySet<string>
  onPrefs: (remeasure: () => void) => () => void
  runLine: (subject: string, line: string) => void
}

/**
 * A view host's tabs fill. Pass `tabs` as `fills.tabs`, supply the resulting host through `hosting` and register
 * `arrived` with its `onArrival` so waiting tabs redraw. Include `rendererLayer(tabRegionsCss)` in the page.
 * If the location owns the pane, call `scope(el, scope)` before mounting the worker on `el`. Otherwise the row
 * keeps its own pick. Use `at(el)` to read the mounted row, open a pane or focus its terminal.
 * Supply the subject menu's `runLine` for pinned lines. The renderer handles clicks on `data-added` and
 * `data-unshow`, returning the latter's keys from `unshown`. @since 2.184
 */
export function tabRegions(deps: TabRegionsDeps) {
  const { board, views, declared, layout, hosting, unshown } = deps
  /** The command that opens the view `id` where it is a pane. */
  const paneCommand = (id: string) => panesOf(board()).find((p) => p.view === id)?.command

  /** Each tabs region, by the element of the view it is in: where a tab's chord finds it. */
  const regionsByHost: WeakMap<HTMLElement, ReturnType<typeof tabs>> = new WeakMap()

  /** Every tabs region drawn, to draw again when a module it waits for arrives. */
  const tabbed: Set<{ draw: () => void }> = new Set()

  /** What a mounted tabs region reads from the page, by the element of the view it is in. */
  const scopes: WeakMap<HTMLElement, PaneScope> = new WeakMap()

  /** The showings mounted in every tabs region, the least recently shown first. */
  const shownKept: { key: string, drop: () => void }[] = []

  /**
   * A tabs region on a worker: a tab for each view the region offers on its card (in the layout's order, where its
   * `tab` says it has one), then one for each thing it showed and the viewer hasn't closed, by the view its type picks,
   * or another view the tab open names for it that takes its type (Open Text on a markdown file).
   * The tab strip is drawn in the element marked `data-holds="tabs"`, the views in `data-holds="views"`. A tab is
   * mounted the first time it shows, then stays under the one shown, hidden by visibility (a hidden terminal would refit
   * the PTY to nothing). The tab open is the location's for the main pane's worker (`scope`), else the region's own;
   * none named, the one the location named last, else the terminal while the worker drives, else its brief.
   */
  function tabs(host: HTMLElement, region: Region, subject: Subject, options: Record<string, Record<string, unknown>>, scope: PaneScope | undefined): RegionHandle & { tabs: () => { views: string[], open: string | undefined, at: { view: string, subject: string } | undefined }, toPane: (id: string) => boolean, focusTerminal: () => void } {
    /** The mount the strip is drawn in: its tabs' and panels' ids start with it, so a worker drawn twice repeats none. */
    const mountScope = (host.closest('[data-scope]') as HTMLElement).dataset.scope
    const strip = heldIn(host, 'tabs') ?? host
    const panels = heldIn(host, 'views') ?? host
    for (const el of new Set([strip, panels])) (el.dataset.region = region.id), (el.dataset.subject = subject.key)
    let card = (subject.value as Card)
    /** A showing's name among the worker's others: a file's folder joins its name while another has the same name. */
    const shownTitle = (s: CardShown) => shownTitles(card.shown)(s)
    /** The tab picked here, where no location names one. */
    let picked: Pane | undefined
    /** The tab the location named while this worker was last on screen. */
    let seenPane: Pane | undefined
    /** The tab open, by key. */
    let open: string | undefined
    let seen = true
    const mounted: Map<string, { hosted: Hosted, panel: HTMLElement }> = new Map()
    /** What each tab shows below its subject, by key, as last handed to it or told by it. */
    const below: Map<string, Pick<Pane, 'shows' | 'args'>> = new Map()

    type TabOf = { key: string, view: View, subject: Subject, showing?: CardShown, words?: TabWords }

    /** A tab's view's options: the layout's, under those the region was asked with. */
    const optionsOf = (v: View) => ({ ...layout()[region.id]?.options?.[v.id], ...options[v.id] })

    /** Whether a view offered here still waits for its module to say whether it has a tab: no tab opens before, so the default can't pick one it would pass over. */
    const waiting = () => offeredIn(views(), region, layout(), deps.kit, subject).some((v) => v.module && hosting().tabWords(v, subject) === 'waiting')

    function tabsOf(): TabOf[] {
      const offered = offeredIn(views(), region, layout(), deps.kit, subject).filter((v) => v.module)
      const own = ordered(offered, layout()[region.id]?.order).flatMap((v) => {
        const words = hosting().tabWords(v, subject)
        return words === undefined || words === 'waiting' ? [] : [{ key: tabKey(v.id, subject.key), view: v, subject, words }]
      })
      const closedHere = unshown()
      const at = scope?.pane()
      if (at?.on && at.pane) seenPane = at.pane
      const pane = scope ? seenPane : picked
      const showings = card.shown.filter((s) => !closedHere.has(shownKey(s))).flatMap((s) => {
        const shown = shownSubject(card, s)
        const offeredOn = offeredIn(views(), region, layout(), deps.kit, shown)
        const v = (pane?.subject === shown.key ? openedAs(offeredOn, pane.view, shown) : undefined) ?? pickView(board(), offeredOn, layout()[region.id]?.order, shown)
        return v ? [{ key: tabKey(v.id, shown.key), view: v, subject: shown, showing: s }] : []
      })
      return [...own, ...showings]
    }

    /**
     * The view a pane names for a showing, among those offered on it, where that view takes its type and is not the
     * core's own pick for it, which is all the page's short form names: Open Text on a markdown file.
     */
    const openedAs = (offered: View[], view: string, shown: Subject) =>
      view === pickView(board(), offered.filter((v) => v.cap === 'tower'), undefined, shown)?.id ? undefined : offered.find((v) => v.id === view && pickView(board(), [v], undefined, shown) === v)

    /** The tab a pane names among `all`: a showing's by its subject alone, whatever view the pane names. */
    const named = (all: TabOf[], pane: Pane | undefined) => pane && all.find((t) => (t.showing ? t.subject.key === pane.subject : t.view.id === pane.view && (pane.subject === undefined || t.subject.key === pane.subject)))

    /**
     * The tab the viewer has a worker open on where nothing names one (`VIEWER_KEYS.workerOpens`), and the tab they last
     * picked (`VIEWER_KEYS.lastTab`): none until read from the store, and no default tab opens before.
     */
    let opens: { on: WorkerOpens; last: string } | undefined
    const readOpens = () =>
      void Promise.all([deps.store.get(VIEWER_KEYS.workerOpens), deps.store.get(VIEWER_KEYS.lastTab)]).then(([on, last]) => {
        if (!tabbed.has(self)) return
        opens = { on: WORKER_OPENS.find((w) => w === on) ?? 'terminal', last: typeof last === 'string' ? last : '' }
        draw()
      })

    /** Whether a worker opens on a tab of view `id`: its terminal only while it drives or has no brief, its brief while it has one. */
    const opensOn = (id: string) => (id === 'tower/terminal' ? can(card, 'drive') || !can(card, 'brief') : id === 'tower/brief' ? can(card, 'brief') : true)

    /**
     * The tab the viewer opens workers on (`opens`), where the worker opens on it; else the terminal while the worker
     * drives (or has no brief), else its brief.
     */
    const byDefault = (all: TabOf[]) => {
      const want = opens?.on === 'last' ? opens.last : opens?.on === 'brief' ? 'tower/brief' : 'tower/terminal'
      const fallback = can(card, 'drive') || !can(card, 'brief') ? 'tower/terminal' : 'tower/brief'
      return (opensOn(want) ? all.find((t) => !t.showing && t.view.id === want) : undefined) ?? all.find((t) => t.view.id === fallback) ?? all[0]
    }

    /** A tab's words: the view's own `tab` export's while mounted, else what it gave when listed. */
    const wordsOf = (t: TabOf): TabWords => mounted.get(t.key)?.hosted.tab() ?? t.words ?? {}

    /** What a view's tab says it opens. */
    const hintOf = (t: TabOf) => wordsOf(t).hint ?? t.view.words.hint ?? t.view.words.label

    /** A tab's panel's id. */
    const panelId = (t: TabOf) => domId(`${mountScope}/panel`, t.key)

    /** The id of a tab's `role=tab` button: a showing's names its subject, as the area around it does. */
    const tabId = (t: TabOf) => (t.showing ? domId(`${mountScope}/tab/pick`, t.subject.key) : domId(`${mountScope}/tab`, t.key))

    const tabHtml = (t: TabOf, on: boolean) => (t.showing ? shownTabHtml(t.showing, on, t.key, tabId(t), panelId(t)) : viewTabHtml(t, on, hintOf(t)))

    /** A tab whose label may be cut short: its tip says its name first. */
    const namedTabHtml = (t: TabOf, on: boolean) => (t.showing ? tabHtml(t, on) : viewTabHtml(t, on, `${t.view.words.label} · ${hintOf(t)}`))

    /** A view's tab, `hint` its tip. */
    function viewTabHtml(t: TabOf, on: boolean, hint: string) {
      const command = paneCommand(t.view.id)
      const words = wordsOf(t)
      const tip = command ? keyedTip(board().keys, hint, command) : `data-tip="${esc(hint)}"`
      const tally = words.text ? `<small${words.tone ? ` class="${words.tone}"` : ''}${words.tip ? ` data-tip="${esc(words.tip)}"` : ''}>${esc(words.text)}</small>` : ''
      return `<button class="pane-tab ${on ? 'on' : ''}" role="tab" aria-selected="${on}" tabindex="${on ? 0 : -1}" id="${esc(tabId(t))}" aria-controls="${esc(panelId(t))}" ${tip} data-tab="${esc(t.key)}"><span class="tab-word">${esc(t.view.words.label)}</span>${tally}</button>`
    }

    /** Who put a showing beside the worker, as its tab's tip opens: the worker itself, the user, or the worker that placed it. */
    function shownBy(s: CardShown) {
      if (!s.placedBy) return `${card.callsign} showed ${s.target}`
      const placer = s.placedBy.session && board().floors.flatMap((f) => f.cards).find((c) => c.id === s.placedBy!.session)
      return `${s.placedBy.session ? (placer ? placer.callsign : 'another worker') : 'you'} put ${s.target} beside ${card.callsign}`
    }

    /**
     * What a worker showed, as a tab: a link opens in a browser tab, anything else also opens out of the tower. The tab is
     * the `role=tab` button naming the showing, with its icons and close beside it in one `.shown-tab`; the open one also
     * holds the ⋯ of its subject menu, a button of its own since a button holds no other. The tablist owns the button
     * alone (`ownerHtml`), so what sits beside it is no child of the tablist.
     */
    function shownTabHtml(s: CardShown, on: boolean, key: string, id: string, panel: string) {
      const from = shownFrom(card.lineage, s)
      const what = `${shownBy(s)} · ${ago(Date.now() - s.at)} ago${from ? ` · in ${from.label}` : ''}`
      const subject = shownSubject(card, s)
      return subjectAreaHtml(`${mountScope}/tab`, subject.key, `<span class="pane-tab shown-tab ${on ? 'on' : ''}" data-tab="${esc(key)}">` +
        `<button class="shown-pick" role="tab" aria-selected="${on}" tabindex="${on ? 0 : -1}" id="${esc(id)}" aria-controls="${esc(panel)}" data-tip="${esc(what)}" data-tab="${esc(key)}">` +
        `<span class="shown-name">${s.kind === 'link' ? `${ICON.remote} ` : ''}${esc(shownTitle(s))}</span>${from ? `<small>${from.mark}</small>` : ''}</button>` +
        (on ? tabPinsHtml(subject, s) : '') +
        (on ? subjectButtonHtml(`${mountScope}/tab`, subject.key, `${shownTitle(s)}: menu`) : '') +
        `<span class="icon-btn" data-unshow="${esc(shownKey(s))}" aria-hidden="true" data-tip="close: it comes back if shown again">${ICON.close}</span></span>`)
    }

    /**
     * What the open shown tab draws of its subject menu's lines (`shown.tab`): those its layout pins, in the pins' order,
     * then the extensions' commands it doesn't, as many as its `actions` budget lets, all of them with none; less the
     * hidden. The rest stay in the menu. An extension's command runs as its button does, any other line as its menu runs it.
     * A link's tab draws no `out`: the link opens outside the tower, and its name's ↗ already says so. The menu is read
     * with the card the tabs draw held, so a worker the board left out keeps its pins.
     */
    function tabPinsHtml(subject: Subject, s: CardShown) {
      const held = cardSubject(card)
      const m = subjectMenu(board(), subject.key, { open: [], origins: {}, held: (key) => (key === held.key ? held : undefined) })
      if (!m) return ''
      const entry = layout()[SHOWN_TAB]
      const pins = entry?.pinned ?? []
      const shown = menuPins(m, declared().find((r) => r.id === SHOWN_TAB)?.holds ?? []).filter((p) => !entry?.hidden?.includes(p.pin) && !(s.kind === 'link' && p.pin === 'out'))
      const pinned = pins.flatMap((pin) => shown.filter((p) => p.pin === pin))
      const added = shown.filter((p) => p.line.does.t === 'added' && !pins.includes(p.pin)).slice(0, entry?.actions ?? Infinity)
      return [...pinned, ...added].map((p) => pinHtml(subject, p)).join('')
    }

    /** One line pinned on a shown tab: its icon alone, its label where it has none, its label the tip. */
    function pinHtml(subject: Subject, { line }: MenuPin) {
      if (line.does.t === 'added') return iconActionsHtml(board(), subject, [line.does.action])
      return `<span class="icon-btn" data-menu-line="${esc(line.id)}" aria-hidden="true" data-tip="${esc(line.label)}">${line.icon ? ICON[line.icon] : esc(line.label)}</span>`
    }

    /**
     * What extensions add to a showing that the page's region `id` holds: its badges, and its actions drawn by `drawn`. */
    function heldHtml(id: string, on: Subject, drawn: (board: Board, subject: Subject, actions: Added<Action>[]) => string) {
      const holds = declared().find((r) => r.id === id)?.holds ?? []
      const entry = layout()[id]
      const actions = drawnActions(entry, heldActions(holds, addedActions(board(), on)))
      return `${holds.includes('badges') ? badgesHtml(board(), on) : ''}${drawn(board(), on, actions)}`
    }

    /**
     * The tab to open: the location's while its worker is on screen, else the one picked here, else the default; none
     * newly opened while its worker is hidden. A location on screen naming no tab (the worker gone back to by its row)
     * keeps the tab it last named, and is told it a microtask later, so the address says what is open.
     */
    function wanted(all: TabOf[]) {
      const at = scope?.pane()
      if (at && !at.on) return all.find((t) => t.key === open)
      const back = at && !at.pane ? named(all, seenPane) : undefined
      if (back) queueMicrotask(() => scope?.pane().on && !scope.pane().pane && pick(back))
      return back ?? named(all, at ? at.pane : picked) ?? (opens ? byDefault(all) : undefined)
    }

    /** A showing shown is the most recently shown; past `SHOWN_KEPT`, the least recently shown is closed. */
    function keptShown(key: string) {
      const at = shownKept.findIndex((k) => k.key === key)
      if (at >= 0) shownKept.splice(at, 1)
      shownKept.push({ key, drop: () => closeTab(key) })
      const extra = shownKept.length - SHOWN_KEPT
      if (extra > 0) for (const k of shownKept.splice(0, extra)) k.drop()
    }

    function closeTab(key: string) {
      const m = mounted.get(key)
      if (!m) return
      mounted.delete(key)
      below.delete(key)
      if (key === open) open = undefined
      m.hosted.close()
      m.panel.remove()
      const at = shownKept.findIndex((k) => k.key === key)
      if (at >= 0) shownKept.splice(at, 1)
    }

    function mountTab(t: TabOf) {
      const panel = document.createElement('div')
      panel.className = 'pane-panel'
      panel.id = panelId(t)
      panel.role = 'tabpanel'
      panel.ariaLabel = t.showing ? shownTitle(t.showing) : t.view.words.label
      panel.dataset.region = region.id
      panel.dataset.subject = t.subject.key
      const root = document.createElement('div')
      root.className = 'view-root'
      panel.append(root)
      panels.append(panel)
      if (scope) scopes.set(root, scope)
      const hosted = hosting().mountView(t.view, root, t.subject, { scale: region.scale, options: optionsOf(t.view), showing: (s) => told(t.key, s) })
      mounted.set(t.key, { hosted, panel })
      return mounted.get(t.key)
    }

    /** Opens the tab `wanted` names, mounting it the first time; the tab left told it is no longer seen. */
    function draw() {
      const all = tabsOf()
      for (const key of [...mounted.keys()]) if (!all.some((t) => t.key === key)) closeTab(key)
      const to = waiting() ? undefined : wanted(all)
      if (to && to.key !== open) {
        mounted.get(open ?? '')?.hosted.visible(false)
        open = to.key
        const m = mounted.get(to.key) ?? mountTab(to)
        m?.hosted.visible(seen)
        if (to.showing) keptShown(to.key)
      }
      for (const [key, m] of mounted) {
        m.panel.classList.toggle('on', key === open)
        m.panel.inert = key !== open
      }
      handOpen(all)
      const name = formOf()
      if (name !== formNow.name) formNow.close(), (formNow = { name, ...forms[name]() })
      formNow.draw(all, shownAddsHtml(all))
    }

    /**
     * A form the tab row is drawn in: made as the row takes it, then drawn on every draw, told when the row resizes and
     * when the type changes (the viewer's scale or face, a web font loaded), and closed as the row leaves it.
     */
    type TabsForm = { draw: (all: TabOf[], adds: string) => void, resized: () => void, remeasure: () => void, close: () => void }

    /** The forms the tab row is drawn in, by the overflow each draws. */
    const forms: Record<'scroll' | 'menu' | 'wrap', () => TabsForm> = {
      scroll: () => ({ draw: tabsScroll, resized: () => (bringOpen((scrollerOf() as HTMLElement)), markEdges((scrollerOf() as HTMLElement))), remeasure: () => {}, close: () => {} }),
      menu: tabsMenu,
      wrap: () => ({ draw: tabsWrap, resized: () => {}, remeasure: () => {}, close: () => {} }),
    }

    /** The form the row is drawn in now: none before the first draw. */
    let formNow: TabsForm & { name?: keyof typeof forms } = { draw: () => {}, resized: () => {}, remeasure: () => {}, close: () => {} }

    /** The form the layout picks among those the region offers; a region offering none is drawn scrolling. */
    function formOf(): keyof typeof forms {
      if (!region.overflows) return 'scroll'
      return (overflowOf((region as Region & { overflows: Overflow[] }), layout()[region.id]) as keyof typeof forms)
    }

    /** What extensions add to the open showing (`shown.head`), after the tablist: nothing when they add nothing. */
    function shownAddsHtml(all: TabOf[]) {
      const showing = all.find((t) => t.key === open)?.showing
      if (!showing) return ''
      const adds = heldHtml('shown.head', shownSubject(card, showing), actionsHtml)
      return adds && `<span class="shown-adds" role="group" aria-label="on ${esc(shownTitle(showing))}">${adds}</span>`
    }

    /**
     * The worker's tablist: the tabs `tabs`, in their order, owned by an element of their own, so the tablist holds only
     * tabs while the open shown tab's ⋯ and pins stay drawn beside its button.
     */
    const ownerHtml = (tabs: TabOf[]) => `<span class="tab-owner" role="tablist" aria-label="views of ${esc(card.callsign)}" aria-owns="${esc(ownsOf(tabs))}"></span>`

    /** The ids of the `role=tab` buttons of `tabs`, as `aria-owns` lists them. */
    const ownsOf = (tabs: TabOf[]) => tabs.map(tabId).join(' ')

    /** The worker's tabs around `inner`, as form `form` lays them out. */
    const tabSetHtml = (form: keyof typeof forms, inner: string) => `<span class="tab-set tabs-${form}">${inner}</span>`

    const tabsHtml = (tabs: TabOf[]) => tabs.map((t) => tabHtml(t, t.key === open)).join('')

    /**
     * The scroll form: the tabs of the panes stay put, and every other tab, extension views and
     * showings alike, scrolls sideways in a `.tab-scroll` past them, with a thin scrollbar and a fade at an edge past
     * which more hide. The open tab is brought into view as it opens, as the scroller is first drawn and as the row
     * resizes; the morph keeps the scroller, and where the viewer left it, through every other draw.
     */
    function tabsScroll(all: TabOf[], adds: string) {
      const fixed = all.filter((t) => !t.showing && paneCommand(t.view.id))
      const rest = all.filter((t) => !fixed.includes(t))
      morphPanel(strip, ownerHtml([...fixed, ...rest]) + tabSetHtml('scroll', `${tabsHtml(fixed)}<span class="tab-scroll${faded}">${tabsHtml(rest)}</span>`) + adds)
      const scroller = (scrollerOf() as HTMLElement)
      if (scroller !== brought.scroller || open !== brought.open) (bringOpen(scroller), markEdges(scroller))
      brought.scroller = scroller
      brought.open = open
      watchEdges(scroller)
    }

    /** The wrap form: every tab in the layout's order, on as many rows as they take. */
    function tabsWrap(all: TabOf[], adds: string) {
      morphPanel(strip, ownerHtml(all) + tabSetHtml('wrap', tabsHtml(all)) + adds)
    }

    /**
     * The menu form: the tabs that fit on one row, the rest behind "+n ▾" after them, a `<tower-menu>` of them. The tabs a pane chord opens and the open tab are always drawn, their labels cut short when even they
     * don't fit; the tab last picked from the menu is drawn next while it fits, then the others fill what room is left
     * in the layout's order, each drawn where that order puts it. Each tab's width is read while every tab is drawn,
     * and remembered by what it draws until the row's width or the type changes.
     * The tablist, the tabs' row, "+n ▾" and the showing's adds are the row's own while it is in this form, made once:
     * the tabs and the adds are morphed into theirs, never replaced.
     */
    function tabsMenu(): TabsForm {
      strip.replaceChildren()
      const owner = document.createElement('span')
      owner.className = 'tab-owner'
      owner.role = 'tablist'
      const list = document.createElement('span')
      list.className = 'tab-set tabs-menu'
      const more = document.createElement('button')
      more.type = 'button'
      more.className = 'pane-tab tabs-more'
      more.hidden = true
      const listed = document.createElement('tower-menu') as HTMLElement & { items: MenuItem[]; readonly open: boolean; api: { close(): void } }
      listed.id = `tabs-more-${++tabMenus}`
      listed.dataset.owned = 'children'
      const opens = document.createElement('tower-menu-button')
      opens.setAttribute('for', listed.id)
      opens.dataset.owned = 'children'
      opens.append(more)
      const addsAt = document.createElement('span')
      addsAt.className = 'tabs-adds'
      strip.append(owner, list, opens, listed, addsAt)
      listed.addEventListener('action', (e) => {
        const t = tabsOf().find((t) => itemKey(t) === (e as CustomEvent<{ value: string }>).detail.value)
        if (t) (swapped = t.key), chose(t)
      })
      /** The tab last picked from the menu. */
      let swapped: string | undefined
      /** Each tab's width on the row, its gap included, by what it draws. */
      const widths: Map<string, number> = new Map()
      /** "+n ▾"'s width, its gap included, as wide as it ever reads. */
      let moreWidth = 0
      /** The row's width when the widths were read. */
      let room = -1

      const itemKey = (t: TabOf) => `${card.id} tab ${t.key}`
      /** What a tab draws, but its tip, which tells the time: it names the tab's width. */
      const drawsOf = (t: TabOf) => tabHtml(t, t.key === open).replace(/ data-tip="[^"]*"/g, '')
      const gapOf = (el: HTMLElement) => parseFloat(getComputedStyle(el).columnGap) || 0

      /** Draws every tab and "+n ▾" at its widest, and keeps their widths. */
      function measure(all: TabOf[]) {
        list.classList.remove('tight')
        morphPanel(list, tabsHtml(all))
        more.hidden = false
        more.textContent = `+${all.length} ▾`
        const gap = gapOf(list)
        ;[...list.querySelectorAll('.pane-tab')].forEach((el, n) => widths.set(drawsOf(all[n]), el.getBoundingClientRect().width + gap))
        moreWidth = more.getBoundingClientRect().width + gapOf(strip)
      }

      /**
       * The tabs drawn in place, in the layout's order, those tucked behind "+n ▾", and whether the drawn are tight: the
       * tabs a pane chord opens and the open tab, which are never tucked, wider than the room, so their labels shrink.
       */
      function fit(all: TabOf[]) {
        const widthOf = (ts: TabOf[]) => ts.reduce((n, t) => n + (widths.get(drawsOf(t)) as number), 0) - (ts.length ? gapOf(list) : 0)
        const added = addsAt.firstElementChild ? addsAt.firstElementChild.getBoundingClientRect().width + gapOf(strip) : 0
        const free = strip.clientWidth - added
        if (widthOf(all) <= free) return { drawn: all, tucked: [], tight: false }
        const kept = all.filter((t) => (!t.showing && paneCommand(t.view.id)) || t.key === open)
        let left = free - moreWidth - widthOf(kept)
        const filled = new Set(kept)
        const picked = all.find((t) => t.key === swapped && !filled.has(t))
        for (const t of picked ? [picked, ...all] : all) {
          if (filled.has(t)) continue
          const width = (widths.get(drawsOf(t)) as number)
          if (left - width < 0) break
          left -= width
          filled.add(t)
        }
        return { drawn: all.filter((t) => filled.has(t)), tucked: all.filter((t) => !filled.has(t)), tight: left < 0 }
      }

      const itemOf = (t: TabOf): MenuItem => {
        const words = wordsOf(t)
        return { value: itemKey(t), label: t.showing ? shownTitle(t.showing) : t.view.words.label, ...(words.text && { hint: words.text }) }
      }

      return {
        draw(all, adds) {
          morphPanel(addsAt, adds)
          owner.setAttribute('aria-label', `views of ${card.callsign}`)
          if (strip.clientWidth !== room) widths.clear(), (room = strip.clientWidth)
          if (all.some((t) => !widths.has(drawsOf(t)))) measure(all)
          const { drawn, tucked, tight } = fit(all)
          list.classList.toggle('tight', tight)
          morphPanel(list, drawn.map((t) => (tight ? namedTabHtml : tabHtml)(t, t.key === open)).join(''))
          owner.setAttribute('aria-owns', ownsOf(drawn))
          more.hidden = !tucked.length
          more.textContent = `+${tucked.length} ▾`
          const said = `More tabs of ${card.callsign}: ${tucked.length}`
          more.setAttribute('aria-label', said)
          more.dataset.tip = said
          listed.items = tucked.map(itemOf)
          if (!tucked.length && listed.open) listed.api.close()
        },
        resized: () => strip.clientWidth !== room && draw(),
        remeasure: () => ((room = -1), draw()),
        close: () => strip.replaceChildren(),
      }
    }

    /** The scroller the scroll form last brought the open tab into view in, and the tab open then. */
    const brought: { scroller?: HTMLElement, open?: string } = {}

    const scrollerOf = () => (strip.querySelector(':scope > .tab-set > .tab-scroll') as HTMLElement | null)

    /** The scroll padding the scroller's fades take at each edge. */
    const fadeOf = (scroller: HTMLElement) => parseFloat(getComputedStyle(scroller).scrollPaddingLeft)

    /** The open tab when the scroller holds it. */
    const openIn = (scroller: HTMLElement) => open === undefined ? null : (scroller.querySelector(`.pane-tab[data-tab="${CSS.escape(open)}"]`) as HTMLElement | null)

    /** Whether `tab` is wider than the scroller can show between its fades: shown from its start, unfaded. */
    const fills = (scroller: HTMLElement, tab: HTMLElement) => tab.offsetWidth > scroller.clientWidth - 2 * fadeOf(scroller)

    /** Scrolls the open tab clear of the scroller's fades, or to its start when it fills the scroller. */
    function bringOpen(scroller: HTMLElement) {
      const tab = openIn(scroller)
      if (!tab) return
      const fade = fadeOf(scroller)
      const box = scroller.getBoundingClientRect()
      const at = tab.getBoundingClientRect()
      if (fills(scroller, tab)) scroller.scrollLeft += at.left - box.left
      else if (at.left < box.left + fade) scroller.scrollLeft += at.left - box.left - fade
      else if (at.right > box.right - fade) scroller.scrollLeft += at.right - box.right + fade
    }

    /**
     * The scroller and its tabs, each watched as it is first drawn: as a tab comes, goes or changes size, or the scroller
     * does as the tabs and adds beside it change, the edges are marked again once layout is done, so a draw that leaves
     * them as they were reads no layout. One gone is let go.
     */
    const edges = new ResizeObserver((entries) => {
      for (const { target } of entries) if (!target.isConnected) edges.unobserve(target)
      const scroller = scrollerOf()
      if (scroller) markEdges(scroller)
    })
    const edged = new WeakSet<Element>()
    const watchEdges = (scroller: HTMLElement) => {
      for (const el of [scroller, ...scroller.children]) if (!edged.has(el)) (edged.add(el), edges.observe(el))
    }

    /** The scroller's faded edges as last marked, its classes, drawn with it so that the morph keeps them. */
    let faded = ''

    /** Fades each edge of the scroller past which more tabs hide, but not over an open tab shown from its start that fills it. */
    function markEdges(scroller: HTMLElement) {
      const tab = openIn(scroller)
      const whole = !!tab && fills(scroller, tab) && Math.abs(tab.getBoundingClientRect().left - scroller.getBoundingClientRect().left) < 1
      const before = !whole && scroller.scrollLeft > 0
      const after = !whole && scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1
      scroller.classList.toggle('more-before', before)
      scroller.classList.toggle('more-after', after)
      faded = `${before ? ' more-before' : ''}${after ? ' more-after' : ''}`
    }

    /** The pane naming tab `t`: on a showing's subject, or on its own with what it shows below it. */
    function paneOf(t: TabOf): Pane {
      const shows = below.get(t.key)
      return { view: t.view.id, ...((t.showing || shows) && { subject: t.subject.key }), ...shows }
    }

    /** Opens tab `t` as the viewer picked it, kept as the tab they last picked while workers open on that. */
    function chose(t: TabOf) {
      if (opens?.on === 'last' && !t.showing && t.view.id !== opens.last) deps.store.set(VIEWER_KEYS.lastTab, t.view.id)
      pick(t)
    }

    /** Opens the tab `key`: through the location for the main pane's worker. */
    function pick(t: TabOf) {
      const pane = paneOf(t)
      if (scope) return scope.pick(pane)
      picked = pane
      draw()
    }

    /** Tab `key` told what it shows below its subject: the location names it while that tab is open. */
    function told(key: string, s: Subject) {
      below.set(key, paneShows(s))
      const t = key === open ? tabsOf().find((t) => t.key === key) : undefined
      if (t) pick(t)
    }

    /**
     * The open tab handed what the location's pane `shows` when that isn't what the tab shows: a reload, the history or
     * a link reached it. A microtask later, so a subject display hands whole in the same step is handed first.
     */
    function handOpen(all: TabOf[]) {
      const at = scope?.pane()
      const pane = at ? (at.on ? at.pane : undefined) : picked
      const t = all.find((t) => t.key === open)
      if (!t || pane?.shows === undefined || named(all, pane) !== t) return
      queueMicrotask(() => {
        const was = below.get(t.key)
        if (open !== t.key || (was?.shows === pane.shows && String(was?.args) === String(pane.args))) return
        below.set(t.key, { shows: pane.shows, ...(pane.args && { args: pane.args }) })
        mounted.get(t.key)?.hosted.show(shownOf((pane as Pane & { shows: string }), card.project))
      })
    }

    strip.addEventListener('click', (e) => {
      const target = (e.target as Element)
      const line = (target.closest('[data-menu-line]') as HTMLElement | null)
      if (line) return deps.runLine(((line.closest('tower-menu-area') as HTMLElement).getAttribute('payload') as string), (line.dataset.menuLine as string))
      if (target.closest('[data-unshow], [data-file-call], [data-added], .shown-adds, tower-menu-button')) return
      const key = (target.closest('[data-tab]') as HTMLElement | null)?.dataset.tab
      const t = key && tabsOf().find((t) => t.key === key)
      if (t) chose(t), queueMicrotask(() => focusTerminalOf(t))
    })

    /** Focuses tab `t`'s terminal, true when it has one: a microtask after `pick`, once its panel is open. */
    const focusTerminalOf = (t: TabOf) => {
      const term = mounted.get(t.key)?.hosted.terminal()
      term?.focus()
      return !!term
    }

    /** The tabs move as the ARIA tabs pattern has it: ← → Home End go along the row and open the tab they reach. */
    strip.addEventListener('keydown', (e) => {
      const tab = ((e.target as Element).closest('[role=tab]') as HTMLElement | null)
      if (!tab || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return
      const all = ([...strip.querySelectorAll('[role=tab]')] as HTMLElement[])
      const at = all.indexOf(tab)
      const to = all[({ ArrowLeft: (at - 1 + all.length) % all.length, ArrowRight: (at + 1) % all.length, Home: 0, End: all.length - 1 } as Record<string, number>)[e.key]]
      if (!to) return
      e.preventDefault()
      to.focus()
      const t = tabsOf().find((t) => t.key === to.dataset.tab)
      if (t) chose(t)
    })

    strip.addEventListener('scroll', (e) => e.target === scrollerOf() && markEdges((e.target as HTMLElement)), true)

    /** A mouse wheel over the scroller turns it sideways. */
    strip.addEventListener('wheel', (e) => {
      const scroller = scrollerOf()
      if (!scroller?.contains((e.target as Node)) || scroller.scrollWidth <= scroller.clientWidth || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return
      e.preventDefault()
      scroller.scrollLeft += e.deltaY
    }, { passive: false })

    const resized = new ResizeObserver(() => formNow.resized())
    resized.observe(strip)
    const remeasure = () => formNow.remeasure()
    const offPrefs = deps.onPrefs(remeasure)
    document.fonts.addEventListener('loadingdone', remeasure)

    panels.addEventListener('tab', () => draw())

    readOpens()
    const offStore = deps.store.on((key) => (key === VIEWER_KEYS.workerOpens || key === VIEWER_KEYS.lastTab) && readOpens())

    const self = { draw }
    tabbed.add(self)
    draw()

    return {
      update(at) {
        const drove = can(card, 'drive')
        subject = at
        card = (at.value as Card)
        for (const el of new Set([strip, panels])) el.dataset.subject = at.key
        draw()
        const all = tabsOf()
        for (const t of all) mounted.get(t.key)?.hosted.update(t.subject)
        if (drove && !can(card, 'drive') && all.find((t) => t.key === open)?.view.id === 'tower/terminal') pick(byDefault(all))
      },
      show(s) {
        const all = tabsOf()
        const handed = all.filter((t) => t.view.on.includes(s.kind) || t.view.shows?.includes(s.kind))
        const t = all.find((t) => t.subject.key === s.key) ?? handed.find((t) => t.subject.key === parentOf(s)) ?? handed[0]
        if (!t) return false
        if (t.subject.key !== s.key) below.set(t.key, paneShows(s))
        if (t.key !== open) pick(t)
        if (t.subject.key === s.key) return true
        return mounted.get(t.key)?.hosted.show(s) ?? false
      },
      options(next) {
        options = (next as Record<string, Record<string, unknown>>)
        for (const { hosted } of mounted.values()) hosted.options(optionsOf(hosted.view))
      },
      visible(on) {
        seen = on
        mounted.get(open ?? '')?.hosted.visible(on)
        if (on && open && tabsOf().find((t) => t.key === open)?.showing) keptShown(open)
      },
      /** The view ids of its tabs, and of the tab open. */
      tabs: () => {
        const all = tabsOf()
        const on = all.find((t) => t.key === open)
        return { views: all.map((t) => t.view.id), open: on?.view.id, at: on && { view: on.view.id, subject: on.subject.key } }
      },
      /** Opens the tab of view `id`, its terminal focused, else its tab; false when it has none. */
      toPane(id) {
        const t = tabsOf().find((t) => t.view.id === id)
        if (!t) return false
        chose(t)
        queueMicrotask(() => focusTerminalOf(t) || (strip.querySelector(`[role=tab][data-tab="${CSS.escape(t.key)}"]`) as HTMLElement | null)?.focus())
        return true
      },
      /** Focuses the open tab's terminal, if it has one, as the terminal focuses itself when it first opens. */
      focusTerminal() {
        mounted.get(open ?? '')?.hosted.terminal()?.focus()
      },
      close() {
        tabbed.delete(self)
        resized.disconnect()
        edges.disconnect()
        offPrefs()
        offStore()
        document.fonts.removeEventListener('loadingdone', remeasure)
        formNow.close()
        for (const key of [...mounted.keys()]) closeTab(key)
        for (const el of [strip, panels]) delete el.dataset.region, delete el.dataset.subject
      },
    }
  }

  return {
    tabs: (el: HTMLElement, id: string, subject: Subject, options: Record<string, unknown>) => {
      const view = el.closest<HTMLElement>('[data-view]')
      const made = tabs(el, declared().find((r) => r.id === id)!, subject, options as Record<string, Record<string, unknown>>, view ? scopes.get(view) : undefined)
      if (view) regionsByHost.set(view, made)
      return made
    },
    arrived: () => tabbed.forEach((r) => r.draw()),
    scope(el: HTMLElement, scope: PaneScope) {
      scopes.set(el, scope)
    },
    at: (el: HTMLElement) => regionsByHost.get(el),
  }
}
