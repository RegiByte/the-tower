import { archivedCard, pastReadsOf } from '/lib/cards.js'
import { toast } from './kit.js'

/**
 * @import { Board, Card } from '/lib/board.js'
 * @import { ReadEffect } from '/lib/machine.js'
 */

/**
 * @typedef {{
 *   cards: () => Card[],
 *   board: () => Board,
 *   render: () => void,
 * }} ArchiveDeps
 */

/**
 * The archives this page has read, where a card the board left out is found: a worker opened from a link, the history
 * or a view, after its floor's archive is read. They are the page's past reads (`pastReadsOf`), which the worker card
 * and the views on the page read through too.
 * @param {ArchiveDeps} deps
 */
export function archive(deps) {
  const { cards, board, render } = deps
  const past = pastReadsOf(tower)

  /** A card by id: on the board, else in an archive this page has read. @param {string | undefined} id */
  const findCard = (id) => cards().find((c) => c.id === id) ?? (id === undefined ? undefined : (archivedCard(past.state(), id) ?? held.get(id)))

  /** The past workers a view handed the page whole, read from an archive of its own: subjects the page holds. @type {Map<string, Card>} */
  const held = new Map()

  /** A past worker a view handed the page, held as a read. @param {Card} c */
  const hold = (c) => void held.set(c.id, c)

  /**
   * Every read that lands is drawn, and every read that fails is said: the machine says one over cards read, and the
   * read itself one with nothing read before.
   */
  past.subscribe((e, effects) => {
    for (const f of /** @type {readonly ReadEffect[]} */ (effects)) {
      if (f.type === 'draw') render()
      if (f.type === 'toast') toast(f.message)
    }
    if (e.type !== 'failed') return
    const h = past.state().held[e.slot]
    if (h?.t === 'failed' && h.n === e.n && !h.last) toast(h.message)
  })

  /** Reads again every archive held whose floor's archive moved since. */
  const freshArchives = () => past.fresh(board())

  /** A card by id, reading every floor's archive on a miss: for an id the board may have left out. @param {string} id */
  async function lookUp(id) {
    if (!findCard(id)) await past.readAll(board())
    return findCard(id)
  }

  return { findCard, freshArchives, lookUp, hold }
}
