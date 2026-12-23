import { fail } from '../checks.js'

const circle = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><circle cx="50" cy="50" r="40" fill="teal"/></svg>')}`

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'composer',
  title: '<tower-composer>',
  about: 'Send with ⌘↩ or change the shortcut by pressing its hint. Preview the image, attach files or remove a passage. The second composer supplies all three slots; the third holds Send and says why.',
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
    </tower-composer><output></output>`,
  async wire(doc, win) {
    await import('/lib-ui/composer.js')
    const composers = [...doc.querySelectorAll('tower-composer')]
    const output = doc.querySelector('output')
    const sent = /** @type {unknown[]} */ ([])
    composers.forEach((composer, index) => {
      const row = /** @type {HTMLElement} */ (composer.querySelector('[slot=items]'))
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
