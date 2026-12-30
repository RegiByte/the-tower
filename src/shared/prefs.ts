/**
 * A viewer's appearance: one record per browser, kept by tower.js (`tower.prefs`) for every page of theirs and
 * applied on each page's root before it paints. Each field's empty value follows the default: the system's scheme,
 * motion and contrast, the shipped face. A font is any face installed on the viewer's computer, by name, and falls
 * back to the shipped face (`type` of design.ts) for any character it lacks or when it isn't installed.
 *
 *   scheme     '' | 'light' | 'dark'      `data-scheme` on the root
 *   ui         a face's name, or ''       the `--ui` stack starts with it
 *   display    a face's name, or ''       the `--display` stack starts with it
 *   mono       a face's name, or ''       the `--mono` stack starts with it; terminals draw in it
 *   termSize   px                         a terminal's font when its viewer drives it, and the most a watched one grows to
 *   motion     '' | 'reduce' | 'full'     `data-motion` on the root: reduce or full override the system's setting
 *   contrast   '' | 'more'                `data-contrast` on the root: more strengthens muted text and lines
 *   waits      '' | 'flash'               `data-waits` on the root: flash makes what waits on the viewer flash, and points
 *                                         to one scrolled out of sight (the tower page's sidebar and skyline, Tower 3D's lamps)
 *   scale      % of the browser's text    `--scale` on the root: every size of text the type scale draws (design.ts `size`)
 *   hints      '' | 'lines' | 'hide'      `data-hints` on the root: where a menu shows what each item does or is about.
 *                                         '' beside the menu, for the item highlighted, where a pointer can hover (a
 *                                         touch screen and a sheet draw lines); lines under each item; hide nowhere.
 *                                         A screen reader reads it whichever (`hints` @since 2.%NEXT:tower%)
 */
import type { SchemeChoice } from './shelf-page.ts'

export type Motion = '' | 'reduce' | 'full'
export type Contrast = '' | 'more'
export type Waits = '' | 'flash'
export type Hints = '' | 'lines' | 'hide'

export type Prefs = {
  scheme: SchemeChoice
  ui: string
  display: string
  mono: string
  termSize: number
  motion: Motion
  contrast: Contrast
  waits: Waits
  scale: number
  hints: Hints
}

export const PREFS_DEFAULT: Prefs = { scheme: '', ui: '', display: '', mono: '', termSize: 13, motion: '', contrast: '', waits: '', scale: 100, hints: '' }

/** The values each choice may take. tower.js keeps a record to them as it takes one in, from storage, a frame or `set`. */
export const PREF_CHOICES = { scheme: ['', 'light', 'dark'], motion: ['', 'reduce', 'full'], contrast: ['', 'more'], waits: ['', 'flash'], scale: [90, 100, 125, 150], hints: ['', 'lines', 'hide'] }

/** The range of `termSize` a viewer may pick, in px. */
export const TERM_SIZES = { min: 9, max: 24 }

/** Font families CSS names by keyword: a name the viewer gives as one stays unquoted. */
export const GENERIC_FACES = ['serif', 'sans-serif', 'monospace', 'cursive', 'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded']

/** A face's name as a CSS font family. tower.js writes the stacks with the same rule. */
export const faceFamily = (name: string) => (GENERIC_FACES.includes(name) ? name : `"${name.replace(/["\\]/g, '\\$&')}"`)

/** Whether the page moves less: as the viewer set it on the root (`data-motion`), or else as the system does. */
export const reducedMotion = (): boolean => {
  const motion = document.documentElement.dataset.motion
  return motion ? motion === 'reduce' : matchMedia('(prefers-reduced-motion: reduce)').matches
}
