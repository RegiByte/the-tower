/**
 * What the subjects a message names stand for now (decision `typed-references`): each key in its words' `tower:` links
 * and in its sources, read against the log, the cards, the checkouts and the board when a read is answered, never
 * stored. A thing that went away keeps its key and says why it is gone; a kind nothing here knows is left out, so a
 * reader shows its label.
 */
import { existsSync, statSync } from 'node:fs'
import path from 'node:path'
import type { Board, Card } from '../bridge/board.ts'
import { documentReference } from '../shared/document-key.ts'
import { isOwnKind, subjectAt, type Subject } from '../shared/subjects.ts'
import { Marked, type Tokens } from 'marked'
import { isBadKey, keyOfHref, REF_SCHEME, subjectKey, type SubjectKey } from '../shared/subject-keys.ts'
import { MAIN_CHECKOUT, worktreePath } from '../shared/repos.ts'
import type { Message } from './facts.ts'
import { messageLabel } from './keys.ts'
import type { Party, SubjectView } from './reads.ts'

const reading = new Marked({ breaks: true })

/**
 * The keys of the inline references in a message's words, as written, each once, in the order first written: the
 * links of the `tower:` scheme as markdown reads them, so one in a code span or a fence is only text.
 */
export const inlineKeysIn = (text: string): string[] => {
  if (!text.includes(REF_SCHEME)) return []
  const keys: string[] = []
  reading.walkTokens(reading.lexer(text), (token) => {
    const key = token.type === 'link' ? keyOfHref((token as Tokens.Link).href) : undefined
    if (key !== undefined) keys.push(key)
  })
  return [...new Set(keys)]
}

/** What the resolver reads, each lookup made only when a message names a subject that needs it. */
export type SubjectReads = {
  party: (w: string) => Party
  /** The author of message `n`, none for a number the log doesn't hold. */
  author: (n: number) => string | undefined
  /** The card of any session the tower holds, live or archived. */
  card: (session: string) => Card | undefined
  /** The main checkout of a floor's repo, its real path. */
  root: (floor: string, repo: string) => string | undefined
  /** The current copy of a document key (`doc:` or `doc-copy:`): its file and where it is. */
  document: (key: string) => { file?: string; where?: string; gone?: string }
  board: () => Board
  /** The URL patterns running extensions claim, in resolved order. */
  claims: () => readonly Claim[]
  /** What the extension owning `kind` says of these keys now, through its `views`; none when it has none. */
  views: (kind: string, keys: string[]) => Record<string, { name?: string; badges?: SubjectView['badges'] }> | undefined
}

/** A URL pattern an extension's subject kind claims (`links`): `kind` is `<cap>.<kind>`, `at` where its subjects sit. */
export type Claim = { kind: string; at: string; pattern: RegExp }

/** A claim read from a `links` pattern: each `:name` segment one segment of any URL it matches, a query or fragment after allowed. */
export const claimOf = (kind: string, at: string, link: string): Claim => {
  const { host, pathname } = new URL(link.replace(/\/:([a-z]+)/g, '/__$1__'))
  const path = pathname.split('/').slice(1).map((s) => (/^__[a-z]+__$/.test(s) ? '([^/?#]+)' : s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  return { kind, at, pattern: new RegExp(`^https://(${host.replace(/\./g, '\\.')})/${path.join('/')}/?(?:[?#].*)?$`) }
}

/**
 * The key a claimed URL reads as, `<kind>:<at>/<host>/<each :name's segment>`, its segments as the URL writes them,
 * still percent-encoded, as a subject key keeps what a URL needs encoded; or none when no claim takes it: the first claim
 * in resolved order wins.
 */
export const claimedKey = (href: string, claims: readonly Claim[]): string | undefined => {
  for (const c of claims) {
    const found = c.pattern.exec(href)
    if (found) return `${c.kind}:${c.at}/${found.slice(1).join('/')}`
  }
  return undefined
}

/** The links a message's words make, as markdown reads them, and its link sources: each URL once. */
const linksOf = (m: Pick<Message, 'text' | 'refs'>): string[] => {
  const hrefs: string[] = []
  if (m.text.includes('https://')) reading.walkTokens(reading.lexer(m.text), (token) => void (token.type === 'link' && hrefs.push((token as Tokens.Link).href)))
  for (const r of m.refs ?? []) if (r.t === 'link') hrefs.push(r.href)
  return [...new Set(hrefs)]
}

/** Each of `hrefs` a claim takes, with the subject key it reads as, in the order given. */
const claimedAmong = (hrefs: readonly string[], claims: readonly Claim[]): Claimed[] =>
  claims.length ? hrefs.flatMap((link) => {
    const key = claimedKey(link, claims)
    return key === undefined ? [] : [{ key, link }]
  }) : []

/** A URL a claim takes, and the subject key it reads as. */
type Claimed = { key: string; link: string }

/** The URLs in a message that a claim takes, by the subject key each reads as: the first URL of a subject when several name it. */
export const claimedIn = (m: Pick<Message, 'text' | 'refs'>, claims: readonly Claim[]): Map<string, string> => {
  const found = new Map<string, string>()
  for (const { key, link } of claimedAmong(linksOf(m), claims)) if (!found.has(key)) found.set(key, link)
  return found
}

/** The subject keys a message names, inline and as sources, each subject once in the order first named. */
export const subjectKeysOf = (m: Pick<Message, 'text' | 'refs'>): SubjectKey[] =>
  keysRead([...inlineKeysIn(m.text), ...(m.refs ?? []).flatMap((r) => (r.t === 'subject' ? [r.id] : r.t === 'message' ? [`message:${r.m}`] : []))])

/** Subject keys as written, each read, those that don't read left out, each subject once in the order first named. */
const keysRead = (keys: readonly string[]): SubjectKey[] => {
  const seen = new Set<string>()
  return keys.flatMap((key) => {
    const read = subjectKey(key)
    if (isBadKey(read) || seen.has(read.subject)) return []
    seen.add(read.subject)
    return [read]
  })
}

const NO_SESSION = 'no session the tower holds has that id'

/** A worker's file, `<repo>/<path>` of `card`'s checkout: its absolute path, or why it can't be read. */
const checkoutFile = (reads: SubjectReads, card: Card, repo: string, file: string): { file: string } | { gone: string } => {
  const root = reads.root(card.project, repo)
  if (!root) return { gone: `${card.project} has no repo ${repo}` }
  const worktree = card.checkout !== MAIN_CHECKOUT
  if (worktree && card.worktree?.gone) return { gone: 'its worktree was removed' }
  const dir = worktree ? worktreePath(root, card.checkout) : root
  if (worktree && !existsSync(dir)) return { gone: 'its worktree was removed' }
  const at = path.join(dir, ...file.split('/'))
  return statSync(at, { throwIfNoEntry: false })?.isFile() ? { file: at } : { gone: 'the file is gone' }
}

/** Where a worker's file is, said only for a worktree: one in a main checkout is where every reader's is. */
const whereOfCard = (card: Card) => (card.checkout === MAIN_CHECKOUT ? {} : { where: `in ${card.callsign}’s worktree` })

/** The name a person knows a board subject by: a kept item by its tag, a floor or a collection by its id, an entry by its title. */
const boardName = (subject: Subject, read: SubjectKey): string => {
  const value = subject.value as { tag?: string; title?: string; name?: string; label?: string; id?: string }
  return value.tag ?? value.title ?? value.name ?? value.label ?? value.id ?? read.subject
}

/**
 * The subject `read` names, as a reader draws and opens it now, or undefined for a kind nothing here knows: an
 * extension's own kind no running extension declares. One of an own kind its `views` name is drawn by that name and
 * badged by them, whether the board holds it or not; one of a kind that only claims links, which the board holds none
 * of, and that its views leave out, by its key below where it sits, as a claimed link by its URL; one of an own kind the
 * board no longer holds, by its key below where it sat.
 */
export const subjectViewOf = (read: SubjectKey, reads: SubjectReads): SubjectView | undefined => {
  const { kind, subject } = read
  const rest = subject.slice(kind.length + 1)
  const view = (name: string, more: Omit<SubjectView, 'key' | 'kind' | 'name'> = {}): SubjectView => ({ key: subject, kind, name, ...more })
  switch (kind) {
    case 'message':
    case 'thread': {
      const n = Number(rest)
      const author = reads.author(n)
      const name = kind === 'thread' ? `thread ${messageLabel(n)}` : messageLabel(n)
      return author === undefined ? view(name, { gone: 'the log holds no such message' }) : view(name, { where: `by ${reads.party(author).name}`, open: `tower m read ${messageLabel(n)}` })
    }
    case 'card':
    case 'direct': {
      const card = reads.card(rest)
      if (!card) return view(rest, { gone: NO_SESSION })
      const name = reads.party(rest).name
      return kind === 'card'
        ? view(card.callsign, { ...(!card.onDuty && { where: 'off duty' }), open: `tower agent ${card.callsign}` })
        : view(name, { where: 'direct messages', open: `tower m read @${name}` })
    }
    case 'shown': {
      const slash = rest.indexOf('/')
      const card = reads.card(rest.slice(0, slash))
      if (!card) return view(rest, { gone: NO_SESSION })
      const s = card.shown.find((s) => String(s.at) === rest.slice(slash + 1))
      if (!s) return view(rest, { where: `shown by ${card.callsign}`, gone: `${card.callsign} showed nothing at that moment` })
      const name = s.title ?? (s.kind === 'file' ? path.basename(s.target) : s.target)
      const gone = s.kind === 'file' && !existsSync(s.target) ? { gone: 'its file is gone' } : {}
      return view(name, { where: `shown by ${card.callsign}`, open: s.target, ...gone })
    }
    case 'doc':
    case 'doc-copy': {
      const home = documentReference(subject)!.home
      const { file, where, gone } = reads.document(subject)
      return view(path.basename(home), { ...(where && { where }), ...(gone ? { gone } : { open: file }) })
    }
    case 'file':
    case 'lines': {
      const [session, repo, ...parts] = rest.replace(/#\d+-\d+$/, '').split('/')
      const card = reads.card(session!)
      const name = parts.at(-1)!
      if (!card) return view(name, { gone: NO_SESSION })
      const at = checkoutFile(reads, card, repo!, parts.join('/'))
      return view(name, { ...whereOfCard(card), ...('gone' in at ? at : { open: at.file }) })
    }
  }
  const board = reads.board()
  if (isOwnKind(kind)) {
    const cap = kind.slice(0, kind.indexOf('.'))
    const declared = board.extensions.find((e) => e.provides === cap && e.state === 'started')?.subjects.find((s) => s.kind === kind)
    if (!declared) return undefined
    const { name, badges } = reads.views(kind, [subject])?.[subject] ?? {}
    if (declared.list === undefined || name !== undefined) return view(name ?? rest.slice(rest.indexOf('/') + 1), badges?.length ? { badges } : {})
  }
  const found = subjectAt(board, subject)
  if (!found) return view(isOwnKind(kind) ? rest.slice(rest.indexOf('/') + 1) : rest || subject, { gone: kind.startsWith('item.') ? 'it is no longer kept' : 'the board no longer holds it' })
  const tag = kind.startsWith('item.') ? (found.value as { tag: string }).tag : undefined
  return view(boardName(found, read), tag ? { open: `tower read ${tag}` } : {})
}

/**
 * The subjects the URLs a claim takes name, one per URL, each kind's `views` asked once for its keys: its name and
 * badges as the extension says, else the URL without its scheme, so a reader draws at least the link.
 */
const claimedViews = (claimed: readonly Claimed[], reads: SubjectReads): SubjectView[] => {
  const byKind = Map.groupBy(claimed, ({ key }) => key.slice(0, key.indexOf(':')))
  return [...byKind].flatMap(([kind, found]) => {
    const said = reads.views(kind, [...new Set(found.map(({ key }) => key))]) ?? {}
    return found.map(({ key, link }) => {
      const { name, badges } = said[key] ?? {}
      return { key, kind, name: name ?? link.replace(/^https:\/\//, ''), link, ...(badges?.length && { badges }) }
    })
  })
}

/** The subjects keys name, as they are now, then those of the claimed URLs no key names already. */
const viewsNamed = (keys: readonly SubjectKey[], claimed: readonly Claimed[], reads: SubjectReads): SubjectView[] => {
  const named = keys.flatMap((read) => subjectViewOf(read, reads) ?? [])
  const keyed = new Set(named.map((view) => view.key))
  return [...named, ...claimedViews(claimed.filter(({ key }) => !keyed.has(key)), reads)]
}

/** Every subject a message names, as it is now, and every URL in it a claim takes; none when it names none. */
export const subjectViews = (m: Pick<Message, 'text' | 'refs'>, reads: SubjectReads): SubjectView[] =>
  viewsNamed(subjectKeysOf(m), [...claimedIn(m, reads.claims())].map(([key, link]) => ({ key, link })), reads)

/**
 * The subjects of something drawn outside a message, a document a worker showed or a shelf keeps: each of `keys` as
 * it is now, and each of `links` a claim takes, one view per URL, so every link a reader drew can be named and badged.
 */
export const subjectsNamed = (keys: readonly string[], links: readonly string[], reads: SubjectReads): SubjectView[] =>
  viewsNamed(keysRead(keys), claimedAmong([...new Set(links)], reads.claims()), reads)
