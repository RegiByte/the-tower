import { createHash } from 'node:crypto'
import { capabilityOf, messageShapes, type Manifest } from '../shared/extensions.ts'

/** A declared shape's JSON Schema, as a manifest writes it. */
type Shape = Record<string, unknown>

/** Where a fold's `x` sits, as an `x.<at>.<property>` contract name says it: `card`, `floor`, `board` or `item.<collection>`. */
const X_AT = /^(card|floor|board|item\.[a-z][a-z0-9.-]*)$/

/**
 * Each top-level property of the `x` a manifest's folds declare where a fold's `x` sits (`X_AT`), with its kind and
 * its schema: its own schema's, or a projection's facts', a fact the manifest doesn't declare without one.
 */
export const xProperties = (manifest: Manifest): { at: string; property: string; schema: Shape | undefined }[] =>
  Object.entries(manifest.folds ?? {})
    .filter(([at]) => X_AT.test(at))
    .flatMap(([at, spec]) =>
      spec.project
        ? [...new Set(Object.values(spec.project).map((p) => p!.from.slice('fact:'.length)))].map((property) => ({ at, property, schema: manifest.facts?.[property]?.schema as Shape | undefined }))
        : Object.entries((spec.x?.properties as Record<string, Shape> | undefined) ?? {}).map(([property, schema]) => ({ at, property, schema })),
    )

/**
 * The shapes of the data a manifest declares it writes, by contract name: each stream fact,
 * `streams.<stream>.<code>`; each session fact, `facts.<name>`; each spawn field, `spawn.<field>`; and each top-level
 * property of the `x` its folds make, `x.<kind>.<property>`; and each message block a place of it writes, `message.<at>`,
 * `at` as a message's `as` records it (`message.verbs.verdict`, `message.start`): the names `tower extensions freeze`
 * writes in its contract.
 * What a reader needs to label, type and draw its data without knowing it. Each shape is served alone, so one that
 * refers to its manifest's root (`$ref: "#/$defs/…"`) can't be resolved by a reader.
 */
export const shapesOf = (manifest: Manifest): Record<string, Shape> =>
  Object.fromEntries([
    ...Object.entries(manifest.streams ?? {}).flatMap(([name, stream]) => Object.entries(stream.facts).map(([code, f]) => [`streams.${name}.${code}`, f.schema])),
    ...Object.entries(manifest.facts ?? {}).map(([name, f]) => [`facts.${name}`, f.schema]),
    ...Object.entries(manifest.spawn?.fields ?? {}).map(([name, f]) => [`spawn.${name}`, f.schema]),
    ...xProperties(manifest).flatMap(({ at, property, schema }) => (schema ? [[`x.${at}.${property}`, schema]] : [])),
    ...messageShapes(manifest).map(([at, shape]) => [`message.${at}`, shape]),
  ])

/** A value as JSON with every object's keys sorted, so two equal shapes give the same text whatever order they were written in. */
const canonical = (value: unknown): string =>
  Array.isArray(value)
    ? `[${value.map(canonical).join(',')}]`
    : value !== null && typeof value === 'object'
      ? `{${Object.keys(value)
          .sort()
          .map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`)
          .join(',')}}`
      : JSON.stringify(value)

/** A short fingerprint of a capability's shapes: it moves when any of them does, so a reader refetches only that capability's. */
export const shapesFingerprint = (shapes: Record<string, Shape>): string => createHash('sha256').update(canonical(shapes)).digest('hex').slice(0, 16)

/** A manifest's shapes qualified by its capability, `<cap>/<name>`, as `/schema` serves them. */
export const servedShapes = (manifest: Manifest): Record<string, Shape> => {
  const cap = capabilityOf(manifest)
  return Object.fromEntries(Object.entries(shapesOf(manifest)).map(([name, schema]) => [`${cap}/${name}`, schema]))
}
