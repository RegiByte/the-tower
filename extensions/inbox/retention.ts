/**
 * What the Inbox forgets: what a worker gone home `days` or more ago left behind, its answers, what it showed and its
 * checkout's review notes, unless the worker is pinned; a document it showed that is pinned stays. Workers are
 * temporary, so their news doesn't wait forever.
 * Derived from when each worker went home, as its card says, so it reaches what went home before the rule existed. Pure.
 */
import type { Card } from '/lib/board.js'
import { workerKeyOf } from '/lib/board.js'
import { shownKey } from '/lib/cards.js'

const DAY_MS = 86_400_000

/**
 * What the Inbox forgets: workers by key (`workerKeyOf`), checkouts by their review thread's key, `<project>/<checkout>`;
 * and what it keeps of a forgotten worker, its showings of a pinned document, by `shownKey`.
 */
export type Forgotten = { workers: ReadonlySet<string>; checkouts: ReadonlySet<string>; kept: ReadonlySet<string> }

/** What is pinned: workers by any session they ran as, and documents by the session of the worker that showed them and their target. */
export type Pinned = { workers: ReadonlySet<string>; shown: readonly { session: string; target: string }[] }

/** When the worker on `c` went home (epoch ms): when the user let it go, else when it ended; `undefined` while on duty. */
export const homeAt = (c: Card): number | undefined => (c.onDuty ? undefined : (c.letGoAt ?? c.enteredAt))

/**
 * What the Inbox forgets at `now`, of `cards` (every card, the board's and the archive's): each worker that went home
 * `days` or more ago and none of whose sessions is pinned, and each checkout whose workers all are; and of those
 * workers, the showings of each document pinned by one of their sessions, which it keeps. A worker is its latest card,
 * the one no session carries on.
 */
export const forgottenOf = (cards: Card[], pinned: Pinned, now: number, days: number): Forgotten => {
  const workers = cards.filter((c) => !c.continuedBy)
  const forgets = (c: Card) => {
    const at = homeAt(c)
    return at !== undefined && at <= now - days * DAY_MS && !c.lineage.some((s) => pinned.workers.has(s.id))
  }
  const forgotten = workers.filter(forgets)
  const pinnedOf = (c: Card) => new Set(pinned.shown.filter((p) => c.lineage.some((s) => s.id === p.session)).map((p) => p.target))
  const byCheckout = Map.groupBy(workers, (c) => `${c.project}/${c.checkout}`)
  return {
    workers: new Set(forgotten.map(workerKeyOf)),
    checkouts: new Set([...byCheckout].flatMap(([key, held]) => (held.every(forgets) ? [key] : []))),
    kept: new Set(forgotten.flatMap((c) => {
      const targets = pinnedOf(c)
      return c.shown.filter((s) => targets.has(s.target)).map(shownKey)
    })),
  }
}
