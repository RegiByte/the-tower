import { fail } from '../checks.js'

const circle = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><circle cx="50" cy="50" r="40" fill="teal"/></svg>')}`

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'composer',
  title: '<tower-composer>',
  about: 'Send with ⌘↩ or change the shortcut by pressing its hint. Preview the image, attach files or remove a passage. The first composer has a tool beside Attach (composer.tools) that writes a sentence into its own draft; the second composer supplies all three slots; the third holds Send and says why; the fourth starts with no words, its key naming its action.',
  size: [460, 600],
  css: `tower-composer { margin-bottom: var(--sp-l); }
    [slot=items] button { overflow-wrap: anywhere; background: none; border: 0; border-radius: var(--radius-control);
      color: var(--ink); font: inherit; cursor: pointer; }
    [slot=items] button:hover { background: var(--hover); }`,
  html: () => `<tower-composer placeholder="Message" data-owned="children"><div slot="items"></div></tower-composer>
    <tower-composer placeholder="Optional message" data-owned="children">
      <strong slot="head">To TENZING-25</strong><div slot="items"></div>
      <span slot="hint" title="Reaches TENZING-25 when resumed">Reaches TENZING-25 when resumed</span>
    </tower-composer>
    <tower-composer placeholder="Optional message" data-owned="children" held="@NOX-79 is no one (NOX-78?): fix it or put it in backticks">
      <div slot="items"></div>
    </tower-composer>
    <tower-composer placeholder="What should it work on? Left empty, it starts idle." label="Start" allow-empty data-owned="children"></tower-composer><output></output>`,
  async wire(doc, win) {
    const { composerTools, insertText } = await import('/lib-ui/composer.js')
    const composers = [...doc.querySelectorAll('tower-composer')]
    /** The first composer's tool, as a renderer's `composer.tools` region would mount an extension's view: a button that writes its sentence into the draft it was pressed in. */
    const SENTENCE = 'The keeper logs every ship.'
    /** @type {import('/lib/board.js').Subject | undefined} */
    let toolOn
    const toolKit = {
      region: (/** @type {HTMLElement} */ el, /** @type {string} */ _id, /** @type {import('/lib/board.js').Subject} */ subject) => {
        toolOn = subject
        el.innerHTML = '<button type="button" class="icon-btn" aria-label="Write the sentence" data-tip="Write the sentence">✎</button>'
        el.querySelector('button')?.addEventListener('click', () => void insertText(subject, SENTENCE))
        return { update() {}, close: () => el.replaceChildren() }
      },
    }
    if (composers[0]) composerTools(composers[0], toolKit, { t: 'open', key: 'scene:first' }, 'board')
    const output = doc.querySelector('output')
    const sent = /** @type {unknown[]} */ ([])
    const started = /** @type {unknown[]} */ ([])
    composers.forEach((composer, index) => {
      const row = composer.querySelector('[slot=items]')
      if (!row) return void composer.addEventListener('send', (e) => started.push(/** @type {CustomEvent} */ (e).detail))
      const items = index ? ['1 · Overview · The cached board'] : ['Circle.svg']
      composer.items = items
      const draw = () => row.replaceChildren(...items.flatMap((name, i) => {
        const button = doc.createElement('button')
        button.textContent = name + ' ×'
        button.ariaLabel = 'Remove ' + name
        button.onclick = () => {
          items.splice(i, 1)
          draw()
        }
        if (index || name !== 'Circle.svg') return [button]
        const preview = doc.createElement('button')
        preview.textContent = preview.title = name
        preview.ariaLabel = 'Preview ' + name
        preview.ariaHasPopup = 'dialog'
        preview.dataset.previewSrc = circle
        button.textContent = '×'
        return [preview, button]
      }))
      draw()
      composer.addEventListener('attach', (e) => {
        items.push(.../** @type {CustomEvent<File[]>} */ (e).detail.map((f) => f.name))
        draw()
      })
      composer.addEventListener('send', (e) => {
        const detail = /** @type {CustomEvent} */ (e).detail
        sent.push(detail)
        if (output) output.textContent = JSON.stringify(detail)
        items.length = 0
        composer.box.value = ''
        draw()
      })
    })
    return {
      focus: () => (win.focus(), composers[1]?.box.focus(), true),
      /** The first composer's tool focused, for a key to press it. */
      focusTool: () => (win.focus(), composers[0]?.box.focus(), composers[0]?.tools.querySelector('button')?.focus(), true),
      /**
       * The tool pressed from the keyboard wrote into its own box, the focus moved there; then, with the focus in the
       * third composer, text for the first still goes to the first and the focus stays where it is.
       */
      checkTool: async () => {
        const [first, , third] = composers
        if (!first || !third || !toolOn) fail('the first composer has a tool', { toolOn })
        const pressed = { value: first.box.value, focus: doc.activeElement === first.box }
        if (pressed.value !== SENTENCE || !pressed.focus) fail('the tool writes into its own box, which takes the focus', pressed)
        third.box.focus()
        third.box.value = 'Typing here'
        third.box.setSelectionRange(11, 11)
        const where = await insertText(/** @type {import('/lib/board.js').Subject} */ (toolOn), 'Again.')
        const after = { where, first: first.box.value, third: third.box.value, focus: doc.activeElement === third.box }
        if (where !== 'caret' || after.first !== `${SENTENCE} Again.` || after.third !== 'Typing here' || !after.focus) fail('text goes to the draft its tool was started in, never the focused one', after)
        third.box.value = ''
        return after
      },
      focusStart: () => (win.focus(), composers[3]?.box.focus(), true),
      /** The fourth started on no words, and its key names its action. */
      checkStart: () => {
        const key = composers[3]?.querySelector('.composer-key')
        const seen = { started, key: key?.textContent, name: key?.getAttribute('aria-label') }
        if (JSON.stringify(started) !== JSON.stringify([{ text: '', items: [] }])) fail('an empty Start goes where allow-empty is set', seen)
        if (seen.key !== '⌘↩\uFE0E to start' || !seen.name?.startsWith('Command or Control plus Enter to start')) fail('the key names the action as its button does', seen)
        return seen
      },
      check: () => {
        const composer = composers[1]
        const key = composer?.querySelector('button[aria-label*="Switch"]')
        if (!composer || !key?.getClientRects().length || composer.scrollWidth > composer.clientWidth) fail('audience and shortcut fit together', composer?.innerText)
        const expected = [{ text: 'a\n', items: ['1 · Overview · The cached board'] }]
        const held = composers[2]
        const send = held?.querySelector('button.primary')
        const why = send && doc.getElementById(send.getAttribute('aria-describedby') ?? '')
        if (send?.getAttribute('aria-disabled') !== 'true' || !why?.textContent?.startsWith('@NOX-79') || held?.querySelector('.composer-key:not([hidden])')) fail('held Send says why in place of the key', held?.innerText)
        if (JSON.stringify(sent) !== JSON.stringify(expected)) fail('send with the passage and newline', sent)
        return true
      },
    }
  },
}
