/**
 * The tower's popover, served as `/lib-ui/popover.js`. Importing it defines two elements: `<tower-popover>`, a panel
 * beside the button that opened it, or beside what code opens it at (a text selection), for reading or acting in while
 * the page stays usable; and
 * `<tower-popover-button>`, around the page's own button, which opens it. Placement beside the button, Escape, a press
 * outside, a press into a frame, focus leaving it and focus back to the button are the SDK's.
 *
 * A page writes the tags and their attributes only, marks `<tower-popover>` `data-owned="children"`, since it builds
 * its parts inside itself, and puts what it shows in its `body`. `<tower-popover-button>` is the SDK's popover trigger
 * under the tower's tag: it binds the page's button inside it, which the SDK writes its ARIA and its CSS anchor on. The
 * button is drawn and redrawn like any other, marked `data-owned="attributes"` so a redraw keeps what the SDK wrote.
 */
import type { UiPopoverElement } from '@ui-sdk/web'
import { createParts, popover, relay, wrappedButton } from './sdk.ts'
import type { ElementContract } from './contract.d.ts'

/** What each element takes, fires and shows. */
export const elements = {
  'tower-popover': {
    attributes: {
      id: 'Required: the name its buttons give in `for`.',
      label: 'Its accessible name.',
      side: 'The side of its button it opens on: `bottom`, the default, `top`, `left` or `right`. It flips when there is no room.',
      align: 'How it lines up with its button along that side: `start`, `center`, the default, or `end`.',
      offset: 'The gap between it and what it opens beside, in pixels: 4 when absent.',
      'initial-focus': 'Where the focus goes as it opens: `none` leaves it where it is, as a popover over a selection must; absent, its first focusable element, or itself.',
      presentation: '`auto`: a sheet from the bottom of a small touch screen, decided each time it opens, a popover beside its button elsewhere; `sheet`: always a sheet. A sheet is modal and can be swiped down to close. @since 2.%NEXT:tower%',
    },
    properties: {
      open: 'Whether it is open. Set it to open it beside its first button drawn, or to close it; setting it fires no `openchange`.',
      body: 'The element it shows: put its content here, drawn whether it is open or not. It scrolls inside the popover when its content is taller than the room beside its button.',
      openFrom: '`openFrom(element)`: opens it beside `element`, any element in the page; resolves once it closes.',
      openAt: "`openAt(anchor)`: opens it beside `anchor`, an element or anything with a `getBoundingClientRect()` (a text selection's place), read again on every animation frame while it is open, so it follows what moves; resolves once it closes. A popover opened only this way needs no button.",
    },
    events: {
      openchange: '`detail.value`: whether it opens or closes, `detail.reason` why (`trigger-press`, `escape-key`, `outside-press`, `focus-out`, `window-blur`, `anchor-hidden`, `swipe`). `preventDefault()` keeps it as it is. One fired by an element inside it (a menu, a combobox) bubbles through it too: a listener on it checks `e.target` to hear its own alone, and before any `preventDefault()`, which would refuse the change of the element inside too.',
      opened: 'It opened as a sheet, however: its button, `open`, `openFrom` or `openAt`. Bubbles, as `<tower-drawer>`\'s does, so a renderer with history gives the sheet an entry of its own; beside its button it says none. @since 2.%NEXT:tower%',
      closed: 'The sheet it opened as closed, however: its `open` set, or the viewer (Escape, a press outside, a swipe). Bubbles. @since 2.%NEXT:tower%',
    },
    states: {},
  },
  'tower-popover-button': {
    attributes: {
      for: 'The id of the `<tower-popover>` it opens. Its button, the first inside it, is marked `data-owned="attributes"`; while the popover is open beside it, the button has `aria-expanded="true"`.',
    },
    properties: {},
    events: {},
    states: {},
  },
} satisfies Record<string, ElementContract>

/**
 * Its parts: the content, kept in the page while closed, holding the body the page fills. The grip and the title show
 * only while it presents as a sheet, as a `<tower-drawer>`'s do; the title repeats its `label`, which already names it
 * to a screen reader.
 */
const parts = (id: string) =>
  `<ui-popover id="${id}--ui"><ui-popover-content id="${id}--content" side-offset="${OFFSET}" collision-padding="8" keep-mounted hidden>` +
  `<div data-tower-popover="grip" aria-hidden="true"></div><div data-tower-popover="title" aria-hidden="true"></div><div data-tower-popover="body"></div></ui-popover-content></ui-popover>`

/** A part of the SDK's popover, as its trigger registers with the popover that owns it: the element it binds. */
type Part = { el: Element }

/**
 * The SDK root inside a `<tower-popover>`, where its buttons' parts register. `register` and `unregister` are the SDK's
 * internals, not its documented API, and an SDK bump may rename them: `tool:lib-ui` then fails in the popover scene, at
 * its first `opened` step for `register` (no button binds) and at `bound`, after `drawAnew`, for `unregister`.
 */
type Registry = { register(part: Part): void; unregister(part: Part): void }

const OWNED = 'attributes'

/** What it opens beside: an element, or anything that says where it is, as a text selection's range does. */
type Anchor = Element | { getBoundingClientRect(): DOMRect }

/** Its attributes that its content takes under another name. */
const COPIED_AS: Record<string, string> = { label: 'aria-label', offset: 'side-offset' }

/** Its attributes that the SDK's root takes, not its content. */
const ON_ROOT = new Set(['presentation'])

/** The gap beside what it opens from, when its `offset` says none. */
const OFFSET = '4'

/** A `<tower-popover>` as a script uses it. */
export type TowerPopoverElement = HTMLElement & {
  open: boolean
  readonly body: HTMLElement
  openFrom(element: Element): Promise<unknown>
  openAt(anchor: Element | { getBoundingClientRect(): DOMRect }): Promise<unknown>
}

declare global {
  interface HTMLElementTagNameMap {
    'tower-popover': TowerPopoverElement
    'tower-popover-button': HTMLElement
  }
}

class TowerPopover extends HTMLElement implements TowerPopoverElement {
  static observedAttributes = ['label', 'side', 'align', 'offset', 'initial-focus', 'presentation']
  #inner?: UiPopoverElement & Registry
  #content?: HTMLElement
  #body?: HTMLElement
  #open = false
  /** Whether it last said it was open as a sheet. */
  #was = false
  /** Its buttons' parts that registered before it built its SDK root. */
  #early = new Set<Part>()

  connectedCallback() {
    if (this.#inner) return
    if (!this.id) throw new Error('<tower-popover> needs an id: its buttons name it with for="<id>"')
    this.innerHTML = parts(this.id)
    const inner = this.querySelector<UiPopoverElement & Registry>('ui-popover')!
    this.#inner = inner
    this.#content = this.querySelector<HTMLElement>('ui-popover-content')!
    this.#body = this.querySelector<HTMLElement>('[data-tower-popover="body"]')!
    for (const name of TowerPopover.observedAttributes) this.#copy(name)
    relay(inner, this, ['openchange'])
    inner.addEventListener('openchangecomplete', (e) => {
      if (e.target === inner) this.#told(inner.open && this.#content!.dataset.presentation === 'sheet')
    })
    for (const part of this.#early) inner.register(part)
    this.#early.clear()
    if (this.#open) void this.#openBeside(this.#firstButton())
  }

  attributeChangedCallback(name: string, was: string | null, value: string | null) {
    if (this.#inner && was !== value) this.#copy(name)
  }

  /** Says it opened or closed as a sheet, once per change, however it came: only a sheet is a place Back closes. */
  #told(open: boolean) {
    if (open === this.#was) return
    this.#was = open
    this.dispatchEvent(new Event(open ? 'opened' : 'closed', { bubbles: true }))
  }

  #copy(name: string) {
    const value = this.getAttribute(name)
    const target = ON_ROOT.has(name) ? this.#inner! : this.#content!
    const as = COPIED_AS[name] ?? name
    if (name === 'label') this.querySelector('[data-tower-popover="title"]')!.textContent = value ?? ''
    if (value === null && name === 'offset') target.setAttribute(as, OFFSET)
    else if (value === null) target.removeAttribute(as)
    else target.setAttribute(as, value)
  }

  /**
   * A `<tower-popover-button>` naming it registers its button here, as an SDK trigger does with the popover that owns
   * it: the SDK root inside takes it.
   */
  register(part: Part) {
    if (part.el.getAttribute('data-owned') !== OWNED) {
      throw new Error(`<tower-popover-button for="${this.id}">: its button is redrawn by its page and written on by the popover, so mark it data-owned="${OWNED}"`)
    }
    if (this.#inner) this.#inner.register(part)
    else this.#early.add(part)
  }

  unregister(part: Part) {
    if (this.#early.delete(part)) return
    this.#inner?.unregister(part)
  }

  /** The first of its buttons that is drawn, in this page. */
  #firstButton(): Element | undefined {
    const root = this.getRootNode() as Document | ShadowRoot
    for (const host of root.querySelectorAll(`tower-popover-button[for="${CSS.escape(this.id)}"]`)) {
      const button = wrappedButton(host as HTMLElement)
      if (button?.getClientRects().length) return button
    }
    return undefined
  }

  #openBeside(anchor: Anchor | undefined) {
    return this.#inner!.api.open(anchor ? { anchor } : {})
  }

  #opened(anchor: Anchor) {
    if (!this.#inner) throw new Error(`<tower-popover id="${this.id}"> opens only once it is in the page`)
    return this.#openBeside(anchor)
  }

  openFrom(element: Element) {
    return this.#opened(element)
  }

  openAt(anchor: Anchor) {
    return this.#opened(anchor)
  }

  get body(): HTMLElement {
    if (!this.#body) throw new Error('<tower-popover> has a body only once it is in the page')
    return this.#body
  }

  get open() {
    return this.#inner ? this.#inner.open : this.#open
  }
  set open(open: boolean) {
    this.#open = open
    if (!this.#inner || this.#inner.open === open) return
    if (open) void this.#openBeside(this.#firstButton())
    else this.#inner.open = false
  }
}

customElements.define('tower-popover', TowerPopover)

/** The SDK's popover is the root its trigger looks for by `for`; `<tower-popover>`, holding one, is an owner too. */
createParts(popover, {
  root: 'ui-popover',
  trigger: { tag: 'tower-popover-button', target: wrappedButton, display: 'contents', owners: ['tower-popover'] },
})
