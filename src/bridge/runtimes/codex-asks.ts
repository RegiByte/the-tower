/**
 * Codex's dialogs as its TUI draws them (recorded on 0.174.0), for answering them by keys (`../asks.ts`).
 *
 * The highlighted option is the numbered row marked `›` (the echo of a prompt is marked alike, but is no numbered row
 * above a dialog's hint). A permission's options end in the key that picks each (`Yes, proceed (y)`, `No, and tell
 * Codex what to do differently (esc)`), and its second, `Yes, and don't ask again for commands that start with …`,
 * wraps onto rows indented under its label; its hint reads "Press enter to confirm or esc to cancel". A question reads
 * `Question <k>/<n> (<m> unanswered)` above its text, each option `N. <label>  <description>`, and Codex adds a last
 * one, `None of the above`, to every question. Its notes are one field per question, drawn below the options as
 * `› <notes>` (`› Add notes`, greyed, while empty): Tab opens them, and while open clears and closes them; arrows move
 * the highlight and keep them; Enter sends the highlighted option with them. Typing while they are closed does
 * nothing. Several questions are answered one after another, Enter moving to the next, and Enter on the last sends
 * them all: no review. Arrows stop at the ends; Esc answers (denies, or interrupts a question), so it never backs out.
 * A denial takes no reason. A digit or a permission's letter picks and confirms at once, so neither is sent.
 */
import type { AskTable, Dialog, DialogKeys, DialogOption, ScreenGrid } from '../asks.ts'
import type { AskKind } from '../events.ts'

type Row = ScreenGrid['rows'][number]

const NUMBERED = /^\s*(›\s+)?(\d+)\.\s+(.*?)\s*$/
const PERMISSION_HINT = /Press enter to confirm or esc to cancel/
const QUESTION_HINT = /enter to submit (?:answer|all)/
const QUESTION_TITLE = /^\s*Question (\d+)\/(\d+)\b/
const NOTES = /^\s*›\s+(?!\d+\.\s)(.*?)\s*$/
const OTHER = 'None of the above'
const PICK_KEY = /\s+\((?:[a-z]|esc)\)$/

const dim = (row: Row, column: number) => row.styles[column]?.endsWith('d') === true

type Numbered = { y: number; n: number; marked: boolean; label: string; indent: number }

/** The numbered rows just above the hint, read upwards: consecutive numbers down to 1, whatever is drawn between. */
const numberedAbove = (rows: Row[], hint: number, from: number): Numbered[] | undefined => {
  const found: Numbered[] = []
  for (let y = hint - 1; y >= from; y--) {
    const m = NUMBERED.exec(rows[y].text)
    if (!m) continue
    const n = Number(m[2])
    if (found.length && n !== found[0].n - 1) return undefined
    found.unshift({ y, n, marked: m[1] !== undefined, label: m[3], indent: rows[y].text.indexOf(m[2]) })
    if (n === 1) return found
  }
  return undefined
}

const highlighted = (options: Numbered[]): number => {
  const marked = options.filter((o) => o.marked)
  return marked.length === 1 ? options.indexOf(marked[0]) : -1
}

/** A permission's option: its label and the rows it wraps onto, indented past its number, without its pick key. */
const permissionLabel = (rows: Row[], option: Numbered, until: number): string => {
  let label = option.label
  for (let y = option.y + 1; y < until && rows[y].text.trim(); y++) {
    if (rows[y].text.length - rows[y].text.trimStart().length <= option.indent) break
    label += rows[y].text.trim()
  }
  return label.replace(PICK_KEY, '')
}

const readPermission = (rows: Row[]): Dialog | undefined => {
  const hint = rows.findLastIndex((row) => PERMISSION_HINT.test(row.text))
  if (hint === -1) return undefined
  const options = numberedAbove(rows, hint, 0)
  if (!options) return undefined
  const at = highlighted(options)
  if (at === -1) return undefined
  return { options: options.map((o, i) => ({ label: permissionLabel(rows, o, options[i + 1]?.y ?? hint) })), at }
}

/** An option's label, up to the gap before its description. */
const questionLabel = (label: string) => label.split(/ {2,}/)[0]

const readQuestion = (rows: Row[]): Dialog | undefined => {
  const hint = rows.findLastIndex((row) => QUESTION_HINT.test(row.text))
  if (hint === -1) return undefined
  const title = rows.findLastIndex((row, y) => y < hint && QUESTION_TITLE.test(row.text))
  if (title === -1) return undefined
  const numbered = numberedAbove(rows, hint, title + 1)
  if (!numbered) return undefined
  const at = highlighted(numbered)
  if (at === -1) return undefined
  const notesRow = rows.slice(numbered.at(-1)!.y + 1, hint).findLast((row) => NOTES.test(row.text))
  const open = notesRow !== undefined
  const notes = notesRow && !dim(notesRow, notesRow.text.search(/\S/) + 2) ? NOTES.exec(notesRow.text)![1] : ''
  const options = numbered.map(({ label }): DialogOption => {
    const shown = questionLabel(label)
    return shown === OTHER ? { label: OTHER, text: notes, notes: true, ...(open && { open: true }) } : { label: shown }
  })
  const [, k, n] = QUESTION_TITLE.exec(rows[title].text)!
  const tabs = Number(n) > 1 ? { tabs: { at: Number(k) - 1, count: Number(n), unreviewed: true as const } } : {}
  return { options, at, ...tabs }
}

export const readCodexDialog = (kind: AskKind, { rows }: ScreenGrid): Dialog | undefined => (kind === 'permission' ? readPermission(rows) : kind === 'question' ? readQuestion(rows) : undefined)

const ESC = '\x1b'

const ARROWS = { prev: `${ESC}[A`, next: `${ESC}[B`, confirm: '\r', toggle: '\r', erase: '\x7f' }

const QUESTION_KEYS: DialogKeys = { ...ARROWS, open: '\t', close: '\t' }

/**
 * Codex raises no plan dialog: its plan keys are never pressed. A permission's second option, which writes a rule
 * into the user's own Codex config, is left to the terminal: no answer names it.
 */
export const codexAsks: AskTable = {
  read: readCodexDialog,
  keys: { permission: ARROWS, question: QUESTION_KEYS, plan: ARROWS },
  labels: { allow: ['Yes, proceed'], deny: ['No, and tell Codex what to do differently'], auto: [], manual: [], revise: [] },
  reasons: false,
}
