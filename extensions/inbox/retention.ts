/**
 * What the Inbox forgets: what a worker gone home `days` or more ago left behind, its answers, what it showed and its
 * checkout's review notes, unless the worker is pinned; a document it showed that is pinned stays. Workers are
 * temporary, so their news doesn't wait forever.
 * Derived from when each worker went home, as its card says, so it reaches what went home before the rule existed. Pure.
 */
import type { Card } from '/lib/board.js'
import { workerKeyOf } from '/lib/board.js'
import { MAIN_CHECKOUT } from '/lib/files.js'
import { shownKey } from '/lib/cards.js'

const DAY_MS = 86_400_000

/**
 * What the Inbox forgets: workers by key (`workerKeyOf`), checkouts by their review thread's key, `<project>/<checkout>`;
 * and what it keeps of a forgotten worker, its showings of a pinned document, by `shownKey`.
 */
export type Forgotten = { workers: ReadonlySet<string>; checkouts: ReadonlySet<string>; kept: ReadonlySet<string> }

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

/** A topic thread's checkout, `<callsign>-<topic>`, names the checkout it was opened from: `euler-90-p2c` is `euler-90`'s. */
const TOPIC = /^([a-z][a-z0-9]*-\d+)-./

/**
 * Whether the review thread `key` (`<project>/<checkout>`) is remembered, of the checkouts `remembered`: a main checkout
 * always, any other while it is remembered, and a topic thread while the checkout it was opened from is.
 */
const threadRemembered = (remembered: ReadonlySet<string>, key: string): boolean => {
  const at = key.lastIndexOf('/')
  const checkout = key.slice(at + 1)
  const base = TOPIC.exec(checkout)?.[1]
  return checkout === MAIN_CHECKOUT || remembered.has(key) || (base !== undefined && remembered.has(`${key.slice(0, at)}/${base}`))
}

/**
 * What the Inbox forgets at `now` of the workers on the board's `cards`: each that went home `days` or more ago and none
 * of whose sessions is pinned, and of those the showings of each document pinned by one of their sessions, which it
 * keeps; and of the board's review threads (`threads`, by key), each whose checkout no worker on duty, gone home within
 * `days` or pinned holds (`threadRemembered`). A worker is its latest card, the one no session carries on.
 */
export const forgottenOf = (cards: Card[], threads: string[], reads: CardReads, pinned: Pinned, now: number, days: number): Forgotten => {
  const before = now - days * DAY_MS
  const forgets = (c: Card) => {
    const at = homeAt(c)
    return at !== undefined && at <= before && !c.lineage.some((s) => pinned.workers.has(s.id))
  }
  const forgotten = cards.flatMap((c) => latestOf(reads.card, reads.card(c.id)) ?? []).filter(forgets)
  const pinnedOf = (c: Card) => new Set(pinned.shown.filter((p) => c.lineage.some((s) => s.id === p.session)).map((p) => p.target))
  const held = [...reads.cardsSince(before).filter((c) => !c.continuedBy && !forgets(c)), ...[...pinned.workers].flatMap((s) => latestOf(reads.card, reads.card(s)) ?? [])]
  const remembered = new Set(held.map((c) => `${c.project}/${c.checkout}`))
  return {
    workers: new Set(forgotten.map(workerKeyOf)),
    checkouts: new Set(threads.filter((key) => !threadRemembered(remembered, key))),
    kept: new Set(forgotten.flatMap((c) => {
      const targets = pinnedOf(c)
      return c.shown.filter((s) => targets.has(s.target)).map(shownKey)
    })),
  }
}
