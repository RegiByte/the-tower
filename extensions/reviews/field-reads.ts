/**
 * The review fields of messages, as words a reader shows beside them (an export of a round): read from messaging and the
 * round each message is in, nothing stored.
 */
import { type ApiError, type CallCtx, isApiError } from '/lib/extension.js'
import { checkoutOfHome, reviewHome } from './client/reviews.ts'
import { authorOf } from './client/rounds.ts'
import { fieldWords } from './round-text.ts'
import { messagesAt, roundOf } from './round-reads.ts'

type Location = { n: number; root: number; home: string }

/**
 * The words each message of `ids` (comma-separated numbers) at a review home says by its field (`fieldWords`), by its
 * number; a message elsewhere, or one with no field, has none. A message of the current round is judged by its round's
 * author's side, one of an earlier round by that round's author alone.
 */
export const fieldsOf = async (ctx: Pick<CallCtx, 'read' | 'board' | 'cards' | 'cardsSince'>, ids: string): Promise<{ fields: Record<string, string[]> } | ApiError> => {
  const got = (await ctx.read('messaging/locations', {}, { ids })) as { locations: Location[] } | ApiError
  if (isApiError(got)) return got
  const fields: Record<string, string[]> = {}
  for (const [home, asked] of Map.groupBy(got.locations, (l) => l.home)) {
    const floor = ctx.board().floors.find((f) => home === reviewHome(f.id, checkoutOfHome(home)))
    if (!floor) continue
    const messages = await messagesAt(ctx.read, home)
    if (isApiError(messages)) return messages
    const round = await roundOf(ctx, floor, checkoutOfHome(home))
    if (isApiError(round)) return round
    const sides = new Map<number, Set<string>>()
    const sideOf = (root: number) => {
      if (!sides.has(root)) {
        const author = authorOf(messages.find((m) => m.n === root) ?? {})
        sides.set(root, new Set(round.current?.root === root ? round.current.side.map((s) => s.w) : author === undefined ? [] : [author]))
      }
      return sides.get(root)!
    }
    for (const { n, root } of asked) {
      const m = messages.find((x) => x.n === n)
      const words = m ? fieldWords(m, sideOf(root)) : []
      if (words.length) fields[n] = words
    }
  }
  return { fields }
}
