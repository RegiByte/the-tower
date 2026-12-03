/**
 * opencode's dialogs as its TUI draws them (recorded on 2.2.5), for answering them by keys (`../asks.ts`).
 *
 * Nothing marks the highlighted option in text: it is told only by colour, from the user's theme. So it is read as the
 * odd one out: a permission's buttons (`Allow once`, `Always allow`, `Reject`, one row) are drawn on the row's
 * background but the highlighted one, on the theme's accent; a question's numbered options (`N. <label>`) in one
 * colour but the highlighted one's. A question's last option takes its own answer ("Type your own answer" until
 * typed), edited only while open: typing opens it, and on a question taking several answers, which draws `[ ]` or
 * `[✓]` before each label, so does Enter while it is unchecked, both checking it (Enter on it checked unchecks it,
 * leaving it closed). An arrow off it and back closes it, its check put back
 * when it holds what it held when opened; erasing does nothing while it is closed. The hint below the options names
 * what Enter does, and reads `esc close` while the own answer is open. Several
 * questions are tabs, their titles in a row ending in `Submit`, the one shown in bold; Tab moves to the next, and the
 * `Submit` tab reviews each question's answers as `<title>: <answers>`. Arrows move the highlight (left and right for
 * buttons, wrapping), Enter picks, toggles, or sends; Esc answers (rejects), so it never backs out. A reject takes no
 * reason.
 */
import type { AskTable, Dialog, DialogKeys, DialogOption, ScreenGrid } from '../asks.ts'
import type { AskKind } from '../events.ts'

type Row = ScreenGrid['rows'][number]

const BUTTONS = ['Allow once', 'Always allow', 'Reject']
const OTHER = 'Type your own answer'
const NUMBERED = /^\s*┃\s+(\d+)\.\s+(?:\[([ ✓])\]\s+)?(.*?)\s*$/
const HINT = /enter (?:submit|confirm|toggle|edit|done)/

const fg = (style: string | undefined) => style?.split('/')[0]
const bg = (style: string | undefined) => style?.split('/')[1]

/** The index of the one value unlike the others, when exactly one is. */
const oddOne = (values: (string | undefined)[]): number => {
  const counts = new Map<string | undefined, number>()
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1)
  const odd = values.filter((v) => counts.get(v) === 1)
  return values.length > 1 && odd.length === 1 && counts.size === 2 ? values.indexOf(odd[0]) : -1
}

/** A permission's buttons: the one on a background unlike the others' is highlighted. */
const readButtons = (rows: Row[]): Dialog | undefined => {
  const y = rows.findLastIndex((row) => BUTTONS.every((label) => row.text.includes(label)))
  if (y === -1) return undefined
  const row = rows[y]
  const at = oddOne(BUTTONS.map((label) => bg(row.styles[row.text.indexOf(label)])))
  return at === -1 ? undefined : { options: BUTTONS.map((label) => ({ label })), at }
}

/** The tabs of several questions: titles two spaces apart ending in `Submit`, the one shown in bold. */
const tabsOf = (rows: Row[], from: number, to: number): Dialog['tabs'] => {
  for (let y = from; y < to; y++) {
    const { text, styles } = rows[y]
    if (!/\sSubmit\s*$/.test(text)) continue
    const starts = [...text.matchAll(/(?<=┃\s+|\S {2,})\S/g)].map((m) => m.index!)
    const at = starts.findIndex((x) => styles[x]?.endsWith('b'))
    return at === -1 ? undefined : { at, count: starts.length }
  }
  return undefined
}

/** A question's options, the last block of numbered rows above the dialog's hint, the odd colour highlighted. */
const readQuestion = (rows: Row[]): Dialog | undefined => {
  const hint = rows.findLastIndex((row) => HINT.test(row.text))
  if (hint === -1) return undefined
  const title = rows.findLastIndex((row, y) => y < hint && /^\s*┃\s+Questions\s*$/.test(row.text))
  if (title === -1) return undefined
  const tabs = tabsOf(rows, title + 1, hint)
  const numbered = rows.slice(title + 1, hint).flatMap((row) => {
    const m = NUMBERED.exec(row.text)
    return m ? [{ row, number: m[1], box: m[2], label: m[3] }] : []
  })
  if (!numbered.length) {
    const review = rows.slice(title + 1, hint).flatMap((row) => {
      const m = /^\s*┃\s+[^:]+?: (.*?)\s*$/.exec(row.text)
      return m ? [m[1]] : []
    })
    return tabs && tabs.at === tabs.count - 1 ? { options: [], at: 0, tabs, review } : undefined
  }
  const at = oddOne(numbered.map(({ row, number }) => fg(row.styles[row.text.indexOf(`${number}.`)])))
  if (at === -1) return undefined
  const open = /esc close/.test(rows[hint].text)
  const options = numbered.map(({ box, label }, i): DialogOption => {
    const checked = box === undefined ? {} : { checked: box === '✓' }
    return i === numbered.length - 1 ? { label: OTHER, text: label === OTHER ? '' : label, ...checked, ...(open && { open: true }) } : { label, ...checked }
  })
  return { options, at, ...(tabs && { tabs }), ...(numbered.some((n) => n.box !== undefined) && { several: true }) }
}

export const readOpencodeDialog = (kind: AskKind, { rows }: ScreenGrid): Dialog | undefined => (kind === 'permission' ? readButtons(rows) : readQuestion(rows))

const ESC = '\x1b'

const UP = `${ESC}[A`
const DOWN = `${ESC}[B`

/** The own answer, the last option, closes by moving off it and back. */
const QUESTION_KEYS: DialogKeys = { prev: UP, next: DOWN, confirm: '\r', toggle: '\r', erase: '\x7f', nextQuestion: '\t', close: UP + DOWN }

/** opencode raises no plan dialog: its plan keys are never pressed. */
export const opencodeAsks: AskTable = {
  read: readOpencodeDialog,
  keys: { permission: { prev: `${ESC}[D`, next: `${ESC}[C`, confirm: '\r', toggle: '\r', erase: '\x7f' }, question: QUESTION_KEYS, plan: QUESTION_KEYS },
  labels: { allow: ['Allow once'], deny: ['Reject'], auto: [], manual: [], revise: [] },
  reasons: false,
}
