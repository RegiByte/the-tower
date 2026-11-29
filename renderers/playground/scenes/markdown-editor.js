import { fail } from '../checks.js'

/**
 * `<tower-markdown-editor>` holding a short document, redrawn through the morph every 100 ms once started, a line
 * above it changing each time. Its text comes back byte for byte; what is typed lands at the caret across redraws,
 * fires `input` with the markdown, and undoes as one step; the markers hide off the caret's lines; `value` set from
 * outside replaces the text with no `input`; `change` fires once as the focus leaves after a change; `readonly`
 * written by a redraw keeps keys out.
 */

/** The document: a heading, emphasis, code, a link, a nested list, a quote and a table, with no trailing newline. */
export const TEXT = [
  '# Notes for later',
  '',
  'Some **bold** words, *emphasis*, `code` and a [link](https://example.com).',
  '',
  '- one',
  '  - nested',
  '',
  '> a quote',
  '',
  '| a | b |',
  '|---|---|',
  '| 1 | 2 |',
].join('\n')

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'markdown-editor',
  title: '<tower-markdown-editor>',
  about: 'Markdown in and out, byte for byte, styled in place; its markers show only on the caret\'s lines. Redrawn every 100 ms.',
  size: [520, 420],
  css: `#tick { font-size: var(--fs-xs); color: var(--muted); }
  #ed { height: 330px; border: 1px solid var(--line-strong); border-radius: var(--radius-control); background: var(--panel); }`,
  html: () => `<div id="host"></div><input id="after" aria-label="after" placeholder="after">`,
  async wire(doc, win) {
    const { morph } = await import('/lib/morph.js')
    await import('/lib-ui/markdown-editor.js')
    await customElements.whenDefined('tower-markdown-editor')
    const host = /** @type {HTMLElement} */ (doc.getElementById('host'))
    let tick = 0
    let readonly = false
    /** @type {ReturnType<typeof setInterval> | undefined} */
    let timer
    const draw = () => {
      tick++
      morph(host, `<p id="tick">drawn ${tick} times</p><tower-markdown-editor id="ed" data-owned="children" label="Notes" placeholder="Write…"${readonly ? ' readonly' : ''}></tower-markdown-editor>`)
    }
    draw()
    const ed = /** @type {HTMLElement & { value: string, focus(): void }} */ (doc.getElementById('ed'))
    ed.value = TEXT
    /** @type {{ t: string, value: string }[]} */
    const events = []
    for (const t of ['input', 'change']) host.addEventListener(t, (e) => events.push({ t, value: /** @type {CustomEvent} */ (e).detail?.value }))
    const errors = /** @type {string[]} */ ([])
    win.addEventListener('error', (e) => errors.push(String(e.message)))
    const lineText = (/** @type {number} */ n) => /** @type {HTMLElement} */ (ed.querySelectorAll('.cm-line')[n])?.textContent ?? null

    return {
      start: () => ((timer = setInterval(draw, 100)), true),
      stop: () => (clearInterval(timer), tick),
      /** The text is the document, byte for byte, and nothing fired yet. */
      untouched: () => {
        const seen = { same: ed.value === TEXT, events: events.length }
        if (!seen.same || seen.events) fail('the editor should give back the text it was given, having fired nothing', seen)
        return seen
      },
      /** The caret at the start of the text, the focus in it. */
      focus: () => (win.focus(), ed.focus(), doc.activeElement?.closest('tower-markdown-editor') === ed),
      /** `typed` is at the start of the text, the rest as it was, the last `input` saying so; the element is the one first drawn. */
      typed: (/** @type {string} */ typed) => {
        const inputs = events.filter((e) => e.t === 'input')
        const seen = { start: ed.value.slice(0, typed.length + 4), same: ed.value === typed + TEXT, inputs: inputs.length, last: inputs.at(-1)?.value === ed.value, kept: doc.getElementById('ed') === ed, tick }
        if (!seen.same || !seen.last || !seen.kept) fail(`"${typed}" should sit at the start of the text, said by the last input`, seen)
        return seen
      },
      /** The text is the document again. */
      undone: () => {
        const seen = { same: ed.value === TEXT, start: ed.value.slice(0, 12) }
        if (!seen.same) fail('undo should give back the text as it was', seen)
        return seen
      },
      /** On the heading line, where the caret is, its `#` shows; on the paragraph's, its `**` and the link's url are hidden. */
      previewed: () => {
        const seen = { heading: lineText(0), paragraph: lineText(2) }
        if (!seen.heading?.includes('# Notes')) fail('the caret\'s line should show its markers', seen)
        if (seen.paragraph?.includes('**') || seen.paragraph?.includes('https://')) fail('a line off the caret should hide its markers', seen)
        return seen
      },
      /** `value` set from outside replaces the text and fires no input. */
      replace: (/** @type {string} */ text) => {
        const before = events.length
        ed.value = text
        const seen = { same: ed.value === text, fired: events.length - before }
        if (!seen.same || seen.fired) fail('setting value should replace the text with no event', seen)
        return seen
      },
      /** `change` fired `count` times in all, the last with the text as it is. */
      changed: (/** @type {number} */ count) => {
        const changes = events.filter((e) => e.t === 'change')
        const seen = { changes: changes.length, last: changes.at(-1)?.value === ed.value }
        if (seen.changes !== count || (count && !seen.last)) fail(`change should have fired ${count} times, the last with the text`, seen)
        return seen
      },
      focusAfter: () => (/** @type {HTMLElement} */ (doc.getElementById('after')).focus(), true),
      /** The next redraws draw it `readonly` or not. */
      lock: (/** @type {boolean} */ on) => ((readonly = on), draw(), ed.hasAttribute('readonly')),
      focused: () => doc.activeElement?.closest('tower-markdown-editor') === ed,
      value: () => ed.value,
      events: () => events,
      errors: () => errors,
    }
  },
}
