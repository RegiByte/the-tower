/**
 * Fields: values one extension publishes about subjects it may not own, read by any renderer or worker that knows
 * neither. A contributor keeps them in its own part of a floor or the board, `x.<cap>.<property>`, as an object keyed
 * by subject key, and marks that property's schema with `x-tower-fields`. Its entries' members are the fields, typed
 * and labelled by the schema `/schema` serves for it (`<cap>/x.<kind>.<property>`).
 */
import { isBadKey, keyOf, subjectKey } from './subject-keys.ts'

/** The keyword that marks a fold's `x` property as a map of fields by subject key. @since 2.%NEXT:tower% */
export const FIELDS_MARK = 'x-tower-fields'

/** The member of an entry of a fields map that says who wrote each of its fields and when: `{ "<member>": { writer, at } }`. @since 2.%NEXT:tower% */
export const PROVENANCE = '@'

/** A field's provenance as its contributor recorded it: the implementation and version that wrote it (`triage-pro@1.2`), and the epoch ms of the fact it took. @since 2.%NEXT:tower% */
export type Provenance = { writer: string; at: number }

/** A JSON Schema as `/schema` serves a shape. @since 2.%NEXT:tower% */
export type FieldSchema = Record<string, unknown>

/**
 * One field of one subject: the capability that contributed it, its member's name and schema, its label (the
 * schema's `title`, else its name) and its value, with who wrote it and when when its contributor recorded that.
 * @since 2.%NEXT:tower%
 */
export type Field = { subject: string; capability: string; member: string; label: string; schema: FieldSchema; value: unknown; writer?: string; at?: number }

/** What the reader reads of a board: the parts of the board and of each floor. */
type Parts = { x?: Record<string, unknown> }
type FieldsBoard = Parts & { floors: readonly Parts[] }

/** Where a fields map may sit, as its shape's name says: `<cap>/x.floor.<property>` or `<cap>/x.board.<property>`. */
const FIELDS_AT = /^([a-z][a-z0-9-]*)\/x\.(floor|board)\.([^.]+)$/

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Each fields map a shape describes, with its capability, its property and its members' schemas: none for a shape that isn't one. */
const fieldMaps = (shapes: Record<string, FieldSchema>) =>
  Object.entries(shapes).flatMap(([name, schema]) => {
    const at = FIELDS_AT.exec(name)
    const entry = schema.additionalProperties
    if (!at || schema[FIELDS_MARK] !== true || !isObject(entry) || !isObject(entry.properties)) return []
    return [{ capability: at[1], in: at[2] as 'floor' | 'board', property: at[3], members: entry.properties as Record<string, FieldSchema> }]
  })

/**
 * Every field the board holds, by the shapes `/schema` serves (`shapes`, or each capability's from
 * `/schema/shapes/<cap>`): one per member of each entry of every marked map, in the shapes' order then the map's.
 * A field of another capability is never merged with it, even under the same member name: draw a column as
 * `fieldColumn` names it. @since 2.%NEXT:tower%
 */
export const fieldsOf = (board: FieldsBoard, shapes: Record<string, FieldSchema>): Field[] =>
  fieldMaps(shapes).flatMap((held) => mapsOf(board, held).flatMap((map) => Object.entries(map).flatMap(([subject, entry]) => entryFields(held, subject, entry))))

/**
 * The fields of one subject, as `fieldsOf` reads them, its key read in any spelling `subjectKey` takes: a map holds
 * each key as its subject's key is written (`keyOf`). Each marked map is read at that key alone. @since 2.%NEXT:tower%
 */
export const fieldsAt = (board: FieldsBoard, shapes: Record<string, FieldSchema>, subject: string): Field[] => {
  const read = subjectKey(subject)
  const key = isBadKey(read) ? subject : keyOf(read.subject, read.place)
  return fieldMaps(shapes).flatMap((held) => mapsOf(board, held).flatMap((map) => (Object.hasOwn(map, key) ? entryFields(held, key, map[key]) : [])))
}

/** A marked map as a shape describes it. */
type FieldMap = ReturnType<typeof fieldMaps>[number]

/** Each map a marked shape names on the board: the board's own, or each floor's. */
const mapsOf = (board: FieldsBoard, { capability, in: holder, property }: FieldMap): Record<string, unknown>[] =>
  (holder === 'board' ? [board] : board.floors).flatMap((part) => {
    const map = (part.x?.[capability] as Record<string, unknown> | undefined)?.[property]
    return isObject(map) ? [map] : []
  })

/** One entry's fields: one per member it holds, with its provenance where the entry records it. */
const entryFields = ({ capability, members }: FieldMap, subject: string, entry: unknown): Field[] => {
  if (!isObject(entry)) return []
  const provenance = isObject(entry[PROVENANCE]) ? (entry[PROVENANCE] as Record<string, Provenance | undefined>) : {}
  return Object.entries(members).flatMap(([member, schema]): Field[] => {
    if (member === PROVENANCE || entry[member] === undefined) return []
    const by = provenance[member]
    const label = typeof schema.title === 'string' && schema.title ? schema.title : member
    return [{ subject, capability, member, label, schema, value: entry[member], ...(by && { writer: by.writer, at: by.at }) }]
  })
}

/** What `messageFields` reads of a message, as a read of messages serves it. */
type MessageFieldsView = { n: number; at: string; x?: Record<string, unknown>; as?: { at: string; writer?: string }; blocks?: Record<string, { t: string }> }

/**
 * The fields of a message's own blocks: one per member of each block the read rules `checked`, its schema the one
 * its place declares, served as `<cap>/message.<at>`, with the implementation that wrote it and the message's time.
 * A block `unchecked` or `ignored` gives none: its ruling, in `blocks`, is what a surface counts and says. Beside
 * `fieldsAt` of `message:<n>`, which gives what others publish about the message. @since 2.%NEXT:tower%
 */
export const messageFields = (view: MessageFieldsView, shapes: Record<string, FieldSchema>): Field[] =>
  Object.entries(view.blocks ?? {}).flatMap(([capability, ruling]): Field[] => {
    const shape = view.as && shapes[`${capability}/message.${view.as.at}`]
    const block = view.x?.[capability]
    if (ruling.t !== 'checked' || !shape || !isObject(shape.properties) || !isObject(block)) return []
    const writer = view.as!.writer
    return Object.entries(shape.properties as Record<string, FieldSchema>).flatMap(([member, schema]): Field[] => {
      if (block[member] === undefined) return []
      const label = typeof schema.title === 'string' && schema.title ? schema.title : member
      return [{ subject: `message:${view.n}`, capability, member, label, schema, value: block[member], ...(writer && { writer }), at: Date.parse(view.at) }]
    })
  })

/** A field's column, its label qualified by its capability: `Priority · triage`. @since 2.%NEXT:tower% */
export const fieldColumn = (field: Pick<Field, 'label' | 'capability'>): string => `${field.label} · ${field.capability}`

/** What the loader reads of each extension on the board. */
type ShapedExtension = { provides: string; state: string; shapesFingerprint?: string }

/** A capability's shapes as `/schema/shapes/<cap>` answers them. */
type ShapesReply = { provides: string; shapesFingerprint?: string; shapes: Record<string, FieldSchema> }

/**
 * A loader of the shapes the board's running extensions declare, through `get` (`tower.get`): each call gives every
 * running capability's shapes, merged as `/schema`'s `shapes` holds them, and fetches only those whose
 * `shapesFingerprint` moved since it last did, so restarting one extension refetches that one alone. A capability
 * whose shapes can't be fetched is left out until a later call fetches them, said on the console once until they are
 * fetched or its fingerprint moves; the others are given all the same. @since 2.%NEXT:tower%
 */
export const shapesLoader = (get: (path: string) => Promise<unknown>): ((board: { extensions: readonly ShapedExtension[] }) => Promise<Record<string, FieldSchema>>) => {
  const held = new Map<string, { fingerprint: string; shapes: Record<string, FieldSchema> }>()
  const asked = new Map<string, Promise<void>>()
  const failedAt = new Map<string, string>()
  const fetch = (cap: string, fingerprint: string) => {
    const key = `${cap}@${fingerprint}`
    const pending =
      asked.get(key) ??
      (get(`schema/shapes/${cap}`) as Promise<ShapesReply>)
        .then((reply) => void held.set(cap, { fingerprint: reply.shapesFingerprint ?? fingerprint, shapes: reply.shapes }))
        .finally(() => asked.delete(key))
    asked.set(key, pending)
    return pending
  }
  return async ({ extensions }) => {
    const running = extensions.filter((e): e is ShapedExtension & { shapesFingerprint: string } => e.state === 'started' && e.shapesFingerprint !== undefined)
    const moved = running.filter((e) => held.get(e.provides)?.fingerprint !== e.shapesFingerprint)
    const settled = await Promise.allSettled(moved.map((e) => fetch(e.provides, e.shapesFingerprint)))
    settled.forEach((r, n) => {
      const { provides, shapesFingerprint } = moved[n]!
      if (r.status === 'fulfilled') return void failedAt.delete(provides)
      if (failedAt.get(provides) === shapesFingerprint) return
      failedAt.set(provides, shapesFingerprint)
      console.error(`the shapes of ${provides} can't be read, so its fields aren't drawn:`, r.reason)
    })
    return Object.assign({}, ...running.flatMap((e) => (held.get(e.provides)?.fingerprint === e.shapesFingerprint ? [held.get(e.provides)!.shapes] : [])))
  }
}
