/**
 * The tower's listbox, served as `/lib-ui/listbox.js`. Importing it defines `<tower-listbox>`: options that stay in view,
 * one or several chosen. It is the SDK's listbox: one Tab stop, the arrow keys moving focus, typing finding an option by
 * its label. With `multiple`, a press or Space toggles an option, Shift with a press, an arrow or Space extends from the
 * last one chosen, keeping what was chosen before, and Ctrl or ⌘ with A chooses every option, then none.
 *
 * A render writes all it takes as attributes, the options and the value as JSON among them, and keeps the value its
 * `valuechange` reports, writing it back as `value`. A heading among the options names the ones after it, up to the
 * next, and sticks to the top of the list while they scroll under it. Its parts are the element's, so a page marks it
 * `data-owned="children"`; it scrolls inside itself, as tall as the page lets it be.
 */
import { relay } from './sdk.ts'
import type { ElementContract } from './contract.d.ts'

type UiListboxElement = HTMLElementTagNameMap['ui-listbox']

/** What the element takes and fires. */
export const elements = {
  'tower-listbox': {
    attributes: {
      options:
        'The options in order, as JSON: each `{value, label, html?, disabled?}`, or `{heading}`, which names the options after it up to the next heading. `label` is the words typing finds and, without `html`, what the option shows; `html` is the markup the option shows instead, written as given, so its text is what a screen reader reads.',
      value: 'The values chosen, as a JSON array of strings; with `multiple` any number, else at most one. Written back from `valuechange`, it is applied with no event.',
      label: 'Its accessible name.',
      multiple: 'Several options can be chosen.',
      disabled: 'No option can be focused or chosen.',
    },
    properties: {
      value: 'The values chosen, as an array of strings.',
      api: "The SDK's listbox controller: `focus()` puts focus on the option that holds the list's Tab stop.",
      reveal: '`reveal(value)`: scrolls the option of `value` to the middle of the list, focus staying where it is.',
      focusOn: '`focusOn(value)`: puts focus on the option of `value`, which takes the Tab stop, scrolled into view.',
    },
    events: {
      valuechange:
        '`detail.value`: the values chosen, an array with `multiple`, else one value or null; `detail.reason` why (`item-press` for a press, Space or Enter, `list-navigation` for keys that choose as they move, Shift ranges and Ctrl or ⌘ with A). `preventDefault()` refuses it.',
      highlight: '`detail.value`: the option focus moved to, and `detail.index` its place among the options.',
    },
    states: {},
  },
} satisfies Record<string, ElementContract>

/** An entry of a `<tower-listbox>`'s `options`. */
type Entry = { value: string; label: string; html?: string; disabled?: boolean } | { heading: string }

const item = (o: Extract<Entry, { value: string }>): HTMLElement => {
  const el = document.createElement('ui-listbox-item')
  el.setAttribute('value', o.value)
  el.setAttribute('label', o.label)
  if (o.disabled) el.setAttribute('disabled', '')
  if (o.html === undefined) el.textContent = o.label
  else el.innerHTML = o.html
  return el
}

/** The entries as the SDK's parts: each heading opens a group of the options after it. */
const parts = (entries: Entry[]): HTMLElement[] => {
  const out: HTMLElement[] = []
  let group: HTMLElement | undefined
  for (const entry of entries) {
    if ('heading' in entry) {
      group = document.createElement('ui-listbox-group')
      const label = document.createElement('ui-listbox-group-label')
      label.textContent = entry.heading
      group.append(label)
      out.push(group)
    } else if (group) group.append(item(entry))
    else out.push(item(entry))
  }
  return out
}

/** A `<tower-listbox>` as a script uses it. */
export type TowerListboxElement = HTMLElement & {
  readonly value: string[]
  /** `undefined` until it is in the page. What the tower itself calls on it: the rest of the SDK's controller is there as the page runs, for a page that casts it, and may change with the SDK. */
  readonly api: { focus(): void } | undefined
  reveal(value: string): void
  focusOn(value: string): void
}

declare global {
  interface HTMLElementTagNameMap {
    'tower-listbox': TowerListboxElement
  }
}

const valuesOf = (value: unknown): string[] => (Array.isArray(value) ? value : value === null || value === undefined ? [] : [value]) as string[]

class TowerListbox extends HTMLElement implements TowerListboxElement {
  static observedAttributes = Object.keys(elements['tower-listbox'].attributes)
  #inner?: UiListboxElement
  #options = ''
  /** Whether the element is applying a value a render wrote, which the SDK may report as a change: it fires none. */
  #writing = false

  connectedCallback() {
    if (this.#inner) return
    const inner = document.createElement('ui-listbox') as UiListboxElement
    this.append(inner)
    this.#inner = inner
    this.addEventListener('valuechange', (e) => this.#writing && e.target === inner && e.stopImmediatePropagation(), { capture: true })
    for (const name of ['label', 'multiple', 'disabled', 'options', 'value']) this.#sync(inner, name)
    relay(inner, this, ['valuechange', 'highlight'])
  }

  attributeChangedCallback(name: string, was: string | null, value: string | null) {
    if (this.#inner && was !== value) this.#sync(this.#inner, name)
  }

  #sync(inner: UiListboxElement, name: string) {
    const value = this.getAttribute(name)
    if (name === 'options') this.#items(inner, value ?? '[]')
    else if (name === 'value') this.#write(inner, value)
    else if (name === 'label') inner.setAttribute('aria-label', value ?? '')
    else if (value === null) inner.removeAttribute(name)
    else inner.setAttribute(name, value)
  }

  /** Its options drawn anew from `json` when it changed, the value kept on the options that hold it. */
  #items(inner: UiListboxElement, json: string) {
    if (json === this.#options) return
    this.#options = json
    inner.replaceChildren(...parts(JSON.parse(json) as Entry[]))
    this.#write(inner, this.getAttribute('value'))
  }

  #write(inner: UiListboxElement, json: string | null) {
    const values = json === null ? [] : (JSON.parse(json) as string[])
    const next = this.hasAttribute('multiple') ? values : (values[0] ?? null)
    if (JSON.stringify(valuesOf(inner.value)) === JSON.stringify(values)) return
    this.#writing = true
    try {
      inner.value = next as never
    } finally {
      this.#writing = false
    }
  }

  get value() {
    return valuesOf(this.#inner?.value)
  }
  get api() {
    return this.#inner?.api as TowerListboxElement['api']
  }

  #option(value: string) {
    const option = [...(this.#inner?.querySelectorAll<HTMLElement>('ui-listbox-item') ?? [])].find((el) => el.getAttribute('value') === value)
    if (!option) throw new Error(`<tower-listbox> has no option ${value}`)
    return option
  }

  reveal(value: string) {
    this.#option(value).scrollIntoView({ block: 'center' })
  }

  focusOn(value: string) {
    this.#option(value).focus()
  }
}

customElements.define('tower-listbox', TowerListbox)
