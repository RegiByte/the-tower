import type { Board, BoardMail, Card, FinishedWait, Wait, WaitReason } from '../bridge/board.ts'
import type { AskOpens, BoardAsk } from './extensions.ts'
import { cardsOf, dutyOrderIn, findCard, stepFrom } from './crews.ts'
import { VIEWER_KEYS } from './viewer.ts'

/**
 * Who waits on you and the offers open: what a viewer heeds, the order to go to them, what began and ended between
 * boards, and moving between workers.
 */

/**
 * What waits on the user, as every renderer counts and draws it. `needs`, what is held until they act, in the order to
 * go to them: the workers' screens, questions and failures (`waits`), the extensions' asks and the policies' offers
 * (`asks`), the workers on duty stranded while nobody meant it to (`stranded`), the messages pending for them (`mail`).
 * `finished`: the workers with an answer the user hasn't seen (`board.finished`), worth a look, nothing stuck: opening
 * the worker on any device or typing into it ends it. What the user dismissed (`board.dismissed`) is left out, and what
 * a snooze holds back (`snoozedKeys`). @since 2.194
 */
export type WaitsOnYou = { waits: Wait[]; asks: BoardAsk[]; stranded: Stranded[]; mail: BoardMail[]; finished: FinishedWait[] }

/** A worker on duty stranded while nobody meant it to, that holds no wait of `needs`: `key`, `stranded:<id>`, names it. @since 2.194 */
export type Stranded = { id: string; key: string; since: number }

/** The key a stranded worker is dismissed by. @since 2.194 */
export const strandedKey = (id: string) => `stranded:${id}`

/** Whether a wait holds its worker until the user acts: a screen, a question or a failure, never an answer. @since 2.194 */
export const holds = (w: Wait) => w.reason !== 'done'

/** The workers on `board` stranded on duty that hold no wait of `needs`, in the board's order. */
const strandedOn = (board: Board): Stranded[] => {
  const held = new Set(board.waiting.filter(holds).map((w) => w.id))
  return cardsOf(board)
    .filter((c: Card) => c.stranded && c.onDuty && !held.has(c.id))
    .map((c) => ({ id: c.id, key: strandedKey(c.id), since: c.enteredAt }))
}

/** The keys a dismissal of what is on `board` takes: its waits', its finished workers', its asks', its stranded workers'. @since 2.194 */
export const attentionKeys = (board: Pick<Board, 'floors' | 'waiting' | 'finished' | 'asks'>): string[] =>
  [...board.waiting.map((w) => w.key), ...board.finished.map((w) => w.key), ...board.asks.map((a) => a.key), ...strandedOn(board as Board).map((s) => s.key)]

/**
 * The keys a snooze holds back on `board` (`board.snoozed`): of each snoozed worker, its answer (its `done` wait and its
 * `finished` entry), and, under a snooze with a time, a wait that holds it or its stranding when that began by the time
 * it was snoozed, so a snoozed question waits till later. A snooze until it needs the user holds back only answers: a
 * question it already waits on would otherwise never be seen. What holds it after the snooze is heeded as ever.
 * @since 2.%NEXT:tower%
 */
export const snoozedKeys = (board: Board): string[] => {
  const at = new Map(board.snoozed.map((s) => [s.id, s.at]))
  const timed = new Map(board.snoozed.flatMap((s) => (s.until === undefined ? [] : [[s.id, s.at] as const])))
  const before = (id: string, since: number) => timed.has(id) && since <= timed.get(id)!
  return [
    ...new Set([
      ...board.waiting.filter((w) => w.reason === 'done' ? at.has(w.id) : before(w.id, w.since)).map((w) => w.key),
      ...board.finished.filter((w) => at.has(w.id)).map((w) => w.key),
      ...strandedOn(board).filter((s) => before(s.id, s.since)).map((s) => s.key),
    ]),
  ]
}

/** The snooze of the worker `id` standing on `board`, if it has one. @since 2.%NEXT:tower% */
export const snoozeOf = (board: Board, id: string) => board.snoozed.find((s) => s.id === id)

/** What waits on the user on `board`, what they dismissed and what a snooze holds back left out. @since 2.194 */
export const waitsOnYouOf = (board: Board): WaitsOnYou => {
  const dismissed = dismissedOn(board)
  const heeded = <T extends { key: string }>(xs: T[]) => xs.filter((x) => !dismissed.has(x.key))
  return { waits: heeded(board.waiting.filter(holds)), asks: heeded(board.asks), stranded: heeded(strandedOn(board)), mail: board.mail, finished: heeded(board.finished) }
}

/**
 * The call that marks the worker on `card` seen up to its turns, when `board` holds it finished: a renderer makes it
 * as the user opens the worker, on any device. None when nothing of it is unseen. @since 2.194
 */
export const seenCall = (board: Board, card: Card) =>
  board.finished.some((w) => w.id === card.id) ? (['marks/seen', { session: card.id, turns: card.turns }] as const) : undefined

/** The finished workers that began and those that ended between two boards, as `transitions` reads waits. @since 2.194 */
export const finishedTransitions = (prev: Board | undefined, next: Board): { began: FinishedWait[]; ended: FinishedWait[] } => (prev ? keyed(prev.finished, next.finished) : { began: [], ended: [] })

/** How many things need the user: the one count every renderer shows for "needs you". @since 2.194 */
export const needsCount = (a: WaitsOnYou) => a.waits.length + a.asks.length + a.stranded.length + a.mail.length

/** What is out of the user's way as `Heed` takes it: what they dismissed (`board.dismissed`) and what a snooze holds back (`snoozedKeys`, @since 2.%NEXT:tower%). @since 2.194 */
export const dismissedOn = (board: Board): ReadonlySet<string> => new Set([...board.dismissed, ...snoozedKeys(board)])

/** Who waits on you, in the order to go to them. */
export const waitingCards = (board: Board) => board.waiting.map((w) => findCard(board, w.id)!)

/**
 * Where each way of moving between workers goes from `id`; `waiting` (`nextWait` over the waits `heed` leaves) is unset
 * when nobody else waits.
 */
export const neighbours = (board: Board, id: string | undefined, heed: Heed) => neighboursIn(board, [], id, heed)

/** `neighbours`, stepping through the floors' crews in the viewer's `order` of worker keys (`dutyOrderIn`). @since 1.143 */
export const neighboursIn = (board: Board, order: readonly string[], id: string | undefined, heed: Heed) => {
  const to = nextWait(heededWaits(board, heed), heed.visited, id).to
  const duty = dutyOrderIn(board, order)
  return { prev: stepFrom(duty, id, -1), next: stepFrom(duty, id, 1), waiting: to && findCard(board, to.id) }
}
/** A way of moving between workers: to the one before, the one after, or the next that waits. */
export type Move = keyof ReturnType<typeof neighbours>

/**
 * What one viewer did about the waits on the board, keyed by `Wait.key`: `dismissed`, out of their way until the
 * worker's next wait (the board's `dismissed`, the user's marks, so every renderer on every device agrees: `dismissedOn`),
 * and `visited`, gone to in this round of `nextWait` (kept by each renderer).
 */
export type Heed = { dismissed: ReadonlySet<string>; visited: ReadonlySet<string> }

/** Where `tower.store` kept the waits a viewer dismissed, unread since 2.194: the board's `dismissed` holds them. */
export const DISMISSED_KEY = VIEWER_KEYS.dismissed

/** The waits a viewer hasn't dismissed, in the board's order: a `done` wait only while the board holds it finished (`board.finished`), unseen. */
export const heededWaits = (board: Board, heed: Pick<Heed, 'dismissed'>) => {
  const finished = new Set(board.finished.map((w) => w.key))
  return board.waiting.filter((w) => !heed.dismissed.has(w.key) && (holds(w) || finished.has(w.key)))
}

/** The asks of extensions a viewer hasn't dismissed, oldest first. */
export const heededAsks = (board: Board, heed: Pick<Heed, 'dismissed'>) => board.asks.filter((a) => !heed.dismissed.has(a.key))

/** What asks for you: a worker's wait, or an extension's ask (`board.asks`), a policy's slot offered among them. */
export type Attended = Wait | BoardAsk

/** Whether what waits is an extension's ask, not a worker. */
export const isAsk = (a: Attended): a is BoardAsk => 'cap' in a

/** Everything asking for you that a viewer heeds, in the order to go to them: the workers' waits, then the extensions' asks, the policies' offers among them. */
export const attentionOrder = (board: Board, heed: Pick<Heed, 'dismissed'>): Attended[] => [...heededWaits(board, heed), ...heededAsks(board, heed)]

/** The dismissed keys to store once `key` (a wait's or an ask's) is dismissed too: those that are over drop out. */
export const dismissing = (board: Board, dismissed: ReadonlySet<string>, key: string) =>
  [...board.waiting, ...board.asks].map((a) => a.key).filter((k) => k === key || dismissed.has(k))

/**
 * The waits that began and the waits that ended between two boards. On the first board a renderer sees nothing begins
 * or ends: what already waited when it opened is not news.
 */
export const transitions = (prev: Board | undefined, next: Board): { began: Wait[]; ended: Wait[] } => (prev ? keyed(prev.waiting, next.waiting) : { began: [], ended: [] })

/** The asks that began and the asks that ended between two boards, as `transitions` reads waits. */
export const askTransitions = (prev: Board | undefined, next: Board): { began: BoardAsk[]; ended: BoardAsk[] } => (prev ? keyed(prev.asks, next.asks) : { began: [], ended: [] })

/** Whether `a` is about the worker `id`: its wait, or an ask about its card. */
export const isAbout = (a: Attended, id: string | undefined) => id !== undefined && (isAsk(a) ? a.subject === `card:${id}` : a.id === id)

const keyed = <T extends { key: string }>(prev: T[], next: T[]) => {
  const before = new Set(prev.map((a) => a.key))
  const after = new Set(next.map((a) => a.key))
  return { began: next.filter((a) => !before.has(a.key)), ended: prev.filter((a) => !after.has(a.key)) }
}

/**
 * The next wait to go to from the worker `here`, round-robin: the first in `waits` that isn't `here`'s and wasn't
 * visited this round, and the visited keys to keep once there. `here`'s own wait counts as visited. When every other
 * wait was visited, a new round starts at the first.
 */
const nextWait = <T extends { key: string; id?: string }>(waits: T[], visited: ReadonlySet<string>, here: string | undefined): { to?: T; visited: Set<string> } =>
  nextIn(waits, visited, (w) => w.id !== undefined && w.id === here)

/**
 * `nextWait` over `attentionOrder` from where the viewer is: the worker `here.id`, whose waits and the asks about it
 * count as visited, and the view `here.at` open in the main pane, where each ask that opens there counts the same way.
 */
export const nextAttended = (attended: Attended[], visited: ReadonlySet<string>, here: { id?: string; at?: AskOpens }) =>
  nextIn(attended, visited, (a) => isAbout(a, here.id) || (isAsk(a) && a.opens !== undefined && a.opens.view === here.at?.view && (a.opens.subject ?? 'board') === (here.at.subject ?? 'board')))

const nextIn = <T extends { key: string }>(waits: T[], visited: ReadonlySet<string>, heres: (w: T) => boolean): { to?: T; visited: Set<string> } => {
  const at = waits.filter(heres).map((w) => w.key)
  const seen = new Set([...at, ...waits.map((w) => w.key).filter((k) => visited.has(k))])
  const others = waits.filter((w) => !heres(w))
  const fresh = others.find((w) => !seen.has(w.key))
  const to = fresh ?? others[0]
  if (!to) return { visited: seen }
  return { to, visited: new Set([...(fresh ? seen : []), to.key]) }
}

/** Why a worker waits on you, as a screen reader says it. */
export const WAIT_SAID: Record<WaitReason, string> = { blocked: 'held by a screen', asks: 'asks you', failed: 'failed', done: 'done' }

/** What a renderer's polite live region says as `began` waits begin (`transitions`): one sentence per wait, empty for none. */
export const waitsBeganLine = (began: Wait[], callsignOf: (id: string) => string) =>
  began.map((w) => `${callsignOf(w.id)} is waiting on you: ${WAIT_SAID[w.reason]}.`).join(' ')

/** The tip of a wait's dismiss. */
export const DISMISS_TITLE = 'dismiss this wait: out of your way until the worker waits again'

/** The tip of an offer's dismiss. */
export const DISMISS_OFFER_TITLE = 'dismiss this offer: out of your way, still open until its next slot'

/** What a renderer's polite live region says as `began` asks begin (`askTransitions`): one sentence per ask, empty for none. */
export const asksBeganLine = (began: BoardAsk[]) => began.map((a) => `${a.title}, asked by ${a.cap}.`).join(' ')

/** The tip of an ask's dismiss. */
export const DISMISS_ASK_TITLE = 'dismiss this ask: out of your way while it stands'
