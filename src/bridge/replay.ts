/**
 * The replacement replay (decision `extensions`): a capability's streams as each of two implementations would read
 * them, from their manifests alone. A stream outlives the implementation that wrote it, so a replacement claims to
 * read what its predecessor wrote, and the predecessor, run again, what the replacement wrote. The replay names every
 * fact, and every member of one, a reader no longer sees: a stream or a code its manifest doesn't declare, a fact off
 * its schema, a member it doesn't declare, and a member it declares that the other implementation's facts never hold
 * (a rename). It proves what the log it is given holds, and no more: a changed meaning under the same shape is seen
 * only by the answers an author expects of the fold.
 */
import { isDeepStrictEqual } from 'node:util'
import { capabilityOf, type Manifest } from '../shared/extensions.ts'
import { undeclaredIn } from '../shared/json-schema.ts'
import { ownFact } from './own-facts.ts'
import type { Accepted } from './extensions.ts'
import type { StreamFact } from './streams.ts'

/** One implementation as the replay reads it: its writer stamp, `<id>@<version>` as its stream lines carry it, and its manifest's stores. */
export type Reader = { stamp: string } & Pick<Accepted, 'manifest' | 'schemas'>

/**
 * What a reader doesn't see, counted: `stream` the folder it was read from, `code` the facts', `writer` theirs when
 * stamped (the other implementation's stamp, for a member none of its facts holds, counted over its facts of the code).
 */
export type Unseen = { stream: string; code?: string; writer?: string; why: string; count: number; firstAt: number }

/** The declared top-level members of a code's schema: a rename is looked for among these only. */
const membersOf = (manifest: Manifest, name: string, code: string): string[] => Object.keys((manifest.streams?.[name]?.facts[code]?.schema.properties as Record<string, unknown> | undefined) ?? {})

/**
 * Everything `reader` doesn't see of `streams`, its capability's stream folders (`<cap>.<stream>`) with their facts in
 * order, held to `other`'s facts: a top-level member it declares that `other` doesn't declare at that code and no fact
 * `other` wrote of it holds, a rename.
 */
export const unseenBy = (reader: Reader, other: Reader, streams: ReadonlyMap<string, readonly StreamFact[]>): Unseen[] => {
  const cap = capabilityOf(reader.manifest)
  const tally = new Map<string, Unseen>()
  const count = (u: Omit<Unseen, 'count'>) => {
    const key = JSON.stringify([u.stream, u.code, u.writer, u.why])
    const held = tally.get(key)
    tally.set(key, held ? { ...held, count: held.count + 1 } : { ...u, count: 1 })
  }
  for (const [stream, facts] of streams) {
    const name = stream.slice(cap.length + 1)
    const declared = reader.manifest.streams?.[name]
    const heldByOther = new Map<string, { members: Set<string>; count: number; firstAt: number }>()
    for (const [at, code, fact, writer] of facts) {
      const where = { stream, code, writer, firstAt: at }
      if (!declared) {
        count({ ...where, why: `declares no stream ${name}` })
        continue
      }
      const own = ownFact(reader, name, code, fact)
      if (own.t === 'unknown') count({ ...where, why: `declares no code ${code}` })
      else if (own.t === 'off') count({ ...where, why: `reads it past, off its schema (${own.issues[0].path.join('.') || 'value'}: ${own.issues[0].message})` })
      else {
        for (const member of undeclaredIn(declared.facts[code].schema, own.value)) count({ ...where, why: `doesn't declare ${member}` })
        if (writer === other.stamp) {
          const seen = heldByOther.get(code) ?? { members: new Set<string>(), count: 0, firstAt: at }
          for (const key of Object.keys(own.value as object)) seen.members.add(key)
          heldByOther.set(code, { ...seen, count: seen.count + 1 })
        }
      }
    }
    for (const [code, { members, count: held, firstAt }] of heldByOther)
      for (const member of membersOf(reader.manifest, name, code))
        if (!members.has(member) && !membersOf(other.manifest, name, code).includes(member))
          tally.set(JSON.stringify([stream, code, other.stamp, member]), { stream, code, writer: other.stamp, firstAt, count: held, why: `declares ${member}, which ${other.stamp} doesn't declare and none of its facts holds` })
  }
  return [...tally.values()]
}

/**
 * One read asked of an implementation: by its path below the capability, with its params and query (every value a
 * string, as a request gives them), and the reply an author expects of it: the members it names, the rest let be.
 */
export type Ask = { read: string; params?: Record<string, string>; query?: Record<string, string>; expect?: unknown }

/**
 * What an implementation answered an ask: its `reply`, an error it chose (`refused`), a reply its schema doesn't take
 * (`off`), a throw, no read of that path (`unknown`), or why the throwaway start couldn't ask it (`unasked`): params
 * or a query it needs, a file it serves, or a member of the ctx that reaches past its own streams.
 */
export type Replied = { ask: Ask } & ({ t: 'reply'; reply: unknown } | { t: 'refused'; code: string; message: string } | { t: 'off'; why: string } | { t: 'threw'; why: string } | { t: 'unknown' } | { t: 'unasked'; why: string })

/** Where two replies first part: the path to it (`[1].priority`, empty for the whole reply) and each side's value there. */
export type Parting = { path: string; a: unknown; b: unknown }

const isPlain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

const joined = (at: string, key: string | number) => (typeof key === 'number' ? `${at}[${key}]` : at ? `${at}.${key}` : key)

/** Where `a` and `b` first part, walking arrays by index and objects by member name in order, or none when they are equal. */
export const partingOf = (a: unknown, b: unknown, at = ''): Parting | undefined => {
  if (isDeepStrictEqual(a, b)) return undefined
  if (Array.isArray(a) && Array.isArray(b)) {
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (i >= a.length || i >= b.length) return { path: joined(at, i), a: a[i], b: b[i] }
      const parting = partingOf(a[i], b[i], joined(at, i))
      if (parting) return parting
    }
  }
  if (isPlain(a) && isPlain(b)) {
    for (const key of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
      const parting = partingOf(a[key], b[key], joined(at, key))
      if (parting) return parting
    }
  }
  return { path: at, a, b }
}

/** Where a reply first misses what is expected of it: an object's members it names are walked, anything else is held whole. */
export const missedOf = (expect: unknown, got: unknown, at = ''): Parting | undefined => {
  if (isPlain(expect) && isPlain(got)) {
    for (const key of Object.keys(expect).sort()) {
      const missed = missedOf(expect[key], got[key], joined(at, key))
      if (missed) return missed
    }
    return undefined
  }
  return isDeepStrictEqual(expect, got) ? undefined : { path: at, a: expect, b: got }
}

/**
 * A miss of what an ask expects, by stamp: where its reply first misses it (`parting`), or how it answered when it gave
 * no reply to hold to it (`replied`).
 */
export type Missed = { stamp: string } & ({ parting: Parting } | { replied: Replied })

/**
 * An ask compared across two implementations: the `same` reply or refusal; replies that `differ`, where they first
 * part, or in how each answered; both `failed` to answer (each threw, replied off its schema, or one did and the other
 * declares no such read); or `uncompared`, why it couldn't be asked of `stamp`, which names both when neither declares
 * the read. Then each expectation missed.
 */
export type Compared = { ask: Ask } & ({ t: 'same' } | { t: 'differ'; parting?: Parting; a: Replied; b: Replied } | { t: 'failed'; a: Replied; b: Replied } | { t: 'uncompared'; stamp: string; why: string }) & { missed: Missed[] }

/** An answer an implementation chose: a reply, or an error it refused with. */
const answered = (r: Replied) => r.t === 'reply' || r.t === 'refused'

/** What `r` misses of `expect`: anything but a reply that meets it. */
const missOf = (stamp: string, expect: unknown, r: Replied): Missed[] => {
  if (r.t !== 'reply') return [{ stamp, replied: r }]
  const parting = missedOf(expect, r.reply)
  return parting ? [{ stamp, parting }] : []
}

/** Each ask, in order, as two implementations replied to it: both lists hold the same asks in the same order. */
export const compareReplies = (a: { stamp: string; replies: readonly Replied[] }, b: { stamp: string; replies: readonly Replied[] }): Compared[] =>
  a.replies.map((ra, i) => {
    const rb = b.replies[i]
    const { ask } = ra
    const missed = ask.expect === undefined ? [] : [...missOf(a.stamp, ask.expect, ra), ...missOf(b.stamp, ask.expect, rb)]
    const unasked = [[a.stamp, ra] as const, [b.stamp, rb] as const].find(([, r]) => r.t === 'unasked')
    if (unasked) return { ask, t: 'uncompared', stamp: unasked[0], why: (unasked[1] as Extract<Replied, { t: 'unasked' }>).why, missed }
    if (ra.t === 'unknown' && rb.t === 'unknown') return { ask, t: 'uncompared', stamp: `${a.stamp} and ${b.stamp}`, why: `neither declares a read ${ask.read}: check its path in replies.json`, missed }
    if (ra.t === 'reply' && rb.t === 'reply') {
      const parting = partingOf(ra.reply, rb.reply)
      return parting ? { ask, t: 'differ', parting, a: ra, b: rb, missed } : { ask, t: 'same', missed }
    }
    if (!answered(ra) && !answered(rb)) return { ask, t: 'failed', a: ra, b: rb, missed }
    return ra.t === 'refused' && rb.t === 'refused' && ra.code === rb.code && ra.message === rb.message ? { ask, t: 'same', missed } : { ask, t: 'differ', a: ra, b: rb, missed }
  })
