import type { Board, Card } from '/lib/board.js'
import { keysLabel } from '/lib/keys.js'
import { modeText, type TermView } from '/lib/terminal.js'
import { type Mount, sayAnswering, viewLayer } from '/lib/view.js'

/**
 * A worker's session in its terminal, streamed while the view is mounted: the PTY's one size held by whoever types, and
 * a chip saying so while this viewer only watches. Hidden, it keeps the size it had: what comes and goes around it
 * meanwhile (the worker view's ask bar) never reaches the PTY, whose dialog a shorter screen would cut. Its worker is
 * answered in it, which it says as it shows (`answering`).
 */

const ID = 'tower/terminal'

const CSS = `:where([data-view="${ID}"]) {
  position: absolute; inset: 0; padding: var(--sp-l); background: var(--enamel);
  & .term { width: 100%; height: 100%; }
  & .mode { position: absolute; top: 8px; right: 12px; z-index: 1; padding: var(--sp-2xs) var(--sp-m); border-radius: var(--radius-pill); background: var(--panel); color: var(--muted); font-size: var(--fs-s);
    box-shadow: var(--shadow); pointer-events: none; }
  & .mode:empty { display: none; }
}`

/** How often the chip reads how the terminal holds its PTY. */
const MODE_MS = 250

/** The chip's words: none while this viewer holds the PTY, else how it holds it and the chord that leaves. */
const chipText = (view: TermView, board: Board) => {
  if (view.t === 'opening' || view.t === 'owning') return ''
  const leave = keysLabel(board.keys, 'leave-terminal')
  return modeText(view) + (leave ? ` · ${leave} leaves` : '')
}

export const mount: Mount = (host, { board: first, subject, kit }) => {
  let board = first
  const id = (subject.value as Card).id
  host.innerHTML = `<style>${viewLayer(CSS)}</style><div class="term" aria-label="Terminal"></div><span class="mode"></span>`
  const chip = host.querySelector<HTMLElement>('.mode')!
  const screen = host.querySelector<HTMLElement>('.term')!
  const term = kit.terminal(screen, `terminal/${id}`)
  const paint = () => {
    const text = chipText(term.state(), board)
    if (chip.textContent !== text) chip.textContent = text
  }
  let poll: ReturnType<typeof setInterval> | undefined
  const watch = (on: boolean) => {
    clearInterval(poll)
    poll = on ? setInterval(paint, MODE_MS) : undefined
    if (on) paint()
  }
  /** Holds the terminal at the size it has now, or lets it fill its pane again. */
  const hold = (held: boolean) => {
    const { offsetWidth, offsetHeight } = screen
    if (held && !offsetWidth) return
    Object.assign(screen.style, held ? { flex: 'none', width: `${offsetWidth}px`, height: `${offsetHeight}px` } : { flex: '', width: '', height: '' })
  }
  const visible = (on: boolean) => {
    if (!on) hold(true)
    sayAnswering(host, on)
    if (on) hold(false)
    watch(on)
  }
  visible(true)
  return {
    update(next) {
      board = next
    },
    visible,
    close() {
      sayAnswering(host, false)
      clearInterval(poll)
      term.close()
    },
  }
}
