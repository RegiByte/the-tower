/**
 * `/x/inbox/inbox.js`: the Inbox as a renderer reads it off the board, and the calls that mark it. The board carries the
 * extension's part (`board.x.inbox.items`, how far the user read each place of messaging `board.x.inbox.homes`, a
 * worker's `card.x.inbox.unread`); the extensions' asks join here, from the whole board, since a board fold doesn't see
 * them.
 */
import type { Board, Card } from '/lib/board.js'
import type { BoardAsk } from '/lib/extension.js'
import { waitsOnYouOf } from '/lib/cards.js'
import { clearingInputOf, keyed, mailItemsOf, needsYou, withMail, type InboxItem, type Mail } from '../inbox.ts'
import type { HomesSeen } from '../marks.ts'

export { mailItemsOf, needsYou, withMail, type HomesSeen, type InboxItem, type Mail }

/** The extension's part of the board: every item but the extensions' asks, and how far the user read each place of messaging. */
export type BoardPart = { items: InboxItem[]; homes?: HomesSeen }

/** The extension's part of a card: the turns of its worker the viewer hasn't read. */
export type CardPart = { unread: number }

const offerOf = (ask: BoardAsk): InboxItem => ({ t: 'offer', ...keyed(ask.key), at: ask.since, subject: ask.subject })

/**
 * The viewer's Inbox but their messages, which messaging keeps (`withMail` joins them): what needs them first (the workers' asks and failures, the extensions' asks, stranded workers),
 * then the news, newest first. Empty while the extension doesn't run. An extension's ask leaves by its own actions or
 * its `until`, so Done never holds one.
 */
export const inboxOf = (board: Board): InboxItem[] => {
  const items = (board.x?.inbox as BoardPart | undefined)?.items ?? []
  const waits = items.filter((i) => i.t === 'ask' || i.t === 'failed')
  return [...waits, ...waitsOnYouOf(board).asks.map(offerOf), ...items.filter((i) => !waits.includes(i))]
}

/** The turns of the worker on `card` the viewer hasn't read; 0 while the extension doesn't run. */
export const unreadOn = (card: Card): number => (card.x?.inbox as CardPart | undefined)?.unread ?? 0

/** How far the user read each place of messaging; none while the extension doesn't run, or before its baseline. */
export const homesSeenOn = (board: Board): HomesSeen | undefined => (board.x?.inbox as BoardPart | undefined)?.homes

/** The call that marks a place of messaging (`home`, as `messaging/history` takes it) seen up to message `through`. */
export const homeSeenCall = (home: string, through: number) => ['inbox/seen-home', { home, through }] as const

/** Whether the user muted a place of messaging; none is while the extension doesn't run. */
export const isMuted = (board: Board, home: string): boolean => homesSeenOn(board)?.muted.includes(home) ?? false

/** The calls that mute a place of messaging and unmute it: in it nothing is new to the user, and what reaches them still waits. */
export const muteCall = (home: string) => ['inbox/mute', { home }] as const
export const unmuteCall = (home: string) => ['inbox/unmute', { home }] as const

/**
 * Whether the user closed a place of messaging and nothing was written there since: `latest`, the number of its newest
 * message. A closed place leaves the lists that name it; its history stays. None is while the extension doesn't run.
 */
export const isClosed = (board: Board, home: string, latest: number): boolean => latest <= (homesSeenOn(board)?.closed[home] ?? 0)

/** The call that closes a place of messaging up to message `through`, the latest the viewer saw there. */
export const closeCall = (home: string, through: number) => ['inbox/close', { home, through }] as const

/** The call that marks the worker on `card` seen up to the turns the viewer saw: a renderer makes it on opening its Brief. */
export const seenCall = (card: Card) => ['inbox/seen', { session: card.id, turns: card.turns }] as const

/**
 * The call that clears `news`, the Inbox's news as the viewer saw it on `board`: every worker in it seen up to the turns
 * the board gave, every review note in it done. What came after, and what needs the viewer, stays.
 */
export const clearCall = (board: Board, news: InboxItem[]) => ['inbox/clear', clearingInputOf(board, news)] as const

/**
 * The call that marks `items` done: an answer marks its worker seen up to its turns, a message (`mail`) is acknowledged
 * in messaging. Never an extension's ask (`offer`).
 */
export const doneCall = (items: InboxItem[]) => ['inbox/done', { keys: items.filter((i) => i.t !== 'offer').map((i) => i.key) }] as const
