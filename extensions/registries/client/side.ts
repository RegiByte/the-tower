import type { Board } from '/lib/board.js'
import { morph } from '/lib/morph.js'
import { type Mount, type TabWords, ICON, viewLayer } from '/lib/view.js'
import { esc } from '/lib/words.js'
import { catalogsNow, checkSource, onCatalogs, syncCatalogs } from '/x/registries/catalogs.js'
import { MARK_CSS, markIconHtml } from './marks.ts'
import { HEALTH, MARKS, type GroupKey, type Part, type Placed, badKey, defaultFocus, placedAt, groupTitle, groupsOf, healthOf, needsCount, partOf, placeOf, rowsOf, sourceKey } from './model.ts'

/**
 * `registries/side`: the Extensions column beside the main pane, the rail's surface. Every extension grouped by what
 * to do with it (what needs the user, updates, what is installed, then what each source offers, then what ships with
 * the tower, folded), each row a link to its pane in `registries/home` with its mark; each source's heading a link to
 * the source's pane, marked by how the source answers; a filter by name; and Add a source. Its tab is the rail's
 * badge: how many need the user.
 */

const ID = 'registries/side'
const HOME = 'registries/home'

/** Past this many updates, the rest fold under "N more updates". */
const UPDATES_SHOWN = 5
const UPDATES_FOLD_PAST = 8

/** Past this many sources, each folds to its heading and a count. */
const SOURCES_FOLD_PAST = 6

const STYLE = `:where([data-view="${ID}"]) {
  display: flex; flex-direction: column; min-height: 0; height: 100%; font: var(--fs-l)/1.4 var(--ui); color: var(--ink);
  & .xs-head { display: flex; align-items: center; min-height: 52px; padding: 0 var(--sp-l) 0 var(--sp-xl); flex: none; }
  & .xs-head h1 { margin: 0; flex: 1; font: var(--display-weight) var(--fs-xl)/1.2 var(--display); }
  & .xs-filter { margin: 0 var(--sp-m) var(--sp-s); display: flex; align-items: center; gap: var(--sp-s); min-height: 30px; padding: 0 var(--sp-m);
    border: 1px solid var(--line); border-radius: var(--radius-control); color: var(--faint); flex: none; }
  & .xs-filter .icon { width: 14px; height: 14px; }
  & .xs-filter input { flex: 1; min-width: 0; border: 0; outline: none; background: none; color: var(--ink); font: inherit; padding: 0; }
  & .xs-filter:focus-within { border-color: var(--line-strong); box-shadow: 0 0 0 2px var(--accent); }
  & .xs-list { flex: 1; min-height: 0; overflow: auto; display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: var(--sp-l); padding: var(--sp-xs) var(--sp-m) var(--sp-xl); }
  & .xs-group { display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px; }
  & .xs-group h2 { display: flex; align-items: center; gap: var(--sp-s); min-height: 26px; margin: 0; padding: 0 var(--sp-m); font: var(--fs-m)/1 var(--ui); color: var(--faint); }
  & .xs-grow { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  & .xs-item { position: relative; display: flex; align-items: center; }
  & .xs-item > .mark-icon { position: absolute; right: 4px; }
  & .xs-row { display: flex; align-items: center; gap: var(--sp-m); width: 100%; min-height: 30px; padding: 0 34px 0 var(--sp-m); border: 0; border-radius: var(--radius-control);
    background: none; color: var(--ink); font: inherit; text-align: left; text-decoration: none; cursor: pointer; }
  & .xs-row:hover { background: var(--hover); }
  & .xs-row:focus-visible, & .xs-h:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
  & .xs-row[aria-current] { background: var(--selected-fill, var(--panel-2)); }
  & .xs-row.needs { background: color-mix(in oklab, var(--needs) 11%, transparent); }
  & .xs-row.needs[aria-current] { background: color-mix(in oklab, var(--needs) 18%, transparent); }
  & .xs-row.faint .xs-name { color: var(--faint); }
  & .xs-row.quiet { color: var(--muted); padding-right: var(--sp-m); }
  & .xs-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  & .xs-pre { width: 14px; flex: none; display: grid; place-items: center; color: var(--faint); }
  & .xs-pre .icon { width: 14px; height: 14px; }
  & .xs-caret { transition: rotate 150ms ease-out; }
  & [aria-expanded="false"] .xs-caret { rotate: -90deg; }
  @media (prefers-reduced-motion: reduce) { & .xs-caret { transition: none; } }
  & .xs-n { color: var(--muted); font-size: var(--fs-s); font-variant-numeric: tabular-nums; }
  & .xs-h { display: flex; align-items: center; gap: var(--sp-s); flex: 1; min-width: 0; min-height: 26px; margin: 0 calc(-1 * var(--sp-m)); padding: 0 var(--sp-m);
    color: inherit; font: inherit; text-decoration: none; border: 0; background: none; border-radius: var(--radius-control); cursor: pointer; text-align: left; }
  & .xs-h:hover { background: var(--hover); color: var(--muted); }
  & .xs-h[aria-current] { background: var(--selected-fill, var(--panel-2)); color: var(--ink); }
  & .xs-h .mark-icon { width: 18px; height: 18px; }
  & .xs-h .mark-icon .icon { width: 13px; height: 13px; }
  & .xs-none { padding: 0 var(--sp-m); min-height: 26px; display: flex; align-items: center; color: var(--faint); font-size: var(--fs-m); }
  & .xs-nomatch { padding: var(--sp-s) var(--sp-m); color: var(--muted); font-size: var(--fs-m); }
  & .xs-nomatch p { margin: 0 0 var(--sp-xs); overflow-wrap: anywhere; }
  & .xs-nomatch button { background: none; border: 0; padding: 0; color: var(--accent); font: inherit; cursor: pointer; }
  ${MARK_CSS}
}`

/** What the column remembers between draws: the filter, and what the viewer unfolded. */
type Folds = { builtIn: boolean; updates: boolean; sources: string[] }

/** The rail's badge, from the board alone: how many extensions need the user. */
const tabOfBoard = (board: Board): TabWords | undefined => {
  const part = partOf(board)
  if (!part) return undefined
  const n = needsCount(rowsOf(part, board.extensions, new Map()).map((r) => placeOf(part, r)))
  return n ? { text: String(n), tone: 'unseen', tip: `${n} extension${n === 1 ? '' : 's'} need${n === 1 ? 's' : ''} you` } : undefined
}

export const tab = (board: Board) => tabOfBoard(board)

export const mount: Mount = (host, ctx) => {
  const { tower, kit } = ctx
  let board = ctx.board
  let hidden = false
  let query = ''
  let folds: Folds = { builtIn: false, updates: false, sources: [] }
  void ctx.state.get('folds').then((kept) => {
    if (kept) folds = kept as Folds
    draw()
  })
  host.innerHTML = `<style>${viewLayer(STYLE)}</style><div class="xs-head"><h1>Extensions</h1><button type="button" data-check-all hidden>Check all sources</button></div>
    <label class="xs-filter">${ICON.search}<input type="search" placeholder="Filter" aria-label="Filter extensions by name"></label>
    <nav class="xs-list" aria-label="Extensions" data-list></nav>`
  const list = host.querySelector<HTMLElement>('[data-list]')!
  const input = host.querySelector<HTMLInputElement>('input')!

  const checkAll = host.querySelector<HTMLButtonElement>('[data-check-all]')!
  checkAll.addEventListener('click', async () => {
    const part = partOf(board)
    if (!part) return
    checkAll.disabled = true
    try {
      const results = await Promise.all(part.sources.map((s) => checkSource(tower, s)))
      kit.toast(results.filter(Boolean).join(' ') || 'Checked all sources.')
    } finally {
      checkAll.disabled = false
    }
  })

  const focusOf = () => {
    const at = kit.location?.()
    return at?.view === HOME ? at.args?.[0] : undefined
  }
  const href = (focus: string, tab?: string) => kit.href?.({ view: HOME, subject: 'board', args: tab ? [focus, tab] : [focus] }) ?? '#'

  const rowHtml = (p: Placed, focus: string | undefined) => {
    const mark = p.mark && MARKS[p.mark]
    const name = esc(p.row.title)
    const cls = `xs-row${p.group === 'needs' ? ' needs' : ''}${mark && 'faint' in mark ? ' faint' : ''}`
    const link = `<a class="${cls}" href="${esc(href(p.key))}" data-tip="${name}" aria-label="${name}"${mark ? ` aria-description="${esc(mark.label)}"` : ''}${p.key === focus ? ' aria-current="page"' : ''}><span class="xs-name">${name}</span></a>`
    return `<div class="xs-item">${link}${mark ? markIconHtml(mark, 'tab' in mark ? href(p.key, mark.tab) : undefined) : ''}</div>`
  }

  const foldButton = (fold: string, open: boolean, label: string, count?: number) =>
    `<button type="button" class="xs-row quiet" data-fold="${esc(fold)}" aria-expanded="${open}"><span class="xs-pre xs-caret">${ICON.caret}</span><span class="xs-name">${esc(label)}</span>${count === undefined ? '' : `<span class="xs-n">${count}</span>`}</button>`

  const sourceGroup = (part: Part, group: GroupKey, rows: Placed[], focus: string | undefined, folded: boolean) => {
    const source = part.sources.find((s) => `source:${s.key}` === group)!
    const catalog = catalogsNow().get(source.key)
    const health = healthOf(source, catalog)
    const mark = health && markIconHtml(HEALTH[health])
    const title = esc(source.name)
    const open = !folded || folds.sources.includes(source.key)
    const heading = `<h2><a class="xs-h" href="${esc(href(sourceKey(source.key)))}" data-tip="${esc(source.url)}"${focus === sourceKey(source.key) ? ' aria-current="page"' : ''}><span class="xs-grow">${title}</span>${mark ?? ''}</a>${
      folded ? `<button type="button" class="xs-h" style="flex: none" data-fold="source:${esc(source.key)}" aria-expanded="${open}" aria-label="${esc(`${source.name}: ${rows.length} on offer`)}"><span class="xs-n">${rows.length}</span><span class="xs-pre xs-caret">${ICON.caret}</span></button>` : ''
    }</h2>`
    const none = !rows.length && !query ? `<div class="xs-none">${catalog?.t === 'reading' ? 'Reading what it offers\u2026' : health === 'cleared' ? 'Not read since it was cleared' : source.checkedAt === undefined ? 'Not read yet' : catalog?.t === 'failed' ? 'Couldn\u2019t read what it offers' : 'Offers no extensions'}</div>` : ''
    if (!rows.length && query) return ''
    return `<div class="xs-group">${heading}${open ? rows.map((p) => rowHtml(p, focus)).join('') + none : ''}</div>`
  }

  const draw = () => {
    if (hidden) return
    const part = partOf(board)
    checkAll.hidden = !part?.sources.length
    if (!part) return morph(list, '<div class="xs-none">Registries isn\u2019t running.</div>')
    const placed = rowsOf(part, board.extensions, catalogsNow()).map((r) => placeOf(part, r))
    const named = focusOf() ?? (kit.location?.()?.view === HOME ? defaultFocus(part, placed) : undefined)
    const focus = (named !== undefined && placedAt(placed, named)?.key) || named
    const groups = groupsOf(part, placed, query)
    const foldSources = part.sources.length > SOURCES_FOLD_PAST
    const groupHtml = ({ group, rows }: { group: GroupKey; rows: Placed[] }) => {
        if (group.startsWith('source:')) return sourceGroup(part, group, rows, focus, foldSources)
        if (!rows.length) return ''
        const title = esc(groupTitle(group, part.sources))
        if (group === 'builtIn') {
          const open = folds.builtIn || !!query || rows.some((p) => p.key === focus)
          return `<div class="xs-group">${foldButton('builtIn', open, 'Built in', rows.length)}${open ? rows.map((p) => rowHtml(p, focus)).join('') : ''}</div>`
        }
        if (group === 'updates' && rows.length > UPDATES_FOLD_PAST && !query) {
          const open = folds.updates || rows.slice(UPDATES_SHOWN).some((p) => p.key === focus)
          const shown = open ? rows : rows.slice(0, UPDATES_SHOWN)
          return `<div class="xs-group"><h2><span class="xs-grow">${title}</span></h2>${shown.map((p) => rowHtml(p, focus)).join('')}${foldButton('updates', open, open ? 'Fewer updates' : `${rows.length - UPDATES_SHOWN} more updates`)}</div>`
        }
        return `<div class="xs-group"><h2><span class="xs-grow">${title}</span></h2>${rows.map((p) => rowHtml(p, focus)).join('')}</div>`
    }
    const nomatch = query && !groups.some((g) => g.rows.length) ? `<div class="xs-nomatch"><p>No extension is called \u201c${esc(query)}\u201d.</p><button type="button" data-clear>Clear the filter</button></div>` : ''
    const add = query ? '' : `<div class="xs-group"><a class="xs-row quiet" href="${esc(href('add'))}"${focus === 'add' ? ' aria-current="page"' : ''}><span class="xs-pre">${ICON.plus}</span><span class="xs-name">Add a source</span></a></div>`
    const main = groups.filter((g) => g.group !== 'builtIn').map(groupHtml).join('')
    const bad = query
      ? ''
      : part.invalid
          .map((b, i) => `<div class="xs-group"><h2><a class="xs-h" href="${esc(href(badKey(i)))}" data-tip="${esc(b.url)}"${focus === badKey(i) ? ' aria-current="page"' : ''}><span class="xs-grow">${esc(b.url)}</span>${markIconHtml(HEALTH.invalid)}</a></h2></div>`)
          .join('')
    morph(list, `${main}${bad}${nomatch}${add}${groupHtml(groups.find((g) => g.group === 'builtIn')!)}`)
  }

  const retab = () => host.dispatchEvent(new CustomEvent('tab', { bubbles: true }))
  const keep = (next: Folds) => {
    folds = next
    ctx.state.set('folds', folds)
    draw()
  }
  host.addEventListener('click', (e) => {
    const target = e.target as Element
    if (target.closest('[data-clear]')) {
      query = input.value = ''
      input.focus()
      return draw()
    }
    const fold = target.closest<HTMLElement>('[data-fold]')?.dataset.fold
    if (!fold) return
    if (fold === 'builtIn') return keep({ ...folds, builtIn: !folds.builtIn })
    if (fold === 'updates') return keep({ ...folds, updates: !folds.updates })
    const key = fold.slice('source:'.length)
    keep({ ...folds, sources: folds.sources.includes(key) ? folds.sources.filter((k) => k !== key) : [...folds.sources, key] })
  })
  input.addEventListener('input', () => {
    query = input.value
    draw()
  })

  const sync = () => {
    const part = partOf(board)
    if (part) syncCatalogs(tower, part)
  }
  const unheard = onCatalogs(draw)
  sync()
  draw()
  return {
    update(next) {
      board = next
      sync()
      draw()
      retab()
    },
    visible(on) {
      hidden = !on
      draw()
    },
    tab: () => tabOfBoard(board),
    close: unheard,
  }
}

