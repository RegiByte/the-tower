import { fail } from '../checks.js'

/**
 * A `<tower-menu>` inside a `<tower-dialog>`'s body. The menu's `openchange` bubbles from it through the dialog, so the
 * dialog's own listener reads `e.target` and follows only the dialog's: Escape with the menu open closes the menu
 * alone, and a second Escape closes the dialog. Every `openchange` the dialog hears is logged with its target, so a
 * check sees the menu's arrive there and the dialog stay open.
 */

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'menu-in-dialog',
  title: 'A menu inside a dialog',
  about: 'A <tower-menu> in a <tower-dialog>: its openchange bubbles through the dialog, whose listener follows only its own by e.target, so Escape closes the menu alone, then the dialog.',
  size: [420, 360],
  html: () => `<button type="button" id="opener">Open the dialog</button>
<tower-dialog id="dialog" label="Export" data-owned="children"></tower-dialog>`,
  async wire(doc) {
    await Promise.all([import('/lib-ui/dialog.js'), import('/lib-ui/menu.js')])
    await Promise.all(['tower-dialog', 'tower-menu'].map((t) => customElements.whenDefined(t)))
    const dialog = /** @type {HTMLElement & { open: boolean, body: HTMLElement }} */ (doc.getElementById('dialog'))
    const opener = /** @type {HTMLButtonElement} */ (doc.getElementById('opener'))
    dialog.body.innerHTML = `<p>Turns 1 to 4 are chosen.</p>
<tower-menu-button for="format-menu" payload="format" data-owned="children"><button type="button" id="format">Format…</button></tower-menu-button>
<tower-menu id="format-menu" data-owned="children"></tower-menu>`
    const menu = /** @type {HTMLElement & { open: boolean, items: unknown[] }} */ (doc.getElementById('format-menu'))
    menu.items = [
      { value: 'markdown', label: 'Markdown' },
      { value: 'plain', label: 'Plain text' },
    ]
    /** @type {[string, boolean, string][]} */
    const heard = []
    opener.addEventListener('click', () => (dialog.open = true))
    dialog.addEventListener('openchange', (e) => {
      const { value, reason } = /** @type {CustomEvent<{ value: boolean, reason: string }>} */ (e).detail
      heard.push([/** @type {Element} */ (e.target).localName, value, reason])
      if (e.target !== dialog) return
      dialog.open = value
    })

    const seen = () => ({ dialog: dialog.open, menu: menu.open, heard: heard.slice(), focused: doc.activeElement?.id || doc.activeElement?.localName || null })
    return {
      open: () => (opener.focus(), (dialog.open = true), true),
      focusMenu: () => (/** @type {HTMLButtonElement} */ (doc.getElementById('format')).focus(), seen()),
      state: seen,
      /** The menu open inside the open dialog. */
      menuOpen: () => {
        const s = seen()
        if (!s.dialog || !s.menu) fail('Enter on "Format…" should open the menu inside the open dialog', s)
        return s
      },
      /** After the first Escape: the menu closed, its `openchange` heard by the dialog, the dialog still open. */
      menuClosed: () => {
        const s = seen()
        const fromMenu = heard.some(([target, value, reason]) => target === 'tower-menu' && !value && reason === 'escape-key')
        if (s.menu || !s.dialog || !fromMenu) fail('one Escape with the menu open should close the menu alone, its openchange bubbling through the dialog', s)
        return s
      },
      /** After the second Escape: the dialog closed by its own `openchange`. */
      dialogClosed: () => {
        const s = seen()
        const own = heard.some(([target, value, reason]) => target === 'tower-dialog' && !value && reason === 'escape-key')
        if (s.dialog || !own) fail('a second Escape should close the dialog', s)
        return s
      },
      close: () => ((menu.open = false), (dialog.open = false), heard.splice(0), true),
    }
  },
}
