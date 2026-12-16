/**
 * The ask sheet: what a waiting worker asks, drawn from the ask its wait carries on the board, and the answer the phone
 * sends `ask/answer`. Pure: html from a card, its wait, its call and the sheet's state, and an answer from them and what was
 * typed.
 * A choice is named by its label, as the ask and the dialog name it, never by its place; a permission or a
 * plan by its intent (`allow`, `approve`), which the runtime maps to its own words.
 */
import { writesHtml } from '/lib/diff.js'
import { markdownHtml } from '/lib/markdown.js'
import { esc } from '/lib/words.js'

/**
 * @import { AskQuestion, BoardAskCall, Card, Wait, Writes, WritesLines } from '/lib/board.js'
 */

/**
 * The call a worker waits on, by its id, as the ask about it its wait carries (`Wait.asked`), and, for a permission
 * that writes a file, what it writes once read from the call (`/conversations/<id>/tool/<call>`): the board says it
 * only by its lines.
 * @typedef {{ id: string, ask: BoardAskCall, writes?: Writes }} Call
 */

/** The call a wait asks about, as the board carries it. @param {Wait | undefined} wait @returns {Call | undefined} */
export const callOfWait = (wait) => (wait?.call && wait.asked ? { id: wait.call, ask: wait.asked } : undefined)

/** Whether what the call writes is still to be read before it can be shown, and allowed. @param {Call | undefined} call */
export const readsWrites = (call) => call?.ask.t === 'permission' && call.ask.writes !== undefined && call.writes === undefined

/**
 * The sheet's own state, for one wait: the labels picked per question, the questions answered in words of the
 * viewer's own, whether a plan's "Keep planning" is open, whether what a permission writes is shown whole, whether an
 * answer is on its way or was taken, why the last one was not sent or was refused, and why what the call writes could
 * not be read.
 * @typedef {{ picks: string[][], own: boolean[], revising: boolean, whole: boolean, sending: boolean, sent: boolean, said: string | undefined, unread: string | undefined }} Sheet
 */

/**
 * What is answered, by what the worker waits on: a screen (`trust`, `login`), the ask its wait names, or `terminal`
 * when the wait carries no call to answer it by, or none that says what it asks.
 * @typedef {'trust' | 'login' | 'question' | 'plan' | 'permission' | 'terminal'} AskKind
 */

/**
 * The answers `ask/answer` takes.
 * @typedef {{ labels: string[], other?: string }} Pick
 * @typedef {{ t: 'allow' } | { t: 'deny', reason?: string } | { t: 'pick', answers: Pick[] } | { t: 'approve', mode: 'auto' | 'manual' } | { t: 'revise', feedback: string }} Answer
 */

/** A fresh sheet for a call: nothing picked. @param {Call | undefined} call @returns {Sheet} */
export const sheetOf = (call) => {
  const n = questionsOf(call).length
  return { picks: Array.from({ length: n }, () => []), own: Array.from({ length: n }, () => false), revising: false, whole: false, sending: false, sent: false, said: undefined, unread: undefined }
}

/** @param {Call | undefined} call @returns {AskQuestion[]} */
const questionsOf = (call) => (call?.ask.t === 'question' ? call.ask.questions : [])

/** @param {Card} card @param {Wait | undefined} wait @returns {AskKind} */
export const askKind = (card, wait) => (card.status === 'blocked' ? (card.blocked === 'login' ? 'login' : 'trust') : wait?.ask && callOfWait(wait) ? wait.ask : 'terminal')

/** The sheet's state after a press on option `label` of question `q`: one label of a single choice, a toggle of several. @param {Sheet} sheet @param {Call | undefined} call @param {number} q @param {string} label @returns {Sheet} */
export const picked = (sheet, call, q, label) => {
  const many = questionsOf(call)[q]?.many
  const was = sheet.picks[q] ?? []
  const now = many ? (was.includes(label) ? was.filter((l) => l !== label) : [...was, label]) : [label]
  return { ...sheet, picks: sheet.picks.map((p, i) => (i === q ? now : p)), own: sheet.own.map((o, i) => (i === q && !many ? false : o)), said: undefined }
}

/** The sheet's state after a press on "Something else" of question `q`: words of one's own, beside a choice of several or in place of a single one. @param {Sheet} sheet @param {Call | undefined} call @param {number} q @returns {Sheet} */
export const ownWords = (sheet, call, q) => {
  const many = questionsOf(call)[q]?.many
  const on = !sheet.own[q]
  return { ...sheet, own: sheet.own.map((o, i) => (i === q ? on : o)), picks: sheet.picks.map((p, i) => (i === q && on && !many ? [] : p)), said: undefined }
}

/** The sheet's state after a press on "Keep planning": the field for what should change shown or hidden. @param {Sheet} sheet @returns {Sheet} */
export const revising = (sheet) => ({ ...sheet, revising: !sheet.revising, said: undefined })

/** The sheet's state after a press on "Show all" or "Show less": what a permission writes shown whole or clipped. @param {Sheet} sheet @returns {Sheet} */
export const wholeWrites = (sheet) => ({ ...sheet, whole: !sheet.whole })

/**
 * Typed text as one line: a dialog takes a newline or another control character as a key, so `ask/answer` refuses
 * them. The fields are one line already; a tab pasted into one becomes a space.
 * @param {string} text
 */
const oneLine = (text) => text.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim()

/**
 * The answer to send, or why there is none yet. `typed` reads a field's text by its name (`other-<q>`, `reason`,
 * `feedback`); `press` is the button pressed (`allow`, `deny`, `auto`, `manual`, `revise`, `answer`).
 * @param {'question' | 'plan' | 'permission'} kind @param {Call | undefined} call @param {Sheet} sheet @param {string} press @param {(name: string) => string} typed
 * @returns {{ answer: Answer } | { missing: string }}
 */
export const answerOf = (kind, call, sheet, press, typed) => {
  if (kind === 'permission') {
    const reason = oneLine(typed('reason'))
    return { answer: press === 'allow' ? { t: 'allow' } : reason ? { t: 'deny', reason } : { t: 'deny' } }
  }
  if (kind === 'plan') {
    if (press !== 'revise') return { answer: { t: 'approve', mode: press === 'auto' ? 'auto' : 'manual' } }
    const feedback = oneLine(typed('feedback'))
    return feedback ? { answer: { t: 'revise', feedback } } : { missing: 'Say what to change in the plan first.' }
  }
  /** @type {Pick[]} */
  const answers = []
  for (const [q, question] of questionsOf(call).entries()) {
    const labels = sheet.picks[q] ?? []
    const other = sheet.own[q] ? oneLine(typed(`other-${q}`)) : ''
    if (sheet.own[q] && !other) return { missing: `Write your answer to “${question.header ?? question.text}”, or pick one of its options.` }
    if (!labels.length && !other) return { missing: `Answer “${question.header ?? question.text}” first.` }
    answers.push(other ? { labels, other } : { labels })
  }
  return { answer: { t: 'pick', answers } }
}

/**
 * What the sheet says of a refusal, by its code. The tower's own words name the fix at the computer's terminal; the
 * phone says what can be done from here where they would mislead, and keeps them where they name the options.
 * @param {{ message: string, code?: string }} err
 */
export const refusalSaid = (err) =>
  err.code === 'moved'
    ? 'It no longer waits on this: it was answered elsewhere, or its turn moved on.'
    : err.code === 'not_shown'
      ? "Its terminal on the computer is too small to show the whole dialog: make it larger there, or answer it there."
      : err.code === 'mismatch'
        ? `Its screen didn't come to show your answer, so nothing was sent: answer it in its terminal on the computer. (${err.message})`
        : err.message

/** @param {string} words */
const headHtml = (words) => `<div class="kind"><span class="needs"><span class="lamp"></span></span>${esc(words)}</div>`

/** @param {string} press @param {string} label @param {string} [line] @param {string} [cls] @param {boolean} [off] */
const actHtml = (press, label, line, cls = '', off = false) =>
  `<button type="button" class="opt ${cls}" data-answer="${esc(press)}"${off ? ' disabled' : ''}><b>${esc(label)}</b>${line ? `<span>${esc(line)}</span>` : ''}</button>`

/** @param {string} name @param {string} placeholder */
const fieldHtml = (name, placeholder) => `<input type="text" name="${esc(name)}" placeholder="${esc(placeholder)}" autocomplete="off">`

/** @param {Sheet} sheet */
const saidHtml = (sheet) =>
  sheet.sent ? '<p class="note" role="status">Answered: the sheet closes as it goes on.</p>' : sheet.said ? `<p class="said" role="alert">${esc(sheet.said)}</p>` : ''

/** @param {number} n @param {string} one */
const counted = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`

/** What a permission writes, by its lines, while its texts are read. @param {WritesLines} writes */
const writesLinesSaid = (writes) =>
  'lines' in writes ? `writes ${counted(writes.lines, 'line')}` : `${counted(writes.edits, 'edit')}: ${counted(writes.old, 'line')} replaced by ${counted(writes.new, 'line')}`

/** What a permission writes, its path and lines, until its texts are read, or why they couldn't be. @param {WritesLines} writes @param {Sheet} sheet */
const writesPendingHtml = (writes, sheet) =>
  `<p class="q">${esc(writes.path)}</p><p class="note">${esc(writesLinesSaid(writes))}</p>${
    sheet.unread
      ? `<p class="said" role="alert">${esc(sheet.unread)}</p><div class="opts"><button type="button" class="opt" data-reread><b>Read it again</b><span>Or answer it in its terminal on the computer</span></button></div>`
      : '<p class="note">Reading what it writes…</p>'
  }`

/** @param {AskQuestion} question @param {number} q @param {Sheet} sheet @param {boolean} off */
const questionHtml = (question, q, sheet, off) =>
  `<fieldset class="question"><legend>${question.header ? `<span class="header">${esc(question.header)}</span>` : ''}${esc(question.text)}${question.many ? '<span class="many">pick any</span>' : ''}</legend><div class="opts">${question.options
    .map(
      (o) =>
        `<button type="button" class="opt" data-pick="${q}" data-label="${esc(o.label)}" aria-pressed="${(sheet.picks[q] ?? []).includes(o.label)}"${off ? ' disabled' : ''}><b>${esc(o.label)}</b>${o.description ? `<span>${esc(o.description)}</span>` : ''}</button>`,
    )
    .join('')}${
    question.typed
      ? `<button type="button" class="opt" data-own="${q}" aria-pressed="${sheet.own[q]}"${off ? ' disabled' : ''}><b>Something else</b><span>Write your own answer</span></button>${sheet.own[q] ? fieldHtml(`other-${q}`, 'Your answer') : ''}`
      : ''
  }</div></fieldset>`

/**
 * The sheet for a waiting worker: what it asks and how to answer it. `call` is undefined for Claude's screens, which
 * have none. A permission that writes a file is allowed only once what it writes is read and shown.
 * @param {Card} card @param {Wait | undefined} wait @param {Call | undefined} call @param {Sheet} sheet
 */
export const sheetHtml = (card, wait, call, sheet) => {
  const kind = askKind(card, wait)
  const off = sheet.sending
  if (kind === 'login') return `<section class="ask">${headHtml("Claude's sign-in")}<p class="q">Claude needs a sign-in on the computer the tower runs on.</p><p class="note">It opens a browser there, so it can't be done from a phone.</p></section>`
  if (kind === 'trust')
    return `<section class="ask">${headHtml("Claude's trust screen")}<p class="q">Do you trust the files in ${esc(card.cwd.split('/').pop() ?? card.cwd)}?</p><p class="note">In a git repository this trusts all of it, anything added later included, and its settings can run commands.</p><div class="opts">${actHtml('trust', 'Yes, I trust it', 'Claude starts working there', 'primary', off)}</div>${saidHtml(sheet)}</section>`
  if (kind === 'terminal') return `<section class="ask">${headHtml('Asks you')}<p class="q">It asks in a way the phone can't answer.</p><p class="note">Answer it in its terminal on the computer.</p></section>`
  if (!call) return `<section class="ask">${headHtml('Asks you')}<p class="note">Answer it in its terminal on the computer.</p></section>`
  if (kind === 'question') {
    const questions = questionsOf(call)
    return `<section class="ask">${headHtml(questions.length > 1 ? `${questions.length} questions` : 'A question')}${questions.map((q, i) => questionHtml(q, i, sheet, off)).join('')}${saidHtml(sheet)}<div class="send">${actHtml('answer', sheet.sent ? 'Answered' : off ? 'Answering…' : 'Answer', '', 'primary', off)}</div></section>`
  }
  if (kind === 'plan')
    return `<section class="ask">${headHtml('A plan to approve')}<div class="plan">${markdownHtml(call.ask.t === 'plan' ? call.ask.plan : '')}</div><div class="opts">${actHtml('auto', 'Approve, and accept its edits', 'It goes ahead without asking about each edit', 'primary', off)}${actHtml('manual', 'Approve, and ask before each edit', '', '', off)}</div><div class="revise"><button type="button" class="toggle" data-revising aria-expanded="${sheet.revising}"${off ? ' disabled' : ''}>Keep planning</button>${sheet.revising ? `${fieldHtml('feedback', 'What should change in the plan')}${actHtml('revise', 'Send it back', '', 'deny', off)}` : ''}</div>${saidHtml(sheet)}</section>`
  const ask = /** @type {Extract<BoardAskCall, { t: 'permission' }>} */ (call.ask)
  const writes = ask.writes && (call.writes ? writesHtml(call.writes, sheet.whole) : writesPendingHtml(ask.writes, sheet))
  return `<section class="ask">${headHtml(`Run ${ask.tool}?`)}${ask.description ? `<p class="q">${esc(ask.description)}</p>` : ''}${writes ?? `<pre>${esc(ask.touches.value)}</pre>`}<div class="pair">${actHtml('allow', 'Allow', '', 'primary', off || readsWrites(call))}${actHtml('deny', 'Deny', '', 'deny', off)}</div>${fieldHtml('reason', 'Why not, sent with Deny (optional)')}${saidHtml(sheet)}</section>`
}
