import type { SessionHeader } from '../shared/model.ts'
import type { BlockedKind } from './blocked.ts'
import { chainsOf, continuations, lineage } from './chains.ts'
import { factsAfter, initialFacts, type Facts, type FoldEvent, type Session } from './facts.ts'
import type { Status } from './status.ts'

/**
 * The status a session entered, when (epoch ms): `blocked` names the screen a `blocked` session shows. A `blocked`
 * session whose screen changes has a change of its own, at the time the new screen showed.
 */
export type StatusChange = { at: number; status: Status; blocked?: BlockedKind }

/** The percent of its context window a session used from `at` (epoch ms), as its runtime last measured it. */
export type ContextChange = { at: number; percent: number }

/**
 * One session of a worker's lineage over its log: each status it entered, as the card's `status` and `enteredAt` read
 * while it ran, and each change of its context use, oldest first. A status the tower adds from outside the log
 * (`lost`) is not in it. @since 2.%NEXT:tower%
 */
export type SessionTimeline = { id: string; startedAt: number; status: StatusChange[]; context: ContextChange[] }

/** `at`: in seconds since the session's start. */
const statusChange = (header: SessionHeader, { state }: Facts, at: number): StatusChange => ({
  at: header.startedAt + at * 1000,
  status: state.status,
  ...(state.blocked && { blocked: state.blocked }),
})

/** A session's timeline, folded from its log as its facts are (`factEvents`). */
const sessionTimeline = (header: SessionHeader, events: FoldEvent[]): SessionTimeline => {
  const step = factsAfter(header)
  let facts = initialFacts(header)
  const status: StatusChange[] = [statusChange(header, facts, facts.state.since)]
  const context: ContextChange[] = []
  for (const event of events) {
    const before = facts
    facts = step(facts, event)
    if ('unreadable' in event) continue
    if (facts.state.status !== before.state.status) status.push(statusChange(header, facts, facts.state.since))
    else if (facts.state.blocked !== before.state.blocked) status.push(statusChange(header, facts, event[0]))
    if (facts.context !== undefined && facts.context !== before.context) context.push({ at: header.startedAt + event[0] * 1000, percent: facts.context })
  }
  return { id: header.id, startedAt: header.startedAt, status, context }
}

/**
 * Each session the worker `session` ran as, up to it, oldest first, with its timeline. `eventsOf`: a session's events as
 * its facts fold them (`factEvents`). @since 2.%NEXT:tower%
 */
export const timelineOf = (session: Session, sessions: Session[], eventsOf: (s: Session) => FoldEvent[]): SessionTimeline[] => {
  const continued = continuations(sessions, chainsOf(sessions))
  return lineage(session, (s) => continued.get(s)).map((s) => sessionTimeline(s.header, eventsOf(s)))
}
