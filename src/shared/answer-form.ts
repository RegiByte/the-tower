import type { AskQuestion, BoardAskCall, Writes, WritesLines } from '../bridge/asks.ts'
import type { Card, Wait } from '../bridge/board.ts'
import type { Verbs } from './api.ts'
import { domId } from './dom-id.ts'
import { tabsHtml } from './elements.ts'
import { esc } from './format.ts'
import { writesCss, writesHtml } from './line-diff.ts'
import type { Handlers, StateEffect } from './loop.ts'
import { markdownHtml } from './markdown.ts'

/**
 * The form that answers a waiting worker, every renderer's: what its wait asks, what was picked, the answer it makes
 * (`ask/answer`, `ask/trust`), and its html and look. Pure: `answerHandlers` are its steps and `answerHtml` draws its
 * state; `answerIn` runs it in an element.
 * A choice is named by its label, as the ask and the dialog name it, never by its place; a permission or a plan by its
 * intent (`allow`, `approve`), which the runtime maps to its own words.
 */

/** What the form answers: Claude's trust screen, or the ask a wait carries. @since 2.90 */
export type AnswerKind = 'trust' | 'question' | 'plan' | 'permission'

/**
 * What the form answers for a worker, `undefined` when only its terminal does: Claude's sign-in, an ask that names no
 * call, one whose call doesn't say what it asks, or a worker that waits on nothing. `wait` is its entry of
 * `board.waiting`. @since 2.90
 */
export const answerKind = (card: Card, wait: Wait | undefined): AnswerKind | undefined => {
  if (!wait) return undefined
  if (card.status === 'blocked') return card.blocked === 'trust' ? 'trust' : undefined
  return card.status === 'needs_input' && wait.call !== undefined ? wait.asked?.t : undefined
}

/** An answer, as `ask/answer` takes it. @since 2.90 */
export type Answer = Verbs['ask/answer']['answer']

/**
 * One wait as the form answers it. `key` names the wait and the call it asks about, so each of several asks raised at
 * once is answered alone. `writes`: what a permission puts in its file, once read from its call, and `unread`, why it
 * couldn't be. `picks`: the labels picked per question; `own`: the questions answered in words of the viewer's own;
 * `typed`: the text of each field by its name; `at`: the question shown, and `turned`, when a pick brought it (epoch ms);
 * `revising`: a plan's "Keep planning" is open; `whole`: what a permission writes is shown whole; `sending`: an answer
 * is on its way or was taken (`sent`); `said`: why the last press did nothing or was refused. `came`: when it came to a
 * form already there, in place of another ask or of none (epoch ms).
 */
export type Asking = {
  t: 'asking'
  key: string
  card: Card
  kind: AnswerKind
  call?: { id: string; ask: BoardAskCall }
  writes?: Writes
  unread?: string
  picks: string[][]
  own: boolean[]
  typed: Record<string, string>
  at: number
  turned?: number
  revising: boolean
  whole: boolean
  sending: boolean
  sent: boolean
  said?: string
  came?: number
}

/** The form: on nothing (`followed` once it was told of a worker), or on a wait. @since 2.90 */
export type Answering = { t: 'none'; followed?: true } | Asking

/**
 * What moves the form. `follow`: the worker as the board has it now, with its wait; `read` and `unread`: what the call
 * `key` names writes was read, or couldn't be, `reread` asking again; `pick` an option, `own` words, `revise` the field
 * for what a plan should change, `whole` all a permission writes: each toggled; `type`: a field's text; `show`: a
 * question's tab, `next`: the next one left to answer; `press`: a button that answers; `taken` and `refused`: what the tower said of the answer to `key`.
 */
export type AnswerEvent =
  | { type: 'follow'; card: Card; wait: Wait | undefined; at: number }
  | { type: 'read'; key: string; writes: Writes }
  | { type: 'unread'; key: string; why: string }
  | { type: 'reread'; at: number }
  | { type: 'pick'; q: number; label: string; at: number }
  | { type: 'own'; q: number; at: number }
  | { type: 'type'; field: string; text: string }
  | { type: 'show'; q: number; at: number }
  | { type: 'next'; at: number }
  | { type: 'revise'; at: number }
  | { type: 'whole'; at: number }
  | { type: 'press'; press: Press; at: number }
  | { type: 'taken'; key: string }
  | { type: 'refused'; key: string; code?: string; message: string }

/** The buttons that answer. */
export type Press = 'trust' | 'allow' | 'deny' | 'auto' | 'manual' | 'revise' | 'answer'

/** `read` reads what a call writes; `answer` and `trust` send; `draw` draws the state; `focus` a field just shown, `ask` the question just shown. */
export type AnswerEffect =
  | StateEffect<Answering>
  | { type: 'draw' }
  | { type: 'read'; key: string; id: string; call: string }
  | { type: 'answer'; key: string; id: string; call: string; answer: Answer }
  | { type: 'trust'; key: string; id: string }
  | { type: 'focus'; field: string }
  | { type: 'ask'; q: number }

const questionsOf = (s: Asking): AskQuestion[] => (s.call?.ask.t === 'question' ? s.call.ask.questions : [])

/** What a permission writes, by its lines, when it writes a file. */
const writesLinesOf = (s: Asking): WritesLines | undefined => (s.call?.ask.t === 'permission' ? s.call.ask.writes : undefined)

/** Whether what a permission writes is still to be read: until it is drawn, it can't be allowed. */
const unseen = (s: Asking) => writesLinesOf(s) !== undefined && s.writes === undefined

const asking = (key: string, card: Card, kind: AnswerKind, wait: Wait, came: number | undefined): Asking => {
  const n = wait.asked?.t === 'question' ? wait.asked.questions.length : 0
  return {
    t: 'asking',
    key,
    card,
    kind,
    ...(kind !== 'trust' && { call: { id: wait.call!, ask: wait.asked! } }),
    picks: Array.from({ length: n }, () => []),
    own: Array.from({ length: n }, () => false),
    typed: {},
    at: 0,
    revising: false,
    whole: false,
    sending: false,
    sent: false,
    came,
  }
}

const reading = (s: Asking): AnswerEffect => ({ type: 'read', key: s.key, id: s.card.id, call: s.call!.id })

/**
 * Typed text as one line: a dialog takes a newline or another control character as a key, so `ask/answer` refuses them.
 * The fields are one line already; a tab pasted into one becomes a space.
 */
const oneLine = (text = '') => text.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim()

/** The viewer's own words on a question, while they answer it so. */
const otherOf = (s: Asking, q: number) => (s.own[q] ? oneLine(s.typed[`other-${q}`]) : '')

/** Whether a question has its answer: an option picked, or words of the viewer's own, which once asked for are waited for. */
const answered = (s: Asking, q: number) => (s.own[q] ? otherOf(s, q) !== '' : s.picks[q]!.length > 0)

/** The next question left to answer after `q`, round from the first; `undefined` once each has its answer. */
const nextOpen = (s: Asking, q: number): number | undefined => {
  const n = s.picks.length
  return Array.from({ length: n }, (_, i) => (q + 1 + i) % n).find((i) => !answered(s, i))
}

/** Whether a pick on the question shown turns to the next one: a single choice does, not several or words of one's own. */
const turnsItself = (s: Asking) => !questionsOf(s)[s.at]!.many && !s.own[s.at]

/** The answer a press makes of what was picked and typed, or why there is none yet. */
const answerOf = (s: Asking, press: Press): { answer: Answer } | { missing: string } => {
  if (s.kind === 'permission') {
    const reason = oneLine(s.typed.reason)
    if (press !== 'allow') return { answer: reason ? { t: 'deny', reason } : { t: 'deny' } }
    return unseen(s) ? { missing: 'Read what it writes before you allow it.' } : { answer: { t: 'allow' } }
  }
  if (s.kind === 'plan') {
    if (press !== 'revise') return { answer: { t: 'approve', mode: press === 'auto' ? 'auto' : 'manual' } }
    const feedback = oneLine(s.typed.feedback)
    return feedback ? { answer: { t: 'revise', feedback } } : { missing: 'Say what to change in the plan first.' }
  }
  const answers: Extract<Answer, { t: 'pick' }>['answers'] = []
  for (const [q, question] of questionsOf(s).entries()) {
    const labels = s.picks[q]!
    const other = otherOf(s, q)
    const name = (s.picks.length > 1 && question.header) || question.text
    if (s.own[q] && !other) return { missing: `Write your answer to “${name}”, or pick one of its options.` }
    if (!labels.length && !other) return { missing: `Answer “${name}” first.` }
    answers.push(other ? { labels, other } : { labels })
  }
  return { answer: { t: 'pick', answers } }
}

/** How long after an ask came to a form already there a press is taken as meant for what stood there before. */
const SWAPPED_MS = 700

/** How long after a pick turned to the next question another is taken as its double click, and picks nothing there. */
const TURNED_MS = 400

const drawn = (state: Answering): AnswerEffect[] => [{ type: 'state', state }, { type: 'draw' }]

/**
 * The form's steps. `terminal` names where else the worker is answered, as `answerIn` is given it. An answer names the
 * call it was made for and is sent once: while one is on its way, or was taken, nothing else is; and a press that lands
 * just as an ask comes neither picks in it nor answers it. A field opened again holds the words it
 * was closed on: what is sent is what is in sight.
 */
export const answerHandlers = (terminal: string): Handlers<Answering, AnswerEvent, AnswerEffect> => {
  /**
   * A step a press on the form asks for: none while an answer is on its way, nor when the ask came too lately for the
   * press to be meant for it.
   */
  const pressed = (s: Answering, at: number, step: (s: Asking) => AnswerEffect[]) => {
    if (s.t === 'none' || s.sending) return []
    return s.came !== undefined && at - s.came < SWAPPED_MS ? drawn({ ...s, said: 'It asked this only just now, so that press did nothing. Read it, then answer.' }) : step(s)
  }
  const justTurned = (s: Asking, at: number) => s.turned !== undefined && at - s.turned < TURNED_MS
  /** A step on what came back about the ask `key` names, dropped once another took its place. */
  const about = (s: Answering, key: string, change: Partial<Asking>) => (s.t === 'asking' && s.key === key ? drawn({ ...s, ...change }) : [])
  return {
    follow: (s, { card, wait, at }) => {
      const kind = answerKind(card, wait)
      if (!wait || !kind) return s.t === 'none' ? [{ type: 'state', state: { t: 'none', followed: true } }] : drawn({ t: 'none', followed: true })
      const key = `${wait.key}#${kind === 'trust' ? kind : wait.call}`
      if (s.t === 'asking' && s.key === key) return drawn({ ...s, card })
      const next = asking(key, card, kind, wait, s.t === 'asking' || s.followed ? at : undefined)
      return [...drawn(next), ...(unseen(next) ? [reading(next)] : [])]
    },
    read: (s, { key, writes }) => about(s, key, { writes, unread: undefined }),
    unread: (s, { key, why }) => about(s, key, { unread: `What it writes couldn't be read: ${why}` }),
    reread: (s, { at }) => pressed(s, at, (s) => [...drawn({ ...s, unread: undefined, said: undefined }), reading(s)]),
    pick: (s, { q, label, at }) =>
      pressed(s, at, (s) => {
        if (justTurned(s, at)) return []
        const many = questionsOf(s)[q]!.many
        const was = s.picks[q]!
        const now = !many ? [label] : was.includes(label) ? was.filter((l) => l !== label) : [...was, label]
        const next = { ...s, picks: s.picks.with(q, now), own: many ? s.own : s.own.with(q, false), said: undefined }
        const to = many ? undefined : nextOpen(next, q)
        return to === undefined ? drawn(next) : [...drawn({ ...next, at: to, turned: at }), { type: 'ask', q: to }]
      }),
    own: (s, { q, at }) =>
      pressed(s, at, (s) => {
        if (justTurned(s, at)) return []
        const on = !s.own[q]
        const picks = on && !questionsOf(s)[q]!.many ? s.picks.with(q, []) : s.picks
        return [...drawn({ ...s, own: s.own.with(q, on), picks, said: undefined }), ...(on ? [{ type: 'focus' as const, field: `other-${q}` }] : [])]
      }),
    type: (s, { field, text }) => (s.t === 'asking' ? drawn({ ...s, typed: { ...s.typed, [field]: text } }) : []),
    show: (s, { q, at }) => pressed(s, at, (s) => drawn({ ...s, at: q, turned: undefined, said: undefined })),
    next: (s, { at }) =>
      pressed(s, at, (s) => {
        const to = nextOpen(s, s.at)
        return to === undefined || !answered(s, s.at) ? [] : [...drawn({ ...s, at: to, turned: undefined, said: undefined }), { type: 'ask', q: to }]
      }),
    revise: (s, { at }) => pressed(s, at, (s) => [...drawn({ ...s, revising: !s.revising, said: undefined }), ...(s.revising ? [] : [{ type: 'focus' as const, field: 'feedback' }])]),
    whole: (s, { at }) => pressed(s, at, (s) => drawn({ ...s, whole: !s.whole, said: undefined })),
    press: (s, { press, at }) =>
      pressed(s, at, (s) => {
        if (s.kind === 'trust') return [...drawn({ ...s, sending: true, said: undefined }), { type: 'trust', key: s.key, id: s.card.id }]
        const made = answerOf(s, press)
        if ('missing' in made) return drawn({ ...s, said: made.missing })
        return [...drawn({ ...s, sending: true, said: undefined }), { type: 'answer', key: s.key, id: s.card.id, call: s.call!.id, answer: made.answer }]
      }),
    taken: (s, { key }) => about(s, key, { sent: true }),
    refused: (s, { key, ...err }) => about(s, key, { sending: false, said: refusalSaid(err, terminal) }),
  }
}

const capital = (words: string) => words[0]!.toUpperCase() + words.slice(1)

/**
 * A refusal of `ask/answer` or `ask/trust` in words, by its code: what can be done where the viewer is. The tower's own
 * message is kept where it names the options. `terminal` names the worker's terminal from there ("its terminal").
 * @since 2.90
 */
export const refusalSaid = (err: { message: string; code?: string }, terminal: string): string => {
  if (err.code === 'moved') return 'It no longer waits on this: it was answered elsewhere, or its turn moved on.'
  if (err.code === 'not_shown') return `${capital(terminal)} is too small to show the whole dialog: make it larger there, or answer it there.`
  if (err.code === 'mismatch') return `Its screen didn't come to show your answer, so nothing was sent: answer it in ${terminal}. (${err.message})`
  return err.message
}

const counted = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** What a permission writes, by its lines, while its texts are read. */
const linesSaid = (writes: WritesLines) =>
  'lines' in writes ? `writes ${counted(writes.lines, 'line')}` : `${counted(writes.edits, 'edit')}: ${counted(writes.old, 'line')} replaced by ${counted(writes.new, 'line')}`

const buttonHtml = (attrs: string, label: string, line = '', cls = '') =>
  `<button type="button" class="opt ${cls}" ${attrs}><b>${esc(label)}</b>${line ? `<span>${esc(line)}</span>` : ''}</button>`

const fieldHtml = (name: string, words: string) => `<input type="text" name="${esc(name)}" placeholder="${esc(words)}" aria-label="${esc(words)}" autocomplete="off">`

/** Whether the ask shown has several questions, each drawn in a tab of its own (`questionHtml`). */
export const tabbed = (s: Answering): s is Asking => s.t === 'asking' && questionsOf(s).length > 1

/** One question with its options, a row each. */
export const questionHtml = (s: Asking, q: number): string => {
  const question = questionsOf(s)[q]!
  const off = `aria-disabled="${s.sending}"`
  const options = question.options.map((o) => buttonHtml(`data-pick="${q}" data-label="${esc(o.label)}" aria-pressed="${s.picks[q]!.includes(o.label)}" ${off}`, o.label, o.description))
  const own = question.typed ? `${buttonHtml(`data-own="${q}" aria-pressed="${s.own[q]}" ${off}`, 'Something else', 'Write your own answer')}${s.own[q] ? fieldHtml(`other-${q}`, 'Your answer') : ''}` : ''
  return `<fieldset class="question"><legend tabindex="-1" data-question="${q}">${esc(question.text)}${question.many ? '<span class="many">pick any</span>' : ''}</legend><div class="opts">${options.join('')}${own}</div></fieldset>`
}

/**
 * The form on the wait it is on, empty on none; several questions leave their tabs' panels to fill (`tabbed`). `place` names the form on its page, so each ask's part is a node of its
 * own and what was typed to one never stays for the next. Its title takes focus, never what holds the buttons: iOS
 * Safari gives a button's tap to the focusable element around it, closing the keyboard under the tap, which is lost.
 */
export const answerHtml = (s: Answering, place: string, terminal: string): string => {
  if (s.t === 'none') return ''
  const off = (held = false) => `aria-disabled="${s.sending || held}"`
  const press = (press: Press, label: string, line = '', cls = '', held = false) => buttonHtml(`data-answer="${press}" ${off(held)}`, label, line, cls)
  const said = s.sent ? '<p class="note" role="status">Answered: this closes as it goes on.</p>' : s.said ? `<p class="said" role="alert">${esc(s.said)}</p>` : ''
  const section = (title: string, body: string) =>
    `<section class="answer-form" id="${esc(domId(`${place}/answer`, s.key))}" aria-label="${esc(`${s.card.callsign}: ${title}`)}"><div class="kind" role="heading" aria-level="3" tabindex="-1" data-start><span class="needs"><span class="lamp"></span></span>${esc(title)}</div>${body}</section>`
  if (s.kind === 'trust') {
    const folder = s.card.cwd.split('/').pop() ?? s.card.cwd
    return section(
      "Claude's trust screen",
      `<p class="q">Do you trust the files in ${esc(folder)}?</p><p class="note">In a git repository this trusts all of it, anything added later included, and its settings can run commands.</p><div class="opts">${press('trust', 'Yes, I trust it', 'Claude starts working there', 'primary')}</div>${said}`,
    )
  }
  const ask = s.call!.ask
  if (ask.t === 'question') {
    const n = ask.questions.length
    if (n === 1) return section('A question', `${questionHtml(s, 0)}${said}<div class="send">${press('answer', s.sent ? 'Answered' : s.sending ? 'Answering…' : 'Answer', '', 'primary', !answered(s, 0))}</div>`)
    const left = ask.questions.filter((_, q) => !answered(s, q)).length
    const tabs = ask.questions.map((question, q) => ({ value: String(q), label: `${question.header ?? `Question ${q + 1}`}${answered(s, q) ? ' ✓' : ''}` }))
    const send = left
      ? `${turnsItself(s) ? '' : buttonHtml(`data-next ${off(!answered(s, s.at))}`, 'Next question', '', 'primary')}<span class="note">${n - left} of ${n} answered</span>`
      : press('answer', s.sent ? 'Answered' : s.sending ? 'Answering…' : `Send ${n} answers`, '', 'primary')
    return section(`${n} questions`, `${tabsHtml(domId(`${place}/questions`, s.key), 'The questions', tabs, String(s.at))}${said}<div class="send">${send}</div>`)
  }
  if (ask.t === 'plan')
    return section(
      'A plan to approve',
      `<div class="plan" tabindex="0" role="group" aria-label="The plan">${markdownHtml(ask.plan)}</div><div class="opts">${press('auto', 'Approve, and accept its edits', 'It goes ahead without asking about each edit', 'primary')}${press('manual', 'Approve, and ask before each edit')}</div><div class="revise"><button type="button" class="toggle" data-revising aria-expanded="${s.revising}" ${off()}>Keep planning</button>${
        s.revising ? `${fieldHtml('feedback', 'What should change in the plan')}${press('revise', 'Send it back', '', 'deny')}` : ''
      }</div>${said}`,
    )
  const pending = (writes: WritesLines) =>
    `<p class="q">${esc(writes.path)}</p><p class="note">${esc(linesSaid(writes))}</p>${
      s.unread
        ? `<p class="said" role="alert">${esc(s.unread)}</p><div class="opts">${buttonHtml(`data-reread ${off()}`, 'Read it again', `Or answer it in ${terminal}`)}</div>`
        : '<p class="note">Reading what it writes…</p>'
    }`
  const does = !ask.writes ? `<pre tabindex="0">${esc(ask.touches.value)}</pre>` : s.writes ? writesHtml(s.writes, s.whole) : pending(ask.writes)
  return section(
    `Run ${ask.tool}?`,
    `${ask.description ? `<p class="q">${esc(ask.description)}</p>` : ''}${does}<div class="pair">${press('allow', 'Allow', '', 'primary', unseen(s))}${press('deny', 'Deny', '', 'deny')}</div>${fieldHtml('reason', 'Why not, sent with Deny (optional)')}${said}`,
  )
}

/**
 * The form's look, from the design's tokens, what a permission writes included (`writesCss`); a plan is drawn with
 * `markdownCss`. It has no frame of its own: the renderer gives it one. `--answer-press` is the least height of what is
 * pressed, a finger's on a coarse pointer; `--answer-ground` the colour it stands on, which the row that sends, kept in
 * sight at its foot, covers what scrolls under it with. @since 2.90
 */
export const answerCss = `${writesCss}
.answer-form { --answer-press: 32px; --answer-foot: calc(var(--sp-l) + env(safe-area-inset-bottom)); display: grid; gap: var(--sp-m); min-width: 0; padding-bottom: var(--answer-foot); color: var(--ink); }
.answer-form tower-tabs { margin-inline: calc(-1 * var(--sp-l)); }
.answer-form :is([data-start], legend):focus { outline: none; }
.answer-form .kind { display: flex; align-items: center; gap: var(--sp-s); color: var(--needs-text); font-size: var(--fs-s); font-weight: 700; text-transform: uppercase; letter-spacing: .04em; }
.answer-form .q, .answer-form legend { margin: 0; padding: 0; font-size: var(--fs-l); font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
.answer-form tower-tabs [data-slot='tabs-tab'] { min-height: var(--answer-press); }
.answer-form legend .many { margin-left: var(--sp-s); color: var(--faint); font-size: var(--fs-s); font-weight: 400; }
.answer-form .question { min-width: 0; margin: 0; padding: 0; border: 0; }
.answer-form .question legend { margin-bottom: var(--sp-s); }
.answer-form .note, .answer-form .said { margin: 0; color: var(--muted); font-size: var(--fs-m); overflow-wrap: anywhere; }
.answer-form .said { color: var(--ink); padding: var(--sp-s) var(--sp-l); border: 1px solid color-mix(in oklab, var(--needs) 55%, var(--line)); border-radius: var(--radius-control); background: color-mix(in oklab, var(--needs) 7%, var(--panel)); }
.answer-form pre { margin: 0; padding: var(--sp-m) var(--sp-l); border-radius: var(--radius-control); background: var(--panel); border: 1px solid var(--line); font: var(--fs-s)/1.45 var(--mono); white-space: pre-wrap; overflow-wrap: anywhere; max-height: 30vh; overflow: auto; }
.answer-form .opts { display: grid; gap: var(--sp-s); }
.answer-form .pair { display: grid; grid-template-columns: repeat(2, minmax(0, 220px)); gap: var(--sp-s); }
.answer-form .opt { display: flex; flex-direction: column; justify-content: center; gap: 2px; min-height: var(--answer-press); padding: var(--sp-s) var(--sp-l); text-align: left; border-radius: var(--radius-control); border: 1px solid var(--line); background: var(--panel); color: var(--ink); font: inherit; overflow-wrap: anywhere; -webkit-tap-highlight-color: transparent; cursor: pointer; }
.answer-form .opt:is(:hover, :active) { background: var(--hover); }
.answer-form :is(.opt, .toggle)[aria-disabled="true"] { opacity: .55; cursor: default; }
.answer-form .opt b { font-size: var(--fs-l); }
.answer-form .opt span { color: var(--muted); font-size: var(--fs-m); font-weight: 400; line-height: 1.35; }
.answer-form .opt[aria-pressed="true"] { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); background: color-mix(in oklab, var(--accent) 12%, var(--panel)); }
.answer-form .opt.primary { border-color: var(--accent); }
.answer-form :is(.send, .pair) .opt.primary { background: var(--primary); color: var(--on-primary); border-color: var(--primary); text-align: center; }
.answer-form .opt.deny b { color: var(--needs-text); }
.answer-form .pair .opt { text-align: center; }
.answer-form input[type='text'] { box-sizing: border-box; width: 100%; min-height: var(--answer-press); padding: var(--sp-s) var(--sp-l); border: 1px solid var(--line-strong, var(--line)); border-radius: var(--radius-control); background: var(--panel); color: var(--ink); font: inherit; }
.answer-form .plan { padding: var(--sp-m) var(--sp-l); border-radius: var(--radius-control); background: var(--panel); border: 1px solid var(--line); max-height: 50vh; overflow: auto; font-size: var(--fs-m); }
.answer-form .plan[data-more]::after { content: 'More of the plan below ↓'; display: block; position: sticky; bottom: calc(-1 * var(--sp-m)); margin: 0 calc(-1 * var(--sp-l)) calc(-1 * var(--sp-m)); padding: var(--sp-2xl) var(--sp-l) var(--sp-s); background: linear-gradient(transparent, var(--panel) 55%); color: var(--muted); font-size: var(--fs-s); font-weight: 700; text-align: center; pointer-events: none; }
.answer-form .plan > :first-child { margin-top: 0; }
.answer-form .plan :is(h1, h2, h3, h4) { margin: var(--sp-m) 0 var(--sp-s); font-size: var(--fs-l); line-height: 1.3; }
.answer-form .plan :is(ol, ul) { margin: var(--sp-s) 0; padding-left: 1.3em; }
.answer-form .plan p { margin: var(--sp-s) 0; }
.answer-form .send { position: sticky; bottom: 0; margin-bottom: calc(-1 * var(--answer-foot)); padding: var(--sp-s) 0 var(--answer-foot); background: var(--answer-ground, var(--panel-2)); display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-s) var(--sp-l); }
.answer-form .send .opt { min-width: min(100%, 220px); }
.answer-form .revise { display: grid; gap: var(--sp-s); justify-items: start; }
.answer-form .revise .toggle { min-height: var(--answer-press); padding: 0 var(--sp-s); border: 0; background: none; color: var(--needs-text); font: inherit; font-weight: 700; cursor: pointer; }
.answer-form .revise .toggle::before { content: '▸ '; }
.answer-form .revise .toggle[aria-expanded="true"]::before { content: '▾ '; }
@media (pointer: coarse) {
  .answer-form { --answer-press: 44px; }
  .answer-form input[type='text'] { font-size: max(16px, 1em); }
}
`
