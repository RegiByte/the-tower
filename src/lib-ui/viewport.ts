/**
 * The part of the page on screen, served as `/lib-ui/viewport.js`: what a phone's on-screen keyboard covers, for a
 * layout that keeps what is typed in view. The measuring is the SDK's (`bindViewport`).
 *
 * A renderer calls `followViewport` on its root once. The root then holds, in CSS pixels:
 *
 * - `--visual-viewport-height`: the height of what is on screen, which shrinks above the keyboard;
 * - `--visual-viewport-top`: how far iOS pans the page down, as it does to bring a focused field into view;
 * - `--keyboard-inset`: how much of the page's bottom the keyboard covers;
 *
 * and `data-keyboard` while the keyboard is open. A layer fixed to the screen that holds a field (the app's own frame,
 * a dialog that is the whole screen) sits at `top: var(--visual-viewport-top, 0px)` with `height:
 * var(--visual-viewport-height, 100dvh)`, so its foot meets the keyboard and returns to the screen's foot as the
 * keyboard closes. The tower's elements read these too: `<tower-dialog>` drawn as the whole screen follows them while the keyboard is open. @since 2.%NEXT:tower%
 */
import { bindViewport } from './sdk.ts'
import type { ElementContract } from './contract.d.ts'

/** It defines no element: what it offers is `followViewport`. */
export const elements = {} satisfies Record<string, ElementContract>

/** Follows the viewport on `root` (the variables and attribute above); answers what stops it. @since 2.%NEXT:tower% */
export function followViewport(root: HTMLElement): () => void {
  return bindViewport(root)
}

