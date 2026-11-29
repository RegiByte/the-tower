/**
 * The tower's markdown editor, served as `/lib-ui/markdown-editor.js`. Importing it defines `<tower-markdown-editor>`:
 * markdown in, markdown out, styled in place as it is written. It holds only what markdown can hold, and gives back
 * the text it was given, byte for byte, changed only where the user typed. Its engine is internal
 * (`/lib-ui/markdown-engine.js`) and only a page that imports this module loads it.
 *
 * A page writes the tag and its attributes and marks it `data-owned="children"`: the editor builds itself inside, and
 * a redraw that keeps the element keeps its text, caret, selection and undo. Saving is the page's: it listens for
 * `input` and reads `value`.
 */
import type { ElementContract } from './contract.d.ts'
import { createEditor, type Editor } from './markdown-engine.ts'

/** What the element takes, fires and shows. */
export const elements = {
  'tower-markdown-editor': {
    attributes: {
      value: 'The markdown it starts with; a new value written later replaces the text, as `value` set does.',
      placeholder: 'What it shows while it is empty.',
      readonly: 'Present, the text can be read, selected and searched but not changed.',
      label: 'Its accessible name.',
    },
    properties: {
      value: 'The markdown as it is now. Set, it replaces the whole text and fires no `input`; its undo history starts afresh, as a text field does.',
      focus: '`focus()`: moves the focus into the text, where its caret was.',
    },
    events: {
      input: 'Each change the user makes, `detail.value` the markdown after it.',
      change: 'The focus leaving it after the user changed it, `detail.value` the markdown then.',
    },
    states: {},
  },
} satisfies Record<string, ElementContract>

/** The documents the element's own rule is in, adopted once each. */
const looked = new WeakSet<Document>()
const adoptLook = (doc: Document) => {
  if (looked.has(doc)) return
  looked.add(doc)
  const sheet = new doc.defaultView!.CSSStyleSheet()
  sheet.replaceSync(':where(tower-markdown-editor) { display: block; min-height: 0; }')
  doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet]
}

class TowerMarkdownEditor extends HTMLElement {
  static observedAttributes = ['value', 'placeholder', 'readonly', 'label']
  #editor?: Editor
  /** The text set from outside before the element was in the page. */
  #pending?: string
  /** The text when the focus came in, to say `change` when it leaves having changed. */
  #entered?: string

  constructor() {
    super()
    /** The engine's own fields fire native ones, after their targets handled them; added first, this runs before any page's listener on the element. */
    for (const name of ['input', 'change']) {
      this.addEventListener(name, (event) => event.target !== this && event.stopImmediatePropagation())
    }
  }

  connectedCallback() {
    if (this.#editor) return
    adoptLook(this.ownerDocument)
    this.#editor = createEditor({
      parent: this,
      value: this.#pending ?? this.getAttribute('value') ?? '',
      placeholder: this.getAttribute('placeholder') ?? '',
      readonly: this.hasAttribute('readonly'),
      changed: (value) => this.#fire('input', value),
    })
    this.#pending = undefined
    this.#label()
    this.addEventListener('focusin', () => (this.#entered ??= this.value))
    this.addEventListener('focusout', (event) => {
      if (this.contains(event.relatedTarget as Node | null)) return
      const entered = this.#entered
      this.#entered = undefined
      if (entered !== undefined && entered !== this.value) this.#fire('change', this.value)
    })
  }

  attributeChangedCallback(name: string, old: string | null, next: string | null) {
    if (!this.#editor || old === next) return
    if (name === 'value') this.value = next ?? ''
    if (name === 'placeholder') this.#editor.placeholder(next ?? '')
    if (name === 'readonly') this.#editor.readonly(next !== null)
    if (name === 'label') this.#label()
  }

  get value(): string {
    return this.#editor?.value() ?? this.#pending ?? this.getAttribute('value') ?? ''
  }

  set value(next: string) {
    if (!this.#editor) {
      this.#pending = next
      return
    }
    if (next === this.#editor.value()) return
    this.#editor.replace(next)
    if (this.#entered !== undefined) this.#entered = next
  }

  focus() {
    if (!this.#editor) throw new Error('<tower-markdown-editor> takes the focus only once it is in the page')
    this.#editor.focus()
  }

  #label() {
    const content = this.querySelector('[contenteditable]')
    const label = this.getAttribute('label')
    if (label === null) content?.removeAttribute('aria-label')
    else content?.setAttribute('aria-label', label)
  }

  #fire(name: 'input' | 'change', value: string) {
    this.dispatchEvent(new CustomEvent(name, { detail: { value }, bubbles: true }))
  }
}

customElements.define('tower-markdown-editor', TowerMarkdownEditor)
