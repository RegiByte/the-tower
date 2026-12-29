/**
 * Which logs Tidy offers to archive, sessions' and streams': gzipped in place, a session's split in two, read the same
 * everywhere, never deleted (decision `log-retention`).
 */
import { carriedOn, type Card } from './board.ts'
import { KEPT_WHOLE, SPLIT_RULE } from './split-rule.ts'

/** What `oldLogs` reads of a session: a card, or the board's entry for a session it leaves out. */
type Ended = Pick<Card, 'id' | 'startedAt' | 'enteredAt' | 'live' | 'onDuty'> & { continuedBy?: { id: string } }

/**
 * A session's log on disk: archived (gzipped) or plain, and its size in bytes on disk; `split`, of an archive split in
 * two, the rule its screen part names, `screen` that part's size on disk and, once Tidy trimmed it to its last frame,
 * when (`trimmed`, ISO); of one kept whole (`KEPT_WHOLE`), why its split failed its check (`why`).
 */
export type LogFile = { archived: boolean; bytes: number; split?: string; screen?: { bytes: number; trimmed?: string; why?: string } }

/** An archive kept whole, its split having failed its check, and why. */
export type KeptWhole = { id: string; why: string }

/** A plain log Tidy would archive, by session id, with its size on disk. */
export type OldLog = { id: string; bytes: number }

const DAY_MS = 86_400_000

/**
 * The plain logs of the sessions whose worker, as it runs now, ended more than `days` ago: not running, and not
 * stranded with a conversation waiting to be resumed. A worker's sessions go together, so a resume chain in use keeps
 * every log it reads its brief from plain. Oldest first. `days` unset: none.
 */
export const oldLogs = (sessions: Ended[], logs: Map<string, LogFile>, days: number | undefined, now: number): OldLog[] => {
  if (days === undefined) return []
  const byId = new Map(sessions.map((c) => [c.id, c]))
  const ended = (c: Ended) => !c.live && !c.onDuty && c.enteredAt <= now - days * DAY_MS
  return sessions
    .filter((c) => logs.get(c.id)?.archived === false && ended(carriedOn(byId, c.id)!))
    .sort((a, b) => a.startedAt - b.startedAt)
    .map((c) => ({ id: c.id, bytes: logs.get(c.id)!.bytes }))
}

/**
 * The archives of the floor's sessions Tidy would split in two: gzipped whole, or split by another rule than this
 * tower's (`SPLIT_RULE`); one whose split this rule already refused (`KEPT_WHOLE`) is not offered again, and one whose
 * screen part was trimmed stays under the rule it was split by: its output is gone. Oldest first.
 */
export const unsplitLogs = (sessions: Ended[], logs: Map<string, LogFile>): OldLog[] =>
  sessions
    .filter((c) => logs.get(c.id)?.archived && logs.get(c.id)!.split !== SPLIT_RULE && logs.get(c.id)!.split !== KEPT_WHOLE && logs.get(c.id)!.screen?.trimmed === undefined)
    .sort((a, b) => a.startedAt - b.startedAt)
    .map((c) => ({ id: c.id, bytes: logs.get(c.id)!.bytes }))

/** The floor's archives kept whole because their split failed its check (`KEPT_WHOLE`), each with why. Oldest first. */
export const keptWholeLogs = (sessions: Ended[], logs: Map<string, LogFile>): KeptWhole[] =>
  sessions
    .filter((c) => logs.get(c.id)?.split === KEPT_WHOLE)
    .sort((a, b) => a.startedAt - b.startedAt)
    .map((c) => ({ id: c.id, why: logs.get(c.id)!.screen!.why! }))

/**
 * The split archives whose screen part Tidy would trim to its last frame (`retention.screenDays`): split by this
 * tower's rule, not trimmed yet, and of a worker, as it runs now, that ended more than `days` ago, as `oldLogs` reads
 * it. Each with its screen part's size on disk. Oldest first. `days` unset: none.
 */
export const oldScreens = (sessions: Ended[], logs: Map<string, LogFile>, days: number | undefined, now: number): OldLog[] => {
  if (days === undefined) return []
  const byId = new Map(sessions.map((c) => [c.id, c]))
  const ended = (c: Ended) => !c.live && !c.onDuty && c.enteredAt <= now - days * DAY_MS
  const trimmable = (log: LogFile | undefined) => log?.split === SPLIT_RULE && log.screen !== undefined && log.screen.trimmed === undefined
  return sessions
    .filter((c) => trimmable(logs.get(c.id)) && ended(carriedOn(byId, c.id)!))
    .sort((a, b) => a.startedAt - b.startedAt)
    .map((c) => ({ id: c.id, bytes: logs.get(c.id)!.screen!.bytes }))
}

/**
 * A stream's month file on disk, by its path under `streams/` (`system/probe.quota/2026-09.jsonl`), or the jobs log's as
 * `jobs/<month>` (`jobs/2026-09.jsonl`), and its size in bytes on disk.
 */
export type StreamMonth = { file: string; archived: boolean; bytes: number }

/** A plain month file Tidy would archive. */
export type OldStream = { file: string; bytes: number }

/** When a month file's month ends (epoch ms): the start of the next UTC month. */
const monthEnd = (file: string): number => {
  const [, year, month] = /(\d{4})-(\d{2})\.jsonl$/.exec(file)!
  return Date.UTC(Number(year), Number(month), 1)
}

/** The plain month files whose month ended more than `days` ago: nothing appends to them again. Oldest first. `days` unset: none. */
export const oldStreams = (months: StreamMonth[], days: number | undefined, now: number): OldStream[] => {
  if (days === undefined) return []
  return months
    .filter((m) => !m.archived && monthEnd(m.file) <= now - days * DAY_MS)
    .sort((a, b) => monthEnd(a.file) - monthEnd(b.file) || a.file.localeCompare(b.file))
    .map(({ file, bytes }) => ({ file, bytes }))
}
