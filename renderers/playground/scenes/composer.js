import { fail } from '../checks.js'

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'composer',
  title: '<tower-composer>',
  about: 'Send with ⌘↩ or change the shortcut by pressing its hint. Attach files or remove a passage. The second composer supplies all three slots.',
  size: [460, 440],
  css: `tower-composer { margin-bottom: var(--sp-l); }
    [slot=items] button { overflow-wrap: anywhere; background: none; border: 0; border-radius: var(--radius-control);
      color: var(--ink); font: inherit; cursor: pointer; }
    [slot=items] button:hover { background: var(--hover); }`,
  html: () => `<tower-composer placeholder="Message" data-owned="children"><div slot="items"></div></tower-composer>
    <tower-composer placeholder="Optional message" data-owned="children">
      <strong slot="head">To TENZING-25</strong><div slot="items"></div>
      <span slot="hint" title="Reaches TENZING-25 when resumed">Reaches TENZING-25 when resumed</span>
    </tower-composer><output></output>`,
  async wire(doc, win) {
    await import('/lib-ui/composer.js')
    const composers = [...doc.querySelectorAll('tower-composer')]
    const output = doc.querySelector('output')
    const sent = /** @type {unknown[]} */ ([])
    composers.forEach((composer, index) => {
      const row = /** @type {HTMLElement} */ (composer.querySelector('[slot=items]'))
      const items = index ? ['1 · Overview · The cached board'] : []
      composer.items = items
      const draw = () => row.replaceChildren(...items.map((name, i) => {
        const button = doc.createElement('button')
        button.textContent = name + ' ×'
        button.ariaLabel = 'Remove ' + name
        button.onclick = () => {
          items.splice(i, 1)
          draw()
        }
        return button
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
      check: () => {
        const composer = composers[1]
        const key = composer?.querySelector('button[aria-label*="Switch"]')
        if (!composer || !key?.getClientRects().length || composer.scrollWidth > composer.clientWidth) fail('audience and shortcut fit together', composer?.innerText)
        const expected = [{ text: 'a\n', items: ['1 · Overview · The cached board'] }]
        if (JSON.stringify(sent) !== JSON.stringify(expected)) fail('send with the passage and newline', sent)
        return true
      },
    }
  },
}
