import type { Handlers, StateEffect } from '/lib/machine.js'

/**
 * The turns chosen, the one chosen last (`anchor`), where a range starts, and whether the next press ends a range from
 * it (`through`), the way a touch screen, which has no Shift, selects one.
 */
export type Selection = { picked: Set<number>; anchor?: number; through: boolean }
export type Gesture =
  | { type: 'change'; picked: Set<number> }
  | { type: 'through' }
  | { type: 'replace'; picked: Set<number> }
  | { type: 'remove'; first: number; last: number }
export type Effect = StateEffect<Selection> | { type: 'draw' }

/** A run of consecutive turns, both ends included. */
export type Run = { first: number; last: number }

const draw = (state: Selection): Effect[] => [{ type: 'state', state }, { type: 'draw' }]

/** The one turn whose choice differs between `a` and `b`, or none when more or fewer do. */
const toggled = (a: Set<number>, b: Set<number>) => {
  const changed = [...a].filter((n) => !b.has(n)).concat([...b].filter((n) => !a.has(n)))
  return changed.length === 1 ? changed[0] : undefined
}

export const gestures: Handlers<Selection, Gesture, Effect> = {
  through: (s) => draw({ ...s, through: !s.through }),
  replace: (_, { picked }) => draw({ picked, through: false }),
  remove: ({ picked, anchor }, { first, last }) => {
    const next = new Set([...picked].filter((n) => n < first || n > last))
    return draw({ picked: next, anchor: anchor !== undefined && next.has(anchor) ? anchor : undefined, through: false })
  },
  /** The listbox's own change: a press, a key or a Shift range. While a range waits for its end, a press ends it instead. */
  change: ({ picked, anchor, through }, change) => {
    const n = toggled(picked, change.picked)
    if (through && anchor !== undefined && n !== undefined) {
      const next = new Set(picked)
      for (let i = Math.min(n, anchor); i <= Math.max(n, anchor); i++) next.add(i)
      return draw({ picked: next, anchor, through: false })
    }
    return draw({ picked: change.picked, anchor: n ?? anchor, through: false })
  },
}

/** The chosen turns as runs of consecutive ones, in order. */
export const runsOf = (picked: ReadonlySet<number>): Run[] => {
  const runs: Run[] = []
  for (const n of [...picked].sort((a, b) => a - b)) {
    const last = runs.at(-1)
    if (last && last.last + 1 === n) last.last = n
    else runs.push({ first: n, last: n })
  }
  return runs
}
