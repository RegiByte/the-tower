import { runVerb } from '/lib/board.js'
import { ask, noticer } from '/lib/chrome.js'
import { actionId, actionRegion, addedActions, busOf, declaredLayout, isCommand, layoutOf, regionsOf, runCommandWith, usableConfigLayout, viewsOf } from '/lib/layout.js'
import { viewHost } from '/lib/view.js'
import { workerTabs } from './tabs.js'
import { terminals } from './terminal.js'

/**
 * @import {} from '/tower.js'
 * @import { Board, Renderer } from '/lib/board.js'
 * @import { Region } from '/lib/layout.js'
 * @import { CommandKit, ViewHost } from '/lib/view.js'
 */

/**
 * What mounts the tower's views and the extensions' in this page, and lends them what they ask for (the kit).
 * @param {Renderer} self this renderer, its renderer.json and what the config says of it
 * @param {{ board: () => Board, display: CommandKit['display'], toast: CommandKit['toast'], stack: HTMLElement }} page
 * @returns {ViewHost}
 */
export const hostViews = (self, { board, display, toast, stack }) => {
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
    /** Runs an extension's action by its name, and answers whether the subject offers it. */
    async run(name, on) {
      const action = on && addedActions(board(), on).find((a) => actionId(a) === name)
      if (!action) return false
      await (isCommand(action) ? runCommandWith(board(), action, on, kit) : runVerb(action))
      return true
    },
  }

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
      tabs: (el, id, subject) => workerTabs(el, regionOf(id), subject, { host, board, layout, kit: members }),
    },
  })
  return host
}
