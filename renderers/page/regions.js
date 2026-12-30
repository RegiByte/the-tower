import { findCard } from '/lib/board.js'
import { offeredIn, overflowOf, pickView, placedEntries, sectionViews } from '/lib/layout.js'
import { domId } from '/lib/morph.js'
import { mountTermView, sessionIo, SHELL_SCROLLBACK, shellIo } from '/lib/terminal.js'
import { ICON, tabRegions, viewDialog, viewHost } from '/lib/view.js'
import { esc } from '/lib/words.js'

/**
 * @import { Board, Subject } from '/lib/board.js'
 * @import { Tower } from '/lib/client.js'
 * @import { KitMember, Layout, Overflow, Region } from '/lib/layout.js'
 * @import { JobStream, TermFont, TermViewHandle } from '/lib/terminal.js'
 * @import { Bus, CommandKit, Hosted, Location, Pane, PaneScope, RegionHandle, TabWords, View } from '/lib/view.js'
 * @import { MenuItem } from './kit.js'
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
 *   commandKit: CommandKit & { displays: (subject: Subject | string, opts?: import("/lib/view.js").DisplayOpts) => boolean, go: (location: Location) => void, href: (to: Subject | Location) => string, location: () => Location | undefined, spawn: (on: Subject, open: () => boolean) => Promise<string | undefined>, menuArea: (place: string, key: string, html: string) => string, menuButton: (place: string, key: string, label: string) => string },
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

const WORKER = 'tower/card'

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

  /** Every terminal a view's kit opened, which the viewer's face and colours reach. @type {Set<TermViewHandle>} */
  const terminals = new Set()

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

  const rowsOfTabs = tabRegions({
    board, views, layout, declared, kit: deps.kit, unshown, runLine: deps.runLine,
    hosting: () => hosting, store: tower.store, onPrefs: (remeasure) => tower.prefs.on(remeasure),
  })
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
      tabs: rowsOfTabs.tabs,
    },
  })
  hosting.onArrival(() => (rowsOfTabs.arrived(), arrived.forEach((fn) => fn())))

  /** What else waits for a module to arrive: a stack of sections or a row of entries, to draw them again. @type {Set<() => void>} */
  const arrived = new Set()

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
      rowsOfTabs.at(open.el)?.focusTerminal()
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
      rowsOfTabs.at(back.el)?.focusTerminal()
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
    if (scope) rowsOfTabs.scope(el, scope)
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

  /** The tabs region of the worker in `el`'s card, or of the main pane's: where a tab's chord acts. @param {Element | null} el @returns {ReturnType<typeof rowsOfTabs.at>} */
  const tabsAt = (el) => {
    const panels = /** @type {HTMLElement | null | undefined} */ (el?.closest('[data-view="tower/card"]'))
    const card = panels ?? (open?.view === WORKER ? open.el : undefined)
    return card ? rowsOfTabs.at(/** @type {HTMLElement} */ (card)) : undefined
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
    /** A region inside what the page draws itself: the new-worker form's prompt's tools (`composer.tools`). */
    region: hosting.region,
    sections,
    entries,
    /** @param {string} id @param {HTMLElement} beside */
    dialog: (id, beside) => viewDialog(id, beside, { hosting: () => hosting, layout, subjectOf }),
    mountedView: () => open?.view,
    refont: () => terminals.forEach((t) => void t.refont()),
    rescheme: () => terminals.forEach((t) => t.rescheme()),
  }
}
