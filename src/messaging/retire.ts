/**
 * Assignment ends: which sessions' ends are evidenced in their logs, and the `retire` each needs that the messaging log
 * doesn't hold yet. The same facts whether the tower was up when the session ended or read its log later.
 */
import { killedOutside, type Session } from '../bridge/facts.ts'
import type { Draft, End, RetireFact } from './facts.ts'
import type { State } from './fold.ts'
import { TOWER } from './keys.ts'

/**
 * A session's evidenced end and when it was (epoch ms): an exit that is neither the host stopping nor a kill from
 * outside the tower, whatever its code, or the user letting it go. A lost session, a host stop and an outside kill
 * are no evidence: the worker may carry on.
 */
export const endOf = ({ header, facts }: Session): { end: Exclude<End, 'user'>; at: number } | undefined => {
  if (facts.exitCode !== undefined && !facts.hostStopped && !killedOutside(facts)) return { end: 'exit', at: header.startedAt + facts.state.since * 1000 }
  if (facts.letGoAt !== undefined) return { end: 'let-go', at: header.startedAt + facts.letGoAt * 1000 }
  return undefined
}

/** A session that ended, its worker, and the sessions of its lineage up to and including it. */
export type Ending = { session: string; w: string; upTo: string[]; end: Exclude<End, 'user'>; at: number }

/** Every evidenced end among `sessions`, each with its lineage. `continued`: each session to the one it continues (`continuations`). */
export const endingsOf = (sessions: Session[], continued: Map<Session, Session>): Ending[] => {
  const lineage = (s: Session): string[] => {
    const before = continued.get(s)
    return [...(before ? lineage(before) : []), s.header.id]
  }
  return sessions.flatMap((s) => {
    const ended = endOf(s)
    if (!ended) return []
    const upTo = lineage(s)
    return [{ session: s.header.id, w: upTo[0], upTo, ...ended }]
  })
}

/**
 * The sessions among `sessions` whose evidenced end came after the log began and that the log holds no retire for:
 * cheap to ask of every session on every change, so the lineage `endingsOf` needs is read only when one is due.
 */
export const endsDue = (state: State, sessions: Session[]): Session[] => {
  if (state.began === undefined) return []
  const began = Date.parse(state.began)
  return sessions.filter((s) => {
    const ended = endOf(s)
    return ended !== undefined && ended.at > began && !state.retired.has(s.header.id)
  })
}

/** The follows a session's end takes away: its worker's, made by a session of its lineage up to it, not renewed by a later one. */
export const endsOf = (state: State, w: string, upTo: string[]): string[] =>
  [...(state.follows.get(w) ?? [])].filter(([, session]) => upTo.includes(session)).map(([on]) => on)

/**
 * The ends the log lacks a retire for, in the order the sessions ended: each evidenced end after the log began. None
 * before the log's first fact: no earlier session could follow anything.
 */
export const missingRetires = (state: State, endings: Ending[]): Ending[] => {
  if (state.began === undefined) return []
  const began = Date.parse(state.began)
  return endings.filter((e) => e.at > began && !state.retired.has(e.session)).sort((a, b) => a.at - b.at || a.session.localeCompare(b.session))
}

/** The retire of an ending, its `ends` read from `state` as it stands when the retire is written. */
export const retireOf = (state: State, { session, w, upTo, end }: Pick<Ending, 'session' | 'w' | 'upTo'> & { end: End }): Draft<RetireFact> => {
  const ends = endsOf(state, w, upTo)
  const cooldown = state.cooldowns.get(w)
  const endsCooldown = cooldown && upTo.includes(cooldown.session)
  return { t: 'retire', by: TOWER, w, session, end, ...(endsCooldown && { endsCooldown: true as const }), ...(ends.length ? { ends } : {}) }
}
