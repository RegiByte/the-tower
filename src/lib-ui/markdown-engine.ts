/**
 * The engine under `<tower-markdown-editor>`, served as `/lib-ui/markdown-engine.js`, which is internal: only
 * `markdown-editor.ts` imports it, and the element's contract never names it. CodeMirror 6 with its packages inlined
 * and minified, bundled once like the UI SDK, since its state package must be one instance on a page.
 *
 * The document is the markdown text itself, so what comes out is byte for byte what went in, changed only where the
 * user typed. It is styled in place: headings large, emphasis styled, code in the mono face, and the markers (`#`,
 * `**`, backticks, a link's url) hidden except on the lines the selection touches, where they show dimmed to be
 * edited. While a mouse button is down the markers stay as they are, so a drag doesn't move the text under it.
 *
 * A grip beside each block drags it to another place among its siblings; ⌘B, ⌘I and ⌘E format the selection as the
 * toolbar does; the search panel's search and replace are the engine's, the panel itself the element's to draw.
 */
import { Compartment, EditorSelection, EditorState, Prec, type ChangeSpec, type Range, type TransactionSpec, type SelectionRange, StateEffect, StateField } from '@codemirror/state'
import { Decoration, type DecorationSet, EditorView, keymap, type Panel, placeholder, runScopeHandlers, ViewPlugin, type ViewUpdate, drawSelection, WidgetType } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab, isolateHistory } from '@codemirror/commands'
import { defineLanguageFacet, HighlightStyle, Language, LanguageSupport, syntaxHighlighting, syntaxTree } from '@codemirror/language'
import { closeSearchPanel, findNext, findPrevious, getSearchQuery, highlightSelectionMatches, replaceAll, replaceNext, search, searchKeymap, SearchQuery, setSearchQuery } from '@codemirror/search'
import { GFM, parser } from '@lezer/markdown'
import { tags as t } from '@lezer/highlight'

/** Markdown with GitHub's extensions (tables, strikethrough, task lists, autolinks), with no languages embedded in its code blocks. */
const markdown = new LanguageSupport(new Language(defineLanguageFacet(), parser.configure(GFM), [], 'markdown'))

/** A node of the parsed markdown. */
type SyntaxNode = ReturnType<ReturnType<typeof syntaxTree>['resolveInner']>

const look = HighlightStyle.define([
  { tag: t.heading1, fontSize: '1.6em', fontWeight: '700' },
  { tag: t.heading2, fontSize: '1.35em', fontWeight: '700' },
  { tag: t.heading3, fontSize: '1.15em', fontWeight: '700' },
  { tag: [t.heading4, t.heading5, t.heading6], fontWeight: '700' },
  { tag: t.strong, fontWeight: '700' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.strikethrough, textDecoration: 'line-through' },
  { tag: t.link, color: 'var(--accent)', textDecoration: 'underline' },
  { tag: t.url, color: 'var(--muted)' },
  { tag: t.monospace, fontFamily: 'var(--mono)', fontSize: '0.92em' },
  { tag: t.quote, color: 'var(--muted)' },
  { tag: [t.processingInstruction, t.contentSeparator, t.labelName], color: 'var(--faint)' },
])

const theme = EditorView.theme({
  '&': { color: 'var(--ink)', backgroundColor: 'transparent', font: 'inherit', height: '100%' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { font: 'inherit', lineHeight: '1.6', overflow: 'auto', scrollbarWidth: 'thin', scrollbarColor: 'var(--line) transparent' },
  '.cm-content': { padding: 'var(--sp-xl)', caretColor: 'var(--ink)' },
  '.cm-line': { padding: '0' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--ink)' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
    backgroundColor: 'color-mix(in oklab, var(--accent) 28%, transparent)',
  },
  '.cm-placeholder': { color: 'var(--faint)' },
  '.cm-selectionMatch': { backgroundColor: 'color-mix(in oklab, var(--accent) 14%, transparent)' },
  '.cm-panels': { backgroundColor: 'var(--panel)', color: 'var(--ink)', borderColor: 'var(--line)' },
  '.cm-searchMatch': { backgroundColor: 'color-mix(in oklab, var(--needs) 30%, transparent)' },
  '.cm-searchMatch-selected': { backgroundColor: 'color-mix(in oklab, var(--needs) 55%, transparent)' },
  '.cm-tower-bullet': { color: 'var(--muted)' },
  '.cm-tower-task': {
    display: 'inline-block', boxSizing: 'border-box', width: '0.95em', height: '0.95em', marginRight: '0.1em', verticalAlign: '-0.12em',
    border: '1.5px solid var(--line-strong)', borderRadius: '3px', cursor: 'pointer', position: 'relative',
  },
  '.cm-tower-task[aria-checked="true"]': { backgroundColor: 'var(--accent)', borderColor: 'var(--accent)' },
  '.cm-tower-task[aria-checked="true"]::after': {
    content: '""', position: 'absolute', left: '0.28em', top: '0.08em', width: '0.22em', height: '0.45em',
    border: 'solid var(--panel)', borderWidth: '0 2px 2px 0', transform: 'rotate(45deg)',
  },
  '.cm-tower-quote': { borderLeft: '3px solid var(--line-strong)', paddingLeft: 'var(--sp-m) !important' },
  '.cm-tower-fence': { opacity: '0.45' },
  '.cm-tower-grip': {
    position: 'absolute', display: 'grid', placeItems: 'center', width: '14px', height: '22px', marginTop: '-11px', borderRadius: 'var(--radius-control)',
    color: 'var(--faint)', cursor: 'grab', touchAction: 'none', userSelect: 'none', zIndex: '2',
  },
  '.cm-tower-grip:hover, &.cm-tower-dragging .cm-tower-grip': { color: 'var(--ink)', backgroundColor: 'var(--hover)' },
  '.cm-tower-grip[hidden], .cm-tower-drop[hidden]': { display: 'none' },
  '&.cm-tower-dragging, &.cm-tower-dragging .cm-tower-grip': { cursor: 'grabbing' },
  '.cm-tower-drop': { position: 'absolute', height: '2px', marginTop: '-1px', borderRadius: '1px', backgroundColor: 'var(--accent)', pointerEvents: 'none', zIndex: '2' },
})

/** The marks the preview hides off the selection's lines: a heading's `#`s, emphasis and code marks, a link's or an image's brackets and url. */
const MARKS = new Set(['HeaderMark', 'EmphasisMark', 'CodeMark', 'LinkMark', 'StrikethroughMark', 'URL'])
const hidden = Decoration.replace({})
const quoteLine = Decoration.line({ class: 'cm-tower-quote' })
const fence = Decoration.mark({ class: 'cm-tower-fence' })

/** A bullet list's dash, `*` or `+`, drawn as a bullet. */
class Bullet extends WidgetType {
  eq() {
    return true
  }
  toDOM(view: EditorView) {
    const dot = view.dom.ownerDocument.createElement('span')
    dot.className = 'cm-tower-bullet'
    dot.textContent = '•'
    return dot
  }
}
const bullet = Decoration.replace({ widget: new Bullet() })

/** Toggles the box of the task on the line at `pos`: one change of the character inside its brackets, one undo step. */
const toggleTask = (view: EditorView, pos: number) => {
  if (view.state.readOnly) return
  const line = view.state.doc.lineAt(pos)
  const at = line.from + line.text.indexOf('[', pos - line.from) + 1
  const checked = view.state.sliceDoc(at, at + 1) !== ' '
  view.dispatch({ changes: { from: at, to: at + 1, insert: checked ? ' ' : 'x' }, annotations: isolateHistory.of('full'), userEvent: 'input.toggle' })
}

/** A task's `- [ ]` or `- [x]`, drawn as a box a click checks or clears. */
class TaskBox extends WidgetType {
  constructor(readonly checked: boolean) {
    super()
  }
  eq(other: TaskBox) {
    return other.checked === this.checked
  }
  toDOM(view: EditorView) {
    const box = view.dom.ownerDocument.createElement('span')
    box.className = 'cm-tower-task'
    box.setAttribute('role', 'checkbox')
    box.setAttribute('aria-checked', String(this.checked))
    box.addEventListener('mousedown', (event) => event.preventDefault())
    box.addEventListener('click', (event) => event.button === 0 && toggleTask(view, view.posAtDOM(box)))
    return box
  }
}
const taskBoxes = [false, true].map((checked) => Decoration.replace({ widget: new TaskBox(checked) }))

/** The numbers of the lines any range of the selection touches. */
const selectedLines = (state: EditorState) => {
  const lines = new Set<number>()
  for (const r of state.selection.ranges) for (let n = state.doc.lineAt(r.from).number; n <= state.doc.lineAt(r.to).number; n++) lines.add(n)
  return lines
}

/**
 * How the preview draws what the view shows. Off the selection's lines: every mark of `MARKS` hidden, a heading's mark
 * with the space after it; a quote's `>` hidden; a fence's backticks and info dimmed. Where no range of the selection
 * touches them: a bullet list's mark drawn as a bullet, a task's mark and box as a box to click. Each line of a quote
 * has a bar beside it.
 */
function concealed(view: EditorView): DecorationSet {
  const { state } = view
  const shown = selectedLines(state)
  const offCaret = (pos: number) => !shown.has(state.doc.lineAt(pos).number)
  const untouched = (from: number, to: number) => !state.selection.ranges.some((r) => r.from <= to && r.to >= from)
  const withSpace = (to: number) => (state.sliceDoc(to, to + 1) === ' ' ? to + 1 : to)
  const found: Range<Decoration>[] = []
  const quoted = new Set<number>()
  for (const { from, to } of view.visibleRanges) {
    syntaxTree(state).iterate({
      from,
      to,
      enter: (node) => {
        switch (node.name) {
          case 'CodeBlock':
            return false
          case 'FencedCode':
            for (let part = node.node.firstChild; part; part = part.nextSibling) {
              if ((part.name === 'CodeMark' || part.name === 'CodeInfo') && offCaret(part.from)) found.push(fence.range(part.from, part.to))
            }
            return false
          case 'Blockquote':
            for (let n = state.doc.lineAt(node.from).number; n <= state.doc.lineAt(node.to).number; n++) {
              if (!quoted.has(n)) found.push(quoteLine.range(state.doc.line(n).from))
              quoted.add(n)
            }
            return
          case 'QuoteMark':
            if (offCaret(node.from)) found.push(hidden.range(node.from, withSpace(node.to)))
            return
          case 'ListMark':
            if (node.node.parent?.parent?.name === 'BulletList' && node.node.nextSibling?.name !== 'Task' && untouched(node.from, node.to)) found.push(bullet.range(node.from, node.to))
            return
          case 'TaskMarker': {
            const mark = node.node.parent?.prevSibling
            const start = mark?.name === 'ListMark' ? mark.from : node.from
            if (untouched(start, node.to)) found.push(taskBoxes[Number(state.sliceDoc(node.from + 1, node.from + 2) !== ' ')]!.range(start, node.to))
            return
          }
        }
        if (!MARKS.has(node.name) || !offCaret(node.from)) return
        if (node.name === 'URL' && !['Link', 'Image'].includes(node.node.parent?.name ?? '')) return
        const end = node.name === 'HeaderMark' ? withSpace(node.to) : node.to
        if (end > node.from) found.push(hidden.range(node.from, end))
      },
    })
  }
  return Decoration.set(found, true)
}

/** Whether a mouse button went down in the editor and is not yet up: a drag is choosing a selection. */
const holding = StateEffect.define<boolean>()
const held = StateField.define<boolean>({
  create: () => false,
  update: (was, tr) => tr.effects.reduce((now, effect) => (effect.is(holding) ? effect.value : now), was),
})

/** Says `held` as the main mouse button goes down in the editor and comes up anywhere. */
const pointer = ViewPlugin.fromClass(
  class {
    #release: () => void
    constructor(readonly view: EditorView) {
      this.#release = () => view.state.field(held) && view.dispatch({ effects: holding.of(false) })
      view.dom.ownerDocument.addEventListener('mouseup', this.#release)
    }
    destroy() {
      this.view.dom.ownerDocument.removeEventListener('mouseup', this.#release)
    }
  },
  {
    eventHandlers: {
      mousedown(event, view) {
        if (event.button === 0) view.dispatch({ effects: holding.of(true) })
      },
    },
  },
)

/** The live preview, kept as it is while a mouse button is held, so a drag doesn't move the text under it. */
const preview = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = concealed(view)
    }
    update(u: ViewUpdate) {
      const holds = u.state.field(held)
      const released = u.startState.field(held) && !holds
      if (u.docChanged || u.viewportChanged || released || (u.selectionSet && !holds)) this.decorations = concealed(u.view)
    }
  },
  { decorations: (v) => v.decorations },
)

/** The ways a selection is formatted: each wraps it in markdown's marks, or unwraps what it is already inside. */
export type Format = 'bold' | 'italic' | 'strike' | 'code' | 'link' | 'heading'

/** The marks each inline format writes around a selection, the node they make and the name of those marks in it. */
const WRAPS = {
  bold: { mark: '**', node: 'StrongEmphasis', marks: 'EmphasisMark' },
  italic: { mark: '*', node: 'Emphasis', marks: 'EmphasisMark' },
  strike: { mark: '~~', node: 'Strikethrough', marks: 'StrikethroughMark' },
  code: { mark: '`', node: 'InlineCode', marks: 'CodeMark' },
  link: { mark: '[', node: 'Link', marks: 'LinkMark' },
} as const

/** The innermost node named `name` holding all of `range`. */
const around = (state: EditorState, range: SelectionRange, name: string) => {
  for (let node: SyntaxNode | null = syntaxTree(state).resolveInner(range.from, 1); node; node = node.parent) {
    if (node.name === name && node.from <= range.from && node.to >= range.to) return node
  }
  return null
}

/** A link's marks to take out to leave its text: from its start through `[`, and from `]` to its end, url and all. */
const linkMarks = (link: SyntaxNode) => {
  const close = link.getChildren('LinkMark')[1]
  return close ? [{ from: link.from, to: link.from + 1 }, { from: close.from, to: link.to }] : []
}

/** Each range wrapped in `kind`'s marks, or the node of that kind it is inside unwrapped. A link wrapped selects its url to be typed over. */
const wrapped = (state: EditorState, kind: keyof typeof WRAPS) =>
  state.changeByRange((range) => {
    const { mark, node, marks } = WRAPS[kind]
    const inside = around(state, range, node)
    if (inside) {
      const changes = state.changes(kind === 'link' ? linkMarks(inside) : inside.getChildren(marks).map(({ from, to }) => ({ from, to })))
      return { changes, range: range.map(changes) }
    }
    if (kind === 'link') {
      const changes = state.changes([{ from: range.from, insert: '[' }, { from: range.to, insert: '](url)' }])
      return { changes, range: EditorSelection.range(range.to + 3, range.to + 6) }
    }
    return { changes: state.changes([{ from: range.from, insert: mark }, { from: range.to, insert: mark }]), range: EditorSelection.range(range.from + mark.length, range.to + mark.length) }
  })

/** Each line the selection touches made a second level heading, or, when the first already is a heading, every heading mark taken off. */
const headed = (state: EditorState): TransactionSpec => {
  const lines = [...selectedLines(state)].map((n) => state.doc.line(n))
  const off = /^#{1,6} /.test(lines[0]!.text)
  const changes = lines.flatMap((line): ChangeSpec[] => {
    const mark = /^#{1,6} /.exec(line.text)?.[0]
    if (off) return mark ? [{ from: line.from, to: line.from + mark.length }] : []
    return mark ? [] : [{ from: line.from, insert: '## ' }]
  })
  return { changes }
}

/** Formats the selection as `kind`, unless the text can't be changed. */
const formatIn = (view: EditorView, kind: Format) => {
  if (view.state.readOnly) return false
  view.dispatch(view.state.update(kind === 'heading' ? headed(view.state) : wrapped(view.state, kind), { userEvent: 'input.format', scrollIntoView: true }))
  return true
}

/** The editing chords, taken while the focus is in the text, ahead of CodeMirror's own (⌘I selects the node around the selection there). */
const formatKeys = Prec.high(
  keymap.of([
    { key: 'Mod-b', run: (view) => formatIn(view, 'bold') },
    { key: 'Mod-i', run: (view) => formatIn(view, 'italic') },
    { key: 'Mod-e', run: (view) => formatIn(view, 'code') },
  ]),
)

/** A span of whole lines. */
type Lines = { from: number; to: number }

/** A block that moves whole, and the blocks beside it in what holds it, itself at `index`: the places it can move between. */
type Block = Lines & { siblings: Lines[]; index: number }

const LISTS = new Set(['BulletList', 'OrderedList'])

/**
 * The block whose lines hold `pos`: the innermost list item holding it, its nested items with it, or else the block
 * of the top level holding it. A list moves item by item, its first line being its first item's.
 */
function blockAt(state: EditorState, pos: number): Block | null {
  const linesOf = (node: SyntaxNode): Lines => ({ from: state.doc.lineAt(node.from).from, to: state.doc.lineAt(node.to).to })
  for (let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, 1); node?.parent; node = node.parent) {
    const parent = node.parent
    if (node.name !== 'ListItem' && (parent.name !== 'Document' || LISTS.has(node.name))) continue
    const siblings: Lines[] = []
    for (let s = parent.firstChild; s; s = s.nextSibling) siblings.push(linesOf(s))
    const own = linesOf(node)
    return { ...own, siblings, index: siblings.findIndex((s) => s.from === own.from) }
  }
  return null
}

/**
 * Moves `block` to the place `to` among its siblings (before the sibling at `to`, or after the last): the block's
 * lines are cut with the lines between them and the next block (the previous, for the last) and set down there,
 * so the text changes only by the move. One undo step; the caret lands at the block's start.
 */
function moveBlock(view: EditorView, block: Block, to: number) {
  const { siblings: s, index: k } = block
  if (to === k || to === k + 1) return
  const doc = view.state.doc
  const last = k === s.length - 1
  const cut = last ? { from: s[k - 1]!.to, to: block.to } : { from: block.from, to: s[k + 1]!.from }
  const text = doc.sliceString(block.from, block.to)
  const gap = last ? doc.sliceString(cut.from, block.from) : doc.sliceString(block.to, cut.to)
  const put = to === s.length ? { at: s[to - 1]!.to, insert: gap + text, lead: gap.length } : { at: s[to]!.from, insert: text + gap, lead: 0 }
  const changes = view.state.changes([cut, { from: put.at, insert: put.insert }])
  const start = changes.mapPos(put.at, -1) + put.lead
  view.dispatch({ changes, selection: { anchor: start }, annotations: isolateHistory.of('full'), userEvent: 'move.drop' })
}

/** Where the grip stands, in the scroller's coordinates, and the drop line while a drag is on: null where it shows by no block. */
type Placed = { grip: { left: number; middle: number }; drop: { left: number; width: number; top: number } | null } | null

const GRIP = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="currentColor"><circle cx="5.5" cy="3.5" r="1.3"/><circle cx="10.5" cy="3.5" r="1.3"/><circle cx="5.5" cy="8" r="1.3"/><circle cx="10.5" cy="8" r="1.3"/><circle cx="5.5" cy="12.5" r="1.3"/><circle cx="10.5" cy="12.5" r="1.3"/></svg>'

/** How close to the scroller's top or bottom edge a drag scrolls it, and by how much a move there. */
const EDGE = 24
const EDGE_STEP = 12

/**
 * The grip beside a block, dragged to move it. It shows by the block under the mouse; where nothing hovers (a touch
 * screen) by the block holding the caret while the text has the focus. While dragged, a line marks where the block
 * would land among its siblings, and letting go moves it there. Pointer events with the pointer captured, so a
 * mouse, a pen and a finger drag alike. None while the text can't be changed.
 */
const grip = ViewPlugin.fromClass(
  class {
    #grip: HTMLElement
    #drop: HTMLElement
    #hover: number | null = null
    #drag: { block: Block; to: number; pointer: number } | null = null
    #touch: MediaQueryList

    constructor(readonly view: EditorView) {
      const doc = view.dom.ownerDocument
      this.#touch = doc.defaultView!.matchMedia('(hover: none)')
      this.#grip = doc.createElement('div')
      this.#grip.className = 'cm-tower-grip'
      this.#grip.setAttribute('aria-hidden', 'true')
      this.#grip.innerHTML = GRIP
      this.#drop = doc.createElement('div')
      this.#drop.className = 'cm-tower-drop'
      this.#grip.hidden = this.#drop.hidden = true
      view.scrollDOM.append(this.#grip, this.#drop)
      this.#grip.addEventListener('pointerdown', this.#start)
      this.#grip.addEventListener('pointermove', this.#move)
      this.#grip.addEventListener('pointerup', this.#end)
      this.#grip.addEventListener('lostpointercapture', this.#cancel)
      this.#grip.addEventListener('mousedown', (event) => event.preventDefault())
      view.dom.addEventListener('mousemove', this.#hovering)
      view.dom.addEventListener('mouseleave', this.#left)
    }

    update(u: ViewUpdate) {
      if (u.docChanged || u.selectionSet || u.viewportChanged || u.geometryChanged || u.focusChanged || u.startState.readOnly !== u.state.readOnly || syntaxTree(u.startState) !== syntaxTree(u.state)) {
        if ((u.docChanged || (u.state.readOnly && !u.startState.readOnly)) && this.#drag) this.#cancel()
        if (u.docChanged && this.#hover !== null) this.#hover = u.state.doc.lineAt(u.changes.mapPos(this.#hover)).from
        this.#measure()
      }
    }

    /** Places the grip and the drop line once the view's layout is read. */
    #measure() {
      this.view.requestMeasure({ key: this, read: () => this.#read(), write: (placed) => this.#draw(placed) })
    }

    destroy() {
      this.#grip.remove()
      this.#drop.remove()
      this.view.dom.removeEventListener('mousemove', this.#hovering)
      this.view.dom.removeEventListener('mouseleave', this.#left)
    }

    /** The block the grip stands by: the one dragged, under the mouse, or holding the caret on a touch screen. */
    #shown(): Block | null {
      const { state } = this.view
      if (this.#drag) return this.#drag.block
      if (state.readOnly) return null
      const at = this.#hover ?? (this.#touch.matches && this.view.hasFocus ? state.selection.main.head : null)
      if (at === null) return null
      const line = state.doc.lineAt(at)
      const indent = /^\s*/.exec(line.text)![0].length
      return indent === line.length ? null : blockAt(state, line.from + indent)
    }

    /**
     * Where the line at `pos` starts, in the scroller's own coordinates: its first character when indented (a nested
     * item), else the line's own edge, left of what a line draws before its text (a quote's bar).
     */
    #at(pos: number) {
      const line = this.view.state.doc.lineAt(pos)
      const indent = /^\s*/.exec(line.text)![0].length
      const c = this.view.coordsAtPos(line.from + indent, 1)
      if (!c) return null
      const { node } = this.view.domAtPos(line.from)
      const edge = (node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement)?.closest('.cm-line')?.getBoundingClientRect().left
      const left = indent || edge === undefined ? c.left : edge
      const box = this.view.scrollDOM.getBoundingClientRect()
      return { left: left - box.left + this.view.scrollDOM.scrollLeft, middle: (c.top + c.bottom) / 2 - box.top + this.view.scrollDOM.scrollTop }
    }

    #place() {
      this.#draw(this.#read())
    }

    #read(): Placed {
      const block = this.#shown()
      const at = block && this.#at(block.from)
      if (!at) return null
      if (!this.#drag) return { grip: at, drop: null }
      const box = this.view.scrollDOM.getBoundingClientRect()
      const content = this.view.contentDOM.getBoundingClientRect()
      const right = content.right - box.left + this.view.scrollDOM.scrollLeft - parseFloat(this.view.dom.ownerDocument.defaultView!.getComputedStyle(this.view.contentDOM).paddingRight)
      const top = this.#edges(this.#drag.block)[this.#drag.to]! - box.top + this.view.scrollDOM.scrollTop
      return { grip: at, drop: { left: at.left, width: Math.max(0, right - at.left), top } }
    }

    #draw(placed: Placed) {
      this.#grip.hidden = !placed
      this.#drop.hidden = !placed?.drop
      if (placed) Object.assign(this.#grip.style, { left: `${Math.max(0, placed.grip.left - 16)}px`, top: `${placed.grip.middle}px` })
      if (placed?.drop) Object.assign(this.#drop.style, { left: `${placed.drop.left}px`, width: `${placed.drop.width}px`, top: `${placed.drop.top}px` })
    }

    /** Where each place among the block's siblings is on the screen: before each sibling, then after the last. */
    #edges(block: Block) {
      const top = (pos: number) => this.view.lineBlockAt(pos).top + this.view.documentTop
      const bottom = (pos: number) => this.view.lineBlockAt(pos).bottom + this.view.documentTop
      const s = block.siblings
      return [...s.map((sib, i) => (i === 0 ? top(sib.from) : (bottom(s[i - 1]!.to) + top(sib.from)) / 2)), bottom(s.at(-1)!.to)]
    }

    #hovering = (event: MouseEvent) => {
      if (this.#drag) return
      const content = this.view.contentDOM.getBoundingClientRect()
      const inside = event.clientY >= content.top && event.clientY <= content.bottom
      const pos = inside ? this.view.posAtCoords({ x: event.clientX, y: event.clientY }, false) : null
      const at = pos === null ? null : this.view.state.doc.lineAt(pos).from
      if (at === this.#hover) return
      this.#hover = at
      this.#measure()
    }

    #left = () => {
      if (this.#drag || this.#hover === null) return
      this.#hover = null
      this.#measure()
    }

    #start = (event: PointerEvent) => {
      const block = this.#shown()
      if (!block || event.button !== 0 || this.view.state.readOnly) return
      event.preventDefault()
      this.#grip.setPointerCapture(event.pointerId)
      this.#drag = { block, to: block.index, pointer: event.pointerId }
      this.view.dom.classList.add('cm-tower-dragging')
      this.#place()
    }

    #move = (event: PointerEvent) => {
      const drag = this.#drag
      if (!drag || event.pointerId !== drag.pointer) return
      const box = this.view.scrollDOM.getBoundingClientRect()
      if (event.clientY < box.top + EDGE) this.view.scrollDOM.scrollTop -= EDGE_STEP
      if (event.clientY > box.bottom - EDGE) this.view.scrollDOM.scrollTop += EDGE_STEP
      const edges = this.#edges(drag.block)
      drag.to = edges.reduce((best, y, i) => (Math.abs(y - event.clientY) < Math.abs(edges[best]! - event.clientY) ? i : best), 0)
      this.#place()
    }

    #end = (event: PointerEvent) => {
      const drag = this.#drag
      if (!drag || event.pointerId !== drag.pointer) return
      this.#cancel()
      moveBlock(this.view, drag.block, drag.to)
    }

    #cancel = () => {
      if (!this.#drag) return
      this.#drag = null
      this.view.dom.classList.remove('cm-tower-dragging')
      this.#place()
    }
  },
)

/** What is searched for and what replaces it: the panel's fields and switches. */
export type Query = { search: string; replace: string; caseSensitive: boolean; wholeWord: boolean; regexp: boolean }

/** The search as it stands: its query, whether it reads (a regular expression may not), how many matches up to `FOUND_LIMIT`, and which of them is selected, from 1, or 0. */
export type Found = { query: Query; valid: boolean; total: number; current: number; more: boolean }

/** What the search panel does to the text, for the element that draws it. `keys` runs the search's own chords (Escape closes it, ⌘G finds the next) for a key pressed in the panel, saying whether one ran. */
export type Find = { set(query: Query): void; next(): void; previous(): void; replace(): void; replaceAll(): void; close(): void; keys(event: KeyboardEvent): boolean }

/** The search panel the element draws: its element, which holds a field marked `main-field` that takes the focus as it opens, and how it shows the search as it changes. */
export type FindPanel = { dom: HTMLElement; found(found: Found, readonly: boolean): void }

/** How many matches are counted before the count stops and says there are more. */
const FOUND_LIMIT = 1000

const foundIn = (state: EditorState): Found => {
  const q = getSearchQuery(state)
  const query = { search: q.search, replace: q.replace, caseSensitive: q.caseSensitive, wholeWord: q.wholeWord, regexp: q.regexp }
  const found = { query, valid: q.valid, total: 0, current: 0, more: false }
  if (!q.search || !q.valid) return found
  const { main } = state.selection
  const matches = q.getCursor(state)
  for (let m = matches.next(); !m.done; m = matches.next()) {
    if (found.total === FOUND_LIMIT) return { ...found, more: true }
    found.total++
    if (m.value.from === main.from && m.value.to === main.to) found.current = found.total
  }
  return found
}

/** The search panel for `view`, drawn by `draw` and kept told of the search as the text, the selection or the query change. */
const findPanel = (view: EditorView, draw: (find: Find) => FindPanel): Panel => {
  const panel = draw({
    set: (query) => view.dispatch({ effects: setSearchQuery.of(new SearchQuery(query)) }),
    next: () => void findNext(view),
    previous: () => void findPrevious(view),
    replace: () => void replaceNext(view),
    replaceAll: () => void replaceAll(view),
    close: () => void closeSearchPanel(view),
    keys: (event) => runScopeHandlers(view, event, 'search-panel'),
  })
  const tell = (state: EditorState) => panel.found(foundIn(state), state.readOnly)
  return {
    dom: panel.dom,
    top: true,
    mount: () => {
      tell(view.state)
      const field = panel.dom.querySelector<HTMLInputElement>('[main-field]')
      field?.focus()
      field?.select()
    },
    update: (u) => {
      const queried = u.transactions.some((tr) => tr.effects.some((e) => e.is(setSearchQuery)))
      if (u.docChanged || u.selectionSet || queried || u.startState.readOnly !== u.state.readOnly) tell(u.state)
    },
  }
}

/** What a slash command writes in place of `/` and what was typed after it, and where the caret goes in it: its end when not said. */
export type SlashItem = { id: string; label: string; also: string; text: string; caret?: number }

const TABLE = '| Column | Column |\n| --- | --- |\n|  |  |'

/** The slash commands, in the order they are offered. A divider is `***`: `---` under a paragraph's line makes that line a heading. */
export const SLASH: SlashItem[] = [
  { id: 'heading1', label: 'Heading 1', also: 'h1 title', text: '# ' },
  { id: 'heading2', label: 'Heading 2', also: 'h2', text: '## ' },
  { id: 'heading3', label: 'Heading 3', also: 'h3', text: '### ' },
  { id: 'bullets', label: 'Bulleted list', also: 'ul unordered', text: '- ' },
  { id: 'numbers', label: 'Numbered list', also: 'ol ordered', text: '1. ' },
  { id: 'task', label: 'Task', also: 'todo checkbox', text: '- [ ] ' },
  { id: 'quote', label: 'Quote', also: 'blockquote', text: '> ' },
  { id: 'code', label: 'Code block', also: 'fence pre', text: '```\n\n```', caret: 4 },
  { id: 'table', label: 'Table', also: 'grid', text: TABLE, caret: TABLE.lastIndexOf('\n') + 2 },
  { id: 'divider', label: 'Divider', also: 'rule hr line', text: '***\n' },
]

/** The slash menu as it is offered: where `/` and the query after it are, the commands matching the query, and the one Enter picks. */
export type Slash = { from: number; to: number; items: SlashItem[]; active: number }

/** Where a slash command is being typed: `/` and letters after it, the only text on its line but indentation before it and spaces after the caret. */
const slashAt = (state: EditorState) => {
  const { main } = state.selection
  if (!main.empty || state.selection.ranges.length > 1) return null
  const line = state.doc.lineAt(main.head)
  const typed = /^(\s*)\/([\w-]*)$/.exec(state.sliceDoc(line.from, main.head))
  if (state.sliceDoc(main.head, line.to).trim()) return null
  return typed ? { from: line.from + typed[1]!.length, to: main.head, query: typed[2]!.toLowerCase() } : null
}

const slashMove = StateEffect.define<number>()
const slashOff = StateEffect.define<null>()

/**
 * The slash menu: offered as `/` is typed where `slashAt` finds it, narrowed by what is typed after, until the caret
 * leaves it, nothing matches or Escape closes it. Opened only by typing the `/`, so a closed one stays closed.
 */
const slash = StateField.define<Slash | null>({
  create: () => null,
  update(was, tr) {
    if (!tr.docChanged && !tr.selection && !tr.effects.length) return was
    const at = slashAt(tr.state)
    if (!at || tr.effects.some((e) => e.is(slashOff))) return null
    const opening = !was && tr.docChanged && tr.isUserEvent('input.type') && at.query === ''
    if (!opening && (!was || tr.changes.mapPos(was.from) !== at.from)) return null
    const items = SLASH.filter((item) => `${item.label} ${item.also}`.toLowerCase().includes(at.query))
    if (!items.length) return null
    const moved = tr.effects.reduce<number | undefined>((now, e) => (e.is(slashMove) ? e.value : now), undefined)
    const kept = was && was.items.length === items.length && was.items.every((item, i) => item === items[i]) ? was.active : 0
    const active = moved === undefined ? kept : (moved + items.length) % items.length
    return { from: at.from, to: at.to, items, active }
  },
})

/** Writes the slash command at `index` of the menu in place of what was typed for it, each of its lines after the first indented as the line it is typed on. */
const pickSlash = (view: EditorView, index: number) => {
  const offered = view.state.field(slash)
  const item = offered?.items[index]
  if (!offered || !item) return false
  const indent = view.state.sliceDoc(view.state.doc.lineAt(offered.from).from, offered.from)
  const indented = (text: string) => text.replaceAll('\n', `\n${indent}`)
  const insert = indented(item.text)
  const caret = indented(item.text.slice(0, item.caret ?? item.text.length)).length
  view.dispatch({ changes: { from: offered.from, to: offered.to, insert }, selection: { anchor: offered.from + caret }, userEvent: 'input.complete' })
  return true
}

/** The keys of an open slash menu, ahead of every other: the arrows move through it, Enter and Tab pick, Escape closes it. */
const slashKeys = Prec.highest(
  keymap.of([
    { key: 'ArrowDown', run: (view) => moveSlash(view, 1) },
    { key: 'ArrowUp', run: (view) => moveSlash(view, -1) },
    { key: 'Enter', run: (view) => !!view.state.field(slash) && pickSlash(view, view.state.field(slash)!.active) },
    { key: 'Tab', run: (view) => !!view.state.field(slash) && pickSlash(view, view.state.field(slash)!.active) },
    { key: 'Escape', run: (view) => !!view.state.field(slash) && (view.dispatch({ effects: slashOff.of(null) }), true) },
  ]),
)

function moveSlash(view: EditorView, by: number) {
  const offered = view.state.field(slash)
  if (!offered) return false
  view.dispatch({ effects: slashMove.of(offered.active + by) })
  return true
}

/** The box of the text from `from` to `to` on the screen: its lines' height, the width of its line when on one, the content's when on several. */
const boxOf = (view: EditorView, from: number, to: number) => {
  const start = view.coordsAtPos(from, 1)
  const end = view.coordsAtPos(to, -1)
  if (!start || !end) return new DOMRect(0, 0, 0, 0)
  if (start.top === end.top) return new DOMRect(start.left, start.top, end.right - start.left, end.bottom - start.top)
  const content = view.contentDOM.getBoundingClientRect()
  return new DOMRect(content.left, start.top, content.width, end.bottom - start.top)
}

/** CodeMirror's keys, less ⌘↵ (a blank line below), which pages keep for their own submit. */
const keys = [...defaultKeymap.filter((binding) => binding.key !== 'Mod-Enter'), ...historyKeymap, ...searchKeymap, indentWithTab]

/**
 * What the element hands the engine. `selecting` says whether a selection is chosen to format: the editor focused and
 * changeable, a range selected and no mouse button held; `slashing`, the slash menu as it changes, `null` once closed.
 */
export type EditorInit = {
  parent: HTMLElement
  value: string
  placeholder: string
  readonly: boolean
  changed: (value: string) => void
  selecting: (on: boolean) => void
  slashing: (slash: Slash | null) => void
  finding: (find: Find) => FindPanel
}

/** An editor in `parent`: its text read and replaced, its placeholder and read-only switched, formatted, and torn down. */
export type Editor = {
  value(): string
  /** Replaces the whole text, its undo history starting afresh and the caret at the start, as a textarea's value set does. */
  replace(value: string): void
  placeholder(text: string): void
  readonly(on: boolean): void
  focus(): void
  /** Wraps the selection in `kind`'s marks, or unwraps it when it is inside them; a heading toggles its lines. */
  format(kind: Format): void
  /** Writes the slash command at `index` of the open menu. */
  pick(index: number): void
  /** Where the main selection is on the screen. */
  selectionBox(): DOMRect
  /** Where the open slash menu's `/` is on the screen. */
  slashBox(): DOMRect
  /** The editable element, for the attributes that name and describe it. */
  content(): HTMLElement
  destroy(): void
}

export function createEditor({ parent, value, placeholder: hint, readonly, changed, selecting, slashing, finding }: EditorInit): Editor {
  const shown = new Compartment()
  const locked = new Compartment()
  const lock = (on: boolean) => [EditorState.readOnly.of(on), EditorView.contentAttributes.of({ 'aria-readonly': String(on) })]
  let now = { hint, readonly }
  let said = { selecting: false, slash: null as Slash | null }
  const report = (view: EditorView) => {
    const { state } = view
    const focused = view.root.activeElement === view.contentDOM
    const choosing = focused && !state.readOnly && !state.selection.main.empty && !state.field(held)
    const offered = focused ? state.field(slash) : null
    if (choosing !== said.selecting) selecting(choosing)
    if (offered !== said.slash) slashing(offered)
    said = { selecting: choosing, slash: offered }
  }
  const stateOf = (doc: string) =>
    EditorState.create({
      doc,
      extensions: [
        history(),
        drawSelection(),
        search({ top: true, createPanel: (view) => findPanel(view, finding) }),
        highlightSelectionMatches(),
        markdown,
        syntaxHighlighting(look),
        held,
        pointer,
        preview,
        slash,
        slashKeys,
        formatKeys,
        grip,
        theme,
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ spellcheck: 'true', autocapitalize: 'sentences' }),
        shown.of(placeholder(now.hint)),
        locked.of(lock(now.readonly)),
        keymap.of(keys),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) changed(u.state.doc.toString())
          report(u.view)
        }),
      ],
    })
  const view = new EditorView({ parent, state: stateOf(value) })
  return {
    value: () => view.state.doc.toString(),
    replace: (next) => {
      const focused = view.hasFocus
      view.setState(stateOf(next))
      if (focused) view.focus()
      report(view)
    },
    placeholder: (text) => {
      now = { ...now, hint: text }
      view.dispatch({ effects: shown.reconfigure(placeholder(text)) })
    },
    readonly: (on) => {
      now = { ...now, readonly: on }
      view.dispatch({ effects: locked.reconfigure(lock(on)) })
    },
    focus: () => view.focus(),
    format: (kind) => void formatIn(view, kind),
    pick: (index) => void pickSlash(view, index),
    selectionBox: () => boxOf(view, view.state.selection.main.from, view.state.selection.main.to),
    slashBox: () => {
      const offered = view.state.field(slash)
      return offered ? boxOf(view, offered.from, offered.to) : new DOMRect(0, 0, 0, 0)
    },
    content: () => view.contentDOM,
    destroy: () => view.destroy(),
  }
}
