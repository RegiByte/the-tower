/**
 * Streams: logs of facts the tower observes that belong to no session, one file per UTC month
 * (`streams/<scope>/<stream>/YYYY-MM.jsonl`), each a header line then `[t, code, fact, writer]` events. Every stream is
 * read the same way: each fact stands alone. A line written before writers were stamped has no `writer`.
 */

/** A stream's first line: each event's `t` is seconds since `startedAt` (epoch ms), the start of the file's UTC month. */
export type StreamHeader = { stream: string; startedAt: number; version: 1 }

/** A line of a stream after its header: `t` in seconds from the header's `startedAt`. */
export type StreamEvent<C extends string = string, F = unknown> = [t: number, code: C, fact: F, writer?: Writer]

/**
 * The implementation that wrote a fact and its version, `<id>@<version>`: an extension's id and its manifest's
 * version (`triage-pro@1.2`), or `tower@<API_VERSION>` for the tower's own. A capability's stream passes from one
 * implementation to the next, so only the stamp says who wrote a fact once its writer is replaced or gone.
 */
export type Writer = `${string}@${string}`

/**
 * A fact at its moment, epoch ms, with its code, and its `writer` (@since 2.%NEXT:tower%): absent on a line written
 * before writers were stamped, whose writer is unknown.
 */
export type StreamFact<C extends string = string, F = unknown> = [at: number, code: C, fact: F, writer?: Writer]

/** The start of `at`'s UTC month: a stream's file is named by it, and its events counted from it. */
export const monthStart = (at: number): number => {
  const d = new Date(at)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)
}

export const monthFile = (at: number): string => `${new Date(at).toISOString().slice(0, 7)}.jsonl`

/** The event a fact is appended as, to the file of its month. */
export const eventAt = (at: number, code: string, fact: unknown): [t: number, code: string, fact: unknown] => [Math.round(at - monthStart(at)) / 1000, code, fact]

const parsed = (line: string): unknown => {
  try {
    return JSON.parse(line)
  } catch {
    return undefined
  }
}

/**
 * Why a fold reads a fact past without stepping it: its code is one the reader declares no schema for (`unknown`), or
 * the fact fails the reader's schema for its code (`off`), `why` its first failing place.
 */
export type ReadPast = { t: 'unknown' } | { t: 'off'; why: string }

/** The facts a fold read past under one code: how many, why the first was, and the writer of the first stamped one, unless none was. */
export type PastTally = { count: number; first: ReadPast; writer?: Writer }

/** A fact read past for the first of the `issues` its reader's schema found. */
export const offSchema = (issues: readonly { path: readonly PropertyKey[]; message: string }[]): ReadPast => ({ t: 'off', why: `${issues[0].path.join('.') || 'value'}: ${issues[0].message}` })

/** A stream file's facts, and how many of its lines are no JSON. */
export type StreamText = { facts: StreamFact[]; unreadable: number }

/**
 * A stream file's facts; the text after the last newline is a line still being written. Each fact stands alone, so a
 * line that is no JSON (an append torn by a crash, a hand edit) costs that fact only: it is counted and passed over.
 * A header that is no JSON leaves no fact to place in time.
 */
export const streamFacts = (text: string): StreamText => {
  const [header, ...events] = text.split('\n').slice(0, -1).map(parsed) as [StreamHeader | undefined, ...(StreamEvent | undefined)[]]
  const facts = header ? events.flatMap((e): StreamFact[] => (e ? [[header.startedAt + e[0] * 1000, ...(e.slice(1) as [string, unknown, Writer?])]] : [])) : []
  return { facts, unreadable: events.length + 1 - facts.length - (header ? 1 : 0) }
}
