import type { Card } from '/lib/board.js'
import type { Brief } from '/lib/brief.js'
import { handleOf } from './files.ts'

/** Who gave a turn's prompt when neither the user nor another worker did, by its origin. */
const ORIGIN_LABEL = { notice: 'Tower notice', task: 'Background task', schedule: 'Scheduled prompt', plugin: 'Plugin' } as const

/** Each session owns only its own turns. Re-entering a conversation repeats the entire thread. */
export const history = (briefs: Brief[], card: Pick<Card, 'hiredBy'>) => {
  const sessions = Map.groupBy(briefs, (brief) => brief.session.id)
  return [...sessions].reverse().flatMap(([session, threads]) => {
    const conversations = new Map(threads.map((brief) => [brief.id, brief.turns]))
    return [...conversations].flatMap(([conversation, turns]) =>
      turns.filter((turn) => turn.session === session).map((turn) => ({ session, conversation, turn })))
      .sort((a, b) => a.turn.startedAt - b.turn.startedAt)
  }).map((entry, i) => ({
    n: i + 1,
    ...entry,
    from: entry.turn.from?.callsign ?? (entry.turn.origin ? ORIGIN_LABEL[entry.turn.origin] : i === 0 ? card.hiredBy?.callsign : undefined),
  }))
}

export const rowsOf = (entries: ReturnType<typeof history>) => entries.map(({ n, session, conversation, turn, from }) => ({
  n, session, conversation,
  startedAt: turn.startedAt,
  ...(from && { from }),
  prompt: turn.prompt,
  failed: turn.error !== undefined,
  ...(turn.answer !== undefined && { answer: turn.answer }),
  words: turn.steps.flatMap((s) => s.t === 'text' ? [s.text] : []),
  tools: turn.steps.filter((s) => s.t === 'tool').length,
  sent: turn.steps.filter((s) => s.t === 'sent').length,
  shown: turn.steps.filter((s) => s.t === 'shown').length,
  showings: turn.steps.flatMap((s) => s.t === 'shown'
    ? [{ kind: s.kind, target: s.target, ...(s.title !== undefined && { title: s.title }), ...(s.kind === 'file' && { handle: handleOf(s.target) }) }]
    : []),
}))
