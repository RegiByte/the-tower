import { z } from 'zod'

type Scalar = string | number | boolean

const isScalar = (value: unknown): value is Scalar => ['string', 'number', 'boolean'].includes(typeof value)

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * `schema` with each `oneOf` whose members are all a scalar `const` read as the `enum` of those values, the standard
 * way to describe an enum's values: it takes and refuses the same, and a refusal names every value it takes, where a
 * union's says only that the input is invalid. The keywords that hold data, not schemas, are left as written.
 */
const DATA_KEYWORDS: ReadonlySet<string> = new Set(['default', 'const', 'examples', 'enum'])

const describedEnums = (schema: unknown): unknown => {
  if (Array.isArray(schema)) return schema.map(describedEnums)
  if (!isObject(schema)) return schema
  const walked = Object.fromEntries(Object.entries(schema).map(([key, value]) => [key, DATA_KEYWORDS.has(key) ? value : describedEnums(value)]))
  const { oneOf, ...rest } = walked
  if (rest.enum !== undefined || !Array.isArray(oneOf) || !oneOf.length || !oneOf.every((o) => isObject(o) && isScalar(o.const))) return walked
  return { ...rest, enum: oneOf.map((o) => (o as { const: Scalar }).const) }
}

/** The keywords whose value is a map of names to schemas: its keys are names, never keywords. */
const SCHEMA_MAPS: ReadonlySet<string> = new Set(['properties', 'patternProperties', '$defs', 'definitions', 'dependentSchemas'])

/** The keywords whose value is a schema, or a list of schemas. */
const SCHEMA_KEYWORDS: ReadonlySet<string> = new Set(['items', 'prefixItems', 'additionalProperties', 'unevaluatedProperties', 'additionalItems', 'unevaluatedItems', 'contains', 'propertyNames', 'if', 'then', 'else', 'allOf', 'anyOf', 'oneOf'])

/**
 * Where `schema` closes an object to keys it doesn't name (`additionalProperties` or `unevaluatedProperties` false), as
 * paths from its root (`properties.check.anyOf.0`), the root itself `''`. Only the keywords that hold schemas are
 * walked: under `not` a closed object opens, and data keywords hold no schema.
 */
export const closedAt = (schema: unknown, at = ''): string[] => {
  if (!isObject(schema)) return []
  const below = (key: string) => (at ? `${at}.${key}` : key)
  const within = (value: unknown, path: string): string[] => (Array.isArray(value) ? value.flatMap((s, i) => closedAt(s, `${path}.${i}`)) : closedAt(value, path))
  const here = schema.additionalProperties === false || schema.unevaluatedProperties === false ? [at] : []
  return [
    ...here,
    ...Object.entries(schema).flatMap(([key, value]) => {
      if (SCHEMA_MAPS.has(key) && isObject(value)) return Object.entries(value).flatMap(([name, s]) => closedAt(s, `${below(key)}.${name}`))
      return SCHEMA_KEYWORDS.has(key) ? within(value, below(key)) : []
    }),
  ]
}

/** A JSON Schema of a manifest (its settings, a view's options, a verb's body) as zod, or why it is none. */
export const zodOf = (schema: Record<string, unknown>): z.ZodType | string => {
  try {
    return z.fromJSONSchema(describedEnums(schema) as Parameters<typeof z.fromJSONSchema>[0])
  } catch (err) {
    return (err as Error).message
  }
}

/** Property `key` of an object's JSON Schema as zod, parsed with the whole schema so its `$ref`s resolve, or why it is none. */
export const zodOfProperty = (schema: Record<string, unknown>, key: string): z.ZodType | string => {
  const root = zodOf(schema)
  if (typeof root === 'string') return root
  return root instanceof z.ZodObject && key in root.shape ? (root.shape[key] as z.ZodType) : `the schema has no property ${key}`
}

/** Whether a schema says something of the values it takes: `{}` and `true` take every value (zod writes `{}` for a loose object's rest). */
const saysAnything = (schema: unknown): boolean => schema === false || (isObject(schema) && Object.keys(schema).length > 0)

/** The member names an object's schema declares: its own `properties`, and those of its `allOf`, `anyOf` and `oneOf` branches. */
const declaredMembers = (schema: Record<string, unknown>): Record<string, unknown> =>
  Object.assign(
    {},
    ...[schema.allOf, schema.anyOf, schema.oneOf].flatMap((branches) => (Array.isArray(branches) ? branches.flatMap((b) => (isObject(b) && isObject(b.properties) ? [b.properties] : [])) : [])),
    isObject(schema.properties) ? schema.properties : {},
  )

/**
 * Where `value` holds a member `schema` doesn't declare, as paths (`priority`, `steps[].owner`): below an object whose
 * schema names its `properties` and gives no schema for the rest (`additionalProperties`, `patternProperties`), and
 * through `items`. An open schema takes such a member; naming it is how a writer reserves its type.
 */
export const undeclaredIn = (schema: unknown, value: unknown, at = ''): string[] => {
  if (!isObject(schema)) return []
  const below = (key: string) => (at ? `${at}.${key}` : key)
  if (Array.isArray(value)) return isObject(schema.items) ? [...new Set(value.flatMap((v) => undeclaredIn(schema.items, v, `${at}[]`)))] : []
  if (!isObject(value) || !isObject(schema.properties) || saysAnything(schema.additionalProperties) || schema.patternProperties !== undefined) return []
  const declared = declaredMembers(schema)
  return Object.entries(value).flatMap(([key, v]) => (Object.hasOwn(declared, key) ? undeclaredIn(declared[key], v, below(key)) : [below(key)]))
}
