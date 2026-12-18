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

/** A file's version by its bytes, as a seal names it. */
export const versionOf = (bytes: Uint8Array) => 'h' + createHash('sha256').update(bytes).digest('hex').slice(0, 12)

/** An opted-in image as a seal names it: under its report's handle and a hash of its ref, versioned by its bytes. */
export const assetSeal = (report: string, ref: string, bytes: Uint8Array) => ({
  handle: report + '~' + createHash('sha256').update(ref).digest('hex').slice(0, 8),
  version: versionOf(bytes),
  state: 'available' as const,
})
