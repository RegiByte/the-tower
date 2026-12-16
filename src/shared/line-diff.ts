/**
 * A line diff of two texts: the lines both keep, the lines only the first has (removed) and the lines only the second
 * has (added), in reading order, a removed line before the added one that takes its place. What a permission writes
 * (`Writes`) reads as one, an edit's old text against its new, a write's text as all added, and is drawn alike by
 * every renderer (`writesHtml`, `writesCss`).
 */
import type { Writes } from '../bridge/asks.ts'
import { esc } from './format.ts'

/** A line of a diff: the same in both texts, or in one alone. */
export type DiffLine = { t: 'same' | 'removed' | 'added'; text: string }

/** A text's lines; a final newline ends the last line rather than starting an empty one. */
export const linesOf = (text: string): string[] => (text === '' ? [] : text.replace(/\n$/, '').split('\n'))

/**
 * The lines from `before` to `after`, through their longest common subsequence of lines, past the lines both start
 * and end with.
 */
export const lineDiff = (before: string, after: string): DiffLine[] => {
  const a = linesOf(before)
  const b = linesOf(after)
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let end = 0
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++
  const x = a.slice(start, a.length - end)
  const y = b.slice(start, b.length - end)
  const common = Array.from({ length: x.length + 1 }, () => new Array<number>(y.length + 1).fill(0))
  for (let i = x.length - 1; i >= 0; i--)
    for (let j = y.length - 1; j >= 0; j--) common[i][j] = x[i] === y[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1])
  const middle: DiffLine[] = []
  let i = 0
  let j = 0
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) middle.push({ t: 'same', text: x[i++] }), j++
    else if (j === y.length || (i < x.length && common[i + 1][j] >= common[i][j + 1])) middle.push({ t: 'removed', text: x[i++] })
    else middle.push({ t: 'added', text: y[j++] })
  }
  const same = (lines: string[]) => lines.map((text): DiffLine => ({ t: 'same', text }))
  return [...same(a.slice(0, start)), ...middle, ...same(a.slice(a.length - end))]
}

/** What a permission writes as diff lines: each edit's in the order given, or a write's text all added. */
export const writesDiff = (writes: Writes): DiffLine[][] =>
  'text' in writes ? [linesOf(writes.text).map((text): DiffLine => ({ t: 'added', text }))] : writes.edits.map((edit) => lineDiff(edit.old, edit.new))

/** The lines of what a permission writes shown until it is opened whole. */
export const CLIPPED_LINES = 12

/**
 * What a permission writes, as a diff under its path: each replacement after the first set off by a gap; past
 * `CLIPPED_LINES` lines only those, unless `whole`, with a button (`data-whole`) the renderer wires to open or clip it.
 * Long lines wrap; a line that can't scrolls inside the code alone.
 */
export const writesHtml = (writes: Writes, whole: boolean): string => {
  const rows = writesDiff(writes).flatMap((lines, i) => [...(i ? [{ t: 'gap' } as const] : []), ...lines])
  const shown = whole ? rows : rows.slice(0, CLIPPED_LINES)
  const row = (r: DiffLine | { t: 'gap' }) =>
    r.t === 'gap' ? '<span class="gap">⋯</span>' : r.t === 'added' ? `<ins>${esc(r.text)}</ins>` : r.t === 'removed' ? `<del>${esc(r.text)}</del>` : `<span>${esc(r.text)}</span>`
  const toggle =
    rows.length > CLIPPED_LINES ? `<button type="button" class="toggle" data-whole aria-expanded="${whole}">${whole ? 'Show less' : `Show all ${rows.length} lines`}</button>` : ''
  return `<figure class="writes"><figcaption>${esc(writes.path)}</figcaption><div class="code">${shown.map(row).join('')}</div>${toggle}</figure>`
}

/** The look of `writesHtml`, from the design's tokens. */
export const writesCss = `
.writes { margin: 0; display: grid; border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--panel); overflow: hidden; }
.writes figcaption { padding: var(--sp-s) var(--sp-l); border-bottom: 1px solid var(--line); color: var(--muted); font: var(--fs-s)/1.45 var(--mono); overflow-wrap: anywhere; }
.writes .code { padding: var(--sp-s) 0; overflow-x: auto; font: var(--fs-s)/1.45 var(--mono); font-variant-ligatures: none; }
.writes .code > * { display: block; min-height: 1.45em; padding: 0 var(--sp-l) 0 calc(var(--sp-l) + 1.5ch); text-indent: -1.5ch; white-space: pre-wrap; overflow-wrap: anywhere; text-decoration: none; color: var(--ink); }
.writes .code > *::before { content: ' '; display: inline-block; width: 1.5ch; text-indent: 0; color: var(--muted); }
.writes .code > ins { background: var(--added-wash); }
.writes .code > ins::before { content: '+'; }
.writes .code > del { background: var(--removed-wash); }
.writes .code > del::before { content: '-'; }
.writes .code > .gap { color: var(--muted); }
.writes .code > .gap::before { content: none; }
.writes .toggle { min-height: 44px; padding: 0 var(--sp-l); border: 0; border-top: 1px solid var(--line); text-align: left; background: none; color: var(--ink); font: inherit; font-weight: 700; cursor: pointer; }
`
