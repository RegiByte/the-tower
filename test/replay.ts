import { readFileSync } from 'node:fs'
import path from 'node:path'
import { parseLog } from '../src/bridge/log.ts'
import { factsAfter, initialFacts, type FoldEvent } from '../src/bridge/facts.ts'
import type { Status } from '../src/bridge/status.ts'
import { normalizerOf } from '../src/bridge/normalize.ts'
import type { SessionLog } from '../src/shared/model.ts'

export const fixture = (name: string): SessionLog => parseLog(readFileSync(path.join(import.meta.dirname, 'fixtures', `${name}.jsonl`), 'utf8'))

/** A log's events as the folds read them. */
export const normalized = ({ header, events }: SessionLog) => events.flatMap(normalizerOf(header))

/** Every status a session passed through, with the second it entered it, as its facts fold: none after a break. */
/** Each change of what the session asks the user, as each ask's `kind call` (with its `agent` when a subagent's), at the time it changed. */
export const asksTimeline = ({ header, events }: SessionLog): [number, string[]][] => {
  const steps: [number, string[]][] = []
  const step = factsAfter(header)
  events.reduce((facts, event) => {
    const next = step(facts, event)
    if (next.state.asks !== facts.state.asks) steps.push([event[0], (next.state.asks ?? []).map((a) => [a.kind, a.call, a.agent].filter(Boolean).join(' '))])
    return next
  }, initialFacts(header))
  return steps
}

export const timeline = ({ header, events }: { header: SessionLog['header']; events: FoldEvent[] }): [Status, number][] => {
  const steps: [Status, number][] = []
  const step = factsAfter(header)
  events.reduce((facts, event) => {
    const next = step(facts, event)
    if (next.state.status !== facts.state.status) steps.push([next.state.status, next.state.since])
    return next
  }, initialFacts(header))
  return steps
}

/** Each main-loop turn that ended aborted, at its second, with who its facts say stopped it (`unknown` when none). */
export const stopsTimeline = ({ header, events }: SessionLog): [number, string][] => {
  const stops: [number, string][] = []
  const normalize = normalizerOf(header)
  const step = factsAfter(header)
  events.reduce((facts, event) => {
    const next = step(facts, event)
    const aborted = normalize(event).some((e) => e[1] === 'e' && e[2].t === 'turn.ended' && e[2].agent === undefined && e[2].reason === 'aborted')
    if (aborted) stops.push([event[0], next.stoppedBy ?? 'unknown'])
    return next
  }, initialFacts(header))
  return stops
}
