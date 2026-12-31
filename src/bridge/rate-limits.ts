/**
 * The account's rate limits (kind `tower/rate-limits`, decision `probes`): what the sessions' turns read, beside the
 * readings every started extension appends to a stream fact of that kind. The core folds each such stream into
 * `LimitFacts`, and reads the board's limits, extra usage, the weekly budget and outside use from them and the sessions.
 */
import type { CommandLimits } from './board.ts'
import { limitsRead, type Facts, type RateLimit } from './facts.ts'
import { offSchema, type ReadPast, type StreamFact } from './streams.ts'
import { capabilityOf, streamFolder, type Manifest } from '../shared/extensions.ts'
import { commandNames, type Config, type SessionHeader } from '../shared/model.ts'
import { RateLimitsReading } from '../shared/rate-limits.ts'

/**
 * Extra usage: credits spent past the plan's limits, up to a monthly limit, in `currency` units, as read `at` (epoch
 * ms). `reached`: the monthly limit is spent.
 */
export type ExtraUsage = { at: number; enabled: boolean; used: number; limit: number; currency: string; reached: boolean }

/** A limit's percent climbed `points` from the reading at `from` to the next at `to` (epoch ms), in the window resetting at `resetsAt`. */
export type Rise = [from: number, to: number, points: number, resetsAt: string]

/** What one stream's rate-limit readings naming one `argv` command say. */
export type LimitFacts = {
  /** The command they name; absent for readings that name none. */
  command?: string
  limitReadings: Facts['limitReadings']
  rateLimits?: Facts['rateLimits']
  /** By limit kind, each climb between two readings in a row of the same window: the readings of one source round alike. */
  rises: Record<string, Rise[]>
  /** The account's extra usage as the last reading that had it said. */
  extraUsage?: ExtraUsage
}

export const NO_LIMITS: LimitFacts = { limitReadings: {}, rises: {} }

/** The climbs from the limits of one reading to the next's, by kind. */
const risesTo = (rises: LimitFacts['rises'], before: Facts['rateLimits'], at: number, limits: RateLimit[]): LimitFacts['rises'] =>
  limits.reduce((next, { kind, percentUsed, resetsAt }) => {
    const was = before?.limits.find((l) => l.kind === kind)
    if (!before || !was || !resetsAt || was.resetsAt !== resetsAt || percentUsed <= was.percentUsed) return next
    return { ...next, [kind]: [...(next[kind] ?? []), [before.at, at, percentUsed - was.percentUsed, resetsAt] as Rise] }
  }, rises)

/** One reading folded on, at its moment: a reading with no limits keeps the last, as one without extra usage does. */
const limitsStep = (facts: LimitFacts, at: number, { limits, extraUsage }: RateLimitsReading): LimitFacts => {
  const extra = extraUsage ? { at, ...extraUsage } : facts.extraUsage
  return {
    ...facts,
    limitReadings: limitsRead(facts.limitReadings, at, limits),
    rateLimits: limits.length ? { at, limits } : facts.rateLimits,
    rises: risesTo(facts.rises, facts.rateLimits, at, limits),
    ...(extra && { extraUsage: extra }),
  }
}

/** One reading folded onto a stream's facts, kept apart by the command it names: two accounts' readings make no climb. */
export const streamLimitsStep = (state: LimitFacts[], at: number, read: RateLimitsReading): LimitFacts[] => {
  const own = state.find((f) => f.command === read.command) ?? { ...NO_LIMITS, ...(read.command !== undefined && { command: read.command }) }
  return [...state.filter((f) => f !== own), limitsStep(own, at, read)]
}

/** A stream's readings folded: each fact the `reading` of its code says is one, the rest passed over. */
export const limitFacts = (facts: StreamFact[], reading: (code: string, fact: unknown) => RateLimitsReading | undefined): LimitFacts[] =>
  facts.reduce<LimitFacts[]>((state, [at, code, fact]) => {
    const read = reading(code, fact)
    return read ? streamLimitsStep(state, at, read) : state
  }, [])

export type LimitsFrom = 'session' | 'probe'

/** One account's limits: the newest reading of its sessions' turns or its streams. */
type LimitsRead = Pick<CommandLimits, 'rateLimits' | 'rateLimitsAt' | 'rateLimitsFrom'>

/** The newest of the readings. */
const newestReading = (readings: Facts['rateLimits'][]): Facts['rateLimits'] =>
  readings.reduce<Facts['rateLimits']>((latest, r) => (r && (!latest || r.at > latest.at) ? r : latest), undefined)

/**
 * How much older than the newest reading a limit only the other source reads may be and stay beside it, under the
 * newest reading's age: the quota probe at its interval keeps a model's week there; off or backing off, it leaves.
 */
const CARRIED_MS = 15 * 60_000

/**
 * Rate limits belong to the account: the newest reading, a session's or a stream's, stands for every limit it has; a
 * limit only the other reads (a model's own week, which only the quota probe reads) is the other's newest, while that
 * is at most `CARRIED_MS` older and its window had not reset as of the newest.
 */
export const accountLimits = (sessions: Pick<Facts, 'rateLimits'>[], streams: LimitFacts[]): LimitsRead => {
  const [session, stream] = [newestReading(sessions.map((f) => f.rateLimits)), newestReading(streams.map((f) => f.rateLimits))]
  const [latest, other, from] = session && (!stream || session.at >= stream.at) ? [session, stream, 'session' as const] : [stream, session, 'probe' as const]
  if (!latest) return { rateLimits: [], rateLimitsAt: undefined, rateLimitsFrom: undefined }
  const carried = other && latest.at - other.at <= CARRIED_MS ? other.limits : []
  const only = carried.filter((l) => !latest.limits.some((n) => n.kind === l.kind) && (!l.resetsAt || Date.parse(l.resetsAt) > latest.at))
  return { rateLimits: [...latest.limits, ...only], rateLimitsAt: latest.at, rateLimitsFrom: from }
}

/** The newest reading's extra usage among the streams'. */
const extraUsageOf = (streams: LimitFacts[]): { extraUsage?: ExtraUsage } => {
  const newest = streams.reduce<ExtraUsage | undefined>((a, s) => (s.extraUsage && (!a || s.extraUsage.at > a.at) ? s.extraUsage : a), undefined)
  return newest ? { extraUsage: newest } : {}
}

/** What one account's limits are read from: `command` in `argv`, absent in single-command mode. */
type Account<S> = { command?: string; sessions: S[]; streams: LimitFacts[] }

/**
 * Every command's sessions and streams of readings, in `argv`'s order, the default command's first. What names no
 * command is the default's; what names one `argv` no longer has is no account's. In single-command mode the one
 * account holds everything.
 */
export const accountsOf = <S extends { header: Pick<SessionHeader, 'command'> }>(config: Config, sessions: S[], streams: LimitFacts[]): Account<S>[] => {
  const names = commandNames(config, 'claude')
  if (names === undefined) return [{ sessions, streams }]
  const named = (command: string, name: string | undefined) => (name ?? names[0]) === command
  return names.map((command) => ({
    command,
    sessions: sessions.filter((s) => named(command, s.header.command)),
    streams: streams.filter((f) => named(command, f.command)),
  }))
}

/** One account's entry of `board.limits`. */
export const commandLimits = ({ command, sessions, streams }: Account<{ facts: Pick<Facts, 'rateLimits'> }>): CommandLimits => {
  const turnLimits = newestReading(sessions.map((s) => s.facts.rateLimits))
  return {
    ...(command !== undefined && { command }),
    ...accountLimits(sessions.map((s) => s.facts), streams),
    ...(turnLimits && { turnLimits }),
    ...extraUsageOf(streams),
  }
}

/**
 * A system stream whose facts hold rate-limit readings: its folder, the extension whose manifest declared it first
 * (`id`) and the stream's name there, what of a fact is one (`undefined` for none), and which facts the core reads
 * past: one of a kinded code off the kind's schema, which another implementation of the capability may have written.
 */
type ReadingStream = { folder: string; id: string; stream: string; reading: (code: string, fact: unknown) => RateLimitsReading | undefined; readsPast: (fact: StreamFact) => ReadPast | undefined }

/**
 * Every system stream of `manifests` whose fact codes declare the kind, once per folder. Read from what the manifests
 * declare, whatever runs: stored facts are folded the same while their extension is off or failed.
 */
export const readingStreams = (manifests: Manifest[]): ReadingStream[] => {
  const found = new Map<string, ReadingStream>()
  for (const manifest of manifests) {
    for (const [name, stream] of Object.entries(manifest.streams ?? {})) {
      if (stream.scope !== 'system') continue
      const folder = streamFolder(`${capabilityOf(manifest)}.${name}`)
      const kinded = new Set(Object.entries(stream.facts).flatMap(([code, f]) => (f.kind === 'tower/rate-limits' ? [code] : [])))
      if (found.has(folder) || !kinded.size) continue
      found.set(folder, {
        folder,
        id: manifest.id,
        stream: name,
        reading: (code, fact) => (kinded.has(code) ? (fact as RateLimitsReading) : undefined),
        readsPast: ([, code, fact]) => {
          const read = kinded.has(code) ? RateLimitsReading.safeParse(fact) : undefined
          return read?.success === false ? offSchema(read.error.issues) : undefined
        },
      })
    }
  }
  return [...found.values()]
}
