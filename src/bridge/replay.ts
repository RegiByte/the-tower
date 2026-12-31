/**
 * The replacement replay (decision `extensions`): a capability's streams as each of two implementations would read
 * them, from their manifests alone. A stream outlives the implementation that wrote it, so a replacement claims to
 * read what its predecessor wrote, and the predecessor, run again, what the replacement wrote. The replay names every
 * fact, and every member of one, a reader no longer sees: a stream or a code its manifest doesn't declare, a fact off
 * its schema, a member it doesn't declare, and a member it declares that the other implementation's facts never hold
 * (a rename). It proves what the log it is given holds, and no more: a changed meaning under the same shape is seen
 * only by the answers an author expects of the fold.
 */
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
