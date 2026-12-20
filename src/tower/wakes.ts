/**
 * The wake engine: after each message written and each board, it logs a `tower.wake` in the session of every worker
 * that is due one (`wakeDue`), through the host, as the tower logs its other facts (decision `messaging-wakes`). The
 * session's tower mod or plugin then takes the notice from `GET /messaging/notice`.
 */
import { defineResource } from 'braided'
import type { Board, Card } from '../bridge/board.ts'
import { towerFact } from '../bridge/events.ts'
import { WAKE } from '../bridge/facts.ts'
import { hostRequest } from '../machine.ts'
import { lastPending, wakeableOf, wakeDue } from '../messaging/wakes.ts'
import type { ConfigResource, MessagingResource, SystemResource } from './spine.ts'
import type { PublisherResource } from './publisher.ts'

type WakesDeps = { 'core:config': ConfigResource; 'core:system': SystemResource; 'core:publisher': PublisherResource; 'core:messaging': MessagingResource }

/** How long a worker's mail must stop arriving before it is woken for it. */
const BURST_MS = 1500

const cardsOf = (board: Board): Card[] => board.floors.flatMap((f) => f.cards)

export const wakes = defineResource({
  dependencies: ['core:config', 'core:system', 'core:publisher', 'core:messaging'],
  start: ({ 'core:config': { paths }, 'core:system': system, 'core:publisher': publisher, 'core:messaging': messaging }: WakesDeps) => {
    /**
     * The wakes sent to the host and not yet folded into their session's facts, by session, as the number the session's
     * wakes reach with it: until a wake reads back from its log, the next board would find the worker due it again.
     */
    const sent = new Map<string, number>()
    /**
     * Each worker's last pending message when the engine last found it due a wake, with when it first did: the wake
     * waits until that has stood for `BURST_MS`, so a burst of mail gets one notice.
     */
    const seen = new Map<string, { last: number; at: number }>()
    let later: ReturnType<typeof setTimeout> | undefined
    const sessionOf = (id: string) => system.session(id)
    const factsOf = (id: string) => sessionOf(id)?.facts

    const log = (session: string, through: number) => {
      sent.set(session, (factsOf(session)?.wakes ?? 0) + 1)
      hostRequest(paths, { t: 'fact', id: session, fact: towerFact(WAKE, { through }) }).then(
        (reply) => {
          if (reply.t !== 'error') return
          sent.delete(session)
          console.error(`The host refused the wake of ${session} through m${through}: ${reply.message}`)
        },
        (err: Error) => {
          sent.delete(session)
          console.error(`The wake of ${session} through m${through} didn't reach the host: ${err.message}`)
        },
      )
    }

    /** Whether `w`'s mail has stopped arriving: false while its last pending is younger than `BURST_MS`, with a run due then. */
    const settled = (w: string, last: number, now: number) => {
      const held = seen.get(w)
      if (held?.last !== last) seen.set(w, { last, at: now })
      const at = held?.last === last ? held.at : now
      if (now - at >= BURST_MS) return true
      later ??= setTimeout(() => {
        later = undefined
        run(publisher.everyCard(Date.now()))
      }, at + BURST_MS - now)
      return false
    }

    const run = (cards: Card[]) => {
      const state = messaging.state()
      if (!state) return
      const now = Date.now()
      for (const [session, wakes] of sent) if ((factsOf(session)?.wakes ?? 0) >= wakes) sent.delete(session)
      for (const card of cards) {
        const x = wakeableOf(card, sessionOf)
        if (!x) continue
        const last = lastPending(state, x.w)
        const through = wakeDue({ ...x, outstanding: x.outstanding || sent.has(x.session) }, last)
        if (through !== undefined && settled(x.w, last, now)) log(x.session, through)
      }
    }

    const offBoard = publisher.onBoard((board) => run(cardsOf(board)))
    const offMessages = messaging.onChange(() => run(publisher.everyCard(Date.now())))
    return {
      stop: () => {
        clearTimeout(later)
        offBoard()
        offMessages()
      },
    }
  },
  halt: ({ stop }) => stop(),
})
