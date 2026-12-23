import type { DocumentInfo } from '../messaging/reads.ts'
import { esc } from './format.ts'
import { ICON } from './icons.ts'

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
`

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
