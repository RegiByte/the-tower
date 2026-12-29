/**
 * The user's marks: what they did about what waits on them, folded from the tower's system stream `tower.marks`
 * (`streams/system/tower.marks/`), which the tower alone writes (`marks/dismiss`). A mark is the user's, not one
 * device's, so every renderer on every device reads the same. `d`: keys the user put out of their way, each a key the
 * board gives (a wait's, an ask's, a stranded worker's `stranded:<id>`): a wait's key names that one wait, so the
 * worker's next wait is heeded again. Pure.
 */
import type { StreamFact } from './streams.ts'

/** The stream's folder under `streams/system/`. */
export const MARKS_STREAM = 'tower.marks'

/** What a `d` fact holds: the keys dismissed. */
export type Dismissed = { keys: string[] }

/** The marks standing: each key dismissed, with when (epoch ms). */
export type Marks = { dismissed: Record<string, number> }

export const NO_MARKS: Marks = { dismissed: {} }

export const marksStep = (state: Marks, [at, code, fact]: StreamFact): Marks => {
  switch (code) {
    case 'd':
      return { dismissed: { ...state.dismissed, ...Object.fromEntries((fact as Dismissed).keys.map((key) => [key, at])) } }
    default:
      throw new Error(`The tower's marks stream holds a fact "${code}", which the tower never writes`)
  }
}

/** Of `keys`, those the user dismissed, in their order. */
export const dismissedOf = (marks: Marks, keys: string[]): string[] => keys.filter((key) => Object.hasOwn(marks.dismissed, key))
