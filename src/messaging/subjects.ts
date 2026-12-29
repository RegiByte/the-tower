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
}

/** The subject keys a message names, inline and as sources, each subject once in the order first named. */
export const subjectKeysOf = (m: Pick<Message, 'text' | 'refs'>): SubjectKey[] => {
  const keys = [...inlineKeysIn(m.text), ...(m.refs ?? []).flatMap((r) => (r.t === 'subject' ? [r.id] : r.t === 'message' ? [`message:${r.m}`] : []))]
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
 * extension's own kind no running extension declares.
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
    const declares = board.extensions.some((e) => e.provides === cap && e.state === 'started' && e.subjects.some((s) => s.kind === kind))
    if (!declares) return undefined
  }
  const found = subjectAt(board, subject)
  if (!found) return view(rest || subject, { gone: kind.startsWith('item.') ? 'it is no longer kept' : 'the board no longer holds it' })
  const tag = kind.startsWith('item.') ? (found.value as { tag: string }).tag : undefined
  return view(boardName(found, read), tag ? { open: `tower read ${tag}` } : {})
}

/** Every subject a message names, as it is now; none when it names none. */
export const subjectViews = (m: Pick<Message, 'text' | 'refs'>, reads: SubjectReads): SubjectView[] =>
  subjectKeysOf(m).flatMap((read) => subjectViewOf(read, reads) ?? [])
