import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'
import { UnicodeGraphemesAddon } from '@xterm/addon-unicode-graphemes'
import { modeText, mountTermView, sessionIo, type TermViewHandle, terminalFont, type TowerIo } from '/lib/terminal.js'
import type { Keys } from '/lib/keys.js'
import type { StreamMsg, Tower } from './api.ts'

/**
 * The real terminal of the desk or kiosk you're at, a view of its PTY held by whoever types (`term-view.ts`). It
 * draws in the viewer's terminal face and size (`tower.prefs`): a bigger font gives the session fewer columns and rows.
 *
 * It mounts in an unpadded box filling its frame: xterm.js fits to its parent's computed width and height, which under
 * `box-sizing: border-box` include the parent's padding, so a padded parent sizes the PTY past the pane.
 */

type Target = {
  /** What it does through the tower: a worker's (`sessionIo`) or a shell's (`shellIo`). */
  io: TowerIo
  onEnd: (msg: StreamMsg) => void
  onMode: (text: string, owner: boolean) => void
  onError: (err: Error) => void
  /** The board's keys now (`board.keys`). */
  keys: () => Keys
  /** Runs a keymap command from inside the terminal: true keeps its key from the PTY. */
  run: (id: string, e: KeyboardEvent) => boolean
}

/** A past session's terminal: a worker's, its screen read as it ended. */
export const pastIo = (tower: Tower, id: string, cwd: () => string): TowerIo => ({ ...sessionIo(tower, id, cwd), watch: (on) => tower.watch(`screen/${id}`, on) })

/** What a terminal lent to a view does: through the tower, and with the keys. */
type Lent = Pick<Target, 'io' | 'keys' | 'run'> & { error: (err: Error) => void }

/**
 * The terminals: a shell's or a logbook's, one mounted at a time, and those lent to the views a desk mounts, each
 * recoloured when the viewer's scheme or prefs change, refonted when its terminal face does.
 */
export function startTerminal({ tower }: { tower: Tower }) {
  let open: TermViewHandle | undefined
  /** The terminals the views hold now. */
  const lent = new Set<TermViewHandle>()
  const every = () => [...(open ? [open] : []), ...lent]

  function closeTerm(host: HTMLElement) {
    open?.close()
    open = undefined
    host.innerHTML = ''
  }

  function mountTerm(host: HTMLElement, t: Target) {
    closeTerm(host)
    const box = host.appendChild(Object.assign(document.createElement('div'), { className: 'term-box' }))
    open = mountTermView(box, { Terminal, FitAddon, WebLinksAddon, UnicodeGraphemesAddon }, {
      ...t.io,
      font: () => terminalFont(tower.prefs.get()),
      keymap: t.keys,
      run: t.run,
      mode: (m) => t.onMode(modeText(m), m.t === 'owning'),
      end: t.onEnd,
      error: t.onError,
    })
  }

  /** A view's terminal in `host`, kept till the view closes it. */
  function lend(host: HTMLElement, t: Lent): TermViewHandle {
    const handle = mountTermView(host, { Terminal, FitAddon, WebLinksAddon, UnicodeGraphemesAddon }, {
      ...t.io,
      font: () => terminalFont(tower.prefs.get()),
      keymap: t.keys,
      run: t.run,
      mode: () => {},
      end: () => {},
      error: t.error,
    })
    lent.add(handle)
    return { ...handle, close: () => (lent.delete(handle), handle.close()) }
  }

  const rescheme = () => every().forEach((h) => h.rescheme())
  const offs = [tower.onScheme(rescheme), tower.onThemes(rescheme), tower.prefs.on(() => every().forEach((h) => (h.rescheme(), void h.refont())))]
  return { mountTerm, closeTerm, lend, stop: () => offs.forEach((off) => off()) }
}

export type Term = ReturnType<typeof startTerminal>
