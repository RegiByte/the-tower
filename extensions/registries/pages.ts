/**
 * Text a reviewer reads, in parts small enough that every runtime shows each one whole: Claude Code keeps about 30,000
 * characters of a command's output inline and opencode about 50 KB, and either shows a longer one cut. Each part names
 * itself and how many there are, and every line keeps its number. Characters a reader can't see (control characters,
 * invalid UTF-8, bidi controls, zero-width characters, the BOM, fillers, variation selectors and Unicode tags) are written
 * as escapes, so none of these hides text from the reader. Pure.
 */

/** The most lines, and characters, of one part. */
export const PART_LINES = 200
export const PART_CHARS = 12_000

/** The longest piece of one line: a longer line continues on the next, marked. */
const PIECE = 2_000

/**
 * Characters a reader can't see: control characters but tab and newline, line and paragraph separators, the replacement
 * character an invalid byte decodes to, zero-width characters, joiners and marks (U+200B-200F, U+2060-2064, U+061C),
 * bidi embeddings, overrides and isolates (U+202A-202E, U+2066-2069), the BOM, the soft hyphen, blank fillers (U+034F,
 * U+115F, U+1160, U+180E, U+2800, U+3164, U+FFA0), variation selectors (U+FE00-FE0F, U+E0100-E01EF) and the Unicode
 * tags (U+E0000-E007F), the last two able to spell text invisibly.
 */
const UNSEEN =
  /[\x00-\x08\x0b-\x1f\x7f-\x9f\xad\u034f\u061c\u115f\u1160\u180e\u200b-\u200f\u2028-\u202e\u2060-\u2064\u2066-\u2069\u2800\u3164\ufe00-\ufe0f\ufeff\uffa0\ufffd\u{e0000}-\u{e007f}\u{e0100}-\u{e01ef}]/gu

/** Text with each of the characters a reader can't see written as an escape: every place author text is shown uses it. */
export const unseenEscaped = (text: string): string => text.replace(UNSEEN, (c) => `\\u{${c.codePointAt(0)!.toString(16)}}`)

/** A file's bytes as text, each of the characters a reader can't see written as an escape. */
export const textOf = (bytes: Uint8Array): string => [...decodedChunks([bytes])].join('')

/**
 * Bytes given in pieces, decoded as one stream of UTF-8 and each of the characters a reader can't see written as an
 * escape: a file read in chunks comes to the same text as read whole, and costs a chunk of memory, not the file.
 */
export function* decodedChunks(bytes: Iterable<Uint8Array>): Generator<string> {
  const decoder = new TextDecoder('utf-8', { fatal: false, ignoreBOM: true })
  for (const chunk of bytes) {
    const text = decoder.decode(chunk, { stream: true })
    if (text) yield unseenEscaped(text)
  }
  const rest = decoder.decode()
  if (rest) yield unseenEscaped(rest)
}

/**
 * The numbered lines of a text given in pieces, a long line in pieces of at most `PIECE` characters, each after the
 * first marked as continuing. A line is never held longer than a piece and the chunk it arrived in.
 */
export function* numberedLines(chunks: Iterable<string>): Generator<string> {
  let n = 1
  let k = 0
  let line = ''
  const piece = (text: string) => `${String(n).padStart(5)}${k ? '+' : ' '}│ ${text}`
  for (const chunk of chunks) {
    let from = 0
    for (;;) {
      const end = chunk.indexOf('\n', from)
      line += end < 0 ? chunk.slice(from) : chunk.slice(from, end)
      let at = 0
      for (; line.length - at > PIECE; at += PIECE, k++) yield piece(line.slice(at, at + PIECE))
      line = line.slice(at)
      if (end < 0) break
      if (line || !k) yield piece(line)
      n++
      k = 0
      line = ''
      from = end + 1
    }
  }
  if (line || !k) yield piece(line)
}

/** Numbered lines gathered into parts of at most `PART_LINES` lines and `PART_CHARS` characters: always one at least. */
export function* partsFrom(lines: Iterable<string>): Generator<string[]> {
  let part: string[] = []
  let size = 0
  for (const line of lines) {
    if (part.length && (part.length >= PART_LINES || size + line.length + 1 > PART_CHARS)) {
      yield part
      part = []
      size = 0
    }
    part.push(line)
    size += line.length + 1
  }
  yield part
}

/** The parts of a text held whole. */
export const partsOf = (text: string): string[][] => [...partsFrom(numberedLines([text]))]

/** Part `n` of parts read one at a time, and how many there are: only that part is kept. */
export const partAt = (parts: Iterable<string[]>, n: number): { part?: string[]; count: number } => {
  let count = 0
  let chosen: string[] | undefined
  for (const p of parts) if (++count === n) chosen = p
  return { ...(chosen && { part: chosen }), count }
}

/** Lines of a text given in pieces, each cut to its first `keep` characters: a line is never held longer. */
export function* linesFrom(chunks: Iterable<string>, keep: number): Generator<string> {
  let line = ''
  for (const chunk of chunks) {
    const lines = chunk.split('\n')
    for (let i = 0; i < lines.length - 1; i++) {
      yield (line + lines[i]!).slice(0, keep)
      line = ''
    }
    if (line.length < keep) line += lines.at(-1)!.slice(0, keep - line.length)
  }
  yield line
}

/** One part as the reviewer reads it: what it is, which part of how many, its lines, and the command for the next. */
export const pageText = (what: string, part: readonly string[], n: number, count: number, next: (n: number) => string): string =>
  [`${what}, part ${n} of ${count}`, ...part, n < count ? `(continued in part ${n + 1}: \`${next(n + 1)}\`)` : `(end of ${what})`].join('\n')
