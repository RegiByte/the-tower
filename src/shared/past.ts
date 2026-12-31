import type { Board, Card, Floor } from '../bridge/board.ts'
import { workerKeyOf } from './crews.ts'
import { type Listener, loop } from './loop.ts'
import { heldHandlers, noReads, type ReadEvent, type Reads, reading, valueOf } from './reads.ts'

/** A floor's past workers: the archive by crew, and the filter over it. */

/** A floor's past workers, the newest first: those the board carries, and its archive as read (`tower.archive`). */
export const pastOf = (f: Floor, archive: Card[]) => [...f.cards.filter((c) => !c.onDuty), ...archive].sort((a, b) => b.startedAt - a.startedAt)

/** A past worker and its crew, the workers under it, drawn after it and each the same way (`pastCrews`). */
export type PastCrew = { card: Card; crew: PastCrew[] }

/**
 * A floor's past workers (`pastOf`) by crew: each worker that reports to none of them heads one, its hires under it and
 * their hires under them, in the order they were hired, as a crew on duty reads. A worker on duty that a past worker
 * reports to, directly or through others on duty, is drawn as their hirer, so a crew stays whole while its lead works:
 * it carries no crew of its own beyond them. A worker's earlier lives, the sessions a resume carried on, follow its
 * latest one and its crew, the newest first. Crews go by the latest start among them, the newest first.
 */
export const pastCrews = (f: Floor, archive: Card[]): PastCrew[] => {
  const past = pastOf(f, archive)
  const byId = new Map(past.map((c) => [c.id, c]))
  const onDuty = new Map(f.cards.filter((c) => c.onDuty).map((c) => [c.id, c]))
  const latest = (c: Card): Card => (c.continuedBy && byId.has(c.continuedBy.id) ? latest(byId.get(c.continuedBy.id)!) : c)
  const heads = past.filter((c) => latest(c) === c)
  const hirersOf = (c: Card): Card[] => {
    const hirer = c.reportsTo === undefined ? undefined : onDuty.get(c.reportsTo)
    return hirer ? [hirer, ...hirersOf(hirer)] : []
  }
  const hirers = [...new Set(heads.flatMap(hirersOf))]
  const drawn = [...heads, ...hirers]
  const shown = new Set(drawn.map((c) => c.id))
  const lives = (c: Card) => past.filter((l) => l !== c && latest(l) === c).map((card) => ({ card, crew: [] }))
  const hired = (c: Card) => Math.min(c.startedAt, ...lives(c).map((l) => l.card.startedAt))
  const withLives = (c: Card): PastCrew[] => [{ card: c, crew: crewUnder(c) }, ...lives(c)]
  const crewUnder = (c: Card): PastCrew[] =>
    drawn
      .filter((h) => h.reportsTo === c.id)
      .sort((a, b) => hired(a) - hired(b))
      .flatMap(withLives)
  const newest = ({ card, crew }: PastCrew): number => Math.max(card.startedAt, ...crew.map(newest))
  return drawn
    .filter((c) => c.reportsTo === undefined || !shown.has(c.reportsTo))
    .map(withLives)
    .sort((a, b) => newest(b[0]) - newest(a[0]))
    .flat()
}

/**
 * The past workers that match `words`, in their crews' order: a worker that doesn't match leaves its place to its crew,
 * so a matching hire is drawn under the nearest worker it reports to, at any depth, that matches too. A hirer on duty
 * stays only over a crew that does.
 */
export const pastMatching = (crews: PastCrew[], words: string[]): PastCrew[] =>
  crews.flatMap(({ card, crew }) => {
    const shown = pastMatching(crew, words)
    return matchesWords(card, words) && (!card.onDuty || shown.length) ? [{ card, crew: shown }] : shown
  })

/** How many past workers crews hold, every depth counted: a hirer on duty is not one. */
export const pastSize = (crews: PastCrew[]): number => crews.reduce((n, { card, crew }) => n + (card.onDuty ? 0 : 1) + pastSize(crew), 0)

/** How many past workers a floor has, its archive's among them, before the archive is read. */
export const pastCount = (f: Floor) => f.cards.filter((c) => !c.onDuty).length + f.archived

/** What a renderer holding a floor's archive watches: the archive moved when this did. */
export const archiveKey = (board: Board, f: Floor) => `${board.archiveAt}/${f.archived}`

/**
 * The floors' archives a viewer reads, as held reads (`Reads` of `/lib/machine.js`): a slot per floor, named by its project, read at the
 * floor's `archiveKey`. A renderer runs them on a loop of its own with `heldHandlers`, reading each with
 * `tower.archive`.
 */
export type ArchiveReads = Reads<Card[]>

/** The read of a floor's archive as `board` stands. @since 1.162 */
export const archiveWant = (board: Board, f: Floor): Extract<ReadEvent<Card[]>, { type: 'want' }> => ({ type: 'want', slot: f.id, key: archiveKey(board, f) })

/** The archives held whose floor's archive moved since they were read, wanted again as `board` stands. @since 1.162 */
export const archivesMoved = (reads: ArchiveReads, board: Board) =>
  board.floors.filter((f) => reads.held[f.id] && reads.held[f.id].key !== archiveKey(board, f)).map((f) => archiveWant(board, f))

/** A worker by id in the archives held, those being read again among them. @since 1.162 */
export const archivedCard = (reads: ArchiveReads, id: string) =>
  Object.values(reads.held)
    .flatMap((h) => valueOf(h) ?? [])
    .find((c) => c.id === id)

/** The latest life of the worker `key` names (`workerKeyOf`) in the archives held. @since 2.128 */
export const archivedWorker = (reads: ArchiveReads, key: string) =>
  Object.values(reads.held)
    .flatMap((h) => valueOf(h) ?? [])
    .filter((c) => workerKeyOf(c) === key)
    .reduce<Card | undefined>((latest, c) => (latest && latest.startedAt >= c.startedAt ? latest : c), undefined)

/** Whether every floor's archive that holds workers was read, or failed to be, as `board` stands. @since 2.128 */
export const archivesSettled = (reads: ArchiveReads, board: Board) =>
  board.floors.filter((f) => f.archived).every((f) => {
    const h = reads.held[f.id]
    return h !== undefined && h.t !== 'reading' && h.key === archiveKey(board, f)
  })

/** What a page reads past workers through: the floor's archive by project (`tower.archive`). */
export type ArchiveSource = { archive(project: string): Promise<Card[]> }

/**
 * A page's reads of the floors' archives, where it finds the workers the board left out, one per source: the page, a
 * worker's hover card and a view of the same page share what was read. Each archive is read again as its floor's
 * `archiveKey` moves, holding its workers until that read lands. Its `draw` and `toast` effects reach whoever
 * subscribed, as `Loop.subscribe` calls them.
 * @since 2.128
 */
export type PastReads = {
  state(): ArchiveReads
  /** Reads `f`'s archive as `board` stands, unless it holds that read or is reading it; one that failed is read again. */
  read(board: Board, f: Floor): void
  /** Reads every floor's archive that holds workers as `board` stands, those that failed again, settling once none is being read. */
  readAll(board: Board): Promise<void>
  /** Wants every floor's archive that holds workers as `board` stands: one held, being read or failed at that key is left as it is. */
  wantAll(board: Board): void
  /** Reads again every archive held whose floor's archive moved since. */
  fresh(board: Board): void
  subscribe(listener: Listener<ReadEvent<Card[]>>): () => void
}

const pastBySource = new WeakMap<object, PastReads>()

/** The object that holds `archive` itself: a client made from another with `Object.create` (a view's) shares its owner's. */
const ownerOf = (source: ArchiveSource): object => (Object.hasOwn(source, 'archive') ? source : ownerOf(Object.getPrototypeOf(source)))

/** The past reads of `source` (`PastReads`), started on first use, shared by every client made from it. @since 2.128 */
export const pastReadsOf = (source: ArchiveSource): PastReads => {
  const owner = ownerOf(source)
  const known = pastBySource.get(owner)
  if (known) return known
  const archives = loop({
    state: noReads<Card[]>(),
    handlers: heldHandlers<Card[]>(),
    execute: {
      read: reading((project) => source.archive(project).catch((err: Error) => Promise.reject(new Error(`The archive of ${project} can't be read: ${err.message}`)))),
      draw: () => {},
      toast: () => {},
    },
  })
  const want = (board: Board, f: Floor) => archives.dispatch(archiveWant(board, f))
  const read = (board: Board, f: Floor) => {
    const wanted = archiveWant(board, f)
    const h = archives.state().held[f.id]
    archives.dispatch(h?.t === 'failed' && h.key === wanted.key ? { ...wanted, type: 'refresh' } : wanted)
  }
  const withArchives = (board: Board) => board.floors.filter((f) => f.archived)
  const past: PastReads = {
    state: archives.state,
    read,
    async readAll(board) {
      for (const f of withArchives(board)) read(board, f)
      await archives.until((r) => archivesSettled(r, board))
    },
    wantAll(board) {
      for (const f of withArchives(board)) want(board, f)
    },
    fresh(board) {
      for (const want of archivesMoved(archives.state(), board)) archives.dispatch(want)
    },
    subscribe: archives.subscribe,
  }
  pastBySource.set(owner, past)
  return past
}

/** A filter's words, lower-cased. */
export const wordsOf = (query: string) => query.toLowerCase().split(/\s+/).filter(Boolean)

/**
 * Whether every word is in a worker's callsign or one of its conversations' prompt and answer, or begins its session
 * id, a conversation's id or one of their `-` parts. Ids hold dates and hex, so a number or a few letters anywhere
 * inside one would match workers by accident.
 */
export const matchesWords = (c: Card, words: string[]) => {
  const text = [c.callsign, ...c.conversations.flatMap((conv) => [conv.prompt, conv.answer])].filter(Boolean).join('\n').toLowerCase()
  const ids = [c.id, ...c.conversations.map((conv) => conv.id)].filter(Boolean).map((id) => id.toLowerCase())
  const startsAnId = (w: string) => ids.some((id) => id.startsWith(w) || id.split('-').some((part) => part.startsWith(w)))
  return words.every((w) => text.includes(w) || startsAnId(w))
}
