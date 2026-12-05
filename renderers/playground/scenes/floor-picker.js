import { fail } from '../checks.js'

/**
 * The floor picker (`floorPickHtml`, `floorSheet`, `floorRows`): a row naming the floor chosen, and a sheet of floors to
 * search, those with workers on duty first. Here the row sits in a sheet, as the phone's new-worker form has it, and
 * the floors' sheet stacks over it: a pick closes only the top one. The floors are made up.
 */

const NAMES = ['atlas', 'birch', 'cobalt', 'dune', 'ember', 'fjord', 'garnet', 'harbor', 'iris', 'juniper', 'kestrel', 'lumen', 'meadow', 'nimbus', 'onyx', 'pylon', 'quartz', 'river', 'sable', 'tundra']
const COLORS = ['#e06c75', '#61afef', '#e5c07b', '#56b6c2', '#98c379', '#c678dd']
/** Twenty floors, two with workers on duty. */
const FLOORS = NAMES.map((name, i) => ({ id: name, name, color: COLORS[i % COLORS.length], cards: name === 'kestrel' || name === 'river' ? [{ onDuty: true }] : [] }))

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'floor-picker',
  title: 'Floor picker',
  about: 'A row naming the floor chosen opens a sheet of floors to search, those with workers on duty first; opened inside another sheet it stacks over it, and a pick closes only the top one.',
  size: [390, 640],
  html: () => '<button type="button" data-opens>New worker</button><tower-drawer id="form" label="New worker" data-owned="children"></tower-drawer>',
  async wire(doc) {
    await import('/lib-ui/drawer.js')
    await customElements.whenDefined('tower-drawer')
    const { floorPickCss, floorPickHtml, floorRows, floorSheet, itemListCss } = await import('/lib/view.js')
    doc.head.append(Object.assign(doc.createElement('style'), { textContent: itemListCss + floorPickCss }))
    const form = /** @type {HTMLElement & { open: boolean, body: HTMLElement }} */ (doc.getElementById('form'))
    const head = doc.createElement('div')
    form.body.append(head, Object.assign(doc.createElement('p'), { textContent: 'What is typed here stays as the floor changes.' }))
    /** @type {string | undefined} */
    let chosen
    const draw = () => (head.innerHTML = floorPickHtml(/** @type {never} */ (FLOORS.find((f) => f.id === chosen)), 'Pick a floor'))
    const floors = floorSheet(form.body, (key) => {
      chosen = key
      floors.drawer.open = false
      draw()
    })
    for (const d of [form, floors.drawer]) d.addEventListener('openchange', (e) => e.target === d && (d.open = /** @type {CustomEvent<{ value: boolean }>} */ (e).detail.value))
    draw()
    doc.querySelector('[data-opens]')?.addEventListener('click', () => (form.open = true))
    head.addEventListener('click', (e) => /** @type {Element} */ (e.target).closest('[data-floor-pick]') && floors.show(floorRows(/** @type {never} */ (FLOORS)), chosen))
    const rows = () => [...floors.drawer.body.querySelectorAll('[data-row]')].map((r) => /** @type {HTMLElement} */ (r).dataset.row)
    const press = (/** @type {Element} */ root, /** @type {string} */ sel) => /** @type {HTMLElement} */ (root.querySelector(sel)).click()
    return {
      /** Opens the floors over the form, checking those on duty come first, and answers the rows' order. */
      open: async () => {
        form.open = true
        press(head, '[data-floor-pick]')
        await new Promise((resolve) => setTimeout(resolve, 300))
        const order = rows()
        if (order[0] !== 'kestrel' || order[1] !== 'river') fail('the floors with workers on duty should come first', order)
        return order
      },
      /** Searches `words` and answers the rows left. @param {string} words */
      search: (words = 'er') => {
        const input = /** @type {HTMLInputElement} */ (floors.drawer.body.querySelector('input'))
        input.value = words
        input.dispatchEvent(new Event('input', { bubbles: true }))
        return rows()
      },
      /** Picks `id`, checking only the floors' sheet closed and the row names it. @param {string} id */
      pick: async (id = 'ember') => {
        press(floors.drawer.body, `[data-row="${id}"]`)
        await new Promise((resolve) => setTimeout(resolve, 300))
        if (floors.drawer.open || !form.open) fail('a pick should close the floors and leave the form open', { floors: floors.drawer.open, form: form.open })
        const named = head.querySelector('.name')?.textContent
        if (named !== id) fail('the row should name the floor picked', named)
        return named
      },
    }
  },
}
