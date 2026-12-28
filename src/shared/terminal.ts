/**
 * A browser terminal's type, the same in every renderer: the face and size it draws in, from the viewer's appearance
 * (`tower.prefs`), and the size a watched terminal draws at to fit the PTY's cells in its box. Cells are measured in
 * the face itself, so any monospace face fits.
 *
 * The PTY has one size, set by whoever drives it: a driving terminal draws at `size` and fits the PTY to its box, so a
 * bigger font gives the session fewer columns and rows. A watched terminal follows the PTY at `fitSize`, at most `size`.
 */
import type { Prefs } from './prefs.ts'

/** A terminal's face and its size in px. */
export type TermFont = { family: string; size: number }

type Box = { clientWidth: number; clientHeight: number }

/** The smallest a watched terminal draws, however big its PTY. */
const MIN_SIZE = 6

/** The face as the root's `--mono` resolves it (tower.js puts the viewer's pick before the shipped face), at the size they drive at. */
export const terminalFont = (prefs: Prefs): TermFont => ({
  family: getComputedStyle(document.documentElement).getPropertyValue('--mono').trim(),
  size: prefs.termSize,
})

/** Loads the face, regular and bold, before a terminal measures its cells: xterm measures once, as it opens or its font changes. */
export const loadTerminalFont = ({ family, size }: TermFont) =>
  Promise.all([`${size}px ${family}`, `700 ${size}px ${family}`].map((font) => document.fonts.load(font)))

/**
 * The quiet between wheel events that ends a stroke: three display frames at 60 Hz. Inside a stroke, events come a
 * frame apart (15-20 ms in the session logs' wheel input), so every mouse notch turned at up to 20 a second starts its
 * own stroke and sends a report. A trackpad drag slow enough to leave this much quiet between its events sends a row
 * per event.
 */
const STROKE_GAP_MS = 50

/** The parts of an xterm `Terminal` a wheel handler reads. */
type WheelTerm = {
  cols: number
  rows: number
  element: HTMLElement | undefined
  modes: { mouseTrackingMode: string }
  attachCustomWheelEventHandler(handler: (e: WheelEvent) => boolean): void
}

/**
 * Sends a session's wheel motion to Claude as SGR wheel reports (`\e[<64;col;rowM` up, 65 down), one per row of
 * travel, the remainder carried to the next event, so a flick reaches Claude at its full length and a slow trackpad
 * stroke from its first row. An event that starts a stroke (`STROKE_GAP_MS` after the last) sends at least one report
 * and drops the stale remainder: a slow mouse notch is a fraction of a row (macOS reports 0.1 line, about 4 px), and
 * the page can't tell a mouse from a trackpad. Claude moves its transcript a scroll speed's rows per report
 * (`/scroll-speed`; 1 follows the finger). xterm, left alone, sends one report per wheel event however far it went and
 * damps a trackpad's small deltas. While the program reads no mouse, the wheel stays xterm's.
 */
export function reportWheel(term: WheelTerm, send: (data: string) => void) {
  let carry = 0
  let last = -Infinity
  term.attachCustomWheelEventHandler((e) => {
    if (term.modes.mouseTrackingMode === 'none' || !term.element || e.deltaY === 0) return true
    e.preventDefault()
    const screen = term.element.querySelector('.xterm-screen')!.getBoundingClientRect()
    const rowPx = screen.height / term.rows
    const travel = e.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? e.deltaY / rowPx : e.deltaMode === WheelEvent.DOM_DELTA_LINE ? e.deltaY : e.deltaY * term.rows
    const now = performance.now()
    const starts = now - last > STROKE_GAP_MS
    last = now
    carry = (starts ? 0 : carry) + travel
    let rows = Math.trunc(carry)
    if (starts && rows === 0) {
      rows = Math.sign(carry)
      carry = 0
    } else carry -= rows
    if (rows === 0) return false
    const cell = (at: number, start: number, size: number, count: number) => Math.min(count, Math.max(1, Math.floor((at - start) / size) + 1))
    const col = cell(e.clientX, screen.left, screen.width / term.cols, term.cols)
    const row = cell(e.clientY, screen.top, rowPx, term.rows)
    send(`\x1b[<${rows < 0 ? 64 : 65};${col};${row}M`.repeat(Math.abs(rows)))
    return false
  })
}

/**
 * The text an OSC 52 asks to copy (`ESC ] 52 ; <selections> ; <base64> BEL`, its payload after `52;`), decoded as
 * UTF-8, or undefined when it asks to read the clipboard (`?`), which no terminal of the tower answers.
 */
export function osc52Text(payload: string): string | undefined {
  const data = payload.slice(payload.indexOf(';') + 1)
  if (data === '?') return undefined
  return new TextDecoder().decode(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)))
}

/** The parts of an xterm `Terminal` a copy handler reads. */
type CopyTerm = { textarea: HTMLTextAreaElement | undefined; parser: { registerOscHandler(ident: number, handler: (data: string) => boolean): unknown } }

/**
 * Writes what the program copies (OSC 52: Claude Code sends one on every copy, beside its `pbcopy` on the machine it
 * runs on) to the clipboard of the viewer whose terminal has focus, so a copy reaches the device the user watches from.
 * Every other view of the PTY ignores it. The browser allows the write only in a secure context (https or localhost),
 * and Safari only shortly after a key or a press in the page (about 5 s), which a copy the user asked for falls within.
 */
export function copyToClipboard(term: CopyTerm, failed: (err: Error) => void) {
  term.parser.registerOscHandler(52, (payload) => {
    if (!document.hasFocus() || document.activeElement !== term.textarea) return true
    Promise.resolve()
      .then(() => {
        const text = osc52Text(payload)
        if (text === undefined) return
        if (!navigator.clipboard) throw new Error('A copy from the terminal reaches no clipboard: the browser gives one only to a page at https or localhost.')
        return navigator.clipboard.writeText(text)
      })
      .catch((err: Error) =>
        failed(
          err.name === 'NotAllowedError' ? new Error('A copy from the terminal did not reach your clipboard: the browser lets a page write it only shortly after a key or a click in it. Copy again.')
          : err.name === 'InvalidCharacterError' ? new Error('A copy from the terminal did not reach your clipboard: its program sent text that is not base64 (OSC 52).')
          : err,
        ),
      )
    return true
  })
}

/**
 * A cell of `family` at `size` px, as xterm lays it out: a W's advance wide, and as tall as the face's box rounded up
 * to whole device pixels. Measured at the size itself, since a face's ascent and descent round per size: JetBrains Mono
 * is 132 px tall at 100 px but 17 px, not 17.16, at 13 px.
 */
const cellAt = (text: OffscreenCanvasRenderingContext2D, family: string, size: number) => {
  text.font = `${size}px ${family}`
  const w = text.measureText('W')
  return { width: w.width, height: Math.ceil((w.fontBoundingBoxAscent + w.fontBoundingBoxDescent) * devicePixelRatio) / devicePixelRatio }
}

/**
 * The largest whole size, at most `font.size` and at least `MIN_SIZE`, at which `cols`×`rows` cells of its face fit in
 * `box`: at the size a driving terminal draws, the cells it fitted to a box of the same size.
 */
export function fitSize(box: Box, cols: number, rows: number, font: TermFont): number {
  const text = new OffscreenCanvas(1, 1).getContext('2d')!
  const fits = (size: number) => {
    const cell = cellAt(text, font.family, size)
    return cols * cell.width <= box.clientWidth && rows * cell.height <= box.clientHeight
  }
  let size = font.size
  while (size > MIN_SIZE && !fits(size)) size--
  return size
}
