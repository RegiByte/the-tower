import { createHash } from 'node:crypto'
import { mediaTypeOf } from '/lib/files.js'
import { Marked } from 'marked'
import type { history } from './history.ts'

type History = ReturnType<typeof history>

export type Kind = 'markdown' | 'image' | 'text' | 'html' | 'other'
export type State = 'current' | 'changed' | 'missing' | 'unreadable'

/** A file a worker showed, as the selection it was shown in reaches it: every showing in that selection, newest last. */
export type Shown = {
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
export type Found = { modifiedAt?: number; text?: string; error?: string }

export type Document = Omit<Shown, 'session'> & {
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

/**
 * Each target named by its basename and as few of its folders as tell it apart from the others' names, never naming the
 * home folder itself, which holds the user's name: a file directly in it, named by every folder it has there, is `~/<name>`.
 */
export const placesOf = (targets: string[], home: string): Map<string, string> => {
  const under = (t: string) => t.startsWith(home + '/')
  const parts = new Map(targets.map((t) => [t, (under(t) ? t.slice(home.length) : t).split('/').filter(Boolean)]))
  return new Map(targets.map((target) => {
    const own = parts.get(target)!
    for (let depth = 1; depth <= own.length; depth++) {
      const tail = own.slice(-depth).join('/')
      if (!targets.some((other) => other !== target && parts.get(other)!.slice(-depth).join('/') === tail)) return [target, tail]
    }
    return [target, (under(target) ? '~/' : '/') + own.join('/')]
  }))
}

/** Every file shown in the given turns, by path. */
export const shownFiles = (entries: History): string[] =>
  [...new Set(entries.flatMap(({ turn }) => turn.steps.flatMap((s) => s.t === 'shown' && s.kind === 'file' ? [s.target] : [])))]

/**
 * The files shown in the given turns, once each by target, in the order of their first showing, each named as `places`
 * names it. Addresses and links are no files.
 */
export const shownIn = (entries: History, places: ReadonlyMap<string, string>): Shown[] => {
  const byTarget = new Map<string, Omit<Shown, 'where'>>()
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
  return [...byTarget.values()].map((s) => ({ ...s, where: places.get(s.target)! }))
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
 * A shown file as an export offers it. Changed: modified after its last showing, as its modification time tells; what it
 * held when shown is not kept anywhere. Html is listed but not yet exported.
 */
export const documentOf = (shown: Shown, found: Found): Document => {
  const { session, ...rest } = shown
  const last = shown.showings.at(-1)!.at
  const state: State = found.error !== undefined ? 'unreadable' : found.modifiedAt === undefined ? 'missing' : found.modifiedAt > last ? 'changed' : 'current'
  const version = found.modifiedAt === undefined || found.error !== undefined ? undefined
    : found.text !== undefined ? 'h' + createHash('sha256').update(found.text).digest('hex').slice(0, 12)
      : 'm' + found.modifiedAt
  return {
    ...rest,
    state,
    selectable: (state === 'current' || state === 'changed') && shown.kind !== 'html',
    ...(found.error !== undefined && { problem: found.error }),
    ...(found.modifiedAt !== undefined && { modifiedAt: found.modifiedAt }),
    ...(found.text !== undefined && { size: Buffer.byteLength(found.text) }),
    ...(version !== undefined && { version }),
    ...(shown.kind === 'markdown' && found.text !== undefined && { dependencies: dependenciesOf(found.text) }),
    ...(shown.kind === 'image' && { thumbnail: `/thumbnail/${session}${shown.target}` }),
  }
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
