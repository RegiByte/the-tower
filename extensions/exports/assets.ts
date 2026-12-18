import { createHash } from 'node:crypto'
import path from 'node:path'
import { Marked } from 'marked'

/**
 * An image a markdown report embeds, as an export finds it: `available` read through the report's showing, `missing`
 * where it should be, `refused` by the tower, `remote` an address elsewhere, `outside` a path the report's showing
 * doesn't serve (above its folder, hidden, absolute, or no image).
 */
export type Asset = { ref: string; state: 'available' | 'missing' | 'refused' | 'remote' | 'outside'; size?: number }

const parser = new Marked()

/** The images a markdown text embeds, outside code, once each in the order they first appear; a lone `#fragment` is none. */
export const imageRefs = (text: string): string[] => {
  const found = new Set<string>()
  parser.walkTokens(parser.lexer(text), (token) => {
    if (token.type === 'image' && !token.href.startsWith('#')) found.add(token.href)
  })
  return [...found]
}

const IMAGE = /\.(png|jpe?g|gif|webp|svg)$/i

/**
 * Where a report's image ref points, by the rule the tower's shown read serves a markdown page's images by: an image
 * beside or below the report, in no hidden folder. A ref that names no file in that reach is `outside`; one that
 * can't be decoded names no file, so it is `missing`.
 */
export const placeOf = (report: string, ref: string): { t: 'file'; file: string } | { t: 'remote' | 'outside' | 'missing' } => {
  if (/^[a-z][a-z0-9+.-]*:/i.test(ref)) return { t: 'remote' }
  if (ref.startsWith('/')) return { t: 'outside' }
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
  return { t: 'file', file }
}

/** The most an HTML export embeds in all, chosen images and a report's images together; one file holds at most `READ_BYTES_LIMIT`. */
export const EMBED_TOTAL_LIMIT = 50 * 1024 * 1024

const mb = (bytes: number) => (bytes / 1024 / 1024).toFixed(1) + ' MB'

/** Why what an export would embed is too much in all, naming the largest few; undefined when it fits. */
export const overTotal = (items: { name: string; size: number }[]) => {
  const total = items.reduce((sum, i) => sum + i.size, 0)
  if (total <= EMBED_TOTAL_LIMIT) return undefined
  const largest = items.toSorted((a, b) => b.size - a.size).slice(0, 3).map((i) => `${i.name}, ${mb(i.size)}`)
  return `The images this export would embed hold ${mb(total)}, more than the ${EMBED_TOTAL_LIMIT / 1024 / 1024} MB an HTML export embeds in all. The largest: ${largest.join('; ')}. Choose fewer images, or leave a report's images out.`
}

/** A file's version by its bytes, as a seal names it. */
export const versionOf = (bytes: Uint8Array) => 'h' + createHash('sha256').update(bytes).digest('hex').slice(0, 12)

/** An opted-in image as a seal names it: under its report's handle and a hash of its ref, versioned by its bytes. */
export const assetSeal = (report: string, ref: string, bytes: Uint8Array) => ({
  handle: report + '~' + createHash('sha256').update(ref).digest('hex').slice(0, 8),
  version: versionOf(bytes),
  state: 'available' as const,
})
