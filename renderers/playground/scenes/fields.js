import { fail } from '../checks.js'

/**
 * `<tower-fields>` on two workers of a fixture board read from an in-memory tower, its shapes served per capability as
 * `/schema/shapes/<cap>` answers them. Two capabilities, triage and estimate, publish a field each on ODIN-07, triage
 * with its writer and time, estimate's long note with none ("writer unknown"); triage's priority is an open enum whose
 * known value draws by its title. HUGIN-02 has no field, so its element draws nothing. Restarting estimate moves only
 * its fingerprint: the loader refetches estimate's shapes alone.
 */

const ODIN = 'card:s-odin'
const HUGIN = 'card:s-hugin'

/** The shapes each capability serves, as `/schema/shapes/<cap>` gives them. */
const SHAPES = {
  triage: {
    'triage/x.floor.ranks': {
      type: 'object',
      'x-tower-fields': true,
      additionalProperties: {
        type: 'object',
        properties: { priority: { title: 'Priority', anyOf: [{ const: 0, title: 'Urgent' }, { const: 1, title: 'High' }, { const: 2, title: 'Low' }, { type: 'integer' }] } },
      },
    },
  },
  estimate: {
    'estimate/x.board.sizes': {
      type: 'object',
      'x-tower-fields': true,
      additionalProperties: { type: 'object', properties: { hours: { type: 'number', title: 'Estimate (hours)' }, note: { type: 'string', title: 'Note' } } },
    },
  },
}

/** @param {string} estimate */
const boardOf = (estimate) => ({
  floors: [{ id: 'the-tower', cards: [], x: { triage: { ranks: { [ODIN]: { priority: 0, '@': { priority: { writer: 'triage-pro@1.2', at: Date.UTC(2026, 0, 3, 14, 2) } } } } } } }],
  x: { estimate: { sizes: { [ODIN]: { hours: 2.5, note: 'Splits into three pull requests: the shapes at /schema, the keyed fields and their shared reader, then every surface drawing them through one element' } } } },
  extensions: [
    { provides: 'triage', state: 'started', shapesFingerprint: 'tri-1' },
    { provides: 'estimate', state: 'started', shapesFingerprint: estimate },
  ],
})

/** A tower kept in memory, as far as the element reads it: the board, and each shapes read, recorded. */
const memoryTower = () => {
  /** @type {string[]} */
  const read = []
  /** @type {Set<(board: any) => void>} */
  const subscribers = new Set()
  let board = /** @type {any} */ (boardOf('est-1'))
  return {
    read,
    subscribe: (/** @type {(board: any) => void} */ fn) => (subscribers.add(fn), fn(board), () => subscribers.delete(fn)),
    push: (/** @type {any} */ next) => ((board = next), subscribers.forEach((fn) => fn(board))),
    get: async (/** @type {string} */ path) => {
      read.push(path)
      const cap = /** @type {keyof typeof SHAPES} */ (path.slice('schema/shapes/'.length))
      const fingerprint = board.extensions.find((/** @type {any} */ e) => e.provides === cap)?.shapesFingerprint
      return SHAPES[cap] ? { provides: cap, shapesFingerprint: fingerprint, shapes: SHAPES[cap] } : fail(`the element read ${path}`, null)
    },
  }
}

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'fields',
  title: '<tower-fields>',
  about: "Each worker's fields from the extensions that publish them, as `Priority · triage`, with who set each and when. A worker with none shows nothing.",
  size: [420, 260],
  css: `#view { padding: 16px; display: grid; gap: var(--sp-l); }
  #view h2 { margin: 0 0 var(--sp-s); font: 700 var(--fs-m)/1.3 var(--ui); }`,
  html: () => `<div id="view"><section><h2>ODIN-07</h2><tower-fields id="odin" subject="${ODIN}"></tower-fields></section>
<section><h2>HUGIN-02</h2><tower-fields id="hugin" subject="${HUGIN}"></tower-fields></section></div>`,
  async wire(doc, win) {
    const tower = memoryTower()
    Object.assign(win, { tower })
    await import('/lib-ui/fields.js')
    await customElements.whenDefined('tower-fields')
    const el = (/** @type {string} */ id) => /** @type {HTMLElement & { fields: any[] }} */ (doc.getElementById(id))
    const settled = () => new Promise((ok) => setTimeout(ok, 0))
    await settled()
    return {
      /** ODIN-07's element draws each field qualified by its capability, the known value by its title, and its writer or "writer unknown". */
      drawn: () => {
        const rows = [...el('odin').querySelectorAll('dt')].map((dt) => [dt.textContent, /** @type {HTMLElement} */ (dt.nextElementSibling).querySelector('.tf-value')?.textContent, /** @type {HTMLElement} */ (dt.nextElementSibling).querySelector('.tf-by')?.textContent])
        const want = ['Priority · triage', 'Urgent']
        if (rows.length !== 3 || rows[0][0] !== want[0] || rows[0][1] !== want[1] || !rows[0][2]?.startsWith('triage-pro 1.2') || rows[1][2] !== 'writer unknown') fail('ODIN-07 should show three fields', rows)
        return rows
      },
      /** HUGIN-02 has no field: its element takes no room. */
      empty: () => {
        if (el('hugin').getClientRects().length) fail('HUGIN-02 should draw nothing', el('hugin').innerHTML)
        return true
      },
      /** Restarting estimate moves its fingerprint alone: the loader refetches estimate's shapes, not triage's. */
      restart: async () => {
        const before = tower.read.length
        tower.push(boardOf('est-2'))
        await settled()
        const since = tower.read.slice(before)
        if (since.length !== 1 || since[0] !== 'schema/shapes/estimate') fail('only estimate should be refetched', since)
        return since
      },
    }
  },
}
