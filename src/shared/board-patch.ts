/**
 * The board as changes: what moved between two boards, and a board with a change applied. The tower computes one change
 * per new board for every `/board/changes` stream; `tower.js` applies it to the board it holds, so every part the
 * change doesn't name stays the same object.
 *
 * A change is one value's node, one of three shapes:
 *
 *   { to: value }                                   replaced whole by `value` (or added, inside `keys` or `items`)
 *   { keys: { [key]: Change }, gone?: [key] }       an object: each key in `keys` changed as its node says, each key in
 *                                                   `gone` removed; keys not named are unchanged
 *   { items: { [id]: Change }, order?: [id] }       a list of objects with unique string `id`s: each item named in
 *                                                   `items` changed (or is new, as `{ to }`); `order`, when the list's ids
 *                                                   moved, is the new order, an id missing from it removed; items not
 *                                                   named are unchanged
 *
 * One rule reads the data: a list whose every element is an object with a unique string `id` is diffed by id; any other
 * object by key; anything else that differs is replaced. So the board's shape never makes a change wrong, only coarser,
 * and a reader of a change takes `{ to }` at any node. A board's change is always a `keys` node.
 */
import type { Board } from '../bridge/board.ts'

/**
 * What moved in one value: replaced whole (`{ to }`, as a key or an item that is new is), an object's `keys` changed or
 * `gone`, or a list's `items` changed by id, with the new `order` of ids when they moved. What it doesn't name is
 * unchanged. A board's change is always a `KeysChange`; `{ to }` may stand at any node below it.
 */
export type Change = { to: unknown } | KeysChange | ItemsChange
/** An object's change: each key in `keys` changed as its node says, each in `gone` removed. */
export type KeysChange = { keys: Record<string, Change>; gone?: string[] }
/** A change of a list whose items have an `id`: each item in `items` changed or new, and `order` the list's ids when they moved. */
export type ItemsChange = { items: Record<string, Change>; order?: string[] }

type Json = Record<string, unknown>
type Identified = { id: string }

const isRecord = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * An object's keys as a reader of it gets them: the board is sent as JSON, which leaves out a key whose value is
 * `undefined`, so such a key is no key at all.
 */
const sentKeys = (o: object): string[] => Object.keys(o).filter((k) => (o as Json)[k] !== undefined)

/** Whether `v` is a list of objects each with a string `id`, no two alike. */
const isIdList = (v: unknown): v is Identified[] =>
  Array.isArray(v) && v.length > 0 && v.every((x) => isRecord(x) && typeof x.id === 'string') && new Set(v.map((x: Identified) => x.id)).size === v.length

function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a)) return a.length === (b as unknown[]).length && a.every((x, i) => equal(x, (b as unknown[])[i]))
  const ka = sentKeys(a)
  return ka.length === sentKeys(b).length && ka.every((k) => equal((a as Json)[k], (b as Json)[k]))
}

function keysChange(a: Json, b: Json): KeysChange | undefined {
  const keys: Record<string, Change> = {}
  const inB = new Set(sentKeys(b))
  const gone = sentKeys(a).filter((k) => !inB.has(k))
  for (const k of inB) {
    const c = a[k] !== undefined ? change(a[k], b[k]) : { to: b[k] }
    if (c) keys[k] = c
  }
  if (!gone.length && !Object.keys(keys).length) return undefined
  return gone.length ? { keys, gone } : { keys }
}

function itemsChange(a: Identified[], b: Identified[]): ItemsChange | undefined {
  const before = new Map(a.map((x) => [x.id, x]))
  const items: Record<string, Change> = {}
  for (const x of b) {
    const c = before.has(x.id) ? change(before.get(x.id), x) : { to: x }
    if (c) items[x.id] = c
  }
  const moved = a.length !== b.length || a.some((x, i) => x.id !== b[i]!.id)
  if (!moved && !Object.keys(items).length) return undefined
  return moved ? { items, order: b.map((x) => x.id) } : { items }
}

/** What turns `a` into `b`, or undefined when they are equal. */
export function change(a: unknown, b: unknown): Change | undefined {
  if (a === b) return undefined
  if (isRecord(a) && isRecord(b)) return keysChange(a, b)
  if (isIdList(a) && isIdList(b)) return itemsChange(a, b)
  return equal(a, b) ? undefined : { to: b }
}

/** `value` with `c` applied, `value` itself untouched: every part `c` doesn't name is the same object in the result. */
export function applied(value: unknown, c: Change): unknown {
  if ('to' in c) return c.to
  if ('keys' in c) {
    const out: Json = { ...(value as Json) }
    for (const k of c.gone ?? []) delete out[k]
    for (const [k, inner] of Object.entries(c.keys)) out[k] = applied((value as Json)[k], inner)
    return out
  }
  const list = value as Identified[]
  const byId = new Map(list.map((x) => [x.id, x]))
  return (c.order ?? list.map((x) => x.id)).map((id) => (Object.hasOwn(c.items, id) ? applied(byId.get(id), c.items[id]!) : byId.get(id)))
}

/** What moved between two boards, or undefined when nothing did. */
export const boardChange = (prev: Board, next: Board): KeysChange | undefined => keysChange(prev as unknown as Json, next as unknown as Json)

/** `board` with `c` applied, sharing every part `c` doesn't name. */
export const changedBoard = (board: Board, c: KeysChange): Board => applied(board, c) as Board
