/**
 * The tower's trigger menu, served as `/lib-ui/trigger-menu.js`. Importing it defines `<tower-trigger-menu>`: around a
 * page's own `<textarea>` or `<input>`, a list that opens at the caret when the viewer types its `char` at the start of
 * a word (`@` for a mention), narrows as they type, and, as one item is chosen, replaces the char and what was typed
 * after it with the char, the item's label and a space.
 *
 * A page writes the element with its field inside it and marks it `data-owned="children"`: as it is put in the page it
 * moves the field into its parts. The keys are the SDK's, bound on the field as it moves in: while the list is open,
 * the arrows move the highlight, Enter and Tab choose the highlighted item (the first match, as it opens), and Escape
 * closes it and keeps what was typed, typing on reopening nothing until the char is typed again. An Enter or a Tab the
 * list takes has its default prevented on the field, so a page that sends on Enter listens above the field (its form)
 * and skips one whose `defaultPrevented` is set.
 */
import { matchRanges, relay } from './sdk.ts'
import type { ElementContract } from './contract.d.ts'
import { esc } from '/lib/words.js'

/** What the element takes and fires. */
export const elements = {
  'tower-trigger-menu': {
    attributes: {
      chars: 'Space-separated opening triggers for a field that offers more than one kind of item.',
      char: 'The text that opens the list where a word starts: `@`, `#`, `[[`.',
      items: 'What the list offers, as JSON: each `{value, label, hint?, keywords?, queryOnly?, trigger?}`, in order. `label` is what typing narrows by and what choosing inserts; `hint`, words drawn after it in a quieter ink; `keywords`, more words typing matches: an item found by a keyword alone is listed after those whose label holds what was typed, the keyword leading its hint (since 2.%NEXT:tower%). `queryOnly` hides an item until the viewer types after the trigger. An item with a trigger appears only for that trigger. Items may change while the list is open.',
      empty: 'What the list says when no item matches what was typed; absent, the list closes until one does. Set, the list stays open on no match and takes every Enter while it is: leave it out where Enter sends, so text ending in a word no item matches still sends.',
      side: 'The side of the caret the list opens on: `bottom`, the default, or `top`, for a field at the foot of its page. It flips when there is no room.',
    },
    properties: {
      open: 'Whether the list is open.',
    },
    events: {
      openchange: '`detail.value`: whether the list opens or closes, `detail.trigger` which char opened it, `detail.reason` why (`input-change`, `item-press`, `escape-key`, `caret-move`, `focus-out`).',
      itemselect: '`detail.value`: the value of the item chosen, before its label is inserted. `preventDefault()` inserts nothing.',
    },
    states: {},
  },
} satisfies Record<string, ElementContract>

/** An item of the list, as `items` holds it. */
export type TriggerItem = { value: string; label: string; hint?: string; keywords?: string[]; queryOnly?: boolean; trigger?: string }

/** A `<tower-trigger-menu>` as a script uses it. */
export type TowerTriggerMenuElement = HTMLElement & { readonly open: boolean }

declare global {
  interface HTMLElementTagNameMap {
    'tower-trigger-menu': TowerTriggerMenuElement
  }
}

/** Whether `text` holds what was typed, as the list narrows by it. */
const holds = (text: string, query: string) => matchRanges(text, query, 'contains').length > 0

/** An item's hint for what was typed: led by the keyword that matched, while the label matches none of it. */
const hintFor = (item: TriggerItem, query: string) => {
  const keyword = query.trim() && !holds(item.label, query) ? item.keywords?.find((word) => holds(word, query)) : undefined
  return [keyword, item.hint].filter(Boolean).join(' · ')
}

const itemHtml = (item: TriggerItem, query: string) => {
  const hint = hintFor(item, query)
  return `<ui-trigger-menu-item value="${esc(item.value)}" label="${esc(item.label)}"${item.keywords?.length ? ` keywords="${esc(item.keywords.join(','))}"` : ''}>` +
    `<span>${esc(item.label)}</span>${hint ? `<small>${esc(hint)}</small>` : ''}</ui-trigger-menu-item>`
}

class TowerTriggerMenu extends HTMLElement implements TowerTriggerMenuElement {
  static observedAttributes = Object.keys(elements['tower-trigger-menu'].attributes)
  #hasQuery = false
  #query = ''
  #drawnByKeyword = ''
  #trigger = ''
  #items: TriggerItem[] = []
  #inner?: HTMLElementTagNameMap['ui-trigger-menu']

  connectedCallback() {
    if (this.#inner) return
    const field = this.querySelector('textarea, input')
    if (!field) throw new Error('<tower-trigger-menu> suggests into the <textarea> or <input> inside it, and it holds none')
    const inner = document.createElement('ui-trigger-menu')
    inner.innerHTML =
      '<ui-trigger-menu-input></ui-trigger-menu-input><ui-trigger-menu-status></ui-trigger-menu-status>' +
      '<ui-trigger-menu-content><ui-trigger-menu-empty></ui-trigger-menu-empty><ui-trigger-menu-list></ui-trigger-menu-list></ui-trigger-menu-content>'
    inner.querySelector('ui-trigger-menu-input')!.append(field)
    this.replaceChildren(inner)
    this.#inner = inner
    for (const name of TowerTriggerMenu.observedAttributes) this.#sync(inner, name)
    const syncItems = () => {
      const match = inner.api.getMatch()
      this.#query = match?.query ?? ''
      const hasQuery = !!match?.query.trim()
      const trigger = match?.trigger ?? ''
      const scoped = (this.#hasQuery !== hasQuery || this.#trigger !== trigger) && this.#items.some((item) => item.queryOnly || item.trigger)
      this.#hasQuery = hasQuery
      this.#trigger = trigger
      if (!scoped && this.#byKeyword() === this.#drawnByKeyword) return this.#hint(inner)
      this.#drawItems(inner)
      // The SDK settles the input before the new composed items have registered.
      queueMicrotask(() => {
        if (inner.api.getMatch() && !inner.open && inner.querySelector('ui-trigger-menu-item:not([hidden])')) {
          inner.api.setOpen(true, { reason: 'input-change' })
        }
      })
    }
    inner.addEventListener('querychange', () => queueMicrotask(syncItems))
    // A bare trigger can change the match without changing the query.
    inner.addEventListener('openchange', () => queueMicrotask(syncItems))
    field.addEventListener('input', () => queueMicrotask(syncItems))
    relay(inner, this, Object.keys(elements['tower-trigger-menu'].events))
  }

  attributeChangedCallback(name: string, was: string | null, value: string | null) {
    if (this.#inner && was !== value) this.#sync(this.#inner, name)
  }

  #sync(inner: HTMLElementTagNameMap['ui-trigger-menu'], name: string) {
    const value = this.getAttribute(name)
    if (name === 'char' || name === 'chars') {
      const chars = this.getAttribute('chars')?.split(/\s+/).filter(Boolean) ?? [this.getAttribute('char') ?? ''].filter(Boolean)
      inner.triggers = chars.map((char) => ({ char }))
    }
    else if (name === 'side') inner.querySelector('ui-trigger-menu-content')!.setAttribute('side', value ?? 'bottom')
    else if (name === 'items') {
      this.#items = value === null ? [] : JSON.parse(value) as TriggerItem[]
      this.#drawItems(inner)
    } else if (name === 'empty') {
      const empty = inner.querySelector('ui-trigger-menu-empty')
      if (value === null) empty?.remove()
      else (empty ?? inner.querySelector('ui-trigger-menu-content')!.insertAdjacentElement('afterbegin', document.createElement('ui-trigger-menu-empty'))!).textContent = value
    }
  }

  /** The items the list offers now, for this trigger and query. */
  #offered() {
    return this.#items.filter((item) => (!item.trigger || item.trigger === this.#trigger) && (!item.queryOnly || this.#hasQuery))
  }

  /** Whether `item` is found by a keyword alone: what was typed is in no part of its label. */
  #keywordOnly(item: TriggerItem) {
    return !!this.#query.trim() && !holds(item.label, this.#query) && !!item.keywords?.some((word) => holds(word, this.#query))
  }

  /** The values of the items found by a keyword alone, which the list draws after every other. */
  #byKeyword() {
    return this.#offered().filter((item) => this.#keywordOnly(item)).map((item) => item.value).join('\n')
  }

  /**
   * Draws the offered items in their order, those found by a keyword alone after the rest, so a callsign typed whole
   * is first and Enter takes it, even where another worker's badge names it.
   */
  #drawItems(inner: HTMLElementTagNameMap['ui-trigger-menu']) {
    const offered = this.#offered()
    const later = offered.filter((item) => this.#keywordOnly(item))
    this.#drawnByKeyword = later.map((item) => item.value).join('\n')
    inner.querySelector('ui-trigger-menu-list')!.innerHTML = [...offered.filter((item) => !later.includes(item)), ...later]
      .map((item) => itemHtml(item, this.#query)).join('')
  }

  /** Each drawn item's hint written again for what is typed now, in place, so the list keeps its highlight. */
  #hint(inner: HTMLElementTagNameMap['ui-trigger-menu']) {
    if (!this.#items.some((item) => item.keywords?.length)) return
    const byValue = new Map(this.#items.map((item) => [item.value, item]))
    for (const el of inner.querySelectorAll('ui-trigger-menu-item')) {
      const item = byValue.get(el.getAttribute('value') ?? '')
      if (!item) continue
      const hint = hintFor(item, this.#query)
      const small = el.querySelector('small')
      if (small && hint) small.textContent = hint
      else if (hint) el.insertAdjacentHTML('beforeend', `<small>${esc(hint)}</small>`)
      else small?.remove()
    }
  }

  get open() {
    return !!this.#inner?.open
  }
}

customElements.define('tower-trigger-menu', TowerTriggerMenu)
