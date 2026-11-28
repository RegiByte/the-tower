import { fail } from '../checks.js'

/**
 * `<tower-toolbar>` of three buttons redrawn through the morph every 100 ms once started: two that are only an icon,
 * their label their tip, and one whose label is its face. One tab stop: Tab lands on the first, the arrow keys move
 * along it and wrap at the ends, Tab again leaves it (for a field: WebKit's Tab passes over a button with no tabindex)
 * and Shift+Tab comes back to the button focused last; Enter presses it. Its buttons' tips stand on the side the
 * toolbar's `data-tip-side` names, as the toolbar over picked text has them stand away from the text.
 */

/** Its buttons: an icon's html, or none for a label drawn as the face. @type {[string, string | undefined][]} */
const BUTTONS = [
  ['Ask', '<svg viewBox="0 0 24 24" class="icon" aria-hidden="true"><path fill="currentColor" d="M4 11.5C4 8 6 5.6 9.2 5l.5 1.5C7.9 7.2 7 8.4 7 10h3v8H4zM14 11.5C14 8 16 5.6 19.2 5l.5 1.5C17.9 7.2 17 8.4 17 10h3v8h-6z"/></svg>'],
  ['Listen', '<svg viewBox="0 0 24 24" class="icon" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>'],
  ['Summarize', undefined],
]

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'toolbar',
  title: '<tower-toolbar>',
  about: 'One tab stop: Tab enters on the first button, the arrows move and wrap, Tab leaves and comes back to the last one focused. Redrawn every 100 ms.',
  size: [360, 200],
  css: `#before, #after { font-size: var(--fs-xs); }
  #bar { display: inline-block; margin: 56px 0; padding: 3px; border: 1px solid var(--line-strong); border-radius: var(--radius-card); background: var(--panel); }`,
  html: () => `<button type="button" id="before">before</button><div><tower-toolbar id="bar" label="On the passage" data-owned="children" data-tip-side="top"></tower-toolbar></div><input id="after" aria-label="after" placeholder="after">`,
  async wire(doc, win) {
    const { morph } = await import('/lib/morph.js')
    const { toolbarButtonHtml } = await import('/lib/elements.js')
    const { watchTips } = await import('/lib/chrome.js')
    watchTips(doc)
    await import('/lib-ui/toolbar.js')
    await Promise.all(['tower-toolbar', 'ui-toolbar', 'tower-toolbar-button'].map((t) => customElements.whenDefined(t)))
    const bar = /** @type {HTMLElement & { body: HTMLElement, focus(): void }} */ (doc.getElementById('bar'))
    let tick = 0
    /** @type {ReturnType<typeof setInterval> | undefined} */
    let timer
    /** @type {string[]} */
    const pressed = []
    const errors = /** @type {string[]} */ ([])
    win.addEventListener('error', (e) => errors.push(String(e.message)))
    const draw = () => {
      tick++
      morph(bar.body, BUTTONS.map(([label, icon]) =>
        toolbarButtonHtml(`<button type="button" class="icon-btn" data-owned="attributes" data-label="${label}" data-tip="${label}" aria-label="${label}" data-tick="${tick}">${icon ?? `<small>${label}</small>`}</button>`)).join(''))
    }
    draw()
    bar.body.addEventListener('click', (e) => pressed.push(/** @type {HTMLElement} */ (e.target).closest('button')?.dataset.label ?? ''))
    const buttons = () => /** @type {HTMLButtonElement[]} */ ([...bar.querySelectorAll('button')])
    const focused = () => /** @type {HTMLElement | null} */ (doc.activeElement)?.dataset?.label ?? doc.activeElement?.id ?? null

    return {
      start: () => ((timer = setInterval(draw, 100)), true),
      stop: () => (clearInterval(timer), tick),
      focusBefore: () => (win.focus(), /** @type {HTMLElement} */ (doc.getElementById('before')).focus(), focused()),
      /** The focus is on `label`, and only that button of the toolbar is a tab stop. */
      at: (/** @type {string} */ label) => {
        const stops = buttons().filter((b) => b.tabIndex === 0).map((b) => b.dataset.label)
        const seen = { focused: focused(), stops, count: buttons().length, tick }
        if (seen.count !== BUTTONS.length) fail('the toolbar should draw its three buttons', seen)
        if (seen.focused !== label) fail(`the focus should be on ${label}`, seen)
        if (BUTTONS.some(([l]) => l === label) && (stops.length !== 1 || stops[0] !== label)) fail(`${label} alone should be the tab stop`, seen)
        return seen
      },
      /** The toolbar is named and laid out in a row, its icon buttons square. */
      drawn: () => {
        const root = /** @type {HTMLElement} */ (bar.querySelector('[data-slot="toolbar"]'))
        const rects = buttons().map((b) => b.getBoundingClientRect())
        const seen = { role: root.getAttribute('role'), label: root.getAttribute('aria-label'), tops: rects.map((r) => Math.round(r.top)), sizes: rects.map((r) => `${Math.round(r.width)}x${Math.round(r.height)}`) }
        if (seen.role !== 'toolbar' || seen.label !== 'On the passage') fail('the toolbar should be a named toolbar', seen)
        if (new Set(seen.tops).size !== 1) fail('the buttons should sit in one row', seen)
        return seen
      },
      /** The toolbar's buttons' tips stand on `side`, `top` or `bottom`, from the next one shown. */
      tipSide: (/** @type {string} */ side) => ((bar.dataset.tipSide = side), side),
      /** The tip shows for the button focused, standing on `side` of it. */
      tipStands: (/** @type {string} */ side) => {
        const tip = /** @type {HTMLElement} */ (doc.getElementById('tower-tip'))
        const el = /** @type {HTMLElement} */ (doc.activeElement)
        const [t, b] = [tip.getBoundingClientRect(), el.getBoundingClientRect()]
        const seen = { shown: tip.matches(':popover-open'), text: tip.textContent, for: el.dataset.label, tipTop: Math.round(t.top), tipBottom: Math.round(t.bottom), top: Math.round(b.top), bottom: Math.round(b.bottom) }
        if (!seen.shown || seen.text !== seen.for) fail(`the tip should show for the button focused`, seen)
        if (side === 'top' ? t.bottom > b.top : t.top < b.bottom) fail(`the tip should stand on the ${side} of its button`, seen)
        return seen
      },
      pressed: () => pressed,
      errors: () => errors,
    }
  },
}
