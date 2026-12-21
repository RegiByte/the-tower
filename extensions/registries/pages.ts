/**
 * Text a reviewer reads, in parts small enough that every runtime shows each one whole: Claude Code keeps about 30,000
 * characters of a command's output inline and opencode about 50 KB, and either shows a longer one cut. Each part names
 * itself and how many there are, and every line keeps its number. Characters a reader can't see (control characters,
 * invalid UTF-8, bidi controls, zero-width characters, the BOM and Unicode tags) are written as escapes, so nothing in a
 * file is hidden from the reader by its encoding. Pure.
 */

/** The most lines, and characters, of one part. */
export const PART_LINES = 200
export const PART_CHARS = 12_000

/** The longest piece of one line: a longer line continues on the next, marked. */
const PIECE = 2_000

/**
 * What a reader can't see: control characters but tab and newline, line and paragraph separators, the replacement
 * character an invalid byte decodes to, zero-width characters and marks (U+200B-200F, U+2060-2064), bidi embeddings,
 * overrides and isolates (U+202A-202E, U+2066-2069), the BOM, and the Unicode tags (U+E0000-E007F), which spell ASCII
 * invisibly.
 */
const UNSEEN = /[\x00-\x08\x0b-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202e\u2060-\u2064\u2066-\u2069\ufeff\ufffd\u{e0000}-\u{e007f}]/gu

/** A file's bytes as text, every character a reader can't see written as an escape. */
export const textOf = (bytes: Buffer): string =>
  new TextDecoder('utf-8', { fatal: false, ignoreBOM: true }).decode(bytes).replace(UNSEEN, (c) => `\\u{${c.codePointAt(0)!.toString(16)}}`)

/** Numbered lines, a long one in pieces of at most `PIECE` characters, each after the first marked as continuing. */
const numbered = (text: string): string[] =>
  text.split('\n').flatMap((line, i) => {
    const pieces = line.length ? Array.from({ length: Math.ceil(line.length / PIECE) }, (_, k) => line.slice(k * PIECE, (k + 1) * PIECE)) : ['']
    return pieces.map((piece, k) => `${String(i + 1).padStart(5)}${k ? '+' : ' '}│ ${piece}`)
  })

/** The parts of a text, each its numbered lines, at most `PART_LINES` and `PART_CHARS` long. */
export const partsOf = (text: string): string[][] => {
  const parts: string[][] = [[]]
  let size = 0
  for (const line of numbered(text)) {
    const last = parts.at(-1)!
    if (last.length && (last.length >= PART_LINES || size + line.length + 1 > PART_CHARS)) {
      parts.push([])
      size = 0
    }
    parts.at(-1)!.push(line)
    size += line.length + 1
  }
  return parts
}

/** One part as the reviewer reads it: what it is, which part of how many, its lines, and the command for the next. */
export const pageText = (what: string, parts: string[][], n: number, next: (n: number) => string): string =>
  [`${what}, part ${n} of ${parts.length}`, ...parts[n - 1]!, n < parts.length ? `(continued in part ${n + 1}: \`${next(n + 1)}\`)` : `(end of ${what})`].join('\n')
