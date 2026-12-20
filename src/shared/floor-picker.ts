import type { Floor } from '../bridge/board.ts'
import { esc } from './format.ts'
import { ICON } from './icons.ts'
import { mountItemList, type ListRow } from './item-list.ts'

/**
 * Picking a floor where there may be many: a row naming the floor chosen, and a sheet with a searchable list of floors
 * to choose another from. Any renderer can draw the row and open the sheet; what a pick does, and the sheet's place in
 * the renderer's history, stay the renderer's.
 */

/** How many of a floor's workers are on duty. */
const onDuty = (f: Floor) => f.cards.filter((c) => c.onDuty).length

/** Floors as rows of the list: the ones with workers on duty first, each saying how many, every run in the board's order. */
export const floorRows = (floors: Floor[]): ListRow[] =>
  [...floors.filter((f) => onDuty(f)), ...floors.filter((f) => !onDuty(f))].map((f) => ({ key: f.id, title: f.name, line: onDuty(f) ? `${onDuty(f)} on duty` : '', meta: '', at: undefined }))

/** The row standing for every floor, keyed empty, for a list that filters by floor. */
export const allFloorsRow: ListRow = { key: '', title: 'All floors', line: '', meta: '', at: undefined }

/**
 * The row naming the floor chosen, `none` said while none is ("All floors" for a filter, "Pick a floor" for a choice
 * still to make). A press on it (`[data-floor-pick]`) is the renderer's to open the sheet with.
 */
export const floorPickHtml = (f: Floor | undefined, none: string) =>
  `<button type="button" class="floor-pick${f ? '' : ' none'}" data-floor-pick aria-haspopup="dialog"${f?.color ? ` style="--p:${esc(f.color)}"` : ''}>` +
  `<span class="lbl">Floor</span><span class="name">${esc(f ? f.name : none)}</span>${ICON.caret}</button>`

/** The row's look, from the design's tokens: a full-width control, the floor's colour beside its name. */
export const floorPickCss = `
.floor-pick { display: flex; align-items: center; gap: var(--sp-s); width: 100%; min-height: var(--control); padding: 0 var(--sp-m);
  border: var(--fit-hair, 1px) solid var(--line); border-radius: var(--radius-control); background: var(--panel-2); color: var(--ink); font: inherit; text-align: left; cursor: pointer; }
.floor-pick .lbl { flex: none; color: var(--muted); font-size: var(--fs-xs); font-weight: var(--label-weight); letter-spacing: var(--label-tracking); text-transform: var(--label-case); }
.floor-pick .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 700; }
.floor-pick .name::before { content: ''; display: inline-block; width: .6em; height: .6em; margin-right: var(--sp-xs); border-radius: 50%; background: var(--p, var(--faint)); vertical-align: .05em; }
.floor-pick.none .name { color: var(--muted); font-weight: 400; }
.floor-pick.none .name::before { display: none; }
.floor-pick .icon { flex: none; width: var(--icon-m); height: var(--icon-m); color: var(--muted); }
.floor-pick:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
@media (pointer: coarse) { .floor-pick { min-height: 44px; } }
`

/**
 * The sheet floors are picked in: a `<tower-drawer>` appended to `host` (the renderer has defined it, importing
 * `/lib-ui/drawer.js`), holding a search box over the floors' rows (`mountItemList`). Appended inside another open
 * drawer, it stacks over it. `show` opens it on `rows` with the search cleared, `chosen` marked; a press on a row hands
 * `pick` its key. It closes when the renderer sets `drawer.open`, or the viewer dismisses it (its `closed`).
 */
export function floorSheet(host: HTMLElement, pick: (key: string) => void) {
  const drawer = document.createElement('tower-drawer') as HTMLElement & { open: boolean; body: HTMLElement }
  drawer.dataset.owned = 'children'
  drawer.className = 'floor-sheet'
  drawer.setAttribute('label', 'Floor')
  host.append(drawer)
  const list = mountItemList(drawer.body, 'floors', 'no floor', pick)
  const search = drawer.body.querySelector<HTMLInputElement>('input')!
  return {
    drawer,
    show(rows: ListRow[], chosen: string | undefined) {
      search.value = ''
      list.draw(rows, chosen)
      drawer.open = true
    },
  }
}
