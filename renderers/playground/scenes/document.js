import { fail } from '../checks.js'

/**
 * The document view, `tower/document`, mounted outside the tower page as the doc renderer mounts it: a view host on a
 * fixture board and an in-memory tower, each section's menu a toolbar region drawn by the view host with the scene's
 * own kit. The fixture extension offers one command on every section and sub-section, so each heading has a ⋯ whose
 * menu holds its button, which runs it on that section or sub-section: the sections at the `##`s, the sub-sections at
 * the headings below them, one nested in another.
 */

/** The fixture showing's markdown: a title section with prose, then three sections, under them sub-sections, one nested. */
const TEXT = `# Field notes

An opening paragraph under the title.

## Tides

The tide came in twice today.

## Lighthouse

The keeper logs every ship.

### Lamp

Lens and lamp, cleaned weekly.

#### Wick

Trimmed at dusk.

### Fog bell

Rung every half minute in fog.

## Harbor

Closing words.
`

/** The regions the doc renderer declares: each section's menu and the passage toolbar. */
const REGIONS = [
  { id: 'section.acts', subject: 'section', holds: ['commands', 'views'], scale: 'row', arity: 'toolbar', overflows: ['wrap'] },
  { id: 'subsection.acts', subject: 'subsection', holds: ['commands', 'views'], scale: 'row', arity: 'toolbar', overflows: ['wrap'] },
  { id: 'passage.acts', subject: 'passage', holds: ['commands', 'views'], scale: 'row', arity: 'toolbar', overflows: ['wrap'] },
]

/**
 * A tower kept in memory, as far as the document view reads it: the fixture's text, its one version, the store and the look,
 * in the frame's scheme.
 * @param {string} scheme
 * @param {string} [text]
 */
export const memoryTower = (scheme, text = TEXT) => {
  const kept = new Map()
  const heard = new Set()
  return {
    text: async () => text,
    versions: (/** @type {string} */ _read, /** @type {(msg: { t: 'version', modifiedAt: number }) => void} */ fn) => (fn({ t: 'version', modifiedAt: 1 }), () => {}),
    store: {
      get: async (/** @type {string} */ key) => kept.get(key),
      set: (/** @type {string} */ key, /** @type {unknown} */ value) => (kept.set(key, value), heard.forEach((fn) => fn(key))),
      on: (/** @type {(key: string) => void} */ fn) => (heard.add(fn), () => heard.delete(fn)),
    },
    prefs: { get: () => ({}), attributes: () => `data-scheme="${scheme}"`, on: () => () => {} },
    scheme: () => scheme,
    onScheme: () => () => {},
    onThemes: () => () => {},
    theme: { get: () => ({ screen: undefined, tower: null, drawn: null }), sheet: () => 'data:text/css,' },
  }
}

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'document',
  title: 'A document outside the page',
  about: 'tower/document mounted by a view host on a fixture showing, as the doc renderer mounts it: its toolbar, contents and frame, and a ⋯ level with each heading whose menu holds what acts on that section or sub-section.',
  size: [900, 560],
  css: `html { overscroll-behavior: none; } body { padding: 0; } #host { height: 560px; display: flex; flex-direction: column; }`,
  html: () => '<div id="host"></div>',
  async wire(doc) {
    await import('/lib-ui/popover.js')
    await import('/lib-ui/drawer.js')
    await import('/lib-ui/toolbar.js')
    const { viewHost } = await import('/lib/view.js')
    const { actionRegion, busOf, viewsOf } = await import('/lib/layout.js')
    const { shownSubject } = await import('/lib/board.js')
    const { DEFAULT_KEYS } = await import('/lib/keys.js')

    const shown = { kind: 'file', target: '/lab/notes.md', session: 'scene-1', at: 1, title: 'notes.md' }
    const card = { id: 'scene-1', project: 'lab', shown: [shown] }
    const board = /** @type {import('/lib/board.js').Board} */ (/** @type {unknown} */ ({
      floors: [{ id: 'lab', cards: [card] }],
      keys: DEFAULT_KEYS,
      adds: {},
      themes: {},
      offeredThemes: {}, openWith: {},
      extensions: [
        {
          id: 'fixture', provides: 'fixture', version: '1.0.0', title: 'Fixture', bundled: false, state: 'started', problems: [],
          commands: [{ name: 'mark', module: 'mark.js', export: 'mark', words: { label: 'Mark' }, on: ['section', 'subsection'] }],
          verbs: [], reads: [], facts: [], slots: [], subjects: [], views: [], regions: [],
        },
      ],
    }))
    const bus = busOf()
    /** What a press in a section's menu ran, and on which section. @type {{ action: string, subject: string }[]} */
    const ran = []
    /** @type {import('/lib/view.js').CommandKit} */
    const kit = {
      toast: () => {},
      notice: () => ({ say() {}, close() {} }),
      confirm: async () => true,
      display: () => {},
      run: async (/** @type {string} */ action, /** @type {{ key: string } | undefined} */ subject) => (ran.push({ action, subject: subject?.key ?? "" }), true),
      bus,
    }
    const host = viewHost({
      tower: /** @type {any} */ (memoryTower(doc.documentElement.dataset.scheme ?? 'light')),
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
    const mores = () => /** @type {HTMLElement[]} */ ([...root.querySelectorAll('[data-doc-more]:not([hidden])')])
    /** The document's parts on the bus, in the order their ⋯ are drawn: its sections, then its sub-sections. */
    const sections = () => [...bus.under('shown:scene-1/1', 'section'), ...bus.under('shown:scene-1/1', 'subsection')].map((s) => s.key)

    await host.settled()
    return {
      /**
       * The document drawn: a ⋯ for each section and sub-section the bus holds, each placed in the frame's box. Fails
       * unless sections and sub-sections are drawn, so a document with no ⋯ can't pass.
       */
      ready: async () => {
        await until(() => mores().length, "the sections' ⋯")
        const frame = /** @type {HTMLElement} */ (root.querySelector('iframe')).getBoundingClientRect()
        const placed = mores().map((b) => b.getBoundingClientRect()).filter((r) => r.left >= frame.left && r.right <= frame.right)
        if (!bus.under('shown:scene-1/1', 'subsection').length) fail('the headings below the sections should be sub-sections', { parts: sections() })
        if (!sections().length || mores().length !== sections().length) fail('each section and sub-section should have a ⋯', { sections: sections().length, mores: mores().length })
        if (placed.length !== mores().length) fail("each ⋯ should stand inside the frame's box", { placed: placed.length })
        return { sections: sections().length }
      },
      /** What the presses in the sections' menus ran so far, each on its section. */
      ran: () => ran.map((r) => ({ ...r })),
      /** Opens the menu of the section at `i`: its ⋯ pressed. */
      open: (/** @type {number} */ i = 1) => (mores()[i].click(), true),
      /** Presses each part's Mark in its menu, in turn: each runs on its own section or sub-section, and closes its menu. */
      subjects: async () => {
        ran.length = 0
        for (const b of mores()) {
          b.click()
          await until(() => b.getAttribute('aria-expanded') === 'true', 'the menu')
          const act = /** @type {HTMLElement} */ (doc.querySelector('[data-tower-popover="body"] [data-toolbar-act], [data-tower-drawer="body"] [data-toolbar-act]'))
          act.click()
          await until(() => b.getAttribute('aria-expanded') === 'false', 'the menu closing')
        }
        const keys = ran.map((r) => r.subject)
        if (JSON.stringify(keys) !== JSON.stringify(sections())) fail('each Mark should run on its own section or sub-section', { keys, sections: sections() })
        return keys
      },
    }
  },
}
