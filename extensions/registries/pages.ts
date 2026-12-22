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

/**
 * Bytes given in pieces, decoded as one stream of UTF-8, each of the characters a reader can't see written as an escape:
 * a file read in chunks comes to the same text as read whole, and costs a chunk of memory, not the file.
 */
export const decoder = () => {
  const utf8 = new TextDecoder('utf-8', { fatal: false, ignoreBOM: true })
  return {
    push: (bytes: Uint8Array): string => unseenEscaped(utf8.decode(bytes, { stream: true })),
    end: (): string => unseenEscaped(utf8.decode()),
  }
}

/** A file's bytes as text, each of the characters a reader can't see written as an escape. */
export const textOf = (bytes: Uint8Array): string => {
  const d = decoder()
  return d.push(bytes) + d.end()
}

/**
 * The numbered lines of a text given in pieces, each `push` answering the lines it completed: a long line in pieces of
 * at most `PIECE` characters, each after the first marked as continuing. A line is never held longer than a piece and
 * the text it arrived in.
 */
const numberer = () => {
  let n = 1
  let k = 0
  let line = ''
  const piece = (text: string) => `${String(n).padStart(5)}${k ? '+' : ' '}│ ${text}`
  return {
    push: (text: string): string[] => {
      const out: string[] = []
      for (let from = 0; ; ) {
        const end = text.indexOf('\n', from)
        line += end < 0 ? text.slice(from) : text.slice(from, end)
        let at = 0
        for (; line.length - at > PIECE; at += PIECE, k++) out.push(piece(line.slice(at, at + PIECE)))
        line = line.slice(at)
        if (end < 0) return out
        if (line || !k) out.push(piece(line))
        n++
        k = 0
        line = ''
        from = end + 1
      }
    },
    end: (): string[] => (line || !k ? [piece(line)] : []),
  }
}

/** Numbered lines gathered into parts of at most `PART_LINES` lines and `PART_CHARS` characters, always one at least. */
const gatherer = () => {
  let part: string[] = []
  let size = 0
  return {
    push: (line: string): string[] | undefined => {
      let done: string[] | undefined
      if (part.length && (part.length >= PART_LINES || size + line.length + 1 > PART_CHARS)) {
        done = part
        part = []
        size = 0
      }
      part.push(line)
      size += line.length + 1
      return done
    },
    end: (): string[] => part,
  }
}

/** The parts of a text given in pieces: each `push` answers the parts it completed, `end` the rest. */
export const textPager = () => {
  const lines = numberer()
  const parts = gatherer()
  return {
    push: (text: string): string[][] => collect(lines.push(text), parts),
    end: (): string[][] => [...collect(lines.end(), parts), parts.end()],
  }
}

const collect = (numbered: string[], parts: ReturnType<typeof gatherer>): string[][] =>
  numbered.flatMap((line) => {
    const done = parts.push(line)
    return done ? [done] : []
  })

/** The parts of a file's bytes given in pieces, decoded as `decoder` does. */
export const bytesPager = () => {
  const text = decoder()
  const parts = textPager()
  return {
    push: (bytes: Uint8Array): string[][] => parts.push(text.push(bytes)),
    end: (): string[][] => [...parts.push(text.end()), ...parts.end()],
  }
}

/** The parts of a text held whole. */
export const partsOf = (text: string): string[][] => {
  const pager = textPager()
  return [...pager.push(text), ...pager.end()]
}

/** Lines of a text given in pieces, each cut to its first `keep` characters, so a line is never held longer. */
export const lineCutter = (keep: number) => {
  let line = ''
  return {
    push: (text: string): string[] => {
      const lines = text.split('\n')
      const out: string[] = []
      for (let i = 0; i < lines.length - 1; i++) {
        out.push((line + lines[i]!.slice(0, keep)).slice(0, keep))
        line = ''
      }
      if (line.length < keep) line += lines.at(-1)!.slice(0, keep - line.length)
      return out
    },
    end: (): string[] => [line],
  }
}

/** One part as the reviewer reads it: what it is, which part of how many, its lines, and the command for the next. */
export const pageText = (what: string, part: readonly string[], n: number, count: number, next: (n: number) => string): string =>
  [`${what}, part ${n} of ${count}`, ...part, n < count ? `(continued in part ${n + 1}: \`${next(n + 1)}\`)` : `(end of ${what})`].join('\n')
