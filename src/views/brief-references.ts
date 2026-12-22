import { cardSubject, workerCardOf, workerNamed, type Board } from '/lib/board.js'
import { markdownKept, markdownMentions } from '/lib/markdown.js'
import { viewsOf } from '../shared/views.ts'
import type { ViewCtx } from '/lib/view.js'
import { esc } from '/lib/words.js'
import { pathsIn } from '../shared/document-paths.ts'
import { channelReferences, type DocumentLink, linkReferences, messageReferences, threadHome } from '../shared/references.ts'

const messages = (args: string[]) => ({ view: 'comms/home', subject: 'board', args })

/** Bound the encoded request line as well as the number of names in each read. */
function* batches(words: string[], separator: string) {
  let query = ''
  for (const word of words) {
    const encoded = encodeURIComponent(word)
    if (encoded.length > 12000) continue
    if (query && query.length + separator.length + encoded.length > 12000) {
      yield query
      query = ''
    }
    query += (query && separator) + encoded
  }
  if (query) yield query
}

/** Collect only the words actually drawn. A working Brief redraws on every call, so look up each reference once per mount. */
export const briefReferences = ({ tower, kit }: ViewCtx, cwd: string, redraw: () => void) => {
  const docs = new Map<string, DocumentLink>()
  const places = new Map<number, string[]>()
  const channels = new Map<string, string>()
  const ids = new Set<number>()
  const paths = new Set<string>()
  const cache = new Map<string, string>()
  let directory = false
  let closed = false

  const attrs = (args: string[]) => `href="${esc(kit.href?.(messages(args)) ?? '#')}" data-messages="${esc(JSON.stringify(args))}"`
  const links = {
    message: (n: number) => places.has(n) ? attrs(places.get(n)!) : undefined,
    channel: (name: string) => channels.has(name) ? attrs([channels.get(name)!]) : undefined,
  }

  const drawing = (board: Board) => {
    const numbers: string[] = []
    const names = new Map<string, string>()
    let readChannels = false
    const enabled = viewsOf(board).some((v) => v.id === 'comms/home')
    const mention = (word: string, raw: string) => {
      if (word === 'user') return '<span class="mention">@user</span>'
      const worker = workerCardOf(board, word) ?? workerNamed(board.floors.flatMap((f) => f.cards), word)
      return worker ? `<button class="mention" data-card="${esc(cardSubject(worker).key)}">@${esc(worker.callsign)}</button>` : esc(raw)
    }
    const said = (text: string) => {
      if (!enabled || !/[@#/]|m[1-9]/.test(text)) return markdownKept(text)
      const kept = cache.get(text)
      if (kept !== undefined) return kept
      for (const [, id] of messageReferences(text)) {
        const n = Number(id)
        if (!Number.isSafeInteger(n) || ids.has(n)) continue
        ids.add(n)
        numbers.push(id)
      }
      if (!directory && !channelReferences(text).next().done) directory = readChannels = true
      const documents: DocumentLink[] = []
      for (const word of pathsIn(text)) {
        const doc = docs.get(word)
        if (doc) documents.push(doc)
        if (paths.has(word)) continue
        paths.add(word)
        const path = word.split('#', 1)[0].replace(/:\d+(?::\d+)?$/, '')
        names.set(word, path.startsWith('.') ? `${cwd}/${path}` : path)
      }
      const html = text.includes('@') ? markdownMentions(text, mention) : markdownKept(text)
      const linked = documents.length || /#|m[1-9]/.test(text) ? linkReferences(html, links, documents) : html
      cache.set(text, linked)
      return linked
    }
    const resolve = async () => {
      if (!readChannels && !numbers.length && !names.size) return
      if (readChannels) {
        const read = await tower.get('messaging/channels')
        for (const c of read.channels) channels.set(c.name, c.home)
      }
      for (const query of batches(numbers, ',')) {
        const { locations } = await tower.get(`messaging/locations?ids=${query}` as 'messaging/locations')
        for (const { n, root, home, author, peers } of locations)
          places.set(n, [threadHome(home, author, peers[0]), `m${root}`, `m${n}`])
      }
      for (const query of batches([...names.values()], '%0A')) {
        const { documents } = await tower.get(`messaging/documents?names=${query}` as 'messaging/documents')
        for (const [word, path] of names) {
          const info = documents[path]
          if (info && !(/^\.[\w-]/.test(word) && info.location.t === 'gone' && !info.count)) docs.set(word, { word, ...info })
        }
      }
      cache.clear()
      if (!closed) redraw()
    }
    return { said, resolve }
  }
  const open = (ref: DOMStringMap) => {
    if (ref.card) return kit.display(ref.card)
    if (ref.messages) return kit.go(messages(JSON.parse(ref.messages)))
    const doc = docs.get(ref.document!)!
    const key = doc.location.t === 'worktree' && doc.location.checkout
      ? `doc-copy:${doc.location.checkout}/${doc.home.slice(4)}` : doc.home
    kit.go(messages([doc.home, 'preview', key]))
  }
  return { drawing, open, close() { closed = true } }
}
