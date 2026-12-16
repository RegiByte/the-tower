import { heldIn, offeredIn, ordered, viewsOf } from '/lib/layout.js'
import { morph } from '/lib/morph.js'
import { esc } from '/lib/words.js'

/**
 * @import { Board, Subject } from '/lib/board.js'
 * @import { KitMember, Layout, Region } from '/lib/layout.js'
 * @import { Hosted, RegionHandle, View, ViewHost } from '/lib/view.js'
 */

/**
 * A worker's tabs, one per view the tower and its extensions offer on it. A view is mounted as its tab is first opened
 * and then stays, hidden, so a terminal keeps its scroll and a half-written note its words.
 * @param {HTMLElement} el the worker view's own element, with one place marked for the tabs and one for what they open
 * @param {Region} region @param {Subject} subject
 * @param {{ host: ViewHost, board: () => Board, layout: () => Layout, kit: readonly KitMember[] }} deps
 * @returns {RegionHandle}
 */
export const workerTabs = (el, region, subject, { host, board, layout, kit }) => {
  const row = heldIn(el, 'tabs') ?? el
  const bodies = heldIn(el, 'views') ?? el
  /** @type {Map<string, Hosted>} */
  const mounted = new Map()
  let current = ''

  /** What a tab says: from its view once mounted; before, from the view's module, `'waiting'` until that has loaded. @param {View} view */
  const wordsOf = (view) => mounted.has(view.id) ? mounted.get(view.id)?.tab() ?? {} : host.tabWords(view, subject)

  /** A view that says nothing has no tab on this worker now. */
  const views = () => ordered(offeredIn(viewsOf(board()), region, layout(), kit, subject), layout()[region.id]?.order)
    .filter((view) => wordsOf(view) !== undefined)

  /** @param {View} view */
  const tabHtml = (view) => {
    const words = wordsOf(view)
    const tally = words !== 'waiting' && words?.text
    return `<button type="button" data-tab="${esc(view.id)}" aria-pressed="${view.id === current}">${esc(view.words.label)}${tally ? ` <small>${esc(tally)}</small>` : ''}</button>`
  }

  const draw = () => {
    const now = views()
    if (!now.some((view) => view.id === current) && now[0]) return open(now[0])
    morph(row, now.map(tabHtml).join(''))
  }

  /** @param {View} view */
  const mount = (view) => {
    const body = Object.assign(document.createElement('div'), { className: 'tab-body' })
    bodies.append(body)
    return host.mountView(view, body, subject, { scale: region.scale, options: layout()[region.id]?.options?.[view.id] ?? {} })
  }

  /** @param {View} view */
  const open = (view) => {
    current = view.id
    if (!mounted.has(view.id)) mounted.set(view.id, mount(view))
    for (const [id, hosted] of mounted) {
      hosted.el.hidden = id !== current
      hosted.visible(id === current)
    }
    draw()
  }

  /** @param {MouseEvent} e */
  const pressed = (e) => {
    const id = /** @type {Element} */ (e.target).closest('button')?.dataset.tab
    const view = views().find((v) => v.id === id)
    if (view) open(view)
  }

  row.addEventListener('click', pressed)
  bodies.addEventListener('tab', draw) // a mounted view's words changed
  const stopArrivals = host.onArrival(draw) // a view's module loaded, so its tab has words now
  draw()

  return {
    update(next) {
      subject = next
      for (const hosted of mounted.values()) hosted.update(subject)
      draw()
    },
    // Something inside the worker, such as a conversation or a line of its changes, goes to the tab that shows its kind.
    show(inside) {
      const view = views().find((v) => v.shows?.includes(inside.kind))
      if (!view) return false
      open(view)
      return mounted.get(view.id)?.show(inside) ?? false
    },
    close() {
      stopArrivals()
      row.removeEventListener('click', pressed)
      bodies.removeEventListener('tab', draw)
      for (const hosted of mounted.values()) (hosted.close(), hosted.el.remove())
      row.replaceChildren()
    },
  }
}
