import { fail } from '../checks.js'

/**
 * `<tower-rail>` on a fixture board and an in-memory tower: the host (`page`, declaring `board.rail`) with Floors, one
 * surface an extension offers at `side` scale, the longest label the rail draws ("Extensions", with a count past 99) and
 * two renderers, one of them made for a phone and left out; Floors, the first entry, carries a loud tally, whose ring
 * crosses the top of the scrolling entries. Its steps read the entries and the one open as the hash moves, press the
 * open entry again for `reselect`, keep a place, and name each label cut short.
 */

const SURFACE = { module: 'desk.js', export: 'side', on: ['board'], scales: ['side'], optsInto: ['board.rail'], words: { label: 'Messages', hint: 'rooms and what waits on you', icon: 'thread' } }
const SHELF = { module: 'shelf.js', export: 'side', on: ['board'], scales: ['side'], optsInto: ['board.rail'], words: { label: 'Extensions', hint: 'what to install, update or review', icon: 'extensions' } }
const HOME = { module: 'desk.js', export: 'home', on: ['board'], scales: ['pane'], words: { label: 'Room', hint: 'one room' } }

const BOARD = { floors: [], waiting: [], finished: [], dismissed: [], asks: [], limits: [], keys: {}, adds: {}, themes: {}, offeredThemes: {}, openWith: {}, extensions: [{ id: 'desk', provides: 'desk', state: 'started', commands: [], views: [{ id: 'desk/side', ...SURFACE }, { id: 'desk/home', ...HOME }] }, { id: 'shelf', provides: 'shelf', state: 'started', commands: [], views: [{ id: 'shelf/side', ...SHELF }] }] }

const PAGE = {
  name: 'page',
  root: '/r/page',
  entry: 'index.html',
  available: true,
  settings: {},
  configLayout: {},
  kit: ['display', 'go'],
  regions: [
    { id: 'board.main', subject: 'board', holds: ['views'], scale: 'pane', arity: 'one' },
    { id: 'board.rail', subject: 'board', holds: ['views'], scale: 'side', arity: 'all', optIn: true },
  ],
}
const RENDERERS = [
  PAGE,
  { name: 'week', root: '/r/week', entry: 'index.html', available: true, settings: {}, configLayout: {}, title: 'The Week' },
  { name: 'tower3d', root: '/r/tower3d', entry: 'index.html', available: true, settings: {}, configLayout: {}, title: 'Tower 3D' },
  { name: 'phone', root: '/r/phone', entry: 'index.html', available: true, settings: {}, configLayout: {}, madeFor: 'phone' },
]

/** A tower kept in memory, as far as the rail reads it: the board, the renderers and the store. */
const memoryTower = () => {
  /** @type {Map<string, unknown>} */
  const stored = new Map()
  /** @type {Set<(key: string) => void>} */
  const watchers = new Set()
  return {
    framed: false,
    stored,
    subscribe: (/** @type {(board: unknown) => void} */ fn) => (fn(BOARD), () => {}),
    get: async (/** @type {string} */ path) => (path === 'renderers' ? { default: 'page', renderers: RENDERERS } : fail('the rail read', path)),
    store: {
      get: async (/** @type {string} */ key) => stored.get(key),
      set: (/** @type {string} */ key, /** @type {unknown} */ value) => (stored.set(key, value), watchers.forEach((fn) => fn(key))),
      on: (/** @type {(key: string) => void} */ fn) => (watchers.add(fn), () => watchers.delete(fn)),
    },
  }
}

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'rail',
  title: '<tower-rail>',
  about: 'The rail: Floors, two surfaces and the renderers listed, each its mark and label whole, Floors with a tally and Extensions with one past 99, the one the location names filled; pressed again, it fires reselect.',
  size: [120, 480],
  css: `#view { height: 440px; display: flex; } #view tower-rail { border-right: 1px solid var(--line); }`,
  html: () => '<div id="view"></div>',
  async wire(doc, win) {
    const tower = memoryTower()
    Object.assign(win, { tower })
    await import('/lib-ui/rail.js')
    const root = /** @type {HTMLElement} */ (doc.getElementById('view'))
    root.innerHTML = '<tower-rail label="the rail"></tower-rail>'
    const rail = /** @type {import('/lib-ui/rail.js').TowerRailElement} */ (root.querySelector('tower-rail'))
    /** @type {string[]} */
    const reselected = []
    rail.addEventListener('reselect', (e) => reselected.push(/** @type {CustomEvent<{ id: string }>} */ (e).detail.id))
    const settled = () => new Promise((resolve) => setTimeout(resolve, 50))
    rail.tell('floors', { text: '2', tone: 'unseen' })
    rail.tell('shelf/side', { text: '120', tone: 'unseen' })
    await settled()
    const links = () => /** @type {HTMLAnchorElement[]} */ ([...rail.querySelectorAll('[data-rail-entry]')])
    const open = () => links().find((a) => a.getAttribute('aria-current') === 'page')?.dataset.railEntry

    return {
      entries: () => links().map((a) => `${a.dataset.railEntry} ${a.getAttribute('href')}`),
      open,
      go: async (/** @type {string} */ hash) => ((win.location.hash = hash), await settled(), open()),
      press: (/** @type {string} */ id) => (links().find((a) => a.dataset.railEntry === id)?.click(), reselected.slice()),
      places: () => tower.stored.get('rail.places.page'),
      tallies: () => [...rail.querySelectorAll('.rail-tally')].map((b) => b.textContent),
      cut: () => [...rail.querySelectorAll('.rail-label')].filter((l) => l.scrollWidth > l.clientWidth).map((l) => l.textContent),
    }
  },
}
