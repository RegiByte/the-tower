/**
 * The inbox extension: the viewer's Inbox, derived from the board, and the marks it needs, as facts in the extension's
 * system stream, so every renderer on every device reads the same marks. A renderer marks a worker seen up to the turns it
 * showed (`seen`) and marks items done (`done`); the board fold lists the Inbox, a card fold each worker's unread turns.
 * A worker's answers are the core's finished: seeing or reading one marks it seen in the core (`marks/seen`). What a
 * worker gone home the core's `finishedDays` ago showed, and its checkout's review notes, are forgotten unless the pins
 * extension holds a pin on it, or on the document it showed.
 */
import type { Board, Card } from '/lib/board.js'
import { cardsOf, isSharedHome, threadKinds, workerKeyOf } from '/lib/board.js'
import { apiError, type CallCtx, type FoldCtx, type Part, type Start } from '/lib/extension.js'
import { plural } from '/lib/words.js'
import { snoozeSaid } from '/lib/cards.js'
import { inboxOf } from './client/inbox.ts'
import { answerHeld, answerRead, clearingInputOf, clearingOf, itemsOf, mailItemOf, mailOf, needsYou, noteKeysOf, threadKeysOf, withMail, type Clearing, type InboxItem, type Mail } from './inbox.ts'
import { baselineOf, isNews, MARKS, NO_MARKS, step, type Marks } from './marks.ts'
import { forgottenOf, latestOf, workerCard, type CardReads, type Pinned } from './retention.ts'

/** The workers and the documents pinned, from the pins extension's board part; none while it doesn't run. */
const pinnedOn = (board: Board): Pinned => {
  const part = board.x?.pins as { pins?: { session: string }[]; shown?: { session: string; target: string }[] } | undefined
  return { workers: new Set((part?.pins ?? []).map((p) => p.session)), shown: part?.shown ?? [] }
}

/** What the Inbox on `board` forgets at `now`, reading the cards it needs with `reads`. */
const forgottenOn = (board: Board, reads: CardReads, now: number) => forgottenOf(cardsOf(board), threadKeysOf(board), reads, pinnedOn(board), now, board.finishedDays)

/** The turns of the worker on `card` the user hasn't seen while it is finished on `board`; 0 when it isn't. */
const unseenOn = (board: Board, card: Card) => board.finished.find((w) => w.id === card.id)?.unseen ?? 0

/** Marks the user saw each worker of `workers` (by key) up to its turns, in the core, as `c`'s caller; why not, for the first that can't be. */
const seeInCore = async (c: CallCtx, workers: Record<string, number>): Promise<ApiErrorValue | undefined> => {
  for (const [key, turns] of Object.entries(workers)) {
    const card = latestOf(c.card, workerCard(c.card, key))
    if (!card) continue
    const seen = await c.call('tower/marks/seen', { session: card.id, turns })
    if (isError(seen)) return seen
  }
  return undefined
}

/** One line of the Inbox as `tower x inbox list` prints it: what it is, whose, and the key Done takes. */
const lineOf = (board: Board, item: InboxItem) => {
  const card = board.floors.flatMap((f) => f.cards).find((c) => item.subject === `card:${c.id}` || item.subject.startsWith(`shown:${c.id}/`))
  const who = item.t === 'note' ? `${item.author} on ${item.subject.split('/').slice(-1)[0]}` : (card?.callsign ?? item.subject)
  if (item.t === 'mail') return `! ${item.author}  m${item.m}: ${item.text.split('\n')[0]}  ${item.key}`
  const what = item.t === 'answer' ? `${plural(item.unread, 'answer')} unread` : item.t === 'note' ? `note n${item.n}` : item.t
  return `${needsYou(item) ? '!' : ' '} ${who}  ${what}  ${item.key}`
}

/** One line per snoozed worker as `tower x inbox list` prints them last: `z`, whose, until when, and what `wake` takes. */
const snoozedLines = (board: Board, now: number) =>
  board.snoozed.flatMap((s) => {
    const card = board.floors.flatMap((f) => f.cards).find((c) => c.id === s.id)
    return card ? [`z ${card.callsign}  snoozed ${snoozeSaid(s, now)}  ${card.callsign}`] : []
  })

/** The worker `worker` names on `board`, by its callsign or a session it ran as: its latest card. */
const workerOn = (board: Board, card: CallCtx['card'], worker: string): Card | undefined =>
  cardsOf(board).find((c) => !c.continuedBy && c.callsign === worker) ?? latestOf(card, card(worker))

/** How long `for` says (`90m`, `3h`, `1d`), in ms. */
const forMs = (span: string) => Number(span.slice(0, -1)) * { m: 60_000, h: 3_600_000, d: 86_400_000 }[span.slice(-1) as 'm' | 'h' | 'd']

type ApiErrorValue = { t: 'error'; code: string; message: string }

const isError = (value: unknown): value is ApiErrorValue => (value as ApiErrorValue | undefined)?.t === 'error'

/** The user's pending messages, read from messaging as `c`'s caller; why not, when messaging can't answer now. */
const userMail = async (c: CallCtx): Promise<Mail[] | ApiErrorValue> => {
  const got = await c.read('messaging/pending', {}, { worker: '@user' })
  return isError(got) ? got : (got as { messages: Mail[] }).messages
}

/**
 * The first fact ever written: every worker now on the board seen up to its turns, and every review note now on it done
 * with, so a tower that never ran the extension starts with an Inbox holding only what needs the viewer. Then the
 * places' baseline, the first `h` fact, holding no place: what messaging held before it is no news.
 */
const baseline = async (ctx: Parameters<Start>[0]) => {
  const codes = new Set<string>()
  for await (const [, code] of ctx.streams.read(MARKS, {})) codes.add(code)
  if (!codes.size) {
    const board = ctx.board()
    await ctx.streams.append(MARKS, {}, 's', baselineOf(board))
    const notes = noteKeysOf(board)
    if (notes.length) await ctx.streams.append(MARKS, {}, 'd', { keys: notes })
  }
  if (!codes.has('h')) await ctx.streams.append(MARKS, {}, 'h', { homes: {} })
}

/**
 * Why `home` names no place of messaging, as `messaging/history` takes one: a home every reader shares (a channel, a
 * document, a path or a subject home), `@<worker key>` for the direct messages with a worker, or a home messaging holds
 * threads at, as an extension's subject keeps its threads once that extension is off. None when it does.
 */
const placeProblem = async (home: string, c: CallCtx): Promise<ApiErrorValue | undefined> => {
  if (/^@./.test(home) || isSharedHome(home, threadKinds(c.board()))) return undefined
  const held = await c.read('messaging/threads', {}, { home, limit: '1' })
  if (isError(held)) return held
  if ((held as { total: number }).total > 0) return undefined
  return apiError('invalid', `${home} is no place of messaging: name it as \`tower m log\` gives homes (channel:2, doc:…, path:…, an extension's subject that holds threads) or @<worker key> for the direct messages with a worker; \`tower m channels\` gives a channel's key`)
}

/** The number of messaging's last fact, or why messaging can't say now. */
const lastFact = async (c: CallCtx): Promise<number | ApiErrorValue> => {
  const got = await c.read('messaging/facts', {}, { after: '0', limit: '1' })
  return isError(got) ? got : (got as { last: number }).last
}

const start: Start = (ctx) => {
  const marks = () => ctx.own.streams(MARKS) as Marks
  baseline(ctx).catch((err: Error) => ctx.log(`the baseline wasn't written, so the Inbox may hold old news: ${err.message}`))

  return {
    reduce: { [MARKS]: { init: NO_MARKS, step } },
    folds: {
      card: (card: Card, { board }: FoldCtx): Part => ({ x: { unread: unseenOn(board, card) } }),
      board: (board: Board, { own, card, cardsSince, now }: FoldCtx): Part => {
        const marks = own.streams[MARKS] as Marks
        return { x: { items: itemsOf(board, marks, forgottenOn(board, { card, cardsSince }, now)), ...(marks.homes && { homes: marks.homes }) } }
      },
    },
    verbs: {
      seen: async ({ session, turns }: { session: string; turns: number }, c: CallCtx) => {
        const card = c.card(session)
        if (!card) return apiError('not_found', `No worker has the session ${session}: \`tower agents --all\` lists them`)
        if (turns > card.turns) return apiError('invalid', `${card.callsign} has run ${card.turns} turns, fewer than ${turns}: read it up to the turns the board gave`)
        if (!isNews(marks(), card, turns)) return { said: `${card.callsign} was already seen up to ${plural(turns, 'turn')}` }
        await c.streams.append(MARKS, {}, 's', { workers: { [workerKeyOf(card)]: turns } })
        return { said: `${card.callsign} is seen up to ${plural(turns, 'turn')}` }
      },
      'seen-home': async ({ home, through }: { home: string; through: number }, c: CallCtx) => {
        const wrong = await placeProblem(home, c)
        if (wrong) return wrong
        const last = await lastFact(c)
        if (isError(last)) return last
        if (through > last) return apiError('invalid', `Messaging's log ends at ${last}, before ${through}: see a place up to a message its history read gave`)
        if (through <= (marks().homes?.seen[home] ?? 0)) return { said: `${home} was already seen up to m${through}` }
        await c.streams.append(MARKS, {}, 'h', { homes: { [home]: through } })
        return { said: `${home} is seen up to m${through}` }
      },
      mute: async ({ home }: { home: string }, c: CallCtx) => {
        const wrong = await placeProblem(home, c)
        if (wrong) return wrong
        if (marks().homes?.muted.includes(home)) return { said: `${home} was already muted` }
        await c.streams.append(MARKS, {}, 'm', { home })
        return { said: `${home} is muted: nothing there is new to the user, and what reaches them there still waits` }
      },
      close: async ({ home, through }: { home: string; through: number }, c: CallCtx) => {
        const wrong = await placeProblem(home, c)
        if (wrong) return wrong
        const last = await lastFact(c)
        if (isError(last)) return last
        if (through > last) return apiError('invalid', `Messaging's log ends at ${last}, before ${through}: close a place up to a message its history read gave`)
        if (through <= (marks().homes?.closed[home] ?? 0)) return { said: `${home} was already closed up to m${through}` }
        await c.streams.append(MARKS, {}, 'c', { home, through })
        return { said: `${home} is closed: it leaves the lists that name it until a message past m${through} is written there` }
      },
      unmute: async ({ home }: { home: string }, c: CallCtx) => {
        if (!marks().homes?.muted.includes(home)) return { said: `${home} wasn't muted` }
        await c.streams.append(MARKS, {}, 'u', { home })
        return { said: `${home} is unmuted` }
      },
      snooze: async ({ worker, for: span, until: at }: { worker: string; for?: string; until?: string }, c: CallCtx) => {
        if (span !== undefined && at !== undefined) return apiError('invalid', 'Give one of --for and --until: how long, or until when')
        const card = workerOn(c.board(), c.card, worker)
        if (!card) return apiError('not_found', `No worker on the board is ${worker}: \`tower agents --all\` lists them`)
        const until = span !== undefined ? Date.now() + forMs(span) : at !== undefined ? new Date(at).getTime() : undefined
        if (until !== undefined && Number.isNaN(until)) return apiError('invalid', `${at} is no time: give one as \`2026-12-30T09:00\``)
        const snoozed = await c.call('tower/marks/snooze', { session: card.id, ...(until !== undefined && { until }) })
        if (isError(snoozed)) return snoozed
        return { said: `${card.callsign} snoozed ${snoozeSaid({ until }, Date.now())}` }
      },
      wake: async ({ worker }: { worker: string }, c: CallCtx) => {
        const card = workerOn(c.board(), c.card, worker)
        if (!card) return apiError('not_found', `No worker on the board is ${worker}: \`tower agents --all\` lists them`)
        const woken = await c.call('tower/marks/wake', { session: card.id })
        if (isError(woken)) return woken
        return { said: `${card.callsign} is awake: what its snooze held back waits on the user again` }
      },
      done: async ({ keys: asked }: { keys: string[] }, c: CallCtx) => {
        const messages = asked.flatMap((key) => mailOf(key) ?? [])
        const keys = asked.filter((key) => mailOf(key) === undefined)
        const inbox = new Map(inboxOf(c.board()).map((i) => [i.key, i]))
        const unknown = keys.filter((key) => !inbox.has(key) && !answerHeld(key, c.card))
        if (unknown.length) return apiError('not_found', `${unknown.join(', ')} ${unknown.length === 1 ? 'is' : 'are'} in no Inbox item: done already, over, or never one; \`tower x inbox list\` lists each item's key`)
        if (messages.length && c.caller.t !== 'user')
          return apiError('refused', `${messages.map((m) => `mail:${m}`).join(', ')} ${messages.length === 1 ? 'is a message' : 'are messages'} to the user: only the user acknowledges their messages, here or with \`tower m ack\` as themself`)
        const offers = keys.filter((key) => inbox.get(key)?.t === 'offer')
        if (offers.length) return apiError('refused', `${offers.join(', ')} ${offers.length === 1 ? 'is an ask' : 'are asks'} of an extension, which leave by their own actions: answer them there`)
        if (messages.length) {
          const acked = await c.call('messaging/ack', { ids: messages })
          if (isError(acked)) return acked
        }
        const answers = keys.flatMap((key) => answerRead(key) ?? [])
        const rest = keys.filter((key) => !answerRead(key))
        const unseen = await seeInCore(c, Object.fromEntries(answers.map((a) => [a.worker, a.turns])))
        if (unseen) return unseen
        const needing = rest.filter((key) => inbox.has(key) && needsYou(inbox.get(key)!))
        if (needing.length) {
          const marked = await c.call('tower/marks/dismiss', { keys: needing })
          if (isError(marked)) return marked
        }
        const news = rest.filter((key) => !needing.includes(key))
        if (news.length) await c.streams.append(MARKS, {}, 'd', { keys: news })
        return { said: [keys.length ? `${plural(keys.length, 'item')} done` : '', messages.length ? `${plural(messages.length, 'message')} acknowledged` : ''].filter(Boolean).join(', ') }
      },
      clear: async ({ workers: seeing = {}, notes: closing = [] }: Partial<Clearing>, c: CallCtx) => {
        const board = c.board()
        const asked: Clearing = { workers: seeing, notes: closing }
        const over = Object.entries(asked.workers).flatMap(([key, turns]) => {
          const card = latestOf(c.card, workerCard(c.card, key))
          return card && turns > card.turns ? [`${card.callsign} has run ${card.turns} turns, fewer than ${turns}`] : []
        })
        if (over.length) return apiError('invalid', `${over.join('; ')}: clear up to the turns the board gave`)
        const finishedKeys = new Set(cardsOf(board).filter((card) => unseenOn(board, card) > 0).map(workerKeyOf))
        const finished = Object.fromEntries(Object.entries(asked.workers).filter(([key]) => finishedKeys.has(key)))
        const { seen, notes } = clearingOf(board, marks(), forgottenOn(board, c, Date.now()), asked)
        const workers = new Set([...Object.keys(seen.workers), ...Object.keys(finished)]).size
        if (!workers && !notes.length) return { said: 'Nothing to clear: what was asked is no news any more' }
        const unseen = await seeInCore(c, finished)
        if (unseen) return unseen
        if (Object.keys(seen.workers).length) await c.streams.append(MARKS, {}, 's', seen)
        if (notes.length) await c.streams.append(MARKS, {}, 'd', { keys: notes })
        return { said: `${plural(workers, 'worker')} seen, ${plural(notes.length, 'review note')} done` }
      },
    },
    reads: {
      list: async (_req: unknown, c: CallCtx) => {
        const board = c.board()
        const mail = await userMail(c)
        const items = withMail(inboxOf(board), isError(mail) ? [] : mail.map((msg) => mailItemOf(msg, latestOf(c.card, workerCard(c.card, msg.author.w)))))
        const empty = isError(mail) ? 'Nothing else waits on the user, and nothing is new to them' : 'The Inbox is empty: nothing waits on the user, and nothing is new to them'
        const lines = [...(items.length ? items.map((i) => lineOf(board, i)) : [empty]), ...snoozedLines(board, Date.now())]
        const unlisted = isError(mail) ? [`The user's messages aren't listed: ${mail.message}`] : []
        return { items, clears: clearingInputOf(board, items.filter((i) => !needsYou(i))), said: [...unlisted, ...lines].join('\n') }
      },
    },
  }
}
export default start
