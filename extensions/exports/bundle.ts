import path from 'node:path'
import { scanned, type Asset } from './assets.ts'
import type { Letter } from './messages.ts'
import type { Load } from './pages.ts'
import { plain, reportBlocks, textBody, writtenWith, type Body } from './markdown.ts'

/**
 * What a bundle carries beside its text, as paths below its root: each opted-in report's images by ref, and each chosen
 * image or other file, by the document's handle. A chosen image missing from `files` is one whose bytes aren't the
 * image its name says.
 */
export type Carried = {
  images: ReadonlyMap<string, ReadonlyMap<string, string>>
  files: ReadonlyMap<string, string>
  /** What each chosen report and page uses, as the reply lists it, and what each page's scripts load while running. */
  assets: Readonly<Record<string, Asset[]>>
  loads: Readonly<Record<string, Load[]>>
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

/** Why a page's file isn't carried, by its state; a path from the root names the address the page was shown at. */
const leftOut = (a: Asset) =>
  a.reason !== undefined ? a.reason
    : a.state === 'available' ? 'not carried: its files were left out'
    : a.state === 'missing' ? 'missing'
      : a.state === 'refused' ? 'not carried: the tower would not read it'
        : a.state === 'remote' ? 'loads online when the page is opened'
          : a.ref.startsWith('/') ? 'a path from the root of the address the page was shown at, which a file opened from disk can\'t reach'
            : 'outside the page\'s folder'

/** A page as a bundle carries it: linked from its path, what it lost listed, what it loads while running named by file and line. */
const pageBlocks = (file: string, carried: ReadonlyMap<string, string>, assets: Asset[], loads: Load[]): string[] => {
  const left = assets.filter((a) => !carried.has(a.ref))
  return [
    '[' + plain(file.slice(file.lastIndexOf('/') + 1)) + '](' + linked(file) + ')',
    '*A page, carried as its files are on disk' + (carried.size ? ', with ' + carried.size + ' file' + (carried.size === 1 ? '' : 's') + ' it loads' : '') +
      '. Open it in a browser, where it runs as any saved web page does, network included.*',
    ...(left.length ? ['What it names, not carried:', left.map((a) => '- `' + a.ref.replace(/`/g, "'") + '` · ' + leftOut(a)).join('\n')] : []),
    ...(loads.length ? ['What its scripts load while running, which no export can carry:', loads.map((l) => '- ' + l.kind + ' in ' + (l.file === 'page' ? 'the page' : '`' + l.file.replace(/`/g, "'") + '`') + ', line ' + l.line).join('\n')] : []),
  ]
}

/**
 * A document as a bundle carries it: a report's carried images drawn from their paths, the rest escaped as in Markdown
 * and listed as not included; a carried image drawn; a carried page or other file linked. Everything else as Markdown
 * writes it.
 */
const bundledBody = (carried: Carried): Body => (entry) => {
  const { document: d, text } = entry
  const file = carried.files.get(d.handle)
  if (d.kind === 'image') return file === undefined ? ['*Image not carried: its bytes are no png, jpeg, gif or webp image.*'] : ['![' + plain(d.name) + '](' + linked(file) + ')']
  if (d.kind === 'other') return ['[' + plain(d.name) + '](' + linked(file!) + ')']
  if (d.kind === 'html') return pageBlocks(file!, carried.images.get(d.handle) ?? new Map(), carried.assets[d.handle] ?? [], carried.loads[d.handle] ?? [])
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

type Paths = ReadonlyMap<string, string>

export const bundledLetter = (attachments: Paths, documents: Paths) => (m: Letter) => {
  const { text, images } = scanned(m.text)
  let body = text.replace(/\uE000(\d+)\uE001/g, (_, n) => {
    const image = images[Number(n)]
    const file = attachments.get(image.ref)
    return file ? '![' + plain(image.alt) + '](' + linked(file) + ')' : image.source
  })
  body = body.replace(/\]\((?:<([^>\n]+)>|([^()\n]+))\)/g, (source, angled, bare) => {
    const file = attachments.get(angled ?? bare)
    return file ? '](' + linked(file) + ')' : source
  })
  const shortenedPaths = new Set<string>()
  for (const { home, word } of m.documents) {
    const file = documents.get(home)
    if (!file || !word) continue
    const link = () => {
      if (word.startsWith('/')) shortenedPaths.add(word)
      return '[' + plain(home.split('/').at(-1)!) + '](' + linked(file) + ')'
    }
    body = body.replaceAll('`' + word + '`', link)
      .replaceAll(word, (match, at, source) => {
        const before = at === 0 || /[\s"'[(]/.test(source[at - 1])
        const after = /^[.,:;!?]*(?:$|[\s"')\]])/.test(source.slice(at + match.length))
        return before && after ? link() : match
      })
  }
  return { body, shortenedPaths }
}

/** The bundle's `session.md`: the Markdown export, with what `carried` holds drawn or linked from its path. */
export const bundleMarkdown = (carried: Carried) => writtenWith(bundledBody(carried), (m) => m.text)
