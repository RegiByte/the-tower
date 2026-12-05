import { fail } from '../checks.js'

/**
 * Attach (`attachHtml`, `wireAttach`): a field's button that picks files whose paths go at its caret once each is
 * uploaded, as a terminal takes a file pasted in, the upload said beside it and one over the bound refused there. The
 * scene's upload answers a made-up path after a moment, so the status shows.
 */

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'attach',
  title: 'Attach',
  about: "A field's Attach picks files (on a phone, a photo, the camera or Files); each is uploaded and its path typed at the caret. While they go up the status says so; a file over the upload limit is refused beside the button.",
  size: [420, 200],
  css: 'body { display: grid; gap: var(--sp-m); padding: var(--sp-l); } textarea { width: 100%; box-sizing: border-box; min-height: 80px; font: inherit; }',
  html: () => '<textarea>Look at this: </textarea><div class="host"></div>',
  async wire(doc) {
    const { attachHtml, typeAtCaret, wireAttach } = await import('/lib/view.js')
    const field = /** @type {HTMLTextAreaElement} */ (doc.querySelector('textarea'))
    const host = /** @type {HTMLElement} */ (doc.querySelector('.host'))
    host.innerHTML = attachHtml('images or files: their paths go in the field')
    let n = 0
    const upload = (/** @type {string} */ name) => new Promise((resolve) => setTimeout(() => resolve(`/tmp/uploads/${++n}-${name}`), 600))
    const attach = wireAttach(host, /** @type {never} */ (upload), (paths) => typeAtCaret(field, paths.join(' ')))
    const give = (/** @type {number} */ size, /** @type {string} */ name) => attach([new File([new Uint8Array(size)], name)])
    return {
      /** Attaches a small file and answers the field once its path is in, checking the status said the upload meanwhile. */
      attach: async () => {
        field.setSelectionRange(field.value.length, field.value.length)
        give(3, 'shot.png')
        const said = host.querySelector('[data-attach-status]')?.textContent
        if (!said?.startsWith('Uploading')) fail('the status should say the upload while it goes', said)
        await new Promise((resolve) => setTimeout(resolve, 800))
        if (!field.value.includes('shot.png')) fail("the file's path should be typed at the caret", field.value)
        return field.value
      },
      /** Gives a second file while the first goes up: the button stays busy, and the status says the upload, until both are through. */
      overlap: async () => {
        const wait = (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms))
        const button = /** @type {HTMLElement} */ (host.querySelector('[data-attach]'))
        const status = /** @type {HTMLElement} */ (host.querySelector('[data-attach-status]'))
        give(3, 'first.png')
        await wait(300)
        give(3, 'second.png')
        if (status.textContent !== 'Uploading 2 files…') fail('both files should be said while they go up', status.textContent)
        await wait(450)
        if (!button.hasAttribute('aria-busy') || status.textContent !== 'Uploading a file…') fail('the second still going up should keep the button busy and be said', status.textContent)
        await wait(500)
        if (button.hasAttribute('aria-busy') || status.textContent) fail('once both are through, nothing should be said', status.textContent)
        return field.value
      },
      /** Gives a file over the bound and answers what the status says. */
      refuse: async () => {
        give(25_000_000, 'big.mov')
        await new Promise((resolve) => setTimeout(resolve, 100))
        const status = /** @type {HTMLElement} */ (host.querySelector('[data-attach-status]'))
        if (!status.classList.contains('refused')) fail('a file over the bound should be refused beside the button', status.textContent)
        return status.textContent
      },
    }
  },
}
