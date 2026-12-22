/**
 * `<tower-dialog>` over a frame-sized page: its title, its close button, a body taller than the dialog that scrolls
 * inside it, and focus coming back to the button that opened it. A second one, `size="fit"`, asks a short question: as
 * tall as its sentence and its buttons.
 */

const PARAGRAPHS = Array.from({ length: 12 }, (_, i) => `<p>Paragraph ${i + 1}: the body scrolls inside the dialog, under its title, the close button kept in place.</p>`).join('')

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'dialog',
  title: '<tower-dialog>',
  about: 'A modal with a title and a close button; a body taller than it scrolls inside it; Escape, a press outside or the button close it and focus goes back. The confirm is size="fit": as tall as what it asks.',
  size: [420, 360],
  css: `#confirm p { margin: 0 0 var(--sp-l); } #confirm .confirm-actions { display: flex; justify-content: flex-end; gap: var(--sp-s); margin: 0; }`,
  html: () => `<button type="button" id="opener">Open the dialog</button>
<button type="button" id="asker">Ask to confirm</button>
<tower-dialog id="dialog" label="A dialog" data-owned="children"></tower-dialog>
<tower-dialog id="confirm" label="Uninstall Dayjs locale sync?" size="fit" data-owned="children"></tower-dialog>`,
  async wire(doc) {
    await import('/lib-ui/dialog.js')
    await customElements.whenDefined('tower-dialog')
    const dialog = /** @type {HTMLElement & { open: boolean, body: HTMLElement }} */ (doc.getElementById('dialog'))
    const opener = /** @type {HTMLButtonElement} */ (doc.getElementById('opener'))
    dialog.body.innerHTML = PARAGRAPHS
    opener.addEventListener('click', () => (dialog.open = true))
    dialog.addEventListener('openchange', (e) => (dialog.open = /** @type {CustomEvent<{ value: boolean }>} */ (e).detail.value))
    const confirm = /** @type {HTMLElement & { open: boolean, body: HTMLElement }} */ (doc.getElementById('confirm'))
    const asker = /** @type {HTMLButtonElement} */ (doc.getElementById('asker'))
    confirm.body.innerHTML = `<p>Its files are removed and its settings stay in the config.</p>
<p class="confirm-actions"><button type="button" data-close>Cancel</button> <button type="button" class="primary" data-close>Uninstall</button></p>`
    confirm.body.addEventListener('click', (e) => /** @type {Element} */ (e.target).closest('[data-close]') && (confirm.open = false))
    asker.addEventListener('click', () => (confirm.open = true))
    confirm.addEventListener('openchange', (e) => (confirm.open = /** @type {CustomEvent<{ value: boolean }>} */ (e).detail.value))
    return {
      open: () => (opener.focus(), (dialog.open = true), true),
      close: () => ((dialog.open = false), true),
      state: () => ({ open: dialog.open, focused: doc.activeElement?.localName ?? null }),
      confirm: () => (asker.focus(), (confirm.open = true), true),
      confirmBox: () => {
        const box = /** @type {HTMLElement} */ (confirm.querySelector('[data-slot="dialog-content"]')).getBoundingClientRect()
        return { width: Math.round(box.width), height: Math.round(box.height), cut: confirm.body.scrollHeight > confirm.body.clientHeight }
      },
    }
  },
}
