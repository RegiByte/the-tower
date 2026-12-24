/**
 * Codex's log lines told from their bytes: which output line the facts of a started session need, found without
 * parsing the rest, which is most of a log's bytes.
 */
import { STATE } from './codex.ts'

/** A text as a log's line holds it: the host writes output as JSON. */
const asLogged = (text: string) => Buffer.from(JSON.stringify(text).slice(1, -1))

const STATE_BYTES = asLogged(STATE)

const ESC_BYTES = asLogged('\x1b')
const OUTPUT_PREFIX = Buffer.from('"o","')

/** What follows ESC as a state escape opens, `] 7501 ; state=`. */
const OPENING = STATE.slice(1)

/** The most of a state escape a line can end inside, ESC on, as logged: `state=<state>:app=codex:kind=<kind>` fits. */
const CUT_BYTES = 80

/** What a state escape holds up to its terminator, ESC left out, which neither BEL nor ST is made of. */
const UNCLOSED = /^[\]\w;=:]*$/

/** Whether an output line says Codex's state: its work failed, or a dialog closed. */
export const statedLine = (line: Buffer): boolean => line.includes(STATE_BYTES)

/** Where the output of a line (`[t,"o","…"]`) starts. */
const dataStart = (line: Buffer) => line.indexOf(OUTPUT_PREFIX) + OUTPUT_PREFIX.length

/**
 * Where a line's output ends inside a state escape, at its ESC: the escape is open (the line could hold its opening
 * cut short, or an opening with no terminator yet) and no longer than any Codex writes.
 */
const cutAt = (line: Buffer): number | undefined => {
  const end = line.length - 2
  if (line[end] !== 0x22 || line[end + 1] !== 0x5d) return undefined
  const start = Math.max(0, end - CUT_BYTES)
  const cut = line.subarray(start, end).lastIndexOf(ESC_BYTES)
  if (cut === -1) return undefined
  const at = start + cut
  const after = at + ESC_BYTES.length
  if (after < end && line[after] !== OPENING.charCodeAt(0)) return undefined
  const rest = line.toString('latin1', after, end)
  const open = OPENING.startsWith(rest) || (rest.startsWith(OPENING) && UNCLOSED.test(rest))
  return open && at >= dataStart(line) ? at : undefined
}

/** An output line as a started session's facts read it: whether it says Codex's state, and its output as read, when it differs. */
export type StatedLine = { said: boolean; output?: (data: string) => string }

/**
 * Codex's output lines read in turn, each escape whole though the terminal's reads cut it across two lines: a line
 * whose output ends inside one gives that end to the next output line, which reads it first.
 */
export const statedLines = (carry: { escape: string }) => (line: Buffer): StatedLine => {
  const from = carry.escape
  const cut = cutAt(line)
  carry.escape = cut === undefined ? '' : JSON.parse(`"${line.toString('latin1', cut, line.length - 2)}"`)
  if (!from && cut === undefined) return { said: statedLine(line) }
  const kept = carry.escape.length
  const said = statedLine(line) || (from !== '' && Buffer.concat([asLogged(from), line.subarray(dataStart(line))]).includes(STATE_BYTES))
  return { said, output: (data) => from + data.slice(0, data.length - kept) }
}
