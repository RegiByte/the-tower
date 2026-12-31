/**
 * Reviews on the board, worked out from where each checkout's work stands (the core's `checkoutState`) and what waits
 * on each worker at its review home (`board.pending`): nothing about a review is stored on the board's side.
 */
import { type Card, type CheckoutState, type CheckoutsRead, type Floor, checkoutState } from '/lib/board.js'
import { MAIN_CHECKOUT } from '/lib/files.js'

/** What a note is added with: the verb, and the fields the board knows. */
export type NoteCall = [verb: 'reviews/append', input: { project: string; checkout: string }]

/** `note` adds a note to a checkout's review, offered while its work goes on: a note on finished work reaches nobody. */
export type NoteOffers = { actions: { verb: 'note'; call: NoteCall }[] }

const noteOffers = (project: string, checkout: string, live: boolean): NoteOffers => ({ actions: live ? [{ verb: 'note', call: ['reviews/append', { project, checkout }] }] : [] })

/**
 * The reviews part of a card. `thread`: the checkout its review is about (a reviewer's is its author's).
 * `threadState`: where that work stands. `unseen`: the worker's messages waiting at that checkout's review home, while
 * the work is live and some wait. `note`: the call that adds a note to its review, while that work is live; the
 * renderer adds the author and what the note says. `of`: the callsign whose work it reviews, when it is a reviewer.
 */
export type CardPart = {
  thread: string
  threadState: CheckoutState
  unseen?: number
  note?: NoteCall
  of?: string
  /** A reviewer hired to deliver its notes to its author (`--tell`): without it, its notes go to whoever hired it. @since 3.%NEXT:reviews% */
  tell?: true
}

/**
 * A checkout's review home on the board, its `reviews.thread` subject: `key`, `<project>/<checkout>`, and `id` the
 * same, by which the board diffs the list item by item; where its work stands; and `note` offered while that work is
 * live. @since 3.%NEXT:reviews%
 */
export type ReviewHome = { key: string; id: string; checkout: string; state: CheckoutState } & NoteOffers

/** The reviews part of a floor: the review home of every checkout git knows, by name, its subjects. @since 3.%NEXT:reviews% */
export type FloorPart = { homes: ReviewHome[] }

/** What a floor's checkouts are read from, as the core's board holds them. */
export const checkoutsOf = (floor: Floor): CheckoutsRead => ({ worktrees: floor.worktrees, branches: floor.branches, ...(floor.main && { main: floor.main }) })

/**
 * A card's reviews part on its floor; `review` names the author and checkout when the worker is a reviewer. `pending`:
 * the worker's messages still waiting at its review's home (`board.pending`).
 */
export const cardPart = (card: Card, floor: Floor, review: { of: string; thread: string; tell: boolean } | undefined, pending: number): CardPart => {
  const thread = review?.thread ?? card.checkout
  const threadState = checkoutState(thread, checkoutsOf(floor))
  const live = threadState.is === 'live'
  return {
    thread,
    threadState,
    ...(live && pending > 0 && { unseen: pending }),
    ...(live && { note: ['reviews/append', { project: card.project, checkout: thread }] satisfies NoteCall }),
    ...(review && { of: review.of }),
    ...(review?.tell && { tell: true as const }),
  }
}

/** The checkouts of a floor git knows: `main`, each worktree and each kept branch, by name. */
const checkoutNames = (floor: Floor): string[] => [MAIN_CHECKOUT, ...floor.worktrees.map((w) => w.name), ...floor.branches.map((b) => b.name)]

/** A floor's review homes, one per checkout git knows, by name. */
export const floorHomes = (floor: Floor): ReviewHome[] => {
  const read = checkoutsOf(floor)
  return [...new Set(checkoutNames(floor))].sort().map((checkout) => {
    const state = checkoutState(checkout, read)
    const key = `${floor.id}/${checkout}`
    return { key, id: key, checkout, state, ...noteOffers(floor.id, checkout, state.is === 'live') }
  })
}
