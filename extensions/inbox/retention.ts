/**
 * What the Inbox forgets: what a worker gone home `days` or more ago left behind, its answers, what it showed and its
 * checkout's review notes, unless the worker is pinned. Workers are temporary, so their news doesn't wait forever.
 * Derived from when each worker went home, as its card says, so it reaches what went home before the rule existed. Pure.
 */
import type { Card } from '/lib/board.js'
import { workerKeyOf } from '/lib/board.js'

const DAY_MS = 86_400_000

/** What the Inbox forgets: workers by key (`workerKeyOf`), checkouts by their review thread's key, `<project>/<checkout>`. */
export type Forgotten = { workers: ReadonlySet<string>; checkouts: ReadonlySet<string> }

/** When the worker on `c` went home (epoch ms): when the user let it go, else when it ended; `undefined` while on duty. */
export const homeAt = (c: Card): number | undefined => (c.onDuty ? undefined : (c.letGoAt ?? c.enteredAt))

/**
 * What the Inbox forgets at `now`, of `cards` (every card, the board's and the archive's): each worker that went home
 * `days` or more ago and none of whose sessions is `pinned`, and each checkout whose workers all are. A worker is its
 * latest card, the one no session carries on.
 */
export const forgottenOf = (cards: Card[], pinned: ReadonlySet<string>, now: number, days: number): Forgotten => {
  const workers = cards.filter((c) => !c.continuedBy)
  const forgets = (c: Card) => {
    const at = homeAt(c)
    return at !== undefined && at <= now - days * DAY_MS && !c.lineage.some((s) => pinned.has(s.id))
  }
  const byCheckout = Map.groupBy(workers, (c) => `${c.project}/${c.checkout}`)
  return {
    workers: new Set(workers.filter(forgets).map(workerKeyOf)),
    checkouts: new Set([...byCheckout].flatMap(([key, held]) => (held.every(forgets) ? [key] : []))),
  }
}
