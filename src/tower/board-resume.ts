/**
 * The changes `GET /board/changes` streams were sent, kept so a stream reopened by a viewer that holds the board at one
 * of their versions is sent the changes since it instead of the whole board. `sent` is oldest first: each entry turns
 * the board at its `from` into the board at its `to`, the next entry's `from`. `tip` is the board at the last entry's
 * `to`. While no change stream is open the publisher takes no changes, so `tip` falls behind the published board, and
 * the gap is taken as one change the next time a change stream needs it.
 *
 * A cache: never more text than one board (a resume larger than the board it replaces is never used), lost on a
 * restart, and a version it no longer holds gets the whole board.
 */
import type { Board } from '../bridge/board.ts'
import { boardChange, type KeysChange } from '../shared/board-patch.ts'

export type Sent = { from: number; to: number; text: string }
export type Resume = { sent: Sent[]; bytes: number; tip: { version: number; board: Board } | undefined }

/** A ring holding no changes, at `board` (none while the tower can't build one): a whole board starts every chain again. */
export const restarted = (version: number, board: Board | undefined): Resume => ({ sent: [], bytes: 0, tip: board && { version, board } })

/**
 * The ring taken to `board` at `version`, the change from its tip pushed as `textOf` makes it (an empty change when the
 * two boards are equal), the oldest dropped while the ring holds more than `cap`; and that change's text, none when the
 * tip was already there.
 */
export const advanced = (ring: Resume, version: number, board: Board, textOf: (change: KeysChange) => string, cap: number): { ring: Resume; text?: string } => {
  const { tip } = ring
  if (!tip) throw new Error('board-resume: a ring with no board was advanced: restart it at a whole board first')
  if (tip.version === version) return { ring }
  const text = textOf(boardChange(tip.board, board) ?? { keys: {} })
  const sent = [...ring.sent, { from: tip.version, to: version, text }]
  let bytes = ring.bytes + text.length
  while (bytes > cap && sent.length) bytes -= sent.shift()!.text.length
  return { ring: { sent, bytes, tip: { version, board } }, text }
}

/**
 * The changes that bring the board at version `at` to the ring's tip, which the caller has advanced to the published
 * board: empty when `at` is the tip, none when the ring no longer holds `at` or the changes would be more than `cap`.
 */
export const changesSince = (ring: Resume, at: number, cap: number): Sent[] | undefined => {
  if (!ring.tip || at > ring.tip.version) return undefined
  if (at === ring.tip.version) return []
  const start = ring.sent.findIndex((s) => s.from === at)
  if (start < 0) return undefined
  const since = ring.sent.slice(start)
  return since.reduce((n, s) => n + s.text.length, 0) <= cap ? since : undefined
}

/** The version an event id `<run>.<version>` names, when it is of `run`: a stream id from another run, or garbage, names none. */
export const versionIn = (id: string, run: string): number | undefined => {
  const named = /^(\w+)\.(\d+)$/.exec(id)
  return named?.[1] === run ? Number(named[2]) : undefined
}
