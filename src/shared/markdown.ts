/**
 * Markdown as html, two ways. `markdownHtml` is for words nobody vetted (Claude's answers, prompts, what workers
 * write): raw HTML shows as text, links go only where `safeHref` lets them, images come only from the tower, and an
 * inline reference, a `tower:` link (`subject-keys.ts`), is its words in a span carrying its key, `data-subject-ref`,
 * which a reader that knows the key draws as a link (`linkSubjects`) and any other shows as words. Its html
 * is safe in any element, drawn inside an element of class `md` (`markdownCss`). Each fence in it is a
 * `<figure class="code">`, its syntax marked, with a button a renderer wires to copy the code:
 *
 *   data-copy-code    copy the fence's code as written (`fenceText`)
 *
 * `markdownMentions` draws a message's words the same way, each mention as its caller says (`mentions.ts`).
 *
 * `documentHtml` is for a file a worker showed or a shelf keeps: raw HTML stays, its own links and scripts included,
 * so its html belongs in a frame without scripts; only its markdown links obey `safeHref`. `sectionsOf` splits a
 * document into its sections and `sectionsHtml` draws each one, both from one split, so every renderer splits a
 * document the same way.
 */
import { Marked, Renderer, type MarkedExtension, type Token, type Tokens, type TokensList } from 'marked'
import { esc } from './format.ts'
import { fenceLang, highlightCss, highlightLines } from './highlight.ts'
import { mentionExtension, type MentionToken } from './mentions.ts'
import { keepNewest } from './newest.ts'
import { sourceMark, type SourceLines } from './source-lines.ts'
import { keyOfHref } from './subject-keys.ts'

/** Where a relative URL is resolved for checking: a path of the tower's, whatever origin the tower answers at. */
const TOWER = 'http://tower.invalid/'
const LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:'])

/** Whether a link may be followed: an http(s) or mailto address, or a path relative to where it is read. */
export const safeHref = (href: string) => URL.canParse(href, TOWER) && LINK_PROTOCOLS.has(new URL(href, TOWER).protocol)

/** Whether an image is the tower's own: a path, read from the tower; an address elsewhere would be fetched from there. */
const towerImage = (href: string) => URL.canParse(href, TOWER) && new URL(href, TOWER).origin === new URL(TOWER).origin

/** Whether a link or an image names a path relative to the document it is in: no scheme, no leading slash, no lone `#fragment`. @since 1.120 */
export const relativeHref = (href: string) => !/^([a-z][a-z\d+.-]*:|\/|#)/i.test(href)

/** Where a markdown page served at `url` reads a relative image from, a path of the tower's; none for an absolute or remote one. */
export const imagePath = (href: string, url: string) => (relativeHref(href) ? new URL(href, new URL(url, TOWER)).pathname : undefined)

const titled = (title: string | null | undefined) => (title ? ` title="${esc(title)}"` : '')

/**
 * A link as written, or its words alone when `safeHref` refuses it. The href is escaped as checked, so an entity can't
 * turn into a scheme. `attrs` are the anchor's others.
 */
const linkHtml = ({ href, title }: Tokens.Link | Tokens.Image, inner: string, attrs: string) =>
  safeHref(href) ? `<a href="${esc(href)}"${titled(title)}${attrs}>${inner}</a>` : inner

/** Words drawn inside a page open their links in a tab of their own. */
const AWAY = ' target="_blank" rel="noopener noreferrer"'

/** An image loads as it nears the view and decodes off the main thread: a long document or conversation holds many. */
const LAZY = ' loading="lazy" decoding="async"'

const imageHtml = ({ href, title, text }: Tokens.Image) => `<img src="${esc(href)}"${LAZY} alt="${esc(text)}"${titled(title)}>`

const fenceHtml = ({ text, lang }: Tokens.Code) =>
  `<figure class="code"><button type="button" data-copy-code aria-label="copy the code">copy</button><pre><code>${highlightLines(text.split('\n'), fenceLang(lang)).join('\n')}</code></pre></figure>\n`

/** Marked's own drawing, for what a renderer here wraps. */
const plainly = new Renderer()

/** A table in a box of its own that scrolls sideways when the table is wider than the text, the table itself left a table. */
function tableHtml(this: Renderer, token: Tokens.Table) {
  return `<div class="table-scroll">${plainly.table.call(this, token)}</div>\n`
}

const wordsOptions: MarkedExtension = {
  breaks: true,
  renderer: {
    table: tableHtml,
    html: ({ text, block }) => (block ? `<p>${esc(text.trim())}</p>\n` : esc(text)),
    // After a raw `<code>`, `<kbd>`, `<pre>` or `<script>`, marked calls every text that follows escaped and would write it as it is.
    text(token) {
      return plainly.text.call(this, 'escaped' in token ? { ...token, escaped: false } : token)
    },
    code: fenceHtml,
    link(token) {
      const inner = this.parser.parseInline(token.tokens)
      const key = keyOfHref(token.href)
      return key === undefined ? linkHtml(token, inner, AWAY) : `<span data-subject-ref="${esc(key)}">${inner}</span>`
    },
    image(token) {
      return towerImage(token.href) ? imageHtml(token) : linkHtml(token, esc(token.text || token.href), AWAY)
    },
  },
}

const words = new Marked(wordsOptions)

/** A mention as `markdownMentions` draws it: the html its caller chose, set on the token before it is drawn. */
type DrawnMention = MentionToken & { html: string }

const messages = new Marked(wordsOptions, {
  extensions: [{ ...mentionExtension, renderer: (token) => (token as DrawnMention).html }],
})

const documents = new Marked({
  renderer: {
    table: tableHtml,
    link(token) {
      return linkHtml(token, this.parser.parseInline(token.tokens), '')
    },
    image: imageHtml,
  },
})

/** Words nobody vetted as html safe in any element: raw HTML escaped, links `safeHref` opening a tab of their own, remote images as links to them. */
export const markdownHtml = (text: string) => words.parse(text, { async: false })

/**
 * Where a README's images and links go, as its caller resolves each `href` as written: an image drawn from `src`, or
 * shown as a link to `href` (a remote image the user keeps unloaded), or as its words alone (`undefined`, such as a
 * file it names that isn't there); a link followed at the address returned, or its words alone. @since 2.148
 */
export type ReadmeRefs = {
  image: (href: string) => { src: string } | { href: string } | undefined
  link: (href: string) => string | undefined
}

/** The raw HTML a README may use, each tag with the attributes it keeps: the common layout of a README on a forge. */
const README_TAGS: Record<string, readonly string[]> = {
  p: ['align'], div: ['align'], h1: ['align'], h2: ['align'], h3: ['align'], h4: ['align'], h5: ['align'], h6: ['align'],
  img: ['src', 'alt', 'title', 'width', 'height', 'align'], a: ['href', 'title'], picture: [], source: ['srcset', 'media'],
  br: [], hr: [], b: [], strong: [], i: [], em: [], code: [], kbd: [], sub: [], sup: [], details: ['open'], summary: [],
}

const ALIGNS = new Set(['left', 'center', 'right'])
const SIZE = /^\d{1,4}%?$/

/** An attribute's value as the browser reads it: the entities a README uses decoded, so it is checked as it would act. */
const decoded = (v: string) =>
  v.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[e.toLowerCase()]!,
  )

/**
 * A tag or a comment. An attribute's name holds no `<`, so a run of `<` that never closes a tag fails at the next `<`:
 * a scan is linear in the text, never quadratic, whatever a README holds.
 */
const TAG = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z\d]*)((?:\s+[^\s"'<>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*\/?>/g
const ATTR = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g

/** The kept tags that hold no content, so none is ever left open. */
const VOID = new Set(['img', 'br', 'hr', 'source'])

/** Text between tags: `<` and `>` escaped, and a `&` unless it starts an entity, which is safe as it is. */
const textOf = (t: string) => t.replace(/&(?![a-z][a-z\d]*;|#\d+;|#x[\da-f]+;)/gi, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** One allowed tag's attributes, each kept only as its tag allows and as the caller resolves an address. */
const attrsOf = (tag: string, raw: string, refs: ReadmeRefs): string | undefined => {
  const kept: string[] = []
  for (const [, name, ...vs] of raw.matchAll(ATTR)) {
    const key = name!.toLowerCase()
    if (!README_TAGS[tag]!.includes(key)) continue
    const value = decoded(vs.find((v) => v !== undefined) ?? '')
    if (key === 'align' && !ALIGNS.has(value.toLowerCase())) continue
    if ((key === 'width' || key === 'height') && !SIZE.test(value)) continue
    if (key === 'src' || key === 'srcset') {
      const image = refs.image(key === 'srcset' ? value.trim().split(/\s+/)[0]! : value)
      if (!image || !('src' in image)) return undefined
      kept.push(`${key}="${esc(image.src)}"`)
      continue
    }
    if (key === 'href') {
      const href = refs.link(value)
      if (href) kept.push(`href="${esc(href)}"${AWAY}`)
      continue
    }
    kept.push(key === 'open' ? 'open' : `${key}="${esc(value)}"`)
  }
  return kept.length ? ` ${kept.join(' ')}` : ''
}

/**
 * A README's raw HTML made safe: a tag of `README_TAGS` kept with the attributes it allows, an image or a source the
 * caller won't draw dropped, a comment dropped, every other tag shown as its text, and the text between them escaped.
 * `open` holds the kept tags left open across the README's pieces of raw HTML: a closing tag closes the newest of its
 * name and any opened after it, and one that closes nothing is dropped.
 */
const readmeTagsHtml = (html: string, refs: ReadmeRefs, open: string[]): string => {
  let out = ''
  let last = 0
  for (const m of html.matchAll(TAG)) {
    out += textOf(html.slice(last, m.index))
    last = m.index + m[0].length
    if (m[0].startsWith('<!--')) continue
    const [, close, name, raw] = m
    const tag = name!.toLowerCase()
    if (!(tag in README_TAGS)) {
      out += textOf(m[0])
      continue
    }
    if (close) {
      const at = open.lastIndexOf(tag)
      if (at >= 0) out += open.splice(at).reverse().map((t) => `</${t}>`).join('')
      continue
    }
    const attrs = attrsOf(tag, raw!, refs)
    if (attrs === undefined) continue
    out += `<${tag}${attrs}${tag === 'img' ? LAZY : ''}>`
    if (!VOID.has(tag)) open.push(tag)
  }
  return out + textOf(html.slice(last))
}

/** Every address a README's raw HTML names, as written: each image's `src`, the first of a source's `srcset`, each link's `href`. */
const readmeTagRefs = (html: string): { images: string[]; links: string[] } => {
  const images: string[] = []
  const links: string[] = []
  for (const m of html.matchAll(TAG)) {
    const tag = m[2]?.toLowerCase()
    if (m[1] || (tag !== 'img' && tag !== 'source' && tag !== 'a')) continue
    for (const [, name, ...vs] of m[3]!.matchAll(ATTR)) {
      const key = name!.toLowerCase()
      const value = decoded(vs.find((v) => v !== undefined) ?? '')
      if ((tag === 'img' && key === 'src') || (tag === 'source' && key === 'srcset')) images.push(value.trim().split(/\s+/)[0]!)
      if (tag === 'a' && key === 'href') links.push(value)
    }
  }
  return { images, links }
}

/** Marked as a README is drawn: soft breaks as whitespace, its raw HTML through `readmeTagsHtml`, its addresses through `refs`. */
const readmeMarked = (refs: ReadmeRefs, open: string[]) =>
  new Marked({
    renderer: {
      ...wordsOptions.renderer,
      html: ({ text }) => readmeTagsHtml(text, refs, open),
      link(token) {
        const href = refs.link(token.href)
        const inner = this.parser.parseInline(token.tokens)
        return href ? `<a href="${esc(href)}"${titled(token.title)}${AWAY}>${inner}</a>` : inner
      },
      image(token) {
        const image = refs.image(token.href)
        if (!image) return esc(token.text || token.href)
        if ('href' in image) return `<a href="${esc(image.href)}"${AWAY}>${esc(token.text || token.href)}</a>`
        return `<img src="${esc(image.src)}"${LAZY} alt="${esc(token.text)}"${titled(token.title)}>`
      },
    },
  })

/**
 * An unvetted README as HTML safe in any element of class `md`, with soft breaks flowing as spaces and explicit
 * hard breaks preserved. Every tag left open is closed at the end, so the HTML is safe beside other HTML.
 * A short list of raw HTML a README on a forge opens with (`p` and headings by `align`, `img`,
 * `a`, `picture`, `br`, `b`, `kbd`, `details` and `summary`, `sub` and `sup`) is kept with only the attributes each
 * allows; every other tag shows as text, so no script, style, frame or event attribute runs. Each image and link goes
 * where `refs` resolves it. @since 2.148
 */
export const readmeHtml = (text: string, refs: ReadmeRefs): string => {
  const open: string[] = []
  const html = readmeMarked(refs, open).parse(text, { async: false })
  return html + open.reverse().map((t) => `</${t}>`).join('')
}

/**
 * Every address a README names, as written, in the order it names them: its images (markdown and raw HTML) and its
 * links, as `readmeHtml` hands them to its `refs`. @since 2.148
 */
export function readmeRefs(text: string): { images: string[]; links: string[] } {
  const images: string[] = []
  const links: string[] = []
  const lexer = new Marked()
  lexer.walkTokens(lexer.lexer(text), (t) => {
    if (t.type === 'image') images.push((t as Tokens.Image).href)
    else if (t.type === 'link') links.push((t as Tokens.Link).href)
    else if (t.type === 'html') {
      const found = readmeTagRefs((t as Tokens.HTML).text)
      images.push(...found.images)
      links.push(...found.links)
    }
  })
  return { images, links }
}

/**
 * A message's words as `markdownHtml` draws them, each mention as `mention` draws it: an `@` starting a word outside
 * code and links and naming a callsign, `user` or a worker key, which messaging reads as an address. `mention` gets the word named
 * (`HERMES-43` for `@HERMES-43`) and the mention as written (`raw`), and the html it returns is put in as it is. @since 2.117
 */
export const markdownMentions = (text: string, mention: (word: string, raw: string) => string): string => messages.parser(mentionTokens(text, mention))

/** Tokens drawn as something other than words a reader links in: code, a fence, a link, an image, a mention, a break. */
const UNPROSE = new Set(['code', 'codespan', 'link', 'image', 'mention', 'br'])

/**
 * A message's prose as `markdownMentions` draws it: each run of words a reader sees as one text, outside code spans,
 * fences, links and mentions, each formatted span (`**m412**`) and each table cell a run of its own. What a reader links
 * in the words (`m412`, `#releases`) is read from these runs, the page's drawing and the tower's reads alike, so the two
 * agree. @since 2.%NEXT:tower%
 */
export const proseOf = (text: string): string[] => {
  const runs: string[] = []
  let run = ''
  const end = () => {
    if (run) runs.push(run)
    run = ''
  }
  const walk = (tokens: readonly Token[]) => {
    for (const t of tokens) {
      if (t.type === 'text' || t.type === 'escape' || (t.type === 'html' && !(t as Tokens.HTML).block)) {
        const inner = (t as Tokens.Text).tokens
        if (inner?.length) walk(inner)
        else run += (t as Tokens.Text).text
        continue
      }
      end()
      if (UNPROSE.has(t.type)) continue
      if (t.type === 'html') run = (t as Tokens.HTML).text.trim()
      else if (t.type === 'table') for (const cell of [...(t as Tokens.Table).header, ...(t as Tokens.Table).rows.flat()]) (walk(cell.tokens), end())
      else if (t.type === 'list') for (const item of (t as Tokens.List).items) (walk(item.tokens), end())
      else if ('tokens' in t && t.tokens) walk(t.tokens)
      end()
    }
  }
  walk(messages.lexer(text))
  end()
  return runs
}

/** A message's words lexed, each mention's html as `mention` draws it set on its token. */
const mentionTokens = (text: string, mention: (word: string, raw: string) => string): TokensList => {
  const tokens = messages.lexer(text)
  messages.walkTokens(tokens, (token) => {
    if (token.type === 'mention') (token as DrawnMention).html = mention((token as MentionToken).word, token.raw)
  })
  return tokens
}

/**
 * A message's words as `markdownMentions` draws them, each top-level block after a mark naming the source lines it
 * was written on, as `markdownLined` marks them. @since 2.190
 */
export const markdownMentionsLined = (text: string, mention: (word: string, raw: string) => string): string => linedHtml(messages, mentionTokens(text, mention))

/** How many texts' markdown a page keeps drawn: a brief at work is drawn on every event, its words mostly the same. */
const MARKDOWN_KEPT = 500
const markdowns = new Map<string, string>()

/** A text as `markdownHtml` draws it, a pure function of the text, kept for the texts this page drew most lately. @since 2.22 */
export function markdownKept(text: string) {
  return keepNewest(markdowns, text, markdowns.get(text) ?? markdownHtml(text), MARKDOWN_KEPT)
}

const lineds = new Map<string, string>()

/**
 * A text as `markdownKept` draws it, each top-level block after a mark naming the source lines it was written on, so
 * the lines of what is picked in it can be read back (`sourceLinesIn`, `/lib/view.js`). What a mark is otherwise is
 * unspecified and may change in any version. Kept as `markdownKept` keeps its texts. @since 2.190
 */
export function markdownLined(text: string) {
  return keepNewest(lineds, text, lineds.get(text) ?? linedHtml(words, words.lexer(text)), MARKDOWN_KEPT)
}

/**
 * A block of markdown as plain words, for a renderer that sets the text itself (on a canvas): a heading by its depth, a
 * paragraph with the images it holds by `href` as written, a quote, a code block as written, a list's items, its `start`
 * as the list says it. The words are the text a reader sees: emphasis and code marks and escapes dropped, a link by its
 * words, a task's box as ☐ or ☑ before its words, images and raw HTML left out, entities as written. Blocks of other kinds (rules, tables, raw HTML) are left out.
 */
export type MarkdownBlock =
  | { t: 'heading'; depth: number; text: string }
  | { t: 'paragraph'; text: string; images: string[] }
  | { t: 'quote'; text: string }
  | { t: 'code'; text: string }
  | { t: 'list'; ordered: boolean; start: number; items: string[] }

const plainLexer = new Marked()

/** Tokens whose children are blocks, a line apart; any other's children are inline, run together. */
const BLOCKS_WITHIN = new Set(['blockquote', 'list_item'])

/** A token's words as a reader sees them, from its tokens: a nested list's items included, images and raw HTML left out. */
const plainOf = (t: Token): string => {
  if (t.type === 'image' || t.type === 'html' || t.type === 'space' || t.type === 'def') return ''
  if (t.type === 'br') return '\n'
  if (t.type === 'checkbox') return (t as Tokens.Checkbox).checked ? '☑ ' : '☐ '
  if (t.type === 'list') return (t as Tokens.List).items.map(plainOf).join('\n')
  if ('tokens' in t && t.tokens) {
    const tokens = t.tokens
    const apart = BLOCKS_WITHIN.has(t.type) ? '\n' : ''
    return tokens.map((c, i) => (i && tokens[i - 1].type !== 'checkbox' ? apart : '') + plainOf(c)).join('')
  }
  return 'text' in t ? String(t.text) : ''
}

/** `text`'s blocks in reading order, as `MarkdownBlock` says them. @since 2.188 */
export const markdownBlocks = (text: string): MarkdownBlock[] =>
  plainLexer.lexer(text).flatMap((t): MarkdownBlock[] => {
    if (t.type === 'heading') return [{ t: 'heading', depth: (t as Tokens.Heading).depth, text: plainOf(t) }]
    if (t.type === 'paragraph' || t.type === 'text') {
      const images = ('tokens' in t ? (t.tokens ?? []) : []).flatMap((i) => (i.type === 'image' ? [(i as Tokens.Image).href] : []))
      return [{ t: 'paragraph', text: plainOf(t), images }]
    }
    if (t.type === 'blockquote') return [{ t: 'quote', text: plainOf(t) }]
    if (t.type === 'code') return [{ t: 'code', text: (t as Tokens.Code).text }]
    if (t.type === 'list') {
      const list = t as Tokens.List
      return [{ t: 'list', ordered: list.ordered, start: list.start === '' ? 1 : Number(list.start), items: list.items.map(plainOf) }]
    }
    return []
  })

/** A markdown file served at `url` as html for a frame without scripts: raw HTML kept as written, markdown links `safeHref`, relative images read beside it. */
export function documentHtml(text: string, url: string) {
  const tokens = documents.lexer(text)
  documents.walkTokens(tokens, (t) => void (t.type === 'image' && (t.href = imagePath(t.href, url) ?? t.href)))
  return documents.parser(tokens)
}

/**
 * One section of a document: `n`, its place (0 the text before the first heading it is split at); `heading`, that
 * heading's words as plain text, none for section 0; `title`, section 0's alone, the words of the heading it opens with
 * when it opens with one (a document's title, above the headings it is split at); `body`, its markdown as written.
 * @since 1.118, `title` @since 2.60
 */
export type Section = { n: number; heading?: string; title?: string; body: string }

/** A heading's words as plain text: its inline marks dropped. */
const plain = (tokens: Token[] | undefined): string =>
  (tokens ?? []).map((t) => ('tokens' in t && t.tokens?.length ? plain(t.tokens) : 'text' in t ? (t.text as string) : '')).join('')

/** The level of heading a document is split at: the shallowest that occurs more than once, `Infinity` when none does. */
const splitDepth = (lexed: TokensList) => {
  const counts = new Map<number, number>()
  for (const t of lexed) if (t.type === 'heading') counts.set((t as Tokens.Heading).depth, (counts.get((t as Tokens.Heading).depth) ?? 0) + 1)
  return Math.min(...[...counts].filter(([, n]) => n > 1).map(([d]) => d))
}

/**
 * A document's top-level tokens, lexed once, split before each heading of the shallowest level that occurs more than
 * once: a document under one `#` title splits at its `##`s. The first chunk is section 0, left out when it holds
 * nothing but blank lines; a document with no level repeated is one section.
 */
const split = (lexed: TokensList): { n: number; heading?: Tokens.Heading; tokens: Token[] }[] => {
  const depth = splitDepth(lexed)
  const chunks: { n: number; heading?: Tokens.Heading; tokens: Token[] }[] = [{ n: 0, tokens: [] }]
  for (const t of lexed) {
    if (t.type === 'heading' && (t as Tokens.Heading).depth === depth) chunks.push({ n: chunks.length, heading: t as Tokens.Heading, tokens: [] })
    chunks.at(-1)!.tokens.push(t)
  }
  return chunks[0].tokens.every((t) => t.type === 'space' || t.type === 'def') && chunks.length > 1 ? chunks.slice(1) : chunks
}

/** A document's sections, as `split` cuts it: each one's place, heading and markdown. @since 1.118 */
export const sectionsOf = (text: string): Section[] => split(documents.lexer(text)).map(sectionOf)

/** A chunk `split` cut as a section. */
const sectionOf = ({ n, heading, tokens }: ReturnType<typeof split>[number]): Section => {
  const opening = heading ? undefined : tokens.find((t) => !UNDRAWN.has(t.type))
  return {
    n,
    ...(heading && { heading: plain(heading.tokens) }),
    ...(opening?.type === 'heading' && { title: plain((opening as Tokens.Heading).tokens) }),
    body: tokens.map((t) => t.raw).join(''),
  }
}

/**
 * A heading below the level a document is split at, with what it heads: `heading`, its words as plain text; `depth`,
 * its level; `section`, the `n` of the section it is in; `from` and `to`, the source lines it runs over, from its
 * heading to the last block before the next heading at its level or shallower, or its section's end; `body`, its
 * markdown as written. A sub-section holds the sub-sections under it. @since 2.73
 */
export type Subsection = { heading: string; depth: number; section: number; from: number; to: number; body: string }

/**
 * A document's sub-sections, by the parse that cuts its sections, in source order: one for each top-level heading
 * deeper than the level it is split at, but the one section 0 opens with, which titles it and is its part already. A
 * document with no level repeated, one section, has none.
 * @since 2.73
 */
export function subsectionsOf(text: string): Subsection[] {
  const lexed = documents.lexer(text)
  const depth = splitDepth(lexed)
  const lines = linesOf(lexed)
  return split(lexed).flatMap(({ n, tokens }) => {
    const opening = n === 0 ? tokens.find((t) => !UNDRAWN.has(t.type)) : undefined
    return tokens.flatMap((t, at) => {
      if (t.type !== 'heading' || (t as Tokens.Heading).depth <= depth || t === opening) return []
      const own = (t as Tokens.Heading).depth
      const end = tokens.findIndex((u, i) => i > at && u.type === 'heading' && (u as Tokens.Heading).depth <= own)
      const run = tokens.slice(at, end < 0 ? undefined : end)
      const drawn = run.filter((u) => !UNDRAWN.has(u.type))
      return [{ heading: plain((t as Tokens.Heading).tokens), depth: own, section: n, from: lines.get(t)!.from, to: lines.get(drawn.at(-1)!)!.to, body: run.map((u) => u.raw).join('') }]
    })
  })
}

/**
 * One entry of a document's contents: `section`, the place in `sectionsOf` of the section it is in; `label`, what it
 * reads; `sub`, whether it is a heading one level below the one the document is split at, rather than its section's
 * own; `line`, the source line a sub-heading is written on, which `sectionsHtml` names before its html.
 */
export type ContentsEntry = { section: number; label: string; sub: boolean; line: number }

/**
 * A document's contents, by the parse that cuts its sections: each section as its gutter row reads it
 * (`sectionLabels`), followed by its top-level headings one level below the one it is split at, in source order.
 */
export function contentsOf(text: string): ContentsEntry[] {
  const lexed = documents.lexer(text)
  const depth = splitDepth(lexed)
  const lines = linesOf(lexed)
  const chunks = split(lexed)
  const labels = sectionLabels(chunks.map(sectionOf))
  return chunks.flatMap(({ tokens }, section) => [
    { section, label: labels[section], sub: false, line: lines.get(tokens[0])!.from },
    ...tokens
      .filter((t): t is Tokens.Heading => t.type === 'heading' && (t as Tokens.Heading).depth === depth + 1)
      .map((h) => ({ section, label: plain(h.tokens), sub: true, line: lines.get(h)!.from })),
  ])
}

/** The fewest entries a document has contents for. */
const CONTENTS_MIN = 3

/** A document's contents as a reader is offered them: `contentsOf`'s entries when there are enough to navigate, else none. */
export const contentsShown = (text: string): ContentsEntry[] => {
  const entries = contentsOf(text)
  return entries.length >= CONTENTS_MIN ? entries : []
}

/** The source lines of each of a document's top-level tokens, in order: a token begins where the ones before it end. */
const linesOf = (lexed: TokensList): Map<Token, SourceLines> => {
  const lines = new Map<Token, SourceLines>()
  let line = 1
  for (const t of lexed) {
    const written = t.raw.replace(/\n+$/, '')
    lines.set(t, { from: line, to: line + (written.match(/\n/g)?.length ?? 0) })
    line += t.raw.match(/\n/g)?.length ?? 0
  }
  return lines
}

/** Tokens that draw nothing: no mark goes before them. */
const UNDRAWN = new Set(['space', 'def'])

/** `tokens`, lexed by `m`, drawn a top-level block at a time, each after the mark naming its source lines (`sourceMark`). */
const linedHtml = (m: Marked, tokens: TokensList): string => {
  const lines = linesOf(tokens)
  return tokens.map((t) => (UNDRAWN.has(t.type) ? '' : sourceMark(lines.get(t)!)) + m.parser(Object.assign([t], { links: tokens.links }))).join('')
}

/**
 * Each section of a markdown file served at `url` as html for a frame without scripts, as `documentHtml` draws the
 * whole, in `sectionsOf`'s order. Every section reads the document's link definitions, so a reference link resolves
 * wherever its definition is. An HTML block left open across a section's end is closed there. Each section's html is
 * what draws it: anything else it holds is unspecified and may change in any version, so don't parse it. @since 1.118
 */
export function sectionsHtml(text: string, url: string): string[] {
  const lexed = documents.lexer(text)
  documents.walkTokens(lexed, (t) => void (t.type === 'image' && (t.href = imagePath(t.href, url) ?? t.href)))
  // Each top-level block's html follows a comment naming the source lines it was written on (`sourceMark`), so what
  // is picked in the drawn document can say where it is in the file (`linesPicked`).
  const lines = linesOf(lexed)
  const marked = (t: Token) => (UNDRAWN.has(t.type) ? '' : sourceMark(lines.get(t)!))
  return split(lexed).map(({ tokens }) => tokens.map((t) => marked(t) + documents.parser(Object.assign([t], { links: lexed.links }))).join(''))
}

/**
 * What each section's row in a gutter reads, naming exactly one section: its heading; for section 0, the heading it
 * opens with (a title above the headings it is split at), else "Before the first heading", or "The whole document"
 * when it is the only one. In source order, a label an earlier row already reads is numbered with the smallest ` · n`
 * (from 2) no earlier row reads: "Notes", "Notes · 2". @since 1.118
 */
export function sectionLabels(sections: Section[]): string[] {
  const read = new Set<string>()
  return sections.map((s) => {
    const label = s.heading ?? s.title ?? (sections.length === 1 ? 'The whole document' : 'Before the first heading')
    let unique = label
    for (let n = 2; read.has(unique); n++) unique = `${label} · ${n}`
    read.add(unique)
    return unique
  })
}

/** The code of the fence a `data-copy-code` button sits in, as written. */
export const fenceText = (button: { closest(selector: string): { querySelector(selector: string): { textContent: string | null } | null } | null }) => button.closest('figure.code')?.querySelector('code')?.textContent ?? ''

/** `markdownHtml` drawn inside an element of class `md`, at any width; reads the design's tokens from `/design.css`. */
export const markdownCss = `.md { overflow-wrap: anywhere; }
.md > :first-child { margin-top: 0; } .md > :last-child { margin-bottom: 0; }
.md p, .md ul, .md ol, .md blockquote, .md .table-scroll, .md figure { margin: .6em 0; }
.md :is(h1, h2, h3, h4, h5, h6) { margin: 1em 0 .4em; font: 800 1.05em/1.3 var(--display); }
.md h1 { font-size: 1.3em; } .md h2 { font-size: 1.15em; }
.md ul, .md ol { padding-left: 1.4em; } .md li { margin: .15em 0; }
.md a { color: var(--accent); }
.md img { max-width: 100%; height: auto; }
.md hr { border: 0; border-top: 1px solid var(--line); margin: 1em 0; }
.md blockquote { padding: 0 1em; border-left: 2px solid var(--line); color: var(--muted); }
.md .table-scroll { max-width: 100%; overflow-x: auto; } .md table { border-collapse: collapse; }
.md th, .md td { border: 1px solid var(--line); padding: var(--sp-xs) var(--sp-m); text-align: left; } .md th { background: var(--sunk); }
.md code { font: .88em var(--mono); background: var(--sunk); padding: .1em .35em; border-radius: var(--radius); overflow-wrap: anywhere; }
.md figure.code { display: flex; align-items: flex-start; margin-inline: 0; background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); }
.md figure.code pre { order: -1; flex: 1; min-width: 0; margin: 0; padding: var(--sp-m) var(--sp-l); overflow-x: auto; color: var(--ink);
  font: var(--fs-m)/1.5 var(--mono); font-variant-ligatures: none; }
.md figure.code pre code { background: none; padding: 0; font: inherit; overflow-wrap: normal; }
.md figure.code > button { flex: none; margin: var(--sp-xs); padding: 1px var(--sp-m); font: 700 var(--fs-xs)/1.5 var(--ui); color: var(--muted); background: var(--panel-2);
  border: 1px solid var(--line); border-radius: var(--radius-control); cursor: pointer; opacity: .6; }
.md figure.code:hover > button, .md figure.code > button:focus-visible { opacity: 1; }
${highlightCss('.md')}`
