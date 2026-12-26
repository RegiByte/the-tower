import type { Floor } from '../bridge/board.ts'
import { MAIN_CHECKOUT } from './model.ts'

/** Who works at a checkout, and who Send reaches from its review thread. */

/** The worker a checkout's thread opens on: the one on duty there, else the latest to have worked there. */
export const workerIn = (f: Floor, checkout: string) => {
  const here = f.cards.filter((c) => c.checkout === checkout)
  return here.find((c) => c.onDuty) ?? here.toSorted((a, b) => b.startedAt - a.startedAt)[0]
}

/** Who a checkout is a desk of: its workers on duty, else the one there last, if the board still carries it. */
export const workersIn = (f: Floor, checkout: string) => {
  const here = f.cards.filter((c) => c.checkout === checkout)
  const onDuty = here.filter((c) => c.onDuty)
  return onDuty.length ? onDuty : here.toSorted((a, b) => b.startedAt - a.startedAt).slice(0, 1)
}

/**
 * Who a checkout's review notes can be sent to: the workers on duty in that checkout, the most recently active first,
 * then the floor's other workers on duty by start. Send reaches the first one in the checkout unless the viewer picks
 * another. Since 2.%NEXT:tower% a worker busy or blocked is among them: the notes go as mail, which waits for it.
 */
export const sendTargets = (f: Floor, checkout: string) => {
  const ready = f.cards.filter((c) => c.onDuty && !c.continuedBy)
  return [
    ...ready.filter((c) => c.checkout === checkout).sort((a, b) => b.enteredAt - a.enteredAt),
    ...ready.filter((c) => c.checkout !== checkout).sort((a, b) => a.startedAt - b.startedAt),
  ]
}

/** Who Send reaches on a checkout's thread: the worker the viewer `picked`, else the most recently active in the checkout. */
export const sendTarget = (f: Floor, checkout: string, picked: string | undefined) => {
  const targets = sendTargets(f, checkout)
  return targets.find((t) => t.id === picked) ?? targets.find((t) => t.checkout === checkout)
}

/**
 * The files a checkout changed across its repos, as the board counts them (`changed`): what a worker's Changes there
 * show under scope `all`. `undefined` until git was read. @since 1.119
 */
export const changedIn = (f: Floor, checkout: string): number | undefined => {
  if (checkout === MAIN_CHECKOUT) return f.main?.changed
  const counts = (f.worktrees.find((w) => w.name === checkout)?.repos ?? []).flatMap((r) => ('unread' in r || r.changed === undefined ? [] : [r.changed]))
  return counts.length ? counts.reduce((n, c) => n + c, 0) : undefined
}
