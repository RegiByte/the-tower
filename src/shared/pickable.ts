import type { Board, Card } from '../bridge/board.ts'
import type { MessagingReads } from '../messaging/reads.ts'
import { cardSubject, linesOf, rankedBadges } from './adds.ts'
import { workerKeyOf } from './crews.ts'
import { drawnTitle, headOf } from './head.ts'
import { ago } from './format.ts'
import { lampOf, statusName } from './status-words.ts'

/** A picker row. The key is stable across groups. A worker's id is its messaging key, session is its latest card. */
export type PickOption = {
  key: string
  id: string
  label: string
  hint: string
} & (
  | { kind: 'worker'; session: string; runtime: string; state: { lamp: string; word: string } }
  | { kind: 'thread' | 'channel' | 'direct' | 'user' | 'document' }
)

/** One named group in display order, with an optional explanation even when empty. */
export type PickGroup = { label: string; items: PickOption[]; hint?: string }
/** Ordered groups and a notice for the search box. */
export type PickResults = { groups: PickGroup[]; notice: string }
type Threads = MessagingReads['messaging/threads']
type Kind = Exclude<PickOption['kind'], 'document'>
/** Board, messaging results and context a host supplies for one search. */
export type PickSources = {
  board: Board
  now: number
  kinds: Kind[]
  archive?: Card[]
  channels?: MessagingReads['messaging/channels']['channels']
  /** The private conversations available to this viewer, by key and display name. */
  direct?: { id: string; label: string; hint: string }[]
  /** The complete messaging/threads answer for the query. On read failure supply the error with the remaining sources. */
  threads?: Threads
  error?: string
  /** Unfiltered threads, for the nearest numbers when a message is missing. */
  nearby?: Threads
  /** Already ranked by the host. Keys repeated in the regular groups appear here only. */
  context?: PickGroup
}

const worker = (board: Board, c: Card, now: number): PickOption => {
  const id = workerKeyOf(c)
  const badges = rankedBadges(board, cardSubject(c)).map(b => b.label)
  const head = headOf(board, c)
  const hint = [head && drawnTitle(board, c, head), ...badges, ...linesOf(board, c.id), c.project].filter(Boolean).join(' · ')
  const state = c.onDuty ? { lamp: lampOf(c), word: statusName(c) } : { lamp: 'quiet', word: `gone home ${ago(now - (c.letGoAt ?? c.enteredAt))} ago` }
  return { kind: 'worker', key: 'worker:' + id, id, session: c.id, label: c.callsign, runtime: c.runtime, hint, state }
}

const threadRows = ({ threads, names }: Threads): PickOption[] => threads.map(({ root, firstLine, home, size }) => ({
  kind: 'thread', key: 'm' + root, id: String(root), label: firstLine || 'Untitled thread',
  hint: `${names[home] ?? home} · ${size} ${size === 1 ? 'message' : 'messages'}`,
}))

const labels = { worker: 'Workers', thread: 'Threads', channel: 'Channels', direct: 'Private conversations', user: 'User' }

/**
 * Search results for tower-picker. Supply the kinds in display order and the thread read for this query
 * (including matches in replies). An exact m-number read returns its containing thread alone.
 */
export function pickable(query: string, sources: PickSources): PickResults {
  const { board, context, threads, nearby, kinds, now } = sources
  const q = query.trim().toLowerCase()
  const needle = q.replace(/^@/, '')
  const matches = (o: PickOption) => [o.label, o.hint, o.id, o.kind === 'thread' ? o.key : ''].some(s => s.toLowerCase().includes(needle))
  const groups: PickGroup[] = []
  const seen = new Set<string>()
  const group = ({ label, items, hint }: PickGroup) => {
    const rows = items.filter(o => {
      if (seen.has(o.key)) return false
      seen.add(o.key)
      return true
    })
    if (rows.length || hint) groups.push({ label, items: rows, hint })
  }
  if (context) group({ ...context, items: context.items.filter(matches), hint: q ? undefined : context.hint })
  const rows: Record<Kind, () => PickOption[]> = {
    worker: () => [...board.floors.flatMap(f => f.cards), ...(sources.archive ?? [])]
      .filter(c => !c.continuedBy).sort((a, b) => Number(b.onDuty) - Number(a.onDuty) || b.enteredAt - a.enteredAt)
      .map(c => worker(board, c, now)),
    thread: () => threads ? threadRows(threads) : [],
    channel: () => (sources.channels ?? []).map(c => ({ kind: 'channel', key: c.home, id: c.home, label: '#' + c.name, hint: c.about })),
    direct: () => (sources.direct ?? []).map(d => ({ ...d, kind: 'direct', key: 'direct:' + d.id })),
    user: () => [{ kind: 'user', key: 'user', id: 'user', label: board.user.name, hint: '@user' }],
  }
  const first = !q || /^@|^[a-z][a-z0-9]*-\d*$/i.test(q) ? 'worker' : /^m?\d+$/.test(q) ? 'thread' : undefined
  const order: Kind[] = first && kinds.includes(first) ? [first, ...kinds.filter(k => k !== first)] : kinds
  for (const kind of order) {
    const items = rows[kind]()
    if (kind === 'worker' && needle) {
      const rank = (o: PickOption) => o.label.toLowerCase() === needle ? 0 : o.label.toLowerCase().startsWith(needle) ? 1 : 2
      items.sort((a, b) => rank(a) - rank(b))
    }
    group({ label: labels[kind], items: kind === 'thread' ? items : items.filter(matches) })
  }
  let notice = sources.error ?? ''
  if (!notice && kinds.includes('thread') && /^m\d+$/.test(q)) {
    const root = threads?.threads[0]?.root
    if (!root) {
      notice = `No message ${q}.`
      const n = Number(q.slice(1))
      if (nearby) group({ label: 'Nearest threads', items: threadRows(nearby).sort((a, b) => Math.abs(+a.id - n) - Math.abs(+b.id - n)).slice(0, 2) })
    } else if ('m' + root !== q) notice = `${q} is a reply in m${root}. Add its thread?`
  }
  if (!groups.length) {
    const hints = { worker: 'callsign', thread: 'message number, title or text', channel: '#channel', user: '@user', direct: 'conversation' }
    notice = [notice || 'No matches.', 'Search by ' + kinds.map(k => hints[k]).join(', ') + '.'].join(' ')
  }
  return { groups, notice }
}
