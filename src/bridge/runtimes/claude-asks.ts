/**
 * Claude Code's dialogs as its screen draws them (recorded on 2.1.335), for answering them by keys (`../asks.ts`).
 *
 * The highlighted option is the row marked `❯`. A numbered option reads `N. <label>`, its label wrapping onto rows
 * indented like it and drawn in its colour (a question's description below it is indented alike but greyed). A
 * question's own answer is typed into its last option before the rule ("Type something."), whose greyed placeholder
 * reads as empty; a question taking several answers draws `[ ]` or `[✔]` before each label and a `Submit` row; several
 * questions are tabs (`☐`/`☒` each, `✔ Submit` last), and the last tab reviews every answer (`→ <answers>`). A plan's
 * last option takes feedback; a permission's `No` takes a reason once Tab is pressed on it, reading `No, <reason>`.
 * Arrows move the highlight (a permission's list stops at its ends, the trust screen's wraps), Enter picks; a digit
 * picks and confirms at once, so it is never sent, and Esc answers (denies), so it never backs out.
 */
import type { AskTable, Dialog, DialogKeys, DialogOption, ScreenGrid } from '../asks.ts'
import type { AskKind } from '../events.ts'

type Row = ScreenGrid['rows'][number]

const NUMBERED = /^(\s*)(?:[❯↑↓]\s+)?(\d+)\.\s+(.*?)\s*$/
const MARK = /^\s*❯\s/
const CHECKBOX = /^\[([ ✔])\]\s+/
const RULE = /^\s*[─━]{8,}\s*$/

const PLACEHOLDERS = ['Type something.', 'Type something']
const REASON_PLACEHOLDER = 'No, and tell Claude what to do differently'
const FEEDBACK = 'Tell Claude what to change'
const FEEDBACK_HINT = 'shift+tab to approve with this feedback'

/** The `❯` that marks an option, not the echo of a prompt, which is drawn on a background. */
const marked = (row: Row) => {
  const at = row.text.indexOf('❯')
  return at !== -1 && MARK.test(row.text) && row.styles[at].split('/')[1] === '-'
}

const styleAt = (row: Row, column: number) => row.styles[column]?.split('/')[0]

const dim = (row: Row, column: number) => row.styles[column]?.endsWith('d') === true

type Numbered = { y: number; n: number; column: number; label: string }

const numberedAt = (rows: Row[], y: number): Numbered | undefined => {
  const m = NUMBERED.exec(rows[y].text)
  if (!m) return undefined
  const label = m[3]
  return { y, n: Number(m[2]), column: m[0].trimEnd().length - label.length, label }
}

/** The numbered options around the highlighted row: consecutive numbers, whatever is drawn between them. */
const numberedAround = (rows: Row[], y: number): Numbered[] | undefined => {
  const marked = numberedAt(rows, y)
  if (!marked) return undefined
  const found = [marked]
  for (let up = y - 1, want = marked.n - 1; up >= 0 && want >= 1; up--) {
    const n = numberedAt(rows, up)
    if (!n) continue
    if (n.n !== want) break
    found.unshift(n)
    want--
  }
  for (let down = y + 1, want = marked.n + 1; down < rows.length; down++) {
    const n = numberedAt(rows, down)
    if (!n) continue
    if (n.n !== want) break
    found.push(n)
    want++
  }
  return found
}

/** A list scrolled to fit a short screen marks the options it cut with an arrow, or says how many rows are hidden. */
const clippedAt = (rows: Row[]) => rows.some((row) => /^\s*[↑↓]\s+(?:\d+\.|\d+ more lines)/.test(row.text))

/** A label and the rows it wraps onto: indented like it, in its colour. */
const fullLabel = (rows: Row[], { y, label, column }: Numbered, until: number): string => {
  const colour = styleAt(rows[y], column)
  let text = label
  for (let next = y + 1; next < until; next++) {
    const row = rows[next]
    const indent = row.text.length - row.text.trimStart().length
    if (indent !== column || !row.text.trim() || styleAt(row, indent) !== colour || /^\s*Submit\s*$/.test(row.text) || row.text.includes(FEEDBACK_HINT)) break
    text += ` ${row.text.trim()}`
  }
  return text
}

const highlightedRow = (rows: Row[]) => rows.findLastIndex(marked)

/** The tabs of a dialog of several questions: `☐`/`☒` each, then `✔ Submit`, the one shown on a background. */
const tabsOf = (rows: Row[], above: number): Dialog['tabs'] => {
  for (let y = above; y >= 0; y--) {
    const { text, styles } = rows[y]
    if (!text.includes('✔ Submit')) continue
    const marks = [...text.matchAll(/[☐☒✔]/g)].map((m) => m.index!)
    const at = marks.findIndex((x) => styles[x]?.split('/')[1] !== '-')
    return at === -1 ? undefined : { at, count: marks.length }
  }
  return undefined
}

const optionOf = (rows: Row[], option: Numbered, until: number, kind: AskKind, feedback: boolean): DialogOption => {
  const label = fullLabel(rows, option, until)
  const box = CHECKBOX.exec(label)
  if (box) {
    const rest = label.slice(box[0].length)
    const column = option.column + box[0].length
    const checked = box[1] === '✔'
    return PLACEHOLDERS.includes(rest) || dim(rows[option.y], column) ? { label: PLACEHOLDERS[0], checked, text: '' } : { label: rest, checked }
  }
  if (kind === 'permission' && label.startsWith('No, ')) return { label: 'No', text: label === REASON_PLACEHOLDER ? '' : label.slice('No, '.length) }
  if (kind === 'plan' && feedback && option.n === 3) return { label: FEEDBACK, text: label === FEEDBACK || dim(rows[option.y], option.column) ? '' : label }
  return { label }
}

/** A question's last option before its rule takes its own answer: its placeholder reads as empty. */
const withOther = (rows: Row[], options: Numbered[], read: DialogOption[]): DialogOption[] => {
  const rule = rows.findIndex((row, y) => y > options[0].y && RULE.test(row.text))
  const last = options.findLastIndex((o) => rule === -1 || o.y < rule)
  return read.map((option, i) => {
    if (i !== last || option.text !== undefined) return option
    const { y, column } = options[i]
    const placeholder = PLACEHOLDERS.includes(option.label) || dim(rows[y], column)
    return { ...option, label: PLACEHOLDERS[0], text: placeholder ? '' : option.label }
  })
}

/** A question taking several answers sends them on with a `Submit` row below its options. */
const withSubmit = (rows: Row[], options: Numbered[], read: DialogOption[], highlighted: number): { options: DialogOption[]; at?: number } => {
  const lastBox = options.findLastIndex((_, i) => read[i].checked !== undefined)
  if (lastBox === -1) return { options: read }
  for (let y = options[lastBox].y + 1; y < rows.length && !RULE.test(rows[y].text); y++) {
    if (/^\s*(?:❯\s+)?Submit\s*$/.test(rows[y].text)) {
      const submit: DialogOption = { label: 'Submit', submit: true }
      return { options: [...read.slice(0, lastBox + 1), submit, ...read.slice(lastBox + 1)], ...(y === highlighted && { at: lastBox + 1 }) }
    }
  }
  return { options: read }
}

/** The review of a dialog of several questions: each question's answers, `→ <answers>`. */
const reviewOf = (rows: Row[]): string[] | undefined => {
  const title = rows.findIndex((row) => row.text.trim() === 'Review your answers')
  if (title === -1) return undefined
  return rows.slice(title + 1).flatMap((row) => (/^\s*→ /.test(row.text) ? [row.text.trim().slice(2)] : []))
}

export const readClaudeDialog = (kind: AskKind, grid: ScreenGrid): Dialog | undefined => {
  const { rows } = grid
  const y = highlightedRow(rows)
  if (y === -1) return undefined
  const review = reviewOf(rows)
  const numbered = numberedAround(rows, y)
  const submitRow = /^\s*❯\s+Submit\s*$/.test(rows[y].text)
  const around = numbered ?? (submitRow ? numberedAround(rows, rows.findLastIndex((row, i) => i < y && NUMBERED.test(row.text))) : undefined)
  if (!around) return undefined
  const feedback = rows.some((row) => row.text.includes(FEEDBACK_HINT))
  const until = (i: number) => around[i + 1]?.y ?? rows.length
  let options = around.map((o, i) => optionOf(rows, o, until(i), kind, feedback))
  let at = around.findIndex((o) => o.y === y)
  const tabs = kind === 'question' ? tabsOf(rows, around[0].y) : undefined
  if (kind === 'question' && !review) {
    options = withOther(rows, around, options)
    const submitted = withSubmit(rows, around, options, y)
    options = submitted.options
    if (submitted.at !== undefined) at = submitted.at
    else if (at !== -1 && submitted.options.length > around.length && at > submitted.options.findIndex((o) => o.submit)) at++
  }
  if (at === -1) return undefined
  const clipped = clippedAt(rows)
  if (around[0].n !== 1 && !clipped) return undefined
  if (review) options = options.map((o) => (o.label === 'Submit answers' ? { ...o, submit: true } : o))
  return {
    options, at,
    ...(tabs && { tabs }),
    ...(review && { review }),
    ...(options.some((o) => o.checked !== undefined) && { several: true }),
    ...(clipped && { clipped: true }),
  }
}

/** The trust screen: `❯` on one of two unnumbered options. */
export const readClaudeTrust = ({ rows }: ScreenGrid): Dialog | undefined => {
  const y = highlightedRow(rows)
  if (y === -1) return undefined
  const block = (step: 1 | -1) => {
    const found: number[] = []
    for (let i = y + step; i >= 0 && i < rows.length && rows[i].text.trim() && !NUMBERED.test(rows[i].text); i += step) found.push(i)
    return found
  }
  const ys = [...block(-1).reverse(), y, ...block(1)].filter((i) => /^\s*(?:❯\s+|\s\s)\S/.test(rows[i].text) && !/enter to confirm/i.test(rows[i].text))
  const options = ys.map((i) => ({ label: rows[i].text.replace(/^\s*❯?\s*/, '').trim() }))
  return { options, at: ys.indexOf(y) }
}

const ESC = '\x1b'

const KEYS: DialogKeys = { prev: `${ESC}[A`, next: `${ESC}[B`, confirm: '\r', toggle: '\r', erase: '\x7f', amend: '\t' }

/**
 * The trust screen's option that trusts: the second where the folder is a linked worktree or a folder inside a
 * repository, in a terminal wide enough for it (47 columns on 2.1.346), the first in a narrower one, so the first says
 * nothing of where the folder is. Either one, in a repository, has Claude record trust of the repository's root, which
 * covers all of it.
 */
const TRUSTS = ['Yes, I trust this folder', 'Yes, I trust this folder and its repository']

export const claudeAsks: AskTable = {
  read: readClaudeDialog,
  keys: { permission: KEYS, question: KEYS, plan: KEYS },
  trust: { read: readClaudeTrust, labels: TRUSTS, keys: KEYS },
  labels: {
    allow: ['Yes'],
    deny: ['No'],
    auto: ['Yes, and use auto mode'],
    manual: ['Yes, manually approve edits', 'Yes, and switch to default (ask each time) for this session'],
    revise: [FEEDBACK],
  },
  reasons: true,
}
