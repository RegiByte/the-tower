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
 *
 * A queued question (`request_user_input_async`) is a line under the composer, `? <n> question(s)`, until Shift+Left
 * opens it, and Shift+Right puts it back. Open, it draws its suggested answers as numbered rows and, last, `Other`,
 * which typing on it replaces with the text, above a hint of keys: `enter submit`, `skip`, and where Shift+Right goes,
 * `main prompt` from the first queued and `prev question` from any later one. Each is sent on its own, the next shown.
 *
 * A denial takes no reason. A digit or a permission's letter picks and confirms at once, so neither is sent.
 */
import type { AskTable, Dialog, DialogAbout, DialogKeys, DialogOption, ScreenGrid } from '../asks.ts'
import type { AskKind } from '../events.ts'

type Row = ScreenGrid['rows'][number]

const NUMBERED = /^\s*(›\s+)?(\d+)\.\s+(.*?)\s*$/
const PERMISSION_HINT = /Press enter to confirm or esc to cancel/
const QUESTION_HINT = /enter to submit (?:answer|all)/
const QUESTION_TITLE = /^\s*Question (\d+)\/(\d+)\b/
const NOTES = /^\s*›\s+(?!\d+\.\s)(.*?)\s*$/
const OTHER = 'None of the above'
const PICK_KEY = /\s+\((?:[a-z]|esc)\)$/
const COMMAND = /^\s*\$ /
const TITLE = /^\s*Would you like to .*\?\s*$/
const RUN_TITLE = /Would you like to run the following command\?/
const EDITS_TITLE = /Would you like to make the following edits\?/
const DESTINATION = /^\s*Destination:(?: (.*))?$/
const CUT = /^\[…\s*\d+ lines?\] ⌃a view all$/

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

/**
 * The files an edits dialog names, a `Destination:` row each, in its patch's order (on 0.179.0): a path too long for
 * its row wraps onto the rows below, from the row under the label when the label's own row can't hold it, at a space
 * (which it drops) or inside a word, and is read with a line break where each of its rows ends. A list too tall for the screen ends `[… N lines] ⌃a view all` (`cut`). Anything else among them, or
 * no file, reads as what the dialog draws.
 */
const editsBelow = (rows: Row[], title: number, options: number): DialogAbout | undefined => {
  const drawn = rows.slice(title + 1, options).map((row) => row.text)
  const first = drawn.findIndex((text) => DESTINATION.test(text))
  if (first === -1) return undefined
  const lines = drawn.slice(first)
  while (lines.length && !lines.at(-1)!.trim()) lines.pop()
  const cut = CUT.test(lines.at(-1)?.trim() ?? '')
  if (cut) lines.pop()
  const files: string[] = []
  for (const text of lines) {
    const destination = DESTINATION.exec(text)
    if (destination) files.push((destination[1] ?? '').trimEnd())
    else if (text.trim() && files.length) files[files.length - 1] = files.at(-1) ? `${files.at(-1)}\n${text.trim()}` : text.trim()
    else return undefined
  }
  return files.every(Boolean) ? { t: 'edits', files, ...(cut && { cut: true as const }) } : undefined
}

/**
 * What a permission's dialog asks about, from its title (`Would you like to … ?`, the first: a command can draw
 * another) down to its options. To run a command:
 * its lines from the first `$ ` row below the title, blank lines among them, marked cut where Codex draws a tall one's
 * first lines and `[… N lines] ⌃a view all` (N is not the lines left out: 68 for 33 on 0.178.0). Anything else, or a
 * command with no `$ ` row: what the dialog draws. To make edits: the files it names (`editsBelow`).
 */
const aboutAbove = (rows: Row[], options: number): DialogAbout => {
  const title = rows.findIndex((row, y) => y < options && TITLE.test(row.text))
  const drawn = rows.slice(title + 1, options).map((row) => row.text.trim())
  const shows = () => ({ t: 'other' as const, shows: [title === -1 ? '' : rows[title].text.trim(), ...drawn.filter(Boolean)].filter(Boolean).join(' ') })
  if (title !== -1 && EDITS_TITLE.test(rows[title].text)) return editsBelow(rows, title, options) ?? shows()
  if (title === -1 || !RUN_TITLE.test(rows[title].text)) return shows()
  const from = rows.findIndex((row, y) => y > title && y < options && COMMAND.test(row.text))
  if (from === -1) return shows()
  const lines = rows.slice(from, options).map((row) => row.text.trim())
  while (lines.length && !lines.at(-1)) lines.pop()
  const cut = CUT.test(lines.at(-1) ?? '')
  if (cut) lines.pop()
  return { t: 'command', command: lines.join('\n').replace(COMMAND, ''), ...(cut && { cut: true as const }) }
}

const readPermission = (rows: Row[]): Dialog | undefined => {
  const hint = rows.findLastIndex((row) => PERMISSION_HINT.test(row.text))
  if (hint === -1) return undefined
  const options = numberedAbove(rows, hint, 0)
  if (!options) return undefined
  const at = highlighted(options)
  if (at === -1) return undefined
  return { options: options.map((o, i) => ({ label: permissionLabel(rows, o, options[i + 1]?.y ?? hint) })), at, about: aboutAbove(rows, options[0].y) }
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

const QUEUE_LINE = /^\s*\?\s+\d+ questions?\b/
const QUEUED_HINT = /\bsubmit\b.*\bskip\b/
/** What is drawn right above a queued question's text: the queue's title, or its place among several. */
const QUEUE_ABOVE = /^(?:• .*|\d+ of \d+)$/
const QUEUED_OTHER = /^Other(?: \(write an answer\))?$/

/** The first queued question, open: a later one, or options scrolled out of view, is left to the terminal. */
const readQueued = (rows: Row[]): Dialog | undefined => {
  const hint = rows.findLastIndex((row) => QUEUED_HINT.test(row.text))
  if (hint === -1) return rows.some((row) => QUEUE_LINE.test(row.text)) ? { options: [], at: 0, closed: true } : undefined
  if (!rows.slice(hint).some((row) => row.text.includes('main prompt'))) return undefined
  const numbered = numberedAbove(rows, hint, 0)
  if (!numbered) return undefined
  const at = highlighted(numbered)
  if (at === -1) return undefined
  const texts = numbered.map((o, i) => {
    const end = numbered[i + 1]?.y ?? hint
    const wrapped = rows.slice(o.y + 1, end).map((row) => row.text.trim()).filter(Boolean)
    return [o.label, ...wrapped].join(' ')
  })
  const above = rows.slice(0, numbered[0].y).map((row) => row.text.trim())
  const asked = above.slice(0, above.findLastIndex(Boolean) + 1)
  const question = asked.slice(asked.findLastIndex((text) => !text || QUEUE_ABOVE.test(text)) + 1).join(' ')
  if (!question) return undefined
  const own = numbered.at(-1)!
  const placeholder = QUEUED_OTHER.test(texts.at(-1)!) && (!own.marked || dim(rows[own.y], rows[own.y].text.indexOf(own.label)))
  return { options: [...texts.slice(0, -1).map((label) => ({ label })), { label: 'Other', text: placeholder ? '' : texts.at(-1)!, open: true }], at, question }
}

export const readCodexDialog = (kind: AskKind, { rows }: ScreenGrid): Dialog | undefined => (kind === 'permission' ? readPermission(rows) : kind === 'question' ? (readQuestion(rows) ?? readQueued(rows)) : undefined)

const ESC = '\x1b'

const ARROWS = { prev: `${ESC}[A`, next: `${ESC}[B`, confirm: '\r', toggle: '\r', erase: '\x7f' }

const QUESTION_KEYS: DialogKeys = { ...ARROWS, open: '\t', close: '\t', show: `${ESC}[1;2D`, hide: `${ESC}[1;2C` }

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
