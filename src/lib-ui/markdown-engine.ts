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
import { Compartment, EditorState, RangeSetBuilder } from '@codemirror/state'
import { Decoration, type DecorationSet, EditorView, keymap, placeholder, ViewPlugin, type ViewUpdate, drawSelection } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { defineLanguageFacet, HighlightStyle, Language, LanguageSupport, syntaxHighlighting, syntaxTree } from '@codemirror/language'
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search'
import { GFM, parser } from '@lezer/markdown'
import { tags as t } from '@lezer/highlight'

/** Markdown with GitHub's extensions (tables, strikethrough, task lists, autolinks), with no languages embedded in its code blocks. */
const markdown = new LanguageSupport(new Language(defineLanguageFacet(), parser.configure(GFM), [], 'markdown'))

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
})

/** The marks the preview hides off the selection's lines: a heading's `#`s, emphasis and code marks, a link's or an image's brackets and url. */
const MARKS = new Set(['HeaderMark', 'EmphasisMark', 'CodeMark', 'LinkMark', 'StrikethroughMark', 'URL'])
const hidden = Decoration.replace({})

/** The numbers of the lines any range of the selection touches. */
const selectedLines = (state: EditorState) => {
  const lines = new Set<number>()
  for (const r of state.selection.ranges) for (let n = state.doc.lineAt(r.from).number; n <= state.doc.lineAt(r.to).number; n++) lines.add(n)
  return lines
}

/** The markers to hide in what the view shows: every mark of `MARKS` on a line the selection doesn't touch, a heading's mark with the space after it. */
function concealed(view: EditorView): DecorationSet {
  const built = new RangeSetBuilder<Decoration>()
  const { state } = view
  const shown = selectedLines(state)
  for (const { from, to } of view.visibleRanges) {
    syntaxTree(state).iterate({
      from,
      to,
      enter: (node) => {
        if (node.name === 'FencedCode' || node.name === 'CodeBlock') return false
        if (!MARKS.has(node.name) || shown.has(state.doc.lineAt(node.from).number)) return
        if (node.name === 'URL' && !['Link', 'Image'].includes(node.node.parent?.name ?? '')) return
        const end = node.name === 'HeaderMark' && state.sliceDoc(node.to, node.to + 1) === ' ' ? node.to + 1 : node.to
        if (end > node.from) built.add(node.from, end, hidden)
      },
    })
  }
  return built.finish()
}

/** The live preview: markers hidden off the selection's lines, kept as they are while a mouse button is down. */
const preview = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    held = false
    #release: () => void
    constructor(readonly view: EditorView) {
      this.decorations = concealed(view)
      this.#release = () => {
        if (!this.held) return
        this.held = false
        this.decorations = concealed(this.view)
        this.view.dispatch({})
      }
      view.dom.ownerDocument.addEventListener('mouseup', this.#release)
    }
    update(u: ViewUpdate) {
      if (u.docChanged || u.viewportChanged || (u.selectionSet && !this.held)) this.decorations = concealed(u.view)
    }
    destroy() {
      this.view.dom.ownerDocument.removeEventListener('mouseup', this.#release)
    }
  },
  {
    decorations: (v) => v.decorations,
    eventHandlers: {
      mousedown(event) {
        if (event.button === 0) this.held = true
      },
    },
  },
)

/** CodeMirror's keys, less ⌘↵ (a blank line below), which pages keep for their own submit. */
const keys = [...defaultKeymap.filter((binding) => binding.key !== 'Mod-Enter'), ...historyKeymap, ...searchKeymap, indentWithTab]

/** What the element hands the engine. */
export type EditorInit = { parent: HTMLElement; value: string; placeholder: string; readonly: boolean; changed: (value: string) => void }

/** An editor in `parent`: its text read and replaced, its placeholder and read-only switched, and torn down. */
export type Editor = {
  value(): string
  /** Replaces the whole text, its undo history starting afresh and the caret at the start, as a textarea's value set does. */
  replace(value: string): void
  placeholder(text: string): void
  readonly(on: boolean): void
  focus(): void
  destroy(): void
}

export function createEditor({ parent, value, placeholder: hint, readonly, changed }: EditorInit): Editor {
  const shown = new Compartment()
  const locked = new Compartment()
  const lock = (on: boolean) => [EditorState.readOnly.of(on), EditorView.contentAttributes.of({ 'aria-readonly': String(on) })]
  let now = { hint, readonly }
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
        preview,
        theme,
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ spellcheck: 'true', autocapitalize: 'sentences' }),
        shown.of(placeholder(now.hint)),
        locked.of(lock(now.readonly)),
        keymap.of(keys),
        EditorView.updateListener.of((u) => u.docChanged && changed(u.state.doc.toString())),
      ],
    })
  const view = new EditorView({ parent, state: stateOf(value) })
  return {
    value: () => view.state.doc.toString(),
    replace: (next) => {
      const focused = view.hasFocus
      view.setState(stateOf(next))
      if (focused) view.focus()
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
    destroy: () => view.destroy(),
  }
}
