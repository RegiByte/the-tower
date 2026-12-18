/**
 * The tower's tabs, served as `/lib-ui/tabs.js`. Importing it defines `<tower-tabs>`: a list of tabs, a row or a
 * column, each showing its own panel. Activation is manual: the arrow keys, Home and End move focus along the tabs and
 * Enter or Space shows the focused one, so a panel that loads a view or a frame loads only when asked; a press shows
 * one at once. A panel closed stays in the page, hidden, so a frame inside it keeps its page across a switch.
 *
 * A render writes the tabs as JSON and the tab shown as `value`, and fills each panel through `panel(value)`. Its parts
 * are the element's, so a page marks it `data-owned="children"` and draws into a panel by itself.
 */
import { relay } from './sdk.ts'
import type { ElementContract } from './contract.d.ts'

type UiTabsElement = HTMLElementTagNameMap['ui-tabs']

/** What the element takes and fires. */
export const elements = {
  'tower-tabs': {
    attributes: {
      tabs: 'The tabs, as JSON: each `{value, label, disabled?}`, in order. A tab added gets an empty panel; a tab gone takes its panel with it; a tab kept keeps its panel and what it holds, though a frame in a panel moved to another place loads its page again.',
      value: 'The value of the tab shown; absent, the first. Written back from `valuechange`, or set to open at a tab, it is applied with no event.',
      label: "The list's accessible name.",
      orientation: '`horizontal`, the default: the tabs in a row above the panels; `vertical`: a column beside them, moved along by the up and down arrows.',
    },
    properties: {
      value: 'The value of the tab shown, or null.',
      panel: "`panel(value)`: the element of the tab `value`'s panel, to fill; it throws for a value no tab has.",
      api: "The SDK's tabs controller.",
    },
    events: {
      valuechange: '`detail.value`: the value of the tab a viewer showed, `detail.reason` why (`item-press`, `list-navigation`). `preventDefault()` keeps the tab shown. One fired by an element inside it (a choice, a combobox in a panel) bubbles through it too: a listener on it checks `e.target` to hear its own alone, and before any `preventDefault()`, which would refuse the change of the element inside too.',
    },
    states: {},
  },
} satisfies Record<string, ElementContract>

/** A tab of a `<tower-tabs>`, as its `tabs` attribute holds it. */
type Tab = { value: string; label: string; disabled?: boolean }

const PARTS = '<ui-tabs activation="manual"><ui-tabs-list></ui-tabs-list><div data-tower-tabs="panels"></div></ui-tabs>'

const byValue = (parent: Element, tag: string, value: string) =>
  [...parent.children].find((el) => el.localName === tag && el.getAttribute('value') === value) as HTMLElement | undefined

/** A `<tower-tabs>` as a script uses it. */
export type TowerTabsElement = HTMLElement & {
  readonly value: string | null
  panel(value: string): HTMLElement
  /** `undefined` until it is in the page. The SDK's controller, which the tower itself calls nothing on: cast it to use it, knowing it may change with the SDK. */
  readonly api: object | undefined
}

declare global {
  interface HTMLElementTagNameMap {
    'tower-tabs': TowerTabsElement
  }
}

class TowerTabs extends HTMLElement implements TowerTabsElement {
  static observedAttributes = Object.keys(elements['tower-tabs'].attributes)
  #inner?: UiTabsElement
  #tabs = ''
  /** Whether the element is applying a value a render wrote, which the SDK reports as a change: it fires none. */
  #writing = false

  connectedCallback() {
    if (this.#inner) return
    this.innerHTML = PARTS
    const inner = this.querySelector<UiTabsElement>('ui-tabs')!
    this.#inner = inner
    this.addEventListener('valuechange', (e) => this.#writing && e.target === inner && e.stopImmediatePropagation(), { capture: true })
    for (const name of TowerTabs.observedAttributes) this.#sync(inner, name)
    relay(inner, this, ['valuechange'])
  }

  attributeChangedCallback(name: string, was: string | null, value: string | null) {
    if (this.#inner && was !== value) this.#sync(this.#inner, name)
  }

  #sync(inner: UiTabsElement, name: string) {
    const value = this.getAttribute(name)
    if (name === 'tabs') this.#draw(inner, value ?? '[]')
    else if (name === 'value') this.#write(inner, value ?? this.#first())
    else if (name === 'label') inner.querySelector('ui-tabs-list')!.setAttribute('aria-label', value ?? '')
    else inner.setAttribute('orientation', value === 'vertical' ? 'vertical' : 'horizontal')
  }

  /**
   * The tabs and their panels as `json` says, each kept tab and its panel the same elements, in its order. Only a panel
   * out of its place is moved: a frame in a moved panel loads its page again.
   */
  #draw(inner: UiTabsElement, json: string) {
    if (json === this.#tabs) return
    this.#tabs = json
    const tabs = JSON.parse(json) as Tab[]
    const list = inner.querySelector('ui-tabs-list')!
    const panels = inner.querySelector('[data-tower-tabs="panels"]')!
    const kept = new Set(tabs.map((t) => t.value))
    for (const el of [...list.children, ...panels.children]) if (!kept.has(el.getAttribute('value')!)) el.remove()
    for (const [i, t] of tabs.entries()) {
      const tab = byValue(list, 'ui-tabs-tab', t.value) ?? Object.assign(document.createElement('ui-tabs-tab'), { innerHTML: '<button type="button"></button>' })
      tab.setAttribute('value', t.value)
      tab.toggleAttribute('disabled', !!t.disabled)
      tab.querySelector('button')!.textContent = t.label
      if (list.children[i] !== tab) list.insertBefore(tab, list.children[i] ?? null)
      const panel = byValue(panels, 'ui-tabs-panel', t.value) ?? Object.assign(document.createElement('ui-tabs-panel'), { innerHTML: '<div data-tower-tabs="panel"></div>' })
      panel.setAttribute('value', t.value)
      panel.setAttribute('keep-mounted', '')
      if (panels.children[i] !== panel) panels.insertBefore(panel, panels.children[i] ?? null)
    }
    this.#write(inner, this.getAttribute('value') ?? this.#first())
  }

  #first(): string | null {
    return (JSON.parse(this.#tabs || '[]') as Tab[])[0]?.value ?? null
  }

  #write(inner: UiTabsElement, value: string | null) {
    if (inner.value === value) return
    this.#writing = true
    try {
      inner.value = value
    } finally {
      this.#writing = false
    }
  }

  panel(value: string): HTMLElement {
    const panels = this.#inner?.querySelector('[data-tower-tabs="panels"]')
    if (!panels) throw new Error('<tower-tabs> has panels only once it is in the page')
    const panel = byValue(panels, 'ui-tabs-panel', value)
    if (!panel) throw new Error(`<tower-tabs> has no tab "${value}": its tabs attribute names each tab a panel is asked for`)
    return panel.querySelector<HTMLElement>('[data-tower-tabs="panel"]')!
  }

  get value() {
    return (this.#inner?.value as string | null | undefined) ?? null
  }
  get api() {
    return this.#inner?.api
  }
}

customElements.define('tower-tabs', TowerTabs)
