import { ICON } from '/lib/view.js'
import { esc } from '/lib/words.js'
import type { Mark } from './model.ts'

/** A mark's icon, its lamp drawn as the page draws a worker's. */
export const iconOf = (mark: Mark): string => (mark.icon === 'lamp' ? '<span class="lamp working"></span>' : (ICON as Record<string, string>)[mark.icon] ?? '')

const classOf = (mark: Mark) => `mark-icon${mark.tone ? ` ${mark.tone}` : ''}${mark.faint ? ' faint' : ''}`

/**
 * A mark as its icon alone, its label the accessible name and the tip: a link to the tab it is about when it has one,
 * left out of the Tab order, since the same tab is one step away in the pane.
 */
export const markIconHtml = (mark: Mark, href?: string): string => {
  const tip = esc(`${mark.label}: ${mark.tip}`)
  return href
    ? `<a class="${classOf(mark)}" href="${esc(href)}" tabindex="-1" aria-label="${esc(mark.label)}" data-tip="${tip}">${iconOf(mark)}</a>`
    : `<span class="${classOf(mark)}" role="img" aria-label="${esc(mark.label)}" data-tip="${tip}">${iconOf(mark)}</span>`
}

export const MARK_CSS = `
  & .mark-icon { display: grid; place-items: center; width: 24px; height: 24px; flex: none; border-radius: var(--radius-control); color: var(--muted); }
  & a.mark-icon:hover { background: var(--hover); color: var(--ink); }
  & .mark-icon .icon { width: 15px; height: 15px; }
  & .mark-icon.bad .icon { color: var(--needs-text); }
  & .mark-icon.ok .icon { color: var(--ready-text); }
  & .mark-icon.warn .icon { color: var(--working-text); }
  & .mark-icon.faint { color: var(--faint); }`
