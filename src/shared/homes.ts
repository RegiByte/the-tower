/**
 * Which keys are homes of messaging that every reader shares, read the same by the writer, the Inbox and Messages: a
 * channel, a document, a path, or a subject home, a subject of an extension's own kind that declares `threads`
 * (decision `messaging-documents`). Only a running extension's declaration makes a home; whether the subject it names
 * still exists is never asked, as for a reference.
 */
import type { Board } from '../bridge/board.ts'
import { placeOf } from '../messaging/keys.ts'
import { isBadKey, subjectKey } from './subject-keys.ts'

/** The own kinds, `<cap>.<kind>`, whose subjects are homes: each started extension's that declares `threads`. @since 2.%NEXT:tower% */
export const threadKinds = (board: Pick<Board, 'extensions'>): ReadonlySet<string> =>
  new Set(board.extensions.flatMap((e) => (e.state === 'started' ? e.subjects.filter((s) => s.threads).map((s) => s.kind) : [])))

/** Whether `key` is a subject home: a key of one of `kinds` that reads, naming its subject whole, with no `#place`. @since 2.%NEXT:tower% */
export const isSubjectHome = (key: string, kinds: ReadonlySet<string>): boolean => {
  const read = subjectKey(key)
  return !isBadKey(read) && kinds.has(read.kind) && read.place === undefined
}

/**
 * Whether `home` is shared by every reader, so anyone can follow it and mark it seen: a channel, a document, a path or
 * a subject home of `kinds`; never an inbox, a thread or the direct messages with a worker. @since 2.%NEXT:tower%
 */
export const isSharedHome = (home: string, kinds: ReadonlySet<string>): boolean => {
  const { t } = placeOf(home)
  return t === 'channel' || t === 'doc' || t === 'path' || (t === 'subject' && isSubjectHome(home, kinds))
}
