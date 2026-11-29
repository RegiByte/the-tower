/**
 * The tower's markdown editor, served as `/lib-ui/markdown-editor.js`. Importing it defines `<tower-markdown-editor>`:
 * markdown in, markdown out, styled in place as it is written. It holds only what markdown can hold, and gives back
 * the text it was given, byte for byte, changed only where the user typed. Its engine is internal
 * (`/lib-ui/markdown-engine.js`) and only a page that imports this module loads it.
 *
 * A page writes the tag and its attributes and marks it `data-owned="children"`: the editor builds itself inside, and
 * a redraw that keeps the element keeps its text, caret, selection and undo. Saving is the page's: it listens for
 * `input` and reads `value`.
 *
 * Over a selection it opens a toolbar that formats it (bold, italic, strikethrough, code, a link, a heading), and as
 * `/` is typed at the start of a line, a list of blocks to write there, narrowed by what is typed after it: the arrows
 * move through it, Enter or Tab writes the one marked, Escape closes it. Both stand in a `<tower-popover>` of its own
 * that never takes the focus from the text; each button's name is its tip, which a page shows with `watchTips`.
 */
import type { ElementContract } from './contract.d.ts'
import { createEditor, type Editor, type Format, type Slash } from './markdown-engine.ts'
import './popover.ts'
import './toolbar.ts'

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

/** An icon on a 16 unit grid in `currentColor`, as the tower's own are drawn. */
const icon = (body: string, width = 1.5) =>
  `<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`

/** The toolbar's buttons, in order: what each does to the selection, its name and its icon. */
const FORMATS: { kind: Format; label: string; icon: string }[] = [
  { kind: 'bold', label: 'Bold', icon: icon('<path d="M4.5 2.5h4.2a2.75 2.75 0 0 1 0 5.5H4.5zM4.5 8h4.9a2.75 2.75 0 0 1 0 5.5H4.5z"/>', 1.7) },
  { kind: 'italic', label: 'Italic', icon: icon('<path d="M7 2.5h5M4 13.5h5M9.5 2.5l-3 11"/>') },
  { kind: 'strike', label: 'Strikethrough', icon: icon('<path d="M2.5 8h11M11 4.2C10.4 3.2 9.2 2.5 7.8 2.5c-1.8 0-3.1 1-3.1 2.4 0 .9.5 1.6 1.5 2M5 11.8c.6 1 1.8 1.7 3.3 1.7 1.8 0 3.2-1 3.2-2.5 0-.4-.1-.8-.3-1.1"/>') },
  { kind: 'code', label: 'Code', icon: icon('<path d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5"/>') },
  { kind: 'link', label: 'Link', icon: icon('<path d="M7 9a2.5 2.5 0 0 0 3.5 0l2.2-2.2a2.5 2.5 0 0 0-3.5-3.5l-.9.9M9 7a2.5 2.5 0 0 0-3.5 0L3.3 9.2a2.5 2.5 0 0 0 3.5 3.5l.9-.9"/>') },
  { kind: 'heading', label: 'Heading', icon: icon('<path d="M3.5 2.5v11M12.5 2.5v11M3.5 8h9"/>', 1.7) },
]

/** The icon beside each slash command, by its id. */
const SLASH_ICONS: Record<string, string> = {
  heading1: icon('<path d="M2 3.5v9M8 3.5v9M2 8h6M11 6l2-1.5v8"/>'),
  heading2: icon('<path d="M2 3.5v9M8 3.5v9M2 8h6M10.5 6.2a1.8 1.8 0 0 1 3.5.6c0 1.5-3.5 3.5-3.5 5.7H14"/>'),
  heading3: icon('<path d="M2 3.5v9M8 3.5v9M2 8h6M10.5 5h3.5l-2 2.8a2 2 0 1 1-1.6 3.4"/>'),
  bullets: icon('<path d="M6 4h8M6 8h8M6 12h8"/><circle cx="2.8" cy="4" r=".7" fill="currentColor"/><circle cx="2.8" cy="8" r=".7" fill="currentColor"/><circle cx="2.8" cy="12" r=".7" fill="currentColor"/>'),
  numbers: icon('<path d="M6.5 4h7.5M6.5 8h7.5M6.5 12h7.5M2.5 2.8l1-.6v3.3M2.2 10.3a1 1 0 0 1 1.9.4c0 .8-1.9 1.4-1.9 2.3h2"/>', 1.3),
  task: icon('<rect x="2.5" y="2.5" width="11" height="11" rx="2"/><path d="m5.2 8.2 2 2 3.8-4.4"/>'),
  quote: icon('<path d="M3 3v10M6.5 5h7M6.5 8h7M6.5 11h5"/>'),
  code: icon('<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M6 6.2 4.2 8 6 9.8M10 6.2 11.8 8 10 9.8"/>', 1.3),
  table: icon('<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M1.5 6h13M1.5 9.7h13M6 6v7.5M10.5 6v7.5"/>', 1.3),
  divider: icon('<path d="M2 8h12"/><path d="M4 4.5h8M4 11.5h8" opacity=".45"/>'),
}

/**
 * The element's own look: a block, its popovers' buttons and rows close to their edge, the slash list's rows as a
 * menu's. A page re-points a token to change it, as for every element.
 */
const LOOK = `:where(tower-markdown-editor) { display: block; min-height: 0; }
:where(tower-markdown-editor) > tower-popover [data-tower-popover="body"] { padding: 3px; }
:where(tower-markdown-editor) > tower-popover .icon-btn { min-width: 28px; min-height: 28px; }
:where(tower-markdown-editor) [role="listbox"] { display: flex; flex-direction: column; min-width: 12rem; max-height: 18rem; }
:where(tower-markdown-editor) [role="option"] { display: flex; align-items: center; gap: var(--sp-m); padding: var(--sp-xs) var(--sp-m); border-radius: var(--radius-control); cursor: default; user-select: none; }
:where(tower-markdown-editor) [role="option"]:is(:hover, [aria-selected="true"]) { background: var(--hover); }
:where(tower-markdown-editor) [role="option"] .icon { color: var(--muted); }`

/** The id of each editor's popovers, one each, so a page holding several has no two alike. */
let made = 0

/** A `<tower-popover>` as the element drives it. */
type Popover = HTMLElement & { open: boolean; body: HTMLElement; openAt(anchor: { getBoundingClientRect(): DOMRect }): Promise<unknown> }

/** The documents the element's own rule is in, adopted once each. */
const looked = new WeakSet<Document>()
const adoptLook = (doc: Document) => {
  if (looked.has(doc)) return
  looked.add(doc)
  const sheet = new doc.defaultView!.CSSStyleSheet()
  sheet.replaceSync(LOOK)
  doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet]
}

class TowerMarkdownEditor extends HTMLElement {
  static observedAttributes = ['value', 'placeholder', 'readonly', 'label']
  #editor?: Editor
  /** The text set from outside before the element was in the page. */
  #pending?: string
  /** The text when the focus came in, to say `change` when it leaves having changed. */
  #entered?: string
  /** The toolbar over a selection and the slash commands' list, each in a popover of its own. */
  #format?: Popover
  #slash?: Popover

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
      selecting: (on) => this.#selecting(on),
      slashing: (slash) => this.#slashing(slash),
    })
    this.#pending = undefined
    this.#popovers()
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

  /** Its two popovers, built once: neither takes the focus, and a press on either leaves the focus and the selection in the text. */
  #popovers() {
    const id = `tower-markdown-editor-${++made}`
    this.insertAdjacentHTML(
      'beforeend',
      `<tower-popover id="${id}-format" class="format" label="Format" side="top" align="center" offset="6" initial-focus="none" data-tip-side="top" data-owned="children"></tower-popover>` +
        `<tower-popover id="${id}-slash" class="slash" label="Blocks" side="bottom" align="start" offset="4" initial-focus="none" data-owned="children"></tower-popover>`,
    )
    this.#format = this.querySelector<Popover>(`[id="${id}-format"]`)!
    this.#slash = this.querySelector<Popover>(`[id="${id}-slash"]`)!
    this.#format.body.innerHTML = `<tower-toolbar label="Format" data-owned="children"></tower-toolbar>`
    const bar = this.#format.body.firstElementChild as HTMLElement & { body: HTMLElement }
    bar.body.innerHTML = FORMATS.map(
      (f) => `<tower-toolbar-button><button type="button" class="icon-btn" data-owned="attributes" data-format="${f.kind}" aria-label="${f.label}" data-tip="${f.label}">${f.icon}</button></tower-toolbar-button>`,
    ).join('')
    for (const pop of [this.#format, this.#slash]) pop.addEventListener('mousedown', (event) => event.preventDefault())
    bar.addEventListener('click', (event) => {
      const kind = (event.target as Element).closest<HTMLElement>('[data-format]')?.dataset.format as Format | undefined
      if (kind) this.#editor!.format(kind)
    })
    this.#slash.body.innerHTML = `<div role="listbox" id="${id}-blocks" aria-label="Blocks"></div>`
    this.#slash.addEventListener('click', (event) => {
      const option = (event.target as Element).closest<HTMLElement>('[role="option"]')
      if (option) this.#editor!.pick(Number(option.dataset.index))
    })
  }

  #selecting(on: boolean) {
    const pop = this.#format!
    if (on && !pop.open) void pop.openAt({ getBoundingClientRect: () => this.#editor!.selectionBox() })
    if (!on && pop.open) pop.open = false
  }

  #slashing(slash: Slash | null) {
    const pop = this.#slash!
    const list = pop.body.firstElementChild!
    const content = this.#editor!.content()
    if (!slash) {
      content.removeAttribute('aria-activedescendant')
      content.removeAttribute('aria-controls')
      if (pop.open) pop.open = false
      return
    }
    list.innerHTML = slash.items
      .map((item, i) => `<div role="option" id="${list.id}-${i}" data-index="${i}" aria-selected="${i === slash.active}">${SLASH_ICONS[item.id] ?? ''}<span>${item.label}</span></div>`)
      .join('')
    list.children[slash.active]?.scrollIntoView({ block: 'nearest' })
    content.setAttribute('aria-controls', list.id)
    content.setAttribute('aria-activedescendant', `${list.id}-${slash.active}`)
    if (!pop.open) void pop.openAt({ getBoundingClientRect: () => this.#editor!.slashBox() })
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
