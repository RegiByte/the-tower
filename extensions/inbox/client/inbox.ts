/**
 * `/x/inbox/inbox.js`: the Inbox as a renderer reads it off the board, and the calls that mark it. The board carries the
 * extension's part (`board.x.inbox.items`, a worker's `card.x.inbox.unread`); the extensions' asks join here, from the
 * whole board, since a board fold doesn't see them.
 */
import type { Board, Card } from '/lib/board.js'
import type { BoardAsk } from '/lib/extension.js'
import { needsYou, type InboxItem } from '../inbox.ts'

export { needsYou, type InboxItem }

/** The extension's part of the board: every item but the extensions' asks. */
export type BoardPart = { items: InboxItem[] }

/** The extension's part of a card: the turns of its worker the viewer hasn't read. */
export type CardPart = { unread: number }

const offerOf = (ask: BoardAsk): InboxItem => ({ t: 'offer', key: ask.key, at: ask.since, subject: ask.subject })

/**
 * The viewer's Inbox: what needs them first (the workers' asks and failures, the extensions' asks, stranded workers),
 * then the news, newest first. Empty while the extension doesn't run. An extension's ask leaves by its own actions or
 * its `until`, so Done never holds one.
 */
export const inboxOf = (board: Board): InboxItem[] => {
  const items = (board.x?.inbox as BoardPart | undefined)?.items ?? []
  const waits = items.filter((i) => i.t === 'ask' || i.t === 'failed')
  return [...waits, ...board.asks.map(offerOf), ...items.filter((i) => !waits.includes(i))]
}

/** The turns of the worker on `card` the viewer hasn't read; 0 while the extension doesn't run. */
export const unreadOn = (card: Card): number => (card.x?.inbox as CardPart | undefined)?.unread ?? 0

/** The call that marks the worker on `card` seen up to the turns the viewer saw: a renderer makes it on opening its Brief. */
export const seenCall = (card: Card) => ['inbox/seen', { session: card.id, turns: card.turns }] as const

/** The call that clears the Inbox's news: every worker seen up to its turns, every review note done; what needs the viewer stays. */
export const clearCall = () => ['inbox/clear', {}] as const

/** The call that marks `items` done: an answer marks its worker seen up to its turns. Never an extension's ask (`offer`). */
export const doneCall = (items: InboxItem[]) => ['inbox/done', { keys: items.filter((i) => i.t !== 'offer').map((i) => i.key) }] as const
