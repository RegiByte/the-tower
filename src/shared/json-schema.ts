import { z } from 'zod'

/** A JSON Schema of a manifest (its settings, a view's options, a verb's body) as zod, or why it is none. */
export const zodOf = (schema: Record<string, unknown>): z.ZodType | string => {
  try {
    return z.fromJSONSchema(schema as Parameters<typeof z.fromJSONSchema>[0])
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
