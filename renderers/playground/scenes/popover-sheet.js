import { fail } from '../checks.js'

/**
 * `<tower-popover presentation>` holding a form's field: `auto` beside its button on a fine pointer and a bottom sheet
 * on a small touch screen, `sheet` a sheet everywhere. The form sits in a `<tower-drawer>`, as the phone's new-worker
 * sheet holds it, so a popover's sheet stacks on the drawer's. Opened by Enter on its button, its field takes focus and
 * typing, and stays inside the form open or closed; Escape closes the top layer alone, focus back on its button; a
 * popover says `opened` and `closed` once per change while it presents as a sheet, and nothing beside its chip.
 */

/** Each chip: the popover it opens, how it presents, and its field. */
const CHIPS = [
  { id: 'callsign', label: 'Callsign', presentation: 'auto', field: '<input name="callsign" autocomplete="off" spellcheck="false" placeholder="drawn at random" aria-label="Callsign">' },
  { id: 'where', label: 'Where', presentation: 'sheet', field: '<input name="name" autocomplete="off" spellcheck="false" placeholder="the callsign, by default" aria-label="Worktree name">' },
]

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'popover-sheet',
  title: '<tower-popover presentation>',
  about: 'A form in a bottom sheet with two chips: Callsign opens beside its chip on a fine pointer and as a stacked sheet on a touch screen (auto); Where is always a sheet. Type in either field; Escape closes the top layer alone.',
  size: [390, 640],
  css: `#outer form { display: grid; gap: var(--sp-m); }
  #outer .chips { display: flex; flex-wrap: wrap; gap: var(--sp-s); }
  #outer .chips button[aria-expanded="true"] { background: var(--selected-fill); }`,
  html: () => `<button type="button" data-opens="outer">New worker</button>
<tower-drawer id="outer" label="New worker" data-owned="children"></tower-drawer>`,
  async wire(doc, win) {
    const { popoverButtonHtml } = await import('/lib/elements.js')
    await Promise.all([import('/lib-ui/drawer.js'), import('/lib-ui/popover.js')])
    await Promise.all(['tower-drawer', 'tower-popover', 'ui-popover'].map((t) => customElements.whenDefined(t)))
    const outer = /** @type {HTMLElement & { open: boolean, body: HTMLElement }} */ (doc.getElementById('outer'))
    outer.addEventListener('openchange', (e) => {
      if (e.target === outer) outer.open = /** @type {CustomEvent<{ value: boolean }>} */ (e).detail.value
    })
    doc.querySelector('[data-opens="outer"]')?.addEventListener('click', () => (outer.open = true))
    outer.body.innerHTML = `<form>
      <textarea name="prompt" rows="3" placeholder="What should it work on?" aria-label="First prompt"></textarea>
      <div class="chips" role="group" aria-label="How it starts">${CHIPS.map((c) =>
        popoverButtonHtml(c.id, `<button type="button" class="chip-${c.id}" data-owned="attributes">${c.label}</button>`) +
        `<tower-popover id="${c.id}" label="${c.label}" presentation="${c.presentation}" align="start" data-owned="children"></tower-popover>`).join('')}
      </div>
    </form>`
    /** @param {string} id */
    const pop = (id) => /** @type {HTMLElement & { open: boolean, body: HTMLElement }} */ (doc.getElementById(id))
    for (const c of CHIPS) pop(c.id).body.innerHTML = c.field
    /** Each popover's `opened` and `closed`, in order. @type {string[]} */
    const said = []
    outer.body.addEventListener('opened', (e) => e.target !== outer && said.push(`${/** @type {HTMLElement} */ (e.target).id} opened`))
    outer.body.addEventListener('closed', (e) => e.target !== outer && said.push(`${/** @type {HTMLElement} */ (e.target).id} closed`))

    const form = () => /** @type {HTMLFormElement} */ (outer.body.querySelector('form'))
    /** @param {string} id */
    const content = (id) => /** @type {HTMLElement} */ (pop(id).querySelector('[data-slot="popover-content"]'))
    /** @param {string} id */
    const chip = (id) => /** @type {HTMLButtonElement} */ (outer.body.querySelector(`.chip-${id}`))
    const focused = () => doc.activeElement?.getAttribute('name') ?? doc.activeElement?.className ?? null
    return {
      openOuter: () => ((outer.open = true), true),
      /** @param {string} id */
      focusChip: (id) => (win.focus(), chip(id).focus(), doc.activeElement === chip(id)),
      /**
       * `id` open as `presentation`, its field focused and still the form's, its chip marked open; a sheet shows its
       * title and sits at the window's bottom, a popover beside its chip.
       * @param {string} id @param {'popover' | 'sheet'} presentation
       */
      presents: (id, presentation) => {
        const r = content(id).getBoundingClientRect()
        const c = chip(id).getBoundingClientRect()
        const title = /** @type {HTMLElement} */ (pop(id).querySelector('[data-tower-popover="title"]'))
        const seen = {
          open: pop(id).open, presentation: content(id).getAttribute('data-presentation'), inForm: form().contains(pop(id).body), focused: focused(),
          expanded: chip(id).getAttribute('aria-expanded'), title: title.getClientRects().length ? title.textContent : null, top: Math.round(r.top), bottom: Math.round(r.bottom), chip: [Math.round(c.top), Math.round(c.bottom)],
        }
        if (!seen.open || seen.presentation !== presentation || !seen.inForm) fail(`${id} should be open as a ${presentation}, its field still the form's`, seen)
        if (seen.focused !== /** @type {HTMLInputElement} */ (pop(id).body.querySelector('input')).name || seen.expanded !== 'true') fail(`${id}'s field should hold focus, its chip marked open`, seen)
        if (presentation === 'sheet' && (seen.title !== pop(id).getAttribute('label') || Math.abs(seen.bottom - win.innerHeight) > 2)) fail('a sheet sits at the bottom under its title', { ...seen, height: win.innerHeight })
        if (presentation === 'popover' && (seen.title !== null || (seen.top < seen.chip[1] && seen.bottom > seen.chip[0]))) fail('a popover opens beside its chip, below or above it, with no title', seen)
        return seen
      },
      /** `id` closed, the outer sheet still open, focus back on its chip. @param {string} id */
      closedTo: (id) => {
        const seen = { open: pop(id).open, outer: outer.open, focused: focused(), expanded: chip(id).getAttribute('aria-expanded') }
        if (seen.open || !seen.outer || doc.activeElement !== chip(id) || seen.expanded !== 'false') fail(`${id} alone should close, focus back on its chip`, seen)
        return seen
      },
      outerClosed: () => (outer.open ? fail('the outer sheet should be closed', { outer: outer.open }) : true),
      /** The form's values, as `new FormData(form)` reads them. @param {Record<string, string>} expected */
      values: (expected) => {
        const values = Object.fromEntries(new FormData(form()))
        if (Object.entries(expected).some(([k, v]) => values[k] !== v)) fail('the form should read what was typed in its popovers', { values, expected })
        return values
      },
      /** What the popovers said, in order. @param {string[]} expected */
      said: (expected) => (JSON.stringify(said) === JSON.stringify(expected) ? said : fail('a sheet says opened and closed once per change, a popover beside its chip nothing', { said, expected })),
    }
  },
}
