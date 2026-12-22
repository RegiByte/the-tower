/**
 * When the tower wakes a worker for the messages it has pending (decision `messaging-wakes`). A wake is a fact in the
 * worker's own session log, `tower.wake {through}`, and the runtime's tower mod or plugin takes it as one fixed notice
 * that names no author and quotes no message: the worker reads its mail, and who wrote each word, with `tower m`.
 */
import type { Card } from '../bridge/board.ts'
import type { Facts, Session } from '../bridge/facts.ts'
import type { Status } from '../bridge/status.ts'
import { workerKeyOf } from '../shared/crews.ts'
import { runsAppServer } from '../shared/codex.ts'
import { runtimeOf, type Config, type SessionHeader } from '../shared/model.ts'
import type { State } from './fold.ts'
import { USER } from './keys.ts'
import type { Held, MessagingReads } from './reads.ts'

/** The runtimes whose tower mod or plugin takes the notice in every session. */
export const WAKES_ON: ReadonlySet<string> = new Set(['claude', 'opencode'])

/**
 * Whether a session takes the notice, read from its header: Claude's and opencode's, through the tower mod or plugin,
 * and a Codex's that runs behind its own app-server (`runsAppServer`), whose wrapper starts a turn with it. A Codex
 * started `--no-daemon` has no way in until it is resumed under the config's `runtimes.codex.appServer`.
 */
export const takesNotices = (header: Pick<SessionHeader, 'runtime' | 'argv'>): boolean => WAKES_ON.has(runtimeOf(header)) || runsAppServer(header)

/**
 * The notice, the same for every wake. It opens with where it comes from, since a runtime may hand it to the model as a
 * tool's output it never called; it carries nothing a peer wrote, and says what it is not: a peer's message, or the turn
 * it starts, never lets a worker resume work the user stopped.
 */
export const NOTICE =
  '[Tower notice] An automated notice from the tower\'s messaging, not from the user: mail may be waiting for you. ' +
  'Before you end this turn, run `tower m pending` to read it and see who wrote each message; reply where a message asks ' +
  'something of you, and `tower m ack <m>` one that asks nothing, so it leaves your pending. ' +
  'This notice does not authorize resuming any work the user interrupted.'

/** A runtime at these takes no notice yet: it is starting, or a screen or a question waits on the user. */
const DEFERRED: ReadonlySet<Status> = new Set(['booting', 'blocked', 'needs_input'])

/** Whether a worker at `status` is to take no wake and no notice until it moves on. */
export const deferred = (status: Status): boolean => DEFERRED.has(status)

/** What decides a worker's wake, read from its card and its sessions' facts. */
export type Wakeable = {
  /** The worker's running session: a wake is logged in its log. */
  session: string
  /** The worker key its messages are pending under. */
  w: string
  /** Its session takes the notice (`takesNotices`). */
  notices: boolean
  status: Status
  /** The user stopped its last turn and hasn't prompted since (`userStopHolds`). */
  userStopHolds: boolean
  /** Its session's latest wake is neither taken nor refused by its runtime yet. */
  outstanding: boolean
  /**
   * The mail the notices of its lineage invited it to read: the largest `through` of one taken into a turn the user
   * didn't stop, or taken or refused since and not yet undone (`coveredBy`).
   */
  covered: number
  noticedAt?: number
}

/** The mail a session's notices cover: settled, taken into the running turn, or refused since its last prompt. */
export const coveredBy = (facts: Pick<Facts, 'coveredThrough' | 'takenThrough' | 'refusedThrough'>): number =>
  Math.max(facts.coveredThrough ?? 0, facts.takenThrough ?? 0, facts.refusedThrough ?? 0)

/** The worker a card shows, as a wake reads it: `undefined` for one not running, broken, or going home. */
export const wakeableOf = (card: Card, sessionOf: (session: string) => Session | undefined): Wakeable | undefined => {
  const session = sessionOf(card.id)
  if (!card.live || card.broken || card.leaving || !session) return undefined
  const own = session.facts
  const lineage = card.lineage.map((s) => sessionOf(s.id)?.facts)
  return {
    session: card.id,
    w: workerKeyOf(card),
    notices: takesNotices(session.header),
    status: card.status,
    userStopHolds: own.userStopHolds === true,
    outstanding: own.outstanding !== undefined,
    noticedAt: Math.max(0, ...lineage.map((f) => Math.max(f?.settledNoticedAt ?? 0, f?.takenNoticedAt ?? 0))),
    covered: Math.max(0, ...lineage.map((f) => coveredBy(f ?? {}))),
  }
}

export const cooldownOf = (state: State, w: string, config: Config['messaging']): MessagingReads['messaging/cooldown'] => {
  const own = state.cooldowns.get(w)
  if (own) return { seconds: own.seconds, source: 'assignment' }
  if (config?.cooldownSeconds !== undefined) return { seconds: config.cooldownSeconds, source: 'messaging.cooldownSeconds' }
  return { seconds: 60, source: 'default' }
}

/** Only uncovered user mail cuts in. Older mail may stay pending across many notices. */
export const wakeAt = (state: State, x: Wakeable, config: Config['messaging']): number => {
  if (!x.noticedAt) return 0
  for (const n of state.pending.get(x.w)?.keys() ?? []) {
    if (n > x.covered && state.msgs.get(n)!.w === USER) return 0
  }
  return x.noticedAt + cooldownOf(state, x.w, config).seconds * 1000
}

/** The last message a worker has pending: `0` with none. */
export const lastPending = (state: State, w: string): number => Math.max(0, ...(state.pending.get(w)?.keys() ?? []))

/**
 * The `through` of the wake a worker is due, or `undefined`. A message its lineage's notices don't cover invites one,
 * so mail a resumed worker was already invited to read never wakes it again, and mail a notice the user's stop undid
 * or its runtime refused wakes it once the user prompts again. One at a time: none while its last is outstanding.
 * None after the user stopped its turn, until the user's next prompt: a stop no one is known to have made doesn't hold
 * wakes. None while it is starting or waits on the user, until it doesn't.
 */
export const wakeDue = (x: Wakeable, last: number): number | undefined =>
  x.notices && last > x.covered && !x.outstanding && !x.userStopHolds && !deferred(x.status) ? last : undefined

/**
 * The notice a session's runtime is to take: its outstanding wake, while the worker still has mail the wake's notice
 * would invite it to read (`last`, its last pending, past `covered`), held back while the worker takes no notice
 * (`deferred`, as a dialog can open between a wake and its read) or the user's stop holds. Its `through` is the
 * worker's last pending as it is read, so mail that came after the wake rides on the same notice.
 */
export const noticeOf = (x: Pick<Wakeable, 'status' | 'userStopHolds' | 'covered'>, wake: Facts['outstanding'], last: number): { through: number; wake: number; text: string } | undefined =>
  wake !== undefined && last > x.covered && !x.userStopHolds && !deferred(x.status) ? { through: last, wake: wake.wake, text: NOTICE } : undefined

/**
 * Why a worker still has message `m`, as its card and its sessions' facts tell: `undefined` for a pending holder that
 * is no worker's card (the user, an extension). Mail a settled notice covers was woken for; otherwise the user's stop,
 * which holds back any outstanding or refused notice, comes before a wake.
 */
export const heldOf = (m: number, card: Card | undefined, sessionOf: (session: string) => Session | undefined): Held | undefined => {
  if (!card) return undefined
  if (!card.onDuty) return { t: 'off-duty' }
  const x = wakeableOf(card, sessionOf)
  if (!x) return { t: 'not-running' }
  const lineage = card.lineage.map((s) => sessionOf(s.id)?.facts)
  const wokeAt = Math.max(0, ...lineage.map((f) => f?.wokeAt ?? 0))
  const settled = Math.max(0, ...lineage.map((f) => f?.coveredThrough ?? 0))
  if (m <= settled && wokeAt) return { t: 'woken', at: wokeAt }
  if (x.userStopHolds) return { t: 'stopped' }
  if (!x.notices) return { t: 'no-notices' }
  if ((m <= x.covered || x.outstanding) && wokeAt) return { t: 'woken', at: wokeAt }
  return { t: 'not-woken' }
}
