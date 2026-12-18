/**
 * Answering what a worker asks by keys, the way its user would at its terminal, and only when its screen shows the
 * answer picked before the key that confirms it. What a runtime draws and which keys it takes are its own
 * (`runtimes/<runtime>-asks.ts`); how an answer becomes keys is here, read again from the screen before every key, so
 * a dialog that moved, a label that changed or a highlight that went elsewhere stops it, never a key sent blind.
 */
import type { AskKind } from './events.ts'
import type { ScreenGrid } from './grid.ts'
import { linesOf } from '../shared/line-diff.ts'

export type { ScreenGrid }

/** One question's answer: the options' labels picked, and the text typed as its own answer. */
export type Pick = { labels: string[]; other?: string }

/**
 * What the user answers an ask: `allow` a permission once, `deny` it (saying why, where the runtime takes it), `pick`
 * each question's answer in the order asked, `approve` a plan (`auto` lets the worker edit without asking), or
 * `revise` it with feedback.
 */
export type Answer =
  | { t: 'allow' }
  | { t: 'deny'; reason?: string }
  | { t: 'pick'; answers: Pick[] }
  | { t: 'approve'; mode: 'auto' | 'manual' }
  | { t: 'revise'; feedback: string }

/**
 * One question of a question ask: its `header`, its `text` and its options in the order asked; `many`: it takes several
 * answers; `typed`: it offers an answer of one's own.
 */
export type AskQuestion = { header?: string; text: string; options: AskOption[]; many: boolean; typed: boolean }

/** An option of a question: its label, and its description where it says more than the label. */
export type AskOption = { label: string; description?: string }

/**
 * An option as a runtime's question tool gives it: a description that only repeats the label (trimmed, case ignored),
 * as Claude sometimes sends, says nothing more, so the option has none.
 */
export const askOption = ({ label, description }: AskOption): AskOption =>
  description && description.trim().toLowerCase() !== label.trim().toLowerCase() ? { label, description } : { label }

/**
 * What a permission is about: the command it runs, the path, url or pattern it reads or writes, or, for a tool whose
 * input names none of them (an MCP tool's), its whole `input` as indented JSON. An edit's is its path alone: what it
 * writes is its `Writes`.
 */
export type Touches = { t: 'command' | 'path' | 'url' | 'pattern' | 'input'; value: string }

/**
 * What an edit or a write puts in a file: an edit's replacements, each its `old` text and the `new` text in its place,
 * in the order made; a write's whole `text`. @since 2.66
 */
export type Writes = { path: string; edits: { old: string; new: string }[] } | { path: string; text: string }

/**
 * The input fields of a tool that edits or writes a file, as a runtime names them: an edit's path and its old and new
 * text, or a write's path and its text.
 */
export type WritesFields = { path: string; old: string; new: string } | { path: string; text: string }

/** What a call writes, read from its input's `fields`, when each holds text (an edit's may be empty). */
export const writesOf = (input: Record<string, unknown>, fields: WritesFields): Writes | undefined => {
  const text = (key: string) => (typeof input[key] === 'string' ? (input[key] as string) : undefined)
  const path = text(fields.path)
  if (!path) return undefined
  if ('text' in fields) {
    const written = text(fields.text)
    return written === undefined ? undefined : { path, text: written }
  }
  const [old, now] = [text(fields.old), text(fields.new)]
  return old === undefined || now === undefined ? undefined : { path, edits: [{ old, new: now }] }
}

/**
 * A tool call as the ask about it, in one shape for every runtime, which its reader fills from the call's own input:
 * a `permission` to run `tool`, with what it touches, what it `writes` when it edits or writes a file, and the
 * runtime's own `description` of the call when it gives one; a `question` tool's questions; a `plan`'s markdown. Its
 * `t` is the kind the wait on it names (`Wait.ask`).
 */
export type AskCall =
  | PermissionAsk
  | { t: 'question'; questions: AskQuestion[] }
  | { t: 'plan'; plan: string }

/**
 * A permission ask. `files`: what a tool that edits several files in one call names them by, in the order it names
 * them (Codex's `apply_patch`: each header's path, a move's from and to), each as its call writes it, and on the
 * board's wait and the call's read a relative one resolved against the folder the runtime names (`withFilesIn`). @since 2.100
 */
export type PermissionAsk = { t: 'permission'; tool: string; touches: Touches; writes?: Writes; description?: string; files?: string[] }

/**
 * What a call writes as the board says it, its texts left to the call's read (`GET /conversations/<id>/tool/<call>`):
 * the file's path, and an edit's number of replacements with the lines of their old and of their new texts, or a
 * write's lines. @since 2.69
 */
export type WritesLines = { path: string; edits: number; old: number; new: number } | { path: string; lines: number }

/** What a call writes, said by its lines. */
export const writesLines = (writes: Writes): WritesLines => {
  if ('text' in writes) return { path: writes.path, lines: linesOf(writes.text).length }
  const count = (texts: string[]) => texts.reduce((n, text) => n + linesOf(text).length, 0)
  return { path: writes.path, edits: writes.edits.length, old: count(writes.edits.map((e) => e.old)), new: count(writes.edits.map((e) => e.new)) }
}

/**
 * An ask as the board carries it on a wait (`Wait.asked`): a permission's `writes` said by its lines, every other part
 * as the call's read gives it. @since 2.69
 */
export type BoardAskCall = (Omit<PermissionAsk, 'writes'> & { writes?: WritesLines }) | Exclude<AskCall, PermissionAsk>

/** An ask as the board carries it. */
export const boardAskOf = (ask: AskCall): BoardAskCall => {
  if (ask.t !== 'permission') return ask
  const { writes, ...rest } = ask
  return writes ? { ...rest, writes: writesLines(writes) } : rest
}

/**
 * A permission ask, read from the input's fields a runtime names for what a call touches: the first that holds text,
 * else the whole input.
 * @param fields each input field with what it holds, in the order looked at
 */
export const permissionAsk = (tool: string, input: Record<string, unknown>, fields: readonly (readonly [string, Exclude<Touches['t'], 'input'>])[]): PermissionAsk => {
  const field = fields.find(([key]) => typeof input[key] === 'string' && input[key])
  return {
    t: 'permission',
    tool,
    touches: field ? { t: field[1], value: input[field[0]] as string } : { t: 'input', value: JSON.stringify(input, null, 2) },
    ...(typeof input.description === 'string' && input.description && { description: input.description }),
  }
}

/** A permission with what its call writes, when the tool is one that writes (`fields`) and its input holds it. */
export const withWrites = (ask: PermissionAsk, input: Record<string, unknown>, fields: WritesFields | undefined): PermissionAsk => {
  const writes = fields && writesOf(input, fields)
  return writes ? { ...ask, writes } : ask
}

/**
 * A question tool's input lists its questions, each with its text and options, the keys both runtimes give them: a
 * call logged otherwise doesn't read as an ask.
 */
export const listsQuestions = (input: Record<string, unknown>): boolean =>
  Array.isArray(input.questions) && input.questions.every((q) => typeof q?.question === 'string' && Array.isArray(q.options))

/** The answers each kind of ask takes. */
export const ANSWERS: Record<AskKind, Answer['t'][]> = { permission: ['allow', 'deny'], question: ['pick'], plan: ['approve', 'revise'] }

/**
 * An option as the screen draws it. `text`: an option the user types into (a question's own answer, a plan's
 * feedback, a denial's reason), what it holds, `''` while it shows its placeholder. `checked`: on a question taking
 * several answers. `submit`: the option that sends a question's answers on. `open`: an own answer being edited, where
 * the runtime edits it only while open (`DialogKeys.close`). `notes`: its text is the question's notes, sent with
 * whichever option is picked, so an option picked by its label goes with them empty.
 */
export type DialogOption = { label: string; text?: string; checked?: boolean; submit?: true; open?: true; notes?: true }

/**
 * A dialog as read off the screen: its options in the order drawn and the highlighted one's index. `tabs`: on a dialog
 * of several questions, the one shown and how many there are, the last being the review, or, `unreviewed`, the last
 * being a question whose answer sends them all. `review`: on the review,
 * each question's answers as it draws them, in the order asked. `several`: the question shown takes several answers.
 * `clipped`: the screen is too short to draw every option, so one not read may still be there. `closed`: a queued
 * question the runtime draws as a line until a key opens it (`DialogKeys.show`), with no option to read before.
 * `question`: the text of the question shown, or its last lines, where the runtime moves on to the next one before it
 * says the last was answered. `about`: what a permission's dialog asks about, where the runtime shows its dialogs one
 * after another and its ask may name another call than the one on screen (`DialogAbout`).
 */
export type Dialog = { options: DialogOption[]; at: number; tabs?: { at: number; count: number; unreviewed?: true }; review?: string[]; several?: true; clipped?: true; closed?: true; question?: string; about?: DialogAbout }

/**
 * What a permission's dialog asks about: a command it asks to run, as drawn, its first lines only where the dialog cuts
 * it short (`cut`); edits to the files it names, in the order drawn, a line break where a file wraps onto the next
 * row, its first ones only where it cuts the list short; or anything else, said by what it draws (`shows`).
 */
export type DialogAbout = { t: 'command'; command: string; cut?: true } | { t: 'edits'; files: string[]; cut?: true } | { t: 'other'; shows: string }

/**
 * Whether a dialog draws `file` as `drawn`, a path with a line break where each of its rows ends: at each, the row
 * ended inside a word, or at a space it doesn't draw. A row never begins with a space, so each break reads one way, but
 * a file that differs from the drawn one only by a space at a break reads alike: only another patch could name it, and
 * its dialog shows only while its check is pending beside the ask's (`pendingBeside`).
 */
const drawsFile = (drawn: string, file: string): boolean => {
  let at = 0
  for (const [i, row] of drawn.split('\n').entries()) {
    if (i > 0 && !file.startsWith(row, at) && file[at] === ' ') at++
    if (!file.startsWith(row, at)) return false
    at += row.length
  }
  return at === file.length
}

/**
 * The keys a runtime's dialogs take. `nextQuestion`: to the next question, where a key moves there (else its submit
 * option). `close`: where a question's own answer is edited only while open, and typing on it closed, or toggling it
 * closed and unchecked, opens it checked (a toggle on it closed and checked unchecks it, leaving it closed), the keys
 * that close it and come back onto it, its check put back when it holds what it held when opened. `open`: where only a
 * key opens it, that key, and `close` then closes it emptied. `show`, `hide`: the keys that open a queued question and
 * put it back (`Dialog.closed`).
 */
export type DialogKeys = { prev: string; next: string; confirm: string; toggle: string; erase: string; amend?: string; nextQuestion?: string; close?: string; open?: string; show?: string; hide?: string }

/**
 * A runtime's dialogs: how its screen reads as the dialog of an ask (given what the call asks, for a screen
 * that alone doesn't tell an option's label from its description), the keys it takes, the labels of the options an
 * answer that names no label picks (each a list, the first drawn winning: the options vary with the user's settings),
 * and whether a denial takes a reason.
 */
export type AskTable = {
  read: (kind: AskKind, grid: ScreenGrid, asked: BoardAskCall | undefined) => Dialog | undefined
  keys: Record<AskKind, DialogKeys>
  /** Its trust screen, for the runtime that has one: the dialog, and the labels that trust, each as drawn whole. */
  trust?: { read: (grid: ScreenGrid) => Dialog | undefined; labels: string[]; keys: DialogKeys }
  labels: { allow: string[]; deny: string[]; auto: string[]; manual: string[]; revise: string[] }
  /** Denying with a reason: the option takes it once `amend` is pressed on it. */
  reasons: boolean
}

/** A question's answers as a review draws them: the labels picked, then the own answer. */
const reviewed = (pick: Pick) => [...pick.labels, ...(pick.other === undefined ? [] : [pick.other])].join(', ')

/** Why an answer was not given. The message says what to do instead. */
export type AskRefusal = 'not_shown' | 'no_option' | 'not_offered' | 'mismatch'

/**
 * The next key to press and the key that undoes it, `null` when only one that answers would (it picks, sends or moves
 * on to the next question); `final` when it sends the answer.
 */
export type Move = { t: 'keys'; data: string; undo: string | null; final?: true } | { t: 'refuse'; code: AskRefusal; message: string }

const refuse = (code: AskRefusal, message: string): Move => ({ t: 'refuse', code, message })

const press = (data: string, undo: string | null): Move => ({ t: 'keys', data, undo })

/** A key no other undoes, the last one when it sends the answer. */
const onward = (data: string, final: boolean): Move => ({ t: 'keys', data, undo: null, ...(final && { final: true }) })

const same = (a: string, b: string) => a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim()

/**
 * A text without what a screen doesn't keep of it: a row ends inside a word as well as at a space, and a line break or
 * another control character is drawn as `\uFFFD` (Claude's) or not at all.
 */
export const squeezed = (text: string) => text.replace(/[\s\p{Cc}\uFFFD]+/gu, '')

/** What a screen draws of a text reads as that text. */
const reads = (drawn: string, text: string) => squeezed(drawn) === squeezed(text)

const offered = (dialog: Dialog) => dialog.options.map((o) => `"${o.label}"`).join(', ')

const NOT_SHOWN = "Its screen doesn't show the dialog in full: widen its terminal, or answer it there"

/** An option the dialog doesn't draw: not offered, or off a screen too short to draw it. */
const missing = (dialog: Dialog, what: string): Move =>
  dialog.clipped ? refuse('not_shown', NOT_SHOWN) : refuse('no_option', `The dialog offers no ${what}: it offers ${offered(dialog)}`)

const indexOf = (dialog: Dialog, label: string) => dialog.options.findIndex((o) => same(o.label, label))

/** The first of `labels` the dialog offers. */
const firstOffered = (dialog: Dialog, labels: string[]) => labels.find((label) => indexOf(dialog, label) !== -1)

/** One step towards `index`: the highlight moves one option at a time. */
const toward = (dialog: Dialog, index: number, keys: DialogKeys): Move => (index > dialog.at ? press(keys.next, keys.prev) : press(keys.prev, keys.next))

/**
 * Typing `want` into the editable option highlighted: what it holds is erased first, undone by typing it again. Typing
 * is undone by erasing it, and by closing the option where typing opened it.
 */
const typeInto = (option: DialogOption, want: string, keys: DialogKeys): Move => {
  if (option.text) return press(keys.erase.repeat([...option.text].length), option.text)
  if (keys.open !== undefined && !option.open) return press(keys.open, keys.close!)
  const opened = keys.close !== undefined && keys.open === undefined && !option.open
  return press(want, keys.erase.repeat([...want].length) + (opened ? keys.close : ''))
}

/**
 * Toggling a question's own answer. Where it is edited only while open, a toggle on it closed and unchecked opens it
 * checked, undone by closing it; on it closed and checked unchecks it, undone by opening it and keeping it (Enter
 * twice); on it open only closes it, so that is refused.
 */
const toggleOther = (other: DialogOption, keys: DialogKeys): Move => {
  if (keys.close === undefined) return press(keys.toggle, keys.toggle)
  if (other.open) return refuse('mismatch', 'Its own answer is open for editing: finish it in its terminal')
  return press(keys.toggle, other.checked ? keys.toggle + keys.toggle : keys.close)
}

/** The highlight on `label`, then `then` once it is there. */
const onto = (dialog: Dialog, label: string, keys: DialogKeys, then: (option: DialogOption) => Move): Move => {
  const index = indexOf(dialog, label)
  if (index === -1) return missing(dialog, `"${label}"`)
  return index === dialog.at ? then(dialog.options[index]) : toward(dialog, index, keys)
}

/** The editable option holding `want`, then `then`. */
const typed = (dialog: Dialog, label: string, want: string, keys: DialogKeys, then: () => Move): Move =>
  onto(dialog, label, keys, (option) => (option.text === undefined ? refuse('not_offered', `"${label}" takes no text`) : reads(option.text, want) ? then() : typeInto(option, want, keys)))

const confirm = (keys: DialogKeys): Move => onward(keys.confirm, true)

/** A permission: allowed once, or denied, with its reason typed where the runtime takes one. */
const permissionMove = (answer: Extract<Answer, { t: 'allow' | 'deny' }>, dialog: Dialog, table: AskTable): Move => {
  const { labels } = table
  const keys = table.keys.permission
  const label = firstOffered(dialog, answer.t === 'allow' ? labels.allow : labels.deny)
  if (!label) return missing(dialog, `option to ${answer.t}`)
  if (answer.t === 'allow' || answer.reason === undefined) return onto(dialog, label, keys, () => confirm(keys))
  if (!table.reasons || !keys.amend) return refuse('not_offered', 'This runtime takes no reason with a denial: deny without one, or say why in a prompt after')
  return onto(dialog, label, keys, (option) => (option.text === undefined ? onward(keys.amend!, false) : typed(dialog, label, answer.reason!, keys, () => confirm(keys))))
}

/** A plan: approved in the mode asked, or sent back with feedback typed into its option. */
const planMove = (answer: Extract<Answer, { t: 'approve' | 'revise' }>, dialog: Dialog, table: AskTable): Move => {
  const { labels } = table
  const keys = table.keys.plan
  const wanted = answer.t === 'revise' ? labels.revise : labels[answer.mode]
  const label = firstOffered(dialog, wanted)
  if (!label) return answer.t === 'approve' && answer.mode === 'auto' && !dialog.clipped ? refuse('not_offered', `The dialog offers no "${wanted[0]}": approve it as manual`) : missing(dialog, `"${wanted[0]}"`)
  if (answer.t === 'approve') return onto(dialog, label, keys, () => confirm(keys))
  return typed(dialog, label, answer.feedback, keys, () => confirm(keys))
}

/** The option a question's own answer is typed into: the last editable one. */
const otherOf = (dialog: Dialog) => dialog.options.findLast((o) => o.text !== undefined)

/**
 * A question taking several answers: each option's check made what the answer says, the own answer typed and checked,
 * then on to the next question (or sent, when it is the only one). Refused where the screen cuts options: one out of
 * sight may be checked.
 */
const severalMove = (pick: Pick, dialog: Dialog, table: AskTable, last: boolean): Move => {
  if (dialog.clipped) return refuse('not_shown', NOT_SHOWN)
  const keys = table.keys.question
  const other = otherOf(dialog)
  const absent = pick.labels.find((label) => indexOf(dialog, label) === -1)
  if (absent !== undefined) return missing(dialog, `"${absent}"`)
  const wrong = dialog.options.findIndex((o) => o !== other && !o.submit && o.checked !== undefined && o.checked !== pick.labels.some((l) => same(l, o.label)))
  if (wrong !== -1) return wrong === dialog.at ? press(keys.toggle, keys.toggle) : toward(dialog, wrong, keys)
  if (other && !reads(other.text!, pick.other ?? '')) {
    const index = dialog.options.indexOf(other)
    return index === dialog.at ? typeInto(other, pick.other ?? '', keys) : toward(dialog, index, keys)
  }
  if (other && other.checked !== (pick.other !== undefined)) {
    const index = dialog.options.indexOf(other)
    return index === dialog.at ? toggleOther(other, keys) : toward(dialog, index, keys)
  }
  if (keys.nextQuestion) return onward(keys.nextQuestion, last)
  const submit = dialog.options.findIndex((o) => o.submit)
  if (submit === -1) return refuse('mismatch', 'The question shows no option to send its answers on')
  return submit === dialog.at ? onward(keys.confirm, last) : toward(dialog, submit, keys)
}

/**
 * A question taking one answer: its option, or its own answer typed, then picked. Notes a label would be sent with are
 * emptied first, undone by opening them and typing them back.
 */
const oneMove = (pick: Pick, dialog: Dialog, table: AskTable, final: boolean): Move => {
  const keys = table.keys.question
  if (pick.labels.length + (pick.other === undefined ? 0 : 1) !== 1) return refuse('no_option', 'This question takes one answer: pick one label, or give your own')
  const done = onward(keys.confirm, final)
  const other = otherOf(dialog)
  if (pick.other === undefined) {
    if (indexOf(dialog, pick.labels[0]) === -1) return missing(dialog, `"${pick.labels[0]}"`)
    if (other?.notes && other.text && keys.open !== undefined && keys.close !== undefined) return press(keys.close, keys.open + other.text)
    return onto(dialog, pick.labels[0], keys, () => done)
  }
  if (!other) return dialog.clipped ? refuse('not_shown', NOT_SHOWN) : refuse('not_offered', 'This question takes no answer of your own')
  return typed(dialog, other.label, pick.other, keys, () => done)
}

/**
 * Questions: each answered on its own tab, then the review checked against every answer before it is sent. A single
 * question has no tabs and is sent as its answer is picked, as is the last of several that no review follows.
 */
const pickMove = (answer: Extract<Answer, { t: 'pick' }>, dialog: Dialog, table: AskTable): Move => {
  const { tabs } = dialog
  if (dialog.closed) return press(table.keys.question.show!, table.keys.question.hide!)
  const count = !tabs ? 1 : tabs.unreviewed ? tabs.count : tabs.count - 1
  if (answer.answers.length !== count) return refuse('no_option', `The dialog asks ${count} question${count === 1 ? '' : 's'}: give ${count} answer${count === 1 ? '' : 's'}`)
  if (tabs && !tabs.unreviewed && tabs.at === tabs.count - 1) {
    const review = dialog.review ?? []
    const wrong = answer.answers.findIndex((pick, i) => review[i] === undefined || !reads(review[i], reviewed(pick)))
    if (wrong !== -1) return refuse('mismatch', `The review reads "${review[wrong] ?? ''}" for question ${wrong + 1}, not "${reviewed(answer.answers[wrong])}": nothing was sent`)
    const keys = table.keys.question
    const send = dialog.options.findIndex((o) => o.submit)
    if (send === -1) return confirm(keys)
    return send === dialog.at ? confirm(keys) : toward(dialog, send, keys)
  }
  const pick = answer.answers[tabs?.at ?? 0]
  const final = !tabs || (tabs.unreviewed === true && tabs.at === tabs.count - 1)
  return dialog.several ? severalMove(pick, dialog, table, final) : oneMove(pick, dialog, table, final)
}

/** Why the dialog on screen isn't the one that asks `asked`, where it says which question it shows. */
export const otherQuestion = (dialog: Dialog | undefined, asked: BoardAskCall | undefined): Move | undefined => {
  if (dialog?.question === undefined || asked?.t !== 'question') return undefined
  return asked.questions.some((q) => squeezed(q.text).endsWith(squeezed(dialog.question!)))
    ? undefined
    : refuse('not_shown', `Its screen shows another question, "${dialog.question}": this one may be answered already`)
}

/** A command as a refusal names it: its first line, marked when it has more. */
const named = (command: string) => {
  const [first, ...rest] = command.split('\n')
  return rest.length ? `${first} …` : first
}

/** Files as a refusal names them: the first, and how many more. */
const listed = (files: string[]) => {
  const first = files[0]?.replaceAll('\n', '')
  return files.length > 1 ? `${first} and ${files.length - 1} more` : (first ?? 'no file')
}

/** A path relative to `folder` as an absolute one, its `.` and `..` read off the text alone; an absolute one as written. */
export const resolvedPath = (folder: string, file: string): string => {
  if (file.startsWith('/')) return file
  const parts: string[] = []
  for (const part of `${folder}/${file}`.split('/')) {
    if (part === '..') parts.pop()
    else if (part && part !== '.') parts.push(part)
  }
  return `/${parts.join('/')}`
}

/**
 * An ask with the files it edits as its runtime's dialog draws them: each relative one resolved against `folder`, the
 * folder its call's runtime names (`CallInFlight.folder`: Codex's realpath, `/private/tmp/…` on macOS).
 */
export const withFilesIn = <A extends AskCall | BoardAskCall>(asked: A, folder: string): A =>
  asked.t === 'permission' && asked.files ? { ...asked, files: asked.files.map((file) => resolvedPath(folder, file)) } : asked

/**
 * Why an edits dialog isn't the one that asks `asked`: it answers only an ask whose files are the ones it draws, every
 * one, in the same order, each exactly as written (a relative one resolved first, `withFilesIn`) but for a space where
 * a row ends (`drawsFile`). A list cut short could be another's that begins alike.
 */
const otherEdits = (about: Extract<DialogAbout, { t: 'edits' }>, asked: BoardAskCall | undefined): Move | undefined => {
  if (about.cut) return refuse('not_shown', `Its dialog shows only the first files it edits, ${listed(about.files)}: answer it in its terminal`)
  const files = asked?.t === 'permission' ? asked.files : undefined
  if (!files) return refuse('mismatch', `Its dialog asks to edit ${listed(about.files)}, not what was asked: answer it in its terminal`)
  return files.length === about.files.length && files.every((file, i) => drawsFile(about.files[i], file))
    ? undefined
    : refuse('mismatch', `Its dialog asks to edit other files, ${listed(about.files)}: answer it in its terminal`)
}

/**
 * Why an edits dialog may not be the ask's while other permission checks are pending (`SessionState.reviews`): it names
 * only files, so a check asking to edit the same files otherwise, shown in place of the one asked, would read alike.
 */
export const pendingBeside = (dialog: Dialog | undefined, pending: readonly string[] | undefined): Move | undefined =>
  dialog?.about?.t === 'edits' && pending?.length
    ? refuse('mismatch', `Another permission check is pending, which its edits dialog may be showing in place of the one asked: answer it in its terminal`)
    : undefined

/**
 * Why the permission dialog on screen isn't the one that asks `asked`, where it says what it asks about: a command
 * answers only the ask about the command it draws whole, and edits only the ask about the files it draws (`otherEdits`).
 * A command cut short could be another sharing its first lines (a refused one retried with another end), and any other
 * dialog, or an ask about anything else, can't be told to be the one asked: each is refused.
 */
export const otherPermission = (dialog: Dialog | undefined, asked: BoardAskCall | undefined): Move | undefined => {
  if (dialog?.about === undefined) return undefined
  const about = dialog.about
  if (about.t === 'other') return refuse('mismatch', `Its dialog asks about something other than a command or edits, "${about.shows}": answer it in its terminal`)
  if (about.t === 'edits') return otherEdits(about, asked)
  if (about.cut) return refuse('not_shown', `Its dialog shows only the first lines of the command, "${named(about.command)}": answer it in its terminal`)
  return asked?.t === 'permission' && asked.touches.t === 'command' && reads(about.command, asked.touches.value)
    ? undefined
    : refuse('mismatch', `Its dialog asks to run another command, "${named(about.command)}": answer it in its terminal`)
}

/** The next key towards `answer` on the dialog the screen shows, or why there is none. */
export const moveOf = (kind: AskKind, answer: Answer, dialog: Dialog | undefined, table: AskTable): Move => {
  if (!ANSWERS[kind].includes(answer.t)) return refuse('no_option', `A ${kind} takes ${ANSWERS[kind].join(' or ')}, not ${answer.t}`)
  if (!dialog) return refuse('not_shown', NOT_SHOWN)
  if (answer.t === 'allow' || answer.t === 'deny') return permissionMove(answer, dialog, table)
  if (answer.t === 'approve' || answer.t === 'revise') return planMove(answer, dialog, table)
  return pickMove(answer, dialog, table)
}

/** The next key towards the option that trusts on a trust screen: one of `labels`, never another that reads like it. */
export const trustMove = (dialog: Dialog | undefined, labels: string[], keys: DialogKeys): Move => {
  if (!dialog) return refuse('not_shown', "Its screen doesn't show the trust screen in full: widen its terminal, or answer it there")
  const label = firstOffered(dialog, labels)
  return label ? onto(dialog, label, keys, () => confirm(keys)) : missing(dialog, labels.map((l) => `"${l}"`).join(' or '))
}
