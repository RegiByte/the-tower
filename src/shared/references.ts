import type { Ref } from '../messaging/facts.ts'
import type { DocumentInfo, SubjectView } from '../messaging/reads.ts'
import type { Badge } from './extensions.ts'
import { esc } from './format.ts'
import { ICON } from './icons.ts'
import { proseOf, safeHref } from './markdown.ts'
import { isBadKey, placeWords, subjectKey, type SubjectKey } from './subject-keys.ts'
import type { Tower } from './shelf-page.ts'

/** A document named in prose, its copy and the size of its discussion. */
export type DocumentLink = DocumentInfo & { word: string }

/** A link's attributes to what a reference in a message's words names: a channel by its name, a message by its number; none for one that names nothing the user can open. */
export type RefLinks = { channel: (name: string) => string | undefined; message: (n: number) => string | undefined }

/** Channel names in rendered text outside links and code, with their offsets. */
export const channelReferences = (text: string) =>
  text.matchAll(/(?<![\p{L}\p{N}_@#./\\?&=:%-])#([a-z0-9][a-z0-9-]*)(?![\p{L}\p{N}_-])/gu)

/** Message numbers (`m412`) in rendered text outside links and code, with their offsets. */
export const messageReferences = (text: string) => text.matchAll(/(?<![\p{L}\p{N}_@#./\\?&=:%-])m([1-9]\d*)(?![\p{L}\p{N}_-])/gu)

/**
 * The message numbers and channel names a message's words name where a reader links them: `m412` and `#releases` in its
 * prose (`proseOf`), outside code, fences and links, each once in the order first written. A reader links one only when
 * it names a message or a channel there is. One definition for the page's links and the tower's reads of what points at
 * a message or a channel. @since 2.206
 */
export const referencedIn = (text: string): { messages: number[]; channels: string[] } => {
  if (!/#|m[1-9]/.test(text)) return { messages: [], channels: [] }
  const runs = proseOf(text)
  return {
    messages: [...new Set(runs.flatMap((run) => [...messageReferences(run)].map((m) => Number(m[1])).filter(Number.isSafeInteger)))],
    channels: [...new Set(runs.flatMap((run) => [...channelReferences(run)].map((m) => m[1]!)))],
  }
}

/**
 * `links` for the words of one message: each opens only a message or channel `referencedIn` reads in `text`, so what a
 * reader draws as a link is what the tower's reads count as a mention. Pass it to `linkReferences` for that text.
 * @since 2.206
 */
export const linksIn = (text: string, links: RefLinks): RefLinks => {
  const { messages, channels } = referencedIn(text)
  return {
    message: (n) => (messages.includes(n) ? links.message(n) : undefined),
    channel: (name) => (channels.includes(name) ? links.channel(name) : undefined),
  }
}

/**
 * The place a thread belongs to, by its root, as Messages names places: its home, except a direct message's, which
 * lives in an inbox and belongs to the direct messages with the worker on the other side, `@<worker key>`, as
 * messaging pairs them: a thread in the user's inbox with the worker its root is from or to, one in a worker's inbox
 * that the worker opened. A thread another worker opened in a worker's inbox, reaching the user too, is no direct
 * message of the user's: it is reached from what waits on them.
 */
export const threadHome = (home: string, author: string, peer: string | undefined): string => {
  if (!home.startsWith('inbox:')) return home
  const owner = home.slice('inbox:'.length)
  const other = owner === 'user' ? peer : author === owner ? owner : undefined
  return other ? `@${other}` : 'waiting'
}

/** Nested rules for reference links and document buttons. */
export const referenceCss = `
  & .docref { display: inline-flex; vertical-align: bottom; align-items: center; max-width: 100%; gap: var(--sp-2xs); color: var(--accent); font: inherit; border: none; background: none; padding: 0; cursor: pointer; }
  & .docref .icon { width: 13px; height: 13px; flex: none; }
  & .docref .filename { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  & .docref:hover .filename { text-decoration: underline; }
  & .docref small { flex: none; white-space: nowrap; color: var(--muted); display: inline-flex; gap: var(--sp-2xs); align-items: center; margin-inline-start: var(--sp-xs); font: var(--fs-s)/1.5 var(--ui); font-variant-numeric: tabular-nums; }
  & .docref.gone .filename { color: var(--muted); text-decoration: line-through; }
  & .mention { padding: 0; border: 0; background: none; color: var(--accent); font: inherit; font-weight: 600; }
  & button.mention { cursor: pointer; }
  & button.mention:hover { text-decoration: underline; }
  & .iref { display: inline; padding: 0; border: 0; background: none; color: var(--accent); font: inherit; text-decoration: none; cursor: pointer; border-radius: var(--radius-control); }
  & .iref .icon { width: 13px; height: 13px; vertical-align: -1px; margin-inline-end: 2px; }
  & .iref:hover { text-decoration: underline; }
  & .iref.gone { color: var(--muted); text-decoration: line-through; cursor: default; }
  & .gone-word { color: var(--muted); font: var(--fs-s)/1.5 var(--ui); }
  & .sources { list-style: none; margin: var(--sp-2xs) 0 0; padding: 0; display: grid; gap: 2px; font: var(--fs-s)/1.5 var(--ui); }
  & .src { display: flex; flex-wrap: wrap; align-items: center; column-gap: var(--sp-xs); min-width: 0; color: var(--muted); }
  & .src-open { display: inline-flex; flex: none; align-items: center; gap: var(--sp-2xs); padding: 0; border: 0; background: none; color: var(--accent); font: inherit; text-decoration: none; cursor: pointer; border-radius: var(--radius-control); }
  & .src-open .icon { width: 13px; height: 13px; flex: none; }
  & .src-open:hover span { text-decoration: underline; }
  & .src-open.gone { color: var(--muted); cursor: default; }
  & .src-open.gone span { text-decoration: line-through; }
  & .src-open.unknown { color: var(--muted); cursor: default; }
  & .src-where { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  & .src details { flex: 1 1 0; min-width: 0; }
  & .src details[open] { flex-basis: 100%; }
  & .src summary { list-style: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-style: italic; cursor: pointer; border-radius: var(--radius-control); }
  & .src summary::-webkit-details-marker { display: none; }
  & .src summary:hover { color: var(--ink); text-decoration: underline; }
  & .src details[open] summary { font-style: normal; }
  & .src details[open] .cut, & .src details:not([open]) .whole { display: none; }
  & .src blockquote { margin: 2px 0 4px; padding-inline-start: var(--sp-s); border-inline-start: 2px solid var(--line); color: var(--muted); font: var(--fs-s)/1.5 var(--mono); white-space: pre-wrap; overflow-wrap: anywhere; }
  & .src-lines { flex-basis: 100%; margin: 2px 0 4px; padding: var(--sp-xs) var(--sp-s); border-radius: var(--radius-control); background: var(--sunk); color: var(--ink);
    font: var(--fs-s)/1.5 var(--mono); overflow-x: auto; }
  & .src-lines span { display: block; white-space: pre; }
  & .src-lines span::before { content: attr(data-line); display: inline-block; min-width: 3ch; margin-inline-end: var(--sp-m); color: var(--muted); text-align: end; user-select: none; }
  @media (hover: none) {
    & .src, & .src-open, & .src summary { min-height: 44px; }
    & .src summary { display: flex; align-items: center; }
  }
`

/** The icon a subject's kind is drawn with: a worker, a message or thread, a document or file, a showing, a kept item. */
const kindIcon = (kind: string) =>
  kind === 'card' || kind === 'direct' ? ICON.person
  : kind === 'message' || kind === 'thread' ? ICON.thread
  : kind === 'shown' ? ICON.page
  : kind === 'doc' || kind === 'doc-copy' || kind === 'file' || kind === 'lines' ? ICON.doc
  : kind === 'floor' ? ICON.tower
  : kind.startsWith('item.') ? ICON.draft
  : kind === 'collection' ? ICON.collection
  : ICON.page

/** A key read, and the subject it names as a read found it: none for a key that doesn't read or a kind nothing knows. */
const viewOf = (key: string, subjects: readonly SubjectView[] | undefined): { read: SubjectKey; view: SubjectView } | undefined => {
  const read = subjectKey(key)
  const view = isBadKey(read) ? undefined : subjects?.find((s) => s.key === read.subject)
  return view && { read: read as SubjectKey, view }
}

/** What a subject is, in words for its tip and its accessible name: its name, its place, where it is, and why it is gone. */
const subjectWords = (read: SubjectKey, view: SubjectView) =>
  [view.name, placeWords(read), view.where].filter(Boolean).join(', ') + (view.gone ? `: gone, ${view.gone}` : '')

/**
 * The attributes that open a subject a message names: a message or thread by `links.message` where Messages placed
 * it, else the key the renderer opens it by (`data-subject-ref`).
 */
const openAttrs = (read: SubjectKey, links: RefLinks) => {
  const n = read.kind === 'message' || read.kind === 'thread' ? Number(read.subject.slice(read.kind.length + 1)) : undefined
  const at = n === undefined ? undefined : links.message(n)
  return at ? { tag: 'a', attrs: at } : { tag: 'button', attrs: `type="button" data-subject-ref="${esc(read.key)}"` }
}

/**
 * The inline references in a message's rendered words (the spans `markdownHtml` draws for its `tower:` links), each
 * drawn as what it names: a link with its kind's icon that opens it at its place; struck and followed by "gone" when
 * what it names went away; its words alone when its key doesn't read or nothing here knows its kind. Run it before
 * `linkReferences`, which leaves the words inside a link as they are. @since 2.193
 */
export const linkSubjects = (html: string, subjects: readonly SubjectView[] | undefined, links: RefLinks) => {
  if (!html.includes('data-subject-ref') && !subjects?.some((s) => s.link !== undefined)) return html
  const template = document.createElement('template')
  template.innerHTML = html
  claimLinksIn(template.content, subjects, subjectLampHtml)
  for (const span of template.content.querySelectorAll<HTMLElement>('span[data-subject-ref]')) {
    const found = viewOf(span.dataset.subjectRef!, subjects)
    if (!found) {
      span.replaceWith(...span.childNodes)
      continue
    }
    const { read, view } = found
    const words = subjectWords(read, view)
    const label = span.innerHTML
    const el = document.createElement('template')
    if (view.gone) {
      el.innerHTML = `<button type="button" class="iref gone" aria-disabled="true" data-subject-ref="${esc(read.key)}" aria-label="${esc(`${span.textContent}, gone: ${view.gone}`)}" data-tip="${esc(words)}">${kindIcon(read.kind)}${label}</button>&nbsp;<span class="gone-word">gone</span>`
    } else {
      const { tag, attrs } = openAttrs(read, links)
      el.innerHTML = `<${tag} class="iref" ${attrs} data-tip="${esc(words)}">${kindIcon(read.kind)}${label}</${tag}>`
    }
    span.replaceWith(el.content)
  }
  return template.innerHTML
}

/**
 * What the extension owning a claimed link's kind says of it, after the link: its first badge as a lamp in the badge's
 * tone as text on paper, so the lamp holds 3:1 in every theme, and its label in quiet words. The lamp is a glyph, not a
 * box, so no line breaks between it and the link it follows. Hidden from assistive technology: the link's name says
 * the label. @since 2.196
 */
export const subjectBadgeHtml = (view: Pick<SubjectView, 'badges'>) => {
  const badge = view.badges?.[0]
  return badge ? `<span class="sbadge ${esc(badge.tone ?? 'quiet')}" aria-hidden="true">${esc(badge.label)}</span>` : ''
}

/**
 * The lamp of `subjectBadgeHtml` alone, for a link in a message, whose labels say the badge's words
 * (`subjectLabelHtml`). @since 2.203
 */
export const subjectLampHtml = (view: Pick<SubjectView, 'badges'>) => {
  const badge = view.badges?.[0]
  return badge ? `<span class="sbadge ${esc(badge.tone ?? 'quiet')}" aria-hidden="true"></span>` : ''
}

/** The subjects a message's links were claimed as that their extension says something of: each a label of the message. @since 2.203 */
export const labelledSubjects = (subjects: readonly SubjectView[] | undefined): (SubjectView & { link: string; badges: [Badge, ...Badge[]] })[] =>
  (subjects ?? []).filter((s): s is SubjectView & { link: string; badges: [Badge, ...Badge[]] } => s.link !== undefined && !!s.badges?.length)

/**
 * A claimed link as a label of its message, derived as the message is drawn, so it follows the subject as it changes:
 * its name and its first badge's words, as a worker reading the message sees them (`acme/widgets#412 merged`), in that
 * badge's tone, opening the link; the badge's hint is its tip. @since 2.203
 */
export const subjectLabelHtml = (view: SubjectView & { link: string; badges: [Badge, ...Badge[]] }) => {
  const [badge] = view.badges
  return `<a class="badge ${esc(badge.tone ?? 'quiet')}" href="${esc(view.link)}" target="_blank" rel="noopener noreferrer" data-tip="${esc(badge.hint ?? view.link)}">${esc(view.name)} ${esc(badge.label)}</a>`
}

/**
 * A link a message's words make that an extension claimed: named as the extension names it when its words were the
 * bare URL, its first badge drawn after it, and that badge's words in its accessible name and the badge's hint in its tip.
 */
const claimLink = (a: HTMLAnchorElement, view: SubjectView, after: (view: SubjectView) => string) => {
  if (a.textContent?.trim() === view.link) a.textContent = view.name
  const badge = view.badges?.[0]
  if (!badge) return
  a.setAttribute('aria-label', `${a.textContent}, ${badge.label}`)
  if (badge.hint) a.dataset.tip = badge.hint
  a.insertAdjacentHTML('afterend', after(view))
}

/** Each link drawn in `root` that a subject's `link` names, as `claimLink` draws a claimed one, `after` it: those links. */
const claimLinksIn = (root: ParentNode, subjects: readonly SubjectView[] | undefined, after: (view: SubjectView) => string): HTMLAnchorElement[] => {
  const claimed = subjects?.filter((s) => s.link !== undefined) ?? []
  if (!claimed.length) return []
  return [...root.querySelectorAll<HTMLAnchorElement>('a[href]')].filter((a) => {
    const view = claimed.find((s) => s.link === a.getAttribute('href'))
    if (view) claimLink(a, view, after)
    return view !== undefined
  })
}

/** How many characters of links one `messaging/subjects` read takes: under its cap of 12000, its query encoded still well inside a request line. */
const LINKS_PER_READ = 4000

/** Links as the reads that ask after them: each read's links, a newline apart, within `LINKS_PER_READ`; a link longer than that alone. */
const batchesOf = (links: readonly string[]): string[][] =>
  links.reduce<string[][]>((batches, link) => {
    const last = batches.at(-1)
    if (last && last.join('\n').length + 1 + link.length <= LINKS_PER_READ) last.push(link)
    else batches.push([link])
    return batches
  }, [])

/**
 * Draws the links in `root`, a document a worker showed or a shelf keeps, that extensions claim, as Messages draws
 * a message's: named as the extension names them, their first badge after them. Read once per draw (`messaging/subjects`,
 * in as many reads as its cap on links asks), which tells each extension that someone reads those subjects now; nothing
 * is read when `root` links nowhere on the web.
 * A document's frame runs no script, so no tip layer reads there: a badge's hint is its link's title.
 * @since 2.197
 */
export const claimDrawnLinks = async (tower: Pick<Tower, 'get'>, root: ParentNode) => {
  const links = [...new Set([...root.querySelectorAll('a[href^="https://"]')].map((a) => a.getAttribute('href')!))]
  const answers = await Promise.all(batchesOf(links).map((batch) => tower.get(`messaging/subjects?links=${encodeURIComponent(batch.join('\n'))}` as 'messaging/subjects')))
  for (const a of claimLinksIn(root, answers.flatMap((a) => a.subjects), subjectBadgeHtml)) {
    if (a.dataset.tip === undefined) continue
    a.title = a.dataset.tip
    delete a.dataset.tip
  }
}

/** A quote as one line, cut to what fits a summary: its whole is one press away. */
const cutQuote = (quote: string) => {
  const line = quote.replace(/\s+/g, ' ').trim()
  return `“${line.length > 120 ? `${line.slice(0, 120).replace(/\s+\S*$/, '')}…` : line}”`
}

/** A source's opener: what it names with its kind's icon, struck when gone, pressing it saying why, its key alone when nothing here knows its kind. */
const sourceName = (key: string, found: ReturnType<typeof viewOf>, links: RefLinks) => {
  if (!found) return `<span class="src-open unknown">${ICON.page}<span>${esc(key)}</span></span>`
  const { read, view } = found
  const words = subjectWords(read, view)
  if (view.gone) return `<button type="button" class="src-open gone" aria-disabled="true" data-subject-ref="${esc(read.key)}" aria-label="${esc(words)}" data-tip="${esc(words)}">${kindIcon(read.kind)}<span>${esc(view.name)}</span></button>`
  const { tag, attrs } = openAttrs(read, links)
  return `<${tag} class="src-open" ${attrs} aria-label="${esc(words)}" data-tip="${esc(words)}">${kindIcon(read.kind)}<span>${esc(view.name)}</span></${tag}>`
}

/** Quoted lines of a file (a `lines:` source), drawn whole as code, each with its number in the file. */
const linesQuote = (name: string, from: number, quote: string) =>
  `<pre class="src-lines" aria-label="${esc(`Lines quoted from ${name}`)}">${quote.split('\n').map((line, i) => `<span data-line="${from + i}">${esc(line)}</span>`).join('')}</pre>`

/** A source's quote, folded under its cut words and opened in place to the whole of it. */
const quoteFold = (name: string, quote: string) =>
  `<details data-owned="attributes"><summary aria-label="${esc(`Quoted from ${name}`)}"><span class="cut">${esc(cutQuote(quote))}</span><span class="whole">Hide the quote</span></summary><blockquote>${esc(quote)}</blockquote></details>`

const sourceHtml = (ref: Ref, subjects: readonly SubjectView[] | undefined, links: RefLinks) => {
  if (ref.t === 'link') {
    const view = subjects?.find((s) => s.link === ref.href)
    const badge = view?.badges?.[0]
    const name = esc(view?.name ?? ref.href.replace(/^https?:\/\//, ''))
    if (view && safeHref(ref.href))
      return `<li class="src"><a class="src-open" href="${esc(ref.href)}" target="_blank" rel="noopener noreferrer" data-tip="${esc(badge?.hint ?? ref.href)}"${badge ? ` aria-label="${esc(`${view.name}, ${badge.label}`)}"` : ''}>${ICON.globe}<span>${name}</span></a>${subjectLampHtml(view)}</li>`
    return safeHref(ref.href) ? `<li class="src"><a class="src-open" href="${esc(ref.href)}" target="_blank" rel="noopener noreferrer" data-tip="${esc(ref.href)}">${ICON.globe}<span>${name}</span></a></li>` : `<li class="src">${name}</li>`
  }
  const key = ref.t === 'message' ? `message:${ref.m}` : ref.id
  const found = viewOf(key, subjects)
  const read = subjectKey(key)
  const place = (!isBadKey(read) && placeWords(read)) || (ref.t === 'subject' ? ref.where : undefined)
  const where = place || found?.view.where
  const gone = found?.view.gone ? '<span class="gone-word">gone</span>' : ''
  const from = !isBadKey(read) && read.kind === 'lines' ? /#(\d+)-\d+$/.exec(key)?.[1] : undefined
  const quote = !ref.quote ? '' : from ? linesQuote(found?.view.name ?? key, Number(from), ref.quote) : quoteFold(found?.view.name ?? key, ref.quote)
  return `<li class="src">${sourceName(key, found, links)}${where ? `<span class="src-where">${esc(where)}</span>` : ''}${gone}${quote}</li>`
}

/**
 * A message's sources, what it was written from, as a quiet row under its words: each by its kind's icon and name,
 * its place, else where it is (the whole of both in its tip and accessible name), and the words it quotes folded under
 * their cut first line, or, for lines of a file (since 2.%NEXT:tower%), drawn whole as code with each line's number. Named
 * "Sources" for assistive technology, with no heading drawn. None for a message with no sources. @since 2.193
 */
export const sourcesHtml = (refs: readonly Ref[] | undefined, subjects: readonly SubjectView[] | undefined, links: RefLinks) =>
  refs?.length ? `<ul class="sources" aria-label="Sources">${refs.map((ref) => sourceHtml(ref, subjects, links)).join('')}</ul>` : ''

/** The references in a text node's words that `links` can open, in order: each one's offset, words and link attributes. */
const referencesIn = (data: string, links: RefLinks) =>
  [
    ...[...channelReferences(data)].map((m) => ({ index: m.index, words: m[0], attrs: links.channel(m[1]!) })),
    ...[...messageReferences(data)].map((m) => ({ index: m.index, words: m[0], attrs: links.message(Number(m[1])) })),
  ]
    .filter((r) => r.attrs !== undefined)
    .sort((a, b) => a.index - b.index)

/** The qualifier for a document outside the hub. */
export const copyLabel = ({ location }: Pick<DocumentLink, 'location'>) =>
  location.t === 'worktree' ? `in ${location.owner}’s worktree` : location.t === 'gone' ? 'gone' : ''

const documentLinkHtml = (doc: DocumentLink) => {
  const { home, count, location } = doc
  const name = home.split('/').pop()!
  const where = copyLabel(doc)
  const label = `${name}, ${count} message${count === 1 ? '' : 's'} about it${where && ', ' + where}`
  return `<button class="docref ${location.t}" data-document="${esc(doc.word)}" aria-haspopup="dialog" aria-label="${esc(label)}" data-tip="${esc(home.slice(4))} · ${esc(where || 'in the hub')}">${ICON.doc}<span class="filename">${esc(name)}</span><small>${ICON.thread}${count}</small>${where ? `<small>${esc(where)}</small>` : ''}</button>`
}

/** Match a whole inline code span or a complete path token in prose. */
const documentLinks = (data: string, code: boolean, docs: Map<string, DocumentLink>) => {
  if (!docs.size) return []
  const matches = code ? [{ index: 0, 0: data }] : data.matchAll(/(?<![^\s"'[(])(?:~|\.\.?|\.[\w-][\w.-]*)?\/[^\s`"'<>()[\]]+/gu)
  return Array.from(matches, ({ index, 0: token }) => {
    const words = code ? token : token.replace(/[.,:;!?]+$/, '')
    const doc = docs.get(words)
    return doc ? [{ index, words, html: documentLinkHtml(doc) }] : []
  }).flat()
}

/** Link resolved references in rendered Markdown. The caller supplies escaped anchor attributes. */
export const linkReferences = (html: string, links: RefLinks, documents: readonly DocumentLink[] | undefined) => {
  const docs = new Map(documents?.map((doc) => [doc.word, doc]))
  const template = document.createElement('template')
  template.innerHTML = html
  const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT)
  const nodes: Text[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node as Text)
  for (const node of nodes) {
    if (node.parentElement?.closest('a, pre, button, summary')) continue
    const code = !!node.parentElement?.closest('code')
    const fragment = document.createDocumentFragment()
    let at = 0
    const other = code ? [] : referencesIn(node.data, links).map(({ index, words, attrs }) => ({ index, words, html: `<a class="mention" ${attrs}>${esc(words)}</a>` }))
    for (const { index, words, html } of [...documentLinks(node.data, code, docs), ...other].sort((a, b) => a.index - b.index)) {
      if (index < at) continue
      const anchor = document.createElement('template')
      anchor.innerHTML = html
      fragment.append(node.data.slice(at, index), anchor.content)
      at = index + words.length
    }
    if (at) {
      fragment.append(node.data.slice(at))
      if (code) node.parentElement!.replaceWith(fragment)
      else node.replaceWith(fragment)
    }
  }
  return template.innerHTML
}
