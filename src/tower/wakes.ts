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

const cardsOf = (board: Board): Card[] => board.floors.flatMap((f) => f.cards)

export const wakes = defineResource({
  dependencies: ['core:config', 'core:system', 'core:publisher', 'core:messaging'],
  start: ({ 'core:config': { paths }, 'core:system': system, 'core:publisher': publisher, 'core:messaging': messaging }: WakesDeps) => {
    /**
     * The wakes sent to the host and not yet folded into their session's facts, by session: until a wake reads back
     * from its log, the next board would find the worker due it again.
     */
    const sent = new Map<string, number>()
    const sessionOf = (id: string) => system.session(id)
    const factsOf = (id: string) => sessionOf(id)?.facts

    const log = (session: string, through: number) => {
      sent.set(session, through)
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

    const run = (cards: Card[]) => {
      const state = messaging.state()
      if (!state) return
      for (const [session, through] of sent) if ((factsOf(session)?.wokeThrough ?? 0) >= through) sent.delete(session)
      for (const card of cards) {
        const x = wakeableOf(card, sessionOf)
        if (!x) continue
        const through = wakeDue({ ...x, outstanding: x.outstanding || sent.has(x.session) }, lastPending(state, x.w))
        if (through !== undefined) log(x.session, through)
      }
    }

    const offBoard = publisher.onBoard((board) => run(cardsOf(board)))
    const offMessages = messaging.onChange(() => run(publisher.everyCard(Date.now())))
    return {
      stop: () => {
        offBoard()
        offMessages()
      },
    }
  },
  halt: ({ stop }) => stop(),
})
