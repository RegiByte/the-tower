import { ask, noticer } from '/lib/chrome.js'
import { actionRegion, busOf, declaredLayout, layoutOf, regionsOf, runActionOn, usableConfigLayout, viewsOf } from '/lib/layout.js'
import { viewHost } from '/lib/view.js'
import { workerTabs } from './tabs.js'
import { terminals } from './terminal.js'

/**
 * @import {} from '/tower.js'
 * @import { Board, Renderer, Subject } from '/lib/board.js'
 * @import { Region } from '/lib/layout.js'
 * @import { CommandKit, ViewHost } from '/lib/view.js'
 */

/**
 * What mounts the tower's views and the extensions' in this page, and lends them what they ask for (the kit).
 * @param {Renderer} self this renderer, its renderer.json and what the config says of it
 * @param {{ board: () => Board, display: CommandKit['display'], startOn: (subject: Subject) => Promise<void>, toast: CommandKit['toast'], stack: HTMLElement }} page
 * @returns {ViewHost & { openTab: (el: HTMLElement, view: string) => void }}
 */
export const hostViews = (self, { board, display, startOn, toast, stack }) => {
  /** Our own regions, and those extensions declare for their own views. */
  const regions = () => regionsOf(board(), self)
  const members = self.kit ?? []
  const layout = () => layoutOf(declaredLayout(board(), self.layout ?? {}), usableConfigLayout(self), undefined)

  /** The host asks only for a region among them. @param {string} id */
  const regionOf = (id) => /** @type {Region} */ (regions().find((r) => r.id === id))

  /** @type {CommandKit} */
  const kit = {
    display,
    toast,
    notice: noticer(stack),
    confirm: ask,
    bus: busOf(),
    // The two commands of the tower's keymap its own views run; any other name is an extension's action.
    async run(name, on) {
      if (name === 'pane-terminal' && on) return (display(on, { view: 'tower/terminal' }), true)
      if (name === 'spawn' && on) return (await startOn(on), true)
      return runActionOn(board(), name, on, kit)
    },
  }

  /** Each worker view's tabs, by the element the view is mounted in, and the tab asked for before it had any. @type {WeakMap<HTMLElement, ReturnType<typeof workerTabs>>} */
  const tabsIn = new WeakMap()
  /** @type {WeakMap<HTMLElement, string>} */
  const askedIn = new WeakMap()

  const host = viewHost({
    tower,
    board,
    views: () => viewsOf(board()),
    layout,
    declared: regions,
    kit: members,
    lent: { ...kit, terminal: terminals(board, toast) },
    fills: {
      contributions: (el, id, subject) => actionRegion(el, subject, { board, entry: () => layout()[id], holds: regionOf(id).holds }, kit),
      tabs: (el, id, subject) => {
        const tabs = workerTabs(el, regionOf(id), subject, { host, board, layout, kit: members, first: askedIn.get(el) })
        tabsIn.set(el, tabs)
        return tabs
      },
    },
  })
  return {
    ...host,
    openTab(el, view) {
      const tabs = tabsIn.get(el)
      if (!tabs) askedIn.set(el, view)
      else if (!tabs.openTab(view)) toast(`This worker has no ${view} tab now`)
    },
  }
}
