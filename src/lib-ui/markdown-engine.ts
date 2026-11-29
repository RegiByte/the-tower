/**
 * The engine under `<tower-markdown-editor>`, served as `/lib-ui/markdown-engine.js`, which is internal: only
 * `markdown-editor.ts` imports it, and the element's contract never names it. CodeMirror 6 with its packages inlined
 * and minified, bundled once like the UI SDK, since its state package must be one instance on a page.
 *
 * The document is the markdown text itself, so what comes out is byte for byte what went in, changed only where the
 * user typed. It is styled in place: headings large, emphasis styled, code in the mono face, and the markers (`#`,
 * `**`, backticks, a link's url) hidden except on the lines the selection touches, where they show dimmed to be
 * edited. While a mouse button is down the markers stay as they are, so a drag doesn't move the text under it.
 */
import { Compartment, EditorSelection, EditorState, Prec, type ChangeSpec, type Range, type TransactionSpec, type SelectionRange, StateEffect, StateField } from '@codemirror/state'
import { Decoration, type DecorationSet, EditorView, keymap, placeholder, ViewPlugin, type ViewUpdate, drawSelection, WidgetType } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab, isolateHistory } from '@codemirror/commands'
import { defineLanguageFacet, HighlightStyle, Language, LanguageSupport, syntaxHighlighting, syntaxTree } from '@codemirror/language'
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search'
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

export function createEditor({ parent, value, placeholder: hint, readonly, changed, selecting, slashing }: EditorInit): Editor {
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
        search({ top: true }),
        highlightSelectionMatches(),
        markdown,
        syntaxHighlighting(look),
        held,
        pointer,
        preview,
        slash,
        slashKeys,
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
    format: (kind) => {
      if (view.state.readOnly) return
      view.dispatch(view.state.update(kind === 'heading' ? headed(view.state) : wrapped(view.state, kind), { userEvent: 'input.format', scrollIntoView: true }))
    },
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
