/**
 * Which keys are homes of messaging that every reader shares, read the same by the writer, the Inbox and Messages: a
 * channel, a document, a path, or a subject home, a subject of an extension's own kind that declares `threads`
 * (decision `messaging-documents`). Only a running extension's declaration makes a home; whether the subject it names
 * still exists is never asked, as for a reference.
 */
import type { Board } from '../bridge/board.ts'
import { placeOf } from '../messaging/keys.ts'
import type { ExtensionSubject } from './extensions.ts'
import { subjectAt } from './subjects.ts'
import { isBadKey, SESSION, subjectKey } from './subject-keys.ts'

/** The own kinds, `<cap>.<kind>`, whose subjects are homes, each with where its subjects sit (`in`). @since 2.206 */
export type ThreadKinds = ReadonlyMap<string, ExtensionSubject['in']>

/** The own kinds whose subjects are homes: each started extension's that declares `threads`. @since 2.206 */
export const threadKinds = (board: Pick<Board, 'extensions'>): ThreadKinds =>
  new Map(board.extensions.flatMap((e) => (e.state === 'started' ? e.subjects.filter((s) => s.threads).map((s) => [s.kind, s.in] as const) : [])))

/** What follows the kind's colon in a key of a subject sitting in each place: the subject it was found in, then its entry. */
const AFTER_KIND: Record<ExtensionSubject['in'], RegExp> = {
  board: /^board\/./,
  floor: /^floor:[^/]+\/./,
  card: new RegExp(`^card:${SESSION}/.`),
}

/** A key of `kind`, whose subjects sit in `at`, as its form is written in a refusal's fix. */
export const homeForm = (kind: string, at: ExtensionSubject['in']): string =>
  ({ board: `${kind}:board/<entry>`, floor: `${kind}:floor:<floor>/<entry>`, card: `${kind}:card:<session>/<entry>` })[at]

/**
 * Whether `key` is a subject home: a key of one of `kinds` that reads, naming its subject whole, with no `#place`,
 * in its kind's form: where its subjects sit, then its entry. Its shape is asked, never whether it exists. @since 2.206
 */
export const isSubjectHome = (key: string, kinds: ThreadKinds): boolean => {
  const read = subjectKey(key)
  if (isBadKey(read) || read.place !== undefined) return false
  const at = kinds.get(read.kind)
  return at !== undefined && AFTER_KIND[at].test(read.subject.slice(read.kind.length + 1))
}

/**
 * Whether `home` is shared by every reader, so anyone can follow it and mark it seen: a channel, a document, a path or
 * a subject home of `kinds`; never an inbox, a thread or the direct messages with a worker. @since 2.206
 */
export const isSharedHome = (home: string, kinds: ThreadKinds): boolean => {
  const { t } = placeOf(home)
  return t === 'channel' || t === 'doc' || t === 'path' || (t === 'subject' && isSubjectHome(home, kinds))
}

/**
 * The subject a message written at `home` is about, when `home` is a subject home and `board` holds its subject (a
 * checkout's review while git knows the checkout): what a message pending for the user opens wherever it is drawn.
 * @since 2.%NEXT:tower%
 */
export const heldSubjectHome = (board: Board, home: string): string | undefined =>
  isSubjectHome(home, threadKinds(board)) && subjectAt(board, home) ? home : undefined
