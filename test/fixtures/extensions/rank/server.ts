import type { Start, StreamFact } from '../../../../src/shared/extensions.ts'
import { apiError } from '../../../../src/shared/api.ts'
import { isBadKey, subjectKey } from '../../../../src/shared/subject-keys.ts'

/** A subject's rank as the stream last set it, with the line's time and its writer when the line names one. */
type Rank = { priority: number; note?: string; at: number; writer?: string }
type Ranks = Record<string, Rank>

const step = (ranks: Ranks, line: StreamFact): Ranks => {
  const [at, , fact] = line
  const writer = (line as readonly unknown[])[3]
  const { subject, priority, note } = fact as { subject: string; priority: number; note?: string }
  return { ...ranks, [subject]: { priority, ...(note !== undefined && { note }), at, ...(typeof writer === 'string' && { writer }) } }
}

/** Each rank as an entry of the fields map, with its provenance where the line named its writer. */
const entryOf = ({ priority, note, at, writer }: Rank) => {
  const by = writer === undefined ? undefined : { writer, at }
  return { priority, ...(note !== undefined && { note }), ...(by && { '@': { priority: by, ...(note !== undefined && { note: by }) } }) }
}

const start: Start = () => ({
  reduce: { ranks: { init: {}, step } },
  folds: {
    floor: (_floor, { own }) => ({ x: { ranks: Object.fromEntries(Object.entries(own.streams.ranks as Ranks).map(([subject, rank]) => [subject, entryOf(rank)])) } }),
  },
  verbs: {
    set: async ({ project, subject, priority, note }: { project: string; subject: string; priority: number; note?: string }, c) => {
      const read = subjectKey(subject)
      if (isBadKey(read)) return apiError('invalid', `${read.message}: ${read.fix}`)
      await c.streams.append('ranks', { project }, 'r', { subject, priority, ...(note !== undefined && { note }) })
      return {}
    },
  },
})

export default start
