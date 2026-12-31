/**
 * How one JSON Schema of a stored shape narrows another: what a value the earlier schema took may no longer be taken by
 * the later one. A stored value outlives the implementation that wrote it, so a replacement reads what its
 * predecessors wrote: widening (a new member, another enum value, another type) is how a shape grows, and only
 * narrowing loses data. Only the keywords below are compared, each where both schemas declare it in the same place;
 * a narrowing inside `allOf`, `if`, `not` or a `$ref` goes unseen.
 */
import { zodOf } from './json-schema.ts'

type Schema = Record<string, unknown>

/** One way a later schema takes less than an earlier one, at a path of members (`priority`, `tags[]`, `fields{}` a map's values, `''` the root). */
export type Narrowing = { at: string; words: string }

const isObject = (value: unknown): value is Schema => typeof value === 'object' && value !== null && !Array.isArray(value)

const typesOf = (schema: Schema): string[] | undefined => (schema.type === undefined ? undefined : [schema.type].flat().map(String))

/** Whether a value of JSON type `type` is one of `types`: every integer is a number. */
const typeTaken = (types: string[], type: string) => types.includes(type) || (type === 'integer' && types.includes('number'))

/** The scalar values a schema names: its `enum`, its `const`, and those of an `anyOf` or `oneOf` of `const`s (an open enum's known values). */
const namedValues = (schema: Schema): unknown[] => [
  ...(Array.isArray(schema.enum) ? schema.enum : []),
  ...(schema.const !== undefined ? [schema.const] : []),
  ...[schema.anyOf, schema.oneOf].flatMap((branches) => (Array.isArray(branches) ? branches.flatMap((b) => (isObject(b) && b.const !== undefined ? [b.const] : [])) : [])),
]

const shown = (value: unknown) => JSON.stringify(value)

const below = (at: string, member: string) => (at ? `${at}.${member}` : member)

/** The bounds a later value may tighten: a lower bound tightens by growing, an upper one by shrinking. */
const BOUNDS: readonly [keyword: string, tighter: (before: number, after: number) => boolean][] = [
  ['minLength', (b, a) => a > b],
  ['maxLength', (b, a) => a < b],
  ['minimum', (b, a) => a > b],
  ['maximum', (b, a) => a < b],
  ['exclusiveMinimum', (b, a) => a > b],
  ['exclusiveMaximum', (b, a) => a < b],
  ['minItems', (b, a) => a > b],
  ['maxItems', (b, a) => a < b],
]

/** Where the scalar keywords of `after` take less than those of `before`. */
const scalarNarrowings = (before: Schema, after: Schema, at: string): Narrowing[] => {
  const out: Narrowing[] = []
  const was = typesOf(before)
  const is = typesOf(after)
  if (is && (!was || was.some((t) => !typeTaken(is, t)))) out.push({ at, words: `changes type from ${was?.join(' or ') ?? 'any'} to ${is.join(' or ')}` })
  for (const keyword of ['pattern', 'format'])
    if (after[keyword] !== undefined && after[keyword] !== before[keyword]) out.push({ at, words: `${before[keyword] === undefined ? 'adds' : 'changes'} ${keyword} ${shown(after[keyword])}` })
  for (const [keyword, tighter] of BOUNDS) {
    const [b, a] = [before[keyword], after[keyword]]
    if (typeof a === 'number' && (typeof b !== 'number' || tighter(b, a))) out.push({ at, words: `${typeof b === 'number' ? `tightens ${keyword} from ${b} to` : `adds ${keyword}`} ${a}` })
  }
  return out
}

/** Where `after` refuses a value `before` named, or names values where `before` named none and took any. */
const valueNarrowings = (before: Schema, after: Schema, at: string): Narrowing[] => {
  const named = namedValues(before)
  if (named.length) {
    const taking = zodOf(after)
    if (typeof taking === 'string') return []
    const dropped = named.filter((value) => !taking.safeParse(value).success)
    return dropped.length ? [{ at, words: `no longer takes ${dropped.map(shown).join(', ')}` }] : []
  }
  const now = namedValues(after)
  const open = [after.anyOf, after.oneOf].some((branches) => Array.isArray(branches) && branches.some((b) => isObject(b) && b.const === undefined))
  return now.length && !open ? [{ at, words: `takes only ${now.map(shown).join(', ')}` }] : []
}

/** Every way `after` takes less than `before`, at `at` and below it. */
export const narrowings = (before: Schema, after: Schema, at = ''): Narrowing[] => {
  const members = (isObject(before.properties) ? before.properties : {}) as Record<string, unknown>
  const now = (isObject(after.properties) ? after.properties : {}) as Record<string, unknown>
  const wasRequired = new Set(Array.isArray(before.required) ? before.required : [])
  const required = (Array.isArray(after.required) ? after.required : []).filter((name) => !wasRequired.has(name))
  return [
    ...scalarNarrowings(before, after, at),
    ...valueNarrowings(before, after, at),
    ...required.map((name): Narrowing => ({ at: below(at, String(name)), words: 'is newly required' })),
    ...Object.entries(members).flatMap(([name, schema]): Narrowing[] => {
      const later = now[name]
      if (later === undefined) return [{ at: below(at, name), words: 'is gone (removed or renamed)' }]
      return isObject(schema) && isObject(later) ? narrowings(schema, later, below(at, name)) : []
    }),
    ...(isObject(before.items) && isObject(after.items) ? narrowings(before.items, after.items, `${at}[]`) : []),
    ...(isObject(before.additionalProperties) && isObject(after.additionalProperties) ? narrowings(before.additionalProperties, after.additionalProperties, `${at}{}`) : []),
  ]
}
