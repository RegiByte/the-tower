import { fail } from '../checks.js'

/**
 * A page that imports `/lib/settings.js` alone, no `/lib-ui/` module, drawing the sound section: the library module
 * defines the `<tower-choice>` it draws (`LIB_DEFINES`), so the ring's choice upgrades, draws its items and takes the
 * arrow keys, as a renderer of one's own written before the element gets it.
 */

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'defined',
  title: 'Defined by the library',
  about: 'Imports /lib/settings.js alone and draws its sound section: the ring choice is a working <tower-choice>.',
  size: [360, 160],
  css: `#view { width: 300px; }`,
  html: () => '<div id="view" class="settings"></div>',
  async wire(doc, win) {
    const { soundSection } = await import('/lib/settings.js')
    const root = /** @type {HTMLElement} */ (doc.getElementById('view'))
    root.innerHTML = soundSection('once')
    /** @type {unknown[][]} */
    const log = []
    root.addEventListener('valuechange', (e) => {
      const { value, reason } = /** @type {CustomEvent<{ value: string, reason: string }>} */ (e).detail
      if (/** @type {Element} */ (e.target).matches('tower-choice[data-ring-choice]')) log.push([value, reason])
    })
    const choice = () => /** @type {HTMLElement & { value: string | null, api?: { focus(): void } }} */ (root.querySelector('tower-choice[data-ring-choice]'))

    return {
      /** The ring's choice is defined, its three items drawn, `want` chosen. */
      drawn: (/** @type {string} */ want) => {
        const items = choice().querySelectorAll('[data-slot="segmented-control-item"]').length
        const seen = { defined: customElements.get('tower-choice') !== undefined, items, value: choice().value }
        if (!seen.defined || items !== 3 || seen.value !== want) fail('the library should have defined the ring choice it draws, its three items drawn', seen)
        return seen
      },
      focus: () => {
        win.focus()
        choice().api?.focus()
        return doc.activeElement?.getAttribute('value')
      },
      /** An arrow key chose `want`, said by `valuechange`. */
      chose: (/** @type {string} */ want) => {
        const seen = { value: choice().value, last: log.at(-1) ?? null }
        if (seen.value !== want || seen.last?.[0] !== want || seen.last?.[1] !== 'list-navigation') fail(`an arrow key should have chosen ${want}`, seen)
        return seen
      },
    }
  },
}
