import { fail } from '../checks.js'

/**
 * `<tower-listbox multiple>` between two fields, 120 options under four sticky headings, redrawn through the morph
 * every 100 ms once started, its value the one its `valuechange` kept, as a view keeps it: one Tab stop landing on the
 * first chosen option, the arrows moving focus without choosing, Space toggling, Shift with an arrow extending from the
 * last option chosen, Ctrl or ⌘ with A choosing every option, then none. Chosen options in a row join into one band. The
 * list sits where `POINTS` says, so a driver's click lands on its first option without reading the frame first.
 */

const TOPICS = ['Outline the release', 'Audit the escapes', 'Write the changelog', 'Run the checks', 'Review the fixtures', 'Draw the preview']

/** Four groups of thirty options, each a row of who asked, the prompt and the answer, as a timeline draws them. */
const ENTRIES = [0, 1, 2, 3].flatMap((g) => [
  { heading: `Conversation ${g + 1}` },
  ...Array.from({ length: 30 }, (_, i) => {
    const n = g * 30 + i + 1
    const topic = TOPICS[n % TOPICS.length]
    const who = n % 7 === 0 ? 'ODIN-07' : 'You'
    return {
      value: String(n),
      label: `${topic} ${n}`,
      html: `<span class="row"><span class="who">${who}</span><span class="lines"><strong>${topic} ${n}</strong><span>${n % 11 === 0 ? 'No answer recorded' : `Done with part ${n}.`}</span></span><time>#${n}</time></span>`,
    }
  }),
])

/** Where the list is drawn, and its size. */
const AT = { left: 24, top: 64, width: 380, height: 300 }

/** The points in the frame a driver clicks, in CSS pixels: the middle of the first option, under the first heading. @type {Record<'first', [number, number]>} */
export const POINTS = { first: [AT.left + 120, AT.top + 50] }

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'listbox',
  title: '<tower-listbox>',
  about: 'One Tab stop between the two fields, 120 options under sticky headings: the arrows move, Space toggles, Shift extends, Ctrl or ⌘ A chooses all. Chosen runs join into one band. Redrawn every 100 ms, the value the one its valuechange kept.',
  size: [440, 420],
  css: `body { padding: 0; }
  #view .head { position: absolute; left: ${AT.left}px; top: 4px; color: var(--muted); }
  #view .before { position: absolute; left: ${AT.left}px; top: 28px; }
  #view #turns { position: absolute; left: ${AT.left}px; top: ${AT.top}px; width: ${AT.width}px; height: ${AT.height}px; border: 1px solid var(--line); }
  #view .after { position: absolute; left: ${AT.left}px; top: ${AT.top + AT.height + 12}px; }
  #view .row { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 8px; align-items: center; }
  #view .who { font-size: var(--fs-xs); font-weight: 700; padding: 0 4px; background: var(--panel-2); }
  #view .lines { display: grid; min-width: 0; }
  #view .lines > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #view .lines span, #view time { color: var(--muted); font-size: var(--fs-xs); }`,
  html: () => '<div id="view"></div>',
  async wire(doc, win) {
    const { listboxHtml } = await import('/lib/elements.js')
    const { morph } = await import('/lib/morph.js')
    await import('/lib-ui/listbox.js')
    await customElements.whenDefined('tower-listbox')
    /** @type {string[]} */
    let value = ['3', '4', '5', '9']
    let tick = 0
    /** @type {ReturnType<typeof setInterval> | undefined} */
    let timer
    /** @type {unknown[][]} */
    const log = []
    const errors = /** @type {string[]} */ ([])
    win.addEventListener('error', (e) => errors.push(String(e.message)))

    const view = () => `<div class="head">render ${tick}</div><input class="before" aria-label="before" value="before">
${listboxHtml({ label: 'Turns', multiple: true, value, options: ENTRIES, attrs: 'id="turns"' })}
<input class="after" aria-label="after" value="after">`

    const root = /** @type {HTMLElement} */ (doc.getElementById('view'))
    const render = () => (tick++, morph(root, view()))
    render()
    root.addEventListener('valuechange', (e) => {
      const { detail } = /** @type {CustomEvent<{ value: string[], reason: string }>} */ (e)
      log.push([detail.value, detail.reason])
      value = detail.value
    })

    const list = () => /** @type {HTMLElementTagNameMap['tower-listbox']} */ (doc.getElementById('turns'))
    const items = () => [...list().querySelectorAll('[data-slot="listbox-item"]')]
    const focusedValue = () => (list().contains(doc.activeElement) ? doc.activeElement?.getAttribute('value') : doc.activeElement?.className || doc.activeElement?.localName)
    const same = (/** @type {unknown} */ a, /** @type {unknown} */ b) => JSON.stringify(a) === JSON.stringify(b)

    return {
      start: () => ((timer = setInterval(render, 100)), true),
      stop: () => (clearInterval(timer), tick),
      focusBefore: () => {
        win.focus()
        const before = /** @type {HTMLInputElement} */ (doc.querySelector('.before'))
        before.focus()
        return doc.activeElement === before
      },
      /** Where focus is: an option's value, or the class of the field outside. */
      focused: (/** @type {string} */ want) => {
        const seen = focusedValue()
        if (seen !== want) fail(`focus should be on ${want}`, seen)
        return seen
      },
      /** The values chosen are `want`, shown on their options and kept by the view, the last change said by `reason`, or none said with no reason. */
      chosen: (/** @type {string[]} */ want, /** @type {string | undefined} */ reason) => {
        const shown = items().filter((el) => el.hasAttribute('data-selected')).map((el) => el.getAttribute('value'))
        const sorted = (/** @type {string[]} */ vs) => [...vs].sort((a, b) => +a - +b)
        const seen = { value: sorted(list().value), shown, kept: sorted(value), last: log.at(-1) ?? null, changes: log.length }
        if (!same(seen.value, want) || !same(shown, want) || !same(seen.kept, want)) fail(`the values chosen should be ${want.join(',')}, shown and kept`, seen)
        if (reason === undefined ? seen.last !== null : seen.last?.[1] !== reason) fail(`the last change should have been by ${reason}`, seen)
        return seen
      },
      /** One Tab stop: a single option takes Tab. */
      oneStop: () => {
        const stops = items().filter((el) => /** @type {HTMLElement} */ (el).tabIndex >= 0).map((el) => el.getAttribute('value'))
        if (stops.length !== 1) fail('one option alone should take Tab', stops)
        return stops
      },
      /** Chosen options in a row join into a band: only a run's first is rounded at its top, only its last at its bottom. */
      bands: () => {
        const corners = items().filter((el) => el.hasAttribute('data-selected')).map((el) => {
          const css = win.getComputedStyle(el)
          return [el.getAttribute('value'), css.borderTopLeftRadius !== '0px', css.borderBottomLeftRadius !== '0px']
        })
        const chosen = [...value].sort((a, b) => +a - +b)
        const want = chosen.map((v, i) => [v, chosen[i - 1] === undefined || +chosen[i - 1] + 1 !== +v, chosen[i + 1] === undefined || +chosen[i + 1] - 1 !== +v])
        if (!same(corners, want)) fail('each run of chosen options should be rounded at its ends alone', { corners, want })
        return corners
      },
      /** A heading stays at the top of the list while its options scroll under it. */
      sticky: () => {
        const scroller = /** @type {HTMLElement} */ (list().querySelector('[data-slot="listbox"]'))
        scroller.scrollTop = 400
        const heading = /** @type {HTMLElement} */ (list().querySelectorAll('[data-slot="listbox-group-label"]')[0])
        const top = heading.getBoundingClientRect().top - scroller.getBoundingClientRect().top
        scroller.scrollTop = 0
        if (Math.abs(top) > 1) fail('the first heading should stick to the top of the list', top)
        return top
      },
      ownAttributes: () => {
        const written = ['id', 'label', 'value', 'options', 'multiple', 'data-owned']
        const extra = [...doc.querySelectorAll('tower-listbox')].flatMap((el) => [...el.attributes].map((a) => a.name).filter((n) => !written.includes(n)))
        if (extra.length) fail('an element wrote an attribute on itself', extra)
        return tick
      },
      errors: () => errors,
    }
  },
}
