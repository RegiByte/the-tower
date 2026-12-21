import { can, findCard, parentOf, shownSubject } from '/lib/board.js'
import { shownFrom } from '/lib/brief.js'
import { subjectAreaHtml, subjectButtonHtml } from '/lib/elements.js'
import { heldActions, shownKey, shownTitle } from '/lib/cards.js'
import { addedActions, dialogLabel, drawnActions, heldIn, offeredIn, ordered, overflowOf, paneShows, pickView, placedEntries, sectionViews, shownOf } from '/lib/layout.js'
import { panesOf } from '/lib/keys.js'
import { domId } from '/lib/morph.js'
import { menuPins, subjectMenu } from '/lib/palette.js'
import { mountTermView, sessionIo, SHELL_SCROLLBACK, shellIo } from '/lib/terminal.js'
import { ICON, keyedTip, morphPanel, viewHost } from '/lib/view.js'
import { ago, esc } from '/lib/words.js'
import { actionsHtml, badgesHtml, iconActionsHtml } from './added.js'

/**
 * @import { Board, Card, CardShown, Subject } from '/lib/board.js'
 * @import { Tower } from '/lib/client.js'
 * @import { Action, Added } from '/lib/extension.js'
 * @import { KitMember, Layout, Overflow, Region } from '/lib/layout.js'
 * @import { JobStream, TermFont, TermViewHandle } from '/lib/terminal.js'
 * @import { Bus, CommandKit, Hosted, Location, Pane, RegionHandle, TabWords, View } from '/lib/view.js'
 * @import { MenuPin } from '/lib/palette.js'
 * @import { MenuItem, TowerMenu } from './kit.js'
 */

/** How many tab rows have drawn their "+n ▾" menu on this page: each one's menu gets an id of its own. */
let tabMenus = 0

/**
 * What a tabs region of the main pane's worker reads from the page's location and tells it: the tab the location names
 * while the worker is the one on screen, and a tab picked.
 * @typedef {{ pane: () => { on: boolean, pane: Pane | undefined }, pick: (pane: Pane) => void }} PaneScope
 */

/**
 * @typedef {{
 *   board: () => Board,
 *   views: () => View[],
 *   layout: () => Layout,
 *   declared: () => Region[],
 *   kit: readonly KitMember[],
 *   termFont: () => TermFont,
 *   run: (id: string, e: KeyboardEvent) => boolean,
 *   commandKit: CommandKit & { displays: (subject: Subject | string, opts?: import("/lib/view.js").DisplayOpts) => boolean, go: (location: Location) => void, href: (to: Subject | Location) => string, location: () => Location | undefined, spawn: (on: Subject, open: () => boolean) => Promise<string | undefined> },
 *   tower: Tower,
 *   contributions: (el: HTMLElement, id: string, subject: Subject, options: { omit?: string[] }) => RegionHandle,
 *   subjectOf: (key: string) => Subject | undefined,
 *   unshown: () => ReadonlySet<string>,
 *   mainPane: () => Pane | undefined,
 *   mainArgs: () => string[] | undefined,
 *   gone: () => void,
 *   left: () => void,
 *   bus: Bus,
 *   now: () => number,
 *   runLine: (subject: string, line: string) => void,
 * }} RegionsDeps
 */

/** How many workers the main pane keeps drawn once left, the least recently left closed first. */
const CARDS_KEPT = 4

/** How many framed renderers the main pane keeps alive once left: the last one, so going back to it is instant. */
const RENDERERS_KEPT = 1

/** The views the main pane keeps once left, each with how many it keeps. */
const KEPT_BUDGET = /** @type {Record<string, number>} */ ({ 'tower/card': CARDS_KEPT, 'tower/renderer': RENDERERS_KEPT })

/** How many showings stay drawn at once across every worker, the least recently shown closed first. */
const SHOWN_KEPT = 8

const WORKER = 'tower/card'

/** The region inside an open shown tab: what the layout pins there of its subject menu's lines, drawn on the tab. */
const SHOWN_TAB = 'shown.tab'

/** A tab's key: its view and its subject. @param {string} view @param {string} subject */
const tabKey = (view, subject) => `${view}|${subject}`

/**
 * Where the tower page mounts views (decision `ui-model`): the main pane, one view at a location; a region a view asks
 * the kit for inside it, filled by the page: contributions drawn the page's way, a tabs region's tabs as (view,
 * subject) pairs, each mounted the first time it shows and kept under the one shown, a worker's showings among them.
 * A view's module is imported from `/x/<cap>/`, mounted with the page's kit, updated on each board, told whether it is
 * seen, and closed as its subject leaves; one that fails says so in one line where it would draw.
 * @param {RegionsDeps} deps
 */
export function regions(deps) {
  const { board, views, layout, declared, termFont, run, commandKit, tower, contributions, subjectOf, unshown, mainPane, mainArgs, gone, left } = deps

  /** The command that opens the view `id` where it is a pane. @param {string} id */
  const paneCommand = (id) => panesOf(board()).find((p) => p.view === id)?.command

  /** Each tabs region, by the element of the view it is in: where a tab's chord finds it. @type {WeakMap<HTMLElement, ReturnType<typeof tabs>>} */
  const regionsByHost = new WeakMap()

  /** Every terminal a view's kit opened, which the viewer's face and colours reach. @type {Set<TermViewHandle>} */
  const terminals = new Set()

  /** Every tabs region drawn, to draw again when a module it waits for arrives. @type {Set<{ draw: () => void }>} */
  const tabbed = new Set()

  /** What a mounted tabs region reads from the page, by the element of the view it is in. @type {WeakMap<HTMLElement, PaneScope>} */
  const scopes = new WeakMap()

  /**
   * A job's screen, read only: its snapshot marked as viewed elsewhere, so the view follows the job's size and never
   * resizes it, and keys go nowhere, since nothing types into a job.
   * @param {HTMLElement} host @param {string} id @returns {TermViewHandle}
   */
  const jobTerminal = (host, id) => {
    const handle = mountTermView(host, { Terminal, FitAddon: FitAddon.FitAddon, WebLinksAddon: WebLinksAddon.WebLinksAddon, UnicodeGraphemesAddon: UnicodeGraphemesAddon.UnicodeGraphemesAddon }, {
      watch: (on) =>
        tower.watch(`job/${id}/screen`, (msg) => {
          const job = /** @type {JobStream} */ (msg)
          if (job.t === 'snapshot') return on({ ...job, terminals: 1 })
          if (job.t === 'x') return on({ t: 'x', exitCode: job.exit ?? 1 })
          on(job)
        }),
      resize: () => Promise.resolve(),
      send: () => {},
      wheelReports: false,
      scrollback: SHELL_SCROLLBACK,
      font: termFont,
      keymap: () => board().keys,
      run,
      mode: () => {},
      end: () => {},
      error: (err) => commandKit.toast(err.message),
    })
    terminals.add(handle)
    return { ...handle, close: () => (terminals.delete(handle), handle.close()) }
  }

  /** @param {HTMLElement} host @param {`terminal/${string}` | `shell/${string}` | `job/${string}`} path @returns {TermViewHandle} */
  const terminal = (host, path) => {
    if (path.startsWith('job/')) return jobTerminal(host, path.slice('job/'.length))
    const [stream, id] = /** @type {['terminal' | 'shell', string]} */ (path.split('/'))
    const shell = stream === 'shell'
    host.classList.toggle('claude-term', !shell)
    const handle = mountTermView(host, { Terminal, FitAddon: FitAddon.FitAddon, WebLinksAddon: WebLinksAddon.WebLinksAddon, UnicodeGraphemesAddon: UnicodeGraphemesAddon.UnicodeGraphemesAddon }, {
      ...(shell ? shellIo(tower, id, () => /** @type {string} */ (board().shells.find((sh) => sh.id === id)?.cwd)) : sessionIo(tower, id, () => /** @type {string} */ (findCard(board(), id)?.cwd))),
      font: termFont,
      keymap: () => board().keys,
      run,
      mode: () => {},
      end: () => {},
      error: (err) => commandKit.toast(err.message),
    })
    terminals.add(handle)
    return { ...handle, close: () => (terminals.delete(handle), host.classList.remove('claude-term'), handle.close()) }
  }

  const hosting = viewHost({
    tower,
    board,
    views,
    layout,
    declared,
    kit: deps.kit,
    lent: { ...commandKit, terminal, bus: deps.bus, now: deps.now },
    fills: {
      contributions: (el, id, subject, options) => contributions(el, id, subject, /** @type {{ omit?: string[] }} */ (options)),
      // A tabs region takes the pane scope of the view it is drawn in, found by DOM ancestry: the nearest [data-view].
      tabs: (el, id, subject, options) => {
        const view = /** @type {HTMLElement | null} */ (el.closest('[data-view]'))
        const made = tabs(el, /** @type {Region} */ (declared().find((r) => r.id === id)), subject, /** @type {Record<string, Record<string, unknown>>} */ (options), view ? scopes.get(view) : undefined)
        if (view) regionsByHost.set(view, made)
        return made
      },
    },
  })
  hosting.onArrival(() => (tabbed.forEach((r) => r.draw()), arrived.forEach((fn) => fn())))

  /** What else waits for a module to arrive: a stack of sections or a row of entries, to draw them again. @type {Set<() => void>} */
  const arrived = new Set()

  /** The showings mounted in every tabs region, the least recently shown first. @type {{ key: string, drop: () => void }[]} */
  const shownKept = []

  /**
   * A tabs region on a worker: a tab for each view the region offers on its card (in the layout's order, where its
   * `tab` says it has one), then one for each thing it showed and the viewer hasn't closed, by the view its type picks,
   * or another view the tab open names for it that takes its type (Open Text on a markdown file).
   * The tab strip is drawn in the element marked `data-holds="tabs"`, the views in `data-holds="views"`. A tab is
   * mounted the first time it shows, then stays under the one shown, hidden by visibility (a hidden terminal would refit
   * the PTY to nothing). The tab open is the location's for the main pane's worker (`scope`), else the region's own;
   * none named, the one the location named last, else the terminal while the worker drives, else its brief.
   * @param {HTMLElement} host @param {Region} region @param {Subject} subject @param {Record<string, Record<string, unknown>>} options @param {PaneScope | undefined} scope
   * @returns {RegionHandle & { tabs: () => { views: string[], open: string | undefined, at: { view: string, subject: string } | undefined }, toPane: (id: string) => boolean, focusTerminal: () => void }}
   */
  function tabs(host, region, subject, options, scope) {
    /** The mount the strip is drawn in: its tabs' and panels' ids start with it, so a worker drawn twice repeats none. */
    const mountScope = /** @type {HTMLElement} */ (host.closest('[data-scope]')).dataset.scope
    const strip = heldIn(host, 'tabs') ?? host
    const panels = heldIn(host, 'views') ?? host
    for (const el of new Set([strip, panels])) (el.dataset.region = region.id), (el.dataset.subject = subject.key)
    let card = /** @type {Card} */ (subject.value)
    /** The tab picked here, where no location names one. @type {Pane | undefined} */
    let picked
    /** The tab the location named while this worker was last on screen. @type {Pane | undefined} */
    let seenPane
    /** The tab open, by key. @type {string | undefined} */
    let open
    let seen = true
    /** @type {Map<string, { hosted: Hosted, panel: HTMLElement }>} */
    const mounted = new Map()
    /** What each tab shows below its subject, by key, as last handed to it or told by it. @type {Map<string, Pick<Pane, 'shows' | 'args'>>} */
    const below = new Map()

    /** @typedef {{ key: string, view: View, subject: Subject, showing?: CardShown, words?: TabWords }} TabOf */

    /** A tab's view's options: the layout's, under those the region was asked with. @param {View} v */
    const optionsOf = (v) => ({ ...layout()[region.id]?.options?.[v.id], ...options[v.id] })

    /** Whether a view offered here still waits for its module to say whether it has a tab: no tab opens before, so the default can't pick one it would pass over. */
    const waiting = () => offeredIn(views(), region, layout(), deps.kit, subject).some((v) => v.module && hosting.tabWords(v, subject) === 'waiting')

    /** @returns {TabOf[]} */
    function tabsOf() {
      const offered = offeredIn(views(), region, layout(), deps.kit, subject).filter((v) => v.module)
      const own = ordered(offered, layout()[region.id]?.order).flatMap((v) => {
        const words = hosting.tabWords(v, subject)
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
     * @param {View[]} offered @param {string} view @param {Subject} shown
     */
    const openedAs = (offered, view, shown) =>
      view === pickView(board(), offered.filter((v) => v.cap === 'tower'), undefined, shown)?.id ? undefined : offered.find((v) => v.id === view && pickView(board(), [v], undefined, shown) === v)

    /** The tab a pane names among `all`: a showing's by its subject alone, whatever view the pane names. @param {TabOf[]} all @param {Pane | undefined} pane */
    const named = (all, pane) => pane && all.find((t) => (t.showing ? t.subject.key === pane.subject : t.view.id === pane.view && (pane.subject === undefined || t.subject.key === pane.subject)))

    /** The terminal while the worker drives (or has no brief), else its brief. @param {TabOf[]} all */
    const byDefault = (all) => all.find((t) => t.view.id === (can(card, 'drive') || !can(card, 'brief') ? 'tower/terminal' : 'tower/brief')) ?? all[0]

    /** A tab's words: the view's own `tab` export's while mounted, else what it gave when listed. @param {TabOf} t @returns {TabWords} */
    const wordsOf = (t) => mounted.get(t.key)?.hosted.tab() ?? t.words ?? {}

    /** What a view's tab says it opens. @param {TabOf} t */
    const hintOf = (t) => wordsOf(t).hint ?? t.view.words.hint ?? t.view.words.label

    /** A tab's panel's id. @param {TabOf} t */
    const panelId = (t) => domId(`${mountScope}/panel`, t.key)

    /** The id of a tab's `role=tab` button: a showing's names its subject, as the area around it does. @param {TabOf} t */
    const tabId = (t) => (t.showing ? domId(`${mountScope}/tab/pick`, t.subject.key) : domId(`${mountScope}/tab`, t.key))

    /** @param {TabOf} t @param {boolean} on */
    const tabHtml = (t, on) => (t.showing ? shownTabHtml(t.showing, on, t.key, tabId(t), panelId(t)) : viewTabHtml(t, on, hintOf(t)))

    /** A tab whose label may be cut short: its tip says its name first. @param {TabOf} t @param {boolean} on */
    const namedTabHtml = (t, on) => (t.showing ? tabHtml(t, on) : viewTabHtml(t, on, `${t.view.words.label} · ${hintOf(t)}`))

    /** A view's tab, `hint` its tip. @param {TabOf} t @param {boolean} on @param {string} hint */
    function viewTabHtml(t, on, hint) {
      const command = paneCommand(t.view.id)
      const words = wordsOf(t)
      const tip = command ? keyedTip(board().keys, hint, command) : `data-tip="${esc(hint)}"`
      const tally = words.text ? `<small${words.tone ? ` class="${words.tone}"` : ''}${words.tip ? ` data-tip="${esc(words.tip)}"` : ''}>${esc(words.text)}</small>` : ''
      return `<button class="pane-tab ${on ? 'on' : ''}" role="tab" aria-selected="${on}" tabindex="${on ? 0 : -1}" id="${esc(tabId(t))}" aria-controls="${esc(panelId(t))}" ${tip} data-tab="${esc(t.key)}"><span class="tab-word">${esc(t.view.words.label)}</span>${tally}</button>`
    }

    /**
     * What a worker showed, as a tab: a link opens in a browser tab, anything else also opens out of the tower. The tab is
     * the `role=tab` button naming the showing, with its icons and close beside it in one `.shown-tab`; the open one also
     * holds the ⋯ of its subject menu, a button of its own since a button holds no other. The tablist owns the button
     * alone (`ownerHtml`), so what sits beside it is no child of the tablist.
     * @param {CardShown} s @param {boolean} on @param {string} key @param {string} id @param {string} panel
     */
    function shownTabHtml(s, on, key, id, panel) {
      const from = shownFrom(card.lineage, s)
      const what = `${card.callsign} showed ${s.target} · ${ago(Date.now() - s.at)} ago${from ? ` · in ${from.label}` : ''}`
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
     * A link's tab draws no `out`: the link opens outside the tower, and its name's ↗ already says so.
     * @param {Subject} subject @param {CardShown} s
     */
    function tabPinsHtml(subject, s) {
      const m = subjectMenu(board(), subject.key, { open: [], origins: {} })
      if (!m) return ''
      const entry = layout()[SHOWN_TAB]
      const pins = entry?.pinned ?? []
      const shown = menuPins(m, declared().find((r) => r.id === SHOWN_TAB)?.holds ?? []).filter((p) => !entry?.hidden?.includes(p.pin) && !(s.kind === 'link' && p.pin === 'out'))
      const pinned = pins.flatMap((pin) => shown.filter((p) => p.pin === pin))
      const added = shown.filter((p) => p.line.does.t === 'added' && !pins.includes(p.pin)).slice(0, entry?.actions ?? Infinity)
      return [...pinned, ...added].map((p) => pinHtml(subject, p)).join('')
    }

    /** One line pinned on a shown tab: its icon alone, its label where it has none, its label the tip. @param {Subject} subject @param {MenuPin} p */
    function pinHtml(subject, { line }) {
      if (line.does.t === 'added') return iconActionsHtml(board(), subject, [line.does.action])
      return `<span class="icon-btn" data-menu-line="${esc(line.id)}" aria-hidden="true" data-tip="${esc(line.label)}">${line.icon ? ICON[line.icon] : esc(line.label)}</span>`
    }

    /**
     * What extensions add to a showing that the page's region `id` holds: its badges, and its actions drawn by `drawn`.
     * @param {string} id @param {Subject} on @param {(board: Board, subject: Subject, actions: Added<Action>[]) => string} drawn
     */
    function heldHtml(id, on, drawn) {
      const holds = declared().find((r) => r.id === id)?.holds ?? []
      const entry = layout()[id]
      const actions = drawnActions(entry, heldActions(holds, addedActions(board(), on)))
      return `${holds.includes('badges') ? badgesHtml(board(), on) : ''}${drawn(board(), on, actions)}`
    }

    /**
     * The tab to open: the location's while its worker is on screen, else the one picked here, else the default; none
     * newly opened while its worker is hidden. A location on screen naming no tab (the worker gone back to by its row)
     * keeps the tab it last named, and is told it a microtask later, so the address says what is open.
     * @param {TabOf[]} all
     */
    function wanted(all) {
      const at = scope?.pane()
      if (at && !at.on) return all.find((t) => t.key === open)
      const back = at && !at.pane ? named(all, seenPane) : undefined
      if (back) queueMicrotask(() => scope?.pane().on && !scope.pane().pane && pick(back))
      return back ?? named(all, at ? at.pane : picked) ?? byDefault(all)
    }

    /** A showing shown is the most recently shown; past `SHOWN_KEPT`, the least recently shown is closed. @param {string} key */
    function keptShown(key) {
      const at = shownKept.findIndex((k) => k.key === key)
      if (at >= 0) shownKept.splice(at, 1)
      shownKept.push({ key, drop: () => closeTab(key) })
      const extra = shownKept.length - SHOWN_KEPT
      if (extra > 0) for (const k of shownKept.splice(0, extra)) k.drop()
    }

    /** @param {string} key */
    function closeTab(key) {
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

    /** @param {TabOf} t */
    function mountTab(t) {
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
      const hosted = hosting.mountView(t.view, root, t.subject, { scale: region.scale, options: optionsOf(t.view), showing: (s) => told(t.key, s) })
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
     * @typedef {{ draw: (all: TabOf[], adds: string) => void, resized: () => void, remeasure: () => void, close: () => void }} TabsForm
     */

    /** The forms the tab row is drawn in, by the overflow each draws. @type {Record<'scroll' | 'menu' | 'wrap', () => TabsForm>} */
    const forms = {
      scroll: () => ({ draw: tabsScroll, resized: () => (bringOpen(/** @type {HTMLElement} */ (scrollerOf())), markEdges(/** @type {HTMLElement} */ (scrollerOf()))), remeasure: () => {}, close: () => {} }),
      menu: tabsMenu,
      wrap: () => ({ draw: tabsWrap, resized: () => {}, remeasure: () => {}, close: () => {} }),
    }

    /** The form the row is drawn in now: none before the first draw. @type {TabsForm & { name?: keyof typeof forms }} */
    let formNow = { draw: () => {}, resized: () => {}, remeasure: () => {}, close: () => {} }

    /** The form the layout picks among those the region offers; a region offering none is drawn scrolling. @returns {keyof typeof forms} */
    function formOf() {
      if (!region.overflows) return 'scroll'
      return /** @type {keyof typeof forms} */ (overflowOf(/** @type {Region & { overflows: Overflow[] }} */ (region), layout()[region.id]))
    }

    /** What extensions add to the open showing (`shown.head`), after the tablist: nothing when they add nothing. @param {TabOf[]} all */
    function shownAddsHtml(all) {
      const showing = all.find((t) => t.key === open)?.showing
      if (!showing) return ''
      const adds = heldHtml('shown.head', shownSubject(card, showing), actionsHtml)
      return adds && `<span class="shown-adds" role="group" aria-label="on ${esc(shownTitle(showing))}">${adds}</span>`
    }

    /**
     * The worker's tablist: the tabs `tabs`, in their order, owned by an element of their own, so the tablist holds only
     * tabs while the open shown tab's ⋯ and pins stay drawn beside its button. @param {TabOf[]} tabs
     */
    const ownerHtml = (tabs) => `<span class="tab-owner" role="tablist" aria-label="views of ${esc(card.callsign)}" aria-owns="${esc(ownsOf(tabs))}"></span>`

    /** The ids of the `role=tab` buttons of `tabs`, as `aria-owns` lists them. @param {TabOf[]} tabs */
    const ownsOf = (tabs) => tabs.map(tabId).join(' ')

    /** The worker's tabs around `inner`, as form `form` lays them out. @param {keyof typeof forms} form @param {string} inner */
    const tabSetHtml = (form, inner) => `<span class="tab-set tabs-${form}">${inner}</span>`

    /** @param {TabOf[]} tabs */
    const tabsHtml = (tabs) => tabs.map((t) => tabHtml(t, t.key === open)).join('')

    /**
     * The scroll form: the tabs of the panes stay put, and every other tab, extension views and
     * showings alike, scrolls sideways in a `.tab-scroll` past them, with a thin scrollbar and a fade at an edge past
     * which more hide. The open tab is brought into view as it opens, as the scroller is first drawn and as the row
     * resizes; the morph keeps the scroller, and where the viewer left it, through every other draw.
     * @param {TabOf[]} all @param {string} adds
     */
    function tabsScroll(all, adds) {
      const fixed = all.filter((t) => !t.showing && paneCommand(t.view.id))
      const rest = all.filter((t) => !fixed.includes(t))
      morphPanel(strip, ownerHtml([...fixed, ...rest]) + tabSetHtml('scroll', `${tabsHtml(fixed)}<span class="tab-scroll">${tabsHtml(rest)}</span>`) + adds)
      const scroller = /** @type {HTMLElement} */ (scrollerOf())
      if (scroller !== brought.scroller || open !== brought.open) bringOpen(scroller)
      brought.scroller = scroller
      brought.open = open
      markEdges(scroller)
    }

    /** The wrap form: every tab in the layout's order, on as many rows as they take. @param {TabOf[]} all @param {string} adds */
    function tabsWrap(all, adds) {
      morphPanel(strip, ownerHtml(all) + tabSetHtml('wrap', tabsHtml(all)) + adds)
    }

    /**
     * The menu form: the tabs that fit on one row, the rest behind "+n ▾" after them, a `<tower-menu>` of them. The tabs a pane chord opens and the open tab are always drawn, their labels cut short when even they
     * don't fit; the tab last picked from the menu is drawn next while it fits, then the others fill what room is left
     * in the layout's order, each drawn where that order puts it. Each tab's width is read while every tab is drawn,
     * and remembered by what it draws until the row's width or the type changes.
     * The tablist, the tabs' row, "+n ▾" and the showing's adds are the row's own while it is in this form, made once:
     * the tabs and the adds are morphed into theirs, never replaced.
     * @returns {TabsForm}
     */
    function tabsMenu() {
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
      const listed = /** @type {TowerMenu} */ (document.createElement('tower-menu'))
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
        const t = tabsOf().find((t) => itemKey(t) === /** @type {CustomEvent<{ value: string }>} */ (e).detail.value)
        if (t) (swapped = t.key), pick(t)
      })
      /** The tab last picked from the menu. @type {string | undefined} */
      let swapped
      /** Each tab's width on the row, its gap included, by what it draws. @type {Map<string, number>} */
      const widths = new Map()
      /** "+n ▾"'s width, its gap included, as wide as it ever reads. */
      let moreWidth = 0
      /** The row's width when the widths were read. */
      let room = -1

      /** @param {TabOf} t */
      const itemKey = (t) => `${card.id} tab ${t.key}`
      /** What a tab draws, but its tip, which tells the time: it names the tab's width. @param {TabOf} t */
      const drawsOf = (t) => tabHtml(t, t.key === open).replace(/ data-tip="[^"]*"/g, '')
      const gapOf = (/** @type {HTMLElement} */ el) => parseFloat(getComputedStyle(el).columnGap) || 0

      /** Draws every tab and "+n ▾" at its widest, and keeps their widths. @param {TabOf[]} all */
      function measure(all) {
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
       * @param {TabOf[]} all
       */
      function fit(all) {
        const widthOf = (/** @type {TabOf[]} */ ts) => ts.reduce((n, t) => n + /** @type {number} */ (widths.get(drawsOf(t))), 0) - (ts.length ? gapOf(list) : 0)
        const added = addsAt.firstElementChild ? addsAt.firstElementChild.getBoundingClientRect().width + gapOf(strip) : 0
        const free = strip.clientWidth - added
        if (widthOf(all) <= free) return { drawn: all, tucked: [], tight: false }
        const kept = all.filter((t) => (!t.showing && paneCommand(t.view.id)) || t.key === open)
        let left = free - moreWidth - widthOf(kept)
        const filled = new Set(kept)
        const picked = all.find((t) => t.key === swapped && !filled.has(t))
        for (const t of picked ? [picked, ...all] : all) {
          if (filled.has(t)) continue
          const width = /** @type {number} */ (widths.get(drawsOf(t)))
          if (left - width < 0) break
          left -= width
          filled.add(t)
        }
        return { drawn: all.filter((t) => filled.has(t)), tucked: all.filter((t) => !filled.has(t)), tight: left < 0 }
      }

      /** @param {TabOf} t @returns {MenuItem} */
      const itemOf = (t) => {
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

    /** The scroller the scroll form last brought the open tab into view in, and the tab open then. @type {{ scroller?: HTMLElement, open?: string }} */
    const brought = {}

    const scrollerOf = () => /** @type {HTMLElement | null} */ (strip.querySelector(':scope > .tab-set > .tab-scroll'))

    /** The scroll padding the scroller's fades take at each edge. @param {HTMLElement} scroller */
    const fadeOf = (scroller) => parseFloat(getComputedStyle(scroller).scrollPaddingLeft)

    /** The open tab when the scroller holds it. @param {HTMLElement} scroller */
    const openIn = (scroller) => open === undefined ? null : /** @type {HTMLElement | null} */ (scroller.querySelector(`.pane-tab[data-tab="${CSS.escape(open)}"]`))

    /** Whether `tab` is wider than the scroller can show between its fades: shown from its start, unfaded. @param {HTMLElement} scroller @param {HTMLElement} tab */
    const fills = (scroller, tab) => tab.offsetWidth > scroller.clientWidth - 2 * fadeOf(scroller)

    /** Scrolls the open tab clear of the scroller's fades, or to its start when it fills the scroller. @param {HTMLElement} scroller */
    function bringOpen(scroller) {
      const tab = openIn(scroller)
      if (!tab) return
      const fade = fadeOf(scroller)
      const box = scroller.getBoundingClientRect()
      const at = tab.getBoundingClientRect()
      if (fills(scroller, tab)) scroller.scrollLeft += at.left - box.left
      else if (at.left < box.left + fade) scroller.scrollLeft += at.left - box.left - fade
      else if (at.right > box.right - fade) scroller.scrollLeft += at.right - box.right + fade
    }

    /** Fades each edge of the scroller past which more tabs hide, but not over an open tab shown from its start that fills it. @param {HTMLElement} scroller */
    function markEdges(scroller) {
      const tab = openIn(scroller)
      const whole = !!tab && fills(scroller, tab) && Math.abs(tab.getBoundingClientRect().left - scroller.getBoundingClientRect().left) < 1
      scroller.classList.toggle('more-before', !whole && scroller.scrollLeft > 0)
      scroller.classList.toggle('more-after', !whole && scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1)
    }

    /** The pane naming tab `t`: on a showing's subject, or on its own with what it shows below it. @param {TabOf} t @returns {Pane} */
    function paneOf(t) {
      const shows = below.get(t.key)
      return { view: t.view.id, ...((t.showing || shows) && { subject: t.subject.key }), ...shows }
    }

    /** Opens the tab `key`: through the location for the main pane's worker. @param {TabOf} t */
    function pick(t) {
      const pane = paneOf(t)
      if (scope) return scope.pick(pane)
      picked = pane
      draw()
    }

    /** Tab `key` told what it shows below its subject: the location names it while that tab is open. @param {string} key @param {Subject} s */
    function told(key, s) {
      below.set(key, paneShows(s))
      const t = key === open ? tabsOf().find((t) => t.key === key) : undefined
      if (t) pick(t)
    }

    /**
     * The open tab handed what the location's pane `shows` when that isn't what the tab shows: a reload, the history or
     * a link reached it. A microtask later, so a subject display hands whole in the same step is handed first.
     * @param {TabOf[]} all
     */
    function handOpen(all) {
      const at = scope?.pane()
      const pane = at ? (at.on ? at.pane : undefined) : picked
      const t = all.find((t) => t.key === open)
      if (!t || pane?.shows === undefined || named(all, pane) !== t) return
      queueMicrotask(() => {
        const was = below.get(t.key)
        if (open !== t.key || (was?.shows === pane.shows && String(was?.args) === String(pane.args))) return
        below.set(t.key, { shows: pane.shows, ...(pane.args && { args: pane.args }) })
        mounted.get(t.key)?.hosted.show(shownOf(/** @type {Pane & { shows: string }} */ (pane), card.project))
      })
    }

    strip.addEventListener('click', (e) => {
      const target = /** @type {Element} */ (e.target)
      const line = /** @type {HTMLElement | null} */ (target.closest('[data-menu-line]'))
      if (line) return deps.runLine(/** @type {string} */ (/** @type {HTMLElement} */ (line.closest('tower-menu-area')).getAttribute('payload')), /** @type {string} */ (line.dataset.menuLine))
      if (target.closest('[data-unshow], [data-file-call], [data-added], .shown-adds, tower-menu-button')) return
      const key = /** @type {HTMLElement | null} */ (target.closest('[data-tab]'))?.dataset.tab
      const t = key && tabsOf().find((t) => t.key === key)
      if (t) pick(t), queueMicrotask(() => focusTerminalOf(t))
    })

    /** Focuses tab `t`'s terminal, true when it has one: a microtask after `pick`, once its panel is open. @param {TabOf} t */
    const focusTerminalOf = (t) => {
      const term = mounted.get(t.key)?.hosted.terminal()
      term?.focus()
      return !!term
    }

    /** The tabs move as the ARIA tabs pattern has it: ← → Home End go along the row and open the tab they reach. */
    strip.addEventListener('keydown', (e) => {
      const tab = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[role=tab]'))
      if (!tab || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return
      const all = /** @type {HTMLElement[]} */ ([...strip.querySelectorAll('[role=tab]')])
      const at = all.indexOf(tab)
      const to = all[/** @type {Record<string, number>} */ ({ ArrowLeft: (at - 1 + all.length) % all.length, ArrowRight: (at + 1) % all.length, Home: 0, End: all.length - 1 })[e.key]]
      if (!to) return
      e.preventDefault()
      to.focus()
      const t = tabsOf().find((t) => t.key === to.dataset.tab)
      if (t) pick(t)
    })

    strip.addEventListener('scroll', (e) => e.target === scrollerOf() && markEdges(/** @type {HTMLElement} */ (e.target)), true)

    /** A mouse wheel over the scroller turns it sideways. */
    strip.addEventListener('wheel', (e) => {
      const scroller = scrollerOf()
      if (!scroller?.contains(/** @type {Node} */ (e.target)) || scroller.scrollWidth <= scroller.clientWidth || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return
      e.preventDefault()
      scroller.scrollLeft += e.deltaY
    }, { passive: false })

    const resized = new ResizeObserver(() => formNow.resized())
    resized.observe(strip)
    const remeasure = () => formNow.remeasure()
    const offPrefs = tower.prefs.on(remeasure)
    document.fonts.addEventListener('loadingdone', remeasure)

    panels.addEventListener('tab', () => draw())

    const self = { draw }
    tabbed.add(self)
    draw()

    return {
      update(at) {
        const drove = can(card, 'drive')
        subject = at
        card = /** @type {Card} */ (at.value)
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
        options = /** @type {Record<string, Record<string, unknown>>} */ (next)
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
      /** Opens the tab of view `id`, its terminal focused, else its tab; false when it has none. @param {string} id */
      toPane(id) {
        const t = tabsOf().find((t) => t.view.id === id)
        if (!t) return false
        pick(t)
        queueMicrotask(() => focusTerminalOf(t) || /** @type {HTMLElement | null} */ (strip.querySelector(`[role=tab][data-tab="${CSS.escape(t.key)}"]`))?.focus())
        return true
      },
      /** Focuses the open tab's terminal, if it has one, as the terminal focuses itself when it first opens. */
      focusTerminal() {
        mounted.get(open ?? '')?.hosted.terminal()?.focus()
      },
      close() {
        tabbed.delete(self)
        resized.disconnect()
        offPrefs()
        document.fonts.removeEventListener('loadingdone', remeasure)
        formNow.close()
        for (const key of [...mounted.keys()]) closeTab(key)
        for (const el of [strip, panels]) delete el.dataset.region, delete el.dataset.subject
      },
    }
  }

  /** @typedef {ReturnType<typeof tabs>} TabsRegion */

  const main = /** @type {HTMLElement} */ (document.getElementById('view-host'))

  /**
   * The main pane: the view at the location, and the workers left recently, kept drawn and hidden so each is as it was
   * left when gone back to (its tab, scroll, pick, terminal), the least recently left closed past `CARDS_KEPT`; and the
   * renderer framed last, kept alive the same way (`RENDERERS_KEPT`).
   * Each is left with the args its location had last (`args`, followed as the location moves in place, a framed
   * renderer's own hash), and is brought back only at those. A view mounted afresh arrives unseen (`arriving`) while the
   * one left stays drawn, inert, until the new one's mount settles (mounted, failed or closed), so the pane never shows
   * a view still empty; the one left is then kept or closed.
   * @typedef {{ key: string, view: string, el: HTMLElement, hosted: Hosted, args?: string[], arriving?: boolean }} MainMount
   * @type {MainMount | undefined}
   */
  let open
  /** @type {MainMount[]} */
  let kept = []
  /** The view left, still drawn while the one open arrives. @type {MainMount | undefined} */
  let leaving

  /** @type {(key: string, pane: Pane) => void} */
  let pickMain = () => {}

  /** @param {{ el: HTMLElement, hosted: Hosted }} m @param {boolean} on */
  const reveal = (m, on) => {
    m.el.classList.toggle('kept', !on)
    m.el.inert = !on
    m.hosted.visible(on)
  }

  /** @param {{ el: HTMLElement, hosted: Hosted }} m */
  const drop = (m) => {
    m.hosted.close()
    m.el.remove()
  }

  /**
   * Enters `location`: the view still drawn as it is left, when the location returns to it before the next one settled,
   * or a worker kept, is shown again, its open terminal focused as when it first opened; any other view is mounted
   * afresh; a subject that isn't there takes the page home.
   * @param {Location} location
   */
  function enter(location) {
    const key = location.subject ?? 'board'
    main.dataset.subject = key
    if (leaving && leaving.key === key && leaving.view === location.view && String(leaving.args) === String(location.args)) {
      open = leaving
      leaving = undefined
      open.el.inert = false
      open.hosted.update(/** @type {Subject} */ (subjectOf(key)))
      regionsByHost.get(open.el)?.focusTerminal()
      return
    }
    const like = KEPT_BUDGET[location.view] ? kept.find((k) => k.key === key && k.view === location.view) : undefined
    const back = like && String(like.args) === String(location.args) ? like : undefined
    if (like && !back) (drop(like), (kept = kept.filter((k) => k !== like)))
    if (back) {
      gave()
      kept = kept.filter((k) => k !== back)
      open = back
      reveal(back, true)
      back.hosted.update(/** @type {Subject} */ (subjectOf(key)))
      regionsByHost.get(back.el)?.focusTerminal()
      return
    }
    const view = views().find((v) => v.id === location.view)
    const subject = subjectOf(key)
    const el = Object.assign(document.createElement('div'), { className: 'view-root' })
    main.append(el)
    if (!view?.module || !view.export) {
      el.dataset.view = location.view
      gave()
      open = { key, view: location.view, el, hosted: /** @type {Hosted} */ (/** @type {unknown} */ ({ update: () => {}, visible: () => {}, show: () => false, close: () => {}, tab: () => undefined, terminal: () => undefined })) }
      return hosting.failed(el, location.view, 'nothing running declares it with a module')
    }
    if (!subject) return (el.remove(), gave(), gone())
    /** @type {PaneScope | undefined} */
    const scope = view.id === WORKER ? { pane: () => ({ on: open?.key === key, pane: mainPane() }), pick: (pane) => pickMain(key, pane) } : undefined
    if (scope) scopes.set(el, scope)
    const hosted = hosting.mountView(view, el, subject, { scale: 'pane', options: layout()['board.main']?.options?.[view.id] ?? {}, ...(location.args && { args: location.args }) })
    const arriving = leaving !== undefined
    open = { key, view: view.id, el, hosted, ...(location.args && { args: location.args }), ...(arriving && { arriving }) }
    if (!arriving) return
    el.classList.add('arriving')
    const mounted = open
    void hosted.settled().then(() => {
      if (!mounted.arriving) return
      mounted.arriving = false
      el.classList.remove('arriving')
      gave()
    })
  }

  /** The view left while another arrived, kept or closed now that the one open is drawn, or never will be. */
  function gave() {
    const was = leaving
    leaving = undefined
    if (was) put(was)
  }

  /**
   * Leaves the view open, which stays drawn, inert, until the next one is: one that was itself still arriving is put
   * away at once, never having been seen, and the view left before it stays drawn.
   */
  function leave() {
    const was = open
    open = undefined
    delete main.dataset.subject
    if (!was) return
    if (was.arriving) return (was.arriving = false), was.el.classList.remove('arriving'), put(was)
    gave()
    leaving = was
    was.el.inert = true
  }

  /** Puts away a view left: a worker or a framed renderer is kept, hidden, any other closed. @param {MainMount} was */
  function put(was) {
    const budget = KEPT_BUDGET[was.view]
    if (!budget) return drop(was)
    reveal(was, false)
    kept = [...kept, was]
    const alike = kept.filter((k) => k.view === was.view)
    for (const k of alike.slice(0, Math.max(alike.length - budget, 0))) (drop(k), (kept = kept.filter((m) => m !== k)))
  }

  /** Every view the main pane holds gets the board; a hidden worker no longer there is closed, the one open is told to `left`. */
  function update() {
    for (const k of kept) {
      const at = subjectOf(k.key)
      if (at) k.hosted.update(at)
      else (drop(k), (kept = kept.filter((m) => m !== k)))
    }
    if (!open) return
    const at = subjectOf(open.key)
    if (!at) return left()
    open.args = mainArgs()
    open.hosted.update(at)
  }

  /**
   * A region the page draws once for each of many subjects inside a list it redraws whole (`floor.trays`: one row per
   * collection of a floor). Each subject's view, the one the layout picks among those the region offers, lives in a
   * host of its own, kept mounted while its subject stands: a paint writes `slotHtml` where it goes, an owned slot
   * whose id is `domId(place, <subject key>)`, so a morph keeps it with its host, and `place` puts the host in it,
   * updated. A host no paint places (its floor folded) stays mounted unseen; one whose subject left the board, or whose
   * pick changed, is closed. The layout's `order` also places the rows: those drawn by a view it names first, in its
   * order, the rest after in theirs.
   * @param {string} id @param {string} place
   */
  function rows(id, place) {
    /** @type {Map<string, { view: string | undefined, el: HTMLElement, hosted: Hosted | undefined }>} */
    const held = new Map()
    const region = () => /** @type {Region} */ (declared().find((r) => r.id === id))
    /** @param {Subject} subject */
    const pick = (subject) => pickView(board(), offeredIn(views(), region(), layout(), deps.kit, subject), layout()[id]?.order, subject)

    /** @param {string} key */
    const drop = (key) => {
      held.get(key)?.hosted?.close()
      held.delete(key)
    }

    /** The host of `subject`'s row, mounted when it has none or its pick changed, else updated. @param {Subject} subject */
    const hostOf = (subject) => {
      const view = pick(subject)
      const was = held.get(subject.key)
      if (was && was.view === view?.id) return (was.hosted?.update(subject), was.el)
      drop(subject.key)
      const el = Object.assign(document.createElement('div'), { className: 'region-row' })
      el.dataset.region = id
      el.dataset.subject = subject.key
      if (!view?.module) {
        hosting.failed(el, id, `nothing here draws ${subject.key}`)
        held.set(subject.key, { view: view?.id, el, hosted: undefined })
        return el
      }
      const hosted = hosting.mountView(view, el, subject, { scale: region().scale, options: layout()[id]?.options?.[view.id] ?? {} })
      held.set(subject.key, { view: view.id, el, hosted })
      return el
    }

    return {
      /** `subjects` in the order the region places them. @param {Subject[]} subjects */
      ordered: (subjects) => {
        const order = layout()[id]?.order ?? []
        const at = (/** @type {Subject} */ s) => {
          const n = order.indexOf(/** @type {string} */ (pick(s)?.id))
          return n < 0 ? order.length : n
        }
        return subjects.map((s) => ({ s, n: at(s) })).sort((a, b) => a.n - b.n).map(({ s }) => s)
      },
      /** Whether a view the region offers draws `subject`. @param {Subject} subject */
      draws: (subject) => pick(subject)?.module !== undefined,
      /** Where a paint puts `subject`'s row. @param {Subject} subject */
      slotHtml: (subject) => `<div class="row-slot" id="${esc(domId(place, subject.key))}" data-owned data-row-of="${esc(id)}" data-row="${esc(subject.key)}"></div>`,
      /** Puts each row, updated, in the slot a paint of `root` left for it, and closes those whose subject left the board. @param {HTMLElement} root */
      place(root) {
        for (const slot of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll(`[data-row-of="${CSS.escape(id)}"]`))) {
          const subject = subjectOf(/** @type {string} */ (slot.dataset.row))
          const host = subject && hostOf(subject)
          if (host && host.parentElement !== slot) slot.replaceChildren(host)
        }
        for (const key of [...held.keys()]) if (!subjectOf(key)) drop(key)
      },
    }
  }

  /**
   * A region of arity `all` the page draws as a stack of sections (`board.sections`): every view it offers on the board
   * (`sectionViews`), each under a heading with its label and its tab's tally, folded to the heading where the layout's
   * `folded` names it. Each view is mounted once, in a host of its own, and kept while it is offered, folded or not, so
   * its tally stays current; a folded one is told it is not seen. A view whose tab answers nothing has no section now,
   * its heading undrawn and its view still mounted; one with no `tab` export always has one. A paint writes `html()`
   * where the stack goes, then `place` puts each host, updated, in its section's body; `redraw` is told when a module
   * arrives, as its heading may change.
   * @param {string} id @param {string} place @param {() => void} redraw
   */
  function sections(id, place, redraw) {
    /** @type {Map<string, { el: HTMLElement, hosted: Hosted }>} */
    const held = new Map()
    const region = () => /** @type {Region} */ (declared().find((r) => r.id === id))
    const boardSubject = () => /** @type {Subject} */ (subjectOf('board'))
    const offered = () => sectionViews({ board: board(), views: views(), regions: declared(), layout: layout(), kit: deps.kit, main: region() }, region())
    const folded = (/** @type {string} */ view) => layout()[id]?.folded?.includes(view) ?? false
    arrived.add(redraw)

    /** The host of `view`'s section, mounted the first time it is offered. @param {View} view */
    const hostOf = (view) => {
      const was = held.get(view.id)
      if (was) return was
      const el = Object.assign(document.createElement('div'), { className: 'section-view' })
      el.dataset.region = id
      if (!view.module) {
        hosting.failed(el, id, `${view.id} declares no module`)
        const none = { el, hosted: /** @type {Hosted} */ (/** @type {unknown} */ ({ update: () => {}, visible: () => {}, tab: () => undefined, tallies: () => false, close: () => {} })) }
        held.set(view.id, none)
        return none
      }
      const hosted = hosting.mountView(view, el, boardSubject(), { scale: region().scale, options: layout()[id]?.options?.[view.id] ?? {} })
      held.set(view.id, { el, hosted })
      return { el, hosted }
    }

    /**
     * What `view`'s heading says: its mounted view's `tab()` when it answers one, else its module's `tab` export on the
     * board; `undefined` when it has no section now, or its module hasn't arrived to say.
     * @param {View} view @returns {TabWords | undefined}
     */
    const wordsOf = (view) => {
      const at = held.get(view.id)
      if (at?.hosted.tallies()) return at.hosted.tab()
      const words = hosting.tabWords(view, boardSubject())
      return words === 'waiting' ? undefined : words
    }

    /** @param {View} view */
    const sectionHtml = (view) => {
      const words = wordsOf(view)
      const open = !folded(view.id)
      const tally = words?.text ? `<b class="section-tally${words.tone === 'unseen' ? ' unseen' : ''}"${words.tip ? ` data-tip="${esc(words.tip)}"` : ''}>${esc(words.text)}</b>` : ''
      return `<section class="side-section" id="${esc(domId(place, view.id))}" data-board-section="${esc(view.id)}"${open ? '' : ' data-folded'}${words ? '' : ' hidden'}>
        <button class="section-head" aria-expanded="${open}" data-fold-section="${esc(view.id)}" data-tip="${esc(words?.hint ?? view.words.hint ?? view.words.label)}">${ICON.caret}<span class="eyebrow">${esc(view.words.label)}</span>${tally}</button>
        <div class="section-body" data-owned data-section-body="${esc(view.id)}"></div></section>`
    }

    return {
      /** The sections as a paint writes them, in the region's order. */
      html: () => offered().map(sectionHtml).join(''),
      /** Puts each section's view, updated and told whether it is seen, in the body a paint of `root` left for it; closes those no longer offered. @param {HTMLElement} root */
      place(root) {
        const now = offered()
        for (const view of now) {
          const { el, hosted } = hostOf(view)
          const body = root.querySelector(`[data-section-body="${CSS.escape(view.id)}"]`)
          if (body && el.parentElement !== body) body.replaceChildren(el)
          hosted.update(boardSubject())
          hosted.visible(!folded(view.id))
        }
        for (const [key, { hosted }] of held) if (!now.some((v) => v.id === key)) (hosted.close(), held.delete(key))
      },
      /** The views the region could offer, hidden ones included, each with whether it is folded and whether hidden. */
      choices: () => {
        const all = layout()
        const unhidden = { ...all, [id]: { ...all[id], hidden: [] } }
        return sectionViews({ board: board(), views: views(), regions: declared(), layout: unhidden, kit: deps.kit, main: region() }, region()).map((v) => ({
          view: v,
          folded: folded(v.id),
          hidden: all[id]?.hidden?.includes(v.id) ?? false,
        }))
      },
    }
  }

  /**
   * A region of arity `all` whose views open in another region (`Region.opens`), drawn as a row of entries
   * (`board.nav`): the views it offers on the board, placed by its form and budget (`placedEntries`), each an entry with
   * its label, its module's `tab` tally on the board, and its hint as the tip, marked `aria-current` while it is the
   * view `current` names. Nothing is mounted here: a press displays the view where the region opens. `redraw` is told
   * when a module arrives, as a tally may change.
   * @param {string} id @param {() => void} redraw
   */
  function entries(id, redraw) {
    const region = () => /** @type {Region} */ (declared().find((r) => r.id === id))
    const boardSubject = () => /** @type {Subject} */ (subjectOf('board'))
    arrived.add(redraw)

    /** What `view`'s tally says: its module's `tab` export on the board, once the module has arrived. @param {View} view @returns {TabWords | undefined} */
    const wordsOf = (view) => {
      const words = hosting.tabWords(view, boardSubject())
      return words === 'waiting' ? undefined : words
    }

    /** @param {View} view @param {boolean} on */
    const entryHtml = (view, on) => {
      const words = wordsOf(view)
      const tally = words?.text ? ` <b class="nav-tally${words.tone === 'unseen' ? ' unseen' : ''}">${esc(words.text)}</b>` : ''
      const tip = [words?.hint ?? view.words.hint, words?.tip].filter(Boolean).join(' · ')
      return `<button class="eyebrow" data-nav-view="${esc(view.id)}"${on ? ' aria-current="page"' : ''}${tip ? ` data-tip="${esc(tip)}"` : ''}>${esc(view.words.label)}${tally}</button>`
    }

    return {
      /** The entries in place and those behind the region's menu. */
      placed: () => placedEntries({ board: board(), views: views(), regions: declared(), layout: layout(), kit: deps.kit, main: region() }, region()),
      /** The form the row is drawn in: `menu`, what doesn't fit behind More…, or `wrap`. @returns {Overflow} */
      form: () => overflowOf(/** @type {Region & { overflows: Overflow[] }} */ (region()), layout()[id]),
      /** `drawn` as entries, the one `current` names marked. @param {View[]} drawn @param {string | undefined} current */
      html: (drawn, current) => drawn.map((v) => entryHtml(v, v.id === current)).join(''),
      /** `view` as its menu's item, valued `key`, its tally as the hint. @param {View} view @param {string} key @returns {MenuItem} */
      item: (view, key) => {
        const text = wordsOf(view)?.text
        return { value: key, label: view.words.label, ...(text && { hint: text }) }
      },
    }
  }

  /**
   * The region over the page (`board.dialog`), drawn in the `<tower-dialog>` that names it: one view at a time, the one
   * display asked for, mounted as it opens, updated with each board and closed with the dialog, however it closes, or
   * once its subject leaves the board.
   * `beside` (the toasts) goes inside the dialog while it is open and back after: what stands outside a modal is inert,
   * so it could be seen but neither pressed nor heard by a screen reader.
   * @param {string} id @param {HTMLElement} beside
   */
  function dialog(id, beside) {
    const el = /** @type {HTMLElement & { open: boolean, body: HTMLElement }} */ (document.querySelector(`tower-dialog[data-region="${CSS.escape(id)}"]`))
    const home = { parent: /** @type {HTMLElement} */ (beside.parentElement), next: beside.nextSibling }
    /** @type {{ key: string, view: string, root: HTMLElement, hosted: Hosted } | undefined} */
    let held

    const drop = () => {
      const was = held
      held = undefined
      if (!was) return
      was.hosted.close()
      was.root.remove()
      home.parent.insertBefore(beside, home.next)
      delete el.dataset.subject
    }

    /** Its own closing, not a list or a menu inside its view closing, whose `openchange` bubbles through it. */
    el.addEventListener('openchange', (e) => {
      if (e.target === el && !(/** @type {CustomEvent<{ value: boolean }>} */ (e).detail.value)) drop()
    })

    /** Closes it from code, which fires no `openchange`, and closes its view. */
    const shut = () => {
      el.open = false
      drop()
    }

    return {
      /** Whether the dialog holds a view. */
      isOpen: () => held !== undefined,
      /**
       * Opens it on `view` drawing `subject` with `options` over the layout's, the view already there kept when it is
       * the same and handed `options` when given.
       * @param {View} view @param {Subject} subject @param {Record<string, unknown>} [options]
       */
      open(view, subject, options) {
        const laid = layout()[id]?.options?.[view.id] ?? {}
        if (held?.view === view.id && held.key === subject.key) return void (options && held.hosted.options({ ...laid, ...options }))
        drop()
        const root = Object.assign(document.createElement('div'), { className: 'view-root' })
        el.body.append(root)
        el.setAttribute('label', dialogLabel(view, subject))
        el.dataset.subject = subject.key
        const hosted = hosting.mountView(view, root, subject, { scale: 'dialog', options: { ...laid, ...options } })
        held = { key: subject.key, view: view.id, root, hosted }
        el.body.append(beside)
        el.open = true
      },
      /** Closes it, focus going back to where it was. */
      close: shut,
      /** The view it holds gets the board; one whose subject left it closes the dialog. */
      update() {
        if (!held) return
        const at = subjectOf(held.key)
        if (at) held.hosted.update(at)
        else shut()
      },
    }
  }

  /** The tabs region of the worker in `el`'s card, or of the main pane's: where a tab's chord acts. @param {Element | null} el @returns {TabsRegion | undefined} */
  const tabsAt = (el) => {
    const panels = /** @type {HTMLElement | null | undefined} */ (el?.closest('[data-view="tower/card"]'))
    const card = panels ?? (open?.view === WORKER ? open.el : undefined)
    return card ? regionsByHost.get(/** @type {HTMLElement} */ (card)) : undefined
  }

  /**
   * The rail's surfaces in the sidebar (`board.rail`, scale `side`): each view the region offers mounted in `root` on the
   * board as it is offered, so its tally is live from the page's load, hidden and told it is not seen but while its
   * entry is open, so each is as it was left; closed once the region no longer offers it.
   * @param {HTMLElement} root
   */
  function surfaces(root) {
    /** Each surface by id: its element, and its hosted view unless it had no module to mount. @type {Map<string, { el: HTMLElement, hosted?: Hosted }>} */
    const held = new Map()
    /** @type {string | undefined} */
    let shown
    const boardSubject = () => /** @type {Subject} */ (subjectOf('board'))
    /** Mounts the surface `id`, hidden. @param {string} id */
    const mount = (id) => {
      const view = views().find((v) => v.id === id)
      const el = Object.assign(document.createElement('div'), { className: 'surface-root', hidden: true })
      el.dataset.region = 'board.rail'
      el.dataset.subject = 'board'
      root.append(el)
      if (!view?.module) return void (hosting.failed(el, id, 'nothing running declares it with a module'), held.set(id, { el }))
      const hosted = hosting.mountView(view, el, boardSubject(), { scale: 'side', options: layout()['board.rail']?.options?.[id] ?? {} })
      hosted.visible(false)
      held.set(id, { el, hosted })
    }
    return {
      /** Shows the surface `id`, or none. @param {string | undefined} id */
      show(id) {
        if (id === shown) return
        const was = shown && held.get(shown)
        if (was) ((was.el.hidden = true), was.hosted?.visible(false))
        shown = id
        const at = id && held.get(id)
        if (at) ((at.el.hidden = false), at.hosted?.visible(true))
      },
      /** Each surface offered mounted, or given the board; one no longer offered is closed. @param {string[]} offered */
      update(offered) {
        for (const [id, { el, hosted }] of held) {
          if (offered.includes(id)) hosted?.update(boardSubject())
          else (hosted?.close(), el.remove(), held.delete(id), shown === id && (shown = undefined))
        }
        for (const id of offered) if (!held.has(id)) mount(id)
      },
      /**
       * What the surface `id` says its tally is: its `tab()` once mounted and answering it; `undefined`, no badge, once
       * its view failed or closed; `'waiting'` while it is on its way; `false` when it is mounted and has no `tab()`, so
       * its `tab` export speaks for it.
       * @param {string} id @returns {TabWords | undefined | false | 'waiting'}
       */
      said(id) {
        const hosted = held.get(id)?.hosted
        if (!hosted) return undefined
        if (hosted.tallies()) return hosted.tab()
        const stage = hosted.stage()
        return stage === 'importing' || stage === 'mounting' ? 'waiting' : stage === 'mounted' ? false : undefined
      },
    }
  }

  return {
    enter,
    leave,
    update,
    surfaces,
    /** @param {Subject} s */
    show: (s) => open?.hosted.show(s) ?? false,
    /** @param {(key: string, pane: Pane) => void} fn */
    onPick: (fn) => void (pickMain = fn),
    tabsAt,
    rows,
    slots: hosting.slots,
    sections,
    entries,
    dialog,
    mountedView: () => open?.view,
    refont: () => terminals.forEach((t) => void t.refont()),
    rescheme: () => terminals.forEach((t) => t.rescheme()),
  }
}
