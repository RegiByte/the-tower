import type { Board } from '../bridge/board.ts'
import { actionWords, addedActions, heldActions, isCommand, rankedActions, runVerb } from './adds.ts'
import type { Action, Added } from './extensions.ts'
import { esc } from './format.ts'
import { morphPanel } from './panel-kit.ts'
import { pressing } from './press.ts'
import { isOnScreen, type Hold, type LayoutEntry } from './regions.ts'
import { runCommandWith } from './run-command.ts'
import type { Subject } from './subjects.ts'
import type { CommandKit, RegionHandle } from './views.ts'

/**
 * What extensions add to a subject drawn as buttons, alike in every renderer: one button per action, and a region of
 * them that a renderer's `kit.region` can hand a region whose only form is `wrap`.
 */

/**
 * What a region draws of `actions` under its layout `entry`, ranked (`rankedActions`): less those it hides, its pins
 * first, and in the menu only (`LayoutEntry.onScreen`), its pins alone.
 */
export const drawnActions = (entry: LayoutEntry | undefined, actions: Added<Action>[]): Added<Action>[] =>
  rankedActions(actions, entry)
    .filter((r) => isOnScreen(entry) || r.pinned)
    .map((r) => r.action)

/**
 * One action as a button, `classes` among its classes (each after a space) and `more` among its attributes (each after
 * a space): what its press runs is on it as `data-added`, `{ subject, action }`, with the key of the subject it runs
 * on; its words are the board's (`actionWords`), a destructive one drawn `danger`.
 */
export const addedButtonHtml = (board: Board, key: string, action: Added<Action>, classes: string, more: string): string => {
  const words = actionWords(board, action)
  return `<button class="added${words.destructive ? ' danger' : ''}${classes}" data-added="${esc(JSON.stringify({ subject: key, action }))}"${words.hint ? ` data-tip="${esc(words.hint)}"` : ''}${more}>${esc(words.label)}</button>`
}

/** What a region of actions reads as it draws: the board, its layout entry as the viewer has it, and what it holds. */
export type ActionRegionOf = { board: () => Board; entry: () => LayoutEntry | undefined; holds: readonly Hold[] }

/**
 * A region of what extensions add on `subject`, in the `wrap` form: the actions `of.holds` takes, in the layout's
 * order (`drawnActions`), drawn as buttons (`addedButtonHtml`) into `el` and redrawn on each `update`. A press runs
 * its action on the subject as the region last drew it: a command through `runCommandWith` with `kit`, a verb as the
 * tower's call, a destructive one confirmed first, the button busy meanwhile and a failure toasted. It draws no menu,
 * no badges, no lines and no mark of what is new to the viewer.
 */
export function actionRegion(el: HTMLElement, subject: Subject, of: ActionRegionOf, kit: CommandKit): RegionHandle {
  let at = subject
  const draw = () => {
    const board = of.board()
    const actions = drawnActions(of.entry(), heldActions(of.holds, addedActions(board, at)))
    morphPanel(el, actions.map((a) => addedButtonHtml(board, at.key, a, '', '')).join(''))
  }
  const press = async (button: HTMLElement) => {
    const { action } = JSON.parse(button.dataset.added!) as { action: Added<Action> }
    const board = of.board()
    const words = actionWords(board, action)
    if (words.destructive && !(await kit.confirm(`${words.label}?`, words.label))) return
    await pressing(button, () => (isCommand(action) ? runCommandWith(board, action, at, kit) : runVerb(action))).catch((err: Error) => kit.toast(err.message))
  }
  const clicked = (e: MouseEvent) => {
    const button = (e.target as Element).closest<HTMLElement>('[data-added]')
    if (button && el.contains(button)) void press(button)
  }
  el.addEventListener('click', clicked)
  draw()
  return {
    update(next) {
      at = next
      draw()
    },
    close() {
      el.removeEventListener('click', clicked)
      el.replaceChildren()
    },
  }
}
