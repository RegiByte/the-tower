import { closeSync, createReadStream, existsSync, fstatSync, openSync, readFileSync, readSync, watch } from 'node:fs'
import path from 'node:path'
import { constants, createGunzip, gunzipSync } from 'node:zlib'
import { nextState, readsOutput, type SessionState } from './bridge/status.ts'
import { towerFactBytes } from './bridge/events.ts'
import { normalizerOf } from './bridge/normalize.ts'
import { skimClaude } from './bridge/runtimes/claude-lines.ts'
import { statedLines, type StatedLine } from './bridge/runtimes/codex-lines.ts'
import { LET_GO } from './bridge/facts.ts'
import type { Broken, FoldEvent, Unreadable } from './bridge/facts.ts'
import { runtimeOf, type LogEvent, type SessionHeader } from './shared/model.ts'
import { startOfSessionId } from './shared/launch.ts'
import { firstLine } from './shared/log-file.ts'
import { sessionLogPath } from './shared/paths.ts'
import type { SystemPaths } from './shared/model.ts'
import { logged, watchedLoudly } from './logged.ts'

/** How much of a log a read holds at once: its lines are split from one chunk at a time. */
const READ_CHUNK = 64 * 1024

/**
 * Reads one of a log's event lines as the event a reader needs, or `undefined` for a line it ignores, told from the
 * line's bytes without decoding or parsing it: output and tool responses are most of a log's bytes. The line's bytes
 * are the filter's only during the call, as the buffer they lie in is read into again.
 */
export type EventFilter<E = LogEvent> = (line: Buffer) => E | undefined

const PREFIX_BYTES = 32

/** A line's JSON, or the parser's reason it holds none. */
const jsonOf = (line: Buffer): { value: unknown } | { notJson: string } => {
  try {
    return { value: JSON.parse(line.toString('utf8')) }
  } catch (err) {
    if (err instanceof SyntaxError) return { notJson: err.message }
    throw err
  }
}

const TIME_AND_CODE = /^\[(\d+(?:\.\d+)?),"(\w)"/

/** A line that holds no event, read as far as its prefix goes: its time (the session's start if cut before it) and code. */
const unreadable = (line: Buffer, message: string): Unreadable => {
  const [, at = '0', code = '?'] = TIME_AND_CODE.exec(line.toString('latin1', 0, PREFIX_BYTES)) ?? []
  return { unreadable: { message, at: Number(at), code } }
}

const isEvent = (value: unknown): value is LogEvent => Array.isArray(value) && typeof value[0] === 'number' && typeof value[1] === 'string'

/**
 * A line's event. A complete line that isn't JSON is a write the host never finished, ended by a later append (a
 * fact appended to the log of a session whose host died mid-write), and JSON of another shape is no line the host
 * wrote: neither holds an event.
 */
const eventOf = (line: Buffer): LogEvent | Unreadable => {
  const read = jsonOf(line)
  if ('notJson' in read) return unreadable(line, `a line that isn't JSON (${read.notJson})`)
  return isEvent(read.value) ? read.value : unreadable(line, `a line that isn't an event (${line.toString('utf8', 0, PREFIX_BYTES)})`)
}

const parseWhole = (line: Buffer): LogEvent | undefined => {
  const event = eventOf(line)
  return 'unreadable' in event ? undefined : event
}

/** The host writes each event as `[t,"code",data]`, with no spaces. */
export const codeOf = (line: Buffer): string => String.fromCharCode(line[line.indexOf(0x2c) + 2])

export const everyEvent: EventFilter = parseWhole

/**
 * Each runtime's reading of a hook line as the event its facts need without parsing all of it, or `undefined` to
 * parse it whole: a runtime's lines can carry large payloads no fold reads. A runtime with none is parsed whole.
 */
const SKIMS: Record<string, EventFilter> = { claude: skimClaude }

const skimOf = (header: SessionHeader): EventFilter => SKIMS[runtimeOf(header)] ?? (() => undefined)

/**
 * The output lines a runtime's facts need once its session has started, told from their bytes as they are read in
 * turn: a runtime with none reads no more output.
 */
const SAID_IN_OUTPUT: Record<string, (carry: { escape: string }) => (line: Buffer) => StatedLine> = { codex: statedLines }

/** How the session's runtime reads its output lines once it has started (`SAID_IN_OUTPUT`), when it reads any. */
export const saidInOutputOf = (header: SessionHeader) => SAID_IN_OUTPUT[runtimeOf(header)]

/** An output event as its runtime's facts read it (`StatedLine`). */
const readAs = <E extends FoldEvent>(event: E, { output }: StatedLine): E =>
  output && !('unreadable' in event) && event[1] === 'o' ? ([event[0], 'o', output(event[2])] as E) : event

/** What a broken session's facts fold from: only the user letting it go (`tower.letGo`), as nothing else after its break is folded. */
export const afterBreak: EventFilter = (line) => (codeOf(line) === 'h' && line.includes(towerFactBytes(LET_GO)) ? parseWhole(line) : undefined)

/** What draws a session's screen, and the exit that ends it. */
export const screenEvents: EventFilter = (line) => ('orx'.includes(codeOf(line)) ? parseWhole(line) : undefined)

/** The hook lines alone. */
const hookEvents: EventFilter = (line) => (codeOf(line) === 'h' ? parseWhole(line) : undefined)

/**
 * What a worker's brief and its tool calls are read from (`turns.ts`): its runtime's hook lines, and the output lines
 * its runtime says something in (`SAID_IN_OUTPUT`); the rest of its output and its input unread.
 */
export const turnEvents = (header: SessionHeader): EventFilter => {
  const said = SAID_IN_OUTPUT[runtimeOf(header)]?.({ escape: '' })
  return (line) => {
    if (codeOf(line) !== 'o') return hookEvents(line)
    const stated = said?.(line)
    const event = stated?.said ? parseWhole(line) : undefined
    return event && readAs(event, stated!)
  }
}

/**
 * Everything a session's facts fold from, for one log read on from where its state was `from` (`BOOTING` at its
 * start): output until the session starts (a blocking screen), then only the lines its runtime says something in
 * (`SAID_IN_OUTPUT`), and of a hook line what its runtime's skim keeps (Claude's `PostToolUse`, only its name). The filter folds the session's state over what
 * it keeps to know when it has started. An event whose state it can't follow is kept, and a line that holds no event
 * is read as `Unreadable`, for the fold to break on it (`factsAfter`); after it, only what `afterBreak` keeps.
 * The filter updates `carry.escape` as it reads. Start with an empty string at the header and pass the resulting
 * escape on with the facts and offset to resume from a checkpoint or continue in a live tail.
 */
export const factEvents = (header: SessionHeader, from: SessionState, carry: { escape: string }): EventFilter<FoldEvent> => {
  const normalize = normalizerOf(header)
  const skim = skimOf(header)
  const said = SAID_IN_OUTPUT[runtimeOf(header)]?.(carry)
  let state: SessionState | undefined = from
  const keep = (event: FoldEvent) => {
    try {
      state = 'unreadable' in event ? undefined : normalize(event).reduce(nextState, state!)
    } catch {
      state = undefined
    }
    return event
  }
  const follow = (line: Buffer): FoldEvent | undefined => {
    const code = codeOf(line)
    if (code === 'o') {
      const stated = said?.(line)
      return readsOutput(state!) || stated?.said ? keep(stated ? readAs(eventOf(line), stated) : eventOf(line)) : undefined
    }
    const skimmed = code === 'h' ? skim(line) : undefined
    return keep(skimmed ?? eventOf(line))
  }
  return (line) => (state ? follow(line) : afterBreak(line))
}

/**
 * Splits bytes pushed in turn into lines, handing `onLine` each complete one while the call lasts, and counts the bytes
 * of the complete lines; the unfinished last line is kept, copied, for the next push.
 */
const lineSplitter = (onLine: (line: Buffer) => void) => {
  let partial: Buffer[] = []
  let complete = 0
  const push = (chunk: Buffer) => {
    let start = 0
    let end = chunk.indexOf(0x0a)
    if (end !== -1 && partial.length > 0) {
      const line = Buffer.concat([...partial, chunk.subarray(0, end)])
      partial = []
      complete += line.length + 1
      onLine(line)
      start = end + 1
      end = chunk.indexOf(0x0a, start)
    }
    for (; end !== -1; start = end + 1, end = chunk.indexOf(0x0a, start)) {
      complete += end - start + 1
      onLine(chunk.subarray(start, end))
    }
    if (start < chunk.length) partial.push(Buffer.from(chunk.subarray(start)))
  }
  return { push, complete: () => complete }
}

/** The events `filter` keeps of a log's complete lines in `bytes`, and the bytes those lines span. */
export const eventsIn = <E>(bytes: Buffer, filter: EventFilter<E>): { events: E[]; read: number } => {
  const reader = eventReader(filter)
  reader.push(bytes)
  return { events: reader.events, read: reader.read() }
}

/** The events `filter` keeps of the complete lines of the bytes pushed in turn, and the bytes those lines span (`read`). */
const eventReader = <E>(filter: EventFilter<E>) => {
  const events: E[] = []
  const lines = lineSplitter((line) => {
    const event = filter(line)
    if (event) events.push(event)
  })
  return { push: lines.push, events, read: lines.complete }
}

/**
 * A log archived by Tidy is gzipped in place, `<id>.jsonl.gz`, whole and never appended to again: every reader reads it
 * as the plain log it was, its offsets counted in the plain bytes (decision `log-retention`).
 */
export const ARCHIVED = '.gz'

export const isArchived = (logPath: string) => logPath.endsWith(ARCHIVED)

/**
 * The screen part Tidy splits off an archived log, `<id>.screen.gz` beside `<id>.jsonl.gz` (decision `log-retention`):
 * no reader of logs matches the name, a tower older than the split's included, so only the screen readers open it.
 */
export const SCREEN_PART = '.screen.gz'

/** Where the screen part of an archived log is. */
export const screenPartOf = (archive: string): string => `${archive.slice(0, -`.jsonl${ARCHIVED}`.length)}${SCREEN_PART}`

/** The id of the session a log file is of. */
export const logIdOf = (file: string) => file.slice(0, file.lastIndexOf('.jsonl'))

/**
 * The session logs among the sessions directory's files, one per session: while Tidy archives a log both files are
 * there, and the plain one is the log until it is removed.
 */
export const logFilesIn = (files: string[]): string[] => {
  const plain = new Set(files.filter((file) => file.endsWith('.jsonl')).map(logIdOf))
  return files.filter((file) => file.endsWith('.jsonl') || (file.endsWith(`.jsonl${ARCHIVED}`) && !plain.has(logIdOf(file))))
}

/** Where the session's log is: plain while it is, else archived. */
export const logFileOf = (paths: SystemPaths, id: string): string => {
  const plain = sessionLogPath(paths, id)
  return existsSync(plain) ? plain : `${plain}${ARCHIVED}`
}

/**
 * The log's size in plain bytes. An archived log's is the gzip trailer's, the plain size modulo 2³², exact for any log
 * under 4 GiB.
 */
export const logSize = (logPath: string): number => {
  const fd = openSync(logPath, 'r')
  try {
    const size = fstatSync(fd).size
    if (!isArchived(logPath)) return size
    const trailer = Buffer.alloc(4)
    readSync(fd, trailer, 0, 4, size - 4)
    return trailer.readUInt32LE(0)
  } finally {
    closeSync(fd)
  }
}

/** The whole log's plain bytes. */
export const logBytes = (logPath: string): Buffer => (isArchived(logPath) ? gunzipSync(readFileSync(logPath)) : readFileSync(logPath))

/** Pushes a plain log's bytes from `offset` to its end, one chunk at a time, each read into the same buffer. */
const readChunks = (logPath: string, offset: number, push: (chunk: Buffer) => void) => {
  const fd = openSync(logPath, 'r')
  try {
    const buf = Buffer.allocUnsafe(READ_CHUNK)
    for (let at = offset, n = readSync(fd, buf, 0, READ_CHUNK, at); n > 0; at += n, n = readSync(fd, buf, 0, READ_CHUNK, at)) push(buf.subarray(0, n))
  } finally {
    closeSync(fd)
  }
}

/** A log's plain bytes from `offset` to its end, in chunks: an archived log inflated as it is read. */
async function* plainChunks(logPath: string, offset: number): AsyncGenerator<Buffer> {
  if (!isArchived(logPath)) {
    yield* createReadStream(logPath, { start: offset, highWaterMark: READ_CHUNK })
    return
  }
  let skip = offset
  for await (const chunk of createReadStream(logPath, { highWaterMark: READ_CHUNK }).pipe(createGunzip({ chunkSize: READ_CHUNK })) as AsyncIterable<Buffer>) {
    if (skip >= chunk.length) skip -= chunk.length
    else {
      yield chunk.subarray(skip)
      skip = 0
    }
  }
}

/** A log's first line as read: the byte offset where its events start and, when the line holds no header, why (`lostHeader`). */
export type Head = { header: SessionHeader; offset: number; unreadable?: Broken }

const isHeader = (value: unknown): value is SessionHeader => {
  const { id, project, cwd, argv, startedAt, cols, rows } = (value ?? {}) as Partial<SessionHeader>
  return typeof id === 'string' && typeof project === 'string' && typeof cwd === 'string' && Array.isArray(argv) && typeof startedAt === 'number' && typeof cols === 'number' && typeof rows === 'number'
}

/** The directory a hook line says its session ran in. */
const hookCwd: EventFilter<string> = (line) => {
  const event = hookEvents(line)
  const cwd = event && (event[2] as { cwd?: unknown } | null)?.cwd
  return typeof cwd === 'string' ? cwd : undefined
}

/** What the file name alone tells us when the archive itself cannot be read. */
export const missingHeader = (logPath: string): SessionHeader => {
  const id = logIdOf(path.basename(logPath))
  return { id, project: '', cwd: '', argv: [], startedAt: startOfSessionId(id), cols: 80, rows: 24 }
}

/**
 * The header of a log whose first line holds none, from what is left: the id in the log's file name, the start in that
 * id, the directory in its first hook that names one (none: `''`), no floor (`project: ''`, `floorOf` finds it from
 * the directory) and no launch.
 */
const lostHeader = (logPath: string, offset: number): SessionHeader => ({
  ...missingHeader(logPath), cwd: readEvents(logPath, offset, hookCwd).events[0] ?? '',
})

const headOf = (logPath: string, line: Buffer): Head => {
  const offset = line.length + 1
  const read = jsonOf(line)
  if ('value' in read && isHeader(read.value)) return { header: read.value, offset }
  const why = 'notJson' in read ? `isn't JSON (${read.notJson})` : `isn't a session's header (${line.toString('utf8', 0, PREFIX_BYTES)})`
  return { header: lostHeader(logPath, offset), offset, unreadable: { message: `its first line ${why}`, at: 0, code: 'header' } }
}

/** The log's first line as read; `undefined` while the host hasn't written a whole line. */
export const readHeader = (logPath: string): Head | undefined => {
  const line = isArchived(logPath) ? gzippedFirstLine(logPath) : firstLine(logPath)
  return line && headOf(logPath, line)
}

/**
 * A gzipped file's first line, its newline left out, inflating its first bytes, twice as many each time, until they
 * hold it; `undefined` when the file holds no whole line.
 */
export const gzippedFirstLine = (file: string): Buffer | undefined => {
  const fd = openSync(file, 'r')
  try {
    for (let want = READ_CHUNK; ; want *= 2) {
      const buf = Buffer.alloc(want)
      const n = readSync(fd, buf, 0, want, 0)
      const plain = gunzipSync(buf.subarray(0, n), { finishFlush: constants.Z_SYNC_FLUSH })
      const end = plain.indexOf(0x0a)
      if (end !== -1) return plain.subarray(0, end)
      if (n < want) return undefined
    }
  } finally {
    closeSync(fd)
  }
}

/**
 * The events `filter` keeps of the log's complete lines from byte `offset` (a line's start) on, and the byte offset
 * where the next line starts. A plain log is read a chunk at a time; an archived one is inflated whole.
 */
export const readEvents = <E>(logPath: string, offset: number, filter: EventFilter<E>): { events: E[]; offset: number } => {
  if (offset === logSize(logPath)) return { events: [], offset }
  const reader = eventReader(filter)
  if (isArchived(logPath)) reader.push(logBytes(logPath).subarray(offset))
  else readChunks(logPath, offset, reader.push)
  return { events: reader.events, offset: offset + reader.read() }
}

/** `readEvents`, holding a chunk of the log at a time whether archived or plain. */
export const readEventsAsync = async <E>(logPath: string, offset: number, filter: EventFilter<E>): Promise<{ events: E[]; offset: number }> => {
  if (offset === logSize(logPath)) return { events: [], offset }
  const reader = eventReader(filter)
  for await (const chunk of plainChunks(logPath, offset)) reader.push(chunk)
  return { events: reader.events, offset: offset + reader.read() }
}

/** The log's header and the events `filter` keeps of its complete lines, and the byte offset where the next line starts. */
export const readLog = <E>(logPath: string, filter: EventFilter<E>): { log: { header: SessionHeader; events: E[] }; offset: number } => {
  const head = readHeader(logPath)
  if (!head) return { log: { header: undefined!, events: [] }, offset: 0 }
  const { events, offset } = readEvents(logPath, head.offset, filter)
  return { log: { header: head.header, events }, offset }
}

/**
 * Calls `onEvent` with each event `filter` keeps in the log from byte `offset` on, as the host appends them, until the
 * returned function is called. The first events arrive after this returns, so `onEvent` may stop the tail.
 */
export const tailLog = <E>(logPath: string, offset: number, filter: EventFilter<E>, onEvent: (event: E) => void): (() => void) => {
  const fd = openSync(logPath, 'r')
  const reader = eventReader(filter)
  let position = offset
  let closed = false

  const drain = logged(`tail of ${logPath}`, () => {
    if (closed) return
    const buf = Buffer.alloc(READ_CHUNK)
    for (let n = readSync(fd, buf, 0, READ_CHUNK, position); n > 0; n = readSync(fd, buf, 0, READ_CHUNK, position)) {
      reader.push(buf.subarray(0, n))
      position += n
    }
    for (const event of reader.events.splice(0)) if (!closed) onEvent(event)
  })

  /**
   * On macOS a file's watch is a one-shot kqueue filter that libuv re-arms only after the change callback returns: an
   * append landing while the callback runs raises no event, and its lines would wait for the next append. Reading after
   * the callback returns, once the filter is re-armed, reads every append the callback's own event didn't cover.
   */
  let woken = false
  const wake = () => {
    if (woken) return
    woken = true
    setImmediate(() => {
      woken = false
      drain()
    })
  }
  const watcher = watchedLoudly(watch(logPath, wake), logPath)
  queueMicrotask(drain)
  return () => {
    if (closed) return
    closed = true
    watcher.close()
    closeSync(fd)
  }
}
