import { createHash } from 'node:crypto'
import { capabilityOf, type Manifest } from '../shared/extensions.ts'

/** A declared shape's JSON Schema, as a manifest writes it. */
type Shape = Record<string, unknown>

/** The top-level properties of the `x` a fold declares, each with its schema: its own schema's, or a projection's facts'. */
const xShapes = (manifest: Manifest, spec: NonNullable<Manifest['folds']>[string]): [string, Shape][] => {
  if (spec.project) {
    const facts = new Set(Object.values(spec.project).map((p) => p!.from.slice('fact:'.length)))
    return [...facts].flatMap((name) => (manifest.facts?.[name] ? [[name, manifest.facts[name].schema as Shape] as [string, Shape]] : []))
  }
  return Object.entries((spec.x?.properties as Record<string, Shape> | undefined) ?? {})
}

/**
 * The shapes of the data a manifest declares it writes, by contract name: each stream fact,
 * `streams.<stream>.<code>`; each session fact, `facts.<name>`; each spawn field, `spawn.<field>`; and each top-level
 * property of the `x` its folds make, `x.<kind>.<property>`. What a reader needs to label, type and draw its data
 * without knowing it.
 */
export const shapesOf = (manifest: Manifest): Record<string, Shape> =>
  Object.fromEntries([
    ...Object.entries(manifest.streams ?? {}).flatMap(([name, stream]) => Object.entries(stream.facts).map(([code, f]) => [`streams.${name}.${code}`, f.schema])),
    ...Object.entries(manifest.facts ?? {}).map(([name, f]) => [`facts.${name}`, f.schema]),
    ...Object.entries(manifest.spawn?.fields ?? {}).map(([name, f]) => [`spawn.${name}`, f.schema]),
    ...Object.entries(manifest.folds ?? {}).flatMap(([kind, spec]) => xShapes(manifest, spec).map(([property, schema]) => [`x.${kind}.${property}`, schema])),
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
