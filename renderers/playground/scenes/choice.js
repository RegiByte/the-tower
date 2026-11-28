import { fail } from '../checks.js'

/**
 * `<tower-choice>` between two fields (fields, since WebKit's Tab passes over buttons), redrawn through the morph every 100 ms once started, its value the one its
 * `valuechange` kept, as a view keeps it: one Tab stop, the arrow keys choosing and wrapping at the ends, a press choosing too and
 * reaching a page's click wiring by the item's `data-` mark. A second, with icons, stays as drawn. The first choice sits
 * where `POINTS` says, so a driver's click lands on its first item without reading the frame first.
 */

const SIZES = [
  { value: 's', label: 'Small', tip: 'the small one' },
  { value: 'm', label: 'Medium', tip: 'the middle one' },
  { value: 'l', label: 'Large', tip: 'the large one' },
]

const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4"/></svg>'
const MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10Z"/></svg>'

/** Where the first choice is drawn, and its width: three items share it. */
const AT = { left: 24, top: 64, width: 300 }

/** The points in the frame a driver clicks, in CSS pixels: the middle of the first item. @type {Record<'small', [number, number]>} */
export const POINTS = { small: [AT.left + 50, AT.top + 13] }

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'choice',
  title: '<tower-choice>',
  about: 'One Tab stop between the two fields: the arrows choose, wrapping at the ends, and a press chooses too. Redrawn every 100 ms, the value the one its valuechange kept.',
  size: [380, 200],
  css: `body { padding: 0; }
  #view .head { position: absolute; left: ${AT.left}px; top: 4px; color: var(--muted); }
  #view .before { position: absolute; left: ${AT.left}px; top: 28px; }
  #view #sizes { position: absolute; left: ${AT.left}px; top: ${AT.top}px; width: ${AT.width}px; display: flex; }
  #view .after { position: absolute; left: ${AT.left}px; top: 104px; }
  #view #scheme { position: absolute; left: ${AT.left}px; top: 144px; }`,
  html: () => '<div id="view"></div>',
  async wire(doc, win) {
    const { choiceHtml } = await import('/lib/elements.js')
    const { morph } = await import('/lib/morph.js')
    await import('/lib-ui/choice.js')
    await customElements.whenDefined('tower-choice')
    let size = 'm'
    let tick = 0
    /** @type {ReturnType<typeof setInterval> | undefined} */
    let timer
    /** @type {unknown[][]} */
    const log = []
    /** @type {string[]} */
    const clicked = []
    const errors = /** @type {string[]} */ ([])
    win.addEventListener('error', (e) => errors.push(String(e.message)))

    const view = () => `<div class="head">render ${tick}</div><input class="before" aria-label="before" value="before">
${choiceHtml({ label: 'Size', value: size, options: SIZES.map((o) => ({ ...o, data: { pick: o.value } })), attrs: 'id="sizes" data-sizes' })}
<input class="after" aria-label="after" value="after">
${choiceHtml({ label: 'Scheme', value: 'light', options: [{ value: 'light', label: 'Light', icon: SUN }, { value: 'dark', label: 'Dark', icon: MOON }], attrs: 'id="scheme"' })}`

    const root = /** @type {HTMLElement} */ (doc.getElementById('view'))
    const render = () => (tick++, morph(root, view()))
    render()
    root.addEventListener('valuechange', (e) => {
      const { detail } = /** @type {CustomEvent<{ value: string, reason: string }>} */ (e)
      if (!(/** @type {Element} */ (e.target).matches('[data-sizes]'))) return
      log.push([detail.value, detail.reason])
      size = detail.value
    })
    root.addEventListener('click', (e) => {
      const pick = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-pick]'))
      if (pick?.dataset.pick) clicked.push(pick.dataset.pick)
    })

    const choice = () => /** @type {HTMLElement & { value: string | null, api: { focus(): void } }} */ (doc.getElementById('sizes'))
    const items = () => [...choice().querySelectorAll('[data-slot="segmented-control-item"]')]
    const focusedValue = () => (choice().contains(doc.activeElement) ? doc.activeElement?.getAttribute('value') : doc.activeElement?.className || doc.activeElement?.localName)

    return {
      start: () => ((timer = setInterval(render, 100)), true),
      stop: () => (clearInterval(timer), tick),
      focusBefore: () => {
        win.focus()
        const before = /** @type {HTMLInputElement} */ (doc.querySelector('.before'))
        before.focus()
        return doc.activeElement === before
      },
      /** Where focus is: an item's value, or the class of the field outside. */
      focused: (/** @type {string} */ want) => {
        const seen = focusedValue()
        if (seen !== want) fail(`focus should be on ${want}`, seen)
        return seen
      },
      /**
       * The value is `want`, shown on its item and kept by the view, and the last change was to it by `reason`; or, with
       * no reason, no change has been said yet.
       */
      chosen: (/** @type {string} */ want, /** @type {string | undefined} */ reason) => {
        const checked = items().filter((el) => el.hasAttribute('data-checked')).map((el) => el.getAttribute('value'))
        const seen = { value: choice().value, attribute: choice().getAttribute('value'), checked, kept: size, last: log.at(-1) ?? null, changes: log.length }
        if (seen.value !== want || seen.kept !== want || checked.length !== 1 || checked[0] !== want) fail(`the choice should be ${want}, shown and kept`, seen)
        if (reason === undefined ? seen.last !== null : seen.last?.[0] !== want || seen.last?.[1] !== reason) fail(`the last change should have been to ${want} by ${reason}`, seen)
        return seen
      },
      /** One Tab stop: only the checked item takes Tab, the others are out of the order. */
      oneStop: () => {
        const stops = items().filter((el) => /** @type {HTMLElement} */ (el).tabIndex >= 0).map((el) => el.getAttribute('value'))
        if (stops.length !== 1 || stops[0] !== choice().value) fail('the checked item alone should take Tab', stops)
        return stops
      },
      /** The presses a page's click wiring read from the items' `data-pick`. */
      clicks: (/** @type {string[]} */ want) => {
        if (JSON.stringify(clicked) !== JSON.stringify(want)) fail('the click wiring should have read these presses', { clicked, want })
        return clicked
      },
      /** The second choice's items carry their marks before their words. */
      icons: () => {
        const scheme = /** @type {HTMLElement} */ (doc.getElementById('scheme'))
        const marks = [...scheme.querySelectorAll('[data-slot="segmented-control-item"]')].map((el) => [el.querySelector('svg') !== null, el.textContent])
        if (marks.length !== 2 || marks.some(([svg]) => !svg)) fail('each item of the scheme should draw its mark', marks)
        return marks
      },
      ownAttributes: () => {
        const written = ['id', 'label', 'value', 'options', 'data-owned', 'data-sizes']
        const extra = [...doc.querySelectorAll('tower-choice')].flatMap((el) => [...el.attributes].map((a) => a.name).filter((n) => !written.includes(n)))
        if (extra.length) fail('an element wrote an attribute on itself', extra)
        return tick
      },
      errors: () => errors,
    }
  },
}
