import { answerCss, answerIn } from '/lib/answer.js'
import type { Board, Card } from '/lib/board.js'
import { keysLabel } from '/lib/keys.js'
import { markdownCss } from '/lib/markdown.js'
import { modeText, type TermView } from '/lib/terminal.js'
import { componentsLayer, ICON, type Mount, sayAnswering, viewLayer } from '/lib/view.js'

/**
 * A worker's session in its terminal, streamed while the view is mounted: the PTY's one size held by whoever types, and
 * a chip saying so while this viewer only watches. Hidden, it keeps the size it had: what comes and goes around it
 * meanwhile (the worker view's ask bar) never reaches the PTY, whose dialog a shorter screen would cut. Its worker is
 * answered in it, which it says as it shows (`answering`).
 *
 * While the worker waits on a dialog the form that answers a waiting worker (`/lib/answer.js`) can answer, the Brief's
 * own form lies over the top of the terminal, so the answer is where the viewer looks: on Claude's trust screen the
 * terminal preselects the option that exits. It lies over the terminal and never shortens it, since a shorter PTY would
 * cut the dialog it answers; it takes at most the top half, leaving in sight the dialogs Claude draws at the foot of
 * its screen, and starts under the chip while the chip shows; it takes no focus as it comes, so keys being typed still
 * reach the terminal, and it comes before the terminal in the document, since the terminal takes Tab as a key. Its
 * close leaves that ask to the terminal; the next ask brings the form back.
 */

const ID = 'tower/terminal'

const CSS = `:where([data-view="${ID}"]) {
  position: absolute; inset: 0; padding: var(--sp-l); background: var(--enamel);
  & .term { width: 100%; height: 100%; }
  & .mode { position: absolute; top: 8px; right: 12px; z-index: 1; padding: var(--sp-2xs) var(--sp-m); border-radius: var(--radius-pill); background: var(--panel); color: var(--muted); font-size: var(--fs-s);
    box-shadow: var(--shadow); pointer-events: none; }
  & .mode:empty { display: none; }
  & .over { position: absolute; top: var(--sp-l); left: 50%; z-index: 2; translate: -50% 0; box-sizing: border-box; width: min(560px, calc(100% - 2 * var(--sp-l)));
    max-height: calc(50% - var(--sp-l)); overflow: auto; overscroll-behavior: contain; padding: var(--sp-l) var(--sp-xl) 0; background: var(--panel-2);
    border: 1px solid var(--needs); border-radius: var(--radius-card); scrollbar-width: thin; scrollbar-gutter: stable; }
  &:has(.mode:not(:empty)) .over { top: calc(8px + 2.5em); }
  & .over[hidden] { display: none; }
  & .over .hide { position: absolute; top: var(--sp-s); right: var(--sp-s); z-index: 1; }
  & .over .answer-form > .kind { padding-right: var(--control); }
}`

/** How often the chip reads how the terminal holds its PTY. */
const MODE_MS = 250

/** The chip's words: none while this viewer holds the PTY, else how it holds it and the chord that leaves. */
const chipText = (view: TermView, board: Board) => {
  if (view.t === 'opening' || view.t === 'owning') return ''
  const leave = keysLabel(board.keys, 'leave-terminal')
  return modeText(view) + (leave ? ` · ${leave} leaves` : '')
}

export const mount: Mount = (host, { tower, board: first, subject, kit }) => {
  let board = first
  let card = subject.value as Card
  const id = card.id
  host.innerHTML = `<style>${viewLayer(CSS)}${componentsLayer(markdownCss + answerCss)}</style><div class="over" hidden><div></div><button type="button" class="icon-btn hide" data-over-hide aria-label="Answer it in the terminal" data-tip="Answer it in the terminal">${ICON.close}</button></div>
    <div class="term" aria-label="Terminal"></div><span class="mode"></span>`
  const chip = host.querySelector<HTMLElement>('.mode')!
  const screen = host.querySelector<HTMLElement>('.term')!
  const term = kit.terminal(screen, `terminal/${id}`)
  const over = host.querySelector<HTMLElement>('.over')!
  const form = answerIn(over.firstElementChild as HTMLElement, { tower, terminal: 'the terminal' })
  /** The ask whose form the viewer closed, left to the terminal. */
  let leftToTerminal: string | undefined
  const focusTerminal = () => term.term()?.focus()
  /** Lays the form over the terminal while the worker waits on what it answers, and the viewer didn't leave that to the terminal. */
  function drawOver() {
    const wait = card.status === 'needs_input' || card.status === 'blocked' ? board.waiting.find((w) => w.id === id) : undefined
    const held = over.contains(document.activeElement)
    form.follow(card, wait)
    const s = form.state()
    over.hidden = s.t !== 'asking' || s.key === leftToTerminal
    if (held && (over.hidden || !over.contains(document.activeElement))) focusTerminal()
  }
  over.querySelector('[data-over-hide]')!.addEventListener('click', () => {
    const s = form.state()
    if (s.t === 'asking') leftToTerminal = s.key
    drawOver()
    focusTerminal()
  })
  drawOver()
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
    update(next, now) {
      board = next
      card = now.value as Card
      drawOver()
    },
    visible,
    close() {
      sayAnswering(host, false)
      clearInterval(poll)
      term.close()
    },
  }
}
