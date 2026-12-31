import { fail } from '../checks.js'

/**
 * A region holding one view, given an element that already holds what its view drew there: its fallback. A block's
 * source in a row nothing is offered in; a worker's page in a pane where `tower/shown` is offered, set aside while that
 * view is mounted and back when the layout hides it; and a row given an empty element, hidden.
 */

const AT = Date.UTC(2026, 11, 5, 15)

const CARD = { id: 'c1', callsign: 'HOLMES-42', project: 'lab', shown: [{ kind: 'url', target: 'http://127.0.0.1:5173/c1', title: 'The lab’s page', at: AT, session: 'c1' }] }

/** A block of a document, a kind no view is on. */
const BLOCK = { kind: 'lab.block', key: 'lab.block:plan.md#2', project: 'lab', value: { lang: 'mermaid', body: 'graph LR; tide --> harbor' } }

/** @type {import('/lib/layout.js').Region[]} */
const REGIONS = [
  { id: 'lab.block', subject: 'lab.block', holds: ['views'], scale: 'row', arity: 'one' },
  { id: 'card.foot', subject: 'card', holds: ['views'], scale: 'pane', arity: 'one' },
]

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'fallback',
  title: 'A region’s fallback',
  about: 'What a view drew in a region’s element before asking for it is that region’s fallback: drawn while no view is offered, at any scale, set aside whole while one is, back when it goes and as the region closes. An empty row is hidden.',
  size: [420, 480],
  css: `body { padding: var(--sp-l); } section { margin-bottom: var(--sp-l); } h3 { font-size: var(--fs-s); margin: 0 0 var(--sp-xs); }
    .place { position: relative; border: 1px dashed var(--line); border-radius: var(--radius-card); padding: var(--sp-s); }
    .pane { height: 150px; overflow: hidden; } pre { margin: 0; font-size: var(--fs-s); }`,
  html: () => `<section><h3>A block, nothing offered</h3><div class="place" id="block"><pre>${BLOCK.value.body}</pre><code>tide</code> <em>harbor</em></div></section>
    <section><h3>A block, no fallback</h3><div class="place" id="bare-row"></div></section>
    <section><h3>A worker’s page, its view offered</h3><div class="place pane" id="page"><p id="own">The page’s address, drawn by the host.</p></div></section>`,
  async wire(doc) {
    const { viewHost } = await import('/lib/view.js')
    const { viewsOf } = await import('/lib/layout.js')
    const { cardSubject } = await import('/lib/board.js')

    const board = /** @type {import('/lib/board.js').Board} */ (/** @type {unknown} */ ({ floors: [{ id: 'lab', name: 'lab', hub: '/lab', cards: [CARD], collections: [] }], keys: {}, adds: {}, themes: {}, offeredThemes: {}, extensions: [] }))
    const others = viewsOf(board).filter((v) => v.id !== 'tower/shown').map((v) => v.id)
    /** @type {import('/lib/layout.js').Layout} */
    const offered = { 'card.foot': { hidden: others } }
    let layout = offered
    const host = viewHost({
      tower: /** @type {any} */ ({ get: async () => [], store: { get: async () => undefined, set: () => {}, on: () => () => {} } }),
      board: () => board,
      views: () => viewsOf(board),
      layout: () => layout,
      declared: () => REGIONS,
      kit: ['display'],
      lent: /** @type {any} */ ({ display: () => {} }),
      fills: /** @type {any} */ ({}),
    })
    const el = (/** @type {string} */ id) => /** @type {HTMLElement} */ (doc.getElementById(id))
    const card = cardSubject(/** @type {any} */ (CARD))
    const own = el('own')
    /** Every change to the block's children and text from before it asks for its region: none while nothing is offered. */
    let touched = 0
    new MutationObserver((records) => (touched += records.length)).observe(el('block'), { childList: true, subtree: true, characterData: true })
    const block = host.region(el('block'), 'lab.block', /** @type {any} */ (BLOCK), {})
    host.region(el('bare-row'), 'lab.block', /** @type {any} */ (BLOCK), {})
    const page = host.region(el('page'), 'card.foot', card, {})

    const mounted = () => el('page').querySelector('[data-view="tower/shown"]')
    const until = (/** @type {() => unknown} */ look, /** @type {string} */ what) =>
      new Promise((done, failed) => {
        const at = Date.now()
        const again = () => (look() ? done(look()) : Date.now() - at > 2000 ? failed(new Error(`${what} never came`)) : setTimeout(again, 30))
        again()
      })

    await host.settled()
    return {
      /** The block's source shown in its row, the empty row hidden, the view drawn over the page's own words. */
      ready: async () => {
        await until(() => mounted()?.querySelector('.item'), 'tower/shown in the page’s pane')
        const row = el('block')
        if (row.hidden || !row.querySelector('pre')) fail('a row with a fallback should draw it', { hidden: row.hidden })
        const words = row.textContent?.slice(BLOCK.value.body.length)
        if (touched || words !== 'tide harbor') fail('a fallback nothing replaces should be left as drawn', { touched, words })
        if (!el('bare-row').hidden) fail('an empty row nothing is offered in should be hidden', { text: el('bare-row').textContent })
        if (own.isConnected) fail('a view offered should be drawn over the fallback', { view: Boolean(mounted()) })
        return { block: row.textContent?.trim() }
      },
      /** The layout hides the view: the page's own words come back, the same node. Shown again, the view is mounted again. */
      hide: async () => {
        layout = { 'card.foot': { hidden: [...others, 'tower/shown'] } }
        page.update(card)
        const back = own.parentElement === el('page') && !mounted()
        layout = offered
        page.update(card)
        await until(() => mounted()?.querySelector('.item'), 'tower/shown mounted again')
        if (!back || own.isConnected) fail('the fallback should come back while no view is offered, and step aside once one is', { back })
        return { back }
      },
      /** Closing a region leaves its element the fallback. */
      close: () => {
        page.close()
        block.close()
        const left = own.parentElement === el('page') && el('block').querySelector('pre') !== null && el('block').textContent?.endsWith('tide harbor') && !touched
        if (!left || mounted()) fail('a closed region should leave its fallback', { left })
        return { left }
      },
    }
  },
}
