import type { Handlers, StateEffect } from '/lib/machine.js'

export type Selection = { picked: Set<number>; anchor?: number; base?: Set<number>; through: boolean }
export type Gesture = { type: 'pick'; n: number; shift: boolean } | { type: 'through' } | { type: 'replace'; picked: Set<number> }
export type Effect = StateEffect<Selection> | { type: 'draw' }

const draw = (state: Selection): Effect[] => [{ type: 'state', state }, { type: 'draw' }]

export const gestures: Handlers<Selection, Gesture, Effect> = {
  through: (s) => draw({ ...s, through: !s.through }),
  replace: (_, { picked }) => draw({ picked, through: false }),
  pick: ({ picked, anchor, base, through }, { n, shift }) => {
    if (anchor !== undefined && (shift || through)) {
      // Changing the endpoint leaves previous, disjoint ranges intact.
      const before = base ?? picked
      const next = new Set(before)
      for (let i = Math.min(n, anchor); i <= Math.max(n, anchor); i++) next.add(i)
      return draw({ picked: next, anchor, base: before, through: false })
    }
    const next = new Set(picked)
    if (!shift && next.has(n)) next.delete(n)
    else next.add(n)
    return draw({ picked: next, anchor: n, through: false })
  },
}
