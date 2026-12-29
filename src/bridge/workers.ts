import type { Board, Card, Floor, FloorCollection } from './board.ts'
import { linesOf } from '../shared/adds.ts'
import { crewTree, hiresBy } from '../shared/crews.ts'
import { headOf } from '../shared/head.ts'

const identity = ({ id, callsign, project, runtime, peer, context, hiredBy, crew, cwd }: Card) =>
  ({ id, callsign, project, runtime, peer, context, hiredBy, crew, cwd })

/** A worker as the directory lists it, with its head (`headOf`). */
const member = (board: Board) => (card: Card) => ({
  ...identity(card),
  head: headOf(board, card),
  enteredAt: card.enteredAt,
  live: card.live,
  model: card.model,
  status: card.status,
  stranded: card.stranded,
  letGoAt: card.letGoAt,
  cutOff: card.cutOff,
  unresumable: card.unresumable,
  waitsOn: card.waitsOn,
  stuck: card.stuck,
  leaving: card.leaving,
  broken: card.broken,
  startFailure: card.startFailure,
  eventsLost: card.eventsLost,
  failure: card.failure,
  blocked: card.blocked,
  tool: card.tool,
  asks: card.asks,
  compacting: card.compacting,
  conversations: card.conversations.slice(-1).map(({ prompt, answer }) => ({ prompt, answer })),
})

/** Each hire on another floor follows its hirer as a link to its own crew. */
const crewRows = (floor: Floor, hires: (card: Card) => Card[], listed: (card: Card) => ReturnType<ReturnType<typeof member>>) =>
  crewTree(floor.cards).flatMap(({ card, depth }) => [
    { card: listed(card), depth, away: false },
    ...hires(card).filter((h) => h.project !== floor.id).map((h) => ({ card: listed(h), depth: depth + 1, away: true })),
  ])

export const workerDirectory = (board: Board) => {
  const hires = hiresBy(board.floors.flatMap((f) => f.cards))
  return {
    runtimes: board.runtimes,
    floors: board.floors.map((floor) => ({
      id: floor.id,
      name: floor.name,
      // An off-duty session still belongs to its floor even when no crew shows it.
      sessions: floor.cards.map((card) => card.id),
      onDuty: floor.cards.filter((card) => card.onDuty).length,
      rows: crewRows(floor, hires, member(board)),
    })),
  }
}

const collection = ({ id, label, description }: FloorCollection): Pick<FloorCollection, 'id' | 'label' | 'description'> => ({ id, label, description })

export function workerContext(board: Board, session: string) {
  for (const floor of board.floors) {
    const card = floor.cards.find((c) => c.id === session)
    if (!card) continue
    const worktree = card.worktree
    const checkout = worktree && floor.worktrees.find((w) => w.name === worktree.name)
    return {
      card: { ...identity(card), head: headOf(board, card), exempt: card.exempt, worktree },
      runtime: board.runtimes[card.runtime],
      lines: linesOf(board, session),
      paths: checkout?.repos.map((r) => r.path) ?? [],
      floor: { id: floor.id, name: floor.name, hub: floor.hub, repos: floor.repos, shelf: floor.shelf, collections: floor.collections.map(collection) },
      collections: board.collections.map(collection),
      guidance: board.extensions.flatMap((e) => e.state === 'started' && e.guidance && !e.off?.includes(floor.id) ? [{ provides: e.provides, brief: e.guidance.brief }] : []),
      config: board.config,
    }
  }
  return undefined
}

export type WorkerDirectory = ReturnType<typeof workerDirectory>
export type WorkerContext = NonNullable<ReturnType<typeof workerContext>>
