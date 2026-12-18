/**
 * The tower's collapsible, served as `/lib-ui/collapsible.js`. Importing it defines two elements: `<tower-collapsible>`,
 * a part of a page that folds away, its panel hidden while folded, and `<tower-collapsible-button>`, around the page's
 * own button anywhere in its always-shown part, which folds and unfolds it. Enter and Space, `aria-expanded` and
 * `aria-controls` on the button, focus back on the button when the panel folds with focus inside, and the panel's
 * height measured for its animation are the SDK's.
 *
 * A page writes the tags and their attributes only and marks `<tower-collapsible>` `data-owned="children"`, since it
 * moves its children into its parts at connect: its last element child is the panel, every child before it the part
 * that always shows. It keeps what it is given, so a view redraws each part by its id. `<tower-collapsible-button>` is
 * the SDK's collapsible trigger under the tower's tag: it binds the page's button inside it, which the SDK writes its
 * ARIA on, so the button is marked `data-owned="attributes"`.
 */
import type { UiCollapsibleElement } from '@ui-sdk/web'
import { collapsible, createParts, relay, wrappedButton } from './sdk.ts'
import type { ElementContract } from './contract.d.ts'

/** What each element takes, fires and shows. */
export const elements = {
  'tower-collapsible': {
    attributes: {
      open: 'Present while it is unfolded: where it starts, and live. A render that writes it follows `openchange`, as a viewer folds and unfolds it.',
    },
    properties: {
      open: 'Whether it is unfolded. Setting it folds or unfolds it and fires no `openchange`.',
    },
    events: {
      openchange: '`detail.value`: whether it unfolds or folds, `detail.reason` why (`trigger-press`, `find-in-page`). `preventDefault()` keeps it as it is. One fired by an element inside it (a menu, a combobox) bubbles through it too: a listener on it checks `e.target` to hear its own alone, and before any `preventDefault()`, which would refuse the change of the element inside too.',
    },
    states: {
      open: 'While it is unfolded.',
    },
  },
  'tower-collapsible-button': {
    attributes: {},
    properties: {},
    events: {},
    states: {},
  },
} satisfies Record<string, ElementContract>

const OWNED = 'attributes'

/** A `<tower-collapsible>` as a script uses it. */
export type TowerCollapsibleElement = HTMLElement & {
  open: boolean
}

declare global {
  interface HTMLElementTagNameMap {
    'tower-collapsible': TowerCollapsibleElement
    'tower-collapsible-button': HTMLElement
  }
}

class TowerCollapsible extends HTMLElement implements TowerCollapsibleElement {
  static observedAttributes = ['open']
  #internals = this.attachInternals()
  #inner?: UiCollapsibleElement

  connectedCallback() {
    if (this.#inner) return
    const panel = this.lastElementChild
    if (!panel || this.children.length < 2) throw new Error('<tower-collapsible> holds the part that always shows, with a <tower-collapsible-button>, then its panel as its last element child')
    this.#checkMarks()
    const open = this.hasAttribute('open')
    const inner = document.createElement('ui-collapsible') as UiCollapsibleElement
    const part = document.createElement('ui-collapsible-panel')
    if (open) inner.setAttribute('open', '')
    else part.hidden = true
    part.append(panel)
    inner.append(...this.childNodes, part)
    this.append(inner)
    this.#inner = inner
    relay(inner, this, ['openchange'])
    new MutationObserver(() => this.#show()).observe(inner, { attributes: true, attributeFilter: ['data-open'] })
    new MutationObserver(() => this.#checkMarks()).observe(inner, { childList: true, subtree: true })
    this.#show()
  }

  attributeChangedCallback(_name: string, was: string | null, value: string | null) {
    if (this.#inner && (was === null) !== (value === null)) this.open = value !== null
  }

  /** Every button its page drew in a `<tower-collapsible-button>` carries the mark that keeps what the SDK writes on it. */
  #checkMarks() {
    for (const host of this.querySelectorAll('tower-collapsible-button')) {
      const button = wrappedButton(host as HTMLElement)
      if (button && button.getAttribute('data-owned') !== OWNED) throw new Error(`<tower-collapsible-button>: its button is redrawn by its page and written on by the collapsible, so mark it data-owned="${OWNED}"`)
    }
  }

  #show() {
    if (this.#inner!.hasAttribute('data-open')) this.#internals.states.add('open')
    else this.#internals.states.delete('open')
  }

  get open() {
    return this.#inner ? this.#inner.open : this.hasAttribute('open')
  }
  set open(open: boolean) {
    if (!this.#inner) throw new Error('<tower-collapsible> folds and unfolds only once it is in the page')
    if (this.#inner.open !== open) this.#inner.open = open
  }
}

customElements.define('tower-collapsible', TowerCollapsible)

/** The SDK's collapsible is the root its trigger looks for around it. */
createParts(collapsible, {
  root: 'ui-collapsible',
  trigger: { tag: 'tower-collapsible-button', target: wrappedButton, display: 'contents' },
})
