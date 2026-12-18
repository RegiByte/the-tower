import { createHash } from 'node:crypto'
import { realpath } from 'node:fs/promises'
import path from 'node:path'
import { Lexer, Marked } from 'marked'
import { message } from './markdown.ts'

/**
 * An image a markdown report embeds, or a file a page loads, as an export finds it (a page's file refused or missing
 * for a reason of its own says it in `reason`): `available` read through the report's showing, `missing`
 * where it should be, `refused` by the tower, `remote` an address elsewhere, `outside` a path the report's showing
 * doesn't serve (above its folder, hidden, absolute, or no image).
 */
export type Asset = { ref: string; state: 'available' | 'missing' | 'refused' | 'remote' | 'outside'; size?: number; reason?: string }

const parser = new Marked()

/** The images a markdown text embeds, outside code, once each in the order they first appear; a lone `#fragment` is none. */
export const imageRefs = (text: string): string[] => {
  const found = new Set<string>()
  parser.walkTokens(parser.lexer(text), (token) => {
    if (token.type === 'image' && !token.href.startsWith('#')) found.add(token.href)
  })
  return [...found]
}

/** An image as words draw it: its alt and ref as written, and the escaped text that stood for it. */
export type Image = { alt: string; ref: string; source: string }

/** Text `message` escaped, as it reads: an image's alt and ref are read again from it. */
const unescaped = (s: string) => s.replace(/&lt;/g, '<').replace(/&#33;/g, '!')

/**
 * Words escaped as the Brief's are, each image in them, outside code, swapped for a placeholder no text holds:
 * `message` escapes every image so none loads, and each escaped one is read back as marked's image token, with the
 * text's reference definitions and a `<…>` destination, so what is listed is what is drawn.
 */
export const scanned = (text: string) => {
  const escaped = message(text.replace(/[\uE000\uE001]/g, '\uFFFD'))
  const whole = new Lexer()
  whole.lex(escaped)
  const imageAt = (src: string) => {
    const inline = new Lexer()
    inline.tokens.links = whole.tokens.links
    const [token] = inline.inlineTokens(src)
    return token?.type === 'image' ? token : undefined
  }
  const images: Image[] = []
  let out = '', i = 0
  for (let at = escaped.indexOf('&#33;['); at >= 0; at = escaped.indexOf('&#33;[', i)) {
    out += escaped.slice(i, at)
    const rest = escaped.slice(at + 5)
    const angled = rest.replace(/^(\[[^\]\n]*\]\()&lt;/, '$1<')
    const fromAngled = angled === rest ? undefined : imageAt('!' + angled)
    const token = fromAngled ?? imageAt('!' + rest)
    if (token) {
      // The token's raw starts with the `!` standing for `&#33;`, four characters shorter, and a `<` it read for `&lt;` is three.
      const end = at + 4 + token.raw.length + (fromAngled ? 3 : 0)
      out += `\uE000${images.push({ alt: unescaped(token.text), ref: unescaped(token.href), source: escaped.slice(at, end) }) - 1}\uE001`
      i = end
    } else {
      out += '&#33;['
      i = at + 6
    }
  }
  return { text: out + escaped.slice(i), images }
}

/** The images a report draws, once each by ref in the order they first appear; a lone `#fragment` is none. */
export const drawnRefs = (text: string) => [...new Set(scanned(text).images.map((i) => i.ref).filter((ref) => !ref.startsWith('#')))]

const IMAGE = /\.(png|jpe?g|gif|webp|svg)$/i
const SUPPORTED = /\.(png|jpe?g|gif|webp)$/i

/**
 * Where a report's image ref points, by the rule the tower's shown read serves a markdown page's images by: an image
 * beside or below the report, in no hidden folder. A ref that names no file in that reach is `outside`; one that
 * can't be decoded names no file, so it is `missing`.
 */
export const placeOf = (report: string, ref: string): { t: 'file'; file: string } | { t: 'remote' | 'outside' | 'missing' | 'refused' } => {
  if (/^[a-z][a-z0-9+.-]*:/i.test(ref)) return { t: 'remote' }
  if (ref.startsWith('/') || path.posix.extname(report) !== '.md') return { t: 'outside' }
  let name: string
  try {
    name = decodeURI(ref.replace(/[?#].*$/, ''))
  } catch {
    return { t: 'missing' }
  }
  const dir = path.posix.dirname(report)
  const file = path.posix.join(dir, name)
  const rel = path.posix.relative(dir, file)
  if (rel.startsWith('..') || !IMAGE.test(file) || rel.split('/').some((part) => part.startsWith('.'))) return { t: 'outside' }
  return SUPPORTED.test(file) ? { t: 'file', file } : { t: 'refused' }
}

/** The most an HTML export embeds, or a ZIP carries, in all: chosen files and a report's images together; one file holds at most `READ_BYTES_LIMIT`. */
export const EMBED_TOTAL_LIMIT = 50 * 1024 * 1024

const mb = (bytes: number) => (bytes / 1024 / 1024).toFixed(1) + ' MB'

/** Why what an export would embed is too much in all, naming the largest few; undefined when it fits. */
export const overTotal = (items: { name: string; size: number }[]) => {
  const total = items.reduce((sum, i) => sum + i.size, 0)
  if (total <= EMBED_TOTAL_LIMIT) return undefined
  const largest = items.toSorted((a, b) => b.size - a.size).slice(0, 3).map((i) => `${i.name}, ${mb(i.size)}`)
  return `The files this export would carry hold ${mb(total)}, more than the ${EMBED_TOTAL_LIMIT / 1024 / 1024} MB an export carries in all. The largest: ${largest.join('; ')}. Choose fewer files, or leave a report's images out.`
}

const startsWith = (bytes: Uint8Array, at: number, sig: number[] | string) =>
  [...(typeof sig === 'string' ? Buffer.from(sig, 'latin1') : sig)].every((b, k) => bytes[at + k] === b)

/** The image type a file's first bytes say it is, of those an export inlines; svg is none, since it can hold script. */
export const sniffed = (bytes: Uint8Array): string | undefined =>
  startsWith(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) ? 'image/png'
    : startsWith(bytes, 0, [0xff, 0xd8, 0xff]) ? 'image/jpeg'
      : startsWith(bytes, 0, 'GIF87a') || startsWith(bytes, 0, 'GIF89a') ? 'image/gif'
        : startsWith(bytes, 0, 'RIFF') && startsWith(bytes, 8, 'WEBP') ? 'image/webp'
          : startsWith(bytes, 4, 'ftyp') && (startsWith(bytes, 8, 'avif') || startsWith(bytes, 8, 'avis')) ? 'image/avif'
            : undefined

/** A file's version by its bytes, as a seal names it. */
export const versionOf = (bytes: Uint8Array) => 'h' + createHash('sha256').update(bytes).digest('hex').slice(0, 12)

/** An opted-in image as a seal names it: under its report's handle and a hash of its ref, versioned by its bytes. */
export const assetSeal = (report: string, ref: string, bytes: Uint8Array) => ({
  handle: report + '~' + createHash('sha256').update(ref).digest('hex').slice(0, 8),
  version: versionOf(bytes),
  state: 'available' as const,
})

/**
 * Whether a file a report points at may be embedded: inside the report's real folder once its links are followed, in no
 * hidden folder. The shown read refuses a link out of a report's folder only while no shown html page pulls the file in
 * too, since a page's links are followed. Undefined when it isn't there at all; false when it can't be told, a link loop
 * or a folder the tower can't enter among them.
 */
export const realInside = async (report: string, file: string): Promise<boolean | undefined> => {
  try {
    const real = await realpath(file)
    const rel = path.relative(await realpath(path.dirname(report)), real)
    return !rel.startsWith('..') && !path.isAbsolute(rel) && !rel.split(path.sep).some((part) => part.startsWith('.'))
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code
    return code === 'ENOENT' || code === 'ENOTDIR' ? undefined : false
  }
}
