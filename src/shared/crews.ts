import type { Board, Card, Floor } from '../bridge/board.ts'
import type { Exemption } from '../bridge/facts.ts'
import type { Job } from '../bridge/jobs.ts'
import { plural } from './format.ts'
import { callOf } from './offered.ts'

/** Workers by who reports to whom: crews, the duty order every renderer steps through, and who may hire. */

/** Every worker the board holds, floor by floor. */
export const cardsOf = (board: Board) => board.floors.flatMap((f) => f.cards)
/** The worker whose session is `id`, where the board holds it. */
export const findCard = (board: Board, id: string) => cardsOf(board).find((c) => c.id === id)

/** When the worker first started: its lineage's first session, so a resume keeps its place among its peers. */
const firstStartOf = (c: Card) => c.lineage[0].startedAt

const byFirstStart = (a: Card, b: Card) => firstStartOf(a) - firstStartOf(b)

/** The workers that report to a worker: its hires and its reviewers, by first start. */
export const hiresOf = (cards: Card[], c: Card) => cards.filter((h) => h.reportsTo === c.id).sort(byFirstStart)

/** Each worker's hires by first start, `cards` indexed once: the lookup `hiresOf` makes per worker, linear over a floor's workers. */
export const hiresBy = (cards: Card[]): ((c: Card) => Card[]) => {
  const hires = Map.groupBy(cards, (h) => h.reportsTo)
  for (const list of hires.values()) list.sort(byFirstStart)
  return (c) => hires.get(c.id) ?? []
}

/** Everyone under any worker of `cards` (`crewOf`), each worker's hires indexed once. */
export const crewsOf = (cards: Card[]): ((c: Card) => Card[]) => {
  const hires = hiresBy(cards)
  const crew = (c: Card): Card[] => hires(c).flatMap((h) => [h, ...crew(h)])
  return crew
}

/** Everyone under a worker, each before those under it. */
export const crewOf = (cards: Card[], c: Card): Card[] => hiresOf(cards, c).flatMap((h) => [h, ...crewOf(cards, h)])

/**
 * Those `send-home` ends: the worker and everyone under it that it kills, each a card, the worker first; none once it no
 * longer offers `send-home`. A worker it moves up a crew (`crew/move`) stays on duty and isn't among them.
 */
export const sentHome = (cards: Card[], c: Card): Card[] =>
  [c, ...crewOf(cards, c)].filter((h) => (callOf(c, 'send-home') ?? []).some(([verb, { id }]) => verb === 'kill' && id === h.id))

/**
 * The jobs `leavers` started that still run, from any session of their lineage: a job outlives its owner going home, so
 * whoever sends it home is told what goes on. @since 2.%NEXT:tower%
 */
export const jobsLeftBy = (jobs: Job[], leavers: Card[]): Job[] => {
  const sessions = new Set(leavers.flatMap((c) => c.lineage.map((s) => s.id)))
  return jobs.filter((j) => j.state === 'running' && sessions.has(j.owner))
}

/** A worker gone home from a crew: off duty, and nobody under it on duty, so drawing it holds no one up. */
export const goneHome = (cards: Card[], c: Card) => !c.onDuty && !crewOf(cards, c).some((h) => h.onDuty)

/** `crewFold` for every worker of `cards`, indexed once. */
export const crewFoldsOf = (cards: Card[]) => {
  const hiresIn = hiresBy(cards)
  const crew = crewsOf(cards)
  const gone = (c: Card) => !c.onDuty && !crew(c).some((h) => h.onDuty)
  return (c: Card) => {
    const hires = hiresIn(c)
    const home = hires.filter(gone)
    return { drawn: hires.filter((h) => !gone(h)), home, folded: home.length + home.flatMap(crew).length }
  }
}

/**
 * A worker's hires as a crew draws them: `drawn`, the ones not gone home, each with its own crew under it; `home`, the
 * ones gone home, folded to one line; and `folded`, everyone that line holds, those under them included.
 */
export const crewFold = (cards: Card[], c: Card) => crewFoldsOf(cards)(c)

/** How many of a crew went home, in words: `3 gone home`. */
export const goneHomeLine = (folded: number) => `${folded} gone home`

const reportsUpToDuty = (byId: Map<string, Card>, c: Card): boolean => {
  const up = c.reportsTo === undefined ? undefined : byId.get(c.reportsTo)
  return up !== undefined && (up.onDuty || reportsUpToDuty(byId, up))
}

/** A worker's key across resumes: the first session of its lineage. A viewer's order of crews names workers by it. @since 1.143 */
export const workerKeyOf = (c: Card) => c.lineage[0].id

/** The worker a key (`workerKeyOf`) names on the board: its session on duty, else its latest. @since 2.122 */
export const workerCardOf = (board: Board, key: string): Card | undefined => {
  const all = cardsOf(board).filter((c) => workerKeyOf(c) === key)
  return all.find((c) => c.onDuty) ?? all.at(-1)
}

/** `heads` as the viewer ordered them: those `order` names first, in its order, then the rest by first start. */
const inOrder = (heads: Card[], order: readonly string[]) => {
  const at = new Map(order.map((key, i) => [key, i]))
  const place = (c: Card) => at.get(workerKeyOf(c)) ?? order.length
  return heads.toSorted((a, b) => place(a) - place(b) || byFirstStart(a, b))
}

/**
 * A floor's crews as a renderer lists them: each worker on duty that reports to nobody on duty, however high, heads
 * one, the heads in the viewer's `order` of worker keys (`workerKeyOf`, kept as `Viewer.crewsOrder`), those it doesn't
 * name after, by first start; everyone under a head follows at its depth, on duty or not, by first start. @since 1.143
 */
export const crewTreeIn = (cards: Card[], order: readonly string[]): { card: Card; depth: number }[] => {
  const hires = hiresBy(cards)
  const byId = new Map(cards.map((c) => [c.id, c]))
  const under = (c: Card, depth: number): { card: Card; depth: number }[] => [{ card: c, depth }, ...hires(c).flatMap((h) => under(h, depth + 1))]
  return inOrder(cards.filter((c) => c.onDuty && !reportsUpToDuty(byId, c)), order).flatMap((c) => under(c, 0))
}

/** A floor's crews by first start: `crewTreeIn` with no order of the viewer's. */
export const crewTree = (cards: Card[]) => crewTreeIn(cards, [])

/**
 * The viewer's `order` with the crew headed by the worker keyed `key` moved before the head keyed `before`, or to the
 * end of its floor when `before` is unset: its floor's heads in their new order, then the keys `order` holds for
 * workers on other floors still on the board. Only a crew's head moves; its crew follows it. @since 1.143
 */
export const orderMoving = (board: Board, order: readonly string[], key: string, before: string | undefined): string[] => {
  const floor = board.floors.find((f) => f.cards.some((c) => workerKeyOf(c) === key))!
  const heads = crewTreeIn(floor.cards, order).filter(({ depth }) => depth === 0).map(({ card }) => workerKeyOf(card))
  const rest = heads.filter((k) => k !== key)
  const at = before === undefined ? rest.length : rest.indexOf(before)
  if (at === -1) throw new Error(`orderMoving: ${before} heads no crew on the floor of ${key}`)
  const onBoard = new Set(cardsOf(board).map(workerKeyOf))
  return [...rest.slice(0, at), key, ...rest.slice(at), ...order.filter((k) => !heads.includes(k) && onBoard.has(k))]
}

/** A worker's current card by callsign: one on duty wins over past ones, and past ones by the latest start. */
export const workerNamed = (cards: Card[], name: string): Card | undefined => {
  const named = cards.filter((c) => c.callsign === name.toUpperCase())
  return named.find((c) => c.onDuty) ?? named.sort((a, b) => b.id.localeCompare(a.id))[0]
}

/** A card by its session's id, else a worker's current card by callsign (`workerNamed`). */
export const workerAt = (cards: Card[], key: string): Card | undefined => cards.find((c) => c.id === key) ?? workerNamed(cards, key)

/**
 * Every worker that carried a callsign, by its card as it ran last (one a resume carried on is the continuing session's),
 * the first to start first. A callsign comes back once its holder is off duty, so it names several workers over time.
 */
export const holdersOf = (cards: Card[], name: string): Card[] =>
  cards.filter((c) => c.callsign === name.toUpperCase() && !c.continuedBy).sort((a, b) => a.lineage[0]!.startedAt - b.lineage[0]!.startedAt)

/**
 * Workers on duty in the order every renderer steps through them: the top floor first, each floor's crews in the
 * viewer's `order` (`crewTreeIn`). @since 1.143
 */
export const dutyOrderIn = (board: Board, order: readonly string[]) =>
  [...board.floors].reverse().flatMap((f) => crewTreeIn(f.cards, order).map(({ card }) => card).filter((c) => c.onDuty))

/** The card `by` steps away from `id` in `order`, wrapping round; from outside the order, the first forward and the last back. */
export const stepFrom = (order: Card[], id: string | undefined, by: 1 | -1): Card | undefined => {
  const at = order.findIndex((c) => c.id === id)
  if (at === -1) return by > 0 ? order[0] : order.at(-1)
  return order[(at + by + order.length) % order.length]
}

/** How many hires deep a worker stands: its hirer's depth and one; a worker nobody hired stands at 0. */
export const hireDepth = (cards: Card[], c: Card): number => {
  const hirer = c.hiredBy && cards.find((h) => h.id === c.hiredBy!.session)
  return hirer ? hireDepth(cards, hirer) + 1 : 0
}

/** A worker exempt from its floor's hiring limits: one a launch contributor exempted at its spawn, a reviewer among them. */
export const exemptFromHiring = (c: Card) => (c.exempt ?? []).some((e) => e.from === 'hiring')

/** An exemption in words, as the card and `tower whoami` say it. */
export const exemptionWords = (e: Exemption) => `exempt from ${EXEMPT_FROM[e.from]} by ${e.by}`

const EXEMPT_FROM: Record<Exemption['from'], string> = { hiring: 'hiring limits' }

/** What each extension has exempted, by capability: the worker, by its current card, and from what. */
export const exemptionsBy = (cards: Card[], cap: string): { session: string; callsign: string; from: Exemption['from'] }[] =>
  cards.filter((c) => !c.continuedBy).flatMap((c) => (c.exempt ?? []).filter((e) => e.by === cap).map((e) => ({ session: c.id, callsign: c.callsign, from: e.from })))

/** A worker's hires that run now, the exempt aside, across the sessions it ran as. */
export const liveHires = (cards: Card[], c: Card) => cards.filter((h) => h.live && !exemptFromHiring(h) && h.hiredBy?.callsign === c.callsign)

/**
 * Why a worker may not hire now under its floor's `hiring`, as a sentence; `undefined` when it may. A hire a launch
 * contributor exempts, a reviewer among them, is never refused.
 */
export const hireRefusal = (cards: Card[], f: Pick<Floor, 'name' | 'hiring'>, c: Card): string | undefined => {
  const depth = hireDepth(cards, c)
  if (depth + 1 > f.hiring.depth) return `${c.callsign} stands ${plural(depth, 'hire')} deep, and ${f.name} lets hires stand at most ${f.hiring.depth} deep`
  const live = liveHires(cards, c)
  if (live.length >= f.hiring.live) return `${c.callsign}'s hires ${live.map((h) => h.callsign).join(', ')} still run, and ${f.name} lets a worker run ${f.hiring.live} at once`
  return undefined
}
