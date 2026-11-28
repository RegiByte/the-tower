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
