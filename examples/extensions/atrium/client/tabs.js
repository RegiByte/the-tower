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
 * @param {{ host: ViewHost, board: () => Board, layout: () => Layout, kit: readonly KitMember[], first?: string }} deps `first`: the view whose tab to open on
 * @returns {RegionHandle & { openTab: (id: string) => boolean }}
 */
export const workerTabs = (el, region, subject, { host, board, layout, kit, first }) => {
  const row = heldIn(el, 'tabs') ?? el
  const bodies = heldIn(el, 'views') ?? el
  /** Each view mounted, by its id, in the tab body that sizes and hides it. @type {Map<string, { hosted: Hosted, body: HTMLElement }>} */
  const mounted = new Map()
  /** The view whose tab is open, or is to open once it has one. */
  let current = first ?? ''

  /** Whether a view has a tab on this worker now: what to write on it, `undefined` for none, `'waiting'` until its module has loaded. @param {View} view */
  const tabOf = (view) => host.tabWords(view, subject)

  const views = () => ordered(offeredIn(viewsOf(board()), region, layout(), kit, subject), layout()[region.id]?.order)
    .filter((view) => tabOf(view) !== undefined)

  /** A mounted view says its own tally, from what it has read. @param {View} view */
  const tabHtml = (view) => {
    const before = tabOf(view)
    const words = mounted.get(view.id)?.hosted.tab() ?? (before === 'waiting' ? undefined : before)
    return `<button type="button" data-tab="${esc(view.id)}" aria-pressed="${view.id === current}">${esc(view.words.label)}${words?.text ? ` <small>${esc(words.text)}</small>` : ''}</button>`
  }

  /** The element a view is mounted in is the view's to style, its `position` included, so the tab's place is a body around it. @param {View} view */
  const mount = (view) => {
    const body = Object.assign(document.createElement('div'), { className: 'tab-body' })
    const el = Object.assign(document.createElement('div'), { className: 'view' })
    body.append(el)
    bodies.append(body)
    mounted.set(view.id, { body, hosted: host.mountView(view, el, subject, { scale: region.scale, options: layout()[region.id]?.options?.[view.id] ?? {} }) })
  }

  const draw = () => {
    const now = views()
    // A view that can't say yet may turn out to have no tab: but for one asked for, none opens until every one has said.
    const picked = now.find((view) => view.id === current) ?? (now.some((view) => tabOf(view) === 'waiting') ? undefined : now[0])
    if (picked) current = picked.id
    if (picked && !mounted.has(picked.id)) mount(picked)
    for (const [id, { hosted, body }] of mounted) {
      if (!now.some((view) => view.id === id)) (hosted.close(), body.remove(), mounted.delete(id))
      else if (body.hidden === (id === current)) (body.hidden = id !== current, hosted.visible(id === current))
    }
    morph(row, now.map(tabHtml).join(''))
  }

  /** Opens a view's tab, and answers whether it has one. @param {string} id */
  const openTab = (id) => {
    if (!views().some((view) => view.id === id)) return false
    current = id
    draw()
    return true
  }

  /** @param {MouseEvent} e */
  const pressed = (e) => {
    const id = /** @type {Element} */ (e.target).closest('button')?.dataset.tab
    if (id) openTab(id)
  }

  row.addEventListener('click', pressed)
  bodies.addEventListener('tab', draw) // a mounted view's words changed
  const stopArrivals = host.onArrival(draw) // a view's module loaded, so its tab has words now
  draw()

  return {
    openTab,
    update(next) {
      subject = next
      for (const { hosted } of mounted.values()) hosted.update(subject)
      draw()
    },
    // Something inside the worker, such as a conversation or a line of its changes, goes to the tab that shows its kind.
    show(inside) {
      const view = views().find((v) => v.shows?.includes(inside.kind))
      return Boolean(view && openTab(view.id) && mounted.get(view.id)?.hosted.show(inside))
    },
    close() {
      stopArrivals()
      row.removeEventListener('click', pressed)
      bodies.removeEventListener('tab', draw)
      for (const { hosted, body } of mounted.values()) (hosted.close(), body.remove())
      row.replaceChildren()
    },
  }
}
