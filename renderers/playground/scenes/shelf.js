import { fail } from '../checks.js'

/**
 * The shelf view, `tower/shelf`, on a markdown entry, mounted by a view host on a fixture board and an in-memory tower:
 * under 560 px (a phone, or `?bare` at 390) its files are a strip of pills over the document and the document's
 * toolbar leaves out where the column sits; wider, the files are a column beside it.
 */

/** The entry's files and their markdown. */
const FILES = {
  'notes/01-plan.md': '# Lab plan\n\nOne idea a week.\n\n## This week\n\n- Swap the queue for a ring buffer.\n\n## Open questions\n\nDrop or block when full?\n',
  'notes/02-results.md': '# Results\n\nThe ring buffer wins the tail.\n',
}

/** A tower kept in memory, as far as the shelf view reads it: the entry's files, their one version, the store and the look. */
const memoryTower = () => {
  const kept = new Map()
  return {
    get: async (/** @type {string} */ path) => {
      if (path === 'shelf/lab/0') return Object.keys(FILES)
      throw new Error(`the scene serves no ${path}`)
    },
    text: async (/** @type {string} */ path) => FILES[/** @type {keyof typeof FILES} */ (decodeURIComponent(path.replace('shelf/lab/0/', '')))],
    versions: (/** @type {string} */ _read, /** @type {(msg: { t: 'version', modifiedAt: number }) => void} */ fn) => (fn({ t: 'version', modifiedAt: 1 }), () => {}),
    run: async () => {},
    store: { get: async (/** @type {string} */ key) => kept.get(key), set: (/** @type {string} */ key, /** @type {unknown} */ value) => kept.set(key, value), on: () => () => {} },
    prefs: { get: () => ({}), attributes: () => 'data-scheme="light"', on: () => () => {} },
    scheme: () => 'light',
    onScheme: () => () => {},
    onThemes: () => () => {},
    theme: { get: () => ({ screen: undefined, tower: null, drawn: null }), sheet: () => 'data:text/css,' },
  }
}

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'shelf',
  title: 'A shelf entry at a phone’s width',
  about: 'tower/shelf on a markdown entry, 390 px wide: its files as a strip of pills over the document, and the document’s toolbar without the column’s places.',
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
      floors: [{ id: 'lab', name: 'lab', hub: '/lab', cards: [], shelf: [{ label: 'Lab notes', md: 'notes/*.md' }] }],
      keys: {},
      adds: {},
      themes: {},
      offeredThemes: {},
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
      tower: /** @type {any} */ (memoryTower()),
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
    const files = () => /** @type {HTMLElement[]} */ ([...root.querySelectorAll('.shelf-files [data-doc]')])
    const shown = (/** @type {Element} */ el) => el.getClientRects().length > 0
    const width = () => root.getBoundingClientRect().width
    const narrow = () => width() < 560

    return {
      /** The files drawn over the document as one row when narrow, beside it as a column when not; the first one picked. */
      ready: async () => {
        await until(() => files().length === 2 && root.querySelector('.doc-bar'), 'the files and the document')
        const tops = new Set(files().map((b) => Math.round(b.getBoundingClientRect().top))).size
        const list = /** @type {HTMLElement} */ (root.querySelector('.shelf-files')).getBoundingClientRect()
        const docTop = /** @type {HTMLElement} */ (root.querySelector('.shelf-doc')).getBoundingClientRect().top
        const strip = tops === 1 && list.bottom <= docTop + 1
        if (strip !== narrow()) fail(narrow() ? 'narrow, the files should be one row over the document' : 'wide, the files should be a column beside it', { width: width(), tops, listBottom: list.bottom, docTop })
        if (!files()[0].classList.contains('sel')) fail('the first file should be picked', { picked: files().map((b) => b.className) })
        return { width: width(), strip, files: files().map((b) => b.textContent), went }
      },
      /** The document's toolbar holds Copy, and the column's three places only when wide. */
      toolbar: () => {
        const columns = [...root.querySelectorAll('[data-doc-column]')].filter(shown).length
        const copy = [...root.querySelectorAll('[data-doc-copy]')].filter(shown).length
        if (columns !== (narrow() ? 0 : 3) || copy !== 1) fail('the toolbar should show Copy, and the column places only when wide', { width: width(), columns, copy })
        return { width: width(), columns, copy }
      },
    }
  },
}
