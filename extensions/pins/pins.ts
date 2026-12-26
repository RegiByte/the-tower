/**
 * Pins, folded from the extension's own stream: `p` a worker pinned (its session, the floor it ran on, why), `u` one
 * unpinned; `s` a document a worker showed pinned (the worker's session, the file or address it showed, the floor, why),
 * `x` one unpinned. The stream is the one place a pin lives, so a worker that went home keeps its pins. Pure.
 */
import type { Card, CardShown } from '/lib/board.js'
import type { StreamFact } from '/lib/extension.js'
import { shownTitle } from '/lib/cards.js'

export const PINS = 'pins'

/** What a `p` fact holds. */
export type Pinned = { session: string; project: string; note?: string }

/** What an `s` fact holds: the worker by a session it ran as, and the file or address it showed, as it showed it. */
export type PinnedShown = { session: string; target: string; project: string; note?: string }

/** The pins standing: workers by session, documents by `shownPinKey`, each with when it was first pinned, which a new note leaves as it was. */
export type PinsState = { workers: Record<string, Pinned & { at: number }>; shown: Record<string, PinnedShown & { at: number }> }

/** A pin as the board and the list read carry it: the worker's callsign beside it. */
export type Pin = Pinned & { callsign: string; at: number }

/**
 * A pinned document as the board and the list read carry it: its worker's callsign, its title, and `subject`, the key of
 * the subject of its latest showing, which opening it displays; none once no card the tower holds has that showing.
 */
export type ShownPin = PinnedShown & { callsign: string; title: string; subject?: string; at: number }

export const NO_PINS: PinsState = { workers: {}, shown: {} }

/** The key a pinned document stands by: its worker's session and its target. */
export const shownPinKey = (p: Pick<PinnedShown, 'session' | 'target'>) => `${p.session}|${p.target}`

const without = <T>(record: Record<string, T>, key: string): Record<string, T> => {
  const { [key]: _, ...rest } = record
  return rest
}

export const step = (state: PinsState, [at, code, fact]: StreamFact): PinsState => {
  switch (code) {
    case 'p': {
      const pinned = fact as Pinned
      return { ...state, workers: { ...state.workers, [pinned.session]: { ...pinned, at: state.workers[pinned.session]?.at ?? at } } }
    }
    case 'u':
      return { ...state, workers: without(state.workers, (fact as { session: string }).session) }
    case 's': {
      const pinned = fact as PinnedShown
      const key = shownPinKey(pinned)
      return { ...state, shown: { ...state.shown, [key]: { ...pinned, at: state.shown[key]?.at ?? at } } }
    }
    case 'x':
      return { ...state, shown: without(state.shown, shownPinKey(fact as PinnedShown)) }
    default:
      throw new Error(`The pins stream holds a fact "${code}", which pins never writes`)
  }
}

/**
 * Every pinned worker, newest first, each with its worker's callsign. A session no log holds any more has no callsign,
 * and is listed by its id.
 */
export const pinsOf = (state: PinsState, callsignOf: (session: string) => string | undefined): Pin[] =>
  Object.values(state.workers)
    .map((p) => ({ ...p, callsign: callsignOf(p.session) ?? p.session }))
    .sort((a, b) => b.at - a.at)

/** The card a session ran as: its worker's latest, the one no session carries on. `card`: one session's card (`ctx.card`). */
export const cardOfSession = (card: (session: string) => Card | undefined, session: string): Card | undefined => {
  const c = card(session)
  return c?.continuedBy ? cardOfSession(card, c.continuedBy.id) : c
}

/** The showings of `target` on `c`, latest last. */
export const showingsOf = (c: Card, target: string): CardShown[] => c.shown.filter((s) => s.target === target)

/** A pinned document's title: its latest showing's on `card`, else its target's last part. */
export const shownPinTitle = (card: Card | undefined, target: string): string => {
  const latest = card && showingsOf(card, target).at(-1)
  return latest ? shownTitle(latest) : (target.split('/').filter(Boolean).at(-1) ?? target)
}

/**
 * Every pinned document, newest pin first: its worker's callsign, its title from its latest showing (the target's last
 * part once no card holds one), and the subject of that showing.
 */
export const shownPinsOf = (state: PinsState, card: (session: string) => Card | undefined, callsignOf: (session: string) => string | undefined): ShownPin[] =>
  Object.values(state.shown)
    .map((p) => {
      const held = cardOfSession(card, p.session)
      const latest = held && showingsOf(held, p.target).at(-1)
      return { ...p, callsign: held?.callsign ?? callsignOf(p.session) ?? p.session, title: shownPinTitle(held, p.target), ...(latest && { subject: `shown:${held.id}/${latest.at}` }) }
    })
    .sort((a, b) => b.at - a.at)
