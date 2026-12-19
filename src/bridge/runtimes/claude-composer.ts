/**
 * Claude Code's composer as its screen draws it (recorded on 2.1.349): the rows between the last two rules, the upper
 * one carrying the session's title at its end. A composer taller than Claude lets it grow shows its last rows, its
 * upper rule reading `↑ N more`: what scrolled out is not read. Claude numbers a session's images in the order it takes
them (`[Image #N]`), so the highest number drawn grows with each, whatever scrolled out. Claude reads a pasted image path as an attachment
 * after the keys that follow it: the path is drawn nowhere meanwhile, then `[Image #N]` at the caret, or the path as
 * text when Claude can't read it as an image (a missing file, bytes no image decoder takes).
 */
import type { ComposerRead } from '../events.ts'

const RULE_START = /^\s*─{3,}/
const SCROLLED = /^\s*─+ ↑ \d+ more /
const IMAGE = /\[Image #(\d+)\]/g

export const readClaudeComposer: ComposerRead = ({ rows }) => {
  const below = rows.findLastIndex((row) => RULE_START.test(row.text))
  const above = rows.slice(0, below).findLastIndex((row) => RULE_START.test(row.text))
  if (above === -1) return undefined
  const drawn = rows.slice(above + 1, below).map((row) => row.text.trim())
  const scrolled = SCROLLED.test(rows[above].text)
  if (!scrolled && !drawn[0]?.startsWith('❯')) return undefined
  const text = scrolled ? drawn.join('') : drawn.join('').slice(1).trimStart()
  return { text, image: Math.max(0, ...[...text.matchAll(IMAGE)].map((m) => Number(m[1]))) }
}
