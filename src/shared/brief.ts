/**
 * A worker's brief as every renderer draws it: one stream read top to bottom, in time order, built from the rows
 * Messages draws (`brief-stream.ts` says what it holds). Each run of one author's words and work sits under its avatar
 * (the runtime's face and the worker's lamp), its name and its time; the worker's tool calls in a row fold to one line
 * that says what failed in it; words others said to the worker past ten rendered lines fold to their start, its own
 * never; the earlier sessions of the worker's
 * lineage are separators, folded until opened; while the worker works on its latest prompt, the stream ends on what it
 * does now. Pure views from plain data to html, with one stylesheet (`briefCss`, beside `markdownCss`).
 *
 * What a viewer opens is read back from what was drawn, so a redraw keeps it: an earlier session's fold is a
 * `<details data-brief-session="<id>">` (`openFolds`), words folded to their start have a
 * `<button data-expand="<key>" aria-expanded>` that shows them all (`expandedSaid`; the worker's own words never
 * fold), and a tool call, a run
 * of them or a message folded to a line is a `<details data-tool="<key>">`, `<details data-tool-run="<key>">` or
 * `<details data-acked="<key>">` (`openTools`). `foldedBriefHtml` draws
 * an earlier session's fold closed as its summary alone, so closing one lets go of what was opened in it. A renderer wires:
 *
 *   data-brief-session="<id>"        drawn by `foldedBriefHtml`, its `toggle`: draw again, so a fold opened holds its
 *                                    session's conversations (`open`) and one closed lets them go @since 2.65
 *   data-copy-said="<key>"           copy that prompt's, answer's or step's text as written (`saidText`, `saidWhat`)
 *   data-brief-markdown              on a `<tower-choice>` (`briefMarkdownHtml`), its `valuechange`: draw words rendered
 *                                    or raw (`BRIEF_MARKDOWNS`), the viewer's, kept under `BRIEF_MARKDOWN_KEY`; each
 *                                    item carries `data-brief-markdown="<choice>"`
 *   data-tool="<session>:<call>" opened   read the call (`tower.toolCall`), draw it in its `[data-tool-body]`
 *                                         (`toolCallHtml`), hand it to the next draw as `tools`, and read it no more
 *                                         once it ended (`toolCallSettled`): one still running is read again after
 *                                         each draw while it is open, drawn as last read meanwhile
 *   data-brief-shown="<target>"     what the worker showed, drawn where `opens` says a tap opens it: display the
 *                                    card's showing of that target (`shownSubject`) @since 2.68
 *   data-brief-earlier="<session>:<conversation>"   read the conversation whole (`tower.conversation`) and draw it in place
 *                                                   of its last turns (`withWhole`), joined to each later
 *                                                   read's last turns (`joinedWholes`, `withWholesRead`)
 *   data-expand="<key>"              words folded to their start: toggle its `aria-expanded`, which shows them all or
 *                                    folds them again, with no draw @since 2.177
 *   data-brief-show                  on a `<tower-choice>` (`briefShowHtml`), its `valuechange`: draw everything or
 *                                    only messages (`BriefShow`) @since 2.177
 *   data-brief-with="<party>"        a participant of the messages (`briefWithHtml`): draw only the messages with it,
 *                                    or all again when it is the one drawn @since 2.177
 *   data-brief-with-more             show every participant, or the first few again @since 2.177
 *   data-brief-unanswered            scroll to the next message the worker hasn't answered (`[data-waiting]`, its "not answered" line) @since 2.177
 *   data-said-more="<key>"           on touch, a row's ⋯: draw again with that key as `more`, or none when it is
 *                                    already, so the row's actions show @since 2.169
 *   data-brief-continue              in a turn stopped on an error, drawn when `continues`: ask the worker to carry on
 *                                    @since 2.169
 *
 * and each fence's `data-copy-code` of `markdown.ts`. After each draw a renderer measures the words the draw brought
 * (`measureNewFolds`), which folds those past ten rendered lines, all of them again when the stream's width changes
 * (`measureFolds`), and while the worker works it ticks the live timers each second (`tickSince`). It settles the
 * entries drawn (`settleEntries`): once laid out, an entry out of view is neither styled nor laid out
 * (`content-visibility`), kept at the size it had, so a long brief costs a draw what its latest entries cost, and every
 * entry stays in the document for find, selection, copy and assistive technology. Each part a viewer can hold carries an id by the
 * morph's rule (`domId`), its place under the view model's `scope`: a conversation, a run, words and their expand box,
 * an earlier session's fold, a tool call or a run of them. A renderer that morphs the brief so keeps what the viewer
 * holds there as turns and tool calls arrive. A brief shown is read again as its card moves (`briefKey`), each read
 * with the conversations read whole joined to its last turns of them (`joinedWholes`).
 */
import type { Board, Card, CardShown, LineageSession } from '../bridge/board.ts'
import type { Brief, BriefSession, ToolCall, ToolOutcome, Turn } from '../bridge/turns.ts'
import { joinSent, sentOf, streamMessages, type BriefMessages, type StreamMessage } from './brief-messages.ts'
import { amiss, type Author, type Live, type Mail, messagesOnly, NO_MAIL, participantsOf, promptedOf, type Run, type RunItem, saidKey, type Side, type StreamConversation, type StreamEntry, type StreamPart, streamOf, stoppedWords, toolKey, toolName, toolsCalled, type ToolStep, type ShownStep } from './brief-stream.ts'
import { ago, dayHeading, esc, plural, timeOfDay } from './format.ts'
import { shownTitle } from './worker-details.ts'
import { cardsOf, workerNamed } from './crews.ts'
import { domId } from './dom-id.ts'
import { choiceHtml } from './elements.ts'
import { ICON, runtimeIcon } from './icons.ts'
import { mediaTypeOf } from './media.ts'
import { lampOf } from './status-words.ts'
import { VIEWER_KEYS, type BriefMarkdown } from './viewer.ts'

export { toolKey }

/** One session's part of a brief: its place in the worker's lineage (`n` of `of`, from 1) and its conversations, in order. */
export type BriefPart = { session: BriefSession; n: number; of: number; threads: Brief[] }

/** A brief by session, in the order the reply lists them: the session it was read for, then the earlier ones, latest first. */
export const briefParts = (briefs: Brief[]): BriefPart[] => {
  const ids = [...new Set(briefs.map((b) => b.session.id))]
  return ids.map((id, i) => {
    const threads = briefs.filter((b) => b.session.id === id)
    return { session: threads[0].session, n: ids.length - i, of: ids.length, threads }
  })
}

/** A session's start as "Oct 6, 21:40", in the viewer's time zone. */
export const sessionWhen = (ms: number) =>
  new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/** "session 2 of 3 · Oct 6, 21:40" */
export const sessionLabel = (n: number, of: number, startedAt: number) => `session ${n} of ${of} · ${sessionWhen(startedAt)}`

/**
 * The session a showing came from while its worker has run as more than one: `mark` short ("s1"), `label` in full
 * ("session 1 of 2 · Oct 6, 21:40").
 */
export const shownFrom = (lineage: LineageSession[], s: Pick<CardShown, 'session'>): { mark: string; label: string } | undefined => {
  const i = lineage.findIndex((l) => l.id === s.session)
  return lineage.length > 1 && i >= 0 ? { mark: `s${i + 1}`, label: sessionLabel(i + 1, lineage.length, lineage[i].startedAt) } : undefined
}

/**
 * Whether a worker's session `n` (from 1) was a resume given no prompt of its own: its conversations hold only the turns
 * it resumed, and its last screen reprints them. A session's own turns are its latest, so a brief's last turns show them.
 */
export const resumedIdle = (briefs: Brief[], session: Pick<BriefSession, 'id' | 'startedAt'>, n: number) =>
  n > 1 && briefs.every((b) => b.session.id !== session.id || b.turns.every((t) => t.startedAt < session.startedAt))

/** What a viewer reads beside a `resumedIdle` session: `mark` short, `means` in full. */
export const RESUMED_IDLE = { mark: 'resumed, no new turns', means: 'resumed but never given a prompt: its conversation and last screen are those of the session it resumed' }

export const BRIEF_MARKDOWNS: BriefMarkdown[] = ['rendered', 'raw']
/** Where a viewer's `BriefMarkdown` is kept in `tower.store`; rendered while unset. */
export const BRIEF_MARKDOWN_KEY = VIEWER_KEYS.briefMarkdown
export const BRIEF_MARKDOWN_LABEL: Record<BriefMarkdown, string> = { rendered: 'Rendered', raw: 'Raw' }
export const BRIEF_MARKDOWN_MEANS: Record<BriefMarkdown, string> = {
  rendered: 'prompts and answers as formatted text: headings, lists, tables, highlighted code',
  raw: 'prompts and answers as written, marks and all',
}

/**
 * Words past this many rendered lines fold to their start until the viewer shows them all (`measureFolds`), drawn
 * this many lines high. Words up to `FOLD_SLACK` lines longer stay whole: folding them would hide less than the fold
 * line itself takes.
 */
export const FOLD_LINES = 10
const FOLD_SLACK = 2

/**
 * A brief: `said` sets markdown as html, safe in any element (`markdownHtml`); `promptBy` names the hirer whose prompt
 * opened a conversation of the session the brief was read for; `open` holds the earlier sessions unfolded and
 * `expanded` the long words shown in full, by key; `markdown` the viewer's choice, rendered unless given; `working`
 * whether the worker works on the brief's latest prompt now (the worker's status), drawn as what it does now.
 */
export type BriefView = {
  briefs: Brief[]
  /** What the worker's runtime is called (`board.runtimes[card.runtime].label`): it names the worker's words without a callsign. @since 2.0 */
  agent: string
  /** The worker's callsign: its runs are headed with it, with the runtime's label (`agent`) without it. @since 2.56 */
  callsign?: string
  said: (text: string) => string
  promptBy: (conversation: string) => string | undefined
  /** The earlier sessions unfolded (`openFolds`): with `foldedBriefHtml`, only these have their conversations drawn. */
  open: ReadonlySet<string>
  expanded?: ReadonlySet<string>
  markdown?: BriefMarkdown
  working?: boolean
  /**
   * What a renderer draws on a conversation's separator, by the conversation's id and the session it is drawn in (a
   * resumed conversation is drawn in each session that holds its turns): html, empty for none. @since 2.21 the session
   */
  adds?: (conversation: string, session: string) => string
  /** What a renderer draws among a prompt's, words' or answer's actions, beside its copy, by its key (`saidOf`): html, empty for none. @since 1.118 */
  acts?: (said: string) => string
  /** The tool calls and runs of them the viewer opened, by key (`openTools`). @since 1.133 */
  openTools?: ReadonlySet<string>
  /**
   * Whether a tap on what the worker showed, by its target, opens it where the brief is drawn: drawn as a button
   * (`data-brief-shown`) then, else as its name alone. @since 2.68
   */
  opens?: (target: string) => boolean
  /** A tool call read, by its key, as `toolCallHtml` draws it; `undefined` for one not read yet. @since 1.133 */
  tools?: (key: string) => string | undefined
  /**
   * What goes first in the place of each id drawn (`domId`), where the same brief can be drawn in two roots at once: a
   * view's mount (`ctx.scope`), or the container a renderer draws it in. @since 2.21
   */
  scope?: string
  /**
   * An author's avatar, inside its circle: a face and a lamp, as html (`boardFaces`); the runtime's mark, the user's
   * figure and a shell without lamps when absent. @since 2.169
   */
  face?: (by: Author) => string
  /** The key of the words whose actions a touch shows (`data-said-more`). @since 2.169 */
  more?: string
  /** Whether a turn stopped on an error offers to ask the worker to carry on (`data-brief-continue`). @since 2.169 */
  continues?: boolean
  /** The moment the stream is drawn at, which days and live timers are said from: now when absent. @since 2.169 */
  now?: number
  /** What an empty stream says, as html, with the next step the renderer offers. @since 2.169 */
  empty?: string
  /**
   * The worker's messages (`messaging/activity?worker=`), drawn among its turns by time, each absorbing the call that
   * sent it, with its fate under it; none drawn when absent. @since 2.177
   */
  messages?: BriefMessages
  /** Everything, or only the messages to and from the worker (`with` one participant when given). @since 2.177 */
  show?: BriefShow
  /** The participant whose messages alone are drawn under `messages`, by key (`participants`). @since 2.177 */
  with?: string
  /** Where a message opens in Messages, from its `opens` arguments: drawn as plain words when absent. @since 2.177 */
  messagesHref?: (args: string[]) => string
}

/** What a brief draws: everything, or only the messages to and from the worker. @since 2.177 */
export type BriefShow = 'everything' | 'messages'
export const BRIEF_SHOWS: BriefShow[] = ['everything', 'messages']
const BRIEF_SHOW_LABEL: Record<BriefShow, string> = { everything: 'Everything', messages: 'Messages' }
const BRIEF_SHOW_MEANS: Record<BriefShow, string> = { everything: 'its prompts, words, work and messages', messages: 'only prompts and messages to and from the worker' }

/** The earlier sessions unfolded in a drawn brief, by id. */
export const openFolds = (root: ParentNode | null | undefined): Set<string> =>
  new Set([...(root?.querySelectorAll<HTMLElement>('[data-brief-session][open]') ?? [])].map((el) => el.dataset.briefSession!))

/**
 * The long words others said to the worker shown in full in a drawn brief, by key: those the viewer showed all of.
 * The worker's own words never fold, so a turn arriving folds nothing being read.
 */
export const expandedSaid = (root: ParentNode | null | undefined): Set<string> =>
  new Set([...(root?.querySelectorAll<HTMLElement>('[data-expand][aria-expanded="true"]') ?? [])].map((el) => el.dataset.expand!))

/** The tool calls, runs of them and messages folded to a line a viewer opened in a drawn brief, by key. @since 1.133 @since 2.177 messages */
export const openTools = (root: ParentNode | null | undefined): Set<string> =>
  new Set([...(root?.querySelectorAll<HTMLElement>('details[data-tool][open], details[data-tool-run][open], details[data-acked][open]') ?? [])].map((el) => el.dataset.tool ?? el.dataset.toolRun ?? el.dataset.acked!))

/** What a turn's words are: its prompt, the agent's words or a message it sent on the way, its answer, what it failed with. */
type SaidKind = 'prompt' | 'words' | 'sent' | 'answer' | 'error'

/** A kind of words, said: the agent's words by `agent`, its runtime's label. */
const saidWords = (kind: SaidKind, agent: string) => ({ prompt: 'the prompt', words: `${agent}'s words`, sent: 'the message', answer: 'the answer', error: 'the error' })[kind]

/** A turn's words in reading order: its prompt, the agent's words and messages on the way, its answer, what it failed with. */
const turnSaid = (turn: Turn): { side: Side; text: string; kind: SaidKind }[] => [
  { side: 'prompt', text: turn.prompt, kind: 'prompt' },
  ...turn.steps.flatMap((s, n) => (s.t === 'tool' || s.t === 'shown' ? [] : [{ side: `step.${n}` as const, text: s.text, kind: s.t === 'sent' ? ('sent' as const) : ('words' as const) }])),
  ...(turn.answer === undefined ? [] : [{ side: 'answer' as const, text: turn.answer, kind: 'answer' as const }]),
  ...(turn.error === undefined ? [] : [{ side: 'error' as const, text: turn.error, kind: 'error' as const }]),
]

const keyedSaid = (briefs: Brief[]) =>
  briefs.flatMap((b) => b.turns.flatMap((turn) => turnSaid(turn).map((s) => ({ ...s, key: saidKey(b, turn, s.side), session: b.session.id, conversation: b.id, startedAt: turn.startedAt }))))

/**
 * Every prompt, answer and step with words of a brief, by the key it is drawn under: the session it is drawn in, its
 * conversation, when its turn started, its side, its text as written, and what it is in words ("the prompt"), the
 * agent's words named by `agent`, its runtime's label. @since 1.118
 */
export const saidOf = (briefs: Brief[], agent: string): { key: string; session: string; conversation: string; startedAt: number; side: Side; text: string; what: string }[] =>
  keyedSaid(briefs).map(({ kind, ...s }) => ({ ...s, what: saidWords(kind, agent) }))

/** The keys of a brief's prompts and every message written on the way and as its answers, in reading order: never a tool call. @since 2.56 */
export const saidKeys = (briefs: Brief[]): string[] => keyedSaid(readingOrder(briefs)).map((s) => s.key)

/** A brief's conversations as `briefHtml` draws them: the earlier sessions oldest first, then the session it was read for. */
const readingOrder = (briefs: Brief[]): Brief[] => {
  const [current, ...earlier] = briefParts(briefs)
  return current ? [...earlier.toReversed(), current].flatMap((p) => p.threads) : []
}

/** The text of a prompt, answer or step of a brief by its key, as written. */
export const saidText = (briefs: Brief[], key: string): string | undefined => keyedSaid(briefs).find((s) => s.key === key)?.text

/** What a prompt, answer or step of a brief is, in words, by its key: "the prompt", "the message", the agent's words by `agent`, its runtime's label. @since 1.133 */
export const saidWhat = (briefs: Brief[], key: string, agent: string): string | undefined => saidOf(briefs, agent).find((s) => s.key === key)?.what

/** A conversation's key in a drawn brief, `<session>:<conversation>`: the session it is drawn in, and its id (`tower.conversation`). */
const conversationKey = (b: Brief) => `${b.session.id}:${b.id}`

/**
 * A brief with the conversation `whole` read whole in place of its last turns. @since 1.133
 * @deprecated until 3.0, with `brief.pairs`: a brief is read whole unless the config cuts it.
 */
export const withWhole = (briefs: Brief[], whole: Brief): Brief[] => briefs.map((b) => (conversationKey(b) === conversationKey(whole) ? whole : b))

/**
 * A conversation read whole joined to a later read of its last turns: its turns before them, then them. A turn once
 * past never changes, so the join is the conversation whole as of the later read. `undefined` when the last turns
 * start past every turn the whole holds: turns came between that neither holds, and it is read whole again.
 */
const joined = (last: Brief, whole: Brief): Brief | undefined => {
  if (!last.earlier) return last
  const at = whole.turns.findIndex((t) => t.startedAt === last.turns[0]?.startedAt)
  return at < 0 ? undefined : { ...last, earlier: false, turns: [...whole.turns.slice(0, at), ...last.turns] }
}

/**
 * A brief as read again, with the conversations read whole before joined to their last turns in it: the brief to draw,
 * the wholes to keep for the next read, and those `behind`, which the read's turns no longer meet, to read whole again
 * and draw in place (`withWhole`). A conversation the read no longer holds is let go. A worker at work so keeps a
 * conversation read whole as it calls tools and messages arrive, with no read of its own. @since 1.163
 */
const joinedWholes = (read: Brief[], wholes: Brief[]): { briefs: Brief[]; wholes: Brief[]; behind: Brief[] } =>
  wholes.reduce<{ briefs: Brief[]; wholes: Brief[]; behind: Brief[] }>((acc, whole) => {
    const last = acc.briefs.find((b) => conversationKey(b) === conversationKey(whole))
    if (!last) return acc
    const now = joined(last, whole)
    return now ? { ...acc, briefs: withWhole(acc.briefs, now), wholes: [...acc.wholes, now] } : { ...acc, behind: [...acc.behind, whole] }
  }, { briefs: read, wholes: [], behind: [] })

/**
 * A brief as read again, with the conversations read whole joined to it (`joinedWholes`), those it no longer meets
 * read whole again through `conversation` (`tower.conversation`) and drawn in place. `wholes` gives the renderer's
 * wholes as they stand once those reads land, so one read whole meanwhile is kept. A conversation that fails to read
 * whole again is let go, drawn as its last turns, its error among `failed` for the renderer to say. @since 1.163
 * @deprecated until 3.0, with `brief.pairs`: a brief is read whole unless the config cuts it.
 */
export async function withWholesRead(read: Brief[], wholes: () => Brief[], conversation: (session: string, id: string) => Promise<Brief>): Promise<{ briefs: Brief[]; wholes: Brief[]; failed: Error[] }> {
  const settled = await Promise.allSettled(joinedWholes(read, wholes()).behind.map((w) => conversation(w.session.id, w.id)))
  const again = settled.flatMap((s) => (s.status === 'fulfilled' ? [s.value] : []))
  const failed = settled.flatMap((s) => (s.status === 'rejected' ? [s.reason as Error] : []))
  const { briefs, wholes: kept } = joinedWholes(read, again.reduce(withWhole, wholes()))
  return { briefs, wholes: kept, failed }
}

/**
 * What a worker's brief is read at: its status, when its runtime was last heard from, its conversations and what
 * extensions add to them. A brief shown is read again when this moves. Every event that changes a turn is heard (a tool
 * call starting or ending, a step, a message arriving), while the status and the latest tool's label stay as they were
 * through most of them; a card's `heardAt` moves at most once per 5 s grain and once more as the last grain heard in
 * ends, so steps arrive within 5 s. @since 1.161 @since 2.21 read at what was last heard, not the latest tool
 */
export const briefKey = (board: Pick<Board, 'adds'>, c: Card) =>
  `${c.status} ${c.heardAt} ${JSON.stringify(c.conversations)} ${JSON.stringify(c.conversations.map((v) => board.adds[`conversation:${v.id}`]))}`

/** Whether a tool call read is how it ended, to keep for every draw after: one still running is read again when opened. @since 1.133 */
export const toolCallSettled = (call: ToolCall) => call.outcome !== 'running'

const OUTCOME_WORDS: Record<ToolOutcome, string> = { running: 'running', ok: '', error: 'failed', denied: 'denied', abandoned: 'stopped' }

const duration = (ms: number) => (ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`)

const fieldHtml = (name: string, value: unknown) =>
  `<dt>${esc(name)}</dt><dd><pre>${esc(typeof value === 'string' ? value : JSON.stringify(value, null, 2))}</pre></dd>`

/** A tool call read (`tool/<id>/<call>`): each field of its input as given, the check it met, and how it ended. @since 1.133 */
export const toolCallHtml = (call: ToolCall) => {
  const check = call.check && [call.check.decision, call.check.rule && `rule ${call.check.rule}`, call.check.reason].filter(Boolean).join(' · ')
  const ended = [OUTCOME_WORDS[call.outcome] || 'done', call.ms !== undefined && duration(call.ms)].filter(Boolean).join(' · ')
  return `<dl class="tool-input">${Object.entries(call.input).map(([k, v]) => fieldHtml(k, v)).join('')}</dl>
    <p class="tool-ended">${check ? `permission: ${esc(String(check))} · ` : ''}${esc(ended)}</p>${call.error ? `<pre class="tool-error">${esc(call.error)}</pre>` : ''}`
}

/** The user's figure, the face of what they say. */
const PERSON = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="5.5" r="2.8"/><path d="M2.5 14c.6-2.9 2.8-4.3 5.5-4.3s4.9 1.4 5.5 4.3"/></svg>'

/**
 * Each author's avatar as the board says it: the user's figure; a worker's runtime mark and its lamp, the worker the
 * brief is of by its card `c`, another by its callsign's current card (a shell without a lamp once the board holds
 * none). @since 2.169
 */
export const boardFaces = (board: Board, c: Card) => (by: Author): string => {
  if (by.t === 'you') return PERSON
  const card = by.t === 'self' ? c : workerNamed(cardsOf(board), by.callsign)
  return card ? `${runtimeIcon(card.runtime)}<span class="lamp ${lampOf(card)}"></span>` : ICON.shell
}

/** What the drawing reads besides the stream. */
type Drawing = {
  agent: string
  callsign?: string
  said: BriefView['said']
  expanded: ReadonlySet<string>
  raw: boolean
  acts?: BriefView['acts']
  adds?: BriefView['adds']
  openTools: ReadonlySet<string>
  tools?: BriefView['tools']
  opens?: BriefView['opens']
  face: (by: Author) => string
  more?: string
  continues: boolean
  now: number
  scope?: string
  messagesHref?: BriefView['messagesHref']
  /** Whether a message the worker only acknowledged folds to a line: under Everything, not under Messages. */
  foldAcked: boolean
}

/**
 * What an entry of the stream carries so a redraw keeps the mark `settleEntries` gives it once it was laid out: the
 * morph sets the attributes the html names and keeps that one.
 */
const ENTRY = ' data-owned="attributes"'

/** An element's `id` attribute, by the morph's rule (`domId`), its place under the brief's scope. */
const idAttr = (d: Pick<Drawing, 'scope'>, place: string, key: string) => ` id="${esc(domId(d.scope === undefined ? place : `${d.scope}/${place}`, key))}"`

const defaultFace = (by: Author) => (by.t === 'you' ? PERSON : ICON.shell)

/** A time running, as a live timer says it: "4 s", then "1m 52s". */
const running = (ms: number) => (ms < 60_000 ? `${Math.max(0, Math.floor(ms / 1000))} s` : ago(ms))

/** A timer counting from `since`, ticked by `tickSince`. */
const sinceHtml = (since: number, now: number) => `<span class="since" data-since="${since}">${esc(running(now - since))}</span>`

/** An author's name: the user, the worker by its callsign (its runtime's label without one), another worker. */
const authorName = (by: Author, d: Pick<Drawing, 'agent' | 'callsign'>) => (by.t === 'you' ? 'You' : by.t === 'self' ? (d.callsign ?? d.agent) : by.callsign)

/** A row's actions: copy, and those given (`own`: what the renderer adds, `acts`), on hover and focus; behind a ⋯ on touch. */
const actsHtml = (key: string, what: string, d: Drawing, own = '') => {
  const open = d.more === key
  return `<div class="acts${open ? ' open' : ''}"><button type="button" class="icon-btn more-acts" data-said-more="${esc(key)}" aria-expanded="${open}" aria-label="Actions on ${esc(what)}">${ICON.more}</button><span class="act-list">${own}<button type="button" class="icon-btn" data-copy-said="${esc(key)}" aria-label="Copy ${esc(what)} as written" data-tip="Copy">${ICON.copy}</button></span></div>`
}

/**
 * Words as a run draws them: rendered or raw, folded past `FOLD_LINES` once measured (`measureFolds`) unless they are
 * the worker's own (`whole`), with their actions. Words that can fold keep the `data-long` the measure set through a
 * morph (`data-owned="attributes"`): unfolded for a moment, they would grow the stream above a reader scrolled up,
 * and a browser that anchors scrolling would carry the reader away.
 */
const wordsHtml = (key: string, text: string, what: string, whole: boolean, d: Drawing, extra: { acts?: string; after?: string } = {}) => {
  const words = d.raw ? `<div class="words raw">${esc(text)}</div>` : `<div class="words md">${d.said(text)}</div>`
  const open = d.expanded.has(key)
  const more = whole ? '' : `<button type="button" class="more"${idAttr(d, 'expand', key)} data-expand="${esc(key)}" aria-expanded="${open}"><span class="show">Show all · <span data-lines></span> lines</span><span class="hide">Show less</span></button>`
  return `<div class="said"${idAttr(d, 'said', key)}${whole ? '' : ' data-fold data-owned="attributes"'}>${actsHtml(key, what, d, extra.acts ?? d.acts?.(key) ?? '')}${words}${more}${extra.after ?? ''}</div>`
}

/** A tool call's lamp: running, done, or gone wrong. */
const callLamp = (c: ToolStep) => `<span class="lamp ${c.outcome === 'running' ? 'working' : c.outcome === 'ok' ? 'ready' : c.outcome === 'abandoned' ? 'quiet' : 'broken'}"></span>`

/** How a call ended, in words when it went wrong, and how long it ran or the steps of the subagent it started. */
const endedWords = (call: ToolStep) => [OUTCOME_WORDS[call.outcome] === 'running' ? '' : OUTCOME_WORDS[call.outcome], call.ms !== undefined && duration(call.ms), call.agentSteps !== undefined && plural(call.agentSteps, 'subagent step')].filter(Boolean).join(' · ')

/**
 * A tool call in one line (its lamp, its tool, its line), opened to what it was given and how it ended once read. Its
 * id is keyed by the session the brief `b` is drawn in as well, since a resumed conversation's calls are drawn again in
 * the session that resumed it.
 */
const toolHtml = (b: Brief, key: string, call: ToolStep, d: Drawing) =>
  `<details class="tool ${call.outcome}"${idAttr(d, 'tool', `${b.session.id}:${key}`)} data-tool="${esc(key)}"${d.openTools.has(key) ? ' open' : ''}><summary>${callLamp(call)}${callWordsHtml(call, call.tool)}<span class="ended">${esc(endedWords(call))}</span></summary><div class="tool-body" data-tool-body>${d.tools?.(key) ?? '<p class="none">reading the call…</p>'}</div></details>`

/**
 * A call in words: the runtime's description of it when it gave one, then its tool in bold and its own argument in
 * mono; without a description, the tool leads and the line follows as its argument. `tool` is what the tool is called
 * there, its whole name in the tip.
 */
const callWordsHtml = (call: ToolStep, tool: string) => {
  const arg = call.arg ?? call.line
  return `${call.arg === undefined ? '' : `<span class="desc" data-tip="${esc(call.line)}">${esc(call.line)}</span>`}<span class="what"><b class="tool" data-tip="${esc(call.tool)}">${esc(tool === call.tool ? toolName(tool) : tool)}</b>${arg ? ` <code class="arg" data-tip="${esc(arg)}">${esc(arg)}</code>` : ''}</span>`
}

/** The calls of a run, each keyed `<session>:<call>`; the session that holds them is the key's first part. */
const callsHtml = (b: Brief, key: string, calls: ToolStep[], d: Drawing) => {
  const session = key.slice(0, key.indexOf(':'))
  return calls.map((c) => toolHtml(b, `${session}:${c.id}`, c, d)).join('')
}

/** What went wrong in a run of calls, each a lamp and a word: "1 failed · 1 denied". */
const amissHtml = (calls: ToolStep[]) =>
  amiss(calls).map(({ outcome, n }) => ` · <span class="amiss ${outcome}"><span class="lamp ${outcome === 'abandoned' ? 'quiet' : 'broken'}"></span>${n} ${OUTCOME_WORDS[outcome]}</span>`).join('')

/** A run of tool calls folded to one line: how many, which tools, and what went wrong in them; open, each call. */
const toolsHtml = (b: Brief, item: Extract<RunItem, { t: 'tools' }>, d: Drawing) =>
  `<details class="tool-run"${idAttr(d, 'tool-run', `${b.session.id}:${item.key}`)} data-tool-run="${esc(item.key)}"${d.openTools.has(item.key) ? ' open' : ''}><summary>${ICON.caret}<span>${plural(item.calls.length, 'tool call')} · <span class="tools" data-tip="${esc(toolsCalled(item.calls).join(', '))}">${esc(toolsCalled(item.calls).map(toolName).join(', '))}</span>${amissHtml(item.calls)}</span></summary><div class="calls">${callsHtml(b, item.key, item.calls, d)}</div></details>`

/** What the worker showed, as an icon: a page, any other file, an address, a link. */
const shownIcon = (s: ShownStep) =>
  s.kind === 'url' ? ICON.globe : s.kind === 'link' ? ICON.remote : mediaTypeOf(s.target) === 'text/html' ? ICON.page : ICON.doc

/** What the worker showed in a row, one box, a line each: a button where a tap opens it (`opens`), its target as its tip. */
const shownHtml = (b: Brief, item: Extract<RunItem, { t: 'shown' }>, d: Drawing) =>
  `<div class="shown"${idAttr(d, 'shown', `${b.session.id}:${item.key}`)}>${item.shown.map((s) => {
    const tag = d.opens?.(s.target) ? 'button' : 'span'
    const tap = tag === 'button' ? ` type="button" data-brief-shown="${esc(s.target)}"` : ''
    return `<${tag} class="shown-step"${tap} data-tip="${esc(s.target)}">${shownIcon(s)}<span class="name">${esc(shownTitle(s))}</span><span class="when">shown${tag === 'button' ? ' · opens beside it' : ''}</span></${tag}>`
  }).join('')}</div>`

/** A message's place in Messages, as a link where the renderer gives one (`messagesHref`), else as its words. */
const messagesLink = (m: StreamMessage, words: string, d: Pick<Drawing, 'messagesHref'>, cls = 'ref') =>
  d.messagesHref ? `<a class="${cls}" href="${esc(d.messagesHref(m.opens))}">${words}</a>` : `<span class="${cls}">${words}</span>`

/** Who reacted with what, grouped by emoji: "👍 5 · 👀 2", each group naming who in its tip. */
const reactionsHtml = (m: StreamMessage) =>
  m.reactions.map((r) => `<span class="react" data-tip="${esc(r.by.join(', '))}" aria-label="${esc(`${r.emoji} ${r.by.length}: ${r.by.join(', ')}`)}">${esc(r.emoji)} ${r.by.length}</span>`).join('<span class="dot" aria-hidden="true">·</span>')

/** A received message the worker still has: "not answered · 22 min", its age counting. */
const waitingHtml = (m: StreamMessage, d: Pick<Drawing, 'now'>) =>
  m.waiting ? `<span class="waiting" data-waiting><span class="lamp working"></span>not answered · ${sinceHtml(m.at, d.now)}</span>` : ''

/** What became of a message, under it: its reactions, and, while the worker hasn't answered one it received, for how long. */
const fateHtml = (m: StreamMessage, d: Drawing) => {
  const parts = [reactionsHtml(m), waitingHtml(m, d)].filter(Boolean)
  return parts.length ? `<div class="fate">${parts.join('')}</div>` : ''
}

/** A message's words, its fate under them, its actions with a way to it in Messages; one the worker sent (`own`) never folds. */
const messageHtml = (item: Extract<RunItem, { t: 'message' }>, d: Drawing, own: boolean) => {
  const open = d.messagesHref ? `<a class="icon-btn" href="${esc(d.messagesHref(item.m.opens))}" aria-label="Open ${esc(item.key)} in Messages" data-tip="Open in Messages">${ICON.remote}</a>` : ''
  return wordsHtml(item.key, item.m.text, 'the message', own, d, { acts: open, after: fateHtml(item.m, d) })
}

/**
 * One item of a run; `own`, whether the run is the worker's. The worker's own words never fold, at any length: they are
 * what its brief is read for. Only what others said to it folds.
 */
const itemHtml = (b: Brief, item: RunItem, d: Drawing, own: boolean) => {
  if (item.t === 'tools') return toolsHtml(b, item, d)
  if (item.t === 'shown') return shownHtml(b, item, d)
  if (item.t === 'message') return messageHtml(item, d, own)
  if (item.t === 'sent') return wordsHtml(item.key, item.text, 'the message', own, d)
  return wordsHtml(item.key, item.text, saidWords(item.kind, d.agent), own, d)
}

/** Whom a message went to, two by name, more counted: "@GIDEON-72, @MIKE-71 and 3 others". */
const toNames = (to: string[]) => {
  const at = (name: string) => `<b class="mention">@${esc(name)}</b>`
  const shown = to.length > 2 ? to.slice(0, 2) : to
  const rest = to.length - shown.length
  return `${shown.map(at).join(shown.length === 2 && !rest ? ' and ' : ', ')}${rest ? ` and ${plural(rest, 'other')}` : ''}`
}

/** Where a message went: to whom or in which place, and its thread when the thread holds more. */
const messageWhere = (m: StreamMessage, d: Drawing) => {
  const to = m.place ? `in ${messagesLink(m, esc(m.place), d, 'ref place')}` : m.to.length ? `to <span data-tip="${esc(m.to.map((n) => `@${n}`).join(', '))}">${toNames(m.to)}</span>` : ''
  const thread = m.thread !== undefined ? `thread ${messagesLink(m, `m${m.thread}`, d)}` : ''
  return [to, thread].filter(Boolean).join(' · ')
}

/** What a message's meta line says beside its time: its labels in words, and a ✓ once cleared, the time in its tip. */
const messageMarks = (m: StreamMessage, d: Drawing) => {
  const labels = m.labels.map((w) => `<b class="label">${esc(w)}</b>`).join('')
  const by = m.dir === 'sent' ? 'cleared by everyone it reached' : 'cleared'
  const cleared = m.cleared === undefined ? '' : `<span class="cleared" role="img" aria-label="${esc(`${by} ${timeOfDay(m.cleared)}`)}" data-tip="${esc(`${by} ${timeOfDay(m.cleared)}`)}">${ICON.check}</span>`
  return labels + cleared
}

/** Who a run of words is to, when it is a message: "to @X", or where a message of messaging went. */
const toOf = (run: Run, d: Drawing): { label: string; html: string } | undefined => {
  const first = run.items[0]
  if (first?.t === 'sent') return { label: `to ${first.to.callsign}`, html: `to <b class="mention">@${esc(first.to.callsign)}</b>` }
  if (first?.t !== 'message') return undefined
  const m = first.m
  return { label: m.place ? `in ${m.place}` : m.to.length ? `to ${m.to.join(', ')}` : 'a message', html: messageWhere(m, d) }
}

/** A run's head: its author's name, cut with "…" past its width and whole in its tip, where it went, its time, its marks. */
const metaHtml = (name: string, where: string, time: string, marks: string) =>
  `<div class="meta"><span class="who" data-tip="${esc(name)}">${esc(name)}</span>${where}<span class="when">${esc(time)}</span>${marks}</div>`

/**
 * A message the worker only acknowledged, folded to a line: its author, its first line, its reactions or ✓, its time;
 * one press opens it in place, drawn then as a whole run: its head as `runHtml` draws it, its words and fate under it.
 */
const ackedHtml = (b: Brief, run: Run, m: StreamMessage, d: Drawing) => {
  const name = authorName(run.by, d)
  const open = d.openTools.has(run.key)
  const fate = m.reactions.length ? `<span class="a-fate">${reactionsHtml(m)}</span>` : messageMarks(m, d)
  return `<details class="acked"${idAttr(d, 'acked', `${b.session.id}:${run.key}`)}${ENTRY} data-acked="${esc(run.key)}"${open ? ' open' : ''}><summary aria-label="${esc(`${name}, ${timeOfDay(run.at)}, acknowledged: ${firstLine(m.text)}`)}"><span class="a-av" aria-hidden="true"><span class="worker-face av">${d.face(run.by)}</span></span><span class="a-line"><span class="who" data-tip="${esc(name)}">${esc(name)}</span><span class="a-text">${esc(firstLine(m.text))}</span>${fate}<span class="when">${esc(timeOfDay(run.at))}</span></span>${metaHtml(name, `<span class="where">${messageWhere(m, d)}</span>`, timeOfDay(run.at), messageMarks(m, d))}</summary>${
    `<div class="a-body">${run.items.map((item) => itemHtml(b, item, d, false)).join('')}</div>`}</details>`
}

/**
 * A run under its author: the avatar, the name, what the run is (a hire brief, a message and to whom), its time, then
 * its items and what is drawn after them in it (`tail`).
 */
const runHtml = (b: Brief, run: Run, d: Drawing, tail: string) => {
  const only = run.items.length === 1 && run.items[0].t === 'message' ? run.items[0].m : undefined
  if (d.foldAcked && only?.acknowledged) return ackedHtml(b, run, only, d)
  const name = authorName(run.by, d)
  const to = toOf(run, d)
  const hire = run.items[0]?.t === 'said' && run.items[0].hire
  const time = timeOfDay(run.at)
  const first = run.items[0]
  const marks = first?.t === 'message' ? messageMarks(first.m, d) : ''
  const label = [name, time, to?.label, hire && 'hire brief', first?.t === 'message' && first.m.cleared !== undefined && 'cleared'].filter(Boolean).join(', ')
  const where = to?.html ? `<span class="where">${to.html}</span>` : hire ? '<span class="where">hire brief</span>' : ''
  return `<article class="run"${idAttr(d, 'run', `${b.session.id}:${run.key}`)}${ENTRY} aria-label="${esc(label)}"><span class="worker-face av" aria-hidden="true">${d.face(run.by)}</span><div class="run-body">${metaHtml(name, where, time, marks)}${run.items.map((item) => itemHtml(b, item, d, run.by.t === 'self')).join('')}${tail}</div></article>`
}

/** The first line of words, as a message folded to a line quotes it. */
const firstLine = (text: string) => text.trim().split('\n')[0]!.replace(/^[#>*\-\s]+/, '')

/** A live call: its lamp, its line in the runtime's words, its tool, and its time, counting while it runs. */
const liveCallHtml = (c: ToolStep, d: Drawing) => {
  const on = c.outcome === 'running'
  const time = on ? sinceHtml(c.at, d.now) : `<span class="since">${esc(c.ms === undefined ? '' : duration(c.ms))}</span>`
  const tool = [toolName(c.tool), c.agentSteps !== undefined && `${plural(c.agentSteps, 'step')} so far`, c.outcome !== 'ok' && !on && OUTCOME_WORDS[c.outcome]].filter(Boolean).join(' · ')
  return `<li class="${on ? 'running' : c.outcome}">${callLamp(c)}${callWordsHtml(c, tool)}${time}</li>`
}

/**
 * What the worker does now, under its latest words: the calls of its current run before the last three folded under
 * "N earlier calls", the last ones with the running one in bold and its timer, or, between calls, the step it writes.
 */
const liveHtml = (b: Brief, live: Live, d: Drawing) => {
  const earlier = live.earlier.length
    ? `<details class="tool-run"${idAttr(d, 'tool-run', `${b.session.id}:${live.key}:earlier`)} data-tool-run="${esc(`${live.key}:earlier`)}"${d.openTools.has(`${live.key}:earlier`) ? ' open' : ''}><summary>${ICON.caret}<span>${plural(live.earlier.length, 'earlier call')} · this turn${amissHtml(live.earlier)}</span></summary><div class="calls">${callsHtml(b, live.key, live.earlier, d)}</div></details>`
    : ''
  const writing = live.writingSince === undefined ? '' : `<li class="running writing"><span class="lamp working"></span><span class="desc">Writing its next step</span>${sinceHtml(live.writingSince, d.now)}</li>`
  return `<div class="live"${idAttr(d, 'live', `${b.session.id}:${live.key}`)}>${earlier}<ul class="live-calls">${live.calls.map((c) => liveCallHtml(c, d)).join('')}${writing}</ul></div>`
}

/** A turn that stopped on an error: a broken lamp, "Turn stopped", what in words, when, and, on the latest, a way on. */
const stoppedHtml = (b: Brief, e: Extract<StreamEntry, { t: 'stopped' }>, d: Drawing) =>
  `<div class="stopped" role="note"${idAttr(d, 'stopped', `${b.session.id}:${e.key}`)}${ENTRY}><span class="gut"><span class="lamp broken"></span></span><p><b>Turn stopped</b> · ${esc(stoppedWords(e.error))} at ${esc(timeOfDay(e.at))}.${
    e.latest && d.continues ? ` <button type="button" class="link" data-brief-continue>Ask it to continue</button>` : ''}</p></div>`

const PROMPTED_ICON = { task: ICON.shell, schedule: ICON.resume, plugin: ICON.extensions } as const

/**
 * A turn begun by a background task's end, a schedule or a plugin: a quiet line, its icon, what began it, what it says
 * in a line, a failed command's exit code and its time; one press shows its whole text in place under "<what> · <time>"
 * (`data-expand`). A task's notification is drawn raw.
 */
const promptedHtml = (b: Brief, e: Extract<StreamEntry, { t: 'prompted' }>, d: Drawing) => {
  const { what, line, exit } = promptedOf(e.origin, e.text)
  const time = timeOfDay(e.at)
  const dot = '<span class="dot">·</span>'
  const whole = e.origin === 'task' || d.raw ? `<div class="words raw">${esc(e.text)}</div>` : `<div class="words md">${d.said(e.text)}</div>`
  return `<article class="prompted"${idAttr(d, 'prompted', `${b.session.id}:${e.key}`)}${ENTRY} aria-label="${esc(`${what}, ${time}`)}"><span class="gut" aria-hidden="true">${PROMPTED_ICON[e.origin]}</span><div class="p-body"><button type="button" class="p-line"${idAttr(d, 'expand', e.key)} data-expand="${esc(e.key)}" aria-expanded="${d.expanded.has(e.key)}"><span class="p-what">${esc(what)}</span>${
    line ? `<span class="p-said">${dot}<span class="p-text" data-tip="${esc(line)}">${esc(line)}</span>${exit === undefined ? '' : `${dot}<span class="p-exit">exit ${esc(exit)}</span>`}</span>` : ''}${dot}<span class="when">${esc(time)}</span></button><div class="p-whole">${whole}</div></div></article>`
}

const entryHtml = (b: Brief, e: StreamEntry, d: Drawing) => {
  if (e.t === 'run') return runHtml(b, e, d, '')
  if (e.t === 'prompted') return promptedHtml(b, e, d)
  if (e.t === 'day') return `<div class="sep day" role="separator"><span>${esc(dayHeading(e.at, d.now))}</span></div>`
  if (e.t === 'stopped') return stoppedHtml(b, e, d)
  return liveHtml(b, e, d)
}

/** Entries as drawn: a run with nothing in it yet, a turn just begun, holds what the worker does now where its words will be. */
const entriesHtml = (b: Brief, entries: StreamEntry[], d: Drawing) =>
  entries.map((e, i) => {
    const next = entries[i + 1]
    const before = entries[i - 1]
    if (e.t === 'run' && !e.items.length && next?.t === 'live') return runHtml(b, e, d, liveHtml(b, next, d))
    if (e.t === 'live' && before?.t === 'run' && !before.items.length) return ''
    return entryHtml(b, e, d)
  }).join('')

/** What a renderer drew for a conversation, on its separator. */
const addsHtml = (b: Brief, d: Drawing) => {
  const adds = d.adds?.(b.id, b.session.id)
  return adds ? `<span class="brief-adds">${adds}</span>` : ''
}

/** A conversation's separator: the session it opens, else its place in its session, else its day; then its entries. */
const conversationHtml = (c: StreamConversation, d: Drawing) => {
  const { session, conversation } = c.opens
  const label = session
    ? `Session ${session.n} · ${session.n > 1 ? 'resumed' : 'started'} ${sessionWhen(session.startedAt)}`
    : conversation
      ? `${dayHeading(c.at, d.now)} · conversation ${conversation}`
      : dayHeading(c.at, d.now)
  const earlier = c.brief.earlier ? `<button type="button" class="earlier" data-brief-earlier="${esc(conversationKey(c.brief))}">Earlier turns</button>` : ''
  return `<section class="brief-conv" role="none"${idAttr(d, 'conv', conversationKey(c.brief))}><div class="sep" role="separator"><span>${esc(label)}</span>${addsHtml(c.brief, d)}</div>${earlier}${
    entriesHtml(c.brief, c.entries, d)}</section>`
}

/** The ⋯ menu's choice of how words are drawn: rendered or raw. @since 2.169 */
export const briefMarkdownHtml = (markdown: BriefMarkdown) =>
  choiceHtml({ label: 'Words', value: markdown, attrs: 'data-brief-markdown',
    options: BRIEF_MARKDOWNS.map((m) => ({ value: m, label: BRIEF_MARKDOWN_LABEL[m], tip: BRIEF_MARKDOWN_MEANS[m], data: { 'brief-markdown': m } })) })

/**
 * The brief with every earlier session's conversations drawn, its fold open or closed.
 * @deprecated until 3.0: draw it with `foldedBriefHtml`, which keeps a closed fold's turns out of the document.
 */
export const briefHtml = (view: BriefView) => briefDrawn(view, () => true)

/**
 * The brief with each earlier session folded closed drawn as its separator alone, its conversations only once opened:
 * a long lineage would otherwise hold every earlier turn in the document, paid for on each draw and restyle. A renderer
 * draws it again on a `data-brief-session` fold's `toggle` (`openFolds`), so a fold opened holds its conversations
 * and one closed lets them go, with what was opened in them. @since 2.65
 */
export const foldedBriefHtml = (view: BriefView) => briefDrawn(view, (open) => open)

/** An earlier session: a separator that opens to its conversations. */
const earlierHtml = (p: StreamPart, briefs: Brief[], open: boolean, drawn: boolean, d: Drawing) => {
  const idle = resumedIdle(briefs, p.session, p.n) ? ` · <span class="idle" data-tip="${esc(RESUMED_IDLE.means)}">${RESUMED_IDLE.mark}</span>` : ''
  return `<details class="brief-session"${idAttr(d, 'fold', p.session.id)} data-brief-session="${esc(p.session.id)}"${open ? ' open' : ''}><summary class="sep"><span>${ICON.caret}Session ${p.n} · ${p.n > 1 ? 'resumed' : 'started'} ${esc(sessionWhen(p.session.startedAt))} · ${plural(p.conversations.length, 'conversation')}${idle}</span></summary>${
    drawn ? p.conversations.map((c) => conversationHtml(c, d)).join('') : ''}</details>`
}

/** The mail last made of each read of messages, with the briefs it was joined to: a draw on a tick changes neither. */
const mailMade = new WeakMap<BriefMessages, { briefs: Brief[]; mail: Mail }>()

/** The worker's messages a brief draws, and the calls that sent them. */
const mailOf = (view: Pick<BriefView, 'briefs' | 'messages'>): Mail => {
  if (!view.messages) return NO_MAIL
  const made = mailMade.get(view.messages)
  if (made?.briefs === view.briefs) return made.mail
  const joined = joinSent(view.briefs.flatMap((b) => b.turns), sentOf(view.messages))
  const mail = { messages: made?.mail.messages ?? streamMessages(view.messages), sending: new Set(joined.values()) }
  mailMade.set(view.messages, { briefs: view.briefs, mail })
  return mail
}

/** A conversation's entries as the viewer chose to see them: everything, or only its messages. */
const shownEntries = (entries: StreamEntry[], view: Pick<BriefView, 'show' | 'with'>) =>
  view.show === 'messages' ? messagesOnly(entries, view.with) : entries

/** The stream's parts, each earlier session's entries as `drawsFold` says. */
const streamParts = (view: BriefView, drawsFold: (open: boolean) => boolean) =>
  streamOf(view.briefs, view.promptBy, !!view.working, (id) => drawsFold(view.open.has(id)), mailOf(view))

/** The stream's parts with their entries as the viewer chose to see them. */
const shownParts = (parts: StreamPart[], view: Pick<BriefView, 'show' | 'with'>) =>
  parts.map((p) => ({ ...p, conversations: p.conversations.map((c) => ({ ...c, entries: shownEntries(c.entries, view) })) }))

/** The stream's parts as the brief draws them: each earlier session's entries as `drawsFold` says, then as the viewer chose. */
const drawnParts = (view: BriefView, drawsFold: (open: boolean) => boolean) => shownParts(streamParts(view, drawsFold), view)

/**
 * What a brief's bar says of its messages, as `foldedBriefHtml` draws it: the participants, the most messages first
 * (`participantsOf`, all of them whatever the viewer chose), and how many messages drawn wait on the worker, each a
 * row with a `[data-waiting]` line, which the bar's jump reaches. @since 2.177
 */
export const briefTalk = (view: BriefView): { participants: { key: string; by: Author; n: number }[]; unanswered: number } => {
  const parts = streamParts(view, (open) => open)
  const all = shownParts(parts, { show: 'messages' }).flatMap((p) => p.conversations.flatMap((c) => c.entries))
  const drawn = shownParts(parts, view).flatMap((p) => (p.current || view.open.has(p.session.id) ? p.conversations.flatMap((c) => c.entries) : []))
  const waiting = drawn.flatMap((e) => (e.t === 'run' ? e.items : [])).filter((i) => i.t === 'message' && i.m.waiting).length
  return { participants: participantsOf(all), unanswered: waiting }
}

/** The bar's choice of what the brief draws: everything, or only its messages. @since 2.177 */
export const briefShowHtml = (show: BriefShow) =>
  choiceHtml({ label: 'Show', value: show, attrs: 'data-brief-show',
    options: BRIEF_SHOWS.map((s) => ({ value: s, label: BRIEF_SHOW_LABEL[s], tip: BRIEF_SHOW_MEANS[s] })) })

/** How many participants the bar names before the rest are counted. */
const WITH_SHOWN = 4

/**
 * The participants of a brief's messages, each a button that draws only the messages with it (`data-brief-with`),
 * pressed while it does; past the first four, "N more" shows the rest (`data-brief-with-more`, `all`). @since 2.177
 */
export const briefWithHtml = (participants: { key: string; by: Author; n: number }[], chosen: string | undefined, all: boolean, face: (by: Author) => string, d: Pick<BriefView, 'agent' | 'callsign'>) => {
  const kept = all ? participants : participants.filter((p, i) => i < WITH_SHOWN || p.key === chosen)
  const rest = participants.length - kept.length
  const name = (by: Author) => authorName(by, d)
  return `<div class="brief-with" role="group" aria-label="Participants">${kept.map((p) => `<button type="button" class="with" data-brief-with="${esc(p.key)}" aria-pressed="${p.key === chosen}" aria-label="${esc(`${name(p.by)}, ${plural(p.n, 'message')}`)}"><span class="worker-face av" aria-hidden="true">${face(p.by)}</span><span class="who" data-tip="${esc(name(p.by))}">${esc(name(p.by))}</span><span class="n">${p.n}</span></button>`).join('')}${
    rest || all ? `<button type="button" class="with more" data-brief-with-more aria-expanded="${all}">${all ? 'Fewer' : `${rest} more`}</button>` : ''}</div>`
}

/** The bar's count of messages the worker hasn't answered, pressed to go to the next (`data-brief-unanswered`). @since 2.177 */
export const briefUnansweredHtml = (n: number) =>
  n ? `<button type="button" class="brief-unanswered" data-brief-unanswered aria-label="${esc(`${plural(n, 'message')} not answered: go to the next`)}"><span class="lamp working"></span>${n} not answered</button>` : ''

/** The brief, each earlier session's conversations drawn as `drawsFold` says from whether its fold is open. */
function briefDrawn(view: BriefView, drawsFold: (open: boolean) => boolean) {
  const { briefs, agent, callsign, said, open, expanded = new Set(), markdown = 'rendered', adds, acts, openTools = new Set(), tools, opens, scope } = view
  const parts = drawnParts(view, drawsFold)
  const d: Drawing = { agent, callsign, said, expanded, raw: markdown === 'raw', acts, adds, openTools, tools, opens, face: view.face ?? defaultFace, more: view.more, continues: !!view.continues, now: view.now ?? Date.now(), scope, messagesHref: view.messagesHref, foldAcked: view.show !== 'messages' }
  const empty = view.empty ?? 'Nothing here yet. Its prompts, its work and its answers show here as they come.'
  if (!parts.some((p) => p.conversations.some((c) => c.brief.turns.length))) return `<div class="brief-view"><p class="empty">${empty}</p></div>`
  if (view.show === 'messages' && !parts.some((p) => p.conversations.some((c) => c.entries.length)))
    return `<div class="brief-view"><p class="empty">No messages${view.with ? ' with them' : ''} yet. Choose Everything to see its work.</p></div>`
  return `<div class="brief-view" role="feed" aria-label="${esc(`${callsign ?? agent}'s brief`)}">${parts.map((p) =>
    p.current ? p.conversations.map((c) => conversationHtml(c, d)).join('') : earlierHtml(p, briefs, open.has(p.session.id), drawsFold(open.has(p.session.id)), d)).join('')}</div>`
}

/**
 * Folds the words drawn in `root` past `FOLD_LINES` rendered lines, saying how many lines they hold: run when the
 * stream's width changes, since lines are counted as drawn, and when something in the words changes their height
 * outside a draw (a picture loading); after each draw, `measureNewFolds`. @since 2.169
 */
export function measureFolds(root: ParentNode) {
  foldAll([...root.querySelectorAll<HTMLElement>('.said[data-fold]')])
}

/**
 * Folds the words drawn in `root` that no measure has counted as they read now, past `FOLD_LINES` rendered lines: run
 * after each draw, so a draw counts only the words it brought or changed, and `measureFolds` when the stream's width
 * changes. Counting lays out the words counted, which a long brief skips while they are out of view. Words counted
 * before keep their count through a morph that drew their "Show all" again. @since 2.%NEXT:tower%
 */
export function measureNewFolds(root: ParentNode) {
  const said = [...root.querySelectorAll<HTMLElement>('.said[data-fold]')]
  foldAll(said.filter((s) => s.dataset.measured !== measuredAs(s)))
  for (const s of said) {
    const count = s.querySelector<HTMLElement>('[data-lines]')!
    if (s.hasAttribute('data-long') && !count.textContent) count.textContent = s.dataset.lineCount!
  }
}

const wordsOf = (said: HTMLElement) => said.querySelector<HTMLElement>(':scope > .words')!

/** What words were counted as: rendered or raw, and how many characters they hold. */
const measuredAs = (said: HTMLElement) => `${wordsOf(said).className} ${wordsOf(said).textContent!.length}`

/** Counts each of `said`'s rendered lines, every count read before any fold is written, so the page lays out once. */
function foldAll(said: HTMLElement[]) {
  const counted = said.map((s) => {
    const words = wordsOf(s)
    let prose = words.scrollHeight
    for (const shots of words.querySelectorAll<HTMLElement>('[data-image-count]')) prose -= shots.offsetHeight
    return Math.round(prose / parseFloat(getComputedStyle(words).lineHeight))
  })
  said.forEach((s, i) => {
    const lines = counted[i]!
    const long = lines > FOLD_LINES + FOLD_SLACK
    s.dataset.measured = measuredAs(s)
    s.dataset.lineCount = String(lines)
    s.toggleAttribute('data-long', long)
    if (long) s.querySelector<HTMLElement>('[data-lines]')!.textContent = String(lines)
  })
}

/**
 * Lets the browser skip the entries drawn in `root` while they are out of view, each once it has been laid out at its
 * real size: run after each draw. An entry is marked `data-settled` two frames after it was first drawn, once the
 * browser remembered its size (`contain-intrinsic-size: auto`), so an entry coming back into view comes back at the size
 * it had, and scrolling up through a long brief never moves what is read. An entry with no box then, drawn while the
 * stream is hidden, is left for a later call, drawn whole meanwhile. @since 2.%NEXT:tower%
 */
export function settleEntries(root: ParentNode) {
  const fresh = [...root.querySelectorAll<HTMLElement>('.brief-conv > [data-owned="attributes"]:not([data-settled])')]
  if (!fresh.length) return
  requestAnimationFrame(() => requestAnimationFrame(() => {
    for (const entry of fresh) if (entry.checkVisibility()) entry.toggleAttribute('data-settled', true)
  }))
}

/** Ticks the live timers drawn in `root` to `now`. @since 2.169 */
export function tickSince(root: ParentNode, now: number) {
  for (const el of root.querySelectorAll<HTMLElement>('[data-since]')) el.textContent = running(now - Number(el.dataset.since))
}

/** Scoped under `.brief-view`, the bar's parts (`briefWithHtml`, `briefUnansweredHtml`) under `.brief-bar`; reads the design's tokens from `/design.css`, `look.css` draws `.worker-face`, and `markdownCss` sets the words. */
export const briefCss = `.brief-view { --gut: 36px; display: flex; flex-direction: column; padding-bottom: var(--sp-m); font: var(--fs-l)/1.55 var(--ui); color: var(--ink); container: brief / inline-size; }
.brief-view .empty { margin: var(--sp-xl) 0; color: var(--muted); }
.brief-view .sep { position: relative; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: var(--sp-s); margin: var(--sp-l) 0 var(--sp-xs); color: var(--muted); font: 700 var(--fs-s)/1.4 var(--ui); }
.brief-view .sep::before { content: ''; position: absolute; inset: 50% 0 auto; border-top: 1px solid var(--line); }
.brief-view .sep > span { position: relative; padding: 1px var(--sp-l); border: 1px solid var(--line); border-radius: var(--radius-pill); background: var(--panel); }
.brief-view .sep > .brief-adds { padding: 0 var(--sp-xs); border: 0; border-radius: 0; }
.brief-view .brief-adds { display: inline-flex; flex-wrap: wrap; align-items: center; gap: var(--sp-2xs); font-weight: 400; }
.brief-view .brief-session > summary { list-style: none; cursor: pointer; }
.brief-view .brief-session > summary::-webkit-details-marker { display: none; }
.brief-view .brief-session > summary .icon { width: 12px; height: 12px; margin-right: var(--sp-2xs); vertical-align: -1px; transform: rotate(-90deg); }
.brief-view .brief-session[open] > summary .icon { transform: none; }
.brief-view .brief-session > summary:hover > span { color: var(--ink); }
.brief-view .idle { color: var(--faint); font-weight: 400; font-style: italic; }
.brief-view .earlier { align-self: center; margin: 0 0 var(--sp-s); padding: var(--sp-2xs) var(--sp-m); border: 0; border-radius: var(--radius-control); background: none; color: var(--accent); font: 700 var(--fs-s)/1.4 var(--ui); cursor: pointer; }
.brief-view .earlier:hover { background: var(--hover); }
.brief-view .brief-conv > [data-owned] { contain-intrinsic-size: auto none; }
.brief-view .brief-conv > [data-settled]:not(:last-child, :hover, :focus-within) { content-visibility: auto; }
.brief-view .run { display: grid; grid-template-columns: var(--gut) minmax(0, 1fr); column-gap: var(--sp-m); padding: var(--sp-s) 0; }
.brief-view .run > .av { width: 32px; height: 32px; }
.brief-view .run-body { min-width: 0; }
.brief-view .meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 var(--sp-s); line-height: 1.3; }
.brief-view .meta .who { max-width: 20ch; overflow: hidden; text-overflow: ellipsis; color: var(--ink); font: 700 var(--fs-l)/1.3 var(--ui); white-space: nowrap; }
.brief-view .meta .when { color: var(--faint); font-size: var(--fs-s); font-variant-numeric: tabular-nums; white-space: nowrap; }
.brief-view .meta .where { color: var(--muted); font-size: var(--fs-s); }
.brief-view .meta .mention { color: var(--accent); white-space: nowrap; }
.brief-view .said { position: relative; min-width: 0; }
.brief-view .said + .said, .brief-view .run-body > :is(.tool-run, .shown) + .said { margin-top: var(--sp-xs); }
.brief-view .words { max-width: 80ch; overflow-wrap: anywhere; }
.brief-view .words.md > :first-child { margin-top: 0; } .brief-view .words.md > :last-child { margin-bottom: 0; }
.brief-view .raw { white-space: pre-wrap; font: var(--fs-m)/1.55 var(--mono); font-variant-ligatures: none; }
.brief-view .said[data-long]:not(:has(> .more[aria-expanded="true"])) > .words { max-height: ${FOLD_LINES}lh; overflow: hidden; mask-image: linear-gradient(#000 70%, transparent); }
.brief-view .more { display: none; margin-top: var(--sp-2xs); padding: 0; border: 0; border-radius: var(--radius-s); background: none; font: 700 var(--fs-s)/1.4 var(--ui); color: var(--accent); cursor: pointer; }
.brief-view .said[data-long] > .more { display: inline-block; }
.brief-view .more .hide, .brief-view .more[aria-expanded="true"] .show { display: none; } .brief-view .more[aria-expanded="true"] .hide { display: inline; }
.brief-view .meta .where .ref, .brief-view .x-line .ref { color: var(--accent); font-weight: 700; text-decoration: none; white-space: nowrap; }
.brief-view .meta .where .ref.place, .brief-view .x-line .ref.place { white-space: normal; overflow-wrap: anywhere; }
.brief-view a.ref:hover { text-decoration: underline; }
.brief-view .meta .label { color: var(--ink); font-size: var(--fs-s); }
.brief-view .meta .cleared { display: inline-flex; align-self: center; color: var(--muted); }
.brief-view .meta .cleared .icon { width: 12px; height: 12px; }
.brief-view .fate { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-2xs) var(--sp-s); margin-top: var(--sp-2xs); color: var(--muted); font-size: var(--fs-s); }
.brief-view .fate .react { font-variant-numeric: tabular-nums; white-space: nowrap; }
.brief-view .fate .dot { color: var(--faint); }
.brief-view .fate .waiting { display: inline-flex; align-items: center; gap: var(--sp-xs); color: var(--ink); white-space: nowrap; }
.brief-view .fate .waiting .lamp { width: 7px; height: 7px; }
.brief-view .fate .waiting .since { font: inherit; color: inherit; }
.brief-view details.acked { position: relative; padding: var(--sp-2xs) 0; }
.brief-view details.acked[open] { padding: var(--sp-s) 0; }
.brief-view details.acked > summary { display: grid; grid-template-columns: var(--gut) minmax(0, 1fr); column-gap: var(--sp-m); align-items: center; list-style: none; cursor: pointer; }
.brief-view details.acked > summary::-webkit-details-marker { display: none; }
.brief-view details.acked > summary > .a-av { display: grid; justify-items: center; zoom: calc(2 / 3); }
.brief-view .a-line { display: flex; align-items: baseline; gap: var(--sp-s); min-width: 0; font-size: var(--fs-m); line-height: 1.4; }
.brief-view .a-line .who { flex: none; max-width: 20ch; overflow: hidden; text-overflow: ellipsis; color: var(--ink); font-weight: 700; white-space: nowrap; }
.brief-view .a-line .a-text { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); }
.brief-view .a-line .a-fate { flex: none; color: var(--muted); font-size: var(--fs-s); white-space: nowrap; }
.brief-view .a-line .a-fate .dot { margin: 0 var(--sp-2xs); color: var(--faint); }
.brief-view .a-line .cleared { flex: none; display: inline-flex; align-self: center; color: var(--muted); }
.brief-view .a-line .cleared .icon { width: 12px; height: 12px; }
.brief-view .a-line .when { flex: none; margin-left: auto; color: var(--faint); font-size: var(--fs-s); font-variant-numeric: tabular-nums; white-space: nowrap; }
.brief-view details.acked > summary:hover .a-text { color: var(--ink); }
.brief-view details.acked > summary > .meta, .brief-view details.acked[open] > summary > .a-line { display: none; }
.brief-view details.acked[open] > summary > .meta { display: flex; grid-column: 2; }
.brief-view details.acked[open] > summary > .a-av { position: absolute; top: var(--sp-s); left: 0; zoom: 1; }
.brief-view .a-body { margin-left: calc(var(--gut) + var(--sp-m)); }
.brief-bar .brief-with { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-2xs); min-width: 0; }
.brief-bar .with { display: inline-flex; align-items: center; gap: var(--sp-xs); min-height: 28px; padding: 0 var(--sp-s) 0 var(--sp-2xs); border: 0; border-radius: var(--radius-control); background: none; color: var(--ink); font: var(--fs-s)/1.3 var(--ui); white-space: nowrap; cursor: pointer; }
.brief-bar .with:hover { background: var(--hover); }
.brief-bar .with[aria-pressed="true"] { background: var(--selected-fill); }
.brief-bar .with .av { width: 20px; height: 20px; }
.brief-bar .with .who { max-width: 16ch; overflow: hidden; text-overflow: ellipsis; }
.brief-bar .with .n { color: var(--muted); font-variant-numeric: tabular-nums; }
.brief-bar .with.more { padding-left: var(--sp-s); color: var(--muted); }
.brief-bar .brief-unanswered { display: inline-flex; align-items: center; gap: var(--sp-xs); min-height: 28px; padding: 0 var(--sp-s); border: 0; border-radius: var(--radius-control); background: none; color: var(--ink); font: 700 var(--fs-s)/1.3 var(--ui); white-space: nowrap; cursor: pointer; }
.brief-bar .brief-unanswered:hover { background: var(--hover); }
.brief-bar .brief-unanswered .lamp { width: 8px; height: 8px; }
.brief-bar :is(.with, .brief-unanswered):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.brief-view .acts { position: absolute; top: -26px; right: 0; z-index: 1; display: flex; align-items: center; gap: var(--sp-2xs); padding: 2px; border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--panel); opacity: 0; pointer-events: none; }
.brief-view .said:is(:hover, :focus-within) > .acts { opacity: 1; pointer-events: auto; }
.brief-view .acts .act-list { display: flex; align-items: center; gap: var(--sp-2xs); }
.brief-view .acts .icon-btn { min-width: 24px; min-height: 24px; }
.brief-view .acts .more-acts { display: none; }
.brief-view details.tool-run { min-width: 0; margin: var(--sp-2xs) 0; }
.brief-view details.tool-run > summary { display: inline-flex; align-items: baseline; gap: var(--sp-xs); max-width: 100%; padding: 1px var(--sp-xs) 1px 0; border-radius: var(--radius-control); color: var(--muted); font: var(--fs-s)/1.5 var(--ui); list-style: none; cursor: pointer; }
.brief-view details.tool-run > summary::-webkit-details-marker { display: none; }
.brief-view details.tool-run > summary:hover { color: var(--ink); }
.brief-view details.tool-run > summary .icon { width: 12px; height: 12px; align-self: flex-start; margin-top: .3em; transform: rotate(-90deg); }
.brief-view details.tool-run[open] > summary .icon { transform: none; }
.brief-view details.tool-run > summary > span { min-width: 0; overflow-wrap: anywhere; }
.brief-view details.tool-run .tools { color: var(--ink); }
.brief-view .amiss { color: var(--broken-text); font-weight: 700; white-space: nowrap; }
.brief-view .amiss.abandoned { color: var(--muted); }
.brief-view .amiss .lamp { width: 7px; height: 7px; margin-right: 3px; vertical-align: 1px; }
.brief-view .calls { display: grid; grid-template-columns: minmax(0, 1fr); }
.brief-view details.tool { min-width: 0; }
.brief-view details.tool > summary { display: flex; align-items: baseline; gap: var(--sp-s); min-width: 0; padding: 1px 0; color: var(--muted); font: var(--fs-s)/1.5 var(--ui); list-style: none; cursor: pointer; }
.brief-view details.tool > summary::-webkit-details-marker { display: none; }
.brief-view details.tool > summary:hover .line { color: var(--ink); }
.brief-view :is(details.tool > summary, .live-calls li) .lamp { width: 7px; height: 7px; align-self: center; }
.brief-view :is(details.tool > summary, .live-calls li) .desc { flex: 0 1 auto; min-width: 6ch; max-width: 55%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.brief-view details.tool .desc { color: var(--ink); }
.brief-view :is(details.tool > summary, .live-calls li) .what { flex: 1; display: flex; align-items: baseline; gap: var(--sp-s); min-width: 0; white-space: nowrap; }
.brief-view :is(details.tool, .live-calls) .what .tool { flex: none; color: var(--ink); font-weight: 700; }
.brief-view :is(details.tool, .live-calls) .what .arg { min-width: 0; overflow: hidden; text-overflow: ellipsis; padding: 0; background: none; color: var(--muted); font: var(--fs-s)/1.5 var(--mono); }
.brief-view details.tool .ended { flex: none; color: var(--faint); font: var(--fs-xs)/1.5 var(--mono); font-variant-numeric: tabular-nums; }
.brief-view details.tool:is(.error, .denied) .ended { color: var(--broken-text); font-weight: 700; }
.brief-view .tool-body { margin: var(--sp-2xs) 0 var(--sp-m); padding: var(--sp-m) var(--sp-l); border: 1px solid var(--line); border-radius: var(--radius-card); background: var(--panel-2); font-size: var(--fs-s); }
.brief-view .tool-input { display: grid; grid-template-columns: minmax(0, max-content) minmax(0, 1fr); gap: var(--sp-2xs) var(--sp-l); margin: 0; }
.brief-view .tool-input dt { color: var(--muted); font: 700 var(--fs-xs)/1.8 var(--ui); }
.brief-view .tool-input dd { margin: 0; min-width: 0; }
.brief-view .tool-body pre { margin: 0; max-height: 24em; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; font: var(--fs-s)/1.5 var(--mono); }
.brief-view .tool-ended { margin: var(--sp-s) 0 0; color: var(--muted); }
.brief-view .tool-body pre.tool-error { margin-top: var(--sp-xs); color: var(--broken-text); }
.brief-view .none { margin: .4em 0; color: var(--faint); font-style: italic; }
.brief-view .shown { display: grid; justify-items: start; max-width: min(100%, 520px); margin: var(--sp-xs) 0; padding: var(--sp-2xs); border: 1px solid var(--line); border-radius: var(--radius-card); }
.brief-view .shown-step { box-sizing: border-box; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: var(--sp-s); width: 100%; min-height: 32px; padding: 0 var(--sp-s); border: 0; border-radius: var(--radius-control); background: none; color: var(--ink); font: 700 var(--fs-m)/1.3 var(--ui); text-align: start; }
.brief-view .shown-step > .icon { width: var(--icon-m); height: var(--icon-m); color: var(--muted); }
.brief-view .shown-step > .name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.brief-view .shown-step > .when { color: var(--faint); font: 400 var(--fs-s)/1.3 var(--ui); white-space: nowrap; }
.brief-view button.shown-step { cursor: pointer; }
.brief-view button.shown-step:hover { background: var(--hover); }
.brief-view .live { margin: 0 0 var(--sp-s) calc(var(--gut) + var(--sp-m)); }
.brief-view .run-body > .live { margin: 0; }
.brief-view .live-calls { margin: 0; padding: 0; list-style: none; }
.brief-view .live-calls li { display: flex; align-items: baseline; gap: var(--sp-s); padding: 1px 0; color: var(--muted); font-size: var(--fs-s); }
.brief-view .live-calls .running .desc { color: var(--ink); font-weight: 700; }
.brief-view .live-calls li > .since { margin-left: auto; }
.brief-view .live-calls :is(.error, .denied) .what .tool { color: var(--broken-text); }
.brief-view .since { color: var(--faint); font: var(--fs-xs)/1.5 var(--mono); font-variant-numeric: tabular-nums; white-space: nowrap; }
.brief-view .stopped { display: grid; grid-template-columns: var(--gut) minmax(0, 1fr); column-gap: var(--sp-m); padding: var(--sp-xs) 0; color: var(--muted); font-size: var(--fs-s); }
.brief-view .stopped .gut { display: grid; place-items: center; height: 1.5em; }
.brief-view .stopped p { margin: 0; }
.brief-view .stopped b { color: var(--broken-text); }
.brief-view .prompted { display: grid; grid-template-columns: var(--gut) minmax(0, 1fr); column-gap: var(--sp-m); padding: var(--sp-xs) 0; color: var(--muted); font-size: var(--fs-s); }
.brief-view .prompted .gut { display: grid; place-items: center; height: 1.6em; }
.brief-view .prompted .gut .icon { width: 14px; height: 14px; }
.brief-view .p-line { display: flex; align-items: baseline; gap: var(--sp-xs); max-width: 100%; min-width: 0; padding: 0; border: 0; background: none; color: inherit; font: inherit; line-height: 1.6; text-align: left; cursor: pointer; }
.brief-view .p-line .p-what { flex: none; white-space: nowrap; }
.brief-view .p-line .p-said { display: contents; }
.brief-view .p-line[aria-expanded="true"] .p-said { display: none; }
.brief-view .p-line .p-exit { flex: none; white-space: nowrap; }
.brief-view .p-line .p-text { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.brief-view .p-line .dot { flex: none; color: var(--faint); }
.brief-view .p-line .when { flex: none; color: var(--faint); font-variant-numeric: tabular-nums; white-space: nowrap; }
.brief-view .p-line:hover .p-text, .brief-view .p-line:hover .p-what { color: var(--ink); }
.brief-view .p-line[aria-expanded="false"] + .p-whole { display: none; }
.brief-view .p-whole { margin-top: var(--sp-xs); color: var(--ink); font-size: var(--fs-m); }
.brief-view .p-whole .raw { white-space: pre-wrap; overflow-wrap: anywhere; font: var(--fs-s)/1.5 var(--mono); }
.brief-view .link { padding: 0; border: 0; background: none; color: var(--accent); font: inherit; cursor: pointer; }
.brief-view .link:hover { text-decoration: underline; }
.brief-view :is(summary, button, .more):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
@container brief (max-width: 559px) {
  .brief-view :is(.run, details.acked > summary) { column-gap: var(--sp-s); }
  .brief-view .a-body { margin-left: calc(var(--gut) + var(--sp-s)); }
  .brief-view .live { margin-left: calc(var(--gut) + var(--sp-s)); }
  .brief-view .live-calls li { flex-wrap: wrap; row-gap: 0; }
  .brief-view .live-calls li > .desc { flex: 1; max-width: none; }
  .brief-view .live-calls li:has(> .desc) > .what { order: 1; flex-basis: 100%; padding-left: calc(7px + var(--sp-s)); }
  .brief-view details.tool.ok .ended { display: none; }
  .brief-view .tool-input { grid-template-columns: minmax(0, 1fr); }
  .brief-view .tool-input dd + dt { margin-top: var(--sp-xs); }
}
@media (hover: none) {
  .brief-view .acts { top: -6px; padding: 0; border-color: transparent; background: none; opacity: 1; pointer-events: auto; }
  .brief-view .acts .more-acts { display: inline-grid; min-width: 44px; min-height: 44px; }
  .brief-view .acts .act-list { display: none; }
  .brief-view .acts.open .act-list { position: absolute; top: 100%; right: 0; display: flex; padding: 2px; border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--panel); }
  .brief-view .acts .act-list .icon-btn { min-width: 44px; min-height: 44px; }
  .brief-view .said > .words { padding-right: 44px; }
}
@media (pointer: coarse) {
  .brief-view :is(details.tool, details.tool-run, .brief-session) > summary { min-height: 44px; align-items: center; padding-block: 0; }
  .brief-view details.tool-run > summary .icon { align-self: center; margin-top: 0; }
  .brief-view :is(.earlier, .more, .shown-step, .link) { min-height: 44px; }
  .brief-view details.acked > summary { min-height: 44px; }
  .brief-view details.acked[open] > summary { min-height: 0; padding-block: 12px; margin-block: -12px; }
  .brief-bar :is(.with, .brief-unanswered) { min-height: 44px; }
  .brief-view .more { display: none; align-items: center; } .brief-view .said[data-long] > .more { display: inline-flex; }
}`
