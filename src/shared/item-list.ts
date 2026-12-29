import { esc } from './format.ts'
import { ICON } from './icons.ts'
import { morphPanel } from './panel-kit.ts'

/**
 * A collection of documents as a list to find one in: a search box over rows of a title, a date and the first line,
 * grouped by month where the rows are dated. What a row's press opens stays the renderer's. Drawn by the page's
 * collection and shelf views; any renderer can mount it.
 */

/**
 * One row: `key` what a press on it names, `meta` what it is called besides its title (a kept item's tag and keeper, a
 * file's name), `at` its date in epoch ms, `undefined` for a row with none; `area`, what makes the row's markup the
 * place its subject's menu opens, as a renderer's `kit.menuArea` does (@since 2.188).
 */
export type ListRow = { key: string; title: string; line: string; meta: string; at: number | undefined; area?: (html: string) => string }

/** A run of rows of one month, in the order given; `month` is empty for undated rows. */
export type MonthGroup = { month: string; rows: ListRow[] }

const monthOf = (at: number | undefined) => (at === undefined ? '' : new Date(at).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }))

/** The rows cut where the month changes, in their order: a list sorted by date groups by month. */
export const byMonth = (rows: ListRow[]): MonthGroup[] =>
  rows.reduce<MonthGroup[]>((groups, row) => {
    const month = monthOf(row.at)
    const last = groups.at(-1)
    if (last?.month === month) last.rows.push(row)
    else groups.push({ month, rows: [row] })
    return groups
  }, [])

/** The rows whose title, first line and meta hold every word of `query`, any case. */
export const rowsMatching = (rows: ListRow[], query: string): ListRow[] => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return words.length ? rows.filter((row) => words.every((w) => `${row.title}\n${row.line}\n${row.meta}`.toLowerCase().includes(w))) : rows
}

/** A date written in a file's name (`2026-12-04-notes.md`), as local midnight: what a dated log was written for. */
export const dateInName = (file: string): number | undefined => {
  const found = /(?:^|\/)(\d{4})-(\d{2})-(\d{2})[^/]*$/.exec(file)
  return found ? new Date(Number(found[1]), Number(found[2]) - 1, Number(found[3])).getTime() : undefined
}

const dayOf = (at: number) => {
  const d = new Date(at)
  return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const rowHtml = (row: ListRow, open: string | undefined) => (row.area ? row.area(buttonHtml(row, open)) : buttonHtml(row, open))

const buttonHtml = (row: ListRow, open: string | undefined) =>
  `<button type="button" class="item-row${row.key === open ? ' sel' : ''}" data-row="${esc(row.key)}"${row.key === open ? ' aria-current="true"' : ''}>` +
  `<span class="t">${esc(row.title)}</span>${row.at === undefined ? '' : `<span class="at">${dayOf(row.at)}</span>`}` +
  (row.line ? `<span class="line">${esc(row.line)}</span>` : '') +
  (row.meta && row.meta !== row.title ? `<span class="meta">${esc(row.meta)}</span>` : '') +
  '</button>'

/** The rows matching `query`, by month, `open` the key of the row shown; `empty` said when none match. */
export const itemGroupsHtml = (rows: ListRow[], query: string, open: string | undefined, empty: string) => {
  const groups = byMonth(rowsMatching(rows, query))
  if (!groups.length) return `<div class="item-empty">${esc(query.trim() ? `nothing matches "${query.trim()}"` : empty)}</div>`
  return groups
    .map(({ month, rows }) => `<section class="item-group">${month ? `<h3 class="item-month">${esc(month)} <span>${rows.length}</span></h3>` : ''}${rows.map((row) => rowHtml(row, open)).join('')}</section>`)
    .join('')
}

/** The list's look, from the design's tokens: the search box stays put, the rows scroll under sticky month headings. */
export const itemListCss = `
.item-group > tower-menu-area { display: block; }
.item-list { display: flex; flex-direction: column; min-height: 0; min-width: 0; }
.item-search { flex: none; display: flex; align-items: center; gap: var(--sp-xs); margin: var(--sp-s) var(--sp-m); padding: 0 var(--sp-m); min-height: var(--control);
  border: var(--fit-hair, 1px) solid var(--line); border-radius: var(--radius-control); background: var(--panel-2); color: var(--faint); }
.item-search:focus-within { border-color: var(--accent); }
.item-search .icon { flex: none; width: var(--icon-m); height: var(--icon-m); }
.item-search input { flex: 1; min-width: 0; padding: var(--sp-xs) 0; border: none; outline: none; background: none; color: var(--ink); font: inherit; font-size: var(--fs-s); }
.item-search input::placeholder { color: var(--faint); }
.item-groups { flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: thin; scrollbar-color: var(--line) transparent; }
.item-month { position: sticky; top: 0; z-index: 1; margin: 0; padding: var(--sp-s) var(--sp-m) var(--sp-2xs); background: var(--item-list-bg, var(--panel));
  color: var(--muted); font-size: var(--fs-xs); font-weight: 700; letter-spacing: .06em; text-transform: uppercase; }
.item-month span { margin-left: var(--sp-2xs); color: var(--faint); font-weight: 400; letter-spacing: 0; font-variant-numeric: tabular-nums; }
.item-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; column-gap: var(--sp-s); align-items: baseline; width: 100%; min-height: var(--control);
  padding: var(--sp-xs) var(--sp-m); border: none; border-bottom: var(--fit-hair, 1px) solid var(--line); border-radius: 0; background: none;
  font: inherit; font-size: var(--fs-s); font-weight: 400; text-align: left; color: var(--ink); cursor: pointer; }
.item-row .t { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 700; }
.item-row .at { color: var(--faint); font: var(--fs-xs)/1.4 var(--mono); font-variant-numeric: tabular-nums; }
.item-row .line { grid-column: 1 / -1; color: var(--muted); font-size: var(--fs-xs); line-height: 1.4; overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.item-row .meta { grid-column: 1 / -1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--faint); font: var(--fs-xs)/1.4 var(--mono); }
.item-row:hover { background: var(--hover); }
.item-row.sel { background: var(--selected-fill); }
.item-row:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.item-empty { padding: var(--sp-m); color: var(--faint); font-style: italic; font-size: var(--fs-s); }
@media (pointer: coarse) { .item-row { padding-block: var(--sp-s); } .item-search { min-height: 44px; } }
`

/**
 * The list mounted in `host`: a search box labelled by `label` (the collection's name) over the rows, filtered as the
 * user types. `draw` lays out the rows anew, `open` the key of the one shown; a press on a row hands `press` its key.
 * The query lives as long as the list.
 */
export function mountItemList(host: HTMLElement, label: string, empty: string, press: (key: string) => void) {
  host.classList.add('item-list')
  host.innerHTML = `<label class="item-search">${ICON.search}<input type="search" placeholder="${esc(`Search ${label}`)}" aria-label="${esc(`Search ${label}`)}" autocomplete="off" spellcheck="false"></label><div class="item-groups"></div>`
  const input = host.querySelector<HTMLInputElement>('input')!
  const groups = host.querySelector<HTMLElement>('.item-groups')!
  let rows: ListRow[] = []
  let open: string | undefined
  const paint = () => morphPanel(groups, itemGroupsHtml(rows, input.value, open, empty))
  input.addEventListener('input', () => {
    paint()
    groups.scrollTop = 0
  })
  groups.addEventListener('click', (e) => {
    const key = (e.target as Element).closest<HTMLElement>('[data-row]')?.dataset.row
    if (key !== undefined) press(key)
  })
  return {
    draw(next: ListRow[], shown?: string) {
      rows = next
      open = shown
      paint()
    },
  }
}
