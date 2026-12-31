import { fail } from '../checks.js'

/**
 * Three independent mounts of tower/card sharing one subject menu. Steps put the panes' tabs in the scroll form and check
 * the fades at the crowded row's edges as it scrolls, grows and is drawn again unchanged.
 */
const cards = ['ODIN-07', 'HUGIN-02', 'TYR-12'].map((callsign, i) => ({
  id: 'worker-' + i, callsign, project: 'lab', cwd: '/lab', onDuty: true, status: 'working', attention: 'working',
  runtime: 'claude', model: 'claude-opus-4-7', context: 34, enteredAt: 0, startedAt: 0,
  resources: [], conversations: [], shown: i === 2 ? ['Plan', 'Design notes', 'Review', 'Report'].map((title, n) => ({
    kind: 'file', session: 'worker-2', title, target: '/lab/' + title + '.md', at: n + 1,
  })) : [], lineage: [{ id: callsign }], actions: [{ verb: 'drive' }, { verb: 'brief' }],
}))

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'card-head',
  title: 'Worker heads and tabs',
  about: 'A narrow head, a wide one and a crowded tab row. What extensions add draws as icons, Review and Export naming one and Pin to sidebar none, so it keeps its label. Each ⋯ opens the same menu on its own worker. Choose Brief to switch that worker alone.',
  size: [1180, 550],
  css: '.worker { position: relative; display: flex; flex-direction: column; height: 170px; } .worker:not(:nth-child(2)) { width: 390px; }',
  html: () => cards.map(({ id }) => `<div class="worker" id="${id}"></div>`).join(''),
  async wire(doc, win) {
    const { viewHost, panelsCss, rendererLayer, tabRegions, tabRegionsCss, contributionRegions, contributionsCss, componentsLayer } = await import('/lib/view.js')
    const { viewsOf } = await import('/lib/layout.js')
    const { cardSubject } = await import('/lib/board.js')
    const { subjectMenus } = await import('/lib/palette.js')
    const { SUBJECT_MENU, subjectMenuHtml } = await import('/lib/elements.js')
    await import('/lib-ui/menu.js')
    const board = /** @type {import('/lib/board.js').Board} */ (/** @type {unknown} */ ({
      floors: [{ id: 'lab', name: 'Lab', hub: '/lab', collections: [], cards }], keys: {}, adds: Object.fromEntries(cards.map(({ id }) => ['card:' + id, {
        actions: ['Review', 'Export', 'Pin to sidebar'].map((label) => ({ cap: 'lab', verb: 'lab/' + label, words: { label }, call: {} })),
      }])), themes: {}, offeredThemes: {}, openWith: {}, runtimes: {},
      extensions: [{ provides: 'lab', commands: [], verbs: [{ name: 'lab/Review', words: { label: 'Review', icon: 'thread' } }, { name: 'lab/Export', words: { label: 'Export', icon: 'export' } }] }],
    }))
    const root = (/** @type {string} */ id) => /** @type {HTMLElement} */ (doc.getElementById(id))
    const noop = () => {}
    doc.body.insertAdjacentHTML('beforeend', subjectMenuHtml())
    doc.head.append(Object.assign(doc.createElement('style'), { textContent: componentsLayer('button { font: inherit; font-weight: 700; color: var(--ink); background: none; border: 1px solid transparent; border-radius: var(--radius-control); cursor: pointer; } button:hover { background: var(--hover); } button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }' + contributionsCss + panelsCss) + rendererLayer(tabRegionsCss) }))
    /** @returns {import('/lib/layout.js').Region[]} */
    const declared = () => [
      { id: 'card.head', subject: 'card', holds: ['verbs'], overflows: ['menu', 'wrap'] },
      { id: 'card.panes', subject: 'card', holds: ['views'], scale: 'pane', arity: 'tabs', overflows: ['menu', 'scroll', 'wrap'] },
    ]
    const regions = contributionRegions({
      board: () => board, layout: () => ({}), declared, seenAmong: () => [], markSeen: noop, dismissHtml: () => '',
      pinChecks: () => [], screensOf: () => [], runAddedAt: noop,
    })
    const tabs = (/** @type {string} */ id) => rows.at(root(id))
    const menu = subjectMenus(/** @type {HTMLElement & {items:unknown}} */ (root(SUBJECT_MENU)), {
      board: () => board, opened: () => cards.flatMap(({ id }) => tabs(id)?.tabs().at ?? []),
      origins: () => ({}), beside: (_, place, menu) => place ? regions.beside(place, menu) : {}, display: noop, file: noop, dir: noop, unkeep: noop, copy: noop, call: noop, pick: noop, pin: noop, screen: noop,
      pane: (id, view) => tabs(id)?.toPane(view),
    })
    const closed = new Set()
    /**
     * The scene draws the tab strip alone. Its panels have no body, terminal or live subscriptions.
     * @type {import('/lib/view.js').TabRegionsDeps['hosting'] extends () => infer H ? H : never}
     */
    const panels = {
      tabWords: () => ({}),
      mountView: (/** @type {import('/lib/view.js').View} */ view, /** @type {HTMLElement} */ el) => ({
        view, el, tab: () => undefined, visible: noop, close: noop, update: noop, options: noop, terminal: () => undefined, show: () => false,
        kept: () => undefined, tallies: () => false, stage: () => /** @type {const} */ ('mounted'), settled: () => Promise.resolve(),
      }),
    }
    /** @type {import('/lib/layout.js').KitMember[]} */
    const kit = ['region', 'display', 'run', 'toast', 'confirm', 'bus', 'terminal']
    /** @type {Record<string, import('/lib/layout.js').LayoutEntry>} */
    let layout = {}
    const common = { board: () => board, views: () => viewsOf(board), layout: () => layout, declared, kit }
    const rows = tabRegions({
      ...common, hosting: () => panels, unshown: () => closed, onPrefs: () => noop, runLine: menu.runLine,
      store: { get: async () => undefined, set: noop, on: () => noop },
    })
    const host = viewHost({
      ...common, tower: /** @type {any} */ ({ onScheme: () => noop, onThemes: () => noop, prefs: { on: () => noop } }),
      lent: { display: noop, run: async () => false, toast: noop, confirm: async () => false },
      fills: { contributions: regions.contributions, tabs: rows.tabs },
    })
    doc.addEventListener('click', (e) => {
      const key = /** @type {HTMLElement} */ (e.target).closest('[data-unshow]')?.getAttribute('data-unshow')
      if (!key) return
      closed.add(key)
      for (const card of cards) tabs(card.id)?.update(cardSubject(/** @type {any} */ (card)))
    })
    /** The page's tower as far as the worker's details read it: the board, whose extensions publish no fields. */
    Object.assign(win, { tower: { subscribe: (/** @type {(board: any) => void} */ fn) => (fn(board), noop), get: async () => fail('the details read shapes, though no extension declares any', null) } })
    const view = /** @type {import('/lib/view.js').View} */ (viewsOf(board).find((v) => v.id === 'tower/card'))
    await Promise.all(cards.map((card) => host.mountView(view, root(card.id), cardSubject(/** @type {any} */ (card)), { scale: 'pane', options: {} }).settled()))
    const drawAll = () => cards.forEach((card) => tabs(card.id)?.update(cardSubject(/** @type {any} */ (card))))
    const scroller = () => /** @type {HTMLElement} */ (root('worker-2').querySelector('.tab-scroll'))
    await host.settled()
    return {
      scrollForm: () => ((layout = { 'card.panes': { overflow: 'scroll' } }), drawAll(), Boolean(scroller())),
      /** The crowded row fades the edges `want` names (`before`, `after`), as its scroll and its tabs have it now. */
      edges: (/** @type {string[]} */ want) => {
        const s = scroller()
        const seen = { before: s.classList.contains('more-before'), after: s.classList.contains('more-after'), left: s.scrollLeft, room: s.scrollWidth - s.clientWidth }
        if (seen.before !== want.includes('before') || seen.after !== want.includes('after')) fail(`the tab row should fade ${want.join(' and ') || 'no edge'}`, seen)
        return seen
      },
      scrollTo: (/** @type {'start' | 'end'} */ at) => ((scroller().scrollLeft = at === 'start' ? 0 : scroller().scrollWidth), true),
      /** A showing added to the crowded worker, or the last taken away, drawn as the board would. */
      grow: () => (cards[2].shown.push({ kind: 'file', session: 'worker-2', title: `More ${cards[2].shown.length}`, target: `/lab/more-${cards[2].shown.length}.md`, at: cards[2].shown.length + 1 }), drawAll(), true),
      shrink: () => (cards[2].shown.pop(), drawAll(), true),
      redraw: () => (drawAll(), true),
      /** The tab before the scroller grown by `px`, as a relabelled pane tab or a wider add beside it would, the strip as wide. */
      widenFixed: (/** @type {number} */ px) => (root('worker-2').querySelector('.tab-set > .pane-tab')?.setAttribute('style', `padding-inline: ${px}px`), true),
      tucked: () => cards.map(({ id }) => root(id).querySelectorAll('[data-tucked]').length),
      panes: () => cards.map(({ id }) => tabs(id)?.tabs().open),
    }
  },
}
