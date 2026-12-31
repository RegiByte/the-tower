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

/** The JSON type of a value a schema names. */
const typeOfValue = (value: unknown): string =>
  value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value === 'number' ? (Number.isInteger(value) ? 'integer' : 'number') : typeof value

/** The branches of a schema's `anyOf` or `oneOf`, none when it has neither. */
const branchesOf = (schema: Schema): unknown[] => [schema.anyOf, schema.oneOf].flatMap((branches) => (Array.isArray(branches) ? branches : []))

/**
 * The JSON types a schema takes: its `type`; else those of its `enum` or `const`; else, when every `anyOf` or `oneOf`
 * branch says its own, theirs together. `undefined` where it takes any.
 */
const typesOf = (schema: Schema): string[] | undefined => {
  if (schema.type !== undefined) return [schema.type].flat().map(String)
  if (Array.isArray(schema.enum)) return [...new Set(schema.enum.map(typeOfValue))]
  if (schema.const !== undefined) return [typeOfValue(schema.const)]
  const branches = branchesOf(schema)
  const each = branches.map((b) => (isObject(b) ? typesOf(b) : undefined))
  return branches.length && each.every((t) => t !== undefined) ? [...new Set(each.flat() as string[])] : undefined
}

/** Whether an `anyOf` or `oneOf` holds a branch that names no value: an open enum, which takes more than the values it names. */
const openEnum = (schema: Schema): boolean => branchesOf(schema).some((b) => isObject(b) && b.const === undefined)

/** Whether a value of JSON type `type` is one of `types`: every integer is a number. */
const typeTaken = (types: string[], type: string) => types.includes(type) || (type === 'integer' && types.includes('number'))

/** The scalar values a schema names: its `enum`, its `const`, and those of an `anyOf` or `oneOf` of `const`s (an open enum's known values). */
const namedValues = (schema: Schema): unknown[] => [
  ...(Array.isArray(schema.enum) ? schema.enum : []),
  ...(schema.const !== undefined ? [schema.const] : []),
  ...branchesOf(schema).flatMap((b) => (isObject(b) && b.const !== undefined ? [b.const] : [])),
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
  const now = namedValues(after)
  const closed = now.length > 0 && !openEnum(after)
  const takesOnly: Narrowing[] = closed && (!named.length || openEnum(before)) ? [{ at, words: `takes only ${now.map(shown).join(', ')}` }] : []
  if (!named.length) return takesOnly
  const taking = zodOf(after)
  const dropped = typeof taking === 'string' ? [] : named.filter((value) => !taking.safeParse(value).success)
  return [...(dropped.length ? [{ at, words: `no longer takes ${dropped.map(shown).join(', ')}` }] : []), ...takesOnly]
}

/** What a narrowing says where a later schema closes an object to the members it names: a member another implementation writes is then refused. */
export const CLOSES = 'closes to the members it names'

const CLOSING_KEYWORDS = ['additionalProperties', 'unevaluatedProperties']

/** Where `after` closes an object `before` left open, by `additionalProperties` or `unevaluatedProperties` false: closed by either before, it closes nothing. */
const closings = (before: Schema, after: Schema, at: string): Narrowing[] => {
  const closedBy = CLOSING_KEYWORDS.find((keyword) => after[keyword] === false)
  return closedBy && !CLOSING_KEYWORDS.some((keyword) => before[keyword] === false) ? [{ at, words: `${CLOSES} (${closedBy} false)` }] : []
}

/** Where `after`'s own shape takes less than `before`'s: its types, patterns and bounds, an object it closes, its required members, its members, items and map values. */
const shapeNarrowings = (before: Schema, after: Schema, at: string): Narrowing[] => {
  const members = (isObject(before.properties) ? before.properties : {}) as Record<string, unknown>
  const now = (isObject(after.properties) ? after.properties : {}) as Record<string, unknown>
  const wasRequired = new Set(Array.isArray(before.required) ? before.required : [])
  const required = (Array.isArray(after.required) ? after.required : []).filter((name) => !wasRequired.has(name))
  return [
    ...scalarNarrowings(before, after, at),
    ...closings(before, after, at),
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

/** A schema with one of its branches joined in: the branch's members and required ones beside its own. */
const withBranch = (schema: Schema, branch: Schema): Schema => ({
  ...schema,
  ...branch,
  ...((isObject(schema.properties) || isObject(branch.properties)) && { properties: { ...(isObject(schema.properties) ? schema.properties : {}), ...(isObject(branch.properties) ? branch.properties : {}) } }),
  ...((Array.isArray(schema.required) || Array.isArray(branch.required)) && { required: [...(Array.isArray(schema.required) ? schema.required : []), ...(Array.isArray(branch.required) ? branch.required : [])] }),
})

/**
 * Every way `after` takes less than `before`, at `at` and below it. A later schema that grows by branches (`anyOf` or
 * `oneOf`, one value growing to one or many) where the earlier had none takes what it took when one branch, with the
 * rest of the later schema, takes less in no way: otherwise the branch that loses least is said.
 */
export const narrowings = (before: Schema, after: Schema, at = ''): Narrowing[] => {
  const branches = branchesOf(after).filter(isObject)
  const { anyOf: _, oneOf: __, ...rest } = after
  const shaped = branches.length && !branchesOf(before).length
    ? branches.map((branch) => shapeNarrowings(before, withBranch(rest, branch), at)).reduce((least, each) => (each.length < least.length ? each : least))
    : shapeNarrowings(before, after, at)
  return [...valueNarrowings(before, after, at), ...shaped]
}
