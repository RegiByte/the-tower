/**
 * `<tower-drawer>` from each edge: a bottom sheet as tall as what it holds, one whose body is taller than it and
 * scrolls inside it, and a side sheet the window's height. Each is dragged back to its edge, or closed by Escape or a
 * press outside, and focus goes back to the button that opened it.
 */

/** @param {number} n */
const ROWS = (n) => Array.from({ length: n }, (_, i) => `<p>Row ${i + 1}: a drag on the body scrolls it first, then moves the sheet.</p>`).join('')

/** What each button opens: the drawer's side and what its body holds. */
const SHEETS = [
  { id: 'bottom', side: 'bottom', label: 'A bottom sheet', body: '<p>As tall as what it holds. Drag it down, press outside or press Escape.</p>' },
  { id: 'long', side: 'bottom', label: 'A long sheet', body: ROWS(30) },
  { id: 'right', side: 'right', label: 'A side sheet', body: ROWS(4) },
  { id: 'left', side: 'left', label: 'From the left', body: ROWS(4) },
]

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'drawer',
  title: '<tower-drawer>',
  about: 'A sheet from an edge: dragged back to it, Escape or a press outside close it and focus goes back; a body taller than it scrolls inside.',
  size: [390, 640],
  html: () =>
    `<div style="display: flex; flex-wrap: wrap; gap: 8px">${SHEETS.map((s) => `<button type="button" data-opens="${s.id}">${s.label}</button>`).join('')}</div>
${SHEETS.map((s) => `<tower-drawer id="${s.id}" side="${s.side}" label="${s.label}" data-owned="children"></tower-drawer>`).join('')}`,
  async wire(doc) {
    await import('/lib-ui/drawer.js')
    await customElements.whenDefined('tower-drawer')
    /** @param {string} id */
    const drawer = (id) => /** @type {HTMLElement & { open: boolean, body: HTMLElement }} */ (doc.getElementById(id))
    for (const s of SHEETS) {
      const d = drawer(s.id)
      d.body.innerHTML = s.body
      d.addEventListener('openchange', (e) => (d.open = /** @type {CustomEvent<{ value: boolean }>} */ (e).detail.value))
    }
    doc.addEventListener('click', (e) => {
      const opens = /** @type {HTMLElement} */ (e.target).closest('[data-opens]')
      if (opens instanceof HTMLElement && opens.dataset.opens) drawer(opens.dataset.opens).open = true
    })
    /** @param {string} id */
    const button = (id) => /** @type {HTMLButtonElement} */ (doc.querySelector(`[data-opens="${id}"]`))
    return {
      /** @param {string} [id] */
      open: (id = 'bottom') => (button(id).focus(), (drawer(id).open = true), true),
      /** @param {string} [id] */
      close: (id = 'bottom') => ((drawer(id).open = false), true),
      state: () => ({ open: SHEETS.filter((s) => drawer(s.id).open).map((s) => s.id), focused: doc.activeElement?.localName ?? null }),
    }
  },
}
