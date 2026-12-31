/**
 * What the Inbox forgets: what a worker gone home `days` or more ago left behind, its answers and what it showed,
 * unless the worker is pinned; a document it showed that is pinned stays. Workers are
 * temporary, so their news doesn't wait forever.
 * Derived from when each worker went home, as its card says, so it reaches what went home before the rule existed. Pure.
 */
import type { Card } from '/lib/board.js'
import { workerKeyOf } from '/lib/board.js'
import { shownKey } from '/lib/cards.js'

const DAY_MS = 86_400_000

/**
 * What the Inbox forgets: workers by key (`workerKeyOf`); and what it keeps of a forgotten worker, its showings of a
 * pinned document, by `shownKey`.
 */
export type Forgotten = { workers: ReadonlySet<string>; kept: ReadonlySet<string> }

/** What is pinned: workers by any session they ran as, and documents by the session of the worker that showed them and their target. */
export type Pinned = { workers: ReadonlySet<string>; shown: readonly { session: string; target: string }[] }

/** What the Inbox reads cards with: one session's (`ctx.card`), and those of the workers gone home lately (`ctx.cardsSince`). */
export type CardReads = { card: (session: string) => Card | undefined; cardsSince: (at: number) => Card[] }

/** When the worker on `c` went home (epoch ms): when the user let it go, else when it ended; `undefined` while on duty. */
export const homeAt = (c: Card): number | undefined => (c.onDuty ? undefined : (c.letGoAt ?? c.enteredAt))

/** The latest card of the worker on `c`, the one no session carries on. */
export const latestOf = (card: CardReads['card'], c: Card | undefined): Card | undefined => (c?.continuedBy ? latestOf(card, card(c.continuedBy.id)) : c)

/** The card of the worker keyed `key` (`workerKeyOf`), its first session's; none when no worker has that key. */
export const workerCard = (card: CardReads['card'], key: string): Card | undefined => {
  const c = card(key)
  return c && workerKeyOf(c) === key ? c : undefined
}

/**
 * What the Inbox forgets at `now` of the workers on the board's `cards`: each that went home `days` or more ago and none
 * of whose sessions is pinned, and of those the showings of each document pinned by one of their sessions, which it
 * keeps. A worker is its latest card, the one no session carries on.
 */
export const forgottenOf = (cards: Card[], reads: CardReads, pinned: Pinned, now: number, days: number): Forgotten => {
  const before = now - days * DAY_MS
  const forgets = (c: Card) => {
    const at = homeAt(c)
    return at !== undefined && at <= before && !c.lineage.some((s) => pinned.workers.has(s.id))
  }
  const forgotten = cards.flatMap((c) => latestOf(reads.card, reads.card(c.id)) ?? []).filter(forgets)
  const pinnedOf = (c: Card) => new Set(pinned.shown.filter((p) => c.lineage.some((s) => s.id === p.session)).map((p) => p.target))
  return {
    workers: new Set(forgotten.map(workerKeyOf)),
    kept: new Set(forgotten.flatMap((c) => {
      const targets = pinnedOf(c)
      return c.shown.filter((s) => targets.has(s.target)).map(shownKey)
    })),
  }
}
