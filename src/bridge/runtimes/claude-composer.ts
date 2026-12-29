/**
 * Claude Code's composer as its screen draws it (recorded on 2.1.349): the rows between the last two rules, the upper
 * one carrying the session's title at its end. A composer taller than Claude lets it grow shows its last rows, its
 * upper rule reading `↑ N more`: what scrolled out is not read. Claude numbers a session's images in the order it takes
them (`[Image #N]`), so the highest number drawn grows with each, whatever scrolled out. Claude reads a pasted image path as an attachment
 * after the keys that follow it: the path is drawn nowhere meanwhile, then `[Image #N]` at the caret, or the path as
 * text when Claude can't read it as an image (a missing file, bytes no image decoder takes). While it reads one, the
 * line under the composer that names the permission mode reads `Pasting…`. An empty composer may draw a hint in dim
 * text, such as "Press up to edit queued messages" while a prompt waits in Claude's queue; what is typed is never dim.
 */
import type { ComposerRead } from '../events.ts'
import type { ScreenGrid } from '../grid.ts'

const RULE_START = /^\s*─{3,}/
const SCROLLED = /^\s*─+ ↑ \d+ more /
const IMAGE = /\[Image #(\d+)\]/g
const PASTING = 'Pasting…'

type Row = ScreenGrid['rows'][number]

const dim = (style: string | undefined) => style?.endsWith('d') === true

/** Every character drawn on the composer's rows after its `❯` is dim: a hint over an empty composer. */
const onlyHint = (rows: Row[]) => {
  const marked = rows.map(({ text, styles }, i) => ({ text, styles, from: i === 0 ? text.indexOf('❯') + 1 : 0 }))
  const drawn = marked.flatMap(({ text, styles, from }) => [...text].map((ch, x) => ({ ch, style: styles[x] })).slice(from)).filter(({ ch }) => ch.trim() !== '')
  return drawn.length > 0 && drawn.every(({ style }) => dim(style))
}

export const readClaudeComposer: ComposerRead = ({ rows }) => {
  const below = rows.findLastIndex((row) => RULE_START.test(row.text))
  const above = rows.slice(0, below).findLastIndex((row) => RULE_START.test(row.text))
  if (above === -1) return undefined
  const composer = rows.slice(above + 1, below)
  const drawn = composer.map((row) => row.text.trim())
  const scrolled = SCROLLED.test(rows[above].text)
  if (!scrolled && !drawn[0]?.startsWith('❯')) return undefined
  const text = scrolled ? drawn.join('') : onlyHint(composer) ? '' : drawn.join('').slice(1).trimStart()
  return {
    text,
    image: Math.max(0, ...[...text.matchAll(IMAGE)].map((m) => Number(m[1]))),
    pasting: rows.slice(below + 1).some((row) => row.text.trim() === PASTING),
  }
}
