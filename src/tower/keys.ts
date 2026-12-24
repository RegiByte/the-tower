import { moveOf, otherPermission, otherQuestion, pendingBeside, trustMove, type Answer as AskAnswer, type Dialog, type Move, type ScreenGrid } from '../bridge/asks.ts'
import { firstAskOf } from '../bridge/board.ts'
import { KEYED_BY, type Session } from '../bridge/facts.ts'
import { asksOf } from '../bridge/normalize.ts'
import { queue } from '../queue.ts'
import { apiError, type ApiError } from '../shared/api.ts'
import { sessionKeys } from '../shared/protocol.ts'
import { OK, type Answer } from './answers.ts'
import type { SessionInput } from './dispatch.ts'

export const keyHandlers = ({
  system, screens, host, hostRefused, actedBy, withSession, fromWorker, nameOf, TRACK_TIMEOUT_MS,
}: SessionInput) => {
  /** A worker's keys are named once per burst: again when another worker typed last, or after a minute. */
  const KEYS_BURST_MS = 60_000

  const inBurst = ({ header, facts }: Session, by: string, now: number) =>
    facts.keyedBy !== undefined && facts.keyedBy[1] === by && now - (header.startedAt + facts.keyedBy[0] * 1000) < KEYS_BURST_MS

  /** The fact is folded before the keys are typed, so the next request of the burst reads it. */
  const keyedBy = async (id: string, by: string) => {
    const before = system.session(id)!.facts.keyedBy
    const named = await actedBy(id, KEYED_BY, by)
    if (named.t !== 'error') await system.until(() => system.session(id)!.facts.keyedBy !== before, TRACK_TIMEOUT_MS)
    return named
  }

  const keys = (id: string, data: string, by: string | undefined) =>
    withSession(id, () =>
      fromWorker(by, async () => {
        const typed = sessionKeys(data)
        if (!typed) return OK
        const named = by && !inBurst(system.session(id)!, by, Date.now()) ? (hostRefused('name the worker that types keys') ?? (await keyedBy(id, by))) : OK
        return named.t === 'error' ? named : host({ t: 'write', id, data: typed })
      }),
    )

  /**
   * How long a key's effect is waited for on the screen, how long the screen must then hold still (a runtime draws a
   * dialog in several writes), and how many keys one answer may take.
   */
  const KEY_SETTLE_MS = 2_000
  const STILL_MS = 120
  const ANSWER_KEYS = 80

  /** A screen as it is drawn, styles included: a highlight can move by colour alone (opencode's). */
  const textOf = (grid: ScreenGrid) => grid.rows.map((row) => `${row.text}\u0000${row.styles.join(' ')}`).join('\n')

  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

  /** The session's screen once it reads other than `before` and holds still, or as it is when the wait runs out. */
  const settled = async (id: string, before: string | undefined) => {
    const until = Date.now() + KEY_SETTLE_MS
    let last = before
    let stillSince = Date.now()
    for (;;) {
      const grid = await screens.grid(id)
      const text = grid && textOf(grid)
      if (text !== last) stillSince = Date.now()
      last = text
      if (!grid || Date.now() > until || (text !== before && Date.now() - stillSince >= STILL_MS)) return grid
      await pause(40)
    }
  }

  /**
   * Keys towards an answer, each chosen from the dialog read off the screen again (`read`, `next`), while the worker
   * still waits on what is answered (`still`), checked again before the key that sends it. A refusal undoes, last
   * first, the keys sent since the last one nothing undoes (`Move`'s `undo`), never by Esc, which answers, then reads
   * the dialog again: one not as it was found then is said in the refusal.
   */
  const keyed = async (id: string, read: (grid: ScreenGrid | undefined) => Dialog | undefined, next: (dialog: Dialog | undefined) => Move, still: () => boolean): Promise<Answer> => {
    let undo: string[] = []
    let grid = await screens.grid(id)
    let found = read(grid)
    const refused = async (error: ApiError) => {
      if (!undo.length) return error
      for (const data of undo.reverse()) {
        const before = grid && textOf(grid)
        await host({ t: 'write', id, data })
        grid = await settled(id, before)
      }
      if (JSON.stringify(read(grid)) === JSON.stringify(found)) return error
      return apiError(error.code, `${error.message}; its dialog could not be put back as it was: check it in its terminal`)
    }
    for (let n = 0; n < ANSWER_KEYS; n++) {
      if (!still()) return refused(apiError('moved', `${nameOf(id)} no longer waits on that: it was answered elsewhere, or its turn moved on`))
      const move = next(read(grid))
      if (move.t === 'refuse') return refused(apiError(move.code, `${nameOf(id)}: ${move.message}`))
      const sent = await host({ t: 'write', id, data: move.data })
      if (sent.t === 'error' || move.final) return sent
      const before = grid && textOf(grid)
      grid = await settled(id, before)
      if (!grid || textOf(grid) === before) return refused(apiError('mismatch', `${nameOf(id)}'s screen did not change after a key: answer it in its terminal`))
      if (move.undo === null) {
        undo = []
        found = read(grid)
      } else undo.push(move.undo)
    }
    return refused(apiError('mismatch', `${nameOf(id)}'s screen did not come to show the answer within ${ANSWER_KEYS} keys: answer it in its terminal`))
  }

  /** A worker's keys into a dialog are named as any keys are, once, before the first. */
  const nameKeys = (id: string, by: string | undefined) =>
    by && !inBurst(system.session(id)!, by, Date.now()) ? (hostRefused('name the worker that types keys') ?? keyedBy(id, by)) : OK

  /** What the worker asks first, while it asks. */
  const askOf = (id: string) => {
    const { state } = system.session(id)!.facts
    return state.status === 'needs_input' ? state.asks?.[0] : undefined
  }

  /** A session's dialog is answered by one verb at a time: the next reads the screen the one before it left. */
  const answering = queue()

  const answerAsk = (id: string, call: string, answer: AskAnswer, by: string | undefined) =>
    withSession(id, () =>
      fromWorker(by, () => answering(id, async () => {
        const table = asksOf(system.session(id)!.header)
        if (!table) return apiError('refused', `${nameOf(id)}'s runtime has no dialogs the tower answers`)
        const ask = askOf(id)
        if (ask && ask.call === undefined) return apiError('moved', `${nameOf(id)}'s ask names no tool call its dialog can be tied to (calls alike in flight at once, or a form no tool raised): answer it in its terminal`)
        if (ask?.call !== call) return apiError('moved', `${nameOf(id)} doesn't wait on call "${call}" now${ask?.call ? `: it asks about "${ask.call}"` : ''}`)
        const asked = firstAskOf(system.session(id)!)?.asked
        const named = await nameKeys(id, by)
        if (named.t === 'error') return named
        return keyed(id, (grid) => grid && table.read(ask.kind, grid, asked), (dialog) => otherQuestion(dialog, asked) ?? otherPermission(dialog, asked) ?? pendingBeside(dialog, system.session(id)!.facts.state.reviews) ?? moveOf(ask.kind, answer, dialog, table), () => askOf(id)?.call === call)
      })),
    )

  const trust = (id: string, by: string | undefined) =>
    withSession(id, () =>
      fromWorker(by, () => answering(id, async () => {
        const screen = asksOf(system.session(id)!.header)?.trust
        if (!screen) return apiError('refused', `${nameOf(id)}'s runtime has no trust screen`)
        const blocked = () => system.session(id)!.facts.state.blocked === 'trust'
        if (!blocked()) return apiError('moved', `${nameOf(id)} isn't on its trust screen`)
        const named = await nameKeys(id, by)
        if (named.t === 'error') return named
        return keyed(id, (grid) => grid && screen.read(grid), (dialog) => trustMove(dialog, screen.labels, screen.keys), blocked)
      })),
    )

  return { keys, answerAsk, trust }
}
