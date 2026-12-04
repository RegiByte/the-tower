/**
 * The pins extension: a worker pinned as a conversation worth coming back to, with a note on why, and a document a
 * worker showed, pinned with the worker. Pins live in the extension's system stream, so the board fold lists every
 * pin, the workers sent home included; a worker's card and a showing offer Pin to sidebar or Unpin from sidebar and say
 * they are pinned.
 */
import { existsSync, realpathSync } from 'node:fs'
import type { Board, Card, CardShown } from '/lib/board.js'
import { apiError, type ApiError, isApiError, type CallCtx, type FoldCtx, type Part, type Start } from '/lib/extension.js'
import { cardOfSession, NO_PINS, PINS, pinsOf, shownPinKey, shownPinsOf, shownPinTitle, showingsOf, step, type Pin, type PinsState, type ShownPin } from './pins.ts'

/** The session a call is about: the one it names, else the calling worker's own. */
const sessionOf = (named: string | undefined, caller: CallCtx['caller']): string | ApiError =>
  named ?? (caller.t === 'worker' && caller.id ? caller.id : apiError('invalid', 'Only a worker pins itself: name the worker with --session <id> (`tower agents --all` lists them)'))

/** A target as `tower show` records it: a file by its real path, an address as given. */
const shownTargetOf = (target: string) => (target.startsWith('/') && existsSync(target) ? realpathSync(target) : target)

const listLine = (p: Pin) => `${p.callsign}  ${p.project}  ${p.session}${p.note ? `  ${p.note}` : ''}`
const shownLine = (p: ShownPin) => `${p.title}  shown by ${p.callsign}  ${p.project}  ${p.session}  ${p.target}${p.note ? `  ${p.note}` : ''}`

const start: Start = (ctx) => {
  const pins = () => ctx.own.streams(PINS) as PinsState

  /** The card of a session the system holds, gone home or not, or why there is none. */
  const cardOf = (c: CallCtx, session: string): Card | ApiError =>
    c.cards().find((card) => card.id === session) ?? apiError('not_found', `No worker has the session ${session}: \`tower agents --all\` lists them`)

  return {
    reduce: { [PINS]: { init: NO_PINS, step } },
    folds: {
      card: (card: Card, { own }: FoldCtx): Part => {
        const pin = (own.streams[PINS] as PinsState).workers[card.id]
        const call = { session: card.id }
        return pin
          ? { badges: [{ label: 'pinned', tone: 'quiet', hint: pin.note || 'pinned to come back to', icon: 'pin.svg' }], actions: [{ verb: `${ctx.provides}/unpin`, call }] }
          : { actions: [{ verb: `${ctx.provides}/pin`, call }] }
      },
      shown: (shown: CardShown & { card: string }, { own, cards }: FoldCtx): Part => {
        const state = own.streams[PINS] as PinsState
        const pinnedAs = Object.values(state.shown).filter((p) => p.target === shown.target)
        const lineage = pinnedAs.length ? (cardOfSession(cards(), shown.card)?.lineage ?? []) : []
        const pin = pinnedAs.find((p) => lineage.some((s) => s.id === p.session))
        const call = { session: shown.card, target: shown.target }
        return pin
          ? { badges: [{ label: 'pinned', tone: 'quiet', hint: pin.note || 'pinned to come back to', icon: 'pin.svg' }], actions: [{ verb: `${ctx.provides}/unpin-shown`, call }] }
          : { actions: [{ verb: `${ctx.provides}/pin-shown`, call }] }
      },
      board: (_board: Board, { own, callsignOf, cards }: FoldCtx): Part => {
        const state = own.streams[PINS] as PinsState
        return { x: { pins: pinsOf(state, callsignOf), shown: shownPinsOf(state, cards(), callsignOf) } }
      },
    },
    verbs: {
      pin: async ({ session: named, note }: { session?: string; note?: string }, c: CallCtx) => {
        const session = sessionOf(named, c.caller)
        if (isApiError(session)) return session
        const card = cardOf(c, session)
        if (isApiError(card)) return card
        const trimmed = note?.trim()
        await c.streams.append(PINS, {}, 'p', { session, project: card.project, ...(trimmed && { note: trimmed }) })
        return { session, callsign: card.callsign, said: `${card.callsign} is pinned${trimmed ? `: ${trimmed}` : ''}` }
      },
      unpin: async ({ session: named }: { session?: string }, c: CallCtx) => {
        const session = sessionOf(named, c.caller)
        if (isApiError(session)) return session
        if (!pins().workers[session]) return apiError('not_found', `The session ${session} isn't pinned: \`tower x pins list\` lists the pins`)
        await c.streams.append(PINS, {}, 'u', { session })
        const callsign = c.cards().find((card) => card.id === session)?.callsign ?? session
        return { session, said: `${callsign} is unpinned` }
      },
      'pin-shown': async ({ session: named, target: given, note }: { session?: string; target: string; note?: string }, c: CallCtx) => {
        const target = shownTargetOf(given)
        const session = sessionOf(named, c.caller)
        if (isApiError(session)) return session
        const card = cardOfSession(c.cards(), session)
        if (!card) return apiError('not_found', `No worker has the session ${session}: \`tower agents --all\` lists them`)
        if (!showingsOf(card, target).length) {
          const targets = [...new Set(card.shown.map((s) => s.target))]
          return apiError('not_found', `${card.callsign} showed no "${target}": ${targets.length ? `it showed ${targets.join(', ')}` : 'it showed nothing'}`)
        }
        const trimmed = note?.trim()
        const pinned = card.lineage.map((s) => s.id).find((id) => pins().shown[shownPinKey({ session: id, target })]) ?? session
        await c.streams.append(PINS, {}, 's', { session: pinned, target, project: card.project, ...(trimmed && { note: trimmed }) })
        return { session: pinned, callsign: card.callsign, said: `${shownPinTitle(card, target)}, shown by ${card.callsign}, is pinned${trimmed ? `: ${trimmed}` : ''}` }
      },
      'unpin-shown': async ({ session: named, target: given }: { session?: string; target: string }, c: CallCtx) => {
        const target = shownTargetOf(given)
        const session = sessionOf(named, c.caller)
        if (isApiError(session)) return session
        const card = cardOfSession(c.cards(), session)
        const sessions = card ? card.lineage.map((s) => s.id) : [session]
        const pinned = sessions.find((id) => pins().shown[shownPinKey({ session: id, target })])
        if (!pinned) return apiError('not_found', `"${target}" of ${card?.callsign ?? session} isn't pinned: \`tower x pins list\` lists the pins`)
        await c.streams.append(PINS, {}, 'x', { session: pinned, target })
        return { session: pinned, said: `${shownPinTitle(card, target)}, shown by ${card?.callsign ?? session}, is unpinned` }
      },
    },
    reads: {
      list: (_req: unknown, c: CallCtx) => {
        const cards = c.cards()
        const callsignOf = (s: string) => cards.find((card) => card.id === s)?.callsign
        const listed = pinsOf(pins(), callsignOf)
        const shown = shownPinsOf(pins(), cards, callsignOf)
        const lines = [...listed.map(listLine), ...shown.map(shownLine)]
        return { pins: listed, shown, said: lines.length ? lines.join('\n') : 'Nothing is pinned: `tower x pins pin --note <why>` pins you' }
      },
    },
  }
}
export default start
