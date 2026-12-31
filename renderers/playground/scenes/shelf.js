import { fail } from '../checks.js'

/**
 * The shelf view, `tower/shelf`, on a markdown entry, mounted by a view host on a fixture board and an in-memory tower:
 * its files a list to search, by month since their names carry dates. Under 560 px (a phone, or `?bare` at 390) the
 * list and the document take turns, a row opening the document and its back the list, and the document's toolbar
 * leaves out where the column sits; wider, the list is a column beside the document.
 */

/** The entry's files, newest first as `order: "desc"` lists them, and their markdown. */
const FILES = {
  'notes/2026-12-02-results.md': '# Results\n\nThe ring buffer wins the tail.\n',
  'notes/2026-11-28-plan.md': '# Lab plan\n\nOne idea a week.\n\n## This week\n\n- Swap the queue for a ring buffer.\n\n## Open questions\n\nDrop or block when full?\n',
  'notes/2026-11-20-queue.md': '# The queue\n\nIt blocks when full, and the tail grows.\n',
}

/** Each file as `titles/shelf/<project>/<n>` names it. */
const HEADLINES = [
  { id: 'notes/2026-12-02-results.md', title: 'Results', line: 'The ring buffer wins the tail.', modifiedAt: 1 },
  { id: 'notes/2026-11-28-plan.md', title: 'Lab plan', line: 'One idea a week.', modifiedAt: 1 },
  { id: 'notes/2026-11-20-queue.md', title: 'The queue', line: 'It blocks when full, and the tail grows.', modifiedAt: 1 },
]

/**
 * A tower kept in memory, as far as the shelf view reads it: the entry's files, their one version, the store and the look,
 * in the frame's scheme.
 * @param {string} scheme
 */
const memoryTower = (scheme) => {
  const kept = new Map()
  return {
    get: async (/** @type {string} */ path) => {
      if (path === 'titles/shelf/lab/0') return HEADLINES
      throw new Error(`the scene serves no ${path}`)
    },
    text: async (/** @type {string} */ path) => FILES[/** @type {keyof typeof FILES} */ (decodeURIComponent(path.replace('shelf/lab/0/', '')))],
    versions: (/** @type {string} */ _read, /** @type {(msg: { t: 'version', modifiedAt: number }) => void} */ fn) => (fn({ t: 'version', modifiedAt: 1 }), () => {}),
    run: async () => {},
    store: { get: async (/** @type {string} */ key) => kept.get(key), set: (/** @type {string} */ key, /** @type {unknown} */ value) => kept.set(key, value), on: () => () => {} },
    prefs: { get: () => ({}), attributes: () => `data-scheme="${scheme}"`, on: () => () => {} },
    scheme: () => scheme,
    onScheme: () => () => {},
    onThemes: () => () => {},
    theme: { get: () => ({ screen: undefined, tower: null, drawn: null }), sheet: () => 'data:text/css,' },
  }
}

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'shelf',
  title: 'A shelf entry at a phone’s width',
  about: 'tower/shelf on a markdown entry, 390 px wide: its files a list to search, by month, taking turns with the document a row opens, and the document’s toolbar without the column’s places.',
  size: [390, 560],
  css: `html { overscroll-behavior: none; } body { padding: 0; } #host { height: 560px; display: flex; flex-direction: column; }`,
  html: () => '<div id="host"></div>',
  async wire(doc) {
    await import('/lib-ui/popover.js')
    await import('/lib-ui/toolbar.js')
    const { viewHost } = await import('/lib/view.js')
    const { actionRegion, busOf, viewsOf } = await import('/lib/layout.js')
    const { subjectAt } = await import('/lib/board.js')

    const board = /** @type {import('/lib/board.js').Board} */ (/** @type {unknown} */ ({
      floors: [{ id: 'lab', name: 'lab', hub: '/lab', cards: [], shelf: [{ label: 'Lab notes', md: 'notes/*.md', order: 'desc' }] }],
      keys: {},
      adds: {},
      themes: {},
      offeredThemes: {}, openWith: {},
      extensions: [],
    }))
    const bus = busOf()
    /** @type {string[]} */
    const went = []
    /** @type {import('/lib/view.js').CommandKit & Pick<import('/lib/view.js').Kit, 'go' | 'href'>} */
    const kit = ({
      toast: () => {},
      notice: () => ({ say() {}, close() {} }),
      confirm: async () => true,
      display: () => {},
      run: async () => false,
      go: (/** @type {import('/lib/view.js').Location} */ at) => void went.push(String(at.args?.[0])),
      href: () => '#',
      bus,
    })
    const host = viewHost({
      tower: /** @type {any} */ (memoryTower(doc.documentElement.dataset.scheme ?? 'light')),
      board: () => board,
      views: () => viewsOf(board),
      layout: () => ({}),
      declared: () => [],
      kit: ['region', 'bus', 'display', 'toast', 'notice', 'confirm', 'run', 'go', 'href'],
      lent: kit,
      fills: { contributions: (el, _id, subject) => actionRegion(el, subject, { board: () => board, entry: () => undefined, holds: ['commands'] }, kit) },
    })
    const view = /** @type {import('/lib/view.js').View} */ (viewsOf(board).find((v) => v.id === 'tower/shelf'))
    const root = /** @type {HTMLElement} */ (doc.getElementById('host'))
    host.mountView(view, root, /** @type {import('/lib/board.js').Subject} */ (subjectAt(board, 'shelf:lab/0')), { scale: undefined, options: {} })

    /** Resolves once `look` answers, failing after two seconds with what `what` says. */
    const until = (/** @type {() => unknown} */ look, /** @type {string} */ what) =>
      new Promise((done, failed) => {
        const at = Date.now()
        const again = () => (look() ? done(look()) : Date.now() - at > 2000 ? failed(new Error(`${what} never came`)) : setTimeout(again, 30))
        again()
      })
    const rows = () => /** @type {HTMLElement[]} */ ([...root.querySelectorAll('.shelf-files [data-row]')])
    const shown = (/** @type {Element} */ el) => el.getClientRects().length > 0
    const width = () => root.getBoundingClientRect().width
    const narrow = () => width() < 560
    const at = (/** @type {string} */ css) => /** @type {HTMLElement} */ (root.querySelector(css))
    const months = () => [...root.querySelectorAll('.item-month')].map((h) => h.textContent)
    /** Which of the list and the document are on screen. */
    const showing = () => ({ list: shown(at('.shelf-files')), doc: shown(at('.shelf-doc')) })

    await host.settled()
    return {
      /** The files by month, the first picked: a column beside the document when wide, the list alone when narrow. */
      ready: async () => {
        await until(() => rows().length === 3 && root.querySelector('.doc-bar'), 'the files and the document')
        const on = showing()
        if (narrow() ? on.doc || !on.list : !on.doc || !on.list) fail(narrow() ? 'narrow, the list should show alone' : 'wide, the list should sit beside the document', { width: width(), ...on })
        if (months().join('|') !== 'December 2026 1|November 2026 2') fail('the files should group by the month their names carry', { months: months() })
        if (!rows()[0].classList.contains('sel')) fail('the first file should be picked', { picked: rows().map((b) => b.className) })
        return { width: width(), ...on, months: months(), went }
      },
      /** A press on a row opens its file: narrow, the document takes the list's place. */
      open: async (/** @type {number} */ n = 1) => {
        rows()[n].click()
        await until(() => rows()[n]?.classList.contains('sel'), 'the pressed file picked')
        const on = showing()
        if (narrow() && (on.list || !on.doc)) fail('narrow, the document should take the list’s place', on)
        return { ...on, went }
      },
      /** Narrow, the document's back shows the list again. */
      back: () => {
        at('[data-back]').click()
        const on = showing()
        if (narrow() && (!on.list || on.doc)) fail('the back should show the list again', on)
        return on
      },
      /** Typing in the search keeps the rows whose title or first line hold every word. */
      search: (/** @type {string} */ words = 'tail') => {
        const input = /** @type {HTMLInputElement} */ (at('.item-search input'))
        input.value = words
        input.dispatchEvent(new Event('input', { bubbles: true }))
        const titles = rows().map((r) => r.querySelector('.t')?.textContent)
        input.value = ''
        input.dispatchEvent(new Event('input', { bubbles: true }))
        if (titles.join('|') !== 'Results|The queue') fail('a search should keep the rows whose words match', { words, titles })
        return { words, titles }
      },
      /** The document's toolbar holds Copy, and the column's three places only when wide. */
      toolbar: () => {
        const columns = [...root.querySelectorAll('[data-doc-column]')].filter(shown).length
        const copy = [...root.querySelectorAll('[data-doc-copy]')].filter(shown).length
        if (columns !== (narrow() ? 0 : 3) || copy !== (showing().doc ? 1 : 0)) fail('the toolbar should show Copy, and the column places only when wide', { width: width(), columns, copy })
        return { width: width(), columns, copy }
      },
    }
  },
}
