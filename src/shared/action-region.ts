import type { Board } from '../bridge/board.ts'
import { actionWords, addedActions, glyphHtml, glyphOf, heldActions, isCommand, rankedActions, runVerb } from './adds.ts'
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

/** One action as a button: what its press runs is on it, with the key of the subject it runs on. */
const actionHtml = (board: Board, key: string, action: Added<Action>) => addedButtonHtml(board, key, action, '', '')

/** Actions on a subject as buttons. @since 2.184 */
export const actionsHtml = (board: Board, subject: Subject, actions: Added<Action>[]) => actions.map((a) => actionHtml(board, subject.key, a)).join('')

/** An action on the subject of key `key` drawn as its glyph alone: its attributes, `classes` among its classes, its label as the tip with its hint, and what it shows. */
const iconOf = (board: Board, key: string, a: Added<Action>, classes = '') => {
  const words = actionWords(board, a)
  const glyph = glyphOf(board, a)
  return {
    words,
    attrs: `class="icon-btn added${words.destructive ? ' danger' : ''}${glyph ? '' : ' worded'}${classes}" data-added="${esc(JSON.stringify({ subject: key, action: a }))}" data-tip="${esc(words.hint ? `${words.label} · ${words.hint}` : words.label)}"`,
    face: glyph ? glyphHtml(glyph) : `<small>${esc(words.label)}</small>`,
  }
}

/**
 * One action as a button showing its glyph alone, its label when it names none, labelled by it for assistive tech:
 * `classes` and `more` as `addedButtonHtml` takes them.
 */
export const addedIconButtonHtml = (board: Board, key: string, action: Added<Action>, classes: string, more: string): string => {
  const { words, attrs, face } = iconOf(board, key, action, classes)
  return `<button ${attrs}${more} aria-label="${esc(words.label)}">${face}</button>`
}

/**
 * Actions inside a control that is itself pressed (a tab): each its glyph alone, its label when it names none, its
 * words the tip; hidden from assistive tech as the control's own icons are, the palette running each by keyboard.
 */
export const iconActionsHtml = (board: Board, subject: Subject, actions: Added<Action>[]) =>
  actions
    .map((a) => {
      const { attrs, face } = iconOf(board, subject.key, a)
      return `<span ${attrs} aria-hidden="true">${face}</span>`
    })
    .join('')

/** Actions as buttons showing their glyph alone, their label when they name none, labelled by it for assistive tech. @since 2.184 */
export const iconButtonsHtml = (board: Board, subject: Subject, actions: Added<Action>[]) => actions.map((a) => addedIconButtonHtml(board, subject.key, a, '', '')).join('')

/**
 * The element inside `el` a view marked to hold `what` (`data-holds`: `badges`, `lines`, `actions`, `tabs` or `views`), in
 * the same view as `el`; none where it marked none, and a fill then draws in `el` itself. @since 2.88
 */
export const heldIn = (el: HTMLElement, what: string): HTMLElement | undefined =>
  [...el.querySelectorAll<HTMLElement>(`[data-holds~="${what}"]`)].find((held) => held.closest('[data-view]') === el.closest('[data-view]'))

/** What a region of actions reads as it draws: the board, its layout entry as the viewer has it, and what it holds. */
export type ActionRegionOf = { board: () => Board; entry: () => LayoutEntry | undefined; holds: readonly Hold[] }

/**
 * A region of what extensions add on `subject`, in the `wrap` form: the actions `of.holds` takes, in the layout's
 * order (`drawnActions`), drawn as buttons (`addedButtonHtml`) and redrawn on each `update`: into the element the view
 * marked to hold them (`data-holds="actions"`) when `el` has one, the rest of `el` being the view's own, else into `el`,
 * which then holds nothing else. `close` empties what it drew into. A press runs
 * its action on the subject as the region last drew it: a command through `runCommandWith` with `kit`, a verb as the
 * tower's call, a destructive one confirmed first, the button busy meanwhile and a failure toasted. It draws no menu,
 * no badges, no lines and no mark of what is new to the viewer.
 */
export function actionRegion(el: HTMLElement, subject: Subject, of: ActionRegionOf, kit: CommandKit): RegionHandle {
  let at = subject
  const into = heldIn(el, 'actions') ?? el
  const draw = () => {
    const board = of.board()
    const actions = drawnActions(of.entry(), heldActions(of.holds, addedActions(board, at)))
    morphPanel(into, actions.map((a) => addedButtonHtml(board, at.key, a, '', '')).join(''))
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
    if (button && into.contains(button)) void press(button)
  }
  into.addEventListener('click', clicked)
  draw()
  return {
    update(next) {
      at = next
      draw()
    },
    close() {
      into.removeEventListener('click', clicked)
      into.replaceChildren()
    },
  }
}
