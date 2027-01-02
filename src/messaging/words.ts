/**
 * `tower m`: messaging's words as data, parsed by the CLI's word machinery (`parseWord`), each turned into one call of
 * the API and its reply into lines. Pure: the CLI does the calling.
 */
import os from 'node:os'
import path from 'node:path'
import { absolutePath } from './documents.ts'
import type { Word, WordField } from '../shared/cli-words.ts'
import { mentionsIn } from '../shared/mentions.ts'
import { ago, when } from '../shared/format.ts'
import type { Ref } from './facts.ts'
import type { Held, MessagingReads, MessageView, Names, Party, Reach, RefWay, SubjectView } from './reads.ts'
import { isBadKey, placeWords, subjectKey } from '../shared/subject-keys.ts'
import { channelHome, messageLabel, messageNumber } from './keys.ts'

const field = (name: string, takes: WordField['takes'], description: string, more: Partial<WordField> = {}): WordField => ({ name, takes, many: false, required: false, description, ...more })

const PAGE = [
  field('before', 'integer', 'Only messages before this number (the latest of them).'),
  field('after', 'integer', 'Only messages after this number (the earliest of them). Neither: the latest page.'),
  field('limit', 'integer', 'At most this many; 50 when left out.'),
]

const MESSAGE = field('m', 'string', 'A message by its number: `412` or `m412`, as `tower m pending` and `tower m read` show them.', { required: true })
const TEXT = field('text', 'string', 'The words. Quote them, or give them on stdin. A mention in them (`@CALLSIGN`, `@user`) reaches that worker as `--to` does; in backticks it is only text.', { required: true })
const CARRIED = [
  TEXT,
  field('to', 'string', 'Address a worker, so it lands in their pending: `@CALLSIGN`, `@user`, or a worker key (`@<key>`). Off duty is fine: it waits in their pending.', { many: true }),
  field('ref', 'string', 'A source the message was written from, by its subject key (`card:<session>`, `file:<session>/<repo>/<path>#L3-5`, a kept item\'s key) or a message (`m398`); or a document path (`./plan.md`), appended to the text. To point the reader at something in a sentence, write `[label](tower:<key>)` in the words.', { many: true }),
  field('quote', 'string', 'Quote a source: a message, `398:the words quoted`, or a subject by its key, a space, then the words: `file:<session>/<repo>/<path>#L1-2 the lines quoted`. Nobody is added to the audience.', { many: true }),
  field('ack', 'string', 'Clear one of your own pending messages with this one, published together or not at all. One already cleared is fine.', { many: true }),
]

const ON = field('on', 'string', 'A thread by any message number of its root (`m412`), `#channel`, `./path` or an absolute path (that document), or a home key.', { required: true })

/** How send reads the arguments after its home: the rule `addressed` keeps. */
const RECIPIENTS =
  "The arguments right after the home that name workers (`@CALLSIGN`, `@user`, a worker key, or bare: the callsign of a worker on duty, the user's name) are each a --to, so `tower m send @ARYA-50 @JEEVES-79 <<'EOF' … EOF` is one message both get and answer under. The first argument that names no one starts the text; text that is only a callsign goes on stdin or after `--`."

const RECOVER_SEND = 'If the command says "Send unconfirmed", check `tower m sent` before sending again: a second send may post twice.'

/** How every word recovers from the refusals any of them can meet: said once, after the words. */
const RECOVER =
  'When a word is refused: "still opening" or "hasn\'t settled into a worker yet": run it again in a moment. "Messages unavailable": the log can\'t be read whole; tell the user. A callsign that "names several workers": name the one you mean by the worker key the refusal lists, as `@<key>`. Any other refusal names its fix.'

/** Where to look for what waits on someone else, and whether a message still waits. */
const OTHERS =
  "What waits for the user: `tower m pending --worker @user` (any worker's: `--worker @CALLSIGN`). Whether your message still waits with someone: `tower m sent`, or `tower m read m<n>` for one."

const word = ({ description, ...w }: Omit<Word, 'scope' | 'positional'> & { positional?: string[] }): Word => ({ scope: 'system', positional: [], ...w, description })

/** Every word of `tower m`, in the order `tower m` lists them. `name` is the verb or read it calls. */
export const MESSAGING_WORDS: Word[] = [
  word({ kind: 'read', name: 'pending', word: 'pending', fields: [field('worker', 'string', "Whose: `@CALLSIGN`, `@user` or a worker key. Yours when left out.")], description: 'What still waits for you, oldest first, each with why it reached you. Clear what you have dealt with, or every later look lists it again: reply to one that asks something of you, `tower m ack` or react to one that asks nothing.' }),
  word({ kind: 'verb', name: 'post', word: 'send', positional: ['home', 'text'], stdin: 'text', fields: [field('home', 'string', 'Where the thread opens: `#channel`, `@CALLSIGN` or `@user` (their inbox; the user writing to `@CALLSIGN` writes from their own inbox to that worker; a callsign on duty or the user\'s name can be written bare), `./path` or an absolute path (that document), or a home key.', { required: true }), ...CARRIED, field('dry-run', 'boolean', 'Preview recipients and mentions without sending. Use a message number as the home to preview a reply.')], description: `Open a thread. It reaches the home's followers, an inbox's owner and each --to, never you; the answer names who it reached and whether each is off duty or not running. Opening one at a channel or a document follows its thread, so every answer in it reaches you. ${RECIPIENTS} ${RECOVER_SEND}` }),
  word({ kind: 'verb', name: 'reply', word: 'reply', positional: ['m', 'text'], stdin: 'text', fields: [MESSAGE, ...CARRIED, field('keep', 'boolean', 'Leave the message you answer in your pending; by default the reply clears it when it is there.')], description: `Answer a message in its thread; its author and everyone addressed on the thread's first message get it. The arguments after the message that name workers each reach one, as --to does: \`tower m reply m412 @JEEVES-79 <<'EOF' … EOF\`, read as \`tower m send\` reads them. ${RECOVER_SEND}` }),
  word({ kind: 'read', name: 'read', word: 'read', positional: ['what'], fields: [field('what', 'string', '`m412` (its thread, who it reached and who hasn\'t cleared it, and why), `#channel`, `@CALLSIGN` or `@user` (your direct messages with them; the user naming themself reads their inbox), a path, or a home key.', { required: true }), ...PAGE], description: 'Read a thread, a home or a conversation, in order, times in this machine\'s time with how long ago.' }),
  word({ kind: 'read', name: 'threads', word: 'threads', positional: ['q'], fields: [
    field('q', 'string', 'Text anywhere in a thread, ignoring case. Digits also find a post or reply by number first. Prefix with m for just that thread.'),
    field('with', 'string', 'An author, explicit addressee or inbox owner: `@CALLSIGN`, `@user` or a worker key.'),
    field('home', 'string', 'Only at this home: `#channel`, `@CALLSIGN` or `@user` (their inbox), a document path or a home key.'),
    field('limit', 'integer', 'At most this many; 50 when left out.'),
  ], description: 'Find threads matching all filters, latest activity first. Open one with `tower m read`.' }),
  word({ kind: 'read', name: 'refs', word: 'refs', positional: ['keys'], fields: [
    field('keys', 'string', 'What to look up: `m412`, `#channel`, a document path (`./plan.md`), a subject key (`doc:<floor>/<repo>/<path>`, `lines:<session>/<repo>/<path>#3-5`, `card:<session>`, an extension\'s own key), or a URL an extension claims (a pull request).', { many: true, required: true }),
    field('limit', 'integer', 'At most this many messages per key; 50 when left out.'),
  ], description: 'What points at something, newest first: threads homed on it, and messages whose sources, `tower:` links or labels name it, or whose words mention it as a link (`m412`, `#channel`, a path, a claimed URL), outside code. Each lists the keys it names: run `tower m refs` on one to walk further.' }),
  word({ kind: 'read', name: 'sent', word: 'sent', fields: [field('worker', 'string', 'Whose: `@CALLSIGN`, `@user` or a worker key. Yours when left out.'), ...PAGE], description: 'Your own messages, latest page first, each with who it reached and who hasn\'t cleared it, and why. After "Send unconfirmed", look here before sending again.' }),
  word({ kind: 'verb', name: 'ack', word: 'ack', positional: ['ids'], fields: [field('ids', 'string', 'Messages to clear from your pending: `m412 m415`.', { many: true, required: true })], description: 'Clear messages from your pending without replying: a status note or one that asks nothing of you. One already cleared is fine; one that never reached you is refused.' }),
  word({ kind: 'verb', name: 'react', word: 'react', positional: ['m', 'emoji'], fields: [MESSAGE, field('emoji', 'string', 'The symbol.', { required: true })], description: 'React to a message: everyone sees it, and it clears the message from your pending, as `tower m ack` does, and from no one else\'s.' }),
  word({ kind: 'verb', name: 'unreact', word: 'unreact', positional: ['m', 'emoji'], fields: [MESSAGE, field('emoji', 'string', 'The symbol you gave.', { required: true })], description: 'Take your reaction back. A message your reaction cleared stays cleared.' }),
  word({ kind: 'verb', name: 'label', word: 'label', positional: ['m', 'word'], fields: [MESSAGE, field('word', 'string', 'The label: a word or a short expression, up to 32 characters on one line.', { required: true }), field('link', 'string', 'A URL the label opens.'), field('ref', 'string', 'A message the label opens: `m412`.'), field('subject', 'string', 'A subject the label opens, by its key: `card:<session>`, a kept item\'s key.')], description: 'Put a label on a message, drawn beside its author: "Landed" on a pull request\'s announcement, linking the merge commit. Everyone sees it and it reaches nobody. A word already on the message is replaced, its link with it. It clears the message from your pending, as `tower m ack` does. At most one of --link, --ref, --subject.' }),
  word({ kind: 'verb', name: 'unlabel', word: 'unlabel', positional: ['m', 'word'], fields: [MESSAGE, field('word', 'string', 'The label, as it is written on the message.', { required: true })], description: 'Take a label off a message, whoever set it.' }),
  word({ kind: 'verb', name: 'set-cooldown', word: 'cooldown', positional: ['duration'], fields: [field('duration', 'string', 'Whole seconds (30s), minutes (10m), or default to reset.')], description: 'Show your mail notice interval and source, or set it until your assignment ends. User mail bypasses the interval.' }),
  word({ kind: 'verb', name: 'follow', word: 'follow', positional: ['on'], fields: [ON], description: 'Follow a channel, a document or a thread: what is posted there reaches you until you unfollow it or your assignment ends. Your assignment ends when your session ends by the tower\'s hand or its own (you go home, are let go or killed, or exit): a resume after that follows nothing, so follow again what you still need. A host stop ends nothing: a resume after it keeps every follow.' }),
  word({ kind: 'verb', name: 'unfollow', word: 'unfollow', positional: ['on'], fields: [ON], description: 'Stop following a channel, a document or a thread.' }),
  word({ kind: 'read', name: 'follows', word: 'follows', positional: ['worker'], fields: [field('worker', 'string', 'Whose: `@CALLSIGN`, `@user` or a worker key. Yours when left out.')], description: 'What a worker follows, each with the session that followed it.' }),
  word({ kind: 'read', name: 'followers', word: 'followers', positional: ['on'], fields: [{ ...ON, description: 'A channel, a document or a thread, named as `tower m follow` takes it.' }], description: 'Who follows a channel, a document or a thread.' }),
  word({ kind: 'verb', name: 'retire', word: 'retire', positional: ['worker'], fields: [field('worker', 'string', '`@CALLSIGN` or a worker key.', { required: true })], description: "End a worker's assignment by hand: the follows its sessions made end, its pending mail stays. For a worker whose session ended with no end the tower saw (a host stop, a lost session); going home or being let go ends them on its own. Refused while its session is live." }),
  word({ kind: 'read', name: 'channels', word: 'channels', fields: [], description: 'Every channel, with its number and what it is for.' }),
  word({ kind: 'verb', name: 'channel', word: 'new-channel', positional: ['name'], fields: [field('name', 'string', 'Lowercase letters, digits and dashes; unique among channels.', { required: true }), field('about', 'string', 'What the channel is for.', { required: true })], description: 'Open a channel anyone can post at and follow. Opening it follows nothing: `tower m follow` it to hear what is posted there.' }),
  word({ kind: 'verb', name: 'describe', word: 'describe', positional: ['channel'], fields: [field('channel', 'integer', "The channel's number, as `tower m channels` shows it.", { required: true }), field('name', 'string', 'Its name now.', { required: true }), field('about', 'string', 'What it is for now.', { required: true })], description: 'Rename or redescribe a channel.' }),
  word({ kind: 'read', name: 'facts', word: 'log', fields: [field('after', 'integer', 'Facts after this number; from the start when left out.'), field('home', 'string', 'Only messages, reactions and labels at homes starting with this (`channel:`, `doc:the-tower/`).'), field('limit', 'integer', 'At most this many; 500 when left out.')], description: "The messaging log's facts in order, each message with its thread's root and home." }),
]

/** One call a word makes: a verb's POST, or a read's GET path. */
export type Request = { t: 'verb'; verb: string; body: Record<string, unknown> } | { t: 'read'; path: string }

/** What was wrong with a word's input, and what to do. */
type Bad = { t: 'bad'; message: string; fix: string }

const numberOf = (text: string): number | Bad => messageNumber(text) ?? { t: 'bad', message: `"${text}" is no message number`, fix: 'write it as `412` or `m412`, as `tower m pending` shows them' }

const isBad = (value: unknown): value is Bad => (value as Bad)?.t === 'bad'

const numbersOf = (texts: string[]): number[] | Bad => {
  const ns: number[] = []
  for (const text of texts) {
    const n = numberOf(text)
    if (isBad(n)) return n
    ns.push(n)
  }
  return ns
}

const refsOf = (refs: string[] = [], quotes: string[] = []): Ref[] | Bad => {
  const out: Ref[] = []
  for (const ref of refs) {
    if (messageNumber(ref) === undefined && ref.includes(':')) {
      const read = subjectKey(ref)
      if (isBadKey(read)) return read
      out.push({ t: 'subject', id: ref })
      continue
    }
    const m = numberOf(ref)
    if (isBad(m)) return m
    out.push({ t: 'message', m })
  }
  for (const quote of quotes) {
    const colon = quote.indexOf(':')
    const m = colon === -1 ? undefined : messageNumber(quote.slice(0, colon))
    if (m !== undefined) {
      out.push({ t: 'message', m, quote: quote.slice(colon + 1) })
      continue
    }
    const [, key, words] = /^(\S+)\s+([^]+)$/.exec(quote) ?? []
    const read = key === undefined ? undefined : subjectKey(key)
    if (!read) return { t: 'bad', message: `--quote "${quote}" names no message or subject`, fix: 'write it as `398:the words quoted`, or a subject key, a space and the words: `file:<session>/<repo>/<path>#L1-2 the lines`' }
    if (isBadKey(read)) return read
    out.push({ t: 'subject', id: key!, quote: words! })
  }
  return out
}

/** What a label points at, from `--link`, `--ref` or `--subject`: at most one of them. */
const labelRefOf = (input: Record<string, unknown>): Ref | undefined | Bad => {
  const given = (['link', 'ref', 'subject'] as const).filter((k) => input[k] !== undefined)
  if (given.length > 1) return { t: 'bad', message: `a label points at one thing, and it was given ${given.map((k) => `--${k}`).join(' and ')}`, fix: 'keep one of --link, --ref and --subject' }
  if (input.link !== undefined) return { t: 'link', href: input.link as string }
  if (input.subject !== undefined) return { t: 'subject', id: input.subject as string }
  if (input.ref === undefined) return undefined
  const m = numberOf(input.ref as string)
  return isBad(m) ? m : { t: 'message', m }
}

/** A message's carried fields as the API takes them, from a word's input. */
const carriedOf = (input: Record<string, unknown>, cwd: string): Record<string, unknown> | Bad => {
  const words = (input.ref as string[] | undefined) ?? []
  const paths: string[] = []
  const messages: string[] = []
  for (const word of words) {
    if (/^(?:~|\.\.?)?\//.test(word)) paths.push(word.startsWith('~/') ? absolutePath(word, os.homedir()) : path.resolve(cwd, word))
    else messages.push(word)
  }
  const refs = refsOf(messages, input.quote as string[] | undefined)
  if (isBad(refs)) return refs
  const ack = numbersOf((input.ack as string[] | undefined) ?? [])
  if (isBad(ack)) return ack
  const text = [...(input.text ? [input.text] : []), ...paths.map((file) => "`" + file + "`")].join('\n')
  return { text, ...(input.to ? { to: input.to } : {}), ...(refs.length ? { refs } : {}), ...(ack.length ? { ack } : {}) }
}

const query = (input: Record<string, unknown>, names: string[]) => {
  const q = new URLSearchParams(names.filter((n) => input[n] !== undefined).map((n) => [n, String(input[n])])).toString()
  return q ? `?${q}` : ''
}

/** Whom a bare name addresses: the callsigns of the workers on duty, and the user's name, as the board has them now. */
export type OnDuty = { callsigns: ReadonlySet<string>; user: string }

/** A name as callsigns are minted: capitals, a dash and its number. */
const CALLSIGN = /^[A-Z][A-Z0-9_]*-\d+$/

/** One word that could name someone bare, which only the board can tell. */
const BARE = /^[\w-]+$/

/** The words that address someone by their own shape: `@CALLSIGN`, `@user`, `@<worker key>`, `#channel`. */
const ADDRESS = /^(?:@[\w-]+|#[a-z0-9-]+)$/

/** The argument an option takes, so the words after it are counted rightly as an option's or a free one. */
const takesValue = (w: Word, arg: string) => !arg.includes('=') && w.fields.find((f) => f.name === arg.slice(2))?.takes !== 'boolean'

/** The address a bare name is, the user's name as `@user`; a callsign no worker on duty holds is refused with the fix. */
const bareAddress = (word: string, onDuty: OnDuty, asText: string): string | undefined | Bad => {
  if (onDuty.callsigns.has(word)) return `@${word}`
  if (word.toLowerCase() === onDuty.user.toLowerCase()) return '@user'
  if (CALLSIGN.test(word)) return { t: 'bad', message: `No worker on duty is named ${word}`, fix: `\`@${word}\` addresses a worker off duty too; \`tower agents --all\` lists those on duty${asText}` }
  return undefined
}

/** Whether the arguments ask for the word's help, which `parseWord` answers before any name is read. */
const asksHelp = (args: string[]) => {
  const end = args.indexOf('--')
  return (end < 0 ? args : args.slice(0, end)).some((a) => a === '-h' || a === '--help')
}

/** Whether a send's or a reply's leading arguments hold a bare word that the workers on duty decide (`addressed`). */
export const namesBare = (w: Word, args: string[]): boolean => {
  if ((w.name !== 'post' && w.name !== 'reply') || asksHelp(args)) return false
  let free = 0
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--') return false
    if (arg.startsWith('--')) {
      if (takesValue(w, arg)) i++
      continue
    }
    if ((free > 0 || w.name === 'post') && BARE.test(arg)) return true
    if (free > 0 && !ADDRESS.test(arg)) return false
    free++
  }
  return false
}

/**
 * A send's or a reply's arguments with its recipients made options: the free arguments right after the home (or the
 * message answered) that name someone are each a `--to`, up to the first that names no one, which starts the text, or
 * `--`. A bare callsign of a worker on duty names it, and the user's name names `@user`, at the home too. A thread
 * opens at one home, so a channel named after the home is refused.
 */
export const addressed = (w: Word, args: string[], onDuty: OnDuty): string[] | Bad => {
  if ((w.name !== 'post' && w.name !== 'reply') || asksHelp(args)) return args
  const out: string[] = []
  let free = 0
  let home = ''
  let leading = true
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--') {
      out.push(...args.slice(i))
      break
    }
    if (arg.startsWith('--')) {
      out.push(arg)
      if (takesValue(w, arg) && i + 1 < args.length) out.push(args[++i])
      continue
    }
    if (free++ === 0) {
      const named = w.name === 'post' && BARE.test(arg) ? bareAddress(arg, onDuty, '') : undefined
      if (isBad(named)) return named
      home = named ?? arg
      out.push(home)
      continue
    }
    const to = !leading ? undefined : ADDRESS.test(arg) ? arg : BARE.test(arg) ? bareAddress(arg, onDuty, `; to send "${arg}" as the text, put \`--\` before it`) : undefined
    if (isBad(to)) return to
    if (to === undefined) {
      leading = false
      out.push(arg)
    } else if (to.startsWith('#')) {
      return w.name === 'post'
        ? { t: 'bad', message: `A thread opens at one home, and ${to} came after ${home}`, fix: `name the channel first and the workers after it: tower m send '${to}' @CALLSIGN …` }
        : { t: 'bad', message: `A reply stays in the thread it answers: ${to} can't be added to it`, fix: `open a thread there instead: tower m send '${to}' …` }
    } else out.push('--to', to)
  }
  return out
}

/** A path a document is named by, made absolute against `cwd`: the tower runs elsewhere. */
const absolute = (home: string, cwd: string) => (home.startsWith('./') || home.startsWith('../') ? `${cwd}/${home}`.replace(/\/\.\//g, '/') : home)

/**
 * The call a word makes with `input`; `cwd`, where the command runs, makes a relative path absolute. `reply` gets its
 * `ack` of `re` from the CLI, which reads the caller's pending first (`withReplyAck`).
 */
export const requestOf = (w: Word, input: Record<string, unknown>, cwd: string): Request | Bad => {
  switch (w.name) {
    case 'post': {
      const carried = carriedOf(input, cwd)
      if (isBad(carried)) return carried
      const home = absolute(input.home as string, cwd)
      if (input['dry-run']) {
        const to = carried.to as string[] | undefined
        if (to?.some((name) => !name || /[,\s]/.test(name)))
          return { t: 'bad', message: 'Each --to takes one address', fix: 'repeat --to for each worker' }
        const mentions = mentionsIn(carried.text as string).join(',') || undefined
        const path = '/messaging/reach' + query({ home, mentions, to }, ['home', 'mentions', 'to'])
        if (path.length > 12000) return { t: 'bad', message: 'Too many addresses to preview', fix: 'split the message or put example mentions in backticks' }
        return { t: 'read', path }
      }
      return { t: 'verb', verb: 'messaging/post', body: { home, ...carried } }
    }
    case 'reply': {
      const re = numberOf(input.m as string)
      if (isBad(re)) return re
      const carried = carriedOf(input, cwd)
      return isBad(carried) ? carried : { t: 'verb', verb: 'messaging/reply', body: { re, ...carried } }
    }
    case 'ack': {
      const ids = numbersOf(input.ids as string[])
      return isBad(ids) ? ids : { t: 'verb', verb: 'messaging/ack', body: { ids } }
    }
    case 'react':
    case 'unreact': {
      const m = numberOf(input.m as string)
      return isBad(m) ? m : { t: 'verb', verb: `messaging/${w.name}`, body: { m, emoji: input.emoji } }
    }
    case 'label': {
      const m = numberOf(input.m as string)
      if (isBad(m)) return m
      const ref = labelRefOf(input)
      return isBad(ref) ? ref : { t: 'verb', verb: 'messaging/label', body: { m, word: input.word, ...(ref && { ref }) } }
    }
    case 'unlabel': {
      const m = numberOf(input.m as string)
      return isBad(m) ? m : { t: 'verb', verb: 'messaging/unlabel', body: { m, word: input.word } }
    }
    case 'set-cooldown': {
      const duration = input.duration
      if (duration === undefined) return { t: 'read', path: '/messaging/cooldown' }
      if (duration === 'default') return { t: 'verb', verb: 'messaging/set-cooldown', body: { seconds: null } }
      const match = /^(\d+)(s|m)$/.exec(String(duration))
      const seconds = match ? Number(match[1]) * (match[2] === 'm' ? 60 : 1) : NaN
      if (!Number.isSafeInteger(seconds)) return { t: 'bad', message: 'Invalid cooldown', fix: 'use whole seconds (30s), minutes (10m), or default' }
      return { t: 'verb', verb: 'messaging/set-cooldown', body: { seconds } }
    }
    case 'follow':
    case 'unfollow':
      return { t: 'verb', verb: `messaging/${w.name}`, body: { on: absolute(input.on as string, cwd) } }
    case 'retire':
      return { t: 'verb', verb: 'messaging/retire', body: { worker: input.worker } }
    case 'follows':
      return { t: 'read', path: `/messaging/follows${query(input, ['worker'])}` }
    case 'followers':
      return { t: 'read', path: `/messaging/followers${query({ on: absolute(input.on as string, cwd) }, ['on'])}` }
    case 'channel':
      return { t: 'verb', verb: 'messaging/channel', body: { name: input.name, about: input.about } }
    case 'describe':
      return { t: 'verb', verb: 'messaging/describe', body: { channel: input.channel, name: input.name, about: input.about } }
    case 'read': {
      const what = absolute(input.what as string, cwd)
      const m = messageNumber(what)
      const page = query(input, ['before', 'after', 'limit'])
      if (m !== undefined) return { t: 'read', path: `/messaging/thread/${m}${page}` }
      return { t: 'read', path: `/messaging/history${query({ ...input, home: what }, ['home', 'before', 'after', 'limit'])}` }
    }
    case 'refs': {
      const keys = (input.keys as string[]).map((key) => absolute(key, cwd)).join('\n')
      return { t: 'read', path: `/messaging/refs${query({ ...input, keys }, ['keys', 'limit'])}` }
    }
    case 'pending':
      return { t: 'read', path: `/messaging/pending${query(input, ['worker'])}` }
    case 'threads': {
      const home = input.home === undefined ? undefined : absolute(input.home as string, cwd)
      return { t: 'read', path: `/messaging/threads${query({ ...input, home }, ['q', 'with', 'home', 'limit'])}` }
    }
    case 'sent':
      return { t: 'read', path: `/messaging/sent${query(input, ['worker', 'before', 'after', 'limit'])}` }
    case 'channels':
      return { t: 'read', path: '/messaging/channels' }
    case 'facts':
      return { t: 'read', path: `/messaging/facts${query(input, ['after', 'home', 'limit'])}` }
  }
  throw new Error(`tower m has no request for ${w.name}`)
}

/** How a message points at a key, in words: `source, lines 3–5: "the words"`, `mentions it as m412`. */
const wayWords = (way: RefWay): string => {
  const place = way.how === 'source' || way.how === 'inline' || way.how === 'label' ? placeWordsOf(way.key) : undefined
  const at = place ? `, ${place}` : ''
  switch (way.how) {
    case 'home':
      return 'its thread is homed here'
    case 'source':
      return `source ${way.key}${at}${way.quote ? `: "${way.quote.replace(/\s*\n\s*/g, ' / ')}"` : ''}`
    case 'inline':
      return `links ${way.key}${at} in its words`
    case 'label':
      return `label "${way.word}" by ${way.by.name} → ${way.key}${at}`
    case 'mention':
      return way.key.startsWith('message:') || way.key.startsWith('channel:') ? `mentions it as ${way.word}` : `mentions ${way.word} (${way.key})`
    case 'link':
      return `links ${way.link}`
  }
}

/** A place a pointer names, in words, where its key reads with one. */
const placeWordsOf = (key: string): string | undefined => {
  const read = subjectKey(key)
  return isBadKey(read) ? undefined : placeWords(read)
}

/** What points at one key, as `tower m refs` prints it. */
const refsLines = (r: MessagingReads['messaging/refs']['refs'][number], names: Names, now: number): string[] => {
  const name = r.subject ? `${r.subject.name}${r.subject.where ? `, ${r.subject.where}` : ''}${r.subject.gone ? ` (gone: ${r.subject.gone})` : ''} (${r.key})` : r.key
  if (!r.total) return [`Nothing points at ${name} yet.`]
  return [
    `What points at ${name}: ${r.total} ${r.total === 1 ? 'message' : 'messages'}${r.total > r.rows.length ? `, the latest ${r.rows.length} (raise --limit for more)` : ''}`,
    ...r.rows.flatMap((row) => [
      [messageLabel(row.m), row.m === row.root ? `at ${withKey(names, row.home)}` : `in thread ${messageLabel(row.root)} at ${withKey(names, row.home)}`, `by ${named(row.author)}`, at(row.at, now)].join(' · '),
      ...row.ways.map((way) => `  ↳ ${wayWords(way)}`),
      `  ${row.snippet}`,
      ...(row.keys.length ? [`  names: ${row.keys.join(' ')}`] : []),
    ]),
  ]
}

/** A party as a line names it: its name, and beside it `off duty`, or `not running` for one on duty whose session isn't. */
const named = (p: Party) => (!p.onDuty ? `${p.name} (off duty)` : p.live ? p.name : `${p.name} (not running)`)

/** What a sender is told of those it reached who won't read it now: the off duty, and those whose session isn't running. */
const waitingLines = (reached: Party[]): string[] => {
  const names = (ps: Party[]) => ps.map((p) => p.name).join(', ')
  const off = reached.filter((p) => !p.onDuty)
  const stopped = reached.filter((p) => p.onDuty && !p.live)
  return [
    ...(off.length ? [`${names(off)} ${off.length === 1 ? 'is' : 'are'} off duty: it waits in their pending until they are back.`] : []),
    ...(stopped.length ? [`${names(stopped)} ${stopped.length === 1 ? "isn't" : "aren't"} running: it waits in their pending until they are resumed.`] : []),
  ]
}

/** A moment in this machine's time, with how long ago. */
const at = (iso: string, now: number) => `${when(Date.parse(iso))} (${ago(now - Date.parse(iso))} ago)`

/** A home or follow target as a person names it, its key beside it when that differs. */
const withKey = (names: Names, key: string) => (names[key] === key ? key : `${names[key]} (${key})`)

/** Why a message reached someone, each reason once, a followed target by its name. */
const whyLine = (reasons: string[], names: Names) => `why: ${[...new Set(reasons)].map((r) => (r.startsWith('follow ') ? `follow ${names[r.slice('follow '.length)]}` : r)).join(', ')}`

/** A reference as its key reads, and the subject it names as the read found it, where it did. */
const referred = (ref: Exclude<Ref, { t: 'link' }>, subjects: SubjectView[] = []) => {
  const key = ref.t === 'message' ? `message:${ref.m}` : ref.id
  const read = subjectKey(key)
  if (isBadKey(read)) return { key }
  return { key, read, view: subjects.find((s) => s.key === read.subject) }
}

/** Where a reference points, in a few words: the name of what it names, else its key. */
const refName = (ref: Ref, subjects?: SubjectView[]) => (ref.t === 'link' ? ref.href : (referred(ref, subjects).view?.name ?? (ref.t === 'message' ? messageLabel(ref.m) : ref.id)))

/**
 * A source as a worker reads it: what it names (its name, its place, where it is), whether it is gone and why, the
 * words it quotes, then its key and how to open it. A kind this tower doesn't read is named by its key and kind.
 */
const sourceLines = (ref: Ref, subjects?: SubjectView[]): string[] => {
  if (ref.t === 'link') return [`↳ source: ${ref.href}`]
  const { key, read, view } = referred(ref, subjects)
  const place = (read && placeWords(read)) ?? (ref.t === 'subject' ? ref.where : undefined)
  const name = view ? [view.name, place, view.where].filter(Boolean).join(', ') : read ? `${key} (${read.kind}, a kind this tower doesn't read)` : key
  const gone = view?.gone ? ` (gone: ${view.gone})` : ''
  const quote = ref.quote ? `: "${ref.quote.replace(/\s*\n\s*/g, ' / ')}"` : ''
  return [`↳ source: ${name}${gone}${quote}`, `    ${[key, !view?.gone && view?.open].filter(Boolean).join(' · ')}`]
}

/** A link an extension claimed, as a worker reads it: its kind, its name and what its first badge says, the first line of that badge's hint after it. */
const claimedLine = (s: SubjectView): string => {
  const badge = s.badges?.[0]
  const hint = badge?.hint?.split('\n')[0]
  return `↳ ${s.kind.slice(s.kind.indexOf('.') + 1)}: ${[s.name, badge?.label].filter(Boolean).join(' ')}${hint ? ` · ${hint}` : ''}`
}

const messageLines = (v: MessageView, place: string, now: number, extra: string[] = []): string[] => {
  const head = [`${messageLabel(v.n)}`, v.t === 'reply' ? `re ${messageLabel(v.re)}` : place, `by ${named(v.author)}`, at(v.at, now)]
  const lines = [head.join(' · ')]
  if (v.addressed?.length) lines.push(`  to ${v.addressed.map(named).join(', ')}`)
  for (const line of v.text.split('\n')) lines.push(`  ${line}`)
  for (const ref of v.refs ?? []) lines.push(...sourceLines(ref, v.subjects).map((line) => `  ${line}`))
  for (const s of v.subjects ?? []) if (s.link) lines.push(`  ${claimedLine(s)}`)
  if (v.ack?.length) lines.push(`  acks ${v.ack.map(messageLabel).join(', ')}`)
  if (v.reactions?.length) lines.push(`  ${v.reactions.map((r) => `${r.emoji} ${r.by.map((p) => p.name).join(', ')}`).join('  ')}`)
  if (v.labels?.length) lines.push(`  labels: ${v.labels.map((l) => `[${l.word}]${l.ref ? ` → ${refName(l.ref, v.subjects)}` : ''} by ${l.by.name}`).join(', ')}`)
  return [...lines, ...extra.map((e) => `  ${e}`)]
}

/** Why a worker hasn't cleared a message, as a line says it. */
const heldWords = (held: Held, now: number): string => {
  switch (held.t) {
    case 'off-duty':
      return 'off duty: it waits until they are back'
    case 'not-running':
      return 'not running: it waits until they are resumed'
    case 'stopped':
      return "the user's stop holds: woken after the user's next prompt"
    case 'no-notices':
      return "its runtime takes no tower notices: they see it when they run `tower m pending`"
    case 'woken':
      return `woken ${ago(now - held.at)} ago, at ${when(held.at)}`
    case 'not-woken':
      return 'not woken yet'
  }
}

/** Who a message reached and who hasn't cleared it, which is not whether they read it: each with why, when the tower can tell. */
const reachLine = (reach: Reach, now: number) => {
  if (!reach.reached.length) return 'reached nobody'
  const held = reach.pending.map((p) => (p.held ? `${p.name} (${heldWords(p.held, now)})` : p.name))
  return `reached ${reach.reached.map(named).join(', ')}; ${held.length ? `not cleared by ${held.join(', ')}` : 'cleared by all'}`
}

/** A message number as typed (`412` or `m412`) as people name it. */
const labelOf = (typed: string) => messageLabel(messageNumber(typed)!)

/** What a word's reply prints, `input` what the word was given, `now` the moment it is read. */
export const printed = (w: Word, reply: unknown, now: number, input: Record<string, unknown>): string => {
  if (w.name === 'post' && input['dry-run']) {
    const r = reply as MessagingReads['messaging/reach']
    return [
      r.unknown.length ? 'Send blocked. Fix these mentions or put them in backticks.' : 'Dry run. Nothing sent.',
      ...r.unknown.map(({ message, closest }) => closest ? `${message}. Did you mean @${closest}?` : message),
      r.reached.length ? 'Would reach' : 'Would reach nobody.',
      ...r.reached.map((p) => {
        const words = r.mentions.filter((m) => m.worker.w === p.w).map((m) => '@' + m.word)
        return `  ${named(p)} · ${whyLine(p.reasons, r.names)}${words.length ? ' · mentioned as ' + words.join(', ') : ''}`
      }),
    ].join('\n')
  }
  switch (w.name) {
    case 'post':
    case 'reply': {
      const r = reply as { n: number; reached: Party[]; followed?: string; worktreeOnly?: string[] }
      return [
        `Sent ${messageLabel(r.n)}: ${r.reached.length ? `reached ${r.reached.map(named).join(', ')}` : 'reached nobody yet (no follower, no addressee)'}.`,
        ...waitingLines(r.reached),
        ...(r.worktreeOnly ?? []).map((file) => `Warning: ${file} lives only in your worktree. Land it or put it in the hub's notes before going home.`),
        ...(r.followed ? [`You follow its thread: every answer in it reaches you (\`tower m unfollow m${r.followed.replace('thread:', '')}\` to stop).`] : []),
      ].join('\n')
    }
    case 'set-cooldown': {
      if (input.duration !== undefined) return input.duration === 'default' ? 'Mail cooldown reset to the tower default.' : `Mail cooldown set to ${input.duration} for this assignment.`
      const r = reply as MessagingReads['messaging/cooldown']
      return `Mail cooldown: ${r.seconds}s (${r.source}).`
    }
    case 'retire': {
      const r = reply as { n: number; ends: string[] }
      return `Retired (${messageLabel(r.n)} in the log): ${r.ends.length ? `ended ${r.ends.join(', ')}` : 'it followed nothing'}. Its pending mail stays.`
    }
    case 'follows': {
      const r = reply as MessagingReads['messaging/follows']
      return r.follows.length ? [`${r.worker.name} follows:`, ...r.follows.map((f) => `  ${withKey(r.names, f.on)}, since session ${f.session}`)].join('\n') : `${r.worker.name} follows nothing.`
    }
    case 'followers': {
      const r = reply as MessagingReads['messaging/followers']
      return r.followers.length ? `${withKey(r.names, r.on)} is followed by ${r.followers.map(named).join(', ')}.` : `Nobody follows ${withKey(r.names, r.on)}.`
    }
    case 'follow': {
      const r = reply as { on: string; name: string }
      return `Following ${r.name}: what is posted ${r.on.startsWith('thread:') ? 'in it' : 'there'} reaches you until you unfollow it or your assignment ends.`
    }
    case 'unfollow':
      return `No longer following ${(reply as { name: string }).name}.`
    case 'ack':
      return `Cleared ${(input.ids as string[]).map(labelOf).join(', ')} from your pending.`
    case 'react':
      return `Reacted ${input.emoji} to ${labelOf(input.m as string)}: it no longer waits for you.`
    case 'unreact':
      return `Took back your ${input.emoji} on ${labelOf(input.m as string)}. It stays cleared.`
    case 'label':
      return `Labelled ${labelOf(input.m as string)} "${input.word}": it no longer waits for you.`
    case 'unlabel':
      return `Took the label "${input.word}" off ${labelOf(input.m as string)}.`
    case 'channel': {
      const name = `#${input.name}`
      return `Opened ${name} (${channelHome((reply as { n: number }).n)}). You don't follow it: \`tower m follow '${name}'\` makes what is posted there reach you.`
    }
    case 'describe':
      return `${channelHome(input.channel as number)} is now #${input.name}: ${input.about}`
    case 'pending': {
      const r = reply as MessagingReads['messaging/pending']
      if (!r.messages.length) return `Nothing pending for ${r.worker.name}.`
      return [`${r.messages.length} pending for ${r.worker.name}:`, ...r.messages.flatMap((m) => messageLines(m, `at ${r.names[m.home]}`, now, [whyLine(m.reasons, r.names)]))].join('\n')
    }
    case 'refs': {
      const { refs, names } = reply as MessagingReads['messaging/refs']
      return refs.map((r) => refsLines(r, names, now).join('\n')).join('\n\n')
    }
    case 'threads': {
      const { threads, total, names } = reply as MessagingReads['messaging/threads']
      if (!total) {
        const q = (input.q as string | undefined)?.trim().toLowerCase()
        if (q && messageNumber(q) !== undefined) {
          return q.startsWith('m') ? `No thread matches message ${q} with these filters.` : `No thread matches ${q} as a message number or text with these filters.`
        }
        return 'No matching threads. Try `tower m threads` without filters.'
      }
      return [
        ...threads.map((t) => `${messageLabel(t.root)} · ${withKey(names, t.home)} · ${at(t.lastAt, now)} · ${t.size} ${t.size === 1 ? 'message' : 'messages'} · ${t.participants.map(named).join(', ')}\n  ${t.firstLine}`),
        ...(total > threads.length ? [`Showing ${threads.length} of ${total} threads. Narrow the search or raise --limit.`] : []),
      ].join('\n')
    }
    case 'sent': {
      const r = reply as MessagingReads['messaging/sent']
      return r.messages.length ? r.messages.flatMap((m) => messageLines(m, `at ${r.names[m.home]}`, now, [reachLine(m.reach, now)])).join('\n') : `${r.worker.name} has sent nothing yet.`
    }
    case 'read': {
      const r = reply as MessagingReads['messaging/thread/<m>'] | MessagingReads['messaging/history']
      const direct = 'root' in r && r.direct ? `between ${r.direct}` : undefined
      const head = 'root' in r ? [`Thread ${messageLabel(r.root)} ${direct ?? `at ${withKey(r.names, r.home)}`}; ${messageLabel(r.m)} ${reachLine(r.reach, now)}.`] : r.with ? [`Direct messages with ${named(r.with)}:`] : [`At ${withKey(r.names, r.home)}:`]
      return [...head, ...(r.messages.length ? r.messages.flatMap((m) => messageLines(m, direct ?? `at ${r.names[m.home]}`, now)) : ['Nothing here yet.'])].join('\n')
    }
    case 'channels': {
      const r = reply as MessagingReads['messaging/channels']
      return r.channels.length ? r.channels.map((c) => `#${c.name} (${c.home}): ${c.about}`).join('\n') : 'No channels yet: `tower m new-channel <name> --about <what for>` opens one.'
    }
    case 'facts':
      return JSON.stringify(reply, null, 2)
  }
  throw new Error(`tower m prints nothing for ${w.name}`)
}

/** `tower m` alone, or with `--help`: each word's usage line and what it does, then what holds for every word. */
export const wordsHelp = (usage: (w: Word) => string): string =>
  [...MESSAGING_WORDS.map((w) => `tower m ${usage(w)}\n  ${w.description}`), '', OTHERS, RECOVER, '`tower m <word> --help` says what each takes.'].join('\n')

/** `tower m <word> --help`: the word's own help, then what holds for every word. */
export const wordHelp = (lines: string[]): string => [...lines, '', RECOVER].join('\n')
