/**
 * The user's marks: what they did about what waits on them, folded from the tower's system stream `tower.marks`
 * (`streams/system/tower.marks/`), which the tower alone writes (`marks/dismiss`, `marks/seen`). A mark is the user's,
 * not one device's, so every renderer on every device reads the same. `d`: keys the user put out of their way, each a
 * key the board gives (a wait's, an ask's, a stranded worker's `stranded:<id>`, a finished worker's): a wait's key
 * names that one wait, so the worker's next wait is heeded again. `s`: workers the user saw, each up to its turns, by
 * its first session (`workerKeyOf`), so a mark survives a resume. Pure.
 */
import type { StreamFact } from './streams.ts'

/** The stream's folder under `streams/system/`. */
export const MARKS_STREAM = 'tower.marks'

/** What a `d` fact holds: the keys dismissed. */
export type Dismissed = { keys: string[] }

/** What an `s` fact holds: workers seen, each by its key up to its turns. */
export type Seen = { workers: Record<string, number> }

/**
 * The marks standing: each key dismissed, with when (epoch ms); each worker seen, up to its turns; and `since`, the
 * time of the stream's first fact, `undefined` before any: what a worker gone home said before it is no news.
 */
export type Marks = { since?: number; dismissed: Record<string, number>; seen: Record<string, number> }

export const NO_MARKS: Marks = { dismissed: {}, seen: {} }

/** `seen` with each of `workers` seen up to its turns: a mark never moves back. */
const seeing = (seen: Marks['seen'], { workers }: Seen): Marks['seen'] => ({
  ...seen,
  ...Object.fromEntries(Object.entries(workers).map(([key, turns]) => [key, Math.max(turns, seen[key] ?? 0)])),
})

export const marksStep = (state: Marks, [at, code, fact]: StreamFact): Marks => {
  const since = state.since ?? at
  switch (code) {
    case 'd':
      return { ...state, since, dismissed: { ...state.dismissed, ...Object.fromEntries((fact as Dismissed).keys.map((key) => [key, at])) } }
    case 's':
      return { ...state, since, seen: seeing(state.seen, fact as Seen) }
    default:
      throw new Error(`The tower's marks stream holds a fact "${code}", which the tower never writes`)
  }
}

/** Of `keys`, those the user dismissed, in their order. */
export const dismissedOf = (marks: Marks, keys: string[]): string[] => keys.filter((key) => Object.hasOwn(marks.dismissed, key))

/** The turns the user saw of the worker keyed `workerKey` (`workerKeyOf`): 0 for one never seen. */
export const seenTurns = (marks: Marks, workerKey: string): number => marks.seen[workerKey] ?? 0
