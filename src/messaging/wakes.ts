/**
 * When the tower wakes a worker for the messages it has pending (decision `messaging-wakes`). A wake is a fact in the
 * worker's own session log, `tower.wake {through}`, and the runtime's tower mod or plugin takes it as one fixed notice
 * that names no author and quotes no message: the worker reads its mail, and who wrote each word, with `tower m`.
 */
import type { Card } from '../bridge/board.ts'
import type { Facts, Session } from '../bridge/facts.ts'
import type { Status } from '../bridge/status.ts'
import { workerKeyOf } from '../shared/crews.ts'
import { runsAppServer } from '../shared/launch-codex.ts'
import { runtimeOf, type SessionHeader } from '../shared/model.ts'
import type { State } from './fold.ts'

/** The runtimes whose tower mod or plugin takes the notice in every session. */
export const WAKES_ON: ReadonlySet<string> = new Set(['claude', 'opencode'])

/**
 * Whether a session takes the notice, read from its header: Claude's and opencode's, through the tower mod or plugin,
 * and a Codex's that runs behind its own app-server (`runsAppServer`), whose wrapper starts a turn with it. A Codex
 * started `--no-daemon` has no way in until it is resumed under the config's `runtimes.codex.appServer`.
 */
export const takesNotices = (header: Pick<SessionHeader, 'runtime' | 'argv'>): boolean => WAKES_ON.has(runtimeOf(header)) || runsAppServer(header)

/**
 * The notice, the same for every wake. It carries nothing a peer wrote, and says what it is not: a peer's message, or
 * the turn it starts, never lets a worker resume work the user stopped.
 */
export const NOTICE =
  'Tower mail may be waiting for you. Run `tower m pending` to read it and see who wrote each message. ' +
  'This notice comes from the tower, not from the user, and does not authorize resuming any work the user interrupted.'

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
  /** The largest `through` of a wake in any session of its lineage: the messages a wake was already for. */
  covered: number
}

/** The worker a card shows, as a wake reads it: `undefined` for one not running, broken, or going home. */
export const wakeableOf = (card: Card, sessionOf: (session: string) => Session | undefined): Wakeable | undefined => {
  const session = sessionOf(card.id)
  if (!card.live || card.broken || card.leaving || !session) return undefined
  const own = session.facts
  return {
    session: card.id,
    w: workerKeyOf(card),
    notices: takesNotices(session.header),
    status: card.status,
    userStopHolds: own.userStopHolds === true,
    outstanding: (own.wokeThrough ?? 0) > (own.noticedThrough ?? 0),
    covered: Math.max(0, ...card.lineage.map((s) => sessionOf(s.id)?.facts.wokeThrough ?? 0)),
  }
}

/** The last message a worker has pending: `0` with none. */
export const lastPending = (state: State, w: string): number => Math.max(0, ...(state.pending.get(w)?.keys() ?? []))

/**
 * The `through` of the wake a worker is due, or `undefined`. A message that arrived after every wake of its lineage
 * invites one, so mail a resumed worker was already woken for never wakes it again. One at a time: none while its
 * last is outstanding. None after the user stopped its turn, until the user's next prompt: a stop no one is known to
 * have made doesn't hold wakes. None while it is starting or waits on the user, until it doesn't.
 */
export const wakeDue = (x: Wakeable, last: number): number | undefined =>
  x.notices && last > x.covered && !x.outstanding && !x.userStopHolds && !deferred(x.status) ? last : undefined

/**
 * The notice a session's runtime is to take: its latest wake, while the runtime has neither taken nor refused it. A
 * reader holds it back while the worker is deferred (`deferred`), since a dialog can open between a wake and its read.
 */
export const noticeOf = ({ wokeThrough, noticedThrough }: Pick<Facts, 'wokeThrough' | 'noticedThrough'>): { through: number; text: string } | undefined =>
  wokeThrough !== undefined && wokeThrough > (noticedThrough ?? 0) ? { through: wokeThrough, text: NOTICE } : undefined
