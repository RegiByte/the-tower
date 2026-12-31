/**
 * What points at a key (decision `messaging-refs`): the messages whose thread is homed on it, whose sources or inline
 * `tower:` links name it, whose current labels point at it, or whose words mention it where a reader draws the mention as a
 * link. Read from the log when asked, never indexed or stored. Pure: what it reads beyond the message is given.
 */
import path from 'node:path'
import { referencedIn } from '../shared/references.ts'
import { isBadKey, subjectKey, type SubjectKey } from '../shared/subject-keys.ts'
import type { Message, Ref } from './facts.ts'
import type { Label } from './fold.ts'
import { messageLabel, placeOf } from './keys.ts'
import { claimedIn, claimedKey, inlineKeysIn, type Claim } from './subjects.ts'
import type { Party, RefWay } from './reads.ts'

/** What a message's pointers are read against: the log, the channels, the documents and the cards as they are now. */
export type PointerReads = {
  isMessage: (n: number) => boolean
  /** A channel's home by its current name. */
  channel: (name: string) => string | undefined
  /** The homes of the documents a message's words name, as its read gives them (`MessageView.documents`), each with its word. */
  documents: (m: Message) => { word: string; home: string }[]
  claims: readonly Claim[]
  /** The floor a session's checkout is on. */
  floorOf: (session: string) => string | undefined
  party: (w: string) => Party
}

/** A key a pointer names, as the read takes it back: a ref's message as `message:<n>`, a claimed URL as its kind's key. */
const refKey = (ref: Ref, claims: readonly Claim[]): string | undefined =>
  ref.t === 'subject' ? ref.id : ref.t === 'message' ? `message:${ref.m}` : claimedKey(ref.href, claims)

/** The place a pointer names inside what it names: a key's `#place`, a `lines:` key's range. */
const placeIn = (key: string): { place?: string } => {
  const read = subjectKey(key)
  if (isBadKey(read)) return {}
  const place = read.kind === 'lines' ? /#(\d+-\d+)$/.exec(read.subject)?.[1] : read.place
  return place === undefined ? {} : { place }
}

/**
 * Every way message `m` points at something, each with the key it names: its sources, its inline `tower:` links, its
 * labels' refs, the messages, channels and documents its words mention where a reader links them, and the URLs in it a
 * claim takes. A mention of a message or channel there isn't, or a URL no claim takes, points at nothing.
 */
export const pointersOf = (m: Message, labels: ReadonlyMap<string, Label> | undefined, reads: PointerReads): RefWay[] => {
  const ways: RefWay[] = []
  for (const ref of m.refs ?? []) {
    const key = refKey(ref, reads.claims)
    if (key === undefined) continue
    ways.push(ref.t === 'link' ? { how: 'link', key, link: ref.href } : { how: 'source', key, ...placeIn(key), ...(ref.quote !== undefined && { quote: ref.quote }) })
  }
  for (const key of inlineKeysIn(m.text)) ways.push({ how: 'inline', key, ...placeIn(key) })
  for (const [word, label] of labels ?? []) {
    const key = label.ref && refKey(label.ref, reads.claims)
    if (key !== undefined) ways.push({ how: 'label', key, word, by: reads.party(label.w), ...placeIn(key) })
  }
  const { messages, channels } = referencedIn(m.text)
  for (const n of messages) if (reads.isMessage(n)) ways.push({ how: 'mention', key: `message:${n}`, word: messageLabel(n) })
  for (const name of channels) {
    const home = reads.channel(name)
    if (home !== undefined) ways.push({ how: 'mention', key: home, word: `#${name}` })
  }
  for (const { word, home } of reads.documents(m)) ways.push({ how: 'mention', key: home, word })
  const linked = new Set(ways.flatMap((w) => (w.how === 'link' ? [w.key] : [])))
  for (const [key, link] of claimedIn({ text: m.text }, reads.claims)) if (!linked.has(key)) ways.push({ how: 'link', key, link })
  return ways
}

/**
 * The keys a pointer's key counts under: its subject, without a place; a worker's lines also under their file, and a
 * worker's file or a document's copy also under the document's home on its floor, as one discussion holds every copy.
 */
export const countsUnder = (key: string, floorOf: PointerReads['floorOf']): string[] => {
  const read = subjectKey(key)
  if (isBadKey(read)) return [key]
  const rest = read.subject.slice(read.kind.length + 1)
  if (read.kind === 'doc-copy') return [read.subject, `doc:${rest.slice(rest.indexOf('/') + 1)}`]
  if (read.kind !== 'file' && read.kind !== 'lines') return [read.subject]
  const [session, ...file] = rest.replace(/#\d+-\d+$/, '').split('/')
  const floor = floorOf(session!)
  return [read.subject, ...(read.kind === 'lines' ? [`file:${session}/${file.join('/')}`] : []), ...(floor === undefined ? [] : [`doc:${floor}/${file.join('/')}`])]
}

/** A key the read can be asked about, as the reads name it: a subject key without its place, or a channel's, an inbox's or a path's home. */
export type Asked = { key: string; read?: SubjectKey }

/** What a key as asked is read against: the channels by name, the claims, and a document's home by its absolute path. */
export type AskReads = Pick<PointerReads, 'channel' | 'claims'> & { pathHome: (file: string) => string | undefined }

/**
 * A key as asked, read: `m412` as `message:412`, `#releases` as its channel's home, an absolute path as its document's
 * home, a URL a claim takes as its kind's key; or why it can't be asked about, with its fix.
 */
export const askedOf = (word: string, reads: AskReads): Asked | { error: string } => {
  const number = /^m([1-9]\d*)$/.exec(word)
  if (number) return askedOf(`message:${number[1]}`, reads)
  if (word.startsWith('#')) {
    const home = reads.channel(word.slice(1))
    return home === undefined ? { error: `No channel is named ${word}: \`tower m channels\` lists them` } : { key: home }
  }
  if (word.startsWith('/')) {
    const home = reads.pathHome(word)
    return home === undefined ? { error: `${word} is no document the tower can name: name a file by its absolute path` } : askedOf(home, reads)
  }
  if (/^https?:\/\//.test(word)) {
    const key = claimedKey(word, reads.claims)
    return key === undefined ? { error: `No running extension claims ${word}: only a URL an extension's \`links\` claims is a subject. Ask about the subject key it names` } : askedOf(key, reads)
  }
  const place = placeOf(word).t
  if (place === 'channel' || place === 'inbox' || place === 'path') return { key: word }
  const read = subjectKey(word)
  if (isBadKey(read)) return { error: `${read.message}: ${read.fix}` }
  return { key: read.subject, read }
}

/** The longest run of a key's words a message's line holds as written, whatever the key's encoding: a substring every line naming it has. */
const longestRun = (words: string) => words.split(/[%\s()#<>[\]]+/).reduce((a, b) => (b.length > a.length ? b : a), '')

/**
 * What a log line pointing at `asked` must hold somewhere, any one of these: a cheap test that leaves only the lines
 * `pointersOf` must read. The key itself for a source or a `tower:` link; `m412` and `"m":412` for a message; `#name` for
 * a channel; a document's file name, which its path words and its worker's files and lines all hold; for a claimed
 * kind's key, its last segment, which the URL holds as written.
 */
export const needlesOf = (asked: Asked, channelName: (home: string) => string | undefined, claims: readonly Claim[]): string[] => {
  const { key, read } = asked
  const place = placeOf(key)
  if (place.t === 'channel') {
    const name = channelName(key)
    return [key, ...(name === undefined ? [] : [`#${name}`])]
  }
  if (place.t === 'path') return [path.basename(key)]
  if (!read) return [key]
  const rest = read.subject.slice(read.kind.length + 1)
  if (read.kind === 'message') return [read.subject, `m${rest}`, `"m":${rest}`]
  if (read.kind === 'doc' || read.kind === 'doc-copy' || read.kind === 'file') return [path.basename(rest)]
  if (claims.some((c) => c.kind === read.kind)) return [rest.slice(rest.lastIndexOf('/') + 1)]
  return [longestRun(rest)]
}

/** One way a message points at `asked`, or none: the ways whose key counts under it. */
export const waysAt = (ways: readonly RefWay[], asked: string, floorOf: PointerReads['floorOf']): RefWay[] =>
  ways.filter((w) => countsUnder(w.key, floorOf).includes(asked))

