/**
 * The wake engine: after each board, it logs a `tower.wake` in the session of every worker that is due one
 * (`wakeDue`), through the host, as the tower logs its other facts (decision `messaging-wakes`). Each message written
 * asks for a board, and so does the wake clock, so the cards it reads are the board's: a config the tower can't take
 * leaves no board and wakes no one, and the board says why. The session's tower mod or plugin then takes the notice
 * from `GET /messaging/notice`.
 */
import { defineResource } from 'braided'
import type { Card } from '../bridge/board.ts'
import { towerFact } from '../bridge/events.ts'
import { WAKE } from '../bridge/facts.ts'
import { cardsOf } from '../shared/crews.ts'
import { hostRequest } from '../machine.ts'
import { loop, timers, type StateEffect, type TimerEffect } from '../shared/loop.ts'
import { wakeAt, lastPending, wakeableOf, wakeDue } from '../messaging/wakes.ts'
import type { ConfigResource, MessagingResource, SystemResource } from './spine.ts'
import type { PublisherResource } from './publisher.ts'

type WakesDeps = { 'core:config': ConfigResource; 'core:system': SystemResource; 'core:publisher': PublisherResource; 'core:messaging': MessagingResource }

type ClockEvent = { type: 'schedule'; due: number; now: number } | { type: 'tick' } | { type: 'stop' }
type ClockEffect = StateEffect<number> | TimerEffect<ClockEvent> | { type: 'refresh' }

/** One timer for the earliest deadline. Recompute from both logs when it fires, including any intervening clears. */
const wakeClock = (refresh: () => void) => loop<number, ClockEvent, ClockEffect>({
  state: Infinity,
  handlers: {
    schedule: (current, { due, now }) => {
      if (current === due) return []
      const alarm: TimerEffect<ClockEvent> = due === Infinity
        ? { type: 'timer/cancel', id: 'wake' }
        : { type: 'timer/start', id: 'wake', ms: Math.min(2_147_483_647, Math.ceil(due - now)), fire: { type: 'tick' } }
      return [{ type: 'state', state: due }, alarm]
    },
    tick: () => [{ type: 'state', state: Infinity }, { type: 'refresh' }],
    stop: () => [{ type: 'timer/cancel', id: 'wake' }],
  },
  execute: { ...timers<ClockEvent>(), refresh },
})

export const wakes = defineResource({
  dependencies: ['core:config', 'core:system', 'core:publisher', 'core:messaging'],
  start: ({ 'core:config': { paths, read }, 'core:system': system, 'core:publisher': publisher, 'core:messaging': messaging }: WakesDeps) => {
    /**
     * The wakes sent to the host and not yet folded into their session's facts, by session, as the number the session's
     * wakes reach with it: until a wake reads back from its log, the next board would find the worker due it again.
     */
    const sent = new Map<string, number>()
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

    const clock = wakeClock(publisher.refresh)

    const run = (cards: Card[]) => {
      const state = messaging.state()
      if (!state) return
      const now = Date.now()
      let due = Infinity
      let config: ReturnType<typeof read> | undefined
      for (const [session, wakes] of sent) if ((factsOf(session)?.wakes ?? 0) >= wakes) sent.delete(session)
      for (const card of cards) {
        const x = wakeableOf(card, sessionOf)
        if (!x) continue
        const last = lastPending(state, x.w)
        const through = wakeDue({ ...x, outstanding: x.outstanding || sent.has(x.session) }, last)
        if (through === undefined) continue
        config ??= read()
        const at = wakeAt(state, x, config.messaging)
        if (at > now) due = Math.min(due, at)
        else log(x.session, through)
      }
      clock.dispatch({ type: 'schedule', due, now })
    }

    const offBoard = publisher.onRefresh((board) => run(cardsOf(board)))
    const offMessages = messaging.onChange(publisher.refresh)
    return {
      stop: () => {
        clock.dispatch({ type: 'stop' })
        offBoard()
        offMessages()
      },
    }
  },
  halt: ({ stop }) => stop(),
})
