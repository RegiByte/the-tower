/**
 * An entry's README as a page shows it before any review: read from the source's bare repo at a commit the catalog
 * offers, never written to a copy. Which file is the README, where each address it names resolves, and the html drawn
 * from it, by the shared `readmeHtml`. Pure.
 */
import { Lexer, type Tokens } from 'marked'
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

/** Every file inside the entry a README names, images and links alike: what `readme-file` serves of it. */
export const namedFiles = (text: string): Set<string> => {
  const { images, links } = readmeRefs(text)
  return new Set([...images, ...links].map(pathIn).filter((p): p is string => p !== undefined))
}

/** What the README read answers: its file, the words of its first heading, its html, its text and the images it names that the entry lacks. */
export type Readme = { t: 'readme'; path: string; title?: string; html: string; text: string; missing?: string[] }

/**
 * A README's html: each image the entry holds drawn from `fileUrl`, a remote image loaded when `remoteImages`, else a
 * link to it, any other image as its words; each link to a file the entry holds to `fileUrl`, a web or mail address as
 * written, any other as its words. `files` are the paths the entry holds of those the README names.
 */
export const readmeOf = (path: string, text: string, files: ReadonlySet<string>, fileUrl: (rel: string) => string, remoteImages: boolean): Readme => {
  const held = (href: string) => {
    const rel = pathIn(href)
    return rel !== undefined && files.has(rel) ? rel : undefined
  }
  const refs: ReadmeRefs = {
    image: (href) => {
      const rel = held(href)
      if (rel !== undefined) return { src: fileUrl(rel) }
      if (remote(href)) return remoteImages ? { src: href } : { href }
      return undefined
    },
    link: (href) => {
      const rel = held(href)
      if (rel !== undefined) return fileUrl(rel)
      return remote(href) || (URL.canParse(href) && new URL(href).protocol === 'mailto:') ? href : undefined
    },
  }
  const missing = [...new Set(readmeRefs(text).images.map(pathIn).filter((p): p is string => p !== undefined && !files.has(p)))]
  const title = (new Lexer().lex(text).find((t) => t.type === 'heading') as Tokens.Heading | undefined)?.text
  return { t: 'readme', path, ...(title && { title }), html: readmeHtml(text, refs), text, ...(missing.length && { missing }) }
}
