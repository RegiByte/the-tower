import { fail } from '../checks.js'

/**
 * `<tower-markdown-editor>` holding a short document, redrawn through the morph every 100 ms once started, a line
 * above it changing each time. Its text comes back byte for byte; what is typed lands at the caret across redraws,
 * fires `input` with the markdown, and undoes as one step; the markers hide off the caret's lines; `value` set from
 * outside replaces the text with no `input`; `change` fires once as the focus leaves after a change; `readonly`
 * written by a redraw keeps keys out. N, ? and Escape pressed in the text are a field's by `typedInto`, so the default
 * keymap runs no command for them. Off the caret, a dash draws as a bullet, a task as a box a click checks, changing
 * one byte, a quote with a bar and a fence dimmed. A selection opens the toolbar above where it starts, whose buttons wrap it in marks; `/`
 * at a line's start offers blocks, narrowed by typing, written by Enter and closed by Escape; its table asks columns,
 * then rows, under a trail of the steps, Escape stepping back. ⌘B formats and is kept from the page, ⌘K reaches it. A
 * block's grip drags it among its siblings, the text changing only by the move, but for a blank line where it would
 * otherwise join a paragraph. ⌘F opens the search panel: it counts, switches, replaces every match and closes on
 * Escape. The table off the caret draws as a grid, a click on a cell putting the caret in its source. Enter on a list
 * item writes the next one's marker, and ends the list on an empty one.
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
  '',
  '- [ ] a task',
  '- [x] done',
  '',
  '```js',
  'let x = 1',
  '```',
].join('\n')

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'markdown-editor',
  title: '<tower-markdown-editor>',
  about: 'Markdown in and out, byte for byte, styled in place; its markers show only on the caret\'s lines. Redrawn every 100 ms.',
  size: [520, 600],
  css: `#tick { font-size: var(--fs-xs); color: var(--muted); }
  #ed { height: 520px; border: 1px solid var(--line-strong); border-radius: var(--radius-control); background: var(--panel); }`,
  html: () => `<div id="host"></div><input id="after" aria-label="after" placeholder="after">`,
  async wire(doc, win) {
    const { morph } = await import('/lib/morph.js')
    await import('/lib-ui/markdown-editor.js')
    const { DEFAULT_KEYS, frameCommandOf, typedInto } = await import('/lib/keys.js')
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
    const ed = /** @type {HTMLElement & { value: string, appendText(text: string): void, focus(): void }} */ (doc.getElementById('ed'))
    ed.value = TEXT
    /** @type {{ t: string, value: string }[]} */
    const events = []
    for (const t of ['input', 'change']) host.addEventListener(t, (e) => events.push({ t, value: /** @type {CustomEvent} */ (e).detail?.value }))
    const errors = /** @type {string[]} */ ([])
    win.addEventListener('error', (e) => errors.push(String(e.message)))
    /** @type {{ key: string, kept: boolean }[]} */
    const chords = []
    doc.addEventListener('keydown', (e) => e.metaKey && chords.push({ key: e.key, kept: e.defaultPrevented }))
    /** Each keydown the page heard, read as a renderer's page reads it: whether it was typed into a field, and the global command the default keymap then runs, none for a key already taken. */
    const heard = /** @type {{ key: string, field: boolean, command: string | null }[]} */ ([])
    doc.addEventListener('keydown', (e) => {
      const field = typedInto(e)
      const command = e.defaultPrevented ? null : (frameCommandOf(DEFAULT_KEYS, e, field ? 'field' : 'page') ?? null)
      heard.push({ key: e.key, field, command })
    })
    const lineText = (/** @type {number} */ n) => /** @type {HTMLElement} */ (ed.querySelectorAll('.cm-line')[n])?.textContent ?? null
    const line = (/** @type {number} */ n) => /** @type {HTMLElement | undefined} */ (ed.querySelectorAll('.cm-line')[n])
    const inputs = () => events.filter((e) => e.t === 'input').length
    /** Whether `point`, in the page's window where the scene's frame stands at the top left, is inside `el`, and where `el`'s centre is. */
    const hit = (/** @type {Element | null | undefined} */ el, /** @type {[number, number]} */ [x, y]) => {
      const r = el?.getBoundingClientRect()
      return { inside: !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom, centre: r && [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)] }
    }
    const pops = () => ({
      format: /** @type {HTMLElement & { open: boolean }} */ (ed.querySelector('tower-popover.format')),
      slash: /** @type {HTMLElement & { open: boolean }} */ (ed.querySelector('tower-popover.slash')),
    })
    let inputsBefore = 0

    return {
      start: () => ((timer = setInterval(draw, 100)), true),
      stop: () => (clearInterval(timer), tick),
      /** The text is the document, byte for byte, and nothing fired yet. */
      untouched: () => {
        const seen = { same: ed.value === TEXT, events: events.length }
        if (!seen.same || seen.events) fail('the editor should give back the text it was given, having fired nothing', seen)
        return seen
      },
      appended: () => {
        ed.appendText('More')
        const seen = { same: ed.value === TEXT + 'More', input: events.at(-1)?.value === ed.value }
        if (!seen.same || !seen.input) fail('an append should reach the text and its input', seen)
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
      /** Off the caret: the list's dash a bullet, each task a box checked as its source says, the quote's lines barred with no `>`, the fence's marks dimmed. */
      blocks: () => {
        const boxes = [...ed.querySelectorAll('.cm-tower-task')].map((b) => b.getAttribute('aria-checked'))
        const seen = {
          bullet: line(4)?.querySelector('.cm-tower-bullet')?.textContent ?? null,
          bulletLine: lineText(4),
          boxes,
          taskLine: lineText(13),
          quoteBarred: !!line(7)?.classList.contains('cm-tower-quote'),
          quoteLine: lineText(7),
          fences: ed.querySelectorAll('.cm-tower-fence').length,
        }
        if (seen.bullet !== '•' || seen.bulletLine?.includes('-')) fail('a dash off the caret should draw as a bullet', seen)
        if (boxes.join() !== 'false,true' || seen.taskLine?.includes('[')) fail('each task off the caret should draw as a box, checked as its source says', seen)
        if (!seen.quoteBarred || seen.quoteLine?.includes('>')) fail("a quote's lines should be barred, its > hidden off the caret", seen)
        if (seen.fences !== 3) fail("a fence's backticks and info should be dimmed off the caret", seen)
        return seen
      },
      /** `point` is on the first task's box, to click there; the inputs so far counted. */
      taskBox: (/** @type {[number, number]} */ point) => {
        const seen = hit(ed.querySelector('.cm-tower-task'), point)
        if (!seen.inside) fail("the click below should land on the first task's box", seen)
        inputsBefore = inputs()
        return seen
      },
      /** The first task checked: one byte changed, one `input`, the box drawn checked, the caret not moved into it. */
      toggled: () => {
        const at = TEXT.indexOf('- [ ]') + 3
        const want = TEXT.slice(0, at) + 'x' + TEXT.slice(at + 1)
        const seen = { same: ed.value === want, inputs: inputs() - inputsBefore, box: ed.querySelector('.cm-tower-task')?.getAttribute('aria-checked'), length: ed.value.length - TEXT.length }
        if (!seen.same || seen.inputs !== 1 || seen.box !== 'true') fail("a click on a task's box should check it, changing one byte with one input", seen)
        return seen
      },
      /** Selects `word` in the text, as a drag would, and says where the toolbar's `kind` button is once it opens. */
      select: async (/** @type {string} */ word) => {
        const at = ed.value.indexOf(word)
        const walker = doc.createTreeWalker(/** @type {Node} */ (ed.querySelector('.cm-content')), NodeFilter.SHOW_TEXT)
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const i = node.textContent?.indexOf(word) ?? -1
          if (i < 0) continue
          win.getSelection()?.setBaseAndExtent(node, i, node, i + word.length)
          break
        }
        await new Promise((r) => setTimeout(r, 300))
        return { at, open: pops().format.open }
      },
      /** The toolbar open, `point` on its button named `label`, to click there. */
      formatButton: (/** @type {string} */ label, /** @type {[number, number]} */ point) => {
        const bar = pops().format.querySelector('tower-toolbar')?.getBoundingClientRect()
        const box = ed.getBoundingClientRect()
        const seen = { open: pops().format.open, within: !!bar && bar.left >= box.left && bar.right <= box.right, ...hit(pops().format.querySelector(`[aria-label="${label}"]`), point) }
        if (!seen.open || !seen.within || !seen.inside) fail(`a selection should open the toolbar over it, inside the editor's edges, the click below landing on ${label}`, seen)
        return seen
      },
      /** The toolbar open over a selection of several lines, lined up with where it starts and standing above its first line, inside the editor. */
      anchored: () => {
        const bar = pops().format.querySelector('tower-toolbar')?.getBoundingClientRect()
        const start = win.getSelection()?.getRangeAt(0).getClientRects()[0]
        const box = ed.getBoundingClientRect()
        const seen = { open: pops().format.open, bar: bar && [bar.left, bar.top, bar.bottom].map(Math.round), start: start && [start.left, start.top].map(Math.round) }
        const lined = !!bar && !!start && bar.left >= start.left && bar.left - start.left <= 8 && bar.bottom <= start.top
        if (!seen.open || !lined || !bar || bar.left < box.left || bar.right > box.right) fail("a selection of several lines should open the toolbar above its first line, lined up with where it starts", seen)
        return seen
      },
      /** The text holds `want`, the toolbar still open over the selection and the focus in the text. */
      formatted: (/** @type {string} */ want) => {
        const seen = { has: ed.value.includes(want), open: pops().format.open, focused: doc.activeElement?.closest('tower-markdown-editor') === ed, start: ed.value.slice(0, 80) }
        if (!seen.has || !seen.focused) fail(`a press on the toolbar should write ${want}, the focus staying in the text`, seen)
        return seen
      },
      /** The slash list open or not, the labels it offers, and the trail over it (shown only once a step is taken); when `marked` is said, the option marked. */
      slash: (/** @type {string[] | null} */ want, /** @type {string} */ trail = '', /** @type {string | undefined} */ marked) => {
        const options = [...pops().slash.querySelectorAll('[role="option"]')]
        const head = /** @type {HTMLElement | null} */ (pops().slash.querySelector('.trail'))
        const seen = { open: pops().slash.open, labels: options.map((o) => o.textContent), trail: head && !head.hidden ? head.textContent : '', marked: options.find((o) => o.getAttribute('aria-selected') === 'true')?.textContent ?? null }
        if (want === null ? seen.open : !seen.open || seen.labels.join() !== want.join() || seen.trail !== trail || (marked !== undefined && seen.marked !== marked)) {
          fail(want === null ? 'the slash list should be closed' : `the slash list should offer ${want.join(', ')} under "${trail}"`, seen)
        }
        return seen
      },
      /** The table drawn as a grid holding `rows`, its source hidden; or, `null`, its source shown and no grid. */
      grid: (/** @type {string[][] | null} */ rows) => {
        const grid = ed.querySelector('.cm-tower-table')
        const seen = { cells: grid ? [...grid.querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => c.textContent ?? '')) : null, source: [...ed.querySelectorAll('.cm-line')].some((l) => l.textContent?.startsWith('|')) }
        if (rows === null ? seen.cells || !seen.source : JSON.stringify(seen.cells) !== JSON.stringify(rows) || seen.source) fail(rows === null ? "the table's source should show in place of its grid" : 'the table off the caret should draw as a grid', seen)
        return seen
      },
      /** `point` is on the grid's cell holding `text`, to click there. */
      cell: (/** @type {string} */ text, /** @type {[number, number]} */ point) => {
        const seen = hit([...ed.querySelectorAll('.cm-tower-table td, .cm-tower-table th')].find((c) => c.textContent === text), point)
        if (!seen.inside) fail(`the click below should land on the grid's cell "${text}"`, seen)
        return seen
      },
      /** The text is `want`, byte for byte. */
      is: (/** @type {string} */ want) => {
        const seen = { same: ed.value === want, value: ed.value }
        if (!seen.same) fail(`the text should be ${JSON.stringify(want)}`, seen)
        return seen
      },
      /** The grip shown by the line holding `text`, `point` inside it, to press there. */
      grip: (/** @type {string} */ text, /** @type {[number, number]} */ point) => {
        const grip = /** @type {HTMLElement | null} */ (ed.querySelector('.cm-tower-grip'))
        const target = [...ed.querySelectorAll('.cm-line')].find((l) => l.textContent?.includes(text))
        const g = grip?.getBoundingClientRect()
        const t = target?.getBoundingClientRect()
        const seen = { shown: !!grip && !grip.hidden, beside: !!g && !!t && g.top < t.bottom && g.bottom > t.top && g.right <= t.left + 24, ...hit(grip, point) }
        if (!seen.shown || !seen.beside || !seen.inside) fail(`hovering the line with "${text}" should show its grip beside it, under the point given`, seen)
        inputsBefore = inputs()
        return seen
      },
      /** The text the document with `block` moved before `before` (or to the end, when null), byte for byte, by one `input`; the grip's drag over. */
      moved: (/** @type {string} */ block, /** @type {string} */ gap, /** @type {string | null} */ before) => {
        const rest = TEXT.replace(block + gap, '')
        const want = before === null ? rest + gap + block : rest.replace(before, block + gap + before)
        const seen = { same: ed.value === want, inputs: inputs() - inputsBefore, dragging: ed.querySelector('.cm-editor')?.classList.contains('cm-tower-dragging'), drop: !/** @type {HTMLElement} */ (ed.querySelector('.cm-tower-drop')).hidden, start: ed.value.slice(0, 40) }
        if (!seen.same || seen.inputs !== 1 || seen.dragging || seen.drop) fail(`dragging the grip should move ${JSON.stringify(block)} and change nothing else, with one input`, seen)
        return seen
      },
      /** The last keydown the page heard with `key` and Meta: whether the editor kept it from the page's own chords. */
      chord: (/** @type {string} */ key, /** @type {boolean} */ kept) => {
        const seen = chords.findLast((c) => c.key === key) ?? null
        if (!seen || seen.kept !== kept) fail(kept ? `the editor should keep ⌘${key} from the page` : `⌘${key} should reach the page`, seen)
        return seen
      },
      /** The last keydowns the page heard are `keys`, each typed into a field and running no command; the text is `typed` before the document, the focus still in the editor. */
      stayed: (/** @type {string[]} */ keys, /** @type {string} */ typed) => {
        const seen = { heard: heard.slice(-keys.length), same: ed.value === typed + TEXT, start: ed.value.slice(0, typed.length + 4), focused: doc.activeElement?.closest('tower-markdown-editor') === ed }
        if (seen.heard.map((k) => k.key).join() !== keys.join() || seen.heard.some((k) => !k.field || k.command) || !seen.same || !seen.focused) {
          fail(`${keys.join(', ')} should stay the editor's: typed into a field, running no command, the focus kept`, seen)
        }
        return seen
      },
      /** The search panel open with the focus in its field `field` (when said), its count saying `count`, its switches pressed as `pressed` says; or closed, with the focus in the text. */
      find: (/** @type {{ field?: string, count: string, pressed: string[] } | null} */ want) => {
        const panel = /** @type {HTMLElement | null} */ (ed.querySelector('.tower-find'))
        const seen = {
          open: !!panel,
          field: /** @type {HTMLInputElement | null} */ (doc.activeElement)?.name ?? null,
          count: panel?.querySelector('.count')?.textContent ?? null,
          pressed: [...(panel?.querySelectorAll('[aria-pressed="true"]') ?? [])].map((b) => b.getAttribute('data-switch')),
          focused: doc.activeElement?.closest('.cm-content') !== null && doc.activeElement?.closest('tower-markdown-editor') === ed,
        }
        if (want === null ? seen.open || !seen.focused : !seen.open || (want.field !== undefined && seen.field !== want.field) || seen.count !== want.count || seen.pressed.join() !== want.pressed.join()) {
          fail(want === null ? 'the search panel should be closed, the focus back in the text' : `the search panel should be open on ${want.field}, counting ${want.count}`, seen)
        }
        return seen
      },
      /** The focus moved to the search panel's replace field. */
      replaceField: () => {
        const field = /** @type {HTMLInputElement | null} */ (ed.querySelector('.tower-find input[name="replace"]'))
        field?.focus()
        return doc.activeElement === field
      },
      /** The text holds `want`. */
      has: (/** @type {string} */ want) => {
        const seen = { has: ed.value.includes(want), start: ed.value.slice(0, 80) }
        if (!seen.has) fail(`the text should hold ${JSON.stringify(want)}`, seen)
        return seen
      },
      /** The text the document again, set from outside. */
      reset: () => ((ed.value = TEXT), true),
      /** The text ends with `suffix`. */
      ends: (/** @type {string} */ suffix) => {
        const seen = { ends: ed.value.endsWith(suffix), tail: ed.value.slice(-12) }
        if (!seen.ends) fail(`the text should end with ${JSON.stringify(suffix)}`, seen)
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
