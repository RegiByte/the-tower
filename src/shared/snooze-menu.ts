import type { Board } from '../bridge/board.ts'
import { snoozeItems } from './snooze.ts'

/** Snoozing from a menu in the browser: the menu a renderer holds, and choosing from it. */

/** A `<tower-menu>` (`/lib-ui/menu.js`) a renderer holds for snoozing. @since 2.%NEXT:tower% */
export type SnoozeMenu = HTMLElement & { items: ReturnType<typeof snoozeItems>; openAt(payload: string, anchor: Element): Promise<unknown> }

/**
 * Opens `menu` under `anchor` with what it offers on the worker `id` of `board` at `now` (`snoozeItems`), and resolves
 * to the value chosen, `undefined` once it closes with none. Focus goes back to `anchor` when the menu left it nowhere.
 * @since 2.%NEXT:tower%
 */
export const chooseSnooze = async (menu: SnoozeMenu, board: Board, id: string, anchor: HTMLElement, now: number): Promise<string | undefined> => {
  let chosen: string | undefined
  const take = (e: Event) => (chosen = (e as CustomEvent<{ value: string }>).detail.value)
  menu.addEventListener('action', take)
  menu.items = snoozeItems(board, id, now)
  try {
    await menu.openAt(id, anchor)
  } finally {
    menu.removeEventListener('action', take)
  }
  if (chosen === undefined && anchor.isConnected && (document.activeElement === document.body || menu.contains(document.activeElement))) anchor.focus()
  return chosen
}
