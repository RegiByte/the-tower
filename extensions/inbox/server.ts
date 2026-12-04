/**
 * The inbox extension: the viewer's Inbox, derived from the board, and the marks it needs, as facts in the extension's
 * system stream, so every renderer on every device reads the same marks. A renderer marks a worker seen up to the turns it
 * showed (`seen`) and marks items done (`done`); the board fold lists the Inbox, a card fold each worker's unread turns.
 * What a worker gone home `retentionDays` ago left is forgotten unless the pins extension holds a pin on it, or on the
 * document it showed.
 */
import type { Board, Card } from '/lib/board.js'
import { workerKeyOf } from '/lib/board.js'
import { apiError, type CallCtx, type FoldCtx, type Part, type Start } from '/lib/extension.js'
import { inboxOf } from './client/inbox.ts'
import { answerRead, clearingInputOf, clearingOf, itemsOf, needsYou, noteKeysOf, type Clearing, type InboxItem } from './inbox.ts'
import { baselineOf, isNews, MARKS, NO_MARKS, step, unreadOf, type Marks } from './marks.ts'
import { forgottenOf, type Pinned } from './retention.ts'

/** The extension's settings, as its manifest's schema parses them. */
type Settings = { retentionDays: number }

/** The workers and the documents pinned, from the pins extension's board part; none while it doesn't run. */
const pinnedOn = (board: Board): Pinned => {
  const part = board.x?.pins as { pins?: { session: string }[]; shown?: { session: string; target: string }[] } | undefined
  return { workers: new Set((part?.pins ?? []).map((p) => p.session)), shown: part?.shown ?? [] }
}

/** What the Inbox on `board` forgets at `now`, of `cards`, every card the system holds. */
const forgottenOn = (board: Board, cards: Card[], now: number, settings: unknown) => forgottenOf(cards, pinnedOn(board), now, (settings as Settings).retentionDays)

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** One line of the Inbox as `tower x inbox list` prints it: what it is, whose, and the key Done takes. */
const lineOf = (board: Board, item: InboxItem) => {
  const card = board.floors.flatMap((f) => f.cards).find((c) => item.subject === `card:${c.id}` || item.subject.startsWith(`shown:${c.id}/`))
  const who = item.t === 'note' ? `${item.author} on ${item.subject.split('/').slice(-1)[0]}` : (card?.callsign ?? item.subject)
  const what = item.t === 'answer' ? `${plural(item.unread, 'answer')} unread` : item.t === 'note' ? `note n${item.n}` : item.t
  return `${needsYou(item) ? '!' : ' '} ${who}  ${what}  ${item.key}`
}

/**
 * The first fact ever written: every worker now on the board seen up to its turns, and every review note now on it done
 * with, so a tower that never ran the extension starts with an Inbox holding only what needs the viewer.
 */
const baseline = async (ctx: Parameters<Start>[0]) => {
  for await (const _ of ctx.streams.read(MARKS, {})) return
  const board = ctx.board()
  await ctx.streams.append(MARKS, {}, 's', baselineOf(board))
  const notes = noteKeysOf(board)
  if (notes.length) await ctx.streams.append(MARKS, {}, 'd', { keys: notes })
}

/**
 * Whether an answer's key still stands for a read, though its item may have moved on since the viewer saw it (its
 * worker answered again): its worker is known and has run at least those turns.
 */
const answerHeld = (read: { worker: string; turns: number } | undefined, turnsOf: Map<string, number>) =>
  read !== undefined && read.turns <= (turnsOf.get(read.worker) ?? -1)

const start: Start = (ctx) => {
  const marks = () => ctx.own.streams(MARKS) as Marks
  baseline(ctx).catch((err: Error) => ctx.log(`the baseline wasn't written, so the Inbox may hold old news: ${err.message}`))

  const cardOf = (c: CallCtx, session: string): Card | undefined => c.cards().find((card) => card.id === session)

  return {
    reduce: { [MARKS]: { init: NO_MARKS, step } },
    folds: {
      card: (card: Card, { own }: FoldCtx): Part => ({ x: { unread: unreadOf(own.streams[MARKS] as Marks, card) } }),
      board: (board: Board, { own, cards, now, settings }: FoldCtx): Part => ({ x: { items: itemsOf(board, own.streams[MARKS] as Marks, forgottenOn(board, cards(), now, settings)) } }),
    },
    verbs: {
      seen: async ({ session, turns }: { session: string; turns: number }, c: CallCtx) => {
        const card = cardOf(c, session)
        if (!card) return apiError('not_found', `No worker has the session ${session}: \`tower agents --all\` lists them`)
        if (turns > card.turns) return apiError('invalid', `${card.callsign} has run ${card.turns} turns, fewer than ${turns}: read it up to the turns the board gave`)
        if (!isNews(marks(), card, turns)) return { said: `${card.callsign} was already seen up to ${plural(turns, 'turn')}` }
        await c.streams.append(MARKS, {}, 's', { workers: { [workerKeyOf(card)]: turns } })
        return { said: `${card.callsign} is seen up to ${plural(turns, 'turn')}` }
      },
      done: async ({ keys }: { keys: string[] }, c: CallCtx) => {
        const inbox = new Map(inboxOf(c.board()).map((i) => [i.key, i]))
        const turnsOf = new Map(c.cards().map((card) => [workerKeyOf(card), card.turns]))
        const unknown = keys.filter((key) => !inbox.has(key) && !answerHeld(answerRead(key), turnsOf))
        if (unknown.length) return apiError('not_found', `${unknown.join(', ')} ${unknown.length === 1 ? 'is' : 'are'} in no Inbox item: done already, over, or never one; \`tower x inbox list\` lists each item's key`)
        const offers = keys.filter((key) => inbox.get(key)?.t === 'offer')
        if (offers.length) return apiError('refused', `${offers.join(', ')} ${offers.length === 1 ? 'is an ask' : 'are asks'} of an extension, which leave by their own actions: answer them there`)
        const answers = keys.flatMap((key) => answerRead(key) ?? []).filter((a) => (marks().read[a.worker]?.turns ?? 0) < a.turns)
        const rest = keys.filter((key) => !answerRead(key))
        if (answers.length) await c.streams.append(MARKS, {}, 'a', { workers: Object.fromEntries(answers.map((a) => [a.worker, a.turns])) })
        if (rest.length) await c.streams.append(MARKS, {}, 'd', { keys: rest })
        return { said: `${plural(keys.length, 'item')} done` }
      },
      clear: async ({ workers: seeing = {}, notes: closing = [] }: Partial<Clearing>, c: CallCtx) => {
        const board = c.board()
        const asked: Clearing = { workers: seeing, notes: closing }
        const over = Object.entries(asked.workers).flatMap(([key, turns]) => {
          const card = c.cards().find((card) => workerKeyOf(card) === key)
          return card && turns > card.turns ? [`${card.callsign} has run ${card.turns} turns, fewer than ${turns}`] : []
        })
        if (over.length) return apiError('invalid', `${over.join('; ')}: clear up to the turns the board gave`)
        const { seen, notes } = clearingOf(board, marks(), forgottenOn(board, c.cards(), Date.now(), c.settings), asked)
        const workers = Object.keys(seen.workers).length
        if (!workers && !notes.length) return { said: 'Nothing to clear: what was asked is no news any more' }
        if (workers) await c.streams.append(MARKS, {}, 's', seen)
        if (notes.length) await c.streams.append(MARKS, {}, 'd', { keys: notes })
        return { said: `${plural(workers, 'worker')} seen, ${plural(notes.length, 'review note')} done` }
      },
    },
    reads: {
      list: (_req: unknown, c: CallCtx) => {
        const board = c.board()
        const items = inboxOf(board)
        return { items, clears: clearingInputOf(board, items.filter((i) => !needsYou(i))), said: items.length ? items.map((i) => lineOf(board, i)).join('\n') : 'The Inbox is empty: nothing waits on the user, and nothing is new to them' }
      },
    },
  }
}
export default start
