/** Three independent mounts of tower/card sharing one subject menu. */
const cards = ['ODIN-07', 'HUGIN-02', 'TYR-12'].map((callsign, i) => ({
  id: 'worker-' + i, callsign, project: 'lab', cwd: '/lab', onDuty: true, status: 'working', attention: 'working',
  runtime: 'claude', model: 'claude-opus-4-7', context: 34, enteredAt: 0, startedAt: 0,
  resources: [], conversations: [], shown: [], lineage: [{ id: callsign }], actions: [{ verb: 'drive' }, { verb: 'brief' }],
}))

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'card-head',
  title: 'Worker heads and tabs',
  about: 'A narrow head, a wide one and a crowded tab row. Each ⋯ opens the same menu on its own worker. Choose Brief to switch that worker alone.',
  size: [1180, 550],
  css: '.worker { position: relative; height: 170px; } .worker:not(:nth-child(2)) { width: 390px; } .tab-row { overflow-x: auto; }',
  html: () => cards.map(({ id }) => `<div class="worker" id="${id}"></div>`).join(''),
  async wire(doc) {
    const { viewHost, contributionRegions, contributionsCss, componentsLayer } = await import('/lib/view.js')
    const { viewsOf } = await import('/lib/layout.js')
    const { cardSubject } = await import('/lib/board.js')
    const { subjectMenus } = await import('/lib/palette.js')
    const { SUBJECT_MENU, subjectMenuHtml, tabsHtml } = await import('/lib/elements.js')
    await import('/lib-ui/tabs.js')
    await import('/lib-ui/menu.js')
    const board = /** @type {import('/lib/board.js').Board} */ (/** @type {unknown} */ ({
      floors: [{ id: 'lab', name: 'Lab', hub: '/lab', cards }], keys: {}, adds: Object.fromEntries(cards.map(({ id }) => ['card:' + id, {
        actions: ['Review', 'Export', 'Pin to sidebar'].map((label) => ({ cap: 'lab', verb: 'lab/' + label, words: { label }, call: {} })),
      }])), themes: {}, offeredThemes: {}, extensions: [], runtimes: {},
    }))
    const root = (/** @type {string} */ id) => /** @type {HTMLElement} */ (doc.getElementById(id))
    const tabs = (/** @type {string} */ id) => /** @type {HTMLElement & {readonly value: string}} */ (root(id).querySelector('tower-tabs'))
    const noop = () => {}
    doc.body.insertAdjacentHTML('beforeend', subjectMenuHtml())
    doc.head.append(Object.assign(doc.createElement('style'), { textContent: componentsLayer(contributionsCss) }))
    /** @returns {import('/lib/layout.js').Region[]} */
    const declared = () => [
      { id: 'card.head', subject: 'card', holds: ['verbs'], overflows: ['menu', 'wrap'] },
      { id: 'card.panes', subject: 'card', holds: ['views'], scale: 'pane', arity: 'tabs' },
    ]
    const regions = contributionRegions({
      board: () => board, layout: () => ({}), declared, seenAmong: () => [], markSeen: noop, dismissHtml: () => '',
      pinChecks: () => [], screensOf: () => [], runAddedAt: noop,
    })
    subjectMenus(/** @type {HTMLElement & {items:unknown}} */ (root(SUBJECT_MENU)), {
      board: () => board, opened: () => cards.map(({ id }) => ({ subject: 'card:' + id, view: tabs(id).value })),
      origins: () => ({}), beside: (_, place, menu) => place ? regions.beside(place, menu) : {}, display: noop, file: noop, dir: noop, pick: noop, pin: noop, screen: noop,
      pane: (id, view) => tabs(id).setAttribute('value', view),
    })
    const host = viewHost({
      tower: /** @type {any} */ ({}), board: () => board, views: () => viewsOf(board), layout: () => ({}),
      declared,
      kit: ['region', 'display', 'run', 'toast', 'confirm'], lent: { display: noop, run: async () => false, toast: noop, confirm: async () => false },
      fills: {
        contributions: regions.contributions,
        tabs(el, id, subject) {
          const row = /** @type {HTMLElement} */ (el.querySelector('[data-holds=tabs]'))
          const labels = ['Terminal', 'Brief', 'Changes']
          if (subject.key === 'card:worker-2') labels.push('Reviews', 'Shown', 'Design notes', 'Implementation plan')
          row.innerHTML = tabsHtml(el.dataset.scope + '/' + id, 'Worker tabs', labels.map((label) => ({ label, value: 'tower/' + label.toLowerCase() })), 'tower/terminal')
          return { update: noop, close: () => row.replaceChildren() }
        },
      },
    })
    const view = /** @type {import('/lib/view.js').View} */ (viewsOf(board).find((v) => v.id === 'tower/card'))
    await Promise.all(cards.map((card) => host.mountView(view, root(card.id), cardSubject(/** @type {any} */ (card)), { scale: 'pane', options: {} }).settled()))
    return {
      tucked: () => cards.map(({ id }) => root(id).querySelectorAll('[data-tucked]').length),
      panes: () => cards.map(({ id }) => tabs(id).value),
    }
  },
}
