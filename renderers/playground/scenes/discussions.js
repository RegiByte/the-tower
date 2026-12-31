import { fail } from '../checks.js'
import { memoryTower } from './document.js'

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'discussions',
  title: 'Document and image discussions',
  about: 'Open the discussion from the toolbar or a hub document, a worktree copy, a missing file or an attached image. Escape returns to the link. Below, plan.md\'s own discussion shows the document at its top: a glance of it, then Open the document, its unsent notes and Fold.',
  size: [1080, 1260],
  css: '#messages { height: 530px; } #noted { height: 660px; margin-top: 12px; }',
  html: () => '<div id="tools" data-view="comms/discussion"></div><div id="messages" data-view="comms/home"></div><div id="noted" data-view="comms/home"></div>',
  async wire(doc, win) {
    const { mount, toolbar } = await import('/x/comms/home.js')
    const documents = ['plan.md', 'notes.md', 'archive.md'].map((name, i) => ({
      word: '/lab/' + name, home: 'doc:lab/lab/' + name, count: 1, location: [{ t: 'hub' }, { t: 'worktree', owner: 'ORION-12' }, { t: 'gone' }][i],
    }))
    const author = { w: 'user', name: 'You', live: true, onDuty: true }
    const post = { n: 1, root: 1, at: new Date().toISOString(), home: 'channel:1', t: 'post', author, text: 'Read /lab/plan.md, `/lab/notes.md` and /lab/archive.md.', documents }
    const image = { ...post, n: 2, root: 2, text: 'The view from the pier.' }
    const channel = { name: 'harbor', home: post.home }
    const state = { get: async (/** @type {string} */ key) => key === 'view.quote/composer.unsent' ? { [documents[0].home]: 3 } : undefined, set() {}, on: () => () => {} }
    const tower = {
      store: state, messaging() {}, text: async () => '# Harbor plan\n\n## Lighthouse\n\nInspect the lamp weekly.',
      async get(/** @type {string} */ path) {
        const home = new URL(path, 'https://fixture.invalid/').searchParams.get('home')
        const messages = home === channel.home ? [post, image] : home ? [{ ...post, home, text: '<details><summary>1 · Lighthouse · “Inspect the lamp weekly.”</summary>\n\n> Inspect the lamp weekly.\n\n</details>\n\nWhen does the work start?' }] : []
        if (path.startsWith('messaging/documents')) return { documents: Object.fromEntries(documents.map((doc) => [doc.home, doc])) }
        if (path.startsWith('messaging/threads?')) return { threads: [{ root: 1, size: 1 }] }
        if (path.startsWith('messaging/thread')) return { home: post.home, messages: [image], names: {} }
        return { home, messages, names: {}, channels: [channel], last: 0, follows: [], followers: [] }
      },
    }
    const board = { extensions: [], floors: [], collections: [], adds: {}, themes: {}, offeredThemes: {}, openWith: {} }
    const { viewHost } = await import('/lib/view.js')
    const { busOf, viewsOf } = await import('/lib/layout.js')
    const glances = viewHost({
      tower: /** @type {any} */ ({ ...memoryTower(doc.documentElement.dataset.scheme ?? 'light'), ...tower }),
      board: () => /** @type {any} */ (board),
      views: () => viewsOf(/** @type {any} */ (board)),
      layout: () => ({}),
      declared: () => [{ id: 'board.glance', subject: 'board', holds: ['views'], scale: 'glance', arity: 'one' }],
      kit: ['region', 'bus', 'display', 'toast', 'confirm'],
      lent: /** @type {any} */ ({ toast: console.error, display() {}, confirm: async () => true, bus: busOf() }),
      fills: { contributions: () => ({ update() {}, close() {} }) },
    })
    /** The scene's kit draws board.glance as the page does, and no other region. */
    const region = (/** @type {HTMLElement} */ el, /** @type {string} */ id, /** @type {any} */ subject) => (id === 'board.glance' ? glances.region(el, id, subject, {}) : { update() {}, close() {} })
    Object.assign(win, { tower: { archive: async () => [], subscribe: (/** @type {Function} */ fn) => { fn(board); return () => {} } } })
    const ctx = /** @type {import('/lib/view.js').ViewCtx} */ (/** @type {unknown} */ ({
      tower, board, state, kit: { toast: console.error, bus: { publish() {}, clear() {}, at() {} }, region }, subject: { key: 'board' }, args: [post.home],
    }))
    const host = doc.getElementById('messages')
    if (!host) throw new Error('Missing Messages host')
    await mount(host, ctx)
    const tools = doc.getElementById('tools')
    if (!tools) throw new Error('Missing toolbar')
    await toolbar(tools, { ...ctx, subject: { kind: 'document', key: 'document:' + documents[0].home, value: { of: { kind: 'item', key: 'item:lab/plan.md' }, source: documents[0].home, found: {} } } })
    const noted = doc.getElementById('noted')
    if (!noted) throw new Error('Missing document discussion host')
    await mount(noted, { ...ctx, args: [documents[0].home] })
    const row = host.querySelector('[data-row="2"] .text')
    if (!row) throw new Error('Missing image message')
    row.insertAdjacentHTML('beforeend', '<button data-image><img width="120" alt="Harbor" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22600%22 height=%22400%22%3E%3Cpath fill=%22%239cd9ea%22 d=%22M0 0h600v400H0z%22/%3E%3Ccircle cx=%22420%22 cy=%22190%22 r=%2270%22 fill=%22%23ffd879%22/%3E%3Cpath fill=%22%23206882%22 d=%22M0 240h600v160H0z%22/%3E%3C/svg%3E"></button>')
    const block = () => /** @type {HTMLElement} */ (noted.querySelector('.subject'))
    const fold = () => /** @type {HTMLButtonElement} */ (noted.querySelector('[data-fold-subject]'))
    /** Resolves once `look` answers, failing after two seconds with what `what` says. */
    const until = (/** @type {() => unknown} */ look, /** @type {string} */ what) =>
      new Promise((done, failed) => {
        const at = Date.now()
        const again = () => (look() ? done(look()) : Date.now() - at > 2000 ? failed(new Error(`${what} never came`)) : setTimeout(again, 30))
        again()
      })
    await glances.settled()
    return {
      /**
       * plan.md's discussion shows the document at its top: its glance drawn by tower/document, inert, then Open the
       * document, the unsent notes and Fold, expanded on a pane this tall; its thread head keeps no way to plan.md.
       */
      ready: async () => {
        await until(() => /** @type {HTMLIFrameElement | null} */ (noted.querySelector('.subject [data-view="tower/document"] iframe'))?.contentDocument?.querySelector('article h1'), "plan.md's glance")
        const words = [...block().querySelectorAll('.subject-foot > *')].filter((el) => !(/** @type {HTMLElement} */ (el).hidden)).map((el) => el.textContent?.trim())
        if (words.join(' · ') !== 'Open the document · 3 notes on this document are not sent yet · Fold') fail('the foot should say Open the document, the unsent notes and Fold', { words })
        if (fold().getAttribute('aria-expanded') !== 'true') fail('Fold should say the glance is shown on a tall pane', { expanded: fold().getAttribute('aria-expanded') })
        if (!noted.querySelector('.subject .glance [inert]')) fail('the glance should be inert', {})
        return { words }
      },
      /** Presses Fold, then Show: the glance hides and comes back, the button saying which, the focus staying on it. */
      fold: () => {
        fold().focus()
        fold().click()
        const folded = { shut: block().classList.contains('folded'), says: fold().textContent?.trim(), expanded: fold().getAttribute('aria-expanded') }
        fold().click()
        const shown = { shut: block().classList.contains('folded'), says: fold().textContent?.trim(), expanded: fold().getAttribute('aria-expanded') }
        if (!folded.shut || folded.says !== 'Show' || shown.shut || shown.says !== 'Fold' || doc.activeElement !== fold()) fail('Fold should fold and Show bring the glance back, keeping the focus', { folded, shown })
        return { folded, shown }
      },
    }
  },
}
