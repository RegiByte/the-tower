/**
 * An extension's folds run on the running tower's board, with no tower of their own: what `tower extensions check` says
 * of what they return. `foldBoard` runs them, so a part is refused here as the tower would refuse it.
 */
import { z } from 'zod'
import { foldBoard, type Folder, type OwnAt, type SubjectDecl } from './bridge/folds.ts'
import { homeSince, type Board } from './bridge/board.ts'
import type { CompiledFold, LoadProblem } from './bridge/extensions.ts'
import { capabilityOf, type ExtensionView, type Fold, type FoldCtx, type Manifest, type Started } from './shared/extensions.ts'
import { frozen } from './shared/frozen.ts'
import { cardSubject, floorSubject, itemKey } from './shared/subjects.ts'
import { sliceWhole } from './shared/format.ts'

type Held = { x?: Record<string, unknown> }

/** The running tower's board as its core built it: no extension's part, contribution or ask on it. */
const coreOf = (board: Board): Board => {
  const bare = <T extends object>(value: T): T => {
    const { x: _, ...core } = value as T & Held
    return core as T
  }
  const floors = board.floors.map((f) => ({ ...bare(f), cards: f.cards.map(bare), collections: f.collections.map((c) => ({ ...c, items: c.items.map(bare) })) }))
  return frozen({ ...bare(board), floors, adds: {}, asks: [] })
}

/** Every part extensions hold on a board, by subject key, then capability. */
const partsOf = (board: Board): Map<string, Record<string, unknown>> => {
  const held = board.floors.flatMap((f): [string, Held][] => [
    [floorSubject(f).key, f],
    ...f.cards.map((c): [string, Held] => [cardSubject(c).key, c]),
    ...f.collections.flatMap((c) => c.items.map((i): [string, Held] => [itemKey(f.id, c.id, i.id), i])),
  ])
  return new Map([['board', board] as [string, Held], ...held].flatMap(([key, { x }]) => (x ? [[key, x]] : [])))
}

/** The key of a subject that holds parts, from the value a fold of its kind is handed. */
const keyOf = (kind: string, value: any): string =>
  kind === 'board' ? 'board' : kind === 'card' ? cardSubject(value).key : kind === 'floor' ? floorSubject(value).key : itemKey(value.project, value.collection, value.id)

const NO_OWN = { streams: {}, collections: {} }

/** An extension of the running tower as a folder giving each subject the part it holds there now. */
const standIn = (cap: string, board: Board, parts: Map<string, Record<string, unknown>>): Folder => {
  const collections = new Set(board.floors.flatMap((f) => f.collections.map((c) => `item.${c.id}`)))
  const kinds = ['card', 'floor', 'board', ...collections]
  return {
    id: cap,
    cap,
    requires: [],
    wants: [],
    off: [],
    specs: new Map(kinds.map((kind) => [kind, { x: z.unknown(), adds: [] }])),
    folds: Object.fromEntries(kinds.map((kind): [string, Fold] => [kind, (value) => ({ x: parts.get(keyOf(kind, value))?.[cap] })])),
    commands: [],
    verbs: new Map(),
    settings: () => undefined,
    own: () => NO_OWN,
  }
}

/** What a fold reads of its own stores at a subject when nothing was ever written to them: the same stores the tower gives it there. */
const emptyStores = (manifest: Manifest, started: Started) => {
  const inits = Object.entries(started.reduce ?? {}).map(([name, { init }]) => ({ name, scope: manifest.streams?.[name]?.scope, init: frozen(structuredClone(init)) }))
  const collections = Object.fromEntries(Object.keys(manifest.collections ?? {}).map((name) => [name, []]))
  return ({ project, lineage }: OwnAt): FoldCtx['own'] => ({
    streams: Object.fromEntries(inits.filter(({ scope }) => project !== undefined || scope === 'system').map(({ name, init }) => [name, init])),
    collections: project === undefined ? {} : collections,
    ...(lineage && { facts: [] }),
  })
}

/** The most said of one fold: a wrong field in a list is an issue for each of its entries. */
const SAID_MAX = 400

const cut = (message: string) => (message.length > SAID_MAX ? `${sliceWhole(message, SAID_MAX)}…` : message)

const MAY_BE_THE_CHECK = "the check's ctx reaches no tower, and the fold's stores are empty, so the throw may be the check's own doing"

/**
 * The problems of the folds `started` returned, run on a running tower's `board`: one per fold and code, on the first
 * subject it was found on. What a fold returned that its manifest doesn't declare, or misshapen, is an error; a throw
 * is a warning. A fold the board has no subject for is a note. `folding` is told of each fold as it first runs. An
 * extension the tower runs already is folded on the floors where it is on, with each floor's settings.
 */
export const foldProblems = (
  { manifest, specs, started, settings }: { manifest: Manifest; specs: Map<string, CompiledFold>; started: Started; settings: unknown },
  { board, views }: { board: Board; views: ExtensionView[] },
  folding: (kind: string) => void,
): LoadProblem[] => {
  const cap = capabilityOf(manifest)
  const running = (names: string[]) => names.filter((name) => views.some((v) => v.provides === name && v.state === 'started'))
  const requires = running(Object.keys(manifest.requires))
  const wants = running(Object.keys(manifest.wants ?? {}))
  const placed = views.find((v) => v.id === manifest.id)
  const ran = new Set<string>()
  const folds = Object.entries(started.folds ?? {})
  const told = ([kind, fold]: [string, Fold]): [string, Fold] => [
    kind,
    (value, ctx) => {
      if (!ran.has(kind)) folding(kind)
      ran.add(kind)
      return fold(value, ctx)
    },
  ]
  const verbsOf = (provides: string) => new Set(views.find((v) => v.provides === provides)!.verbs.map((v) => v.name.slice(provides.length + 1)))
  const folder: Folder = {
    id: manifest.id,
    cap,
    requires,
    wants,
    off: placed?.off ?? [],
    specs,
    folds: Object.fromEntries(folds.map(told)),
    commands: Object.keys(manifest.commands ?? {}),
    verbs: new Map([[cap, new Set(Object.keys(manifest.verbs ?? {}))], ...[...requires, ...wants].map((name): [string, Set<string>] => [name, verbsOf(name)])]),
    settings: (project) => (project === undefined ? settings : (placed?.floorSettings?.[project] ?? settings)),
    own: emptyStores(manifest, started),
  }
  const subjects = new Map<string, SubjectDecl>([
    ...views.flatMap((v) => v.subjects.map((s): [string, SubjectDecl] => [s.kind, s])),
    ...Object.entries(manifest.subjects ?? {}).map(([kind, decl]): [string, SubjectDecl] => [`${cap}.${kind}`, decl]),
  ])
  const core = coreOf(board)
  const parts = partsOf(board)
  const cards = core.floors.flatMap((f) => f.cards)
  const { problems } = foldBoard({
    board: core,
    cards: () => cards,
    card: (session) => cards.find((c) => c.id === session),
    cardsSince: (at) => cards.filter(homeSince(at)),
    callsignOf: (session) => cards.find((c) => c.lineage.some((s) => s.id === session))?.callsign,
    folders: [...[...requires, ...wants].map((name) => standIn(name, board, parts)), folder],
    subjects,
    now: Date.now(),
    clock: () => 0, // a process that folds once, its code still cold, says nothing of how long a fold takes in the tower
  })
  const found = [...Map.groupBy(problems.filter((p) => p.id === manifest.id), ({ problem: p }) => `${p.path} ${p.code}`).values()].map(([{ problem }, ...more]): LoadProblem => {
    const also = more.length ? ` (and on ${more.length} more)` : ''
    return problem.code === 'threw' ? { ...problem, level: 'warn', message: `${cut(problem.message)}${also}: ${MAY_BE_THE_CHECK}` } : { ...problem, message: `${cut(problem.message)}${also}` }
  })
  const unrun = folds.filter(([kind]) => !ran.has(kind)).map(([kind]): LoadProblem => ({ lane: 'fold', level: 'info', code: 'skipped', message: "the running tower's board has nothing for it to run on, so what it returns is unchecked", path: `folds.${kind}` }))
  return [...found, ...unrun]
}
