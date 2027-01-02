import { cardSubject, subjectAt, type Board, type Card, type Renderer, type Subject } from '/lib/board.js'
import { regionsOf, viewsOf, type Layout } from '/lib/layout.js'
import { contributionRegions, tabRegions, viewHost, type CommandKit, type Hosted, type Pane, type ViewHost } from '/lib/view.js'
import { SUBJECT_MENU, subjectButtonHtml, subjectMenuHtml } from '/lib/elements.js'
import { subjectMenus, type SubjectMenusDeps } from '/lib/palette.js'
import type { TermViewHandle } from '/lib/terminal.js'
import type { Tower } from './api.ts'

/**
 * The page's views Tower 3D mounts (decision `ui-model`): Tower 3D decides where a view appears, the view what it shows
 * and does. One view host lends them the kit Tower 3D's `renderer.json` names and the regions it declares: what
 * extensions add drawn by the contributions fill, a worker's tabs by the tabs fill, both as the tower page draws them.
 */

/** What a view's terminal and its subject menu run that only the panels know: the keymap's commands, and the menu's picks. */
export type Lends = {
  /** Runs a keymap command from inside a view's terminal: true keeps its key from the PTY. */
  runKey: (id: string, e: KeyboardEvent) => boolean
  menu: Pick<SubjectMenusDeps, 'display' | 'file' | 'dir' | 'unkeep' | 'copy' | 'call' | 'pick' | 'pane'>
}

type HostingDeps = {
  tower: Tower
  /** The wall clock the views are lent. */
  now: () => number
  board: () => Board
  layout: () => Layout
  declared: () => Renderer
  kit: CommandKit
  /** The terminal of `terminal/<id>`, `shell/<id>` or `job/<id>` in `host`. */
  terminal: (host: HTMLElement, path: `terminal/${string}` | `shell/${string}` | `job/${string}`) => TermViewHandle
  /** What the panels lend, once they started: read as the host is made, the first time a view mounts. */
  lends: () => Lends
  /** The viewer's record of the actions they have seen, and marking more seen. */
  seenAmong: (offered: string[]) => string[]
  markSeen: (ids: string[]) => void
  /** Dismiss, beside a worker's status while it waits on you and you heed it. */
  dismissHtml: (key: string) => string
  /** Runs an extension's action pressed in a region. */
  runAddedAt: (el: HTMLElement, added: { subject: string; action: import('/lib/extension.js').Added<import('/lib/extension.js').Action> }) => void
  /** The showings the viewer closed (×), by key. */
  unshown: () => ReadonlySet<string>
  /** Told when a view's module arrives: what waits on it is drawn again. */
  redraw: () => void
}

/** The reader's thread, `reviews/checkout-thread`, on a `reviews.thread` subject. */
const CHECKOUT_THREAD = 'reviews/checkout-thread'

/** The worker, its head over its tabs. */
export const WORKER = 'tower/card'

/**
 * The one view host behind every view Tower 3D mounts, with its fills, made the first time a view is: the desk's and
 * the reader's views load the same modules, so what a module keeps (a thread's note being written) is the same at both.
 */
export function viewHosting(deps: HostingDeps) {
  const { board } = deps
  const declared = () => regionsOf(board(), deps.declared())
  let made: { host: ViewHost; rows: ReturnType<typeof tabRegions>; regions: ReturnType<typeof contributionRegions> } | undefined
  function make() {
    const lends = deps.lends()
    const regions = contributionRegions({
      board, layout: deps.layout, declared, seenAmong: deps.seenAmong, markSeen: deps.markSeen, dismissHtml: deps.dismissHtml,
      pinChecks: () => [], screensOf: () => [], runAddedAt: deps.runAddedAt,
    })
    document.body.insertAdjacentHTML('beforeend', subjectMenuHtml())
    const menu = subjectMenus(document.getElementById(SUBJECT_MENU) as HTMLElement & { items: unknown }, {
      ...lends.menu,
      board,
      opened: () => [],
      origins: () => ({}),
      held: (key) => deps.kit.bus.at(key),
      beside: (_, place, m) => (place ? regions.beside(place, m) : {}),
      pin: () => {},
      screen: () => {},
    })
    const common = { board, views: () => viewsOf(board()), layout: deps.layout, declared, kit: deps.declared().kit ?? [] }
    const rows = tabRegions({ ...common, hosting: () => host, unshown: deps.unshown, store: deps.tower.store, onPrefs: (remeasure) => deps.tower.prefs.on(remeasure), runLine: menu.runLine })
    const host = viewHost({
      ...common,
      tower: deps.tower,
      lent: { ...deps.kit, terminal: deps.terminal, now: deps.now, menuButton: subjectButtonHtml },
      fills: { contributions: regions.contributions, tabs: rows.tabs },
    })
    host.onArrival(() => (rows.arrived(), deps.redraw()))
    return { host, rows, regions }
  }
  const of = () => (made ??= make())
  return { host: () => of().host, rows: () => of().rows, regions: () => made?.regions }
}

export type Hosting = ReturnType<typeof viewHosting>

/**
 * The worker at its desk: `tower/card` mounted at pane scale, its tabs' pane Tower 3D's (`pane`, `pick`), so the open
 * tab is the app's to name. A request for a tab waits for the card's mount to settle, its tab row there to ask.
 */
export function deskCard(deps: { board: () => Board; pane: () => Pane | undefined; pick: (pane: Pane) => void; acts: () => { id: string; label: string; tip?: string; icon?: 'remote' }[] }, hosting: Hosting) {
  let held: { id: string; root: HTMLElement; hosted: Hosted; ready: Promise<unknown> } | undefined

  const cardOf = (id: string) => deps.board().floors.flatMap((f) => f.cards).find((c) => c.id === id)

  function close() {
    held?.hosted.close()
    held?.root.remove()
    held = undefined
  }

  /** The tab `pane` names opened: the app names it, and the card is drawn again at once, so its panel is there to focus. */
  function pick(pane: Pane) {
    deps.pick(pane)
    update(deps.board())
  }

  /** `c` at its desk in `into`, mounted afresh. */
  function open(into: HTMLElement, c: Card) {
    close()
    const root = into.appendChild(Object.assign(document.createElement('div'), { className: 'desk-card' }))
    hosting.rows().scope(root, {
      pane: () => ({ on: true, pane: deps.pane() }),
      pick,
    })
    const view = viewsOf(deps.board()).find((v) => v.id === WORKER)!
    const hosted = hosting.host().mountView(view, root, cardSubject(c), { scale: 'pane', options: { acts: deps.acts() } })
    held = { id: c.id, root, hosted, ready: hosted.settled() }
  }

  /** The board as it stands, handed to the card while its worker is on it: false once it isn't. */
  function update(b: Board) {
    if (!held) return true
    const c = b.floors.flatMap((f) => f.cards).find((c) => c.id === held!.id)
    if (!c) return false
    held.hosted.update(cardSubject(c))
    return true
  }

  /** `run` on the card's tab row once the card `id` mounted, while it still is the one at the desk. */
  function once(id: string, run: (rows: NonNullable<ReturnType<ReturnType<Hosting['rows']>['at']>>, hosted: Hosted) => void) {
    const at = held
    if (at?.id !== id) return
    void at.ready.then(() => {
      const rows = held === at ? hosting.rows().at(at.root) : undefined
      if (rows) run(rows, at.hosted)
    })
  }

  return {
    open,
    update,
    close,
    /** The tab of view `view` open on the worker `id`, its terminal focused, else its tab; the pane named when the tab is still to come. */
    toPane: (id: string, view: string) => once(id, (rows) => rows.toPane(view) || pick({ view })),
    /** A subject below the worker `id` shown in the tab that takes it: lines in Changes, a showing in its own. */
    show: (id: string, s: Subject) => once(id, (_, hosted) => hosted.show(s)),
    /** The tab row of the worker at the desk: its tabs and the one open. */
    tabs: () => (held ? hosting.rows().at(held.root)?.tabs() : undefined),
    /** The worker at the desk, while its card is mounted. */
    at: () => (held && cardOf(held.id) ? held.id : undefined),
  }
}

/**
 * Tower 3D's `limits.foot`: what extensions draw at the end of the HUD's rate limits. The HUD is drawn again and again,
 * so `slotHtml` goes in its html and `place` puts the mounted views in it after each draw; nothing until Tower 3D's
 * declaration has arrived, which names the region and its kit.
 */
export function limitsFoot(deps: { declared: () => Renderer | undefined }, hosting: Hosting) {
  let made: ReturnType<ViewHost['slots']> | undefined
  const slots = () => (made ??= deps.declared() && hosting.host().slots('limits.foot'))
  return {
    slotHtml: (limits: Subject) => slots()?.slotHtml(limits) ?? '',
    place: (hud: HTMLElement, limits: Subject) => slots()?.place(hud, [limits]),
  }
}

/** The reader's view: a review thread (`reviews/checkout-thread`) or a messaging thread (`comms/thread`) on its subject. */
export function readerView(deps: { board: () => Board }, hosting: Hosting) {
  let held: { key: string; hosted: Hosted } | undefined

  function close() {
    held?.hosted.close()
    held?.hosted.el.remove()
    held = undefined
  }

  return {
    /** The subject `key` names in `into`, drawn by `viewId` (`reviews/checkout-thread` by default), mounted afresh. */
    open(into: HTMLElement, key: string, viewId = CHECKOUT_THREAD) {
      close()
      const view = viewsOf(deps.board()).find((v) => v.id === viewId)!
      const el = document.createElement('div')
      el.className = 'view-root'
      into.append(el)
      held = { key, hosted: hosting.host().mountView(view, el, subjectAt(deps.board(), key)!, { scale: 'pane', options: {} }) }
    },
    /** The board as it stands, handed to the view while its thread is on it: false once it isn't. */
    update(b: Board) {
      if (!held) return true
      const subject = subjectAt(b, held.key)
      if (!subject) return false
      held.hosted.update(subject)
      return true
    },
    close,
  }
}
