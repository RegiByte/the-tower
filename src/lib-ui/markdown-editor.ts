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
 * Over a selection it opens a toolbar that formats it (bold, italic, strikethrough, code, a link, a heading), within its
 * own left and right edges, below the selection when there is no room above it inside the editor; and as
 * `/` is typed at the start of a line, a list of blocks to write there, narrowed by what is typed after it: the arrows
 * move through it, Enter or Tab writes the one marked, Escape closes it. A table asks its columns and then its rows,
 * each step the same list under a trail of the steps taken, Escape stepping back one. Both stand in a `<tower-popover>` of its own
 * that never takes the focus from the text; each button's name is its tip, which a page shows with `watchTips`.
 * ⌘B, ⌘I and ⌘E format the selection as bold, italic and code while the focus is in the text, and never reach the
 * page's own chords.
 *
 * A grip by the block under the mouse (on a touch screen, by the block holding the caret) drags the block to another
 * place among its siblings, the text changing only by the lines moved. ⌘F opens a search panel over the text, with
 * its switches (case, whole word, regular expression), a count of the matches and, unless `readonly`, replace.
 */
import type { ElementContract } from './contract.d.ts'
import { createEditor, type Editor, type Find, type FindPanel, type Format, type Query, type Slash } from './markdown-engine.ts'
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
      appendText: '`appendText(text)`: adds text at the end as one undoable edit, firing `input` and leaving the selection in place. Does nothing when readonly.',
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

/** The search panel's switches, each a field of the query, and its buttons that move between matches or close it. */
const SWITCHES: { key: 'caseSensitive' | 'wholeWord' | 'regexp'; label: string; icon: string }[] = [
  { key: 'caseSensitive', label: 'Match case', icon: icon('<path d="M1.8 12.5 4.8 3.5l3 9M2.9 9.4h3.8"/><circle cx="11.4" cy="10.3" r="2.1"/><path d="M13.5 8v4.5"/>', 1.3) },
  { key: 'wholeWord', label: 'Whole word', icon: icon('<circle cx="5" cy="7.6" r="1.9"/><path d="M6.9 5.7v3.8M9.6 3.2v6.3"/><circle cx="11.5" cy="7.6" r="1.9"/><path d="M2 11.2v1.8h12v-1.8"/>', 1.3) },
  { key: 'regexp', label: 'Regular expression', icon: icon('<circle cx="4" cy="12" r="1.1" fill="currentColor" stroke="none"/><path d="M10.5 3v6M7.9 4.5l5.2 3M13.1 4.5l-5.2 3"/>', 1.3) },
]
const PREVIOUS = icon('<path d="m4 10 4-4 4 4"/>')
const NEXT = icon('<path d="m4 6 4 4 4-4"/>')
const CLOSE = icon('<path d="m4.5 4.5 7 7M11.5 4.5l-7 7"/>')

/** What the count beside the search field says. */
const countOf = ({ query, valid, total, current, more }: Parameters<FindPanel['found']>[0]) => {
  if (!query.search) return ''
  if (!valid) return 'Not a valid expression'
  if (!total) return 'No results'
  return `${current || '–'} of ${total}${more ? '+' : ''}`
}

/**
 * The search panel, drawn over the text: a field to search, its count, its switches, the buttons to the previous and
 * next match and to close it; under it, while the text can be changed, a field for what replaces a match and the
 * buttons that replace one or every match. Enter finds the next match, Shift+Enter the previous, Enter in the
 * replace field replaces one and ⌘↵ every one; the search's own chords (Escape, ⌘G) work from anywhere in it.
 */
function findPanel(doc: Document, find: Find): FindPanel {
  const dom = doc.createElement('div')
  dom.className = 'tower-find'
  dom.innerHTML =
    `<div class="row"><input type="text" name="search" main-field="true" aria-label="Find" placeholder="Find" autocomplete="off" spellcheck="false">` +
    `<span class="count" aria-live="polite"></span>` +
    SWITCHES.map((s) => `<button type="button" class="icon-btn" data-switch="${s.key}" aria-pressed="false" aria-label="${s.label}" data-tip="${s.label}">${s.icon}</button>`).join('') +
    `<button type="button" class="icon-btn" data-do="previous" aria-label="Previous match" data-tip="Previous match">${PREVIOUS}</button>` +
    `<button type="button" class="icon-btn" data-do="next" aria-label="Next match" data-tip="Next match">${NEXT}</button>` +
    `<button type="button" class="icon-btn" data-do="close" aria-label="Close" data-tip="Close">${CLOSE}</button></div>` +
    `<div class="row replace"><input type="text" name="replace" aria-label="Replace" placeholder="Replace" autocomplete="off" spellcheck="false">` +
    `<button type="button" data-do="replace">Replace</button><button type="button" data-do="replaceAll">Replace all</button></div>`
  const [search, replace] = [...dom.querySelectorAll('input')] as [HTMLInputElement, HTMLInputElement]
  const switches = [...dom.querySelectorAll<HTMLButtonElement>('[data-switch]')]
  const count = dom.querySelector<HTMLElement>('.count')!
  const replaceRow = dom.querySelector<HTMLElement>('.replace')!
  const pressed = (key: string) => dom.querySelector(`[data-switch="${key}"]`)?.getAttribute('aria-pressed') === 'true'
  const query = (): Query => ({
    search: search.value,
    replace: replace.value,
    caseSensitive: pressed('caseSensitive'),
    wholeWord: pressed('wholeWord'),
    regexp: pressed('regexp'),
  })
  for (const field of [search, replace]) field.addEventListener('input', () => find.set(query()))
  dom.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button')
    if (!button) return
    if (button.dataset.switch) {
      button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'))
      find.set(query())
    }
    const action = button.dataset.do as 'previous' | 'next' | 'close' | 'replace' | 'replaceAll' | undefined
    if (action) find[action]()
  })
  dom.addEventListener('keydown', (event) => {
    if (find.keys(event)) return event.preventDefault()
    if (event.key !== 'Enter' || event.isComposing || (event.target !== search && event.target !== replace)) return
    event.preventDefault()
    if (event.target === search) find[event.shiftKey ? 'previous' : 'next']()
    if (event.target === replace) find[event.metaKey || event.ctrlKey ? 'replaceAll' : 'replace']()
  })
  return {
    dom,
    found(found, readonly) {
      if (search.value !== found.query.search) search.value = found.query.search
      if (replace.value !== found.query.replace) replace.value = found.query.replace
      for (const b of switches) b.setAttribute('aria-pressed', String(found.query[b.dataset.switch as keyof Query] === true))
      search.toggleAttribute('aria-invalid', !!found.query.search && !found.valid)
      count.textContent = countOf(found)
      replaceRow.hidden = readonly
    },
  }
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
:where(tower-markdown-editor) [role="option"] .icon { color: var(--muted); }
:where(tower-markdown-editor) .slash .trail { display: flex; flex-wrap: wrap; gap: var(--sp-xs); margin: 0 0 3px; padding: var(--sp-xs) var(--sp-m) var(--sp-s); font-size: var(--fs-s); color: var(--muted); border-bottom: 1px solid var(--line); }
:where(tower-markdown-editor) .slash .trail[hidden] { display: none; }
:where(tower-markdown-editor) .slash .trail .here { color: var(--ink); }
:where(tower-markdown-editor) .slash .trail .sep { color: var(--faint); }
:where(tower-markdown-editor) > .cm-editor { border-radius: inherit; }
:where(tower-markdown-editor) .cm-panels-top { overflow: hidden; border-top-left-radius: inherit; border-top-right-radius: inherit; }
:where(tower-markdown-editor) .tower-find { display: flex; flex-direction: column; gap: var(--sp-xs); padding: var(--sp-s) var(--sp-m); background: var(--panel); border-bottom: 1px solid var(--line); }
:where(tower-markdown-editor) .tower-find .row { display: flex; align-items: center; gap: 2px; }
:where(tower-markdown-editor) .tower-find .row[hidden] { display: none; }
:where(tower-markdown-editor) .tower-find input { flex: 1 1 8rem; min-width: 0; margin-right: var(--sp-xs); padding: var(--sp-xs) var(--sp-m); font: inherit; font-size: var(--fs-s); color: var(--ink); background: var(--panel-2); border: 1px solid var(--line-strong); border-radius: var(--radius-control); }
:where(tower-markdown-editor) .tower-find input::placeholder { color: var(--faint); }
:where(tower-markdown-editor) .tower-find input:focus-visible { outline: 2px solid var(--accent); outline-offset: -1px; }
:where(tower-markdown-editor) .tower-find input[aria-invalid] { border-color: var(--broken-text); }
:where(tower-markdown-editor) .tower-find .count { flex: none; min-width: 4.5rem; margin-right: var(--sp-xs); font-size: var(--fs-xs); color: var(--muted); font-variant-numeric: tabular-nums; text-align: right; white-space: nowrap; }
:where(tower-markdown-editor) .tower-find .icon-btn { min-width: 26px; min-height: 26px; }
:where(tower-markdown-editor) .tower-find .icon-btn[aria-pressed="true"] { color: var(--accent); border-color: color-mix(in oklab, var(--accent) 45%, transparent); background: color-mix(in oklab, var(--accent) 12%, transparent); }
:where(tower-markdown-editor) .tower-find .replace button:not(.icon-btn) { flex: none; padding: var(--sp-xs) var(--sp-m); font: inherit; font-size: var(--fs-s); color: var(--ink); background: var(--panel-2); border: 1px solid var(--line-strong); border-radius: var(--radius-control); cursor: pointer; }
:where(tower-markdown-editor) .tower-find .replace button:not(.icon-btn):hover { background: var(--hover); }`

/** The gap between the toolbar and the selection it formats, and the least between it and the editor's left or right edge. */
const TOOLBAR_GAP = 6
const TOOLBAR_INSET = 4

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

/** A `<tower-markdown-editor>` as a script uses it; its `focus()` goes into the text, where its caret was. */
export type TowerMarkdownEditorElement = HTMLElement & {
  value: string
  appendText(text: string): void
}

declare global {
  interface HTMLElementTagNameMap {
    'tower-markdown-editor': TowerMarkdownEditorElement
  }
}

class TowerMarkdownEditor extends HTMLElement implements TowerMarkdownEditorElement {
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
      finding: (find) => findPanel(this.ownerDocument, find),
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

  appendText(text: string) {
    if (!this.#editor) throw new Error('<tower-markdown-editor> takes edits only once it is in the page')
    this.#editor.appendText(text)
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
      `<tower-popover id="${id}-format" class="format" label="Format" side="top" align="start" offset="${TOOLBAR_GAP}" initial-focus="none" data-tip-side="top" data-owned="children"></tower-popover>` +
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
    this.#slash.body.innerHTML = `<div class="trail" aria-hidden="true" hidden></div><div role="listbox" id="${id}-blocks" aria-label="Blocks"></div>`
    this.#slash.addEventListener('click', (event) => {
      const option = (event.target as Element).closest<HTMLElement>('[role="option"]')
      if (option) this.#editor!.pick(Number(option.dataset.index))
    })
  }

  #selecting(on: boolean) {
    const pop = this.#format!
    if (on && !pop.open) void pop.openAt({ getBoundingClientRect: () => this.#toolbarAnchor() })
    if (!on && pop.open) pop.open = false
  }

  /**
   * Where the toolbar opens from, read on every frame it is open: the selection, its left edge where it starts, moved
   * along its line so the toolbar, lined up with that edge, stays `TOOLBAR_INSET` within the editor's left and right
   * edges. It stands above the selection's first line when that is in the text's view with room above it, else below
   * its last line likewise; when neither is (a selection taller than the view, or scrolled out of it), it stands just
   * inside the view's top edge, so it never leaves the editor nor covers the search panel. Its buttons' tips open to the
   * side of it that `side` names, so one above or below the selection has them open away from the text.
   */
  #toolbarAnchor() {
    const pop = this.#format!
    const selection = this.#editor!.selectionBox()
    const box = this.getBoundingClientRect()
    const view = this.#editor!.viewBox()
    const bar = pop.body.parentElement!.getBoundingClientRect()
    const room = bar.height + TOOLBAR_GAP
    const above = selection.top - room >= view.top && selection.top <= view.bottom
    const below = selection.bottom + room <= view.bottom && selection.bottom >= view.top
    const side = above ? 'top' : 'bottom'
    if (pop.getAttribute('side') !== side) pop.setAttribute('side', side)
    if (pop.dataset.tipSide !== side) pop.dataset.tipSide = side
    const left = Math.max(box.left + TOOLBAR_INSET, Math.min(box.right - TOOLBAR_INSET - bar.width, selection.left))
    if (above || below) return new DOMRect(left, selection.top, selection.width, selection.height)
    return new DOMRect(left, view.top + TOOLBAR_INSET - TOOLBAR_GAP, selection.width, 0)
  }

  #slashing(slash: Slash | null) {
    const pop = this.#slash!
    const list = pop.body.querySelector('[role="listbox"]')!
    const trail = pop.body.querySelector<HTMLElement>('.trail')!
    const content = this.#editor!.content()
    if (!slash) {
      content.removeAttribute('aria-activedescendant')
      content.removeAttribute('aria-controls')
      if (pop.open) pop.open = false
      return
    }
    list.innerHTML = slash.options
      .map((option, i) => `<div role="option" id="${list.id}-${i}" data-index="${i}" aria-selected="${i === slash.active}">${SLASH_ICONS[option.id] ?? ''}<span>${option.label}</span></div>`)
      .join('')
    list.setAttribute('aria-label', slash.trail.join(', ') || 'Blocks')
    trail.hidden = !slash.trail.length
    trail.innerHTML = ['Slash', ...slash.trail].map((step, i, all) => `<span${i === all.length - 1 ? ' class="here"' : ''}>${step}</span>`).join('<span class="sep">/</span>')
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
