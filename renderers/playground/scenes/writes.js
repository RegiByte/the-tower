import { fail } from '../checks.js'

/**
 * What a permission writes (`writesHtml`): an edit's diff, removed lines before the added ones in their place, clipped
 * past a dozen lines until "Show all" opens it whole; a write's text all added. Long lines wrap, and the scene never
 * scrolls sideways.
 */

const OLD = [
  'export const notes = [',
  "  'Buy lentils',",
  "  'Water the basil',",
  "  'Call the plumber about the kitchen sink that keeps dripping through the night',",
  ']',
  '',
  'export const done = (n: string) => notes.filter((x) => x !== n)',
].join('\n')

const NEW = [
  'export const notes = [',
  "  'Buy red lentils',",
  "  'Water the basil',",
  "  'Call the plumber about the kitchen sink that keeps dripping through the night, and ask for a quote before Friday',",
  "  'Return the library books',",
  "  'Book the dentist',",
  ']',
  '',
  'export const done = (note: string) => notes.filter((n) => n !== note)',
  '',
  'export const count = () => notes.length',
].join('\n')

/** @type {import('/lib/board.js').Writes[]} */
const WRITES = [
  { path: 'src/notes.ts', edits: [{ old: OLD, new: NEW }] },
  { path: 'NOTES.md', text: '# Notes\n\nWhat is left to do.\n' },
]

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'writes',
  title: 'What a permission writes',
  about: "writesHtml(writes, whole): an edit's lines removed and added under its path, clipped to a dozen until Show all; a write's text all added.",
  size: [390, 620],
  css: '.stack { display: grid; gap: 12px; padding: 12px; }',
  html: () => '<div class="stack"></div>',
  async wire(doc) {
    const { writesCss, writesHtml } = await import('/lib/diff.js')
    doc.head.append(Object.assign(doc.createElement('style'), { textContent: `@layer tower.design {\n${writesCss}\n}` }))
    const stack = /** @type {HTMLElement} */ (doc.querySelector('.stack'))
    let whole = false
    const draw = () => void (stack.innerHTML = WRITES.map((w) => writesHtml(w, whole)).join(''))
    stack.addEventListener('click', (e) => {
      if (!(/** @type {Element} */ (e.target).closest('[data-whole]'))) return
      whole = !whole
      draw()
    })
    draw()
    return {
      /** Presses the edit's Show all, or Show less. */
      toggle: () => /** @type {HTMLElement} */ (doc.querySelector('[data-whole]')).click(),
      /** Each diff's lines drawn, and whether the scene scrolls sideways: it never should. */
      state: () => {
        const shown = [...doc.querySelectorAll('.writes')].map((w) => ({ lines: w.querySelectorAll('.code > *').length, toggle: w.querySelector('[data-whole]')?.textContent ?? null }))
        const sideways = doc.documentElement.scrollWidth > doc.documentElement.clientWidth
        if (sideways) fail('the scene should not scroll sideways', { scrollWidth: doc.documentElement.scrollWidth })
        return shown
      },
    }
  },
}
