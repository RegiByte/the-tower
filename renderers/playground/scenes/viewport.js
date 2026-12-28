import { fail } from '../checks.js'

/**
 * A phone-width page in a frame that follows the viewport (`followViewport` on its root), holding the `<tower-dialog>`
 * drawn as the whole screen, a composer at its foot. The root holds the visual viewport's height and pan and the
 * keyboard's inset, and while the keyboard is open the dialog is that height from that top, so its foot meets it. No
 * desktop browser raises an on-screen keyboard: what one changes is checked on iOS (`tool:ios`), these steps the
 * measures it starts from.
 */

/** The page in the frame: the scene's look (its stylesheets and scheme), its modules from the tower serving the playground. */
const page = (/** @type {string} */ origin, /** @type {string[]} */ sheets, /** @type {string} */ scheme) => `<!doctype html><html data-scheme="${scheme}"><head><meta name="viewport" content="width=device-width, initial-scale=1">
${sheets.map((href) => `<link rel="stylesheet" href="${href}">`).join('')}
<style>@layer tower.page { body { margin: 0; background: var(--bg); color: var(--ink); font: var(--fs-m)/1.4 var(--ui); }
.room { display: flex; flex-direction: column; justify-content: space-between; height: 100%; padding: var(--sp-l); box-sizing: border-box; }
.foot { display: flex; gap: var(--sp-s); align-items: end; } .foot textarea { flex: 1; min-height: 3lh; font: inherit; font-size: max(16px, 1em); } }</style></head>
<body><tower-dialog id="dialog" class="image-preview" label="plan.md" data-owned="children"></tower-dialog>
<script type="module">
import { followViewport } from '${origin}/lib-ui/viewport.js'
import '${origin}/lib-ui/dialog.js'
await customElements.whenDefined('tower-dialog')
const dialog = document.getElementById('dialog')
dialog.body.innerHTML = '<div class="room"><p>The messages of the discussion.</p><div class="foot"><textarea aria-label="Message about plan.md" placeholder="Message about plan.md"></textarea><button type="button" class="primary">Send</button></div></div>'
dialog.addEventListener('openchange', (e) => (dialog.open = e.detail.value))
window.follow = () => followViewport(document.documentElement)
window.stop = window.follow()
dialog.open = true
window.ready = true
</script></body></html>`

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'viewport',
  title: 'followViewport',
  about: 'A page at a phone’s width: its dialog is the whole screen and ends where the visual viewport does, so on a phone its composer stays above the keyboard.',
  size: [420, 520],
  css: `#phone { display: block; width: 390px; height: 480px; border: 1px solid var(--line); }`,
  html: () => '<iframe id="phone" title="A page at a phone’s width"></iframe>',
  async wire(doc, win) {
    const frame = /** @type {HTMLIFrameElement} */ (doc.getElementById('phone'))
    const loaded = new Promise((done) => frame.addEventListener('load', done, { once: true }))
    const sheets = [...doc.querySelectorAll('link[rel=stylesheet]')].map((link) => /** @type {HTMLLinkElement} */ (link).href)
    frame.srcdoc = page(new URL(doc.baseURI).origin, sheets, doc.documentElement.dataset.scheme ?? 'light')
    await loaded
    const child = /** @type {Window & { ready?: boolean, stop: () => void, follow: () => () => void }} */ (frame.contentWindow)
    for (let waited = 0; !child.ready; waited += 20) {
      if (waited > 5000) fail('the page in the frame ready within 5 s', child.ready)
      await new Promise((next) => setTimeout(next, 20))
    }
    const root = /** @type {Document} */ (frame.contentDocument).documentElement
    const px = (/** @type {string} */ name) => root.style.getPropertyValue(name)
    const viewport = () => /** @type {VisualViewport} */ (child.visualViewport)
    const errors = /** @type {string[]} */ ([])
    child.addEventListener('error', (e) => errors.push(String(e.message)))
    return {
      /** The root holds the viewport's measures, and no keyboard. */
      follows: () => {
        const seen = { height: px('--visual-viewport-height'), top: px('--visual-viewport-top'), inset: px('--keyboard-inset'), keyboard: root.hasAttribute('data-keyboard') }
        const height = `${Math.round(viewport().height)}px`
        if (seen.height !== height || seen.top !== '0px' || seen.inset !== '0px' || seen.keyboard) fail(`the root follows a ${height} viewport with no keyboard`, seen)
        return seen
      },
      /** The dialog is the whole screen: its foot where the visual viewport ends. */
      fills: () => {
        const box = /** @type {HTMLElement} */ (root.querySelector('[data-slot="dialog-content"]')).getBoundingClientRect()
        const seen = { top: Math.round(box.top), bottom: Math.round(box.bottom), width: Math.round(box.width) }
        const want = { top: 0, bottom: Math.round(viewport().height), width: child.innerWidth }
        if (seen.top !== want.top || seen.bottom !== want.bottom || seen.width !== want.width) fail(`the dialog fills the viewport ${JSON.stringify(want)}`, seen)
        return seen
      },
      /** Stopped, the root holds none of it; then followed again. */
      stop: () => {
        child.stop()
        const left = ['--visual-viewport-height', '--visual-viewport-top', '--keyboard-inset'].filter(px)
        if (left.length || root.hasAttribute('data-keyboard')) fail('nothing left on the root once stopped', left)
        child.stop = child.follow()
        return true
      },
      errors: () => errors,
    }
  },
}
