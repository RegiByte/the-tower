/**
 * Claude Code's dialogs as its screen draws them (recorded on 2.1.335 and 2.1.349), for answering them by keys
 * (`../asks.ts`).
 *
 * The highlighted option is the row marked `❯`. A numbered option reads `N. <label>`, its label wrapping onto rows
 * indented like it. A question's description starts on the row below its label, indented alike: from 2.1.339 on, both are
 * drawn in one grey once the terminal loses focus, so nothing on the screen tells where a label ends, and a question
 * is read against what its call asks. A question's own answer is typed into the option after those asked ("Type
 * something.", "Type something else"), whose placeholder reads as empty; a question taking several answers draws `[ ]`
 * or `[✔]` before each label and a `Submit` row (`Next` before another question). Several questions are tabs, the one
 * shown on a background or inverse: `☐`/`☒` each and `✔ Submit`, or, from 2.1.339 on, `Ask`, each header (`✔` after it
 * once answered, cut with `…` when long) and `Submit`, wrapped onto more rows when narrow. The last tab reviews every
 * answer, as `→ <answers>`, or beside each header in bold. A plan's last option takes feedback; a permission's `No`
 * takes a reason once Tab is pressed on it, reading `No, <reason>`. Arrows move the highlight (a permission's list
 * stops at its ends, the trust screen's wraps), Enter picks; a digit picks and confirms at once, so it is never sent,
 * and Esc answers (denies), so it never backs out.
 */
import type { AskQuestion, AskTable, BoardAskCall, Dialog, DialogKeys, DialogOption, ScreenGrid } from '../asks.ts'
import type { AskKind } from '../events.ts'

type Row = ScreenGrid['rows'][number]

const NUMBERED = /^(\s*)(?:[❯↑↓]\s+)?(\d+)\.\s+(.*?)\s*$/
const MARK = /^\s*❯\s/
const CHECKBOX = /^\[([ ✔])\]\s+/
const RULE = /^\s*[─━]{8,}\s*$/

const PLACEHOLDERS = ['Type something.', 'Type something', 'Type something else']
const REASON_PLACEHOLDER = 'No, and tell Claude what to do differently'
const FEEDBACK = 'Tell Claude what to change'
const FEEDBACK_HINT = 'shift+tab to approve with this feedback'

/** The `❯` that marks an option, not the echo of a prompt, which is drawn on a background. */
const marked = (row: Row) => {
  const at = row.text.indexOf('❯')
  return at !== -1 && MARK.test(row.text) && row.styles[at].split('/')[1] === '-'
}

const indentOf = (row: Row) => row.text.length - row.text.trimStart().length

const styleAt = (row: Row, column: number) => row.styles[column]?.split('/')[0]

const dim = (row: Row, column: number) => row.styles[column]?.endsWith('d') === true

type Numbered = { y: number; n: number; column: number; label: string }

const numberedAt = (rows: Row[], y: number): Numbered | undefined => {
  const m = NUMBERED.exec(rows[y].text)
  if (!m) return undefined
  const label = m[3]
  return { y, n: Number(m[2]), column: m[0].trimEnd().length - label.length, label }
}

/**
 * The numbered options around the highlighted row: consecutive numbers with their labels in one column, whatever is
 * drawn between them (a description can itself open with a number).
 */
const numberedAround = (rows: Row[], y: number): Numbered[] | undefined => {
  const marked = numberedAt(rows, y)
  if (!marked) return undefined
  const found = [marked]
  for (let up = y - 1, want = marked.n - 1; up >= 0 && want >= 1; up--) {
    const n = numberedAt(rows, up)
    if (n?.column !== marked.column) continue
    if (n.n !== want) break
    found.unshift(n)
    want--
  }
  for (let down = y + 1, want = marked.n + 1; down < rows.length; down++) {
    const n = numberedAt(rows, down)
    if (n?.column !== marked.column) continue
    if (n.n !== want) break
    found.push(n)
    want++
  }
  return found
}

/** A list scrolled to fit a short screen marks the options it cut with an arrow, or says how many rows or options are hidden. */
const clippedAt = (rows: Row[]) => rows.some((row) => /^\s*(?:[↑↓]\s+(?:\d+\.|\d+ more lines?)|\+\d+ more options?)/.test(row.text))

/** A permission's or a plan's label and the rows it wraps onto: indented like it, in its colour. */
const fullLabel = (rows: Row[], { y, label, column }: Numbered, until: number): string => {
  const colour = styleAt(rows[y], column)
  let text = label
  for (let next = y + 1; next < until; next++) {
    const row = rows[next]
    const indent = indentOf(row)
    if (indent !== column || !row.text.trim() || styleAt(row, indent) !== colour || row.text.includes(FEEDBACK_HINT)) break
    text += ` ${row.text.trim()}`
  }
  return text
}

const highlightedRow = (rows: Row[]) => rows.findLastIndex(marked)

/** The options around the highlighted one, all of them unless the screen is said to cut some. */
const listAt = (rows: Row[], y: number): { around: Numbered[]; clipped: boolean } | undefined => {
  const around = numberedAround(rows, y)
  const clipped = clippedAt(rows)
  return around && (around[0].n === 1 || clipped) ? { around, clipped } : undefined
}

/** A permission's or a plan's option. */
const choiceOf = (rows: Row[], option: Numbered, until: number, kind: AskKind, feedback: boolean): DialogOption => {
  const label = fullLabel(rows, option, until)
  if (kind === 'permission' && label.startsWith('No, ')) return { label: 'No', text: label === REASON_PLACEHOLDER ? '' : label.slice('No, '.length) }
  if (kind === 'plan' && feedback && option.n === 3) return { label: FEEDBACK, text: label === FEEDBACK || dim(rows[option.y], option.column) ? '' : label }
  return { label }
}

const readChoice = (kind: AskKind, rows: Row[], y: number): Dialog | undefined => {
  const list = listAt(rows, y)
  if (!list) return undefined
  const { around, clipped } = list
  const feedback = rows.some((row) => row.text.includes(FEEDBACK_HINT))
  return {
    options: around.map((o, i) => choiceOf(rows, o, around[i + 1]?.y ?? rows.length, kind, feedback)),
    at: around.findIndex((o) => o.y === y),
    ...(clipped && { clipped: true }),
  }
}

/** The tabs of several questions and the row the last is on. */
type Tabs = { at: number; count: number; y: number }

const onBackground = (style: string | undefined) => style !== undefined && style.split('/')[1] !== '-'

const inverse = (style: string | undefined) => style !== undefined && style.split('/')[2].includes('i')

const bold = (style: string | undefined) => style !== undefined && style.split('/')[2].includes('b')

/** `☐`/`☒` before each question's header, then `✔ Submit`. */
const markedTabs = (rows: Row[], above: number): Tabs | undefined => {
  const y = rows.findLastIndex((row, i) => i < above && row.text.includes('✔ Submit'))
  if (y === -1) return undefined
  const { text, styles } = rows[y]
  const marks = [...text.matchAll(/[☐☒✔]/g)].map((m) => m.index!)
  return { at: marks.findIndex((x) => onBackground(styles[x])), count: marks.length, y }
}

/** `Ask`, then each question's header and `Submit`, two spaces or more between them. */
const namedTabs = (rows: Row[], above: number, count: number): Tabs | undefined => {
  const from = rows.findLastIndex((row, i) => i < above && /^\s*Ask\s{2,}\S/.test(row.text) && bold(row.styles[indentOf(row)]))
  if (from === -1) return undefined
  const tabs = rows.slice(from, above).flatMap(({ text, styles }, i) => [...text.matchAll(/\S+(?: \S+)*/g)].map((m) => ({ name: m[0], shown: inverse(styles[m.index]), y: from + i }))).slice(1, count + 1)
  return tabs.at(-1)?.name === 'Submit' ? { at: tabs.findIndex((tab) => tab.shown), count: tabs.length, y: tabs.at(-1)!.y } : undefined
}

/** The tabs of a dialog that asks `questions`: one each and the review, which one question may go without. */
const tabsOf = (rows: Row[], above: number, questions: AskQuestion[]): Tabs | undefined => {
  const count = questions.length + 1
  return [markedTabs(rows, above), namedTabs(rows, above, count)].find((tabs) => tabs && tabs.at !== -1 && tabs.count === count)
}

/** Rows read as entries: one starts where `startOf` gives its text, and the rows below it without one wrap it. */
const entriesOf = (rows: Row[], startOf: (row: Row) => string | undefined): string[] =>
  rows.filter((row) => row.text.trim()).reduce<string[]>((entries, row) => {
    const start = startOf(row)
    if (start !== undefined) return [...entries, start]
    return entries.length ? [...entries.slice(0, -1), `${entries.at(-1)} ${row.text.trim()}`] : entries
  }, [])

/** What follows a row's bold header, `''` for a header alone. */
const besideBold = (row: Row): string | undefined => {
  const header = indentOf(row)
  if (!bold(row.styles[header])) return undefined
  const value = row.styles.findIndex((style, x) => x > header && row.text[x] !== ' ' && !bold(style))
  return value === -1 ? '' : row.text.slice(value).trim()
}

/** The answers of a question taking several, with those the review quotes (one holding a comma or a quote) as given. */
const unquoted = (answers: string) => answers.replace(/"(?:[^"\\]|\\["\\nrt])*"/g, (quoted) => JSON.parse(quoted) as string)

/**
 * The review of a dialog of several questions: each question's answers, `→ <answers>` below the question (`●`), or
 * beside its header in bold.
 */
const reviewRows = (rows: Row[]): string[] => {
  const title = rows.findIndex((row) => row.text.trim() === 'Review your answers')
  if (title === -1) return entriesOf(rows, besideBold)
  const end = rows.findIndex((row) => row.text.trim() === 'Ready to submit your answers?')
  const answers = rows.slice(title + 1, end === -1 ? undefined : end)
  return entriesOf(answers, ({ text }) => /^\s*(●|→) (.*)$/.exec(text)?.slice(1).join(' ').trim()).flatMap((entry) => (entry.startsWith('→ ') ? [entry.slice(2)] : []))
}

const reviewOf = (rows: Row[], questions: AskQuestion[]): string[] =>
  reviewRows(rows).map((answers, i) => (questions[i]?.many ? unquoted(answers) : answers))

const squeezed = (text: string) => text.replace(/\s+/g, '')

/** What an option of a question draws: its box, the column its words start in, and its rows without either. */
type Drawn = { checked?: boolean; column: number; lines: string[] }

/** An option's rows are those below it indented at least as far as its words. */
const drawnOf = (rows: Row[], { y, label, column: start }: Numbered, until: number): Drawn => {
  const box = CHECKBOX.exec(label)
  const column = start + (box?.[0].length ?? 0)
  const below = rows.slice(y + 1, until)
  const end = below.findIndex((row) => row.text.trim() && (indentOf(row) < column || RULE.test(row.text)))
  const lines = [label.slice(box?.[0].length ?? 0), ...(end === -1 ? below : below.slice(0, end)).map((row) => row.text.trim())].filter(Boolean)
  return { ...(box && { checked: box[1] === '✔' }), column, lines }
}

/**
 * The rows read as the option asked at their place: its label alone on the first rows, then its description, or the
 * label again, which the ask leaves out as a description (`askOption`).
 */
const draws = ({ lines }: Drawn, { label, description }: AskQuestion['options'][number]): boolean =>
  lines.some((_, i) => {
    if (squeezed(lines.slice(0, i + 1).join('')) !== squeezed(label)) return false
    const rest = squeezed(lines.slice(i + 1).join(''))
    return rest === '' || rest === squeezed(description ?? '') || rest.toLowerCase() === squeezed(label).toLowerCase()
  })

/** A question's own answer, the option after those asked. */
const ownAnswer = (rows: Row[], y: number, { column, lines }: Drawn): string => {
  const text = lines.join(' ')
  return PLACEHOLDERS.includes(text) || dim(rows[y], column) ? '' : text
}

/**
 * A question's options, each read as the one asked at its number, or nothing when one draws anything else: the screen
 * then doesn't show that question, or not in a way that says which option is which. An option below the rule is the
 * dialog's own.
 */
const questionOptions = (rows: Row[], around: Numbered[], question: AskQuestion): DialogOption[] | undefined => {
  const rule = rows.findIndex((row, y) => y > around[0].y && RULE.test(row.text))
  const options = around.map((option, i): DialogOption | undefined => {
    const drawn = drawnOf(rows, option, around[i + 1]?.y ?? rows.length)
    const box = drawn.checked === undefined ? {} : { checked: drawn.checked }
    const asked = question.options[option.n - 1]
    if (asked) return draws(drawn, asked) ? { label: asked.label, ...box } : undefined
    const own = option.n === question.options.length + 1 && (rule === -1 || option.y < rule)
    return own ? { label: PLACEHOLDERS[0], ...box, text: ownAnswer(rows, option.y, drawn) } : { label: drawn.lines.join(' '), ...box }
  })
  return options.every((option) => option !== undefined) ? options : undefined
}

const ONWARD = /^\s*(?:❯\s+)?(?:Submit|Next)\s*$/

/** The row that sends a question's several answers on, in the column of their boxes. */
const onwardRow = (rows: Row[], around: Numbered[]): number =>
  rows.findIndex((row, y) => y > around[0].y && ONWARD.test(row.text) && row.text.search(/Submit|Next/) === around[0].column)

const readQuestion = (rows: Row[], y: number, questions: AskQuestion[]): Dialog | undefined => {
  const list = listAt(rows, ONWARD.test(rows[y].text) ? rows.findLastIndex((row, i) => i < y && NUMBERED.test(row.text)) : y)
  if (!list) return undefined
  const { around, clipped } = list
  const found = tabsOf(rows, around[0].y, questions)
  if (!found && questions.length > 1) return undefined
  const tabs = found && { at: found.at, count: found.count }
  const extras = { ...(tabs && { tabs }), ...(clipped && { clipped: true as const }) }
  const highlighted = around.findIndex((o) => o.y === y)
  if (found && found.at === questions.length) {
    const options = around.map(({ label }): DialogOption => (label === 'Submit answers' ? { label, submit: true } : { label }))
    return highlighted === -1 ? undefined : { options, at: highlighted, review: reviewOf(rows.slice(found.y + 1, around[0].y), questions), ...extras }
  }
  const options = questionOptions(rows, around, questions[found?.at ?? 0])
  if (!options) return undefined
  const boxes = options.findLastIndex((o) => o.checked !== undefined) + 1
  if (!boxes) return highlighted === -1 ? undefined : { options, at: highlighted, ...extras }
  const submit = onwardRow(rows, around)
  const at = highlighted === -1 ? (submit === y ? boxes : -1) : highlighted + (submit !== -1 && highlighted >= boxes ? 1 : 0)
  if (at === -1) return undefined
  return { options: submit === -1 ? options : [...options.slice(0, boxes), { label: 'Submit', submit: true }, ...options.slice(boxes)], at, several: true, ...extras }
}

export const readClaudeDialog = (kind: AskKind, { rows }: ScreenGrid, asked: BoardAskCall | undefined): Dialog | undefined => {
  const y = highlightedRow(rows)
  if (y === -1) return undefined
  if (kind !== 'question') return readChoice(kind, rows, y)
  return asked?.t === 'question' ? readQuestion(rows, y, asked.questions) : undefined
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
