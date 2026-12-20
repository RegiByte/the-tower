/**
 * The messaging log's one writer. It holds the folded state and writes each fact in one synchronous step: check it,
 * compute the next state, append the line, sync it to the disk, and only then take the next state and answer. A fact
 * anyone hears of is durable, so its `n` is never issued twice (decision `messaging-log`).
 *
 * One writer per log: the tower opens it only once it holds its port, and a second tower on the same root never gets
 * that far.
 */
import { check, type Refusal, type World } from './check.ts'
import type { Draft, Fact } from './facts.ts'
import { copyState, fold, step, type State } from './fold.ts'
import { appender, cutTail, monthOf, readLines } from './log.ts'
import { missingRetires, retireOf, type Ending } from './retire.ts'

export type Written = { t: 'written'; fact: Fact } | { t: 'refused'; refusal: Refusal }

export type Writer = {
  state: () => State
  /** Numbers, times, checks and writes one fact. A write the disk refuses throws, the log and the state as they were. */
  write: (draft: Draft, world: World) => Written
  /** Writes the retire of every evidenced end the log lacks one for (`missingRetires`): the facts written. */
  reconcile: (endings: Ending[], world: World) => Fact[]
  /**
   * Calls `fn` with each fact after its write has answered, in the order written, with the state that write made, until
   * the returned function is called. A listener subscribed after a write never hears it, nor one unsubscribed before it
   * is delivered. A throw is the listener's own: the write was answered as written.
   */
  onWrite: (fn: (fact: Fact, state: State) => void) => () => void
  close: () => void
}

/**
 * Opens the log in `dir`: the latest month's unfinished line cut, every line folded. A log that can't be read whole
 * throws `LogBroken`. `now` times each fact; a fact goes in its UTC month's file, or the latest month's while the
 * clock stands before it, so the months stay in `n` order.
 */
export const openWriter = (dir: string, now: () => Date): Writer => {
  const files = appender(dir)
  cutTail(dir)
  const lines = readLines(dir)
  let state = fold(lines)
  let month = lines.at(-1)?.month
  const listeners = new Set<(fact: Fact, state: State) => void>()

  const write = (draft: Draft, world: World): Written => {
    const at = now().toISOString()
    const stamp = { n: state.last + 1, at }
    // `n` and `at` lead the line, and the writer's own win over any a draft carries.
    const fact = { ...stamp, ...draft, ...stamp } as Fact
    const refusal = check(state, fact, world)
    if (refusal) return { t: 'refused', refusal }
    const into = month === undefined || monthOf(at) > month ? monthOf(at) : month
    const next = step(copyState(state), { fact, month: into, offset: files.end(into) })
    files.append(into, fact)
    state = next
    month = into
    const hearing = [...listeners]
    queueMicrotask(() => hearing.forEach((fn) => listeners.has(fn) && fn(fact, next)))
    return { t: 'written', fact }
  }

  return {
    state: () => state,
    write,
    reconcile: (endings, world) =>
      missingRetires(state, endings).flatMap((ending) => {
        const written = write(retireOf(state, ending), world)
        if (written.t === 'refused') throw new Error(`retiring ${ending.session} was refused: ${written.refusal.message}`)
        return [written.fact]
      }),
    onWrite: (fn) => {
      listeners.add(fn)
      return () => void listeners.delete(fn)
    },
    close: files.close,
  }
}
