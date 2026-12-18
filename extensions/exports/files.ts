import { createHash } from 'node:crypto'
import { mediaTypeOf } from '/lib/files.js'
import { Marked } from 'marked'
import type { history } from './history.ts'

type History = ReturnType<typeof history>

export type Kind = 'markdown' | 'image' | 'text' | 'html' | 'other'
export type State = 'current' | 'changed' | 'missing' | 'unreadable'

/** A file a worker showed, as the selection it was shown in reaches it: every showing in that selection, newest last. */
export type Shown = {
  /** When the worker last showed it, in any turn: what `changed` is told against, whatever the selection. */
  lastShownAt: number
  handle: string
  kind: Kind
  mediaType: string
  target: string
  name: string
  where: string
  titles: string[]
  showings: { n: number; at: number }[]
  /** The session whose showing serves the file: the latest. */
  session: string
}

/** What the file is now, read through the session's showing: `modifiedAt` undefined once it is gone, `error` what the tower answered when it couldn't read it. */
export type Found = { modifiedAt?: number; size?: number; text?: string; error?: string }

export type Document = Omit<Shown, 'session' | 'lastShownAt'> & {
  state: State
  selectable: boolean
  modifiedAt?: number
  size?: number
  version?: string
  dependencies?: string[]
  thumbnail?: string
  /** Why an unreadable file can't be read, in the tower's words. */
  problem?: string
}

const TEXT_TYPES = new Set(['application/json', 'application/x-ndjson'])

export const handleOf = (target: string) => 'd' + createHash('sha256').update(target).digest('hex').slice(0, 7)

export const kindOf = (mediaType: string): Kind =>
  mediaType === 'text/markdown' ? 'markdown'
    : mediaType === 'text/html' ? 'html'
      : mediaType.startsWith('image/') ? 'image'
        : mediaType.startsWith('text/') || TEXT_TYPES.has(mediaType) ? 'text'
          : 'other'

/** Whether the file's text is what an export carries: the core reads only text files for an extension. */
export const readsText = (kind: Kind) => kind === 'markdown' || kind === 'text'

const basename = (target: string) => target.slice(target.lastIndexOf('/') + 1)

const commonPrefix = (a: string[], b: string[]) => {
  let k = 0
  while (k < a.length && k < b.length && a[k] === b[k]) k++
  return k
}

/**
 * Each target named by its basename and as few of its folders as tell it apart from the other files of its name, never
 * a folder at or above what it shares with them (their common ancestor) nor the home folder, which holds the user's
 * name. A file that is told apart only by sitting higher is named from that ceiling: `~/<name>` directly in the home
 * folder, `./<name>` directly in the shared one.
 */
export const placesOf = (targets: string[], home: string): Map<string, string> => {
  const homeParts = home.split('/').filter(Boolean)
  const parts = new Map(targets.map((t) => [t, t.split('/').filter(Boolean)]))
  return new Map(targets.map((target) => {
    const own = parts.get(target)!
    const others = targets.filter((t) => t !== target && basename(t) === basename(target)).map((t) => parts.get(t)!)
    const atHome = target.startsWith(home + '/') ? homeParts.length : 0
    const shared = others.length ? Math.min(...others.map((o) => commonPrefix(own, o))) : own.length - 1
    const ceiling = Math.max(shared, atHome)
    for (let depth = 1; depth <= own.length - ceiling; depth++) {
      const tail = own.slice(-depth).join('/')
      if (!others.some((o) => o.slice(-depth).join('/') === tail)) return [target, tail]
    }
    return [target, (atHome > 0 && ceiling === atHome ? '~/' : './') + own.slice(ceiling).join('/')]
  }))
}

/** When each file shown in the given turns was last shown, by path. */
export const lastShown = (entries: History): Map<string, number> => {
  const last = new Map<string, number>()
  for (const { turn } of entries) for (const s of turn.steps) if (s.t === 'shown' && s.kind === 'file') last.set(s.target, Math.max(s.at, last.get(s.target) ?? 0))
  return last
}

/**
 * The files shown in the given turns, once each by target, in the order of their first showing, each named as `places`
 * names it and last shown as `last` says, both read over the whole worker. Addresses and links are no files.
 */
export const shownIn = (entries: History, places: ReadonlyMap<string, string>, last: ReadonlyMap<string, number>): Shown[] => {
  const byTarget = new Map<string, Omit<Shown, 'where' | 'lastShownAt'>>()
  for (const { n, session, turn } of entries) {
    for (const step of turn.steps) {
      if (step.t !== 'shown' || step.kind !== 'file') continue
      const mediaType = mediaTypeOf(step.target)
      const seen = byTarget.get(step.target) ?? {
        handle: handleOf(step.target), kind: kindOf(mediaType), mediaType, target: step.target,
        name: basename(step.target), titles: [], showings: [], session,
      }
      if (step.title !== undefined && !seen.titles.includes(step.title)) seen.titles.push(step.title)
      seen.showings.push({ n, at: step.at })
      seen.session = session
      byTarget.set(step.target, seen)
    }
  }
  return [...byTarget.values()].map((s) => ({ ...s, where: places.get(s.target)!, lastShownAt: last.get(s.target)! }))
}

const parser = new Marked()

/** The images a markdown file embeds by a relative path: what it needs beside it, never fetched. */
export const dependenciesOf = (text: string): string[] => {
  const found = new Set<string>()
  parser.walkTokens(parser.lexer(text), (token) => {
    if (token.type === 'image' && !/^(?:[a-z][a-z0-9+.-]*:|\/|#)/i.test(token.href)) found.add(token.href)
  })
  return [...found]
}

/**
 * A shown file as an export offers it. Changed: modified after the worker last showed it, as its modification time tells;
 * what it held when shown is not kept anywhere. Html is listed but not yet exported. Its size is the one the tower lists
 * it with. Its text, when read, gives a version by content and a markdown file's dependencies; unread, it is versioned
 * by its modification time.
 */
export const documentOf = (shown: Shown, found: Found): Document => {
  const { session, lastShownAt, ...rest } = shown
  const state: State = found.error !== undefined ? 'unreadable' : found.modifiedAt === undefined ? 'missing' : found.modifiedAt > lastShownAt ? 'changed' : 'current'
  const version = found.modifiedAt === undefined || found.error !== undefined ? undefined
    : found.text !== undefined ? 'h' + createHash('sha256').update(found.text).digest('hex').slice(0, 12)
      : 'm' + found.modifiedAt
  return {
    ...rest,
    state,
    selectable: (state === 'current' || state === 'changed') && shown.kind !== 'html',
    ...(found.error !== undefined && { problem: found.error }),
    ...(found.modifiedAt !== undefined && { modifiedAt: found.modifiedAt }),
    ...(found.size !== undefined && { size: found.size }),
    ...(version !== undefined && { version }),
    ...(shown.kind === 'markdown' && found.text !== undefined && { dependencies: dependenciesOf(found.text) }),
    ...(shown.kind === 'image' && { thumbnail: `/thumbnail/${session}${shown.target}` }),
  }
}

/** A showing's title that names no path: one that does would write the path into the export. */
export const pathless = (title: string) => !/[\\/]/.test(title)

/**
 * A shown file as a refusal names it: by the first title it was shown with that holds no path, as the picker's card
 * names it, its folder hint and handle beside.
 */
export const nameOf = (d: Pick<Shown, 'titles' | 'where' | 'handle'>) => {
  const title = d.titles.find(pathless)
  return title === undefined ? `${d.where} (${d.handle})` : `${title} (${d.where}, ${d.handle})`
}

/** What a selection of documents was when read, each by its handle, version and state, which the export writes: a save given it is refused once any of them has changed since. */
export const sealOf = (documents: Pick<Document, 'handle' | 'version' | 'state'>[]) =>
  documents.map((d) => d.handle + '.' + (d.version ?? '') + '.' + d.state).sort().join(',')

/** The handles whose version differs between two seals, or that only one of them holds. */
export const unsealed = (seal: string, now: string) => {
  const was = seal.split(',').filter(Boolean), is = now.split(',').filter(Boolean)
  const differ = [...was.filter((e) => !is.includes(e)), ...is.filter((e) => !was.includes(e))]
  return [...new Set(differ.map((entry) => entry.split('.', 1)[0]))]
}
