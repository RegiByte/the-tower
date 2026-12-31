import { fail } from '../checks.js'

/**
 * What a worker showed, `tower/shown`, mounted by a view host on a fixture card and an in-memory tower at a phone's
 * width: each target once, newest first, grouped by day with each document's title and first line, or a grid; a press
 * displays the showing. Its image is an SVG, listed as a file: a thumbnail is drawn only of a raster image.
 */

const DAY = Date.UTC(2026, 11, 5, 15)

/** The card's showings, oldest first as the board holds them: the plan shown twice, kept once at its latest. */
const SHOWN = [
  { kind: 'file', target: '/lab/notes/plan.md', at: DAY - 86_400_000, session: 's1' },
  { kind: 'file', target: '/lab/shots/grid-light.svg', at: DAY - 3_600_000, session: 's1' },
  { kind: 'url', target: 'http://127.0.0.1:5173/', title: 'The lab’s page', at: DAY - 1_800_000, session: 's1' },
  { kind: 'file', target: '/lab/notes/plan.md', at: DAY, session: 's1' },
]

/** Each file as `titles/shown/s1` names it. */
const HEADLINES = [
  { id: '/lab/notes/plan.md', title: 'Lab plan', line: 'One idea a week.', modifiedAt: DAY },
  { id: '/lab/shots/grid-light.svg', title: 'grid-light', line: '', modifiedAt: DAY },
]

/** A tower kept in memory, as far as the view reads it: the headlines and the store. */
const memoryTower = () => {
  const kept = new Map()
  return {
    get: async (/** @type {string} */ path) => {
      if (path === 'titles/shown/s1') return HEADLINES
      throw new Error(`the scene serves no ${path}`)
    },
    store: { get: async (/** @type {string} */ key) => kept.get(key), set: (/** @type {string} */ key, /** @type {unknown} */ value) => kept.set(key, value), on: () => () => {} },
  }
}

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'shown',
  title: 'What a worker showed',
  about: 'tower/shown on a card at a phone’s width: each target once, newest first, by day with titles and first lines, or a grid; a press displays the showing.',
  size: [390, 520],
  css: `body { padding: 0; } #host { position: relative; height: 520px; }`,
  html: () => '<div id="host"></div>',
  async wire(doc) {
    const { viewHost } = await import('/lib/view.js')
    const { viewsOf } = await import('/lib/layout.js')
    const { cardSubject } = await import('/lib/board.js')

    const card = { id: 'c1', callsign: 'HOLMES-42', project: 'lab', shown: SHOWN }
    const board = /** @type {import('/lib/board.js').Board} */ (/** @type {unknown} */ ({ floors: [{ id: 'lab', name: 'lab', hub: '/lab', cards: [card] }], keys: {}, adds: {}, themes: {}, offeredThemes: {}, openWith: {}, extensions: [] }))
    /** @type {string[]} */
    const displayed = []
    const kit = { display: (/** @type {import('/lib/board.js').Subject} */ s) => void displayed.push(s.key) }
    const host = viewHost({
      tower: /** @type {any} */ (memoryTower()),
      board: () => board,
      views: () => viewsOf(board),
      layout: () => ({}),
      declared: () => [],
      kit: ['display'],
      lent: /** @type {any} */ (kit),
      fills: /** @type {any} */ ({}),
    })
    const view = /** @type {import('/lib/view.js').View} */ (viewsOf(board).find((v) => v.id === 'tower/shown'))
    const root = /** @type {HTMLElement} */ (doc.getElementById('host'))
    host.mountView(view, root, cardSubject(/** @type {any} */ (card)), { scale: undefined, options: {} })

    const until = (/** @type {() => unknown} */ look, /** @type {string} */ what) =>
      new Promise((done, failed) => {
        const at = Date.now()
        const again = () => (look() ? done(look()) : Date.now() - at > 2000 ? failed(new Error(`${what} never came`)) : setTimeout(again, 30))
        again()
      })
    const items = () => /** @type {HTMLElement[]} */ ([...root.querySelectorAll('.item, .tile')])
    const titles = () => [...root.querySelectorAll('.item b')].map((b) => b.textContent)

    await host.settled()
    return {
      /** Three rows, the plan once at its latest, newest first, with the plan's first line from its headline. */
      ready: async () => {
        await until(() => root.querySelector('.item .line'), 'the rows with their first lines')
        if (titles().join('|') !== 'Lab plan|The lab’s page|grid-light') fail('each target should be listed once, newest first', { titles: titles() })
        return { titles: titles(), days: [...root.querySelectorAll('.day')].map((d) => d.textContent) }
      },
      /** The grid toggle draws a tile each. */
      grid: () => {
        const press = (/** @type {string} */ as) => /** @type {HTMLElement} */ (root.querySelector(`[data-as="${as}"]`)).click()
        press('grid')
        const tiles = root.querySelectorAll('.tile').length
        press('list')
        if (tiles !== 3) fail('the grid should draw a tile per target', { tiles })
        return { tiles }
      },
      /** A press displays the showing it is. */
      open: () => {
        items()[0].click()
        if (displayed.at(-1) !== `shown:c1/${DAY}`) fail('a press should display its showing', { displayed })
        return { displayed }
      },
    }
  },
}
