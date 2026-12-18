/**
 * The tower's drawer, served as `/lib-ui/drawer.js`. Importing it defines `<tower-drawer>`: a sheet over the page from
 * one of its edges, for acting in on a touch screen as a popover is beside a button on a fine pointer. Its backdrop,
 * its drag and fling back to its edge, its focus (onto the sheet as it opens, kept inside while it is open, back where
 * it was once it closes), Escape, a press outside and the page made inert are the SDK's; a title names it and a grip
 * shows a bottom or top sheet can be dragged.
 *
 * A page writes the tag and its attributes only, marks it `data-owned="children"`, since it builds its parts inside
 * itself, and puts what it shows in its `body`.
 */
import type { UiDrawerElement } from '@ui-sdk/web'
import { relay } from './sdk.ts'
import type { ElementContract } from './contract.d.ts'

/** What the element takes, fires and shows. */
export const elements = {
  'tower-drawer': {
    attributes: {
      label: 'Its title, drawn at its top, which names it to a screen reader.',
      side: 'The edge it comes from: `bottom`, the default, `top`, `left` or `right`. A bottom or top sheet is as tall as what it holds, at most most of the window; a side one is the window’s height.',
    },
    properties: {
      open: 'Whether it is open. Set it to open or close it: opened, it takes focus itself, Tab going on to its body; closed, focus goes back to where it was.',
      body: 'The element it shows: put its content here. It fills the sheet under the title and scrolls inside it when its content is taller; a drag that starts on it scrolls it first, then moves the sheet.',
    },
    events: {
      openchange: '`detail.value`: whether it opens or closes, `detail.reason` why (`escape-key`, `outside-press`, `swipe`, `close-press`). `preventDefault()` keeps it as it is. Setting `open` fires none. One fired by an element inside it (a menu, a combobox) bubbles through it too: a listener on it checks `e.target` to hear its own alone, and before any `preventDefault()`, which would refuse the change of the element inside too.',
      opened: 'It opened, however: its `open` set, or the viewer. Bubbles, so a renderer hears every drawer a view opens inside its own element, as one with history gives each an entry of its own. @since 2.77',
      closed: 'It closed, however: its `open` set, or the viewer (Escape, a press outside, a swipe). Bubbles. @since 2.77',
    },
    states: {},
  },
} satisfies Record<string, ElementContract>

/** Its parts. It opens focused itself, so a touch raises no keyboard and reading starts at the top. */
const PARTS = `<ui-drawer><ui-drawer-backdrop hidden></ui-drawer-backdrop><ui-drawer-content initial-focus="content" hidden>
  <div data-tower-drawer="grip" aria-hidden="true"></div><ui-drawer-title></ui-drawer-title><div data-tower-drawer="body"></div>
</ui-drawer-content></ui-drawer>`

const SIDES = ['bottom', 'top', 'left', 'right']

/** A `<tower-drawer>` as a script uses it. */
export type TowerDrawerElement = HTMLElement & {
  open: boolean
  readonly body: HTMLElement
}

declare global {
  interface HTMLElementTagNameMap {
    'tower-drawer': TowerDrawerElement
  }
}

class TowerDrawer extends HTMLElement implements TowerDrawerElement {
  static observedAttributes = ['label', 'side']
  #inner?: UiDrawerElement
  #body?: HTMLElement
  #open = false
  /** Whether it last said it was open. */
  #was = false

  connectedCallback() {
    if (this.#inner) return
    this.innerHTML = PARTS
    const inner = this.querySelector<UiDrawerElement>('ui-drawer')!
    this.#inner = inner
    this.#body = this.querySelector<HTMLElement>('[data-tower-drawer="body"]')!
    this.#title()
    this.#side()
    relay(inner, this, ['openchange'])
    inner.addEventListener('openchange', (e) => {
      const { value } = (e as CustomEvent<{ value: boolean }>).detail
      if (e.target === inner && !e.defaultPrevented) this.#told(value)
    })
    if (this.#open) inner.open = true
  }

  /** Says it opened or closed, once per change, however it came. */
  #told(open: boolean) {
    if (open === this.#was) return
    this.#was = open
    this.dispatchEvent(new Event(open ? 'opened' : 'closed', { bubbles: true }))
  }

  attributeChangedCallback(name: string) {
    if (name === 'label') this.#title()
    else this.#side()
  }

  #title() {
    const title = this.querySelector('ui-drawer-title')
    if (title) title.textContent = this.getAttribute('label') ?? ''
  }

  #side() {
    const side = this.getAttribute('side') ?? 'bottom'
    if (!SIDES.includes(side)) throw new Error(`<tower-drawer side="${side}">: a drawer comes from one of ${SIDES.join(', ')}`)
    this.#inner?.setAttribute('side', side)
  }

  get body(): HTMLElement {
    if (!this.#body) throw new Error('<tower-drawer> has a body only once it is in the page')
    return this.#body
  }

  get open() {
    return this.#inner ? this.#inner.open : this.#open
  }
  set open(open: boolean) {
    this.#open = open
    if (this.#inner) this.#inner.open = open
    this.#told(open)
  }
}

customElements.define('tower-drawer', TowerDrawer)
