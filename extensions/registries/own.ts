/**
 * A stream registries alone writes, read as it stands after its own last append. The tower folds a stream once it sees
 * the line written, a moment after the append returns; an act that reads its stream right after another appended would
 * miss that fact (an install a second after a verdict found no verdict). So the fold counts the facts it stepped, and
 * the extension keeps the state its own appends reached: with one writer, the fold is a prefix of what was appended,
 * and the state with more facts is the newer one.
 */
import type { StreamFact } from '/lib/extension.js'

/** A fold's state with how many facts it stepped. */
export type Counted<S> = { facts: number; state: S }

/** A reducer whose state counts the facts it stepped. */
export const counted = <S>(init: S, step: (state: S, fact: StreamFact) => S) => ({
  init: { facts: 0, state: init } as Counted<S>,
  step: (c: Counted<S>, fact: StreamFact): Counted<S> => ({ facts: c.facts + 1, state: step(c.state, fact) }),
})

/**
 * A stream's state as the tower folded it (`folded`), or as this extension's own appends since reached it, whichever
 * stepped more facts; and its append, which steps the state it reaches before writing, so a read right after sees it.
 */
export const ownStream = <S>(folded: () => Counted<S>, write: (code: string, fact: Record<string, unknown>) => Promise<void>, step: (state: S, fact: StreamFact) => S) => {
  let reached: Counted<S> | undefined
  const latest = (): Counted<S> => {
    const tower = folded()
    return reached && reached.facts > tower.facts ? reached : tower
  }
  return {
    now: (): S => latest().state,
    append: async (code: string, fact: Record<string, unknown>): Promise<void> => {
      const before = latest()
      reached = { facts: before.facts + 1, state: step(before.state, [Date.now(), code, fact]) }
      try {
        await write(code, fact)
      } catch (err) {
        reached = before
        throw err
      }
    },
  }
}
