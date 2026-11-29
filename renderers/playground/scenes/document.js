import { fail } from '../checks.js'

/**
 * The document view, `tower/document`, mounted outside the tower page as the doc renderer mounts it: a view host on a
 * fixture board and an in-memory tower, its gutter's buttons drawn by the shared region of actions (`actionRegion`,
 * `/lib/layout.js`) with the scene's own kit. The fixture extension offers one command on every section, so each
 * section's row in the gutter holds its button, which runs it on that section.
 */

/** The fixture showing's markdown: a title section with prose, then three sections, one with a subsection. */
const TEXT = `# Field notes

An opening paragraph under the title.

## Tides

The tide came in twice today.

## Lighthouse

The keeper logs every ship.

### Lamp

Lens and lamp, cleaned weekly.

## Harbor

Closing words.
`

/** The regions the doc renderer declares: the section gutter and the passage toolbar. */
const REGIONS = [
  { id: 'section.acts', subject: 'section', holds: ['commands'], overflows: ['wrap'] },
  { id: 'passage.acts', subject: 'passage', holds: ['commands', 'views'], scale: 'row', arity: 'toolbar', overflows: ['wrap'] },
]

/** A tower kept in memory, as far as the document view reads it: the fixture's text, its one version, the store and the look. */
const memoryTower = () => {
  const kept = new Map()
  const heard = new Set()
  return {
    text: async () => TEXT,
    versions: (/** @type {string} */ _read, /** @type {(msg: { t: 'version', modifiedAt: number }) => void} */ fn) => (fn({ t: 'version', modifiedAt: 1 }), () => {}),
    store: {
      get: async (/** @type {string} */ key) => kept.get(key),
      set: (/** @type {string} */ key, /** @type {unknown} */ value) => (kept.set(key, value), heard.forEach((fn) => fn(key))),
      on: (/** @type {(key: string) => void} */ fn) => (heard.add(fn), () => heard.delete(fn)),
    },
    prefs: { get: () => ({}), attributes: () => 'data-scheme="light"', on: () => () => {} },
    scheme: () => 'light',
    onScheme: () => () => {},
    onThemes: () => () => {},
    theme: { get: () => ({ screen: undefined, tower: null, drawn: null }), sheet: () => 'data:text/css,' },
  }
}

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'document',
  title: 'A document outside the page',
  about: 'tower/document mounted by a view host on a fixture showing, as the doc renderer mounts it: its toolbar, contents and frame, and a gutter whose buttons the shared region of actions draws, one per section, each on its own section.',
  size: [900, 560],
  css: `html { overscroll-behavior: none; } body { padding: 0; } #host { height: 560px; display: flex; flex-direction: column; }`,
  html: () => '<div id="host"></div>',
  async wire(doc) {
    await import('/lib-ui/popover.js')
    await import('/lib-ui/toolbar.js')
    const { viewHost } = await import('/lib/view.js')
    const { actionRegion, busOf, viewsOf } = await import('/lib/layout.js')
    const { shownSubject } = await import('/lib/board.js')

    const shown = { kind: 'file', target: '/lab/notes.md', session: 'scene-1', at: 1, title: 'notes.md' }
    const card = { id: 'scene-1', project: 'lab', shown: [shown] }
    const board = /** @type {import('/lib/board.js').Board} */ (/** @type {unknown} */ ({
      floors: [{ id: 'lab', cards: [card] }],
      adds: {},
      themes: {},
      offeredThemes: {},
      extensions: [
        {
          id: 'fixture', provides: 'fixture', version: '1.0.0', title: 'Fixture', bundled: false, state: 'started', problems: [],
          commands: [{ name: 'mark', module: 'mark.js', export: 'mark', words: { label: 'Mark' }, on: ['section'] }],
          verbs: [], reads: [], facts: [], slots: [], subjects: [], views: [], regions: [],
        },
      ],
    }))
    const bus = busOf()
    /** @type {import('/lib/view.js').CommandKit} */
    const kit = {
      toast: () => {},
      notice: () => ({ say() {}, close() {} }),
      confirm: async () => true,
      display: () => {},
      run: async () => false,
      bus,
    }
    const host = viewHost({
      tower: /** @type {any} */ (memoryTower()),
      board: () => board,
      views: () => viewsOf(board),
      layout: () => ({}),
      declared: () => /** @type {any} */ (REGIONS),
      kit: ['region', 'bus', 'display', 'toast', 'notice', 'confirm', 'run'],
      lent: kit,
      fills: { contributions: (el, _id, subject) => actionRegion(el, subject, { board: () => board, entry: () => undefined, holds: ['commands'] }, kit) },
    })
    const view = /** @type {import('/lib/view.js').View} */ (viewsOf(board).find((v) => v.id === 'tower/document'))
    const root = /** @type {HTMLElement} */ (doc.getElementById('host'))
    host.mountView(view, root, shownSubject(/** @type {any} */ (card), /** @type {any} */ (shown)), { scale: undefined, options: {} })

    /** Resolves once `look` answers, failing after two seconds with what `what` says. */
    const until = (/** @type {() => unknown} */ look, /** @type {string} */ what) =>
      new Promise((done, failed) => {
        const at = Date.now()
        const again = () => (look() ? done(look()) : Date.now() - at > 2000 ? failed(new Error(`${what} never came`)) : setTimeout(again, 30))
        again()
      })
    const buttons = () => /** @type {HTMLElement[]} */ ([...root.querySelectorAll('.doc-gutter [data-added]')])

    return {
      /**
       * The document drawn: one Mark in the gutter for each section the bus holds, and contents naming them. Fails
       * unless sections are drawn, so an empty gutter can't pass.
       */
      ready: async () => {
        await until(() => buttons().length, "the gutter's buttons")
        const sections = bus.under('shown:scene-1/1', 'section').length
        const labels = buttons().map((b) => b.textContent)
        if (!sections || labels.length !== sections || labels.some((l) => l !== 'Mark')) fail('each section should have one Mark in the gutter', { sections, labels })
        return { sections, labels }
      },
      /** Each button runs on its own section: the subject a press runs on is the section the bus holds at its row. */
      subjects: () => {
        const keys = buttons().map((b) => JSON.parse(/** @type {string} */ (b.dataset.added)).subject)
        const sections = bus.under('shown:scene-1/1', 'section').map((s) => s.key)
        if (!keys.length || JSON.stringify(keys) !== JSON.stringify(sections)) fail("each button should run on its own section", { keys, sections })
        return keys
      },
    }
  },
}
