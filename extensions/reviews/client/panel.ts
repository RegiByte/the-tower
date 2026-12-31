/**
 * Where a card's and a floor's reviews are on the board, the extension's part (`x.reviews`). The reviews extension's
 * client, served at `/x/reviews/panel.js`.
 */
import type { Card, Floor } from '/lib/board.js'
import type { CardPart, FloorPart, NoteCall, ReviewHome } from '../threads.ts'
import { REVIEWS } from './reviews.ts'

/** A card's reviews part: whose checkout's review it is on, how that work stands, what waits on it there, and its note while it is live. `undefined` where reviews is off. */
export const cardReviews = (c: Card): CardPart | undefined => c.x?.[REVIEWS] as CardPart | undefined

/** A floor's review homes, one per checkout git knows, by name; none where reviews is off. @since 3.%NEXT:reviews% */
export const floorHomesOf = (f: Floor): ReviewHome[] => (f.x?.[REVIEWS] as FloorPart | undefined)?.homes ?? []

/** Whether a floor keeps reviews: the reviews extension is on there. */
export const keepsThreads = (f: Floor): boolean => f.x?.[REVIEWS] !== undefined

/** The checkout whose review is about a worker's work: a reviewer's is its author's. */
export const threadCheckout = (c: Card): string => cardReviews(c)?.thread ?? c.checkout

/** The call a worker's view adds a note with, while its review's work is live: the renderer adds the author and the note. */
export const noteCallOf = (c: Card): NoteCall | undefined => cardReviews(c)?.note
