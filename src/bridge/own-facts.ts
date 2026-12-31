/**
 * Which of an extension's stream facts hold to its own manifest (decision `extensions`): the one rule its append and its
 * fold both check by, and the facts its fold read past, as a problem.
 */
import type { z } from 'zod'
import type { Accepted } from './extensions.ts'
import type { FoldProblem } from './folds.ts'
import { offSchema, type PastTally, type ReadPast, type StreamFact } from './streams.ts'
import { plural } from '../shared/format.ts'
import { KIND_SCHEMAS, type FactKind } from '../shared/rate-limits.ts'

export type Issues = z.ZodError['issues']

/** A schema's issues in words: `priority: expected string; key: required`. */
export const issueWords = (issues: Issues): string => issues.map((i) => `${i.path.join('.') || 'value'}: ${i.message}`).join('; ')

/** A stream fact as its own manifest holds it (`ownFact`). */
export type OwnFact = { t: 'unknown' } | { t: 'off'; what: string; issues: Issues } | { t: 'held'; value: unknown }

/**
 * A fact of stream `name` as `a`'s own manifest holds it, the one rule its append and its fold both check by: its code
 * declares no schema (`unknown`), it fails the code's schema or then its kind's (`off`, `what` failed), or it holds,
 * `value` as the code's schema parsed it.
 */
export const ownFact = (a: Pick<Accepted, 'manifest' | 'schemas'>, name: string, code: string, fact: unknown): OwnFact => {
  const schema = a.schemas.streams.get(name)!.get(code)
  if (!schema) return { t: 'unknown' }
  const parsed = schema.safeParse(fact)
  if (!parsed.success) return { t: 'off', what: `${name} ${code}`, issues: parsed.error.issues }
  const kind = a.manifest.streams![name].facts[code].kind as FactKind | undefined
  const ofKind = kind ? KIND_SCHEMAS[kind].safeParse(parsed.data) : undefined
  if (ofKind?.success === false) return { t: 'off', what: `${name} ${code}, of kind ${kind}`, issues: ofKind.error.issues }
  return { t: 'held', value: parsed.data }
}

/** Why a fact of `a`'s stream `name` is read past its reduce: it doesn't hold as its own append would check it. */
export const offOwnSchema =
  (a: Pick<Accepted, 'manifest' | 'schemas'>, name: string) =>
  ([, code, fact]: StreamFact): ReadPast | undefined => {
    const own = ownFact(a, name, code, fact)
    return own.t === 'held' ? undefined : own.t === 'unknown' ? own : offSchema(own.issues)
  }

/**
 * The facts a stream fold read past under one code, as a problem: a code its manifest doesn't declare is a note, since
 * another implementation of the capability may add codes; a fact off its own schema is a warning, since two
 * implementations disagree on a code and what it wrote doesn't show.
 */
export const readPastProblem = (stream: string, project: string | undefined, code: string, { count, first, writer }: PastTally): FoldProblem['problem'] => {
  const on = project ? `on ${project}, ` : ''
  const by = writer ? `the first stamped written by ${writer}` : 'each written unstamped, its writer unknown'
  return first.t === 'unknown'
    ? { lane: 'fold', level: 'info', code: 'read-past', message: `${on}${plural(count, 'fact')} of code ${code} read past: its manifest declares no such code (${by})`, path: `streams.${stream}` }
    : { lane: 'fold', level: 'warn', code: 'read-past', message: `${on}${plural(count, 'fact')} of code ${code} read past, off its schema (the first at ${first.why}; ${by})`, path: `streams.${stream}.facts.${code}` }
}
