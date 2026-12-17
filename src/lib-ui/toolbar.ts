/**
 * The tower's toolbar, served as `/lib-ui/toolbar.js`. Importing it defines two elements: `<tower-toolbar>`, a row of
 * buttons that is one tab stop, the arrow keys, Home and End moving between them; and `<tower-toolbar-button>`, around
 * each of the page's own buttons in it. The focus moving between them is the SDK's.
 *
 * A page writes the tags and their attributes only, marks `<tower-toolbar>` `data-owned="children"`, since it builds
 * its parts inside itself, and puts its buttons in its `body`, each inside a `<tower-toolbar-button>`. The SDK writes
 * on each button (its `tabindex` above all), so a button is marked `data-owned="attributes"` and a redraw keeps what the
 * SDK wrote.
 */
import { createParts, toolbar, wrappedButton } from './sdk.ts'
import type { ElementContract } from './contract.d.ts'

type UiToolbarElement = HTMLElementTagNameMap['ui-toolbar']

/** What each element takes, fires and shows. */
export const elements = {
  'tower-toolbar': {
    attributes: {
      label: 'Its accessible name.',
    },
    properties: {
      body: 'The element its buttons go in, each inside a `<tower-toolbar-button>`. It lays them out in a row that wraps.',
      focus: '`focus()`: moves the focus to its button that holds its tab stop: the one focused last, or the first.',
    },
    events: {},
    states: {},
  },
  'tower-toolbar-button': {
    attributes: {},
    properties: {},
    events: {},
    states: {},
  },
} satisfies Record<string, ElementContract>

const OWNED = 'attributes'

/** A `<tower-toolbar>` as a script uses it; its `focus()` goes to the button that holds its tab stop. */
export type TowerToolbarElement = HTMLElement & {
  readonly body: HTMLElement
}

declare global {
  interface HTMLElementTagNameMap {
    'tower-toolbar': TowerToolbarElement
    'tower-toolbar-button': HTMLElement
  }
}

class TowerToolbar extends HTMLElement implements TowerToolbarElement {
  static observedAttributes = ['label']
  #inner?: UiToolbarElement

  connectedCallback() {
    if (this.#inner) return
    this.innerHTML = '<ui-toolbar></ui-toolbar>'
    this.#inner = this.querySelector<UiToolbarElement>('ui-toolbar')!
    this.#label()
  }

  attributeChangedCallback() {
    if (this.#inner) this.#label()
  }

  #label() {
    const label = this.getAttribute('label')
    if (label === null) this.#inner!.removeAttribute('aria-label')
    else this.#inner!.setAttribute('aria-label', label)
  }

  get body(): HTMLElement {
    if (!this.#inner) throw new Error('<tower-toolbar> has a body only once it is in the page')
    return this.#inner
  }

  focus() {
    if (!this.#inner) throw new Error('<tower-toolbar> takes the focus only once it is in the page')
    this.#inner.api.focus()
  }
}

customElements.define('tower-toolbar', TowerToolbar)

/** The page's button inside a `<tower-toolbar-button>`, which must be marked so a redraw keeps what the SDK writes on it. */
const markedButton = (host: HTMLElement) => {
  const button = wrappedButton(host)
  if (button && button.getAttribute('data-owned') !== OWNED) {
    throw new Error(`<tower-toolbar-button>: its button is redrawn by its page and written on by the toolbar, so mark it data-owned="${OWNED}"`)
  }
  return button
}

/** The SDK's toolbar inside a `<tower-toolbar>` is the root each button looks for around it. */
createParts(toolbar, {
  root: 'ui-toolbar',
  button: { tag: 'tower-toolbar-button', target: markedButton, display: 'contents', defaults: { focusableWhenDisabled: true } },
})
