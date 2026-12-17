/**
 * The tower's choice, served as `/lib-ui/choice.js`. Importing it defines `<tower-choice>`: one value among a few, a
 * row of buttons with the chosen one raised. It is one Tab stop: the arrow keys move and choose, wrapping at the ends,
 * as in a radio group, and a press chooses too. A render writes all it takes as attributes, the options as JSON among them,
 * and keeps the value its `valuechange` reports, writing it back as `value`. Its parts are the element's, so a page marks
 * it `data-owned="children"`.
 */
import { relay } from './sdk.ts'
import type { ElementContract } from './contract.d.ts'

type UiSegmentedControlElement = HTMLElementTagNameMap['ui-segmented-control']

/** What the element takes and fires. */
export const elements = {
  'tower-choice': {
    attributes: {
      options: "The options, as JSON: each `{value, label, tip?, icon?, disabled?, data?}`. `label` is its words, `icon` the html of a mark drawn before them (an `<svg>`), `tip` written as the item's `data-tip`, and each key of `data` written on the item as a `data-<key>` attribute, for a page whose wiring reads a pressed item.",
      value: 'The value of the option chosen; absent, none is. Written back from `valuechange`, it is applied with no event.',
      label: 'Its accessible name.',
      name: 'The name its value submits under in a form.',
      disabled: 'No option can be focused or chosen, and it submits nothing.',
    },
    properties: {
      value: 'The value of the option chosen, or null.',
      api: "The SDK's segmented control controller.",
    },
    events: {
      valuechange: "`detail.value`: the value chosen, by a press (`detail.reason` `item-press`) or a key (`list-navigation`). `preventDefault()` refuses it. A key fires no `click`, so a page reads a viewer's choices here.",
    },
    states: {},
  },
} satisfies Record<string, ElementContract>

/** An option of a `<tower-choice>`, as its `options` attribute holds it. */
type Option = { value: string; label: string; tip?: string; icon?: string; disabled?: boolean; data?: Record<string, string> }

const item = (o: Option): HTMLElement => {
  const el = document.createElement('ui-segmented-control-item')
  el.setAttribute('value', o.value)
  if (o.tip !== undefined) el.dataset.tip = o.tip
  if (o.disabled) el.setAttribute('disabled', '')
  for (const [key, value] of Object.entries(o.data ?? {})) el.setAttribute(`data-${key}`, value)
  el.innerHTML = o.icon ?? ''
  el.append(o.label)
  return el
}

/** A `<tower-choice>` as a script uses it. */
export type TowerChoiceElement = HTMLElement & {
  readonly value: string | null
  /** `undefined` until it is in the page. What the tower itself calls on it: the rest of the SDK's controller is there as the page runs, for a page that casts it, and may change with the SDK. */
  readonly api: { focus(): void } | undefined
}

declare global {
  interface HTMLElementTagNameMap {
    'tower-choice': TowerChoiceElement
  }
}

class TowerChoice extends HTMLElement implements TowerChoiceElement {
  static observedAttributes = Object.keys(elements['tower-choice'].attributes)
  #inner?: UiSegmentedControlElement
  #options = ''
  /** Whether the element is applying a value a render wrote, which the SDK may report as a change: it fires none. */
  #writing = false

  connectedCallback() {
    if (this.#inner) return
    const inner = document.createElement('ui-segmented-control') as UiSegmentedControlElement
    inner.innerHTML = '<ui-segmented-control-indicator></ui-segmented-control-indicator>'
    this.append(inner)
    this.#inner = inner
    this.addEventListener('valuechange', (e) => this.#writing && e.target === inner && e.stopImmediatePropagation(), { capture: true })
    for (const name of TowerChoice.observedAttributes) this.#sync(inner, name)
    relay(inner, this, ['valuechange'])
  }

  attributeChangedCallback(name: string, was: string | null, value: string | null) {
    if (this.#inner && was !== value) this.#sync(this.#inner, name)
  }

  #sync(inner: UiSegmentedControlElement, name: string) {
    const value = this.getAttribute(name)
    if (name === 'options') this.#items(inner, value ?? '[]')
    else if (name === 'value') this.#write(inner, value)
    else if (name === 'label') inner.setAttribute('aria-label', value ?? '')
    else if (value === null) inner.removeAttribute(name)
    else inner.setAttribute(name, value)
  }

  /** Its items drawn anew from `json` when it changed, the value kept on the option that holds it. */
  #items(inner: UiSegmentedControlElement, json: string) {
    if (json === this.#options) return
    this.#options = json
    const options = JSON.parse(json) as Option[]
    for (const old of inner.querySelectorAll('ui-segmented-control-item')) old.remove()
    inner.append(...options.map(item))
    this.#write(inner, this.getAttribute('value'))
  }

  #write(inner: UiSegmentedControlElement, value: string | null) {
    if (inner.value === value) return
    this.#writing = true
    try {
      inner.value = value
    } finally {
      this.#writing = false
    }
  }

  get value() {
    return (this.#inner?.value as string | null | undefined) ?? null
  }
  get api() {
    return this.#inner?.api
  }
}

customElements.define('tower-choice', TowerChoice)
