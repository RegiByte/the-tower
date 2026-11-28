import { fail } from '../checks.js'

/**
 * `<tower-collapsible>` whose line and panel are redrawn through the morph every 100 ms once started: unfolded by Enter
 * and by a click on its button, folded by both, the button's marks kept through each redraw; folded from code while
 * focus is inside its panel, focus going back to its button; unfolded from code, which fires no `openchange`. The
 * button sits where `POINTS` says, so a driver's click lands on it without reading the frame first.
 */

/** Where the line, and its button at its right, are drawn. */
const LINE = { left: 24, top: 24, width: 320 }

/** The points in the frame a driver clicks, in CSS pixels. @type {Record<'button', [number, number]>} */
export const POINTS = { button: [LINE.left + LINE.width - 40, LINE.top + 12] }

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'collapsible',
  title: '<tower-collapsible>',
  about: 'The button at the line\'s right unfolds the panel under it and folds it again, by a press, Enter or Space. The line and the panel are redrawn every 100 ms.',
  size: [400, 240],
  css: `body { padding: 0; }
  #fold { position: absolute; left: ${LINE.left}px; top: ${LINE.top}px; width: ${LINE.width}px; border: 1px solid var(--line); border-radius: var(--radius); }
  #fold .line { display: flex; align-items: center; gap: var(--sp-s); height: 24px; padding: 0 var(--sp-s); color: var(--muted); }
  #fold .line button { margin-left: auto; height: 22px; }
  #fold .panel { display: grid; gap: var(--sp-s); padding: var(--sp-m) var(--sp-s); border-top: 1px solid var(--line); }
  #fold .panel p { margin: 0; }
  #fold:state(open) .line { color: var(--ink); }`,
  html: () => `<tower-collapsible id="fold" data-owned="children"><div class="line" id="line"></div><div class="panel" id="panel"></div></tower-collapsible>`,
  async wire(doc, win) {
    const { morph } = await import('/lib/morph.js')
    let tick = 0
    /** @type {ReturnType<typeof setInterval> | undefined} */
    let timer
    /** @type {unknown[][]} */
    const log = []
    /** How many `openchange`s had fired when code last set `open`. */
    let setAt = 0
    const errors = /** @type {string[]} */ ([])
    win.addEventListener('error', (e) => errors.push(String(e.message)))

    const line = /** @type {HTMLElement} */ (doc.getElementById('line'))
    const panel = /** @type {HTMLElement} */ (doc.getElementById('panel'))
    const lineHtml = () => `<span>render ${tick}</span><tower-collapsible-button><button type="button" class="fold-open" data-owned="attributes">details ${tick % 60}</button></tower-collapsible-button>`
    const panelHtml = () => `<p>Everything else, as of render ${tick}.</p><button type="button" class="inside">Act</button>`
    const render = () => (tick++, morph(line, lineHtml()), morph(panel, panelHtml()))
    await import('/lib-ui/collapsible.js')
    await Promise.all(['tower-collapsible', 'tower-collapsible-button', 'ui-collapsible'].map((t) => customElements.whenDefined(t)))
    render()
    const fold = /** @type {HTMLElement & { open: boolean }} */ (doc.getElementById('fold'))
    fold.addEventListener('openchange', (e) => {
      const { value, reason } = /** @type {CustomEvent<{ value: boolean, reason: string }>} */ (e).detail
      log.push([value, reason])
    })

    const button = () => /** @type {HTMLButtonElement} */ (doc.querySelector('.fold-open'))
    const shown = () => panel.getClientRects().length > 0 && panel.getBoundingClientRect().height > 0
    const marks = () => ({ expanded: button().getAttribute('aria-expanded'), controls: button().getAttribute('aria-controls') })

    return {
      start: () => ((timer = setInterval(render, 100)), true),
      stop: () => (clearInterval(timer), tick),
      /** Redraws the line and the panel now, the button's text and all, as a board does. */
      redraw: () => {
        const before = button()
        render()
        if (button() !== before) fail('the redraw replaced the button: the morph should keep it', { before: before.outerHTML, after: button().outerHTML })
        return button().textContent
      },
      focusButton: () => (win.focus(), button().focus(), doc.activeElement === button()),
      focusInside: () => {
        const inside = /** @type {HTMLButtonElement} */ (panel.querySelector('.inside'))
        inside.focus()
        if (doc.activeElement !== inside) fail('focus should be inside the panel', { active: doc.activeElement?.className })
        return true
      },
      /** Unfolded, its panel under its line, by `reason`; with none, by code, no `openchange` fired since. */
      opened: (/** @type {string | null} */ reason) => {
        const l = line.getBoundingClientRect()
        const p = panel.getBoundingClientRect()
        const seen = { open: fold.open, state: fold.matches(':state(open)'), shown: shown(), below: Math.round(p.y - l.bottom), ...marks(), last: log.at(-1), events: log.length, body: panel.textContent?.match(/render (\d+)/)?.[1] }
        if (!seen.open || !seen.state || !seen.shown || seen.below < 0 || seen.below > 2) fail('the panel should be unfolded under its line', seen)
        if (seen.expanded !== 'true' || seen.controls === null || !panel.parentElement || seen.controls !== panel.parentElement.id) fail('the button lost its marks through a redraw', seen)
        if (reason === null ? seen.events !== setAt : seen.last?.[0] !== true || seen.last?.[1] !== reason) fail(reason === null ? 'setting open should fire no openchange' : `it should have unfolded by ${reason}`, seen)
        return seen
      },
      /** Folded by `reason`, or by code with none, the button marked so; focus on the button when `focusBack`. */
      closed: (/** @type {string | null} */ reason, /** @type {boolean} */ focusBack) => {
        const seen = { open: fold.open, state: fold.matches(':state(open)'), shown: shown(), ...marks(), last: log.at(-1), focused: doc.activeElement === button(), active: doc.activeElement?.className }
        if (seen.open || seen.state || seen.shown || seen.expanded !== 'false') fail('the panel should be folded, its button marked so', seen)
        const events = log.length
        if (reason === null ? events !== setAt : seen.last?.[0] !== false || seen.last?.[1] !== reason) fail(reason === null ? 'setting open should fire no openchange' : `it should have folded by ${reason}`, { ...seen, events })
        if (focusBack && !seen.focused) fail('focus should be back on the button', seen)
        return seen
      },
      setOpen: (/** @type {boolean} */ open) => ((setAt = log.length), (fold.open = open), setAt),
      ownAttributes: () => {
        /** @type {Record<string, string[]>} */
        const written = { 'tower-collapsible': ['id', 'data-owned'], 'tower-collapsible-button': [] }
        const found = Object.keys(written).map((tag) => [tag, doc.querySelectorAll(tag).length])
        if (found.some(([, n]) => n === 0)) fail('the scene should draw each element', found)
        const extra = Object.entries(written).flatMap(([tag, names]) => [...doc.querySelectorAll(tag)].flatMap((el) => [...el.attributes].map((a) => a.name).filter((n) => !names.includes(n)).map((n) => `${tag} ${n}`)))
        if (extra.length) fail('an element wrote an attribute on itself', extra)
        return tick
      },
      errors: () => errors,
    }
  },
}
