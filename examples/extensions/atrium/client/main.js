import { cardSubject, findCard, parentOf, subjectAt } from '/lib/board.js'
import { boardErrorTitle } from '/lib/cards.js'
import { toaster, watchTips } from '/lib/chrome.js'
import { shownTabHref, viewsOf } from '/lib/layout.js'
import { morph } from '/lib/morph.js'
import { writeSince } from '/lib/view.js'
import { floorsHtml } from './floors.js'
import { hostViews } from './host.js'
import { newWorkers } from './spawn.js'
import { addStyles } from './styles.js'

/**
 * @import {} from '/tower.js'
 * @import { Board, CardShown, Renderer, Subject } from '/lib/board.js'
 * @import { DisplayOpts, Hosted } from '/lib/view.js'
 */

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id))

await addStyles()
watchTips(document) // shows each `data-tip`, which the tower's views draw
const toast = toaster($('toasts'))
const self = /** @type {Renderer} */ (await tower.renderer())

/** The whole system as the tower last sent it. Nothing here is kept beside it but what this page alone knows. @type {Board} */
let board
/** Since when the tower has sent no board: what is drawn is as it stood then. @type {number | undefined} */
let staleAt
/** The worker open in the main pane. @type {{ id: string, hosted: Hosted } | undefined} */
let shown
/** A worker started here that no board has carried yet. @type {string | undefined} */
let awaited

/** The address says which worker is open, so a reload, a link and Back keep it. */
const selected = () => decodeURIComponent(location.hash.slice(1))

/**
 * Shows a subject wherever this page can: a worker in the main pane, what is inside one in the tab that shows it. The
 * tower's own page shows the rest, in a tab of its own.
 * @param {Subject | string} target a subject, or its key
 * @param {DisplayOpts} [opts] `view`: the view to show it in, a worker's being one of its tabs
 */
const display = (target, opts) => {
  const subject = typeof target === 'string' ? subjectAt(board, target) : target
  if (subject?.kind === 'board' && !opts?.view) return void (location.hash = '') // the worker view's own ✕
  const card = subject && cardOf(subject)
  if (!card) return void window.open('/', '_blank')
  location.hash = encodeURIComponent(card.id)
  draw()
  if (subject.kind === 'card') return void (shown && opts?.view && host.openTab(shown.hosted.el, opts.view))
  if (shown?.hosted.show(subject)) return
  // A file a worker showed opens in a browser tab of its own: hosting the views by type too would draw it here.
  const href = subject.kind === 'shown' ? shownTabHref(card, /** @type {CardShown} */ (subject.value)) : `/#${encodeURIComponent(card.id)}`
  window.open(href, '_blank')
}

/** The worker a subject belongs to, up its parents. @param {Subject} subject @returns {ReturnType<typeof findCard>} */
const cardOf = (subject) => {
  if (subject.kind === 'card') return findCard(board, subject.key.slice('card:'.length))
  const parent = subjectAt(board, parentOf(subject) ?? '')
  return parent && cardOf(parent)
}

const host = hostViews(self, { board: () => board, display, startOn: (subject) => startOn(subject), toast, stack: $('toasts') })

const startOn = newWorkers(/** @type {HTMLDialogElement} */ ($('spawn')), {
  board: () => board,
  toast,
  // The spawn answers before the board carries the worker: go to it on the first board that does.
  started: (id) => {
    awaited = id
    toast('Starting a worker…')
    follow()
  },
})
const follow = () => {
  if (!awaited || !findCard(board, awaited)) return
  location.hash = encodeURIComponent(awaited)
  awaited = undefined
}

const drawWorker = () => {
  const card = findCard(board, selected())
  if (shown && shown.id !== card?.id) {
    shown.hosted.close()
    shown = undefined
    $('worker').replaceChildren()
  }
  if (!card) return void ($('worker').innerHTML = `<p class="empty">${selected() ? 'This worker is no longer on the board.' : 'Pick a worker.'}</p>`)
  if (shown) return shown.hosted.update(cardSubject(card))
  const view = viewsOf(board).find((v) => v.id === 'tower/card')
  if (!view) throw new Error('the tower offers no worker view')
  const el = Object.assign(document.createElement('div'), { className: 'pane' })
  $('worker').replaceChildren(el)
  shown = { id: card.id, hosted: host.mountView(view, el, cardSubject(card), { scale: 'pane', options: {} }) }
}

const tick = () => writeSince(document, staleAt ?? Date.now())

function draw() {
  $('stale').hidden = staleAt === undefined
  morph($('floors'), floorsHtml(board, selected()))
  drawWorker()
  tick()
}

tower.onBoardError((err) => {
  staleAt ??= Date.now()
  $('stale').textContent = `${boardErrorTitle(err.code)}. ${err.message}`
  $('stale').hidden = false
})
tower.subscribe((next) => {
  board = next
  staleAt = undefined
  follow()
  draw()
})
addEventListener('hashchange', draw)
$('floors').addEventListener('click', (e) => {
  const button = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-start]'))
  const floor = button?.ariaDisabled !== 'true' && subjectAt(board, `floor:${button?.dataset.start}`)
  if (floor) void startOn(floor)
})
setInterval(tick, 1000)
