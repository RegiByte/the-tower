/**
 * A checkout's review round as the reviews verbs and reads find it: the messages at its home, read from messaging, the
 * generation of work it belongs to, read from the board's branches, and the author's side, read from the cards. Nothing
 * here is stored: each is read again for every call.
 */
import { type Card, type Floor, workerKeyOf } from '/lib/board.js'
import { type ApiError, type CallCtx, isApiError } from '/lib/extension.js'
import { reviewHome } from './client/reviews.ts'
import { authorOf, currentRound, hiredOf, isDiscardNote, opensRound, type Party, type RoundMessage } from './client/rounds.ts'

/** A message at a review home as messaging's history gives it. */
export type HomeMessage = RoundMessage & { root: number; home: string }

/** One of the author's side: a worker that worked in the checkout during the round, and whether it is on duty now. */
export type SideMember = Party & { onDuty: boolean }

/**
 * A checkout's review as it stands: its home; `start`, when its current generation of work began (its branch's
 * creation, epoch ms), when git still says; every round at the home by its root, oldest first; the current round's
 * messages, its author (the worker its root's card names) and the author's side, when there is one.
 */
export type RoundRead = {
  checkout: string
  home: string
  start?: number
  roots: { m: number; at: string; by: string; replies: number; ended?: 'discarded' }[]
  /** How many other threads the home holds: posts no reviews verb opened, which are talk there and no round. */
  talk?: number
  current?: { root: number; author?: string; side: SideMember[]; messages: HomeMessage[] }
}

/** A checkout's review as the `round` read answers it: its rounds, and `file`, whether it still has a thread file from before rounds. */
export type Review = RoundRead & { file: boolean }

const PAGE = 500

/** Every message at `home`, oldest first. */
export const messagesAt = async (read: CallCtx['read'], home: string): Promise<HomeMessage[] | ApiError> => {
  const all: HomeMessage[] = []
  for (let after = 0; ; ) {
    const page = (await read('messaging/history', {}, { home, after: String(after), limit: String(PAGE) })) as { messages: HomeMessage[] } | ApiError
    if (isApiError(page)) return page
    all.push(...page.messages)
    if (page.messages.length < PAGE) return all
    after = page.messages.at(-1)!.n
  }
}

/**
 * When the checkout's current generation of work began: the oldest creation of its branch across its repos, on a
 * worktree or a kept branch; none for `main`, a checkout git holds no branch of, or one whose creation git forgot.
 */
export const generationStart = (floor: Pick<Floor, 'worktrees' | 'branches'>, checkout: string): number | undefined => {
  const repos = [...(floor.worktrees.find((w) => w.name === checkout)?.repos ?? []), ...(floor.branches.find((b) => b.name === checkout)?.repos ?? [])]
  const times = repos.flatMap((r) => ('createdAt' in r && typeof r.createdAt === 'number' ? [r.createdAt] : []))
  return times.length ? Math.min(...times) : undefined
}

/**
 * The author's side of a round: every worker whose card worked in the checkout on the floor since `start`, on duty or
 * gone home since, and `named` (the round's author, and each worker a hire on the round names), each once by worker
 * key, named by its latest card. A reviewer works in a fork of its own name and is never one.
 */
export const sideOf = (cards: Card[], project: string, checkout: string, named: string[], cardOf: (key: string) => Card | undefined): SideMember[] => {
  const byWorker = Map.groupBy(
    cards.filter((c) => c.project === project && c.checkout === checkout),
    workerKeyOf,
  )
  for (const key of named) {
    if (byWorker.has(key)) continue
    const card = cardOf(key)
    if (card) byWorker.set(key, [card])
  }
  return [...byWorker].map(([w, held]) => {
    const latest = held.reduce((a, b) => (b.startedAt > a.startedAt ? b : a))
    return { w, name: latest.callsign, onDuty: held.some((c) => c.onDuty) }
  })
}

/** A round as the read lists it: its root, how many replies it holds, and `ended` when a discard's note closed it. */
const rootLine = (root: HomeMessage, round: HomeMessage[]): RoundRead['roots'][number] => ({
  m: root.n,
  at: root.at,
  by: root.author.name,
  replies: round.length - 1,
  ...(round.some(isDiscardNote) && { ended: 'discarded' as const }),
})

/** The checkout's review as it stands now (`RoundRead`). */
export const roundOf = async (ctx: Pick<CallCtx, 'read' | 'cardsSince' | 'cards'>, floor: Floor, checkout: string): Promise<RoundRead | ApiError> => {
  const home = reviewHome(floor.id, checkout)
  const messages = await messagesAt(ctx.read, home)
  if (isApiError(messages)) return messages
  const start = generationStart(floor, checkout)
  const threads = messages.filter((m) => m.n === m.root)
  const roots = threads.filter(opensRound)
  const talk = threads.length - roots.length
  const root = currentRound(roots, start)
  const read: RoundRead = { checkout, home, ...(start !== undefined && { start }), roots: roots.map((r) => rootLine(r, messages.filter((m) => m.root === r.n))), ...(talk && { talk }) }
  if (!root) return read
  const author = authorOf(root)
  const all = ctx.cards()
  const latestOf = (key: string) => all.filter((c) => workerKeyOf(c) === key && !c.continuedBy).at(-1) ?? all.find((c) => workerKeyOf(c) === key)
  const current = messages.filter((m) => m.root === root.n)
  const named = [...(author === undefined ? [] : [author]), ...current.flatMap((m) => hiredOf(m)?.of ?? [])]
  const side = sideOf(ctx.cardsSince(start ?? 0), floor.id, checkout, named, latestOf)
  return { ...read, current: { root: root.n, ...(author !== undefined && { author }), side, messages: current } }
}
