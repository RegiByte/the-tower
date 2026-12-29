import type { BlockedKind } from '../bridge/blocked.ts'
import type { Card, Unresumable } from '../bridge/board.ts'
import type { Attention } from '../bridge/life.ts'
import type { Status } from '../bridge/status.ts'
import { esc, plain } from './format.ts'

/** A worker's status in words: its attention, status, lamp and glyph, and the gist of what it is up to. */

/**
 * The status vocabulary every renderer draws a worker's state from: the word (`statusName`, `statusWord` short), and
 * the colour, its attention's palette token (`palettes[scheme][attention]`, the attention's class in design.ts). Red,
 * `needs`, is only a worker that needs you: a screen, a question or a permission. An unread answer is `ready`, a wait
 * drawn calm: loud only in the count of waits and the keys that walk them.
 */
export const STATUS_NAME: Record<Status, string> = {
  booting: 'booting', blocked: 'blocked', idle: 'idle', working: 'working', needs_input: 'needs you', watching: 'watching', done: 'done', failed: 'failed', exited: 'exited', lost: 'lost',
}

/** A worker's attention in a word, as a count of workers or a legend names it. */
export const ATTENTION_NAME: Record<Attention, string> = { needs: 'needs you', ready: 'done', working: 'working', quiet: 'quiet', broken: 'failed' }

/** What puts a worker in each attention, for a count's tooltip and a legend. */
export const ATTENTION_MEANS: Record<Attention, string> = {
  needs: "held by one of Claude's screens (workspace trust, sign-in) or asking permission for a tool: it goes on only once you answer",
  ready: 'its turn ended with an answer nobody has read: nothing it started can wake it, and nobody has typed to it since. Typing to it reads it. An answer for the worker that hired it reads done too, and waits on that worker',
  working: 'booting, or in a turn: thinking, running tools or compacting',
  quiet: 'nothing for you: at its prompt, its answer read, watching (a background task or a /loop it started will wake it, and its lamp breathes), exited, or stopped with the host and resumable',
  broken: "its last turn failed (an API error or a refusal), it was lost: the host no longer runs it and it never logged an exit, or its log holds an event the tower can't read, and its facts stop there",
}

/** The count of what needs you on the board but the extensions' asks, by `waitsOnYouOf`. */
export const WAITING_NAME = 'waiting on you'
/** What counts as waiting on you, in words, for a tip. */
export const WAITING_MEANS = 'what holds until you act: a screen or a question to answer, a failure, a worker stranded on duty, a message to you. A worker that finished its answer is listed apart, under Finished, and not counted. What you dismissed, on any device, is out of the count. N goes to the next one. Its lamp takes the colour of the loudest wait'

/** Counts of workers by attention are over the workers on duty (`Card.onDuty`). */
export const ON_DUTY_MEANS = 'counted over the workers on duty: running, or stopped and resumable'

/** A legend of the counts by status, as two cells a row (a chip, then its meaning) for a grid of two columns. */
export const statusLegendHtml = () =>
  `<span class="chip quiet"><span class="lamp"></span>${WAITING_NAME}</span><span>${esc(WAITING_MEANS)}</span>` +
  (['needs', 'ready', 'working', 'quiet', 'broken'] as Attention[])
    .map((a) => `<span class="chip ${a}"><span class="lamp"></span>${ATTENTION_NAME[a]}</span><span>${esc(ATTENTION_MEANS[a])}</span>`).join('')

/**
 * The classes a worker's lamp, pill or row takes: its attention, and `watching` while something it started can wake it,
 * a quiet lamp that breathes.
 */
export const lampOf = (c: Card) => (c.status === 'watching' ? `${c.attention} watching` : c.attention)

/** What a stuck worker's status says on hover. */
export const STUCK_TITLE = 'working with no word from Claude for 20 minutes: a hung tool, or a long build'

/** Why a past worker can't be resumed, in a word or two: history, said quietly. */
export const UNRESUMABLE_NAME: Record<Unresumable, string> = { outside: 'outside the floor', gone: 'folder gone' }

/** Why a past worker can't be resumed, in full, for a tip. */
export const UNRESUMABLE_TITLE: Record<Unresumable, string> = {
  outside: "can't be resumed: its folder is no longer one of its floor's directories",
  gone: "can't be resumed: its worktree's folder is gone, and can't be recut by itself",
}

/**
 * A stranded worker is `lost` (broken: it never logged an exit) or `stopped` (quiet: with the host, or killed from
 * outside the tower), as its colour says, until the user lets it go, `mid-turn` when it was cut off (`cutOff`). A leaving worker is `going home` too.
 */
export const statusName = (c: Pick<Card, 'status' | 'broken' | 'stranded' | 'letGoAt' | 'cutOff' | 'unresumable' | 'waitsOn' | 'stuck' | 'leaving'>) =>
  c.broken ? 'broken' : c.stranded ? `${c.letGoAt !== undefined ? 'let go' : c.status === 'lost' ? 'lost' : 'stopped'}${c.cutOff ? ' mid-turn' : ''}, ${c.unresumable ? UNRESUMABLE_NAME[c.unresumable] : 'resumable'}` : c.waitsOn ? `waiting on ${c.waitsOn.callsign}` : `${c.stuck ? 'stuck' : STATUS_NAME[c.status]}${c.leaving ? ', going home' : ''}`

/** A worker's status in a word or two, for a row that has no room for more: a stranded worker is `stranded`, its `statusName` on hover. */
export const statusWord = (c: Card) => (c.stranded && !c.broken ? (c.letGoAt !== undefined ? 'let go' : 'stranded') : statusName(c))

/** A status as one glyph over a worker: a question (a screen's, too), a failure, an outcome nobody has looked at, or a doze; none while at work or stranded. */
export const bubbleOf = (c: Card) => (c.broken ? '×' : c.stranded ? '' : c.status === 'needs_input' || c.status === 'blocked' ? '?' : c.waiting && c.status === 'failed' ? '×' : c.waiting ? '!' : c.status === 'idle' ? 'z' : '')

/** The conversation a resume continues: the latest one Claude saved. */
export const current = <T>(c: { conversations: T[] }) => c.conversations.at(-1)

const LOUDNESS: Attention[] = ['needs', 'broken', 'ready', 'working', 'quiet']

/** What a count of workers is coloured by: the loudest of their attentions, in the order waits are gone to; none of none. */
export const loudest = (cards: Card[]) => LOUDNESS.find((a) => cards.some((c) => c.attention === a))

/**
 * One line of what a worker is up to: what its turn failed with, the tool it asks for, its compaction, the tool it runs, the prompt it works on,
 * else Claude's latest answer, else the prompt it was given.
 */
export type Gist = { kind: 'broken' | 'blocked' | 'asks' | 'compacts' | 'runs' | 'answer' | 'prompt'; text: string }

/** Why a broken worker's facts stopped: the event its log can't be read past, and the error it raised. */
export const brokenText = (c: Pick<Card, 'broken'>) =>
  c.broken!.code === 'header' ? `log unreadable from its start: ${c.broken!.message}` : `log unreadable past a${c.broken!.code === 'h' ? ' hook' : 'n event'} (${new Date(c.broken!.at).toLocaleTimeString()}): ${c.broken!.message}`

/** What the user does about a broken worker. */
const HEADER_BROKEN_DOES = "Nothing of it is read, so it has no status, cost or conversation, and nothing resumes it. It still runs if the host runs it: drive it or kill it. Restoring the log's first line by hand brings it back at the next start."

export const BROKEN_DOES =
  "Nothing after that event is read, so its status, cost and answers stand as they were. It still runs if the host runs it: drive it, or kill it and resume its conversation, which starts a new log."

/** What a worker's status says on hover. */
export const statusTitle = (c: Card) => (c.broken ? `${brokenText(c)}. ${c.broken.code === 'header' ? HEADER_BROKEN_DOES : BROKEN_DOES}` : c.stuck ? STUCK_TITLE : statusName(c))

/** What a screen that blocks a worker asks of you. */
export const BLOCKED_TEXT: Record<BlockedKind, string> = {
  trust: 'Claude asks whether to trust this folder and any repository it is in: answer on its screen',
  login: 'Claude needs signing in on this machine: answer on its screen',
}

/** What a worker that asks a question or wants its plan approved asks for: `a question`, `3 questions`; `undefined` for a permission, said by its tool. */
const askedFor = (c: Pick<Card, 'status' | 'asks'>): string | undefined => {
  if (c.status !== 'needs_input' || !c.asks) return undefined
  if (c.asks.kind === 'question') return (c.asks.questions ?? 1) > 1 ? `${c.asks.questions} questions` : 'a question'
  return c.asks.kind === 'plan' ? 'a plan to approve' : undefined
}

/**
 * What a worker asks you, after its name: `asks you 3 questions`, `asks you to approve a plan`; `undefined` for a
 * permission, which its tool says. @since 2.90
 */
export const asksYou = (c: Card): string | undefined => (c.asks?.kind === 'plan' && askedFor(c) ? 'asks you to approve a plan' : askedFor(c) && `asks you ${askedFor(c)}`)

type GistCard = Pick<Card, 'status' | 'broken' | 'startFailure' | 'eventsLost' | 'failure' | 'blocked' | 'tool' | 'asks' | 'compacting'> & {
  conversations: Pick<Card['conversations'][number], 'prompt' | 'answer'>[]
}

/** A worker in one line, what matters most of it now (`Gist`); none while there is nothing to say. */
export function gistOf(c: GistCard): Gist | undefined {
  const conv = current(c)
  if (c.broken) return { kind: 'broken', text: brokenText(c) }
  if (c.startFailure) return { kind: 'broken', text: c.startFailure }
  if (c.eventsLost) return { kind: 'broken', text: c.eventsLost }
  if (c.failure) return { kind: 'broken', text: c.failure }
  if (c.blocked) return { kind: 'blocked', text: BLOCKED_TEXT[c.blocked] }
  if (c.status === 'needs_input' && c.tool) return { kind: 'asks', text: askedFor(c) ?? c.tool }
  if (c.compacting) return { kind: 'compacts', text: 'compacting the conversation' }
  if (c.status === 'working' && c.tool) return { kind: 'runs', text: c.tool }
  if (c.status !== 'working' && conv?.answer) return { kind: 'answer', text: plain(conv.answer) }
  return conv?.prompt ? { kind: 'prompt', text: plain(conv.prompt) } : undefined
}

/** What a worker says over its head while it works: once the turn ends, its gist speaks. */
export const speechOf = (c: Card): string[] => (c.status === 'working' && !c.broken ? c.says.map(plain) : [])

/** The mark before a gist, by its kind. */
export const GIST_MARK: Record<Gist['kind'], string> = { broken: '×', blocked: '⚠', asks: '⚠', compacts: '≡', runs: '⚙', answer: '↳', prompt: '❯' }

const gistPrefix = (c: Pick<Card, 'status'>, gist: Gist) => gist.kind === 'prompt' && c.status !== 'working' ? 'Prompt:' : ''

/** The gist as plain text. A prompt shown outside a working turn starts with `Prompt:`; an absent gist is empty. */
export const gistLine = (c: GistCard) => {
  const gist = gistOf(c)
  if (!gist) return ''
  const prefix = gistPrefix(c, gist)
  return prefix ? `${prefix} ${gist.text}` : gist.text
}

/** The escaped gist as HTML, with a muted prefix on a prompt shown outside a working turn. */
export const gistLineHtml = (c: Card) => {
  const gist = gistOf(c)
  if (!gist) return ''
  const prefix = gistPrefix(c, gist)
  return prefix ? `<span style="color: var(--faint)">${prefix}</span> ${esc(gist.text)}` : esc(gist.text)
}

/** A tool's name in bold followed by its target, both escaped. */
export const toolHtml = (tool: string) => {
  const [name, ...target] = tool.split(' ')
  return `<b>${esc(name)}</b> ${esc(target.join(' '))}`
}
