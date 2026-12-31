import { fail } from '../checks.js'

/**
 * A region inside html drawn again and again (`viewHost`'s `slots`): a list of workers morphed on each draw, a region on
 * each worker under its name, `tower/shown` mounted in it on a fixture card. A draw leaves each view the one it was, a
 * worker gone from the list closes its view, and a view the layout hides leaves no slot.
 */

const AT = Date.UTC(2026, 11, 5, 15)

const cardOf = (/** @type {string} */ id, /** @type {string} */ callsign, /** @type {string} */ title) => ({
  id, callsign, project: 'lab', shown: [{ kind: 'url', target: `http://127.0.0.1:5173/${id}`, title, at: AT, session: id }],
})

const CARDS = [cardOf('c1', 'HOLMES-42', 'The lab’s page'), cardOf('c2', 'MARPLE-17', 'The garden’s page')]

/** @type {import('/lib/layout.js').Region} */
const FOOT = { id: 'card.foot', subject: 'card', holds: ['views'], scale: 'pane', arity: 'all' }

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'slots',
  title: 'A region in html drawn again',
  about: 'viewHost’s slots: a list morphed on every draw, a view mounted under each worker. The views stay the ones they were, and close with the worker or when the layout hides them.',
  size: [390, 520],
  css: `body { padding: var(--sp-l); } h3 { display: flex; justify-content: space-between; font-size: var(--fs-s); } section { margin-bottom: var(--sp-xl); } [data-slot-of] { position: relative; height: 170px; overflow: hidden; }`,
  html: () => '<div id="list"></div>',
  async wire(doc) {
    const { viewHost, morphPanel } = await import('/lib/view.js')
    const { viewsOf } = await import('/lib/layout.js')
    const { cardSubject } = await import('/lib/board.js')

    const board = /** @type {import('/lib/board.js').Board} */ (/** @type {unknown} */ ({ floors: [{ id: 'lab', name: 'lab', hub: '/lab', cards: CARDS }], keys: {}, adds: {}, themes: {}, offeredThemes: {}, openWith: {}, extensions: [] }))
    let cards = CARDS
    let draws = 0
    /** @type {import('/lib/layout.js').Layout} */
    const hidden = { 'card.foot': { hidden: viewsOf(board).filter((v) => v.id !== 'tower/shown').map((v) => v.id) } }
    let layout = hidden
    const host = viewHost({
      tower: /** @type {any} */ ({ get: async () => [], store: { get: async () => undefined, set: () => {}, on: () => () => {} } }),
      board: () => board,
      views: () => viewsOf(board),
      layout: () => layout,
      declared: () => [FOOT],
      kit: ['display'],
      lent: /** @type {any} */ ({ display: () => {} }),
      fills: /** @type {any} */ ({}),
    })
    const feet = host.slots('card.foot')
    const list = /** @type {HTMLElement} */ (doc.getElementById('list'))

    const draw = () => {
      draws++
      const subjects = cards.map((c) => cardSubject(/** @type {any} */ (c)))
      morphPanel(list, subjects.map((s, i) => `<section id="${cards[i].id}"><h3>${cards[i].callsign} <small>drawn ${draws}×</small></h3>${feet.slotHtml(s)}</section>`).join(''))
      feet.place(list, subjects)
    }
    const mounted = () => /** @type {HTMLElement[]} */ ([...list.querySelectorAll('[data-view="tower/shown"]')])
    const until = (/** @type {() => unknown} */ look, /** @type {string} */ what) =>
      new Promise((done, failed) => {
        const at = Date.now()
        const again = () => (look() ? done(look()) : Date.now() - at > 2000 ? failed(new Error(`${what} never came`)) : setTimeout(again, 30))
        again()
      })
    draw()

    await host.settled()
    return {
      /** A view under each worker, each on its own. */
      ready: async () => {
        await until(() => mounted().length === cards.length && mounted().every((v) => v.querySelector('.item')), 'a view under each worker')
        return { views: mounted().map((v) => v.querySelector('.item b')?.textContent) }
      },
      /** Twenty draws, and the views are the same elements of the same mounts. */
      redraw: () => {
        const was = mounted().map((el) => [el, el.dataset.scope, el.querySelector('.item')])
        for (let i = 0; i < 20; i++) draw()
        const kept = mounted().every((el, i) => el === was[i][0] && el.dataset.scope === was[i][1] && el.querySelector('.item') === was[i][2])
        if (!kept || mounted().length !== was.length) fail('a draw should leave each view the one it was', { draws, views: mounted().length })
        return { draws }
      },
      /** A worker gone from the list takes its view along, the other's kept; then it is back, mounted afresh. */
      leave: () => {
        const [first] = mounted()
        cards = CARDS.slice(0, 1)
        draw()
        const left = mounted()
        cards = CARDS
        draw()
        if (left.length !== 1 || left[0] !== first || mounted()[0] !== first || mounted().length !== 2) fail('only the gone worker’s view should close', { left: left.length, back: mounted().length })
        return { left: left.length }
      },
      /** A view the layout hides leaves no slot in the html; shown again, it is mounted again. */
      hide: () => {
        layout = { 'card.foot': { hidden: viewsOf(board).map((v) => v.id) } }
        draw()
        const slots = list.querySelectorAll('[data-slot-of]').length
        layout = hidden
        draw()
        if (slots || mounted().length !== 2) fail('a region offering nothing should leave no slot', { slots, back: mounted().length })
        return { slots }
      },
    }
  },
}
