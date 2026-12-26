/**
 * Doc: one view on one subject, in a browser tab of its own. The hash names both by the page's grammar
 * (`#v/<cap>/<name>/<key>[/<read>]`, `hashOf`): `shownTabHref` writes it for a shown markdown file, `tower/document` on
 * the showing, the read that serves the file its one arg. The subject is found on each board; while the board holds
 * none of that key the tab says so, and links the file when the read still answers it. A view here goes to a location
 * (`kit.go`) or links one (`kit.href`, a document's image drawn alone, a row of a shelf entry's list) in this tab while
 * the tab can draw it, a view the tower offers on a subject the board holds, so Back returns; anything else opens the
 * tower's page there, in this tab too, Back coming back to the document. What the view keeps of itself (a document's
 * scroll) is kept on the history entry of its location, so Back draws it as it was left.
 */
import '/lib-ui/popover.js'
import '/lib-ui/toolbar.js'
import { parentOf, subjectAt } from '/lib/board.js'
import { shownTitle } from '/lib/cards.js'
import { ask, closableNoticer, closePopoversOnFramePress, toaster, toastsCss, watchTips } from '/lib/chrome.js'
import { actionRegion, busOf, declaredLayout, hashOf, layoutKey, layoutOf, locationOf, regionsOf, runActionOn, usableConfigLayout, viewsOf } from '/lib/layout.js'
import { entryOf, keeping, OPENED, stateWith } from '/lib/history.js'
import { markdownCss } from '/lib/markdown.js'
import { componentsLayer, panelsCss, viewHost, writeSince } from '/lib/view.js'
import { esc } from '/lib/words.js'

/**
 * @import { Board, Renderer, Subject } from '/lib/board.js'
 * @import { CommandKit, DisplayOpts, Hosted, Kit, Location, View } from '/lib/view.js'
 * @import { Layout } from '/lib/layout.js'
 */

/**
 * What the tab draws for a location on a board: the view on its subject; `gone`, a subject the board doesn't hold, with
 * the read of its file when the location names one; `nothing`, a location that names no view this tower offers.
 * @typedef {{ t: 'view', view: View, subject: Subject }
 *   | { t: 'gone', key: string, read: string | undefined }
 *   | { t: 'nothing', why: string }} Placement
 */

/**
 * Whether a location's arg is a read the tab may link: a file a worker showed, below `/shown/`, its path's segments
 * encoded as `shownHref` writes them, that the browser resolves to itself, so no dot segment however spelled, query or
 * fragment leads it to another address.
 * @param {string} arg
 */
const shownRead = (arg) => arg.startsWith('shown/') && new URL(`/${arg}`, location.origin).pathname === `/${arg}`

/** @param {Location | undefined} at @param {Board} board @returns {Placement} */
const placementOf = (at, board) => {
  if (!at?.subject) return { t: 'nothing', why: 'This tab shows one document a worker showed you. Open one from its menu, "Open in a browser tab".' }
  const view = viewsOf(board).find((v) => v.id === at.view)
  if (!view) return { t: 'nothing', why: `The tower offers no view ${at.view} now.` }
  const subject = subjectAt(board, at.subject)
  if (!subject) return { t: 'gone', key: at.subject, read: at.args?.find(shownRead) }
  return { t: 'view', view, subject }
}

/** The document's name for the tab's title. @param {Subject} subject @param {View} view */
const titleOf = (subject, view) =>
  subject.kind === 'shown' ? shownTitle(/** @type {import('/lib/board.js').CardShown} */ (subject.value)) : `${view.words.label} · ${subject.key}`

/** The tab's words when the board no longer holds its subject: a link to the file while its read answers. @param {string | undefined} read @param {boolean} answers */
const goneHtml = (read, answers) =>
  `<section class="said"><h1>This document is no longer available here</h1><p>The tower can no longer find the worker that showed it.</p>${
    read && answers ? `<p><a href="/${esc(read)}">Open the file as it was written</a></p>` : read ? `<p>Its file is gone too.</p>` : ''
  }</section>`

const viewEl = /** @type {HTMLElement} */ (document.getElementById('view'))
const stack = /** @type {HTMLElement} */ (document.getElementById('toasts'))
document.head.append(Object.assign(document.createElement('style'), { textContent: componentsLayer(panelsCss + markdownCss + toastsCss) }))
watchTips(document)
closePopoversOnFramePress(window)

const toast = toaster(stack)
const notice = closableNoticer(stack)
const bus = busOf()

const declared = /** @type {Renderer} */ ((await tower.get('renderers')).renderers.find((/** @type {Renderer} */ r) => r.name === 'doc'))
const LAYOUT_KEY = layoutKey('doc')
/** The config's layout for this renderer as `GET /renderers` last served it, read again when the board's `renderersAt` moves. */
let configLayout = usableConfigLayout(declared)
/** The board's `renderersAt` as `configLayout` was last read for, none before the first board. @type {string | undefined} */
let listedAt
/** Reads the config's layout from `GET /renderers` again for the board's `renderersAt`, then draws by it, unless a later stamp came meanwhile. @param {string} at */
const relist = async (at) => {
  listedAt = at
  const read = /** @type {Renderer | undefined} */ ((await tower.get('renderers')).renderers.find((/** @type {Renderer} */ r) => r.name === 'doc'))
  if (listedAt !== at || !read) return
  configLayout = usableConfigLayout(read)
  boards.next()
}
/** The viewer's own layout of this renderer, as `tower.store` last said it. @type {Layout | undefined} */
let viewerLayout = /** @type {Layout | undefined} */ (await tower.store.get(LAYOUT_KEY))

/** The board as the tower last sent it, and what each board after the first draws. */
const boards = { latest: /** @type {Board | undefined} */ (undefined), next: () => {} }
/** Since when there is no live board: the times drawn stop there until the next one. @type {number | undefined} */
let staleAt
await new Promise((resolve) =>
  tower.subscribe((/** @type {Board} */ next) => {
    const first = !boards.latest
    boards.latest = next
    staleAt = undefined
    if (listedAt === undefined) listedAt = next.renderersAt
    else if (next.renderersAt !== listedAt) void relist(next.renderersAt)
    if (first) resolve(next)
    else boards.next()
  }),
)
const board = () => /** @type {Board} */ (boards.latest)
/** @returns {Layout} */
const layout = () => layoutOf(declaredLayout(board(), declared.layout ?? {}), configLayout, viewerLayout)

/**
 * The tower's page on the worker `subject` is of, or at its home when it is of none.
 * @param {Subject | string} subject
 */
const pageOf = (subject) => {
  /** @param {Subject | undefined} s @returns {string | undefined} */
  const cardOf = (s) => (!s ? undefined : s.kind === 'card' ? s.key.slice('card:'.length) : cardOf(subjectAt(board(), parentOf(s) ?? '') ?? bus.at(parentOf(s) ?? '')))
  const at = typeof subject === 'string' ? (subjectAt(board(), subject) ?? bus.at(subject)) : subject
  const card = cardOf(at)
  return card ? `/#${encodeURIComponent(card)}` : '/'
}

/**
 * The tower's page on `subject` in the view `view` names: a worker's on its tab, any other's in the main pane.
 * @param {Subject | string} subject @param {string} view
 */
const pageIn = (subject, view) => {
  const key = typeof subject === 'string' ? subject : subject.key
  return `/${hashOf(key.startsWith('card:') ? { view: 'tower/card', subject: key, pane: { view } } : { view, subject: key })}`
}

/**
 * Displays `subject` where the tower shows it, in the view `opts` names when it names one: the tower's own page, in a
 * tab of its own.
 * @param {Subject | string} subject @param {DisplayOpts} [opts]
 */
const display = (subject, opts) => void window.open(opts?.view === undefined ? pageOf(subject) : pageIn(subject, opts.view), '_blank', 'noreferrer')

/**
 * Where a location is drawn: this tab, by its hash, while the tab can draw it (one view, so no tab of it is named);
 * else the tower's page at it.
 * @param {Location} at
 */
const hrefOf = (at) => {
  const here = { view: at.view, subject: at.subject, ...(at.args && { args: at.args }) }
  return placementOf(here, board()).t === 'view' ? hashOf(here) : `/${hashOf(at)}`
}

/** What this tab lends the commands it runs and the views it hosts. @type {CommandKit & Required<Pick<Kit, 'go' | 'href'>>} */
const kit = {
  display,
  go: (at) => (keep(), location.assign(hrefOf(at))),
  href: (to) => ('kind' in to ? pageOf(to) : hrefOf(to)),
  toast: (text, action) => toast(text, action),
  notice: (text, action) => notice(text, action, () => {}),
  confirm: (text, verb) => ask(text, verb),
  run: async (command, on) => {
    if (command === 'pane-terminal' && on) return display(on, { view: 'tower/terminal' }), true
    if (command === 'spawn') return toast('This tab starts no worker: start it in the tower page.', { label: 'Open the tower', run: () => display('board') }), true
    return runActionOn(board(), command, on, kit)
  },
  bus,
}

/** The regions views may ask for: this renderer's, and those extensions declare for their own views. */
const regions = () => regionsOf(board(), declared)

const hosting = viewHost({
  tower,
  board,
  views: () => viewsOf(board()),
  layout,
  declared: regions,
  kit: declared.kit ?? [],
  lent: kit,
  fills: {
    contributions: (el, id, subject) => {
      const holds = regions().find((r) => r.id === id)?.holds ?? []
      return actionRegion(el, subject, { board, entry: () => layout()[id], holds }, kit)
    },
  },
})

/**
 * What the tab drew last: the view mounted on its subject, by key, and on its location's args, at the hash `at`; or the words it said in the view's place, and the
 * hash it said the showing was gone for, so a later board doesn't ask after its file again.
 * @type {{ mounted: { view: string, key: string, arg: string | undefined, at: string, hosted: Hosted } | undefined, said: string | undefined, gone: string | undefined }}
 */
const drawn = { mounted: undefined, said: undefined, gone: undefined }

/** Closes the mounted view, if any, its element emptied. */
/** Writes what the mounted view keeps of itself onto the history entry of its location, while the tab stands on it. */
const keep = () => {
  const m = drawn.mounted
  if (!m || location.hash !== m.at) return
  history.replaceState(stateWith(history.state, keeping(entryOf(history.state) ?? OPENED, { hosted: { at: m.at, kept: m.hosted.kept() } })), '')
}

/** What the view mounted at the hash `at` kept of itself on the entry stood on, where it kept it there. @param {string} at */
const keptAt = (at) => {
  const held = /** @type {{ at?: unknown, kept?: unknown } | undefined} */ (entryOf(history.state)?.view.hosted)
  return held?.at === at ? held.kept : undefined
}

const unmount = () => {
  drawn.mounted?.hosted.close()
  drawn.mounted = undefined
  viewEl.replaceChildren()
}

/** Says `html` in the view's place, the view closed. @param {string} html */
const say = (html) => {
  unmount()
  drawn.said = html
  viewEl.innerHTML = html
}

/**
 * Draws the hash's location on the latest board: the same view on the same key is handed the board, anything else
 * drawn afresh. A showing gone is said once per hash, its file's link added once its read answers.
 */
function draw() {
  const hash = location.hash
  const placed = placementOf(locationOf(hash, board()), board())
  if (placed.t !== 'gone') drawn.gone = undefined
  if (placed.t === 'nothing') {
    document.title = 'Document'
    const html = `<section class="said"><h1>Nothing to show</h1><p>${esc(placed.why)}</p></section>`
    return void (drawn.said !== html && say(html))
  }
  if (placed.t === 'gone') {
    if (drawn.gone === hash) return
    drawn.gone = hash
    say(goneHtml(placed.read, false))
    const read = placed.read
    if (read) void tower.text(read).then(() => drawn.gone === hash && say(goneHtml(read, true)), () => {})
    return
  }
  const { view, subject } = placed
  document.title = titleOf(subject, view)
  const args = locationOf(hash, board())?.args
  const arg = args?.join('/')
  if (drawn.mounted?.view === view.id && drawn.mounted.key === subject.key && drawn.mounted.arg === arg) return drawn.mounted.hosted.update(subject)
  unmount()
  drawn.said = undefined
  const el = Object.assign(document.createElement('div'), { className: 'view-root' })
  viewEl.append(el)
  const kept = keptAt(hash)
  drawn.mounted = { view: view.id, key: subject.key, arg, at: hash, hosted: hosting.mountView(view, el, subject, { scale: undefined, options: {}, ...(args && { args }), ...(kept !== undefined && { kept }) }) }
}

/** The times the view drew, as they stand now. */
const tick = () => writeSince(document, staleAt ?? Date.now())

boards.next = () => (draw(), tick())
tower.onBoardError(() => void (staleAt ??= Date.now()))
setInterval(tick, 1000)
window.addEventListener('hashchange', draw)
viewEl.addEventListener('kept', keep)
window.addEventListener('pagehide', keep)
tower.store.on((key) => {
  if (key !== LAYOUT_KEY) return
  void tower.store.get(LAYOUT_KEY).then((stored) => {
    viewerLayout = /** @type {Layout | undefined} */ (stored)
    draw()
  })
})
draw()
