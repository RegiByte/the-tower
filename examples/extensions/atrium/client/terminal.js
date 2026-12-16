import { findCard } from '/lib/board.js'
import { loadTerminalFont, mountTermView, sessionIo, terminalFont } from '/lib/terminal.js'

/**
 * @import {} from '/tower.js'
 * @import { Board } from '/lib/board.js'
 * @import { TermViewHandle, Xterm } from '/lib/terminal.js'
 */

// index.html loads xterm.js and its addons as globals, which have no types here.
const { Terminal, FitAddon, WebLinksAddon, UnicodeGraphemesAddon } = /** @type {any} */ (window)
/** @type {Xterm} */
const xterm = {
  Terminal,
  FitAddon: FitAddon.FitAddon,
  WebLinksAddon: WebLinksAddon.WebLinksAddon,
  UnicodeGraphemesAddon: UnicodeGraphemesAddon.UnicodeGraphemesAddon,
}

const font = () => terminalFont(tower.prefs.get())

/** Every terminal open, each redrawn as the viewer's face, scheme or theme changes: xterm draws pixels, so no stylesheet reaches it. @type {Set<TermViewHandle>} */
const open = new Set()
const recolour = () => open.forEach((view) => view.rescheme())
tower.onScheme(recolour)
tower.onThemes(recolour)
tower.prefs.on(() => open.forEach((view) => void view.refont()))

// xterm measures its cells once, as it opens: the face has to be there.
await loadTerminalFont(font())

/**
 * The kit's `terminal`: a view asks for `terminal/<session id>` in an element of its own.
 * @param {() => Board} board @param {(text: string) => void} toast
 * @returns {(el: HTMLElement, path: string) => TermViewHandle}
 */
export const terminals = (board, toast) => (el, path) => {
  const [kind, id = ''] = path.split('/')
  if (kind !== 'terminal') throw new Error(`Atrium opens workers' terminals alone, not ${path}`)
  const view = mountTermView(el, xterm, {
    ...sessionIo(tower, id, () => findCard(board(), id)?.cwd ?? ''),
    font,
    keymap: () => board().keys,
    run: () => false, // no shortcuts of our own: every key goes to the worker
    mode: () => {},
    end: () => {},
    error: (err) => toast(err.message),
  })
  open.add(view)
  return { ...view, close: () => (open.delete(view), view.close()) }
}
