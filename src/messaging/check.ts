/**
 * What the writer refuses before a fact is written, each refusal with a code a client branches on and a message that
 * names the fix (decision `messaging-log`).
 */
import type { Fact, Message, Ref } from './facts.ts'
import { isWorkerInbox, placeIn, type State } from './fold.ts'
import { messageLabel, placeOf, USER } from './keys.ts'
import { documentReference } from '../shared/document-key.ts'
import { homeForm, isSubjectHome, type ThreadKinds } from '../shared/homes.ts'
import { isBadKey, subjectKey, type SubjectKey } from '../shared/subject-keys.ts'
import { inlineKeysIn } from './subjects.ts'

type RefusalCode = 'unknown' | 'malformed' | 'not-root' | 'not-worker' | 'never-reached' | 'name-taken' | 'inactive' | 'not-yours' | 'not-home'

export type Refusal = { code: RefusalCode; message: string }

/**
 * What the writer asks of the system beyond the log: the worker a key names (its lineage's first session), `undefined`
 * when it names no session at all, and the own kinds whose subjects are homes now (`threadKinds`).
 */
export type World = { workerOf: (key: string) => string | undefined; threadKinds: () => ThreadKinds }

const refusal = (code: RefusalCode, message: string): Refusal => ({ code, message })

const noMessage = (state: State, m: number): Refusal | undefined =>
  state.msgs.has(m) ? undefined : refusal('unknown', `${messageLabel(m)} is no message: read the thread for its number`)

export const notWorker = (world: World, key: string): Refusal | undefined => {
  if (key === USER) return undefined
  const w = world.workerOf(key)
  if (w === undefined) return refusal('not-worker', `${key} is no worker: address one by its worker key`)
  if (w !== key) return refusal('not-worker', `${key} is a later session of ${w}: address the worker`)
  return undefined
}

/** A session's worker's inbox, as a refusal names it: by its home when the session is known. */
const inboxOfSession = (world: World, session: string) => {
  const w = world.workerOf(session)
  return w === undefined ? 'its worker\'s inbox, `tower m send @<CALLSIGN>`' : `its worker's inbox, inbox:${w}`
}

/** Where the talk about a subject of the tower's own kind lives, said as the fix for a post at its key. */
const homeOfCoreKind = (world: World, read: SubjectKey): string => {
  const rest = read.subject.slice(read.kind.length + 1)
  switch (read.kind) {
    case 'card':
      return `a card's talk is ${inboxOfSession(world, rest)}`
    case 'shown':
      return `a showing's talk is ${inboxOfSession(world, rest.slice(0, rest.indexOf('/')))}, or the document's own discussion at its path`
    case 'conversation':
      return "a conversation's talk is its worker's inbox, `tower m send @<CALLSIGN>`"
    case 'direct':
      return `direct messages are the worker's inbox: post at inbox:${rest}`
    case 'doc-copy':
      return `a copy's talk is its document's, one for every checkout: post at ${documentReference(read.subject)!.home}`
    case 'file':
    case 'lines':
      return "a worker's file is talked about at its document: post at the file's path, and quote lines with `--quote`"
    case 'message':
      return `a message's talk is its thread: reply to m${rest}`
  }
  if (read.kind.startsWith('item.')) return "a kept item's talk is its file's discussion: post at its path (`tower kept` names it)"
  return `${CHANNEL_TALK[read.kind] ?? `a ${read.kind}'s`} talk is a channel: post at one (\`tower m channels\` lists them), linking it in the words`
}

/** The tower's own kinds whose talk is a channel's, as a refusal names their subjects. */
const CHANNEL_TALK: Record<string, string> = {
  board: "the board's",
  limits: "a command's limits'",
  floor: "a floor's",
  collection: "a collection's",
  shelf: "a shelf entry's",
  settings: "a settings tab's",
  renderer: "a renderer's",
}

/** Why a key no place of messaging names isn't a subject home, with where to post instead. */
const subjectRefusal = (world: World, kinds: ThreadKinds, home: string): Refusal => {
  const read = subjectKey(home)
  if (isBadKey(read)) return refusal('not-home', `${home} is no home: post at a channel, an inbox, a document, a path or an extension's subject that holds threads`)
  if (!read.kind.includes('.') || read.kind.startsWith('item.')) return refusal('not-home', `${home} is no home: ${homeOfCoreKind(world, read)}`)
  if (read.place !== undefined) return refusal('not-home', `${home} is no home: a subject home is the subject whole, so post at ${read.subject} and link the place in the words`)
  const at = kinds.get(read.kind)
  if (at !== undefined) return refusal('malformed', `${home} doesn't fit its kind: a ${read.kind} home is ${homeForm(read.kind, at)}`)
  return refusal('not-home', `${home} is no home: no running extension declares threads on ${read.kind}. Post at a channel, linking it in the words as [its name](tower:${home})`)
}

/**
 * A home a thread can open at: a channel that exists, the user's or a worker's inbox, a document, a path, or a subject
 * home, a subject of a running extension's own kind that declares `threads` (@since 2.%NEXT:tower%).
 */
const notHome = (state: State, world: World, home: string): Refusal | undefined => {
  const place = placeOf(home)
  if (place.t === 'channel') return state.channels.has(place.channel) ? undefined : refusal('unknown', `${home} is no channel: list them for its number`)
  if (place.t === 'inbox') return notWorker(world, place.owner)
  if (place.t === 'doc' || place.t === 'path') return undefined
  if (place.t === 'thread') return refusal('not-home', `${home} is no home: a thread is answered, so reply to m${place.root}`)
  const kinds = world.threadKinds()
  return isSubjectHome(home, kinds) ? undefined : subjectRefusal(world, kinds, home)
}

/**
 * Why a subject key can't be referred to: it doesn't read (decision `typed-references`), or it names a message or a
 * thread the log doesn't hold. Whether anything else it names still exists is never asked: things may go away.
 */
const keyRefusal = (state: State, key: string): Refusal | undefined => {
  const read = subjectKey(key)
  if (isBadKey(read)) return refusal('malformed', `${read.message}: ${read.fix}`)
  const n = Number(read.subject.slice(read.kind.length + 1))
  if (read.kind === 'message') return noMessage(state, n)
  if (read.kind !== 'thread') return undefined
  const msg = state.msgs.get(n)
  if (!msg) return noMessage(state, n)
  return msg.root === n ? undefined : refusal('not-root', `${messageLabel(n)} is a reply: name its thread, thread:${msg.root}`)
}

const refRefusal = (state: State, ref: Ref): Refusal | undefined =>
  ref.t === 'message' ? noMessage(state, ref.m) : ref.t === 'subject' ? keyRefusal(state, ref.id) : undefined

/** Why a `tower:` link in a message's words can't be written, said as one in the words. */
const inlineRefusal = (state: State, text: string): Refusal | undefined => {
  for (const key of inlineKeysIn(text)) {
    const r = keyRefusal(state, key)
    if (r) return { ...r, message: `A link in the words: ${r.message}` }
  }
  return undefined
}

const ackRefusal = (state: State, w: string, ids: number[]): Refusal | undefined => {
  for (const id of ids) {
    const reachedYou = state.pending.get(w)?.has(id) || state.msgs.get(id)?.reach.has(w)
    if (!reachedYou) return refusal('never-reached', `${messageLabel(id)} never reached you: acknowledge only what you were sent`)
  }
  return undefined
}

const messageRefusal = (state: State, world: World, m: Message): Refusal | undefined => {
  if (m.t === 'post') {
    const home = notHome(state, world, m.home)
    if (home) return home
  } else {
    const re = noMessage(state, m.re)
    if (re) return re
  }
  if (m.w === USER && isWorkerInbox(placeIn(state, m).home))
    return refusal('not-yours', m.t === 'post' ? `${m.home} is a worker's inbox: post at inbox:user or a channel` : `${messageLabel(m.re)} is in a worker's inbox: answer at inbox:user or a channel`)
  for (const to of m.to ?? []) {
    const r = notWorker(world, to)
    if (r) return r
  }
  for (const ref of m.refs ?? []) {
    const r = refRefusal(state, ref)
    if (r) return r
  }
  const inline = inlineRefusal(state, m.text)
  if (inline) return inline
  return ackRefusal(state, m.w, m.ack ?? [])
}

/** A follow's target: a home, or a thread by its root; never an inbox. */
const followRefusal = (state: State, world: World, on: string): Refusal | undefined => {
  const place = placeOf(on)
  if (place.t === 'inbox') return refusal('not-home', `${on} is an inbox, whose mail reaches its owner: follow a channel, a document or a thread`)
  if (place.t !== 'thread') return notHome(state, world, on)
  const msg = state.msgs.get(place.root)
  if (!msg) return noMessage(state, place.root)
  if (msg.root !== place.root) return refusal('not-root', `${messageLabel(place.root)} is a reply: follow its thread, ${messageLabel(msg.root)}`)
  return undefined
}

const nameTaken = (state: State, name: string, except?: number): Refusal | undefined =>
  [...state.channels].some(([n, c]) => c.name === name && n !== except) ? refusal('name-taken', `#${name} is taken: pick another name`) : undefined

/** Why the writer refuses `fact` given `state`, or `undefined` when it may be written. */
export const check = (state: State, fact: Fact, world: World): Refusal | undefined => {
  switch (fact.t) {
    case 'channel':
      return nameTaken(state, fact.name)
    case 'describe':
      return state.channels.has(fact.channel) ? nameTaken(state, fact.name, fact.channel) : refusal('unknown', `channel:${fact.channel} is no channel: list them for its number`)
    case 'post':
    case 'reply':
      return messageRefusal(state, world, fact)
    case 'ack':
      return ackRefusal(state, fact.w, fact.ids)
    case 'react':
      return noMessage(state, fact.m)
    case 'unreact':
      return noMessage(state, fact.m) ?? (state.reactions.get(fact.m)?.get(fact.emoji)?.has(fact.w) ? undefined : refusal('inactive', `you gave ${messageLabel(fact.m)} no ${fact.emoji}`))
    case 'label':
      return noMessage(state, fact.m) ?? (fact.ref ? refRefusal(state, fact.ref) : undefined)
    case 'unlabel':
      return noMessage(state, fact.m) ?? (state.labels.get(fact.m)?.has(fact.word) ? undefined : refusal('inactive', `${messageLabel(fact.m)} has no label ${JSON.stringify(fact.word)}`))
    case 'cooldown':
      return state.retired.has(fact.by) ? refusal('inactive', 'This assignment ended. Set the cooldown from the current session.') : undefined
    case 'follow':
      return followRefusal(state, world, fact.on)
    case 'unfollow':
      return state.follows.get(fact.w)?.has(fact.on) ? undefined : refusal('inactive', `you don't follow ${fact.on}: list your follows`)
    case 'retire':
      return state.retired.has(fact.session) ? refusal('inactive', `${fact.session}'s assignment already ended, and its follows with it: nothing is left to retire`) : undefined
  }
}
