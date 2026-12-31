import { fail } from '../checks.js'
import { memoryTower } from './document.js'

/** The markdown a document's glance draws the top of: longer than its block, so it is cut and faded. */
const MARKDOWN = `# Harbor plan

The harbor's work for the season, one section per part of it.

## Lighthouse

Inspect the lamp weekly. Clean the lens after every storm, and log what was done in the keeper's book.

## Moorings

Check every chain at low tide. Replace a shackle that shows rust past a third of its thickness.

## Fog bell

Ring every half minute in fog.
`

/** The text a text file's glance draws the top of, as written. */
const TEXT = Array.from({ length: 24 }, (_, i) => `${String(i + 1).padStart(2, '0')}  tide ${i % 2 ? 'low ' : 'high'}  ${6 + (i % 12)}:${i % 2 ? '40' : '10'}`).join('\n')

/**
 * A document by its discussion home, read where the playground serves `read`.
 * @param {string} name @param {string} type @param {string} read
 */
const doc = (name, type, read) => ({ kind: 'doc', key: `doc:lab/lab/${name}`, project: 'lab', value: { project: 'lab', repo: 'lab', path: name, text: read, type } })

/** The documents the scene glances at, one of each kind a discussion is about. */
const DOCS = [
  doc('plan.md', 'text/markdown', 'fixture/plan.md'),
  doc('report.html', 'text/html', 'r/playground/fixtures/harbor.html'),
  doc('harbor.svg', 'image/svg+xml', 'r/playground/fixtures/harbor.svg'),
  doc('tides.txt', 'text/plain', 'fixture/tides.txt'),
  doc('harbor.mp4', 'video/mp4', 'r/playground/fixtures/harbor.mp4'),
]

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'glance',
  title: 'A glance of a document',
  about: 'The views by type at glance scale, in a board.glance region: the top of a markdown document faded at the cut, a page framed with a hard edge, an image fitted whole, text as written, cut at the edge, and a video’s first frame, still. Nothing in a glance takes a press or the focus.',
  size: [900, 760],
  css: `body { padding: 0; } #glances { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; padding: 12px; } .glance { height: 220px; border: 1px solid var(--line); border-radius: var(--radius-card); overflow: hidden; } .glance > .view-root { height: 100%; }`,
  html: () => `<div id="glances">${DOCS.map((d) => `<div class="glance" data-glance="${d.value.path}"></div>`).join('')}</div>`,
  async wire(doc) {
    const { viewHost } = await import('/lib/view.js')
    const { busOf, viewsOf } = await import('/lib/layout.js')
    const { DEFAULT_KEYS } = await import('/lib/keys.js')
    const board = /** @type {import('/lib/board.js').Board} */ (/** @type {unknown} */ ({ floors: [], keys: DEFAULT_KEYS, adds: {}, themes: {}, offeredThemes: {}, openWith: {}, extensions: [] }))
    const memory = memoryTower(doc.documentElement.dataset.scheme ?? 'light')
    const tower = { ...memory, text: async (/** @type {string} */ read) => (read === 'fixture/plan.md' ? MARKDOWN : read === 'fixture/tides.txt' ? TEXT : fail('the glance read something the scene serves no text for', { read })) }
    const kit = { toast: () => {}, notice: () => ({ say() {}, close() {} }), confirm: async () => true, display: () => {}, run: async () => true, bus: busOf() }
    const host = viewHost({
      tower: /** @type {any} */ (tower),
      board: () => board,
      views: () => viewsOf(board),
      layout: () => ({}),
      declared: () => [{ id: 'board.glance', subject: 'board', holds: ['views'], scale: 'glance', arity: 'one' }],
      kit: ['region', 'bus', 'display', 'toast', 'notice', 'confirm', 'run'],
      lent: kit,
      fills: { contributions: () => ({ update() {}, close() {} }) },
    })
    for (const d of DOCS) host.region(/** @type {HTMLElement} */ (doc.querySelector(`[data-glance="${d.value.path}"]`)), 'board.glance', /** @type {any} */ (d), {})

    /** Resolves once `look` answers, failing after two seconds with what `what` says. */
    const until = (/** @type {() => unknown} */ look, /** @type {string} */ what) =>
      new Promise((done, failed) => {
        const at = Date.now()
        const again = () => (look() ? done(look()) : Date.now() - at > 2000 ? failed(new Error(`${what} never came`)) : setTimeout(again, 30))
        again()
      })
    const glance = (/** @type {string} */ name) => /** @type {HTMLElement} */ (doc.querySelector(`[data-glance="${name}"]`))

    await host.settled()
    return {
      /**
       * Every glance drawn, by the view its type picks, with none of that view's own parts (a toolbar, contents, a
       * document's foot or head) and everything in it inert. Fails unless the markdown's frame holds its title.
       */
      ready: async () => {
        await until(() => glance('plan.md').querySelector('iframe')?.contentDocument?.querySelector('article h1'), "the markdown's title")
        const views = DOCS.map((d) => glance(d.value.path).querySelector('[data-view]')?.getAttribute('data-view'))
        if (views.join() !== 'tower/document,tower/html,tower/image,tower/text,tower/video') fail('each glance should be drawn by the view its type picks', { views })
        const parts = doc.querySelectorAll('#glances :is(.doc-bar, .doc-contents, .doc-mores, .html-bar, [data-document-head], [data-document-foot], tower-zoom)')
        if (parts.length) fail("a glance should draw none of its view's own parts", { parts: [...parts].map((p) => p.className || p.localName) })
        const live = DOCS.filter((d) => !glance(d.value.path).querySelector(':scope .shown-body[inert]'))
        if (live.length) fail('every glance should be inert', { live: live.map((d) => d.value.path) })
        const cut = DOCS.filter((d) => glance(d.value.path).querySelector('.glance-cut')).map((d) => d.value.path)
        if (cut.join() !== 'plan.md') fail('a markdown document fades at the cut, a page, an image and text do not', { cut })
        const video = /** @type {HTMLVideoElement} */ (glance('harbor.mp4').querySelector('video'))
        if (video.autoplay || !video.paused) fail("a video's glance holds its first frame, never playing", { autoplay: video.autoplay, paused: video.paused })
        return { views }
      },
    }
  },
}
