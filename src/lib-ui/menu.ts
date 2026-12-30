/**
 * The tower's menu, served as `/lib-ui/menu.js`. Importing it defines three elements: `<tower-menu>`, one menu a page
 * holds for many subjects, filled for the subject it opens for; `<tower-menu-button>`, the button that opens it for
 * one subject, from the keyboard too: a ⋯ of its own, or the page's button inside it; and `<tower-menu-area>`, around a subject's own markup, where a right-click, the
 * context-menu key or a long press opens it at the pointer. Placement, dismissal, focus and the keys are the SDK's.
 *
 * A page writes the tags and their attributes only, and marks `<tower-menu>` and `<tower-menu-button>`
 * `data-owned="children"`, since each builds its parts inside itself. An area's children stay the page's. A
 * `<tower-menu-button>` drawn with a `<button>` inside opens from that button instead of a ⋯ of its own: its text and
 * look stay the page's, which writes it as any button of its own, and the SDK writes the menu's marks and anchor on it,
 * so a redraw through the morph must leave it be.
 */
import type { MenuData } from '@ui-sdk/web/menu'
import { relay } from './sdk.ts'
import { ICON } from '/lib/view.js'
import type { ElementContract } from './contract.d.ts'

/** What each element takes, fires and shows. */
export const elements = {
  'tower-menu': {
    attributes: {
      id: 'Required: the name its buttons and areas give in `for`.',
      modal: '`pointer`, the default: a press outside closes it and goes no further. `true` also makes the rest of the page inert; `false` lets the press through.',
      loop: 'Arrow keys wrap from the last item to the first.',
      presentation: '`auto`: a sheet from the bottom of a small touch screen, a popover elsewhere; `sheet`: always a sheet.',
    },
    properties: {
      items: "What it offers, as the SDK's `MenuData`: items (`{value, label}`), groups, separators, checkboxes, radio groups and submenus. Set it on `payloadchange`. An item's, checkbox's or radio item's `hint`, the tower's own, describes it whole to a screen reader without naming it, and shows where the viewer reads hints (`tower.prefs`' `hints`, `data-hints` on the root): by default, in a tip beside a popover menu level with the item highlighted, at once on a key and once the pointer rests; with `lines`, and in a sheet or on a touch screen, as a muted line under its label, at most two lines; with `hide`, nowhere. Its backtick spans are drawn as code. An item's or checkbox's `icon`, the tower's own too, is the html of a mark drawn before its label (an `<svg>` of `ICON`), in a column every label of the menu lines up after, and is no part of its name or what typing finds it by. An item's or checkbox's `pin`, `{pinned, to, by?}`, puts a pin at its end that pins it into the place `to` names beside the subject (`the head`) or unpins it, its tip and description saying `by`, who pinned it when it wasn't the viewer, the menu staying open: a pointer target, filled while pinned and shown on the item highlighted, on every pinned one and on every one while ⌥ is held; ⌥↩ does the same on the item highlighted. It is no stop of its own: the item stays one menu item, says ⌥↩ in `aria-keyshortcuts`, is described by whether it is pinned, and a toggle is said in a status. An item without one shows nothing there, and ⌥↩ on it does nothing. Hints, icons and pins are found by value, so items sharing a value share them. (`pin` @since 2.%NEXT:tower%)",
      open: 'Whether it is open.',
      api: "The SDK's menu controller.",
      openAt: '`openAt(payload, anchor)`: opens it for a subject at an element or a point (`{x, y}`), as a right-click on an area does; resolves once it closes.',
    },
    events: {
      payloadchange: '`detail.value`: the subject it is about to open for, on every opening, the same subject again included. Set `items` for it here.',
      action: "`detail.value`: the value of the item chosen. It closes after.",
      checkedchange: "A checkbox item of `items` chosen: `detail.value`, the item's value; `detail.checked`, whether it turns on. `preventDefault()` refuses it. It closes after where the item sets `closeOnSelect`.",
      valuechange: "A radio item of `items` chosen: `detail.value`, the item's value, which its radio group now holds and checks. `preventDefault()` refuses it.",
      openchange: '`detail.value`: whether it opens or closes, `detail.reason` why. `preventDefault()` keeps it as it is.',
      pinchange: "An item's pin pressed, or ⌥↩ on it: `detail.value`, the item's value; `detail.pinned`, whether it is pinned now. `preventDefault()` refuses it. The menu stays open. @since 2.%NEXT:tower%",
    },
    states: {},
  },
  'tower-menu-button': {
    attributes: {
      for: 'The id of the `<tower-menu>` it opens.',
      payload: 'The subject it opens the menu for.',
      label: "The button's accessible name: `Menu` when absent on its own ⋯; a page's button keeps its own when absent.",
    },
    properties: {},
    events: {},
    states: {},
  },
  'tower-menu-area': {
    attributes: {
      for: 'The id of the `<tower-menu>` it opens.',
      payload: 'The subject it opens the menu for.',
    },
    properties: {},
    events: {},
    states: {
      open: 'While its menu is open for its subject, however it was opened.',
    },
  },
} satisfies Record<string, ElementContract>

/** Whether an item is pinned somewhere beside the menu's subject, that place's words (`the head`), and who pinned it when it wasn't the viewer (`pinned by your config`). */
type MenuPin = { pinned: boolean; to: string; by?: string }

/** An item of a `<tower-menu>`. `value`: what `action` says as it is chosen; `hint`: a muted line under its label; `icon`: the html of a mark before it; `pin`: a pin at its end; `shortcut`: the chord shown beside it, which runs it; `destructive`: drawn as what can't be undone. */
type MenuItem = { type?: 'item'; value: string; label: string; hint?: string; icon?: string; pin?: MenuPin; disabled?: boolean; keywords?: string[]; shortcut?: string; destructive?: boolean; closeOnSelect?: boolean }

/** A box that says whether it is `checked`, `defaultChecked` where the page doesn't keep it. */
type MenuCheckbox = { type: 'checkbox'; value: string; label: string; hint?: string; icon?: string; pin?: MenuPin; checked?: boolean; defaultChecked?: boolean; disabled?: boolean; closeOnSelect?: boolean }

/** Items one of which is chosen: `value`, or `defaultValue` where the page doesn't keep it. */
type MenuRadioGroup = { type: 'radio-group'; name: string; label?: string; value?: string | null; defaultValue?: string | null; items: { value: string; label: string; hint?: string; disabled?: boolean }[] }

/** What a `<tower-menu>` offers, in order: an item, a plain string for one whose value and label are the string, a separator, a checkbox, a radio group, and a group or a submenu of the same. */
export type TowerMenuData = (string | MenuItem | { type: 'separator' } | MenuCheckbox | MenuRadioGroup | { type: 'group'; label?: string; items: TowerMenuData } | { type: 'submenu'; label: string; items: TowerMenuData; disabled?: boolean })[]

/** What the tower draws on an item beside what the SDK does: its hint, its icon and its pin. */
type Extras = { hint?: string; icon?: string; pin?: MenuPin }

/** The hint, icon and pin of each item of `items` that has any, by its value. */
const extrasOf = (items: TowerMenuData, into = new Map<string, Extras>()): Map<string, Extras> => {
  for (const item of items) {
    if (typeof item === 'string') continue
    if ('items' in item) extrasOf(item.items as TowerMenuData, into)
    else if ('value' in item && (item.hint || ('icon' in item && item.icon) || ('pin' in item && item.pin))) {
      into.set(item.value, { hint: item.hint || undefined, icon: ('icon' in item && item.icon) || undefined, pin: ('pin' in item && item.pin && { ...item.pin }) || undefined })
    }
  }
  return into
}

/**
 * `hint` as runs of text and code: a run of backticks opens code that the next run of as many closes, as in markdown's
 * code spans; a run nothing closes is code itself, with the word it opens (a fence named in prose: ```json).
 */
const hintSpans = (hint: string): { code: boolean; text: string }[] => {
  const runs = [...hint.matchAll(/`+/g)]
  const spans: { code: boolean; text: string }[] = []
  let at = 0
  for (const [n, run] of runs.entries()) {
    if (run.index < at) continue
    const close = runs.find((other, m) => m > n && other[0].length === run[0].length)
    spans.push({ code: false, text: hint.slice(at, run.index) })
    const end = close ? close.index + close[0].length : run.index + /^`+[^\s`]*/.exec(hint.slice(run.index))![0].length
    spans.push({ code: true, text: close ? hint.slice(run.index + run[0].length, close.index) : hint.slice(run.index, end) })
    at = end
  }
  spans.push({ code: false, text: hint.slice(at) })
  return spans.filter((span) => span.text)
}

/** The hint each line or tip, or the icon each icon part, was last drawn from. */
const drawnFrom = new WeakMap<Element, string>()

/** The menu or submenu each hint tip was last shown above: a tip moving to another is shown again, to stand above it. */
const tipOver = new WeakMap<Element, Element>()

/** `items` as the SDK takes them: without their hints, icons and pins. */
const bare = (items: TowerMenuData): MenuData =>
  items.map((item) => {
    if (typeof item === 'string') return item
    if ('items' in item) return { ...item, items: bare(item.items as TowerMenuData) } as MenuData[number]
    if (!('hint' in item) && !('icon' in item) && !('pin' in item)) return item
    const { hint: _, icon: __, pin: ___, ...entry } = item as MenuItem
    return entry
  })

type Box = { left: number; top: number; right: number; bottom: number }

/** How long the pointer rests on a row before its hint shows beside the menu; a key shows it at once. */
const TIP_REST_MS = 300
/** Space between the tip and the menu, and the least between the tip and the viewport's edge. */
const TIP_GAP = 6
const TIP_MARGIN = 8

/**
 * Where the hint tip of the row at `row` stands by the menu at `menu`, for a tip `width` by `height` in a viewport
 * `view`: after the menu's right edge, else before its left one, its top level with the row's, inside the viewport.
 */
const besideMenu = (menu: Box, row: Box, width: number, height: number, view: { width: number; height: number }) => {
  const after = menu.right + TIP_GAP
  const left = after + width <= view.width - TIP_MARGIN ? after : Math.max(TIP_MARGIN, menu.left - TIP_GAP - width)
  return { left, top: Math.max(TIP_MARGIN, Math.min(row.top, view.height - TIP_MARGIN - height)) }
}

/** The id of the SDK menu inside a `<tower-menu>`: its triggers name it. */
const innerId = (id: string) => `${id}--ui`

/** The parts a data menu copies for its items: a checkbox item shows its check, a radio item the check of the one chosen. */
const PARTS =
  '<template><ui-menu-checkbox-item><ui-menu-item-indicator></ui-menu-item-indicator></ui-menu-checkbox-item>' +
  '<ui-menu-radio-item><ui-menu-item-indicator></ui-menu-item-indicator></ui-menu-radio-item></template>'

/** Each area's internals, through which its menu marks it open. */
const areaStates = new WeakMap<Element, CustomStateSet>()

/** A `<tower-menu>` as a script uses it. */
export type TowerMenuElement = HTMLElement & {
  items: TowerMenuData
  readonly open: boolean
  openAt(payload: string, anchor: Element | { x: number; y: number }): Promise<unknown>
  /** `undefined` until it is in the page. What the tower itself calls on it: the rest of the SDK's controller is there as the page runs, for a page that casts it, and may change with the SDK. */
  readonly api: { close(): void; getPayload(): unknown } | undefined
}

declare global {
  interface HTMLElementTagNameMap {
    'tower-menu': TowerMenuElement
    'tower-menu-button': HTMLElement
    'tower-menu-area': HTMLElement
  }
}

class TowerMenu extends HTMLElement implements TowerMenuElement {
  static observedAttributes = ['modal', 'loop', 'presentation']
  #inner?: HTMLElementTagNameMap['ui-menu']
  #items?: TowerMenuData
  #extras = new Map<string, Extras>()
  /** The SDK renders items as the menu and its submenus open: each rendered item gets its hint and icon as it appears. */
  #rendered = new MutationObserver(() => this.#describe())
  /** The row highlighted, by a key or under the pointer, moves the hint tip to it. */
  #highlights = new MutationObserver(() => this.#follow())

  connectedCallback() {
    if (this.#inner) return
    if (!this.id) throw new Error('<tower-menu> needs an id: its buttons and areas name it with for="<id>"')
    const inner = document.createElement('ui-menu')
    inner.id = innerId(this.id)
    inner.innerHTML = PARTS
    for (const name of TowerMenu.observedAttributes) this.#copy(inner, name)
    this.append(inner)
    this.#inner = inner
    if (this.#items) inner.items = bare(this.#items)
    this.#rendered.observe(inner, { childList: true, subtree: true })
    this.#highlights.observe(inner, { subtree: true, attributeFilter: ['data-highlighted'] })
    inner.addEventListener('keydown', (e) => ((this.#byKey = true), this.#key(e)), { capture: true })
    inner.addEventListener('keyup', (e) => this.#key(e), { capture: true })
    inner.addEventListener('pointermove', () => this.#rest(), { capture: true })
    inner.addEventListener('scroll', () => this.#tipShown && this.#follow(), { capture: true })
    inner.addEventListener('openchange', (event) => {
      const { value, event: cause } = (event as CustomEvent<{ value: boolean; event?: Event }>).detail
      if (event.defaultPrevented) return
      this.#byKey = cause?.type.startsWith('key') ?? false
      if (!value) this.#hideTip(), this.removeAttribute('data-alt')
    })
    inner.addEventListener('payloadchange', () => (this.#announced = true))
    inner.addEventListener('openchange', (event) => this.#announce(event as CustomEvent<{ value: boolean; reason: string }>), { capture: true })
    relay(inner, this, ['payloadchange', 'action', 'openchange'])
    inner.addEventListener('checkedchange', (event) => this.#checked(event as CustomEvent<{ value: boolean }>), { capture: true })
    inner.addEventListener('valuechange', (event) => this.#chose(event as CustomEvent<{ value: unknown }>), { capture: true })
    inner.addEventListener('openchange', (event) => {
      if (!event.defaultPrevented) this.#mark(event.detail.value ? (inner.api.getPayload() as string | undefined) : undefined)
    })
    inner.addEventListener('payloadchange', (event) => {
      if (!event.defaultPrevented && inner.open) this.#mark(event.detail.value as string | undefined)
    })
  }

  attributeChangedCallback(name: string, was: string | null, value: string | null) {
    if (this.#inner && was !== value) this.#copy(this.#inner, name)
  }

  /** Whether this opening has said its subject: the SDK says it only when it changes. */
  #announced = false

  /**
   * An opening for the subject the menu was last filled for, said as a `payloadchange` too, before the opening's
   * `openchange`, so its owner fills it as the page stands now.
   */
  #announce(event: CustomEvent<{ value: boolean; reason: string }>) {
    if (event.detail.value && !this.#announced) {
      const detail = { value: this.#inner!.api.getPayload(), reason: event.detail.reason }
      this.dispatchEvent(new CustomEvent('payloadchange', { detail, bubbles: true }))
    }
    this.#announced = event.detail.value
  }

  /** A checkbox item's own `checkedchange`, which doesn't bubble, fired again on the menu with the item's value. */
  #checked(event: CustomEvent<{ value: boolean }>) {
    const item = event.target as Element
    const detail = { value: item.getAttribute('value'), checked: event.detail.value }
    if (!this.dispatchEvent(new CustomEvent('checkedchange', { detail, cancelable: event.cancelable, bubbles: true }))) event.preventDefault()
  }

  /** A radio group's own `valuechange`, which doesn't bubble, fired again on the menu with the radio item chosen. */
  #chose(event: CustomEvent<{ value: unknown }>) {
    if (!(event.target as Element).matches('ui-menu-radio-group')) return
    const detail = { value: event.detail.value }
    if (!this.dispatchEvent(new CustomEvent('valuechange', { detail, cancelable: event.cancelable, bubbles: true }))) event.preventDefault()
  }

  /**
   * Each rendered item with a value shows its icon before its label (`#iconOf`) and its hint as a line under it, and an
   * item without either shows none. The
   * line is hidden from the item's name and is its description instead, whole while the line shows at most two lines.
   * Its backtick spans are drawn as `<code>`. Items are found by tag: the SDK marks a part's
   * `data-slot` after rendering it. The line's id encodes the value, which may hold the whitespace an id list splits on.
   * A pass changes only what differs, so the observer's own writes end there.
   */
  #describe() {
    for (const item of this.#inner?.querySelectorAll(':is(ui-menu-item, ui-menu-checkbox-item, ui-menu-radio-item)[value]') ?? []) {
      const value = item.getAttribute('value')!
      const { hint, icon, pin } = this.#extras.get(value) ?? {}
      this.#iconOf(item, icon)
      const described = [this.#lineOf(item, value, hint), this.#pinOf(item as HTMLElement, value, pin)].filter((id) => id !== undefined).join(' ')
      if (described && item.getAttribute('aria-describedby') !== described) item.setAttribute('aria-describedby', described)
      else if (!described && item.hasAttribute('aria-describedby')) item.removeAttribute('aria-describedby')
    }
    if (this.#tipShown) this.#follow()
  }

  /** An item's hint as a line under its label, hidden from its name; its id, which describes the item, or none without a hint. */
  #lineOf(item: Element, value: string, hint: string | undefined) {
    const line = item.querySelector(':scope > small')
    if (hint === undefined) return void line?.remove()
    const id = `${this.id}--hint:${encodeURIComponent(value)}`
    if (line && drawnFrom.get(line) === hint && line.id === id) return id
    const shown = line ?? item.appendChild(document.createElement('small'))
    shown.id = id
    shown.setAttribute('aria-hidden', 'true')
    shown.replaceChildren(...hintSpans(hint).map((span) => (span.code ? Object.assign(document.createElement('code'), { textContent: span.text }) : span.text)))
    drawnFrom.set(shown, hint)
    return id
  }

  /**
   * An item's pin at its end: a pointer target that pins the item beside the subject or unpins it, the menu staying open,
   * as ⌥↩ does on the item highlighted. It is no part of the item's name and no stop of its own: the item stays one menu
   * item, says ⌥↩ in `aria-keyshortcuts`, and is described by whether it is pinned. Returns that description's id, or
   * none on an item without a pin.
   */
  #pinOf(item: HTMLElement, value: string, pin: MenuPin | undefined) {
    let part = item.querySelector<HTMLElement>(':scope > [data-pin]')
    if (!pin) {
      part?.remove()
      item.removeAttribute('aria-keyshortcuts')
      item.removeAttribute('data-pinned')
      return
    }
    if (!part) {
      part = document.createElement('span')
      part.dataset.pin = ''
      part.setAttribute('aria-hidden', 'true')
      part.innerHTML = `${ICON.pin}<span class="pin-said"></span>`
      const held = (e: Event) => (e.stopPropagation(), e.preventDefault())
      for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup']) part.addEventListener(type, held)
      part.addEventListener('click', (e) => (held(e), this.#togglePin(value)))
      item.append(part)
    }
    const id = `${this.id}--pin:${encodeURIComponent(value)}`
    if (part.id !== id) part.id = id
    const said = part.querySelector('.pin-said')!
    const by = pin.by ? ` (${pin.by})` : ''
    const text = pin.pinned ? `Pinned to ${pin.to}${by}. Option Enter unpins it.` : `Not pinned to ${pin.to}${by}. Option Enter pins it.`
    if (said.textContent !== text) said.textContent = text
    const tip = `${pin.pinned ? `Unpin from ${pin.to}` : `Pin to ${pin.to}`}${by}`
    if (part.dataset.tip !== tip) part.dataset.tip = tip
    if (item.hasAttribute('data-pinned') !== pin.pinned) item.toggleAttribute('data-pinned', pin.pinned)
    if (item.getAttribute('aria-keyshortcuts') !== 'Alt+Enter') item.setAttribute('aria-keyshortcuts', 'Alt+Enter')
    return id
  }

  /** Toggles the pin of the item `value`, as `pinchange` says first; a listener's `preventDefault()` refuses it. */
  #togglePin(value: string) {
    const pin = this.#extras.get(value)?.pin
    if (!pin) return
    const detail = { value, pinned: !pin.pinned }
    if (!this.dispatchEvent(new CustomEvent('pinchange', { detail, cancelable: true, bubbles: true }))) return
    pin.pinned = detail.pinned
    delete pin.by
    this.#describe()
    const status = (this.#status ??= this.appendChild(Object.assign(document.createElement('span'), { className: 'pin-status', role: 'status' })))
    status.textContent = ''
    queueMicrotask(() => (status.textContent = `${detail.pinned ? 'Pinned to' : 'Unpinned from'} ${pin.to}`))
  }

  /** Where a toggled pin is said to assistive technology. */
  #status?: HTMLElement

  /**
   * ⌥↩ toggles the pin of the item it is pressed on, and on an item without one does nothing: it never runs the item,
   * since a viewer pinning row after row meets rows that can't be pinned. ⌥ held shows every pin.
   */
  #key(e: KeyboardEvent) {
    if (e.key === 'Alt') return this.toggleAttribute('data-alt', e.type === 'keydown')
    if (e.type !== 'keydown' || e.key !== 'Enter' || !e.altKey) return
    e.preventDefault()
    e.stopPropagation()
    const value = (e.target as Element).closest?.('[value]')?.getAttribute('value')
    if (value && this.#extras.get(value)?.pin) this.#togglePin(value)
  }

  /** The tip beside the menu that shows the highlighted row's hint, made the first time one shows. */
  #tip?: HTMLElement
  #tipShown = false
  #tipRest?: ReturnType<typeof setTimeout>
  /** Whether the highlight last moved by a key: the tip then shows at once, not after the pointer rests. */
  #byKey = false

  /**
   * The row whose hint the tip shows, with the menu or submenu it is in: the deepest highlighted item with a hint, in a
   * menu presented as a popover, while the viewer reads hints beside the menu (`data-hints` absent on the root) on a
   * screen with hover. A sheet, a touch screen and the viewer's other choices draw the hint as the row's line.
   */
  #tipAt(): { row: HTMLElement; content: HTMLElement; hint: string } | undefined {
    const doc = this.ownerDocument
    if (doc.documentElement.dataset.hints || !doc.defaultView?.matchMedia('(hover: hover)').matches) return
    const row = [...(this.#inner?.querySelectorAll<HTMLElement>(':is(ui-menu-item, ui-menu-checkbox-item, ui-menu-radio-item)[value][data-highlighted]') ?? [])].at(-1)
    const content = row?.closest<HTMLElement>('[data-slot="menu-content"][data-presentation="popover"]')
    const hint = row && this.#extras.get(row.getAttribute('value')!)?.hint
    return row && content && hint ? { row, content, hint } : undefined
  }

  /** The tip follows the highlight: at once while it shows or after a key, else once the pointer rests. */
  #follow() {
    clearTimeout(this.#tipRest)
    const at = this.#tipAt()
    if (!at) return this.#hideTip()
    if (this.#tipShown || this.#byKey) this.#showTip(at)
    else this.#tipRest = setTimeout(() => this.#rested(), TIP_REST_MS)
  }

  /** The pointer has rested on a row: its hint shows, if the row still has one to show. */
  #rested() {
    this.#tipRest = undefined
    const at = this.#tipAt()
    if (at) this.#showTip(at)
  }

  /** The pointer moving over the menu, before a tip shows, waits for it to rest again. */
  #rest() {
    this.#byKey = false
    if (!this.#tipShown && this.#tipRest !== undefined) this.#follow()
  }

  /**
   * Shows the tip in the top layer above the menu that holds the row, level with the row. It is measured at the
   * viewport's origin, where a fixed box takes its own width, not the room left after where it last stood. It is
   * hidden from assistive technology: the row's description is its hint already.
   */
  #showTip({ row, content, hint }: { row: HTMLElement; content: HTMLElement; hint: string }) {
    const tip = (this.#tip ??= Object.assign(this.ownerDocument.createElement('div'), { className: 'menu-tip', popover: 'manual' }))
    if (!tip.isConnected) {
      tip.setAttribute('aria-hidden', 'true')
      this.append(tip)
    }
    if (drawnFrom.get(tip) !== hint) {
      tip.replaceChildren(...hintSpans(hint).map((span) => (span.code ? Object.assign(document.createElement('code'), { textContent: span.text }) : span.text)))
      drawnFrom.set(tip, hint)
    }
    if (tip.matches(':popover-open') && tipOver.get(tip) !== content) tip.hidePopover()
    if (!tip.matches(':popover-open')) tip.showPopover()
    tipOver.set(tip, content)
    tip.style.left = tip.style.top = '0px'
    const view = this.ownerDocument.defaultView!
    const at = besideMenu(content.getBoundingClientRect(), row.getBoundingClientRect(), tip.offsetWidth, tip.offsetHeight, { width: view.innerWidth, height: view.innerHeight })
    tip.style.left = `${at.left}px`
    tip.style.top = `${at.top}px`
    this.#tipShown = true
  }

  #hideTip() {
    clearTimeout(this.#tipRest)
    this.#tipRest = undefined
    this.#tipShown = false
    if (this.#tip?.matches(':popover-open')) this.#tip.hidePopover()
  }

  /**
   * An item's icon as the SDK's icon part, first in the item, which keeps it out of the item's name and typeahead and
   * marks the menu `data-has-icons` so every label lines up; an item without one holds none.
   */
  #iconOf(item: Element, icon: string | undefined) {
    const part = item.querySelector(':scope > ui-menu-item-icon')
    if (icon === undefined) return part?.remove()
    if (part && drawnFrom.get(part) === icon) return
    const shown = part ?? item.insertBefore(document.createElement('ui-menu-item-icon'), item.firstChild)
    shown.innerHTML = icon
    drawnFrom.set(shown, icon)
  }

  #copy(inner: Element, name: string) {
    const value = this.getAttribute(name)
    if (value === null) inner.removeAttribute(name)
    else inner.setAttribute(name, value)
  }

  /** Each area of this menu shows it open while the menu is open for the area's subject. */
  #mark(payload: string | undefined) {
    const root = this.getRootNode() as Document | ShadowRoot
    for (const area of root.querySelectorAll(`tower-menu-area[for="${CSS.escape(this.id)}"]`)) {
      const states = areaStates.get(area)
      if (payload !== undefined && area.getAttribute('payload') === payload) states?.add('open')
      else states?.delete('open')
    }
  }

  set items(items: TowerMenuData) {
    this.#items = items
    this.#extras = extrasOf(items)
    if (this.#inner) this.#inner.items = bare(items)
    this.#describe()
  }
  get items(): TowerMenuData {
    return this.#items ?? []
  }
  get open() {
    return !!this.#inner?.open
  }
  get api() {
    return this.#inner?.api
  }

  openAt(payload: string, anchor: Element | { x: number; y: number }) {
    if (!this.#inner) throw new Error(`<tower-menu id="${this.id}"> opens only once it is in the page`)
    return this.#inner.api.open({ payload, anchor })
  }
}

class TowerMenuButton extends HTMLElement {
  static observedAttributes = Object.keys(elements['tower-menu-button'].attributes)
  #trigger?: HTMLElementTagNameMap['ui-menu-trigger']

  /** Whether the button is the page's own, drawn inside it, or its ⋯. */
  #own = false

  connectedCallback() {
    if (this.#trigger) return
    const trigger = document.createElement('ui-menu-trigger')
    const page = this.querySelector<HTMLButtonElement>(':scope > button')
    this.#own = !page
    const button = page ?? Object.assign(document.createElement('button'), { type: 'button', textContent: '⋯' })
    if (!page) button.dataset.towerMenu = 'dots'
    trigger.append(button)
    this.append(trigger)
    this.#trigger = trigger
    this.#sync()
  }

  attributeChangedCallback(_: string, was: string | null, value: string | null) {
    if (was !== value) this.#sync()
  }

  #sync() {
    const trigger = this.#trigger
    if (!trigger) return
    trigger.setAttribute('for', innerId(this.getAttribute('for') ?? ''))
    trigger.payload = this.getAttribute('payload') ?? undefined
    const label = this.getAttribute('label') ?? (this.#own ? 'Menu' : null)
    if (label !== null) trigger.querySelector('button')!.setAttribute('aria-label', label)
  }
}

/** How long a touch is held before it opens the menu, as a long press does on a touch screen. */
const HOLD_MS = 500

/** How far a finger may move and still hold: a finger resting on glass moves a little. */
const HOLD_SLOP = 10

/** Eats the click a released hold makes, so the row or item under the finger isn't pressed too; the next press ends the watch. */
function swallowClick(doc: Document) {
  const watch = new AbortController()
  const options = { capture: true, signal: watch.signal }
  doc.addEventListener('click', (click) => (click.preventDefault(), click.stopPropagation(), watch.abort()), options)
  doc.addEventListener('pointerdown', () => watch.abort(), options)
}

class TowerMenuArea extends HTMLElement {
  #internals = this.attachInternals()

  constructor() {
    super()
    areaStates.set(this, this.#internals.states)
  }

  connectedCallback() {
    this.addEventListener('contextmenu', this.#onContext)
    this.addEventListener('pointerdown', this.#onPress)
  }

  disconnectedCallback() {
    this.removeEventListener('contextmenu', this.#onContext)
    this.removeEventListener('pointerdown', this.#onPress)
  }

  #menu(): TowerMenu {
    const id = this.getAttribute('for') ?? ''
    const menu = (this.getRootNode() as Document | ShadowRoot).getElementById(id)
    if (!(menu instanceof TowerMenu)) throw new Error(`<tower-menu-area for="${id}"> names no <tower-menu> in its page`)
    return menu
  }

  #open(anchor: Element | { x: number; y: number }) {
    void this.#menu().openAt(this.getAttribute('payload') ?? '', anchor)
  }

  #onContext = (event: MouseEvent) => {
    if (event.defaultPrevented) return
    event.preventDefault()
    const pointer = (event as PointerEvent).pointerType
    const keyboard = event.button !== 2 && !event.ctrlKey && pointer !== 'touch' && pointer !== 'pen'
    this.#open(keyboard ? (event.target as Element) : { x: event.clientX, y: event.clientY })
  }

  /**
   * A long press opens the menu where the finger rests, as the SDK's own context trigger does, without binding its
   * hold to the area, which would write on the area. While the finger is down the browser's own long-press
   * `contextmenu` (Android's) is refused, and the click its release makes after a hold is eaten.
   */
  #onPress = (down: PointerEvent) => {
    if (down.pointerType !== 'touch' || !down.isPrimary) return
    const doc = this.ownerDocument
    const press = new AbortController()
    const on = (type: string, listener: (event: Event) => void) => doc.addEventListener(type, listener, { capture: true, signal: press.signal })
    const ours = (event: Event) => (event as PointerEvent).pointerId === down.pointerId
    let held = false
    const timer = setTimeout(() => ((held = true), this.#open({ x: down.clientX, y: down.clientY })), HOLD_MS)
    const end = () => (clearTimeout(timer), press.abort())
    on('pointermove', (move) => {
      const { clientX, clientY } = move as PointerEvent
      if (ours(move) && !held && Math.hypot(clientX - down.clientX, clientY - down.clientY) > HOLD_SLOP) end()
    })
    on('pointercancel', (cancel) => ours(cancel) && end())
    on('contextmenu', (menu) => menu.preventDefault())
    on('pointerup', (up) => {
      if (!ours(up)) return
      end()
      if (held) swallowClick(doc)
    })
  }
}

customElements.define('tower-menu', TowerMenu)
customElements.define('tower-menu-button', TowerMenuButton)
customElements.define('tower-menu-area', TowerMenuArea)
