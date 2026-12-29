/**
 * The board as a summary (`GET /board/summary`): how the system stands, small enough to read in one request from a
 * script, a phone or a worker. Every string a worker's turn writes is clipped, so the size follows the number of cards,
 * never what one of them said.
 */
import { needsCount, waitsOnYouOf } from '../shared/waits.ts'
import type { Board, Card, Floor } from './board.ts'
import type { Served } from '../shared/shelf-page.ts'
import { API_VERSION, SUMMARY_SAYS_CHARS, SUMMARY_TOOL_CHARS, type BoardSummary, type CardSummary, type FloorSummary } from '../shared/api.ts'
import { clipped } from '../shared/format.ts'

const cardSummary = (c: Card): CardSummary => {
  const says = c.says.at(-1)
  return {
    id: c.id,
    callsign: c.callsign,
    status: c.status,
    live: c.live,
    waiting: c.waiting,
    runtime: c.runtime,
    ...(c.model !== undefined && { model: c.model }),
    ...(c.context !== undefined && { context: c.context }),
    ...(c.costUsd !== undefined && { costUsd: c.costUsd }),
    checkout: c.checkout,
    ...(c.tool !== undefined && { tool: clipped(c.tool, SUMMARY_TOOL_CHARS) }),
    ...(says !== undefined && { says: clipped(says, SUMMARY_SAYS_CHARS) }),
  }
}

const floorSummary = (f: Floor): FloorSummary => ({
  id: f.id,
  name: f.name,
  git: f.git,
  ...(f.main && { main: { dirty: f.main.dirty, ahead: f.main.ahead, changed: f.main.changed, unread: f.main.unread?.length ?? 0 } }),
  ...(f.defaultBase !== undefined && { defaultBase: f.defaultBase }),
  worktrees: f.worktrees.length,
  branches: f.branches.length,
  archived: f.archived,
  collections: Object.fromEntries(f.collections.map((c) => [c.id, c.items.length])),
  cards: f.cards.map(cardSummary),
})

/** The summary of `floors`, with the whole board's health and counts. */
export const boardSummary = (board: Board, served: Served, floors: Floor[]): BoardSummary => ({
  v: API_VERSION,
  served,
  hostUp: board.hostUp,
  hostOutdated: board.hostOutdated,
  termsUp: board.termsUp,
  jobsUp: board.jobsUp,
  asks: board.asks.length,
  waiting: board.waiting.length,
  needs: needsCount(waitsOnYouOf(board)),
  finished: waitsOnYouOf(board).finished.length,
  floors: floors.map(floorSummary),
})
