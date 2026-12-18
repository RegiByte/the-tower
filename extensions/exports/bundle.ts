import path from 'node:path'
import { scanned } from './assets.ts'
import { plain, reportBlocks, textBody, writtenWith, type Body } from './markdown.ts'

/**
 * What a bundle carries beside its text, as paths below its root: each opted-in report's images by ref, and each chosen
 * image or other file, by the document's handle. A chosen image missing from `files` is one whose bytes aren't the
 * image its name says.
 */
export type Carried = {
  images: ReadonlyMap<string, ReadonlyMap<string, string>>
  files: ReadonlyMap<string, string>
}

/**
 * Where a carried file sits below a bundle's root: in its document's folder, named by the handle the export gives the
 * document, at `file`, a report's image by its path below the report. Two files of one name stay apart by their handle
 * or their folders, and no name a folder above the report holds is written.
 */
export const carriedPath = (handle: string, file: string) => `assets/${handle}/${file}`

/** A report's image's path below the report, as the bundle keeps it. */
export const belowReport = (report: string, file: string) => path.posix.relative(path.posix.dirname(report), file)

/** A path as a Markdown link's destination: each segment percent-encoded, parentheses too, so every renderer reads it whole. */
const linked = (file: string) => file.split('/').map((part) => encodeURIComponent(part).replace(/\(/g, '%28').replace(/\)/g, '%29')).join('/')

/**
 * A document as a bundle carries it: a report's carried images drawn from their paths, the rest escaped as in Markdown
 * and listed as not included; a carried image drawn; a carried file linked. Everything else as Markdown writes it.
 */
const bundledBody = (carried: Carried): Body => (entry) => {
  const { document: d, text } = entry
  const file = carried.files.get(d.handle)
  if (d.kind === 'image') return file === undefined ? ['*Image not carried: its bytes are no png, jpeg, gif or webp image.*'] : ['![' + plain(d.name) + '](' + linked(file) + ')']
  if (d.kind === 'other') return ['[' + plain(d.name) + '](' + linked(file!) + ')']
  if (d.kind !== 'markdown') return textBody(entry)
  const paths = carried.images.get(d.handle) ?? new Map<string, string>()
  const { text: escaped, images } = scanned(text!)
  const drawn = escaped.replace(/\uE000(\d+)\uE001/g, (_, n) => {
    const image = images[Number(n)]
    const at = paths.get(image.ref)
    return at === undefined ? image.source : '![' + plain(image.alt) + '](' + linked(at) + ')'
  })
  return reportBlocks((d.dependencies ?? []).filter((ref) => !paths.has(ref)), drawn)
}

/** The bundle's `session.md`: the Markdown export, with what `carried` holds drawn or linked from its path. */
export const bundleMarkdown = (carried: Carried) => writtenWith(bundledBody(carried))
