import { fail } from '../checks.js'

/**
 * `<tower-trigger-menu>` around a form's textarea that sends on Enter, listening on its
 * form. `@` at a word's start opens the list of callsigns at the caret, each with its floor; typing narrows it, the
 * arrows move the highlight, Enter chooses (`@HERMES-43 ` in place of `@` and what was typed) and the form hears no
 * Enter the list took; with the list closed Enter sends. Escape closes the list and keeps the text. An `@` inside a
 * word opens nothing, and an `@word` no item matches closes the list, so Enter sends it. A worker is found by its
 * keywords too (a role its badges name): `@rev` lists HOLMES-42, its hint led by the keyword that matched, and `@odin`
 * lists ODIN-07 first, HERMES-43 (found by a keyword alone) after it.
 */

const ITEMS = /** @type {import('/lib-ui/trigger-menu.js').TriggerItem[]} */ ([
  { value: 'w1', label: 'HERMES-43', hint: 'the-tower', keywords: ['reviews ODIN-07'] },
  { value: 'w2', label: 'HOLMES-42', hint: 'the-tower', keywords: ['reviewer'] },
  { value: 'w3', label: 'ODIN-07', hint: 'lab', keywords: ['designer'] },
  { value: 'w4', label: 'TYR-12', hint: 'lab · off duty', queryOnly: true },
]).map((item) => ({ ...item, trigger: '@' })).concat([
  { value: 'channel:1', label: 'releases', hint: 'Release announcements', trigger: '#' },
  { value: 'channel:2', label: 'review', hint: 'Review requests', trigger: '#' },
])

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'trigger-menu',
  title: '<tower-trigger-menu>',
  about: 'Type @ to mention a worker or # to mention a channel: the list opens at the caret and narrows as you type, Enter or a press chooses, Escape closes it; the form sends on Enter only when the list took none.',
  size: [420, 320],
  css: `#form { margin-top: 150px; padding: var(--sp-m); border: 1px solid var(--line-strong); border-radius: var(--radius-card); }
  #form textarea { display: block; width: 100%; min-height: 48px; resize: none; border: 0; outline: none; background: none; color: var(--ink); font: var(--fs-l)/1.5 var(--ui); }`,
  html: () =>
    `<form id="form"><tower-trigger-menu id="menu" chars="@ #" side="top" items='${JSON.stringify(ITEMS)}' data-owned="children"><textarea aria-label="Message"></textarea></tower-trigger-menu></form>`,
  async wire(doc, win) {
    await import('/lib-ui/trigger-menu.js')
    await customElements.whenDefined('tower-trigger-menu')
    const form = /** @type {HTMLFormElement} */ (doc.getElementById('form'))
    const menu = /** @type {HTMLElement & { open: boolean }} */ (doc.getElementById('menu'))
    const box = /** @type {HTMLTextAreaElement} */ (form.querySelector('textarea'))
    /** @type {string[]} */
    const sent = []
    /** @type {string[]} */
    const chosen = []
    const errors = /** @type {string[]} */ ([])
    win.addEventListener('error', (e) => errors.push(String(e.message)))
    form.addEventListener('keydown', (e) => {
      if (e.target === box && e.key === 'Enter' && !e.shiftKey && !e.defaultPrevented) {
        e.preventDefault()
        sent.push(box.value)
        box.value = ''
      }
    })
    menu.addEventListener('itemselect', (e) => chosen.push(/** @type {CustomEvent<{ value: string }>} */ (e).detail.value))
    const shown = () => [...menu.querySelectorAll('[data-slot="trigger-menu-item"]')].filter((i) => i.getClientRects().length).map((i) => i.querySelector('span')?.textContent)
    const highlighted = () => menu.querySelector('[data-slot="trigger-menu-item"][data-highlighted] span')?.textContent ?? null

    return {
      focus: () => (win.focus(), box.focus(), doc.activeElement === box),
      /** Types `text` at the caret as an input method would: a driver has no key for `@` in every engine. */
      insert: (/** @type {string} */ text) => (box.focus(), doc.execCommand('insertText', false, text), box.value),
      /** The list is open with `options` shown in order, `highlight` highlighted, and the focus kept in the box. */
      listing: (/** @type {string[]} */ options, /** @type {string} */ highlight) => {
        const seen = { open: menu.open, options: shown(), highlight: highlighted(), focused: doc.activeElement === box, text: box.value }
        if (!seen.open || JSON.stringify(seen.options) !== JSON.stringify(options) || seen.highlight !== highlight || !seen.focused) fail('the list should be open on what was typed', seen)
        return seen
      },
      /** The list is closed and the box holds `text`, the focus in it, and the form sent `sends`. */
      closed: (/** @type {string} */ text, /** @type {string[]} */ sends) => {
        const seen = { open: menu.open, text: box.value, focused: doc.activeElement === box, sent, chosen, errors }
        if (seen.open || seen.text !== text || !seen.focused || JSON.stringify(sent) !== JSON.stringify(sends) || errors.length) fail('the list should be closed, the text and the sends as said', seen)
        return seen
      },
      /** The hint drawn after the shown option `label` is `hint`. */
      hinted: (/** @type {string} */ label, /** @type {string} */ hint) => {
        const item = [...menu.querySelectorAll('[data-slot="trigger-menu-item"]')].find((i) => i.querySelector('span')?.textContent === label)
        const seen = { label, hint: item?.querySelector('small')?.textContent ?? null }
        if (seen.hint !== hint) fail(`the hint after ${label} should be ${hint}`, seen)
        return seen
      },
      /** The point of a shown option, for a press. */
      optionPoint: (/** @type {string} */ label) => {
        const item = [...menu.querySelectorAll('[data-slot="trigger-menu-item"]')].find((i) => i.querySelector('span')?.textContent === label)
        if (!item) return fail(`no option ${label}`, { options: shown() })
        const r = item.getBoundingClientRect()
        return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]
      },
    }
  },
}
