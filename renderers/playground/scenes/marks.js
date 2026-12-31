import { fail } from '../checks.js'
import { memoryTower } from './document.js'

/**
 * Passages marked in a document (`markPassages`): the fixture publishes passages of a shown markdown file on the bus
 * and marks them as a view gathering notes would, and `tower/document` lights each where its words are drawn and writes
 * its label in the margin by its first line, the labels of one line joined ("1–2"). One passage is drawn twice, the
 * one on its own line lit; one is no longer in the file and is lit nowhere; one is pointed at, lit stronger.
 */

const TEXT = `# Field notes

The tide came in twice today, and the boats stayed in.

## Lighthouse

The keeper logs every ship.

Lens and lamp, cleaned weekly.

## Appendix

The keeper logs every ship.
`

const OF = 'shown:scene-1/1'

/** The passages marked, as a view gathering notes would publish them: their words, first lines and labels. */
const MARKED = [
  { quote: 'The tide came in', from: 3, label: '1' },
  { quote: 'twice today', from: 3, label: '2' },
  { quote: 'The keeper logs every ship.', from: 13, label: '3' },
  { quote: 'Lens and lamp, cleaned weekly.', from: 9, label: '4', hot: true },
  { quote: 'A sentence rewritten since.', from: 11, label: '5' },
]

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'marks',
  title: 'Passages marked in a document',
  about: 'tower/document lighting passages a view marked on the bus: each lit where its words are, its label in the margin, labels on one line merged, one pointed at lit stronger, one drawn twice and one gone said back on the document subject.',
  size: [760, 420],
  css: `html { overscroll-behavior: none; } body { padding: 0; } #host { height: 420px; display: flex; flex-direction: column; }`,
  html: () => '<div id="host"></div>',
  async wire(doc) {
    await import('/lib-ui/popover.js')
    await import('/lib-ui/toolbar.js')
    const { viewHost } = await import('/lib/view.js')
    const { busOf, viewsOf } = await import('/lib/layout.js')
    const { shownSubject, passageSubject } = await import('/lib/board.js')

    const shown = { kind: 'file', target: '/lab/notes.md', session: 'scene-1', at: 1, title: 'notes.md' }
    const card = { id: 'scene-1', project: 'lab', shown: [shown] }
    const board = /** @type {import('/lib/board.js').Board} */ (/** @type {unknown} */ ({ floors: [{ id: 'lab', cards: [card] }], adds: {}, themes: {}, offeredThemes: {}, openWith: {}, extensions: [] }))
    const bus = busOf()
    /** What the view said back on the document subject, last. @type {Record<string, { times: number, lines?: number[] }>} */
    let found = {}
    const kit = { toast: () => {}, notice: () => ({ say() {}, close() {} }), confirm: async () => true, display: () => {}, run: async () => true, bus }
    const host = viewHost({
      tower: /** @type {any} */ (memoryTower(doc.documentElement.dataset.scheme ?? 'light', TEXT)),
      board: () => board,
      views: () => viewsOf(board),
      layout: () => ({}),
      declared: () => /** @type {any} */ ([{ id: 'document.foot', subject: 'document', holds: ['contributions'] }]),
      kit: ['region', 'bus', 'display', 'toast', 'notice', 'confirm', 'run'],
      lent: kit,
      fills: {
        contributions: (_el, _id, subject) => {
          found = /** @type {any} */ (subject.value).found
          return { update: (/** @type {any} */ s) => void (found = s.value.found), close() {} }
        },
      },
    })
    const view = /** @type {import('/lib/view.js').View} */ (viewsOf(board).find((v) => v.id === 'tower/document'))
    const root = /** @type {HTMLElement} */ (doc.getElementById('host'))
    host.mountView(view, root, shownSubject(/** @type {any} */ (card), /** @type {any} */ (shown)), { scale: undefined, options: {} })

    const subjects = MARKED.map(({ quote, from }) => passageSubject({ of: OF, quote, from, to: from }))
    const until = (/** @type {() => unknown} */ look, /** @type {string} */ what) =>
      new Promise((done, failed) => {
        const at = Date.now()
        const again = () => (look() ? done(look()) : Date.now() - at > 2000 ? failed(new Error(`${what} never came`)) : setTimeout(again, 30))
        again()
      })
    const frame = () => /** @type {HTMLIFrameElement} */ (root.querySelector('iframe'))
    const labels = () => [...root.querySelectorAll('.passage-mark')].map((m) => m.textContent)
    const lit = (/** @type {string} */ name) => /** @type {any} */ (frame().contentWindow)?.CSS.highlights.get(name)?.size ?? 0

    await host.settled()
    return {
      /** The passages published and marked: four lit, labels 1 and 2 merged on their line, 5 found nowhere and 3 twice, said back. */
      ready: async () => {
        await until(() => root.querySelector('.doc-mores button'), 'the document')
        subjects.forEach((s, i) => (bus.publish(s, OF), bus.mark(s.key, 'fixture', { label: MARKED[i].label, ...(MARKED[i].hot && { hot: true }) })))
        await until(() => labels().length, 'the labels')
        if (lit('tower-noted') !== 3 || lit('tower-noted-hot') !== 1) fail('four passages should be lit, one of them hot', { cool: lit('tower-noted'), hot: lit('tower-noted-hot') })
        if (!labels().includes('1–2')) fail('labels on one line should merge', { labels: labels() })
        const [, , twice, , gone] = subjects.map((s) => found[s.key])
        if (twice?.times !== 2 || JSON.stringify(twice.lines) !== '[7,13]') fail('a passage drawn twice should say both lines', { twice })
        if (gone?.times !== 0) fail('a passage no longer drawn should say so', { gone })
        return { labels: labels(), found }
      },
      /** The marks lifted: nothing lit and no label left. */
      lift: async () => {
        subjects.forEach((s) => bus.mark(s.key, 'fixture', undefined))
        await until(() => !labels().length, 'the labels leaving')
        if (lit('tower-noted') || lit('tower-noted-hot')) fail('a lifted mark should light nothing', {})
        return true
      },
    }
  },
}
