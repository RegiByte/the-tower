import '/lib-ui/dialog.js'
import '/lib-ui/menu.js'
import { ask, noticer } from '/lib/chrome.js'
import { viewDialog, pressOf, type CommandKit, type Kit, type Pane } from '/lib/view.js'
import { $ } from './dom.ts'
import { findCard, subjectAt } from '/lib/board.js'
import { busOf, offeredIn, runActionOn, runAdded, viewsOf, declaredLayout, layoutOf, offeredIds, usableConfigLayout, type Layout } from '/lib/layout.js'
import { panesOf } from '/lib/keys.js'
import { seenMarker, seenOf } from '/lib/viewer.js'
import { sessionIo, shellIo } from '/lib/terminal.js'
import type { Board, Tower } from './api.ts'
import { deskCard, limitsFoot, readerView, viewHosting, type Lends } from './hosting.ts'
import { esc } from '/lib/words.js'
import { DISMISS_TITLE, heededWaits } from './cards.ts'
import { pastIo, type Term } from './term.ts'
import type { Clock } from './clock.ts'
import type { Port } from './port.ts'
import { nowOf } from './now.ts'
import type { Toasts } from './toasts.ts'
import type { Assets } from './loads.ts'

/** What the views are started with. */
type ViewsDeps = { tower: Tower; clock: Clock; port: Port; toasts: Toasts; assets: Assets; terminal: Term }

export type Views = ReturnType<typeof startViews>

/**
 * `card.desk`, an alias of `card.head` until 3.0, folded under it within one layer of the layout: what both hide or pin
 * is unioned, and `card.head`'s entry wins each other field both set. Each layer is folded before the layers merge, so
 * a higher layer's `card.desk` still overrides a lower layer's `card.head`.
 */
const withDeskFolded = (l: Layout): Layout => {
  if (!l['card.desk']) return l
  const { 'card.desk': desk, ...rest } = l
  return { ...rest, 'card.head': layoutOf({ 'card.head': desk }, { 'card.head': l['card.head'] ?? {} }, undefined)['card.head']! }
}

/**
 * The page's mounted views (the kit's): the worker at its desk, the reader's thread, the HUD's, and the layout they are
 * drawn by. A view that hands a subject to place tells the app through the port (`display`).
 */
export function startViews(started: ViewsDeps) {
  const { port, tower } = started
  const { toast } = started.toasts
  const { boardNow, heed } = nowOf(port)

  /** What Tower 3D's `renderer.json` declares, as `GET /renderers` served it at start, once it loaded. */
  const declared = () => started.assets.got()?.declared ?? undefined

  /**
   * The layout Tower 3D draws by (decision `region-overflow`): its `renderer.json`'s over what started extensions give
   * their own regions, then the config's less the regions whose layout fails its check, then yours.
   */
  const layoutNow = (board: Board) =>
    layoutOf(
      withDeskFolded(declaredLayout(board, declared()?.layout ?? {})),
      withDeskFolded(declared() ? usableConfigLayout(declared()!) : {}),
      port.state().layout && withDeskFolded(port.state().layout!),
    )

  const board = () => boardNow()!
  const layout = () => layoutNow(board())
  const subjectOf = (key: string) => subjectAt(board(), key)

  const markSeen = seenMarker(tower.store.get, () => offeredIds(board()), (value) => port.dispatch({ type: 'viewer/kept', field: 'seen', value }))

  /** What the panels lend, once they started. */
  let lent: Lends | undefined
  const lends = () => {
    if (!lent) throw new Error('a view mounted before the panels lent their keys and menu: start the panels first')
    return lent
  }

  /** The showings the viewer closed at a desk (×), by key, until the page reloads. */
  const unshown = new Set<string>()

  const kit: CommandKit & Pick<Kit, 'go'> = {
    toast,
    notice: noticer($('toasts')),
    confirm: ask,
    bus: busOf(),
    go: (location) =>
      location.view === reader.at() && location.subject === reader.on()
        ? port.dispatch({ type: 'reader/located', args: location.args ?? [] })
        : toast(`Nothing here goes to ${location.subject ?? location.view}`),
    run: async (command, on) => (await runActionOn(board(), command, on, kit)) || toPaneOf(command),
    display(target, options) {
      const key = typeof target === 'string' ? target : target.key
      const id = desk.at()
      if (options?.view && id && key === `card:${id}`) return desk.toPane(id, options.view)
      if (options?.view && options.view === reader.at()) return port.dispatch({ type: 'reader/subject', key })
      if (!options?.view) return port.dispatch({ type: 'display', subject: target })
      const subject = typeof target === 'string' ? subjectOf(target) : target
      if (!subject) return toast('That is no longer on the board')
      const renderer = declared()!
      const region = renderer.regions!.find((r) => r.id === 'board.dialog')!
      const view = offeredIn(viewsOf(board()), region, layout(), renderer.kit ?? [], subject).find((v) => v.id === options.view)
      if (!view) return toast(`Nothing here shows ${options.view}`)
      dialog.open(view, subject, options.options)
    },
  }

  /** A keymap pane command at the open desk: its tab opened, true when the desk has it. */
  function toPaneOf(command: string) {
    const view = panesOf(board()).find((p) => p.command === command)?.view
    const id = desk.at()
    if (!view || !id) return false
    desk.toPane(id, view)
    return true
  }

  /**
   * A view's terminal: a worker's, or while one of its past sessions is replayed, that session's last screen, read-only,
   * sepia; a shell's.
   */
  function terminal(host: HTMLElement, path: `terminal/${string}` | `shell/${string}` | `job/${string}`) {
    const [stream, id] = path.split('/') as ['terminal' | 'shell' | 'job', string]
    if (stream === 'job') throw new Error(`Tower 3D draws no job's screen, so it can't draw ${path}`)
    const replaying = port.state().replay
    const c = stream === 'terminal' ? findCard(board(), id) : undefined
    const past = c && replaying?.id === id ? c.lineage.find((l) => l.id === replaying.session) : undefined
    host.classList.toggle('replay', Boolean(past))
    const cwd = () => (stream === 'shell' ? board().shells.find((sh) => sh.id === id)!.cwd : findCard(board(), id)!.cwd)
    const io = stream === 'shell' ? shellIo(tower, id, cwd) : past ? pastIo(tower, past.id, cwd) : sessionIo(tower, id, cwd)
    return started.terminal.lend(host, { io, keys: () => board().keys, run: (command, e) => lends().runKey(command, e), error: (err) => toast(err.message) })
  }

  const hosting = viewHosting({
    tower,
    now: started.clock.now,
    board,
    layout,
    declared: () => declared()!,
    kit,
    terminal,
    lends: () => lends(),
    seenAmong: (offered) => seenOf(port.state().viewer.seen, offered),
    markSeen,
    dismissHtml: (key) => {
      const wait = key.startsWith('card:') && heededWaits(board(), heed()).find((w) => `card:${w.id}` === key)
      return wait ? `<button class="dismiss" data-dismiss="${esc(wait.key)}" data-tip="${DISMISS_TITLE}">dismiss</button>` : ''
    },
    runAddedAt: (el, added) => runAddedAt(el, added),
    unshown: () => unshown,
    redraw: () => port.dispatch({ type: 'views/changed' }),
  })

  /** Runs an action an extension added, pressed in `el`: on its subject as the board holds it, else as the region `el` is in holds it. */
  const runAddedAt = (el: HTMLElement, { subject: key, action }: Parameters<Parameters<typeof viewHosting>[0]['runAddedAt']>[1]) =>
    runAdded({ board, kit, markSeen }, pressOf(el), subjectOf(key) ?? hosting.regions()!.viewerSubjectAt(el, key), action)

  /** The worker at its desk, its open tab the app's `deskPane`. */
  const desk = deskCard(
    {
      board,
      pane: () => port.state().deskPane,
      pick: (pane: Pane) => port.dispatch({ type: 'desk/pane', pane }),
      acts: () => (tower.framed ? [{ id: 'tower', label: 'tower', tip: "open in the tower's own view", icon: 'remote' as const }] : []),
    },
    hosting,
  )
  /** The view the reader mounts: a checkout's thread where no worker's desk is, every floor's stats. */
  const reader = readerView({ board, layout, declared: () => declared()! }, hosting)
  /** What extensions draw at the end of the HUD's rate limits. */
  const foot = limitsFoot({ declared }, hosting)

  const dialog = viewDialog('board.dialog', $('toasts'), { hosting: hosting.host, layout, subjectOf })

  return {
    desk,
    reader,
    foot,
    layoutNow,
    kit,
    dialog,
    markSeen,
    unshown,
    runAddedAt,
    /** What the panels lend the views: read the first time a view mounts. */
    lend: (l: Lends) => void (lent = l),
    /** What extensions draw, measured again: the window took focus, or the fonts or the theme changed. */
    refocus: () => hosting.regions()?.refocus(),
    remeasure: () => hosting.regions()?.remeasure(),
  }
}
