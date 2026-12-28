/**
 * The viewer's marks, folded from the extension's system stream `marks`: `s` workers seen, up to some of their turns, at
 * the fact's time; `a` workers' answers read up to some of their turns, what they showed left unread; `d` Inbox items
 * done with; `h` places of messaging seen up to a message; `m` a place muted, `u` unmuted; `c` a place closed up to a
 * message. Pure.
 *
 * A worker is keyed by its first session (`workerKeyOf`), so its mark survives a resume. A worker never marked has read
 * nothing, as a new hire's answers are all new; the first fact ever written is the baseline (`baselineOf`), every worker
 * then on the board read up to its turns, so a tower that never had the extension holds nothing unread.
 */
import type { Board, Card } from '/lib/board.js'
import { cardsOf, workerKeyOf } from '/lib/board.js'
import type { StreamFact } from '/lib/extension.js'

export const MARKS = 'marks'

/**
 * How far the viewer read a worker: its turns (counted across the sessions it ran as), and when they last saw it (epoch
 * ms), none while they only ever marked its answers done.
 */
export type ReadMark = { turns: number; at?: number }

/** What an `s` or an `a` fact holds: turns read, by worker key. */
export type Read = { workers: Record<string, number> }

/** What a `d` fact holds: the keys of the Inbox items done with. */
export type Done = { keys: string[] }

/** What an `h` fact holds: places of messaging seen, each up to the number of the latest message the viewer saw there. */
export type HomesRead = { homes: Record<string, number> }

/** What an `m` or a `u` fact holds: the place muted or unmuted. */
export type HomeOf = { home: string }

/** What a `c` fact holds: the place closed, up to the number of the latest message the viewer saw there. */
export type HomeClosed = { home: string; through: number }

/**
 * How far the viewer read each place of messaging, by its key as messaging's `history` read takes it (`channel:2`, a
 * `doc:` or `path:` home, `@<worker key>` for the direct messages with a worker): its messages up to `seen[key]` are
 * no news, and so is any written before `since`, the first `h` fact's time (epoch ms), the baseline its server writes,
 * so a place never seen holds only what came after the user had places to see. In a place in `muted` nothing is news,
 * though what reaches the user there still waits on them. A place in `closed` is left out of the lists that name it
 * until a message past its number is written there.
 */
export type HomesSeen = { since: number; seen: Record<string, number>; muted: string[]; closed: Record<string, number> }

/** The marks standing: each worker's read, and each item done with, by key, with when (epoch ms). `since`: the first fact's time, `undefined` before any. `homes`: none before the first `h` fact. */
export type Marks = { since?: number; read: Record<string, ReadMark>; done: Record<string, number>; homes?: HomesSeen }

export const NO_MARKS: Marks = { read: {}, done: {} }

/** `seen` with each of `homes` read up to its message: a mark never moves back. */
const seeingHomes = (seen: HomesSeen['seen'], { homes }: HomesRead): HomesSeen['seen'] => ({
  ...seen,
  ...Object.fromEntries(Object.entries(homes).map(([home, n]) => [home, Math.max(n, seen[home] ?? 0)])),
})

/** `read` with each of `workers` read up to its turns, `at` making its mark: a mark never lowers a worker's turns. */
const marking = (read: Marks['read'], { workers }: Read, at: (mark: ReadMark | undefined) => number | undefined): Marks['read'] => ({
  ...read,
  ...Object.fromEntries(
    Object.entries(workers).map(([key, turns]) => {
      const mark = read[key]
      const seen = at(mark)
      return [key, { turns: Math.max(turns, mark?.turns ?? 0), ...(seen !== undefined && { at: seen }) }]
    }),
  ),
})

/** Workers seen at `at`: their turns and what they showed until then. */
const seeing = (read: Marks['read'], fact: Read, at: number) => marking(read, fact, () => at)

/** Workers' answers read: their turns, when each was last seen left as it was. */
const answering = (read: Marks['read'], fact: Read) => marking(read, fact, (mark) => mark?.at)

/** The places' marks standing, or none yet, begun at `at`. */
const homesAt = (state: Marks, at: number): HomesSeen => state.homes ?? { since: at, seen: {}, muted: [], closed: {} }

export const step = (state: Marks, [at, code, fact]: StreamFact): Marks => {
  const since = state.since ?? at
  switch (code) {
    case 's':
      return { ...state, since, read: seeing(state.read, fact as Read, at) }
    case 'a':
      return { ...state, since, read: answering(state.read, fact as Read) }
    case 'd':
      return { ...state, since, done: { ...state.done, ...Object.fromEntries((fact as Done).keys.map((key) => [key, at])) } }
    case 'h':
      return { ...state, since, homes: { ...homesAt(state, at), seen: seeingHomes(state.homes?.seen ?? {}, fact as HomesRead) } }
    case 'm': {
      const homes = homesAt(state, at)
      const { home } = fact as HomeOf
      return { ...state, since, homes: { ...homes, muted: homes.muted.includes(home) ? homes.muted : [...homes.muted, home] } }
    }
    case 'u': {
      const homes = homesAt(state, at)
      return { ...state, since, homes: { ...homes, muted: homes.muted.filter((h) => h !== (fact as HomeOf).home) } }
    }
    case 'c': {
      const homes = homesAt(state, at)
      const { home, through } = fact as HomeClosed
      return { ...state, since, homes: { ...homes, closed: { ...homes.closed, [home]: Math.max(through, homes.closed[home] ?? 0) } } }
    }
    default:
      throw new Error(`The inbox's marks stream holds a fact "${code}", which inbox never writes`)
  }
}

/** The worker's mark, none when it was never read. */
export const markOf = (marks: Marks, c: Card): ReadMark | undefined => marks.read[workerKeyOf(c)]

/** The turns of `c` the viewer hasn't read. */
export const unreadOf = (marks: Marks, c: Card): number => Math.max(0, c.turns - (markOf(marks, c)?.turns ?? 0))

/** Whether the viewer read `c` at or after `at` (epoch ms): what happened at `at` is no news to them. */
export const readSince = (marks: Marks, c: Card, at: number): boolean => (markOf(marks, c)?.at ?? -Infinity) >= at

/** Whether seeing `c` up to `turns` tells the marks anything: a turn past its mark, or something shown since it was seen. */
export const isNews = (marks: Marks, c: Card, turns: number): boolean => {
  const mark = markOf(marks, c)
  return !mark || mark.turns < turns || c.shown.some((s) => !readSince(marks, c, s.at))
}

/** The baseline's seeing: every worker on `board` seen up to its turns. */
export const baselineOf = (board: Board): Read => ({ workers: Object.fromEntries(cardsOf(board).map((c) => [workerKeyOf(c), c.turns])) })
