import type { Board, Card, CardConversation, CardShown, CommandLimits, Floor, FloorCollection, FloorItem } from '../bridge/board.ts'
import { documentReference } from './document-key.ts'
import type { ExtensionSubject } from './extensions.ts'
import { mediaTypeOf } from './media.ts'
import type { Renderer, ShelfEntry } from './model.ts'
import { shownHref } from './worker-details.ts'

/**
 * A subject of the board, anything extensions fold and contribute to and commands run on (decision `extensions`): its
 * `kind`, its `key` on `board.adds`, the floor it is on, and `value`, what a fold is handed. Every renderer and the fold
 * pass name subjects through these, so a key is spelled one way. A subject whose content is text or a file says where:
 * `value.text`, the path its text is read at (`tower.text`), or `value.body`, the text itself; and `value.type`, its
 * media type, which a command's `accepts` is matched against. `textOf` reads either.
 */
export type Subject = { kind: string; key: string; project?: string; value: unknown }

/** Where a subject's content is and what it is: a read path, or the text itself; its media type. */
export type Text = { text?: string; body?: string; type?: string }

/** A messaging thread by its root message number. @since 2.175 */
export const threadSubject = (root: number) => ({ kind: 'thread' as const, key: `thread:${root}`, value: { root } })

/** The user's direct conversation with a worker by its stable key. @since 2.175 */
export const directSubject = (worker: string) => ({ kind: 'direct' as const, key: `direct:${worker}`, value: { worker } })

/**
 * A message of the tower's messaging as a renderer draws it, a viewer subject, never on the board, a child of its
 * thread: its number `n`, its thread's `root`, its `home` and its author's key, and its words as written, markdown, as
 * its `body`, so what reads a subject's text reads them. @since 2.190
 */
export const messageSubject = (m: { n: number; root: number; home: string; author: string; text: string }): Subject => ({
  kind: 'message',
  key: `message:${m.n}`,
  value: { n: m.n, root: m.root, home: m.home, author: m.author, body: m.text, type: 'text/markdown' },
})

/**
 * A draft a composer writes, by where it is kept: `kept`, in `tower.store` under `key`, which outlives its composer,
 * its value the draft's text or an object holding it as `text`; `open`, only while its composer is open, `key` naming
 * it among open composers alone. @since 2.%NEXT:tower%
 */
export type Draft = { t: 'kept' | 'open'; key: string }

/**
 * A composer as a renderer draws it, a viewer subject, never on the board: the draft it writes (`draft`), and `to`,
 * the key of what it writes to (a worker's card, a thread, a direct conversation, a floor for a new worker), its
 * parent. A view on it is a tool of that composer (`composer.tools`), and what it writes it hands to `insertText` with
 * this subject. @since 2.%NEXT:tower%
 */
export const composerSubject = (draft: Draft, to: string): Subject => ({ kind: 'composer', key: `composer:${draft.key}`, value: { draft, to } })

/** A worker's card. */
export const cardSubject = (c: Card): Subject => ({ kind: 'card', key: `card:${c.id}`, project: c.project, value: c })

/** One of a card's conversations, handed with the card it is on and its floor. */
export const conversationSubject = (c: Card, v: CardConversation): Subject => ({
  kind: 'conversation',
  key: `conversation:${v.id}`,
  project: c.project,
  value: { ...v, card: c.id, project: c.project },
})

/** The media type of an address a worker showed, a url or a link: its body is the address. @since 1.115 */
export const ADDRESS_TYPE = 'text/uri-list'

/**
 * Something a worker showed, by the moment it showed it, handed with its card and floor: a file with its text's read
 * path and its type by its name, an address (a url or a link) with itself as its body and `ADDRESS_TYPE` (@since 1.115). @since 1.98
 */
export const shownSubject = (c: Card, s: CardShown): Subject => ({
  kind: 'shown',
  key: `shown:${c.id}/${s.at}`,
  project: c.project,
  value: { ...s, card: c.id, project: c.project, ...(s.kind === 'file' ? { text: shownHref(s).slice(1), type: mediaTypeOf(s.target) } : { body: s.target, type: ADDRESS_TYPE }) },
})

/** Lines of a file a worker changed, as a renderer holds them: a viewer subject of the card. @since 1.111 */
export type Lines = { card: string; project: string; repo: string; path: string; from: number; to: number; quote?: { lang: string; lines: string[] } }

/** Lines of a worker's changes, handed with its card and floor: a viewer subject, never on the board. @since 1.111 */
export const linesSubject = (lines: Lines): Subject => ({
  kind: 'lines',
  key: `lines:${lines.card}/${lines.repo}/${lines.path}#${lines.from}-${lines.to}`,
  project: lines.project,
  value: lines,
})

/**
 * The lines a `lines` key names, read from the key alone (a location hands a view its key): its card, repo, path and
 * range. Undefined for a key of another kind. @since 1.124
 */
export const linesAt = (key: string): Pick<Lines, 'card' | 'repo' | 'path' | 'from' | 'to'> | undefined => {
  const match = /^lines:([^/]+)\/([^/]+)\/(.+)#(\d+)-(\d+)$/.exec(key)
  if (!match) return undefined
  const [, card, repo, path, from, to] = match
  return { card, repo, path, from: Number(from), to: Number(to) }
}

/**
 * A file in a worker's checkout, as a renderer holds it: its repo (named as an anchor names it, `repoName` of
 * `/lib/files.js`), its path in the repo, its absolute path where it has one (`file`, for Finder and the editor), where its content is read
 * (`text`, a read path), its media type, and where in it to show first, a link's `#fragment`. @since 1.114; `file`
 * @since 1.117; `fragment` @since 1.120
 */
export type CheckoutFile = { card: string; project: string; repo: string; path: string; file?: string; text: string; type: string; fragment?: string }

/** A document across checkouts, by its discussion home. Its read follows the current copy. @since 2.161 */
export const documentSubject = (home: string): Subject | undefined => {
  const [project, repo, ...parts] = home.slice(4).split('/')
  if (!home.startsWith('doc:') || !project || !repo || !parts.length || parts.some((p) => !p || p === '.' || p === '..')) return undefined
  const path = parts.join('/')
  const text = `document/${[project, repo, ...parts].map(encodeURIComponent).join('/')}`
  return { kind: 'doc', key: home, project, value: { project, repo, path, text, type: mediaTypeOf(path) } }
}

/** A file of a worker's checkout, handed with its card and floor: a viewer subject, never on the board. @since 1.114 */
export const fileSubject = (file: CheckoutFile): Subject => ({
  kind: 'file',
  key: `file:${file.card}/${file.repo}/${file.path}`,
  project: file.project,
  value: file,
})

/**
 * The file of the same checkout that `href`, a link relative to `from` (`relativeHref` of `/lib/markdown.js`), names: its
 * path resolved against `from`'s folder, read beside it, its type by its name, and its `#fragment`. A folder is named by
 * its path as a file is. Undefined when the path climbs out of `from`'s repo; a `%` that starts no escape throws a
 * `URIError`, as decoding it does. @since 1.120
 */
export const linkedFile = (from: CheckoutFile, href: string): CheckoutFile | undefined => {
  const [rest, hash] = href.split(/#(.*)/s)
  const target = rest.split('?')[0]
  const path = decodeURIComponent(target)
    .split('/')
    .reduce<string[] | undefined>((at, s) => (!at ? at : s === '..' ? (at.length ? at.slice(0, -1) : undefined) : s === '.' || s === '' ? at : [...at, s]), from.path.split('/').slice(0, -1))
  if (!path) return undefined
  const text = new URL(target, `http://tower.invalid/${from.text}`).pathname.slice(1)
  const fragment = hash ? decodeURIComponent(hash) : undefined
  const { card, project, repo } = from
  return { card, project, repo, path: path.join('/'), text, type: mediaTypeOf(path.join('/')), ...(fragment && { fragment }) }
}

/**
 * A prompt or an answer of a worker's conversation, or Claude's words or a message it sent on the way (`step.<n>`, its
 * place among the turn's steps, @since 1.133), or what a turn failed with (`error`, @since 2.83), as a renderer drew it in a brief: the session it was drawn in (a
 * resumed conversation's turns are drawn again in the session that resumed it), its conversation, when its turn
 * started, its side, and its words as written. @since 1.118
 */
export type Said = { session: string; conversation: string; startedAt: number; side: 'prompt' | 'answer' | 'error' | `step.${number}`; card: string; project: string; body: string }

/** A prompt or an answer as a renderer draws it, a child of its conversation: a viewer subject, never on the board. @since 1.118 */
export const saidSubject = (said: Said): Subject => ({
  kind: 'said',
  key: `said:${said.session}:${said.conversation}:${said.startedAt}:${said.side}`,
  project: said.project,
  value: { ...said, type: 'text/markdown' },
})

/**
 * A section of a document a renderer draws (`sectionsOf` of `/lib/markdown.js`), a child of the subject whose document it
 * is part of (`of`, a showing or an item), with its heading (section 0's title), its markdown and the document's type.
 * @since 1.118
 */
export const sectionSubject = (of: Subject, section: { n: number; heading?: string; title?: string; body: string }): Subject => ({
  kind: 'section',
  key: `section:${of.key}#${section.n}`,
  ...(of.project !== undefined && { project: of.project }),
  value: { ...section, of: of.key, ...(of.project !== undefined && { project: of.project }), type: (of.value as Text).type },
})

/**
 * A sub-section of a document a renderer draws (`subsectionsOf` of `/lib/markdown.js`): a heading below the level its
 * sections are cut at, with what it heads, a child of the subject whose document it is part of, beside its sections.
 * @since 2.73
 */
export const subsectionSubject = (of: Subject, sub: { heading: string; depth: number; section: number; from: number; to: number; body: string }): Subject => ({
  kind: 'subsection',
  key: `subsection:${of.key}@${sub.from}`,
  ...(of.project !== undefined && { project: of.project }),
  value: { ...sub, of: of.key, ...(of.project !== undefined && { project: of.project }), type: (of.value as Text).type },
})

/** The tabs of the settings dialog (`tower/settings`), each the place of its region `settings.<tab>`. @since 2.47 */
export const SETTINGS_TABS = ['appearance', 'access', 'alerts', 'layout', 'extensions'] as const
/** A tab of the settings dialog. */
export type SettingsTab = (typeof SETTINGS_TABS)[number]

/**
 * A tab of the settings dialog, the subject its region (`settings.<tab>`) is on, a child of the board: the views a
 * dialog of settings draws as its sections are on it, and read which tab they are in from it. @since 2.47
 */
export const settingsSubject = (tab: SettingsTab): Subject => ({ kind: 'settings', key: `settings:${tab}`, value: { tab } })

/**
 * One command's limits, an entry of `board.limits`, a child of the board: `limits:<command>`, or `limits` alone in a
 * single-command system. Views, commands and regions are on it (`limits.foot`, under the limits a renderer draws); no
 * fold is. @since 2.84
 */
export const limitsSubject = (limits: CommandLimits): Subject => ({ kind: 'limits', key: limits.command === undefined ? 'limits' : `limits:${limits.command}`, value: limits })

/**
 * A renderer the tower serves, as `GET /renderers` lists it: a viewer subject, a child of the board, `renderer:<name>`,
 * which the core's `tower/renderer` draws framed. @since 2.114
 */
export const rendererSubject = (renderer: Renderer): Subject => ({ kind: 'renderer', key: `renderer:${renderer.name}`, value: renderer })

/** The key of a floor's collection's item. */
export const itemKey = (project: string, collection: string, id: string) => `item.${collection}:${project}/${id}`

/** An item of a floor's collection, handed with its floor and collection, its text's read path and its type. */
export const itemSubject = (project: string, collection: string, item: FloorItem): Subject => ({
  kind: `item.${collection}`,
  key: itemKey(project, collection, item.id),
  project,
  value: { ...item, project, collection, text: `collection/${project}/${collection}/${encodeURIComponent(item.id)}`, type: mediaTypeOf(item.id) },
})

/** One of a floor's collections, handed with its floor. @since 1.98 */
export const collectionSubject = (project: string, c: FloorCollection): Subject => ({
  kind: 'collection',
  key: `collection:${project}/${c.id}`,
  project,
  value: { ...c, project },
})

/** The `n`th entry of a floor's shelf, handed with its place and floor. @since 1.98 */
export const shelfSubject = (project: string, entry: ShelfEntry, n: number): Subject => ({
  kind: 'shelf',
  key: `shelf:${project}/${n}`,
  project,
  value: { ...entry, n, project },
})

/** A floor as a subject. */
export const floorSubject = (f: Floor): Subject => ({ kind: 'floor', key: `floor:${f.id}`, project: f.id, value: f })

/** The board as a subject. */
export const boardSubject = (b: Board): Subject => ({ kind: 'board', key: 'board', value: b })

/**
 * An entry of an extension's own subject kind, `<cap>.<kind>`, keyed by the subject it was found in (`instance`, where
 * its owner's part holds it) and its `key`, whose own needn't be unique across floors.
 */
export const ownSubject = (kind: string, entry: { key: string }, instance: Subject): Subject => ({
  kind,
  key: `${kind}:${instance.key}/${entry.key}`,
  ...(instance.project !== undefined && { project: instance.project }),
  value: entry,
})

/** Whether `kind` is an extension's own, `<cap>.<kind>`: dotted, and no collection's item. @since 1.98 */
export const isOwnKind = (kind: string) => kind.includes('.') && !kind.startsWith('item.')

/** Whether a command's `on` offers it on `kind`: the kind itself, or `item.*`, every collection's item. @since 1.98 */
export const onKind = (on: readonly string[], kind: string) => on.includes(kind) || (kind.startsWith('item.') && on.includes('item.*'))

/** The kind and the rest of a key: `card:<id>` is `card` and `<id>`; `board` is `board` and nothing. */
const split = (key: string): { kind: string; rest: string } => {
  const at = key.indexOf(':')
  return at < 0 ? { kind: key, rest: '' } : { kind: key.slice(0, at), rest: key.slice(at + 1) }
}

/** An own kind's key as its instance's key and its entry's: `reviews.thread:floor:p/p/main` is `floor:p` and `p/main`. */
const ownParts = (rest: string): { instance: string; entry: string } => {
  const slash = rest.indexOf('/')
  return { instance: rest.slice(0, slash), entry: rest.slice(slash + 1) }
}

/**
 * The key of the subject `subject` belongs to: a floor's, a settings tab's and a command's limits' the board, a card's, a collection's and a shelf entry's its
 * floor, a conversation's, a showing's and lines' its card, an item's its collection, a said's its conversation, a
 * section's and a passage's the document it is part of, a composer's what it writes to (@since 2.%NEXT:tower%), an own
 * kind's the subject it was found in. The board belongs to none. @since 1.98
 */
export const parentOf = (subject: Subject): string | undefined => {
  const { kind, key, project } = subject
  const value = subject.value as { card?: string; collection?: string; conversation?: string; of?: string }
  if (kind === 'board') return undefined
  if (kind === 'floor' || kind === 'settings' || kind === 'limits' || kind === 'renderer' || kind === 'thread' || kind === 'direct') return 'board'
  if (kind === 'card' || kind === 'collection' || kind === 'shelf' || kind === 'doc') return `floor:${project}`
  if (kind === 'conversation' || kind === 'shown' || kind === 'lines' || kind === 'file') return `card:${value.card}`
  if (kind === 'said') return `conversation:${value.conversation}`
  if (kind === 'message') return `thread:${(subject.value as { root: number }).root}`
  if (kind === 'composer') return (subject.value as { to: string }).to
  if (kind === 'section' || kind === 'subsection' || kind === 'passage') return value.of
  if (kind.startsWith('item.')) return `collection:${project}/${value.collection}`
  return ownParts(split(key).rest).instance
}

/**
 * A subject key as an ask names one: `board`, or a core kind and what it names. An extension's own kinds aren't
 * named by asks.
 */
export const SUBJECT_KEY = /^(board|(card|conversation|shown|floor|collection|shelf|item\.[a-z][a-z0-9.-]*):.+)$/

/** The floor a subject key is on, as the board holds it now; none for the board's and one the board no longer holds. */
export const projectOfKey = (board: Board, key: string): string | undefined => {
  const { kind, rest } = split(key)
  if (kind === 'floor') return rest
  if (kind === 'doc-copy') {
    const ref = documentReference(key)
    return ref && projectOfKey(board, ref.home)
  }
  if (kind === 'card' || kind === 'shown') {
    const id = kind === 'card' ? rest : rest.slice(0, rest.indexOf('/'))
    return board.floors.find((f) => f.cards.some((c) => c.id === id))?.id
  }
  if (kind === 'conversation') return board.floors.find((f) => f.cards.some((c) => c.conversations.some((v) => v.id === rest)))?.id
  if (kind === 'collection' || kind === 'shelf' || kind === 'doc' || kind.startsWith('item.')) return rest.slice(0, rest.indexOf('/'))
  if (isOwnKind(kind)) return projectOfKey(board, ownParts(rest).instance)
  return undefined
}

/**
 * The subject of a running extension's own kind `key` names: its entry in its owner's part of the subject it was found
 * in. A kind that only claims links has none on the board.
 */
const ownAt = (board: Board, kind: string, rest: string): Subject | undefined => {
  const cap = kind.slice(0, kind.indexOf('.'))
  const declared: ExtensionSubject | undefined = board.extensions.find((e) => e.provides === cap && e.state === 'started')?.subjects.find((s) => s.kind === kind)
  if (declared?.list === undefined) return undefined
  const { instance: instanceKey, entry: entryKey } = ownParts(rest)
  const instance = subjectAt(board, instanceKey)
  if (instance?.kind !== declared.in) return undefined
  const entries = ((instance.value as { x?: Record<string, Record<string, unknown>> }).x?.[cap]?.[declared.list] ?? []) as { key: string }[]
  const entry = entries.find((e) => e.key === entryKey)
  return entry && ownSubject(kind, entry, instance)
}

/**
 * The subject `key` names on the board now, as its constructor names it: a card, a conversation, a showing, an item, a
 * collection, a shelf entry, a document by home (@since 2.161) or checkout-qualified key (@since 2.164), a floor, a command's limits (@since 2.84), the board, or an entry of a running extension's own kind.
 */
export const subjectAt = (board: Board, key: string): Subject | undefined => {
  if (key === 'board') return boardSubject(board)
  const ref = documentReference(key)
  if (ref) {
    const subject = documentSubject(ref.home)
    if (!subject || !ref.checkout) return subject
    const value = subject.value as { text: string }
    return { ...subject, key, value: { ...value, text: `${value.text}?checkout=${encodeURIComponent(ref.checkout)}` } }
  }
  const { kind, rest } = split(key)
  if (kind === 'thread' && /^[1-9]\d*$/.test(rest)) return threadSubject(Number(rest))
  if (kind === 'direct' && rest) return directSubject(rest)
  const cards = board.floors.flatMap((f) => f.cards)
  if (kind === 'card') {
    const c = cards.find((c) => c.id === rest)
    return c && cardSubject(c)
  }
  if (kind === 'conversation') {
    const c = cards.find((c) => c.conversations.some((v) => v.id === rest))
    return c && conversationSubject(c, c.conversations.find((v) => v.id === rest)!)
  }
  if (kind === 'shown') {
    const slash = rest.indexOf('/')
    const c = cards.find((c) => c.id === rest.slice(0, slash))
    const s = c?.shown.find((s) => String(s.at) === rest.slice(slash + 1))
    return s && shownSubject(c!, s)
  }
  if (kind === 'floor') {
    const f = board.floors.find((f) => f.id === rest)
    return f && floorSubject(f)
  }
  if (kind === 'limits') return board.limits.map(limitsSubject).find((s) => s.key === key)
  if (isOwnKind(kind)) return ownAt(board, kind, rest)
  const slash = rest.indexOf('/')
  const floor = board.floors.find((f) => f.id === rest.slice(0, slash))
  const name = rest.slice(slash + 1)
  if (!floor) return undefined
  if (kind === 'collection') {
    const c = floor.collections.find((c) => c.id === name)
    return c && collectionSubject(floor.id, c)
  }
  if (kind === 'shelf') {
    const entry = floor.shelf?.[Number(name)]
    return entry && shelfSubject(floor.id, entry, Number(name))
  }
  if (!kind.startsWith('item.')) return undefined
  const collection = kind.slice('item.'.length)
  const item = floor.collections.find((c) => c.id === collection)?.items.find((i) => i.id === name)
  return item && itemSubject(floor.id, collection, item)
}

/** A subject's text: its `body`, or what its read path `text` reads. A subject that bears neither has none to read. @since 1.98 */
export const textOf = async (tower: { text(path: string): Promise<string> }, subject: Subject): Promise<string> => {
  const { text, body } = subject.value as Text
  if (body !== undefined) return body
  if (text === undefined) throw new Error(`${subject.key} bears no text: a command that reads it accepts the types of subjects that do`)
  return tower.text(text)
}
