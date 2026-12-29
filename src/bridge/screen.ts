import headless from '@xterm/headless'
import serialize from '@xterm/addon-serialize'
import graphemes from '@xterm/addon-unicode-graphemes'
import type { LogEvent, SessionLog } from '../shared/model.ts'
import type { ScreenGrid } from './grid.ts'

export type Terminal = InstanceType<typeof headless.Terminal>

/** The DECSET modes xterm reads as a mouse report encoding: SGR and SGR pixels. */
const MOUSE_ENCODINGS = [1006, 1016]

/** xterm parses writes asynchronously; resolves once everything written so far is on screen. */
const flushed = (term: Terminal): Promise<void> => new Promise((resolve) => term.write('', resolve))

const colourKey = (palette: boolean, rgb: boolean, colour: number) => (palette ? `p${colour}` : rgb ? `r${colour.toString(16)}` : '-')

/** The visible rows of `term` as a grid; a wide character's trailing cell adds nothing. */
const gridOf = (term: Terminal): ScreenGrid => {
  const buf = term.buffer.active
  const cell = buf.getNullCell()
  const rows = Array.from({ length: term.rows }, (_, y) => {
    const line = buf.getLine(buf.baseY + y)
    let text = ''
    const styles: string[] = []
    for (let x = 0; line && x < term.cols; x++) {
      line.getCell(x, cell)
      if (cell.getWidth() === 0) continue
      const chars = cell.getChars() || ' '
      const style = `${colourKey(cell.isFgPalette(), cell.isFgRGB(), cell.getFgColor())}/${colourKey(cell.isBgPalette(), cell.isBgRGB(), cell.getBgColor())}/${cell.isInverse() ? 'i' : ''}${cell.isBold() ? 'b' : ''}${cell.isDim() ? 'd' : ''}`
      text += chars
      for (let i = 0; i < chars.length; i++) styles.push(style)
    }
    return { text, styles }
  })
  return { cols: term.cols, rows }
}

/** The screen as a grid, as it stood `until` seconds into the session. */
export async function gridAt(log: SessionLog, until = Infinity): Promise<ScreenGrid> {
  const term = terminalFor(log)
  await replayInto(term, log, until)
  const grid = gridOf(term)
  term.dispose()
  return grid
}

const visibleRows = (term: Terminal): string[] => {
  const buf = term.buffer.active
  return Array.from({ length: term.rows }, (_, i) => buf.getLine(buf.baseY + i)?.translateToString(true) ?? '')
}

/**
 * The serialize addon restores mouse tracking but not its encoding. A terminal attached without
 * it reports the mouse in the default encoding, which Claude reads as typed garbage.
 */
const trackMouseEncoding = (term: Terminal): (() => number | undefined) => {
  let encoding: number | undefined
  const decset = (on: boolean) => (params: (number | number[])[]) => {
    for (const p of params) if (typeof p === 'number' && MOUSE_ENCODINGS.includes(p)) encoding = on ? p : undefined
    return false
  }
  term.parser.registerCsiHandler({ prefix: '?', final: 'h' }, decset(true))
  term.parser.registerCsiHandler({ prefix: '?', final: 'l' }, decset(false))
  return () => encoding
}

const ENTER_ALTERNATE = '\x1b[?1049h'
const LEAVE_ALTERNATE = '\x1b[?1049l'

/**
 * The log as far as its last frame. Claude draws in the alternate screen and leaves it as it exits, back to an empty
 * normal screen under its resume line; an ended session is cut just before that last exit, so its screen is the one
 * it worked on. A session that ended still in the alternate screen, or that is still running, is whole.
 */
export function lastFrame(log: SessionLog): SessionLog {
  if (!log.events.some((event) => event[1] === 'x')) return log
  const outputs = log.events.flatMap((event, index) => (event[1] === 'o' ? [{ index, data: event[2] }] : []))
  const output = outputs.map((o) => o.data).join('')
  const cut = output.lastIndexOf(LEAVE_ALTERNATE)
  if (cut === -1 || cut < output.lastIndexOf(ENTER_ALTERNATE)) return log
  let at = 0
  let start = 0
  while (start + outputs[at].data.length <= cut) start += outputs[at++].data.length
  const { index, data } = outputs[at]
  const before = data.slice(0, cut - start)
  const kept: LogEvent[] = before ? [[log.events[index][0], 'o', before]] : []
  return { header: log.header, events: [...log.events.slice(0, index), ...kept] }
}

const sizeOf = (size: string): [number, number] => {
  const [cols, rows] = size.split('x').map(Number)
  return [cols, rows]
}

/**
 * A headless terminal that gives a character the cells Claude Code does (`Bun.stringWidth`): an emoji two, a grapheme
 * cluster one character. A screen it serializes then draws in a viewer's terminal (`term-view.ts`) as the live stream
 * does; under xterm's default Unicode 6 widths, most emoji take one cell and Claude's redraws after one land a column off.
 */
export function headlessTerminal(options: { cols: number; rows: number; scrollback?: number }): Terminal {
  const term = new headless.Terminal({ ...options, allowProposedApi: true })
  term.loadAddon(new graphemes.UnicodeGraphemesAddon())
  return term
}

const terminalFor = ({ header }: SessionLog): Terminal => headlessTerminal({ cols: header.cols, rows: header.rows })

/**
 * How much output a replay writes before waiting for xterm to parse it: xterm throws away writes once ~50 MB wait
 * unparsed, so a log with more output than that replays in bounded steps.
 */
const REPLAY_CHUNK = 4 * 1024 * 1024

/** Replays the log's output and resizes up to `until` seconds into `term`. */
async function replayInto(term: Terminal, { events }: SessionLog, until: number): Promise<void> {
  let unparsed = 0
  for (const event of events) {
    if (event[0] > until) break
    if (event[1] === 'o') {
      term.write(event[2])
      unparsed += event[2].length
      if (unparsed >= REPLAY_CHUNK) {
        await flushed(term)
        unparsed = 0
      }
    }
    if (event[1] === 'r') {
      const [cols, rows] = sizeOf(event[2])
      await flushed(term)
      unparsed = 0
      term.resize(cols, rows)
    }
  }
  await flushed(term)
}

/** The screen as text, as it stood `until` seconds into the session. */
export async function screenAt(log: SessionLog, until = Infinity): Promise<string[]> {
  const term = terminalFor(log)
  await replayInto(term, log, until)
  const rows = visibleRows(term)
  term.dispose()
  return rows
}

/** Watches `term` from now on; the returned function gives bytes that redraw its screen, modes included, on a real terminal. */
export const serializer = (term: Terminal): (() => string) => {
  const ser = new serialize.SerializeAddon()
  term.loadAddon(ser as never)
  const mouseEncoding = trackMouseEncoding(term)
  return () => {
    const encoding = mouseEncoding()
    return ser.serialize() + (encoding ? `\x1b[?${encoding}h` : '')
  }
}

/** Bytes that redraw the session's current screen, or an ended session's last frame, modes included, on a real terminal, at the size the replay left. */
export async function snapshot(log: SessionLog): Promise<Frame> {
  const term = terminalFor(log)
  const serialized = serializer(term)
  await replayInto(term, lastFrame(log), Infinity)
  const frame = { data: serialized(), cols: term.cols, rows: term.rows }
  term.dispose()
  return frame
}

/** A frame's screen as text: its bytes drawn on a terminal of its size. */
export async function frameRows(frame: Frame): Promise<string[]> {
  const term = headlessTerminal({ cols: frame.cols, rows: frame.rows })
  term.write(frame.data)
  await flushed(term)
  const rows = visibleRows(term)
  term.dispose()
  return rows
}

/** Bytes that redraw a screen, and the size they draw it at. */
export type Frame = { data: string; cols: number; rows: number }

/** A running session's screen, kept current as its log grows. */
export type Mirror = {
  /** Draws an `o` or `r` event logged after those already drawn, in the order they were logged. */
  draw: (event: LogEvent) => void
  /** Bytes that redraw the screen as the events drawn so far left it, as `snapshot` gives them, at the size they left it. */
  snapshot: () => Promise<Frame>
  /** The screen as the events drawn so far left it. */
  grid: () => Promise<ScreenGrid>
  dispose: () => void
}

/**
 * A mirror of the screen of a session still running, built by replaying its log. A resize waits in xterm's write queue
 * behind the output before it, and a snapshot is taken there too: it holds every event drawn before it was asked for,
 * and none drawn after.
 */
export async function mirrorOf(log: SessionLog): Promise<Mirror> {
  const term = terminalFor(log)
  const serialized = serializer(term)
  await replayInto(term, log, Infinity)
  return {
    draw: (event) => {
      if (event[1] === 'o') term.write(event[2])
      if (event[1] === 'r') {
        const [cols, rows] = sizeOf(event[2])
        term.write('', () => term.resize(cols, rows))
      }
    },
    snapshot: () => new Promise((resolve) => term.write('', () => resolve({ data: serialized(), cols: term.cols, rows: term.rows }))),
    grid: () => new Promise((resolve) => term.write('', () => resolve(gridOf(term)))),
    dispose: () => term.dispose(),
  }
}
