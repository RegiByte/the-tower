/**
 * An entry's README as a page shows it before any review: read from the source's bare repo at a commit the catalog
 * offers, never written to a copy. Which file is the README, where each address it names resolves, and the html drawn
 * from it, by the shared `readmeHtml`. Pure.
 */
import { Lexer, type Tokens } from 'marked'
import { mediaTypeOf } from '/lib/files.js'
import { readmeHtml, readmeRefs, relativeHref, type ReadmeRefs } from '/lib/markdown.js'

/** A README's name at the entry's root: `README.md` first, then `README.markdown`, then a bare `README`, in any case. */
const README_NAMES = ['readme.md', 'readme.markdown', 'readme']

/** The README among the names at an entry's root, if it has one. */
export const readmeNameIn = (names: readonly string[]): string | undefined =>
  README_NAMES.map((want) => names.find((n) => n.toLowerCase() === want)).find((n) => n !== undefined)

const ROOT = 'http://entry.invalid/root/'

/**
 * The file inside the entry an address names, relative to the README at its root: undefined for an absolute or
 * remote address, a fragment alone, a folder, or a path that leaves the entry. Its query and fragment are dropped.
 */
export const pathIn = (href: string): string | undefined => {
  if (!relativeHref(href) || !URL.canParse(href, ROOT)) return undefined
  const url = new URL(href, ROOT)
  if (url.origin !== new URL(ROOT).origin || !url.pathname.startsWith('/root/') || url.pathname.endsWith('/')) return undefined
  try {
    return decodeURIComponent(url.pathname.slice('/root/'.length))
  } catch {
    return undefined
  }
}

/** An address on the web, which a page loads from its host. */
const remote = (href: string) => URL.canParse(href) && /^https?:$/.test(new URL(href).protocol)

/** A file a README draws as an image: an image by its type, an SVG among them, which an `<img>` never runs. */
export const drawable = (rel: string) => mediaTypeOf(rel).startsWith('image/')

/**
 * A file a README may link to, opened as a page of its own: a raster image or text. An SVG or an html page would run
 * its script in a tab at the tower's address, so a link to one is its words alone.
 */
export const linkable = (rel: string) => /^(image\/(?!svg)|text\/(plain|markdown)$)/.test(mediaTypeOf(rel))

/** The files inside the entry a README names that the entry holds and may be served: those it draws and those it links. */
export type Named = { images: Set<string>; links: Set<string> }

/** Of the files a README names, those `held` (the entry's files) holds that it may draw or link: what `readme-file` serves. */
export const namedFiles = (text: string, held: ReadonlySet<string>): Named => {
  const { images, links } = readmeRefs(text)
  const inside = (hrefs: string[], may: (rel: string) => boolean) =>
    new Set(hrefs.map(pathIn).filter((p): p is string => p !== undefined && held.has(p) && may(p)))
  return { images: inside(images, drawable), links: inside(links, linkable) }
}

/** What the README read answers: its file, the words of its first heading, its html, its text and the images it names that the entry lacks. */
export type Readme = { t: 'readme'; path: string; title?: string; html: string; text: string; missing?: string[] }

/**
 * A README's html: each image `named` holds drawn from `fileUrl`, a remote image loaded when `remoteImages`, else a
 * link to it, any other image as its words; each link `named` holds to `fileUrl`, a web or mail address as written,
 * any other as its words.
 */
export const readmeOf = (path: string, text: string, named: Named, fileUrl: (rel: string) => string, remoteImages: boolean): Readme => {
  const held = (href: string, files: ReadonlySet<string>) => {
    const rel = pathIn(href)
    return rel !== undefined && files.has(rel) ? rel : undefined
  }
  const refs: ReadmeRefs = {
    image: (href) => {
      const rel = held(href, named.images)
      if (rel !== undefined) return { src: fileUrl(rel) }
      if (remote(href)) return remoteImages ? { src: href } : { href }
      return undefined
    },
    link: (href) => {
      const rel = held(href, named.links)
      if (rel !== undefined) return fileUrl(rel)
      return remote(href) || (URL.canParse(href) && new URL(href).protocol === 'mailto:') ? href : undefined
    },
  }
  const missing = [...new Set(readmeRefs(text).images.map(pathIn).filter((p): p is string => p !== undefined && !named.images.has(p)))]
  const title = (new Lexer().lex(text).find((t) => t.type === 'heading') as Tokens.Heading | undefined)?.text
  return { t: 'readme', path, ...(title && { title }), html: readmeHtml(text, refs), text, ...(missing.length && { missing }) }
}
