/** What messaging's reads answer (decision `messaging-log`): messages as their lines, with names read now, never stored. */
import type { Badge } from '../shared/extensions.ts'
import type { BlockView } from './blocks.ts'
import type { Message, Ref } from './facts.ts'
import type { Enriched } from './fold.ts'

/**
 * A worker, the user or an extension as a reader sees it: its key, its name now, whether it is on duty, and whether its
 * session runs (`live`, since 2.109): on duty and not live, it reads its mail once it is resumed.
 */
export type Party = { w: string; name: string; onDuty: boolean; live: boolean }

/** A label on a message as a read gives it: its word, what it points at, who set it last and when. @since 2.134 */
export type LabelView = { word: string; ref?: Ref; by: Party; at: string }

export type Participant = Party & {
  reasons: ('holder' | 'first' | 'showed' | 'wrote')[]
  goneAt?: number
}

/** A document as it can be reached now, with every post and reply counted. @since 2.161 */
export type DocumentInfo = { home: string; count: number; location: { t: 'hub' } | { t: 'worktree'; owner: string; checkout?: string } | { t: 'gone' } }

/**
 * A subject a message names, inline in its words or as a source, as it can be reached now (decision
 * `typed-references`): the subject's key without a place, its kind, the name a person knows it by, where it is (`shown
 * by RICK-15`, `in FRIDAY-84’s worktree`), why it is gone where it went away, and what a worker runs or reads to open it
 * (a `tower` command or a path). Derived when read, never stored. @since 2.193
 */
export type SubjectView = {
  key: string
  kind: string
  name: string
  where?: string
  gone?: string
  open?: string
  /** The URL in its words or sources that an extension's `links` claimed as this subject. @since 2.196 */
  link?: string
  /** What the extension that owns its kind says of it now, its first badge drawn beside it. @since 2.196 */
  badges?: Badge[]
}

/** A message as a read gives it: its line, its thread, its author and addressees by name, its reactions, its labels (since 2.134) in the order each word was first put on. */
export type MessageView = Message & {
  /**
   * The ruling on each block of its `x` by capability (`messaging/blocks.ts`): `checked`, written by its capability's
   * code on its place's shape; `unchecked`, from before the rule; `ignored`, with why. On every read of messages.
   * @since 2.209
   */
  blocks?: Record<string, BlockView>
  root: number
  home: string
  author: Party
  addressed?: Party[]
  reactions?: { emoji: string; by: Party[] }[]
  labels?: LabelView[]
  /** Paths in the words, with their current discussions, on history and thread reads. @since 2.161 */
  documents?: (DocumentInfo & { word: string })[]
  /**
   * The images its words draw from a file the tower can read, each by its path as written and its size as a browser
   * lays it out, read from the file's head now, on history, thread and pending reads: a page lays each out before its bytes
   * arrive. @since 2.205
   */
  images?: { src: string; w: number; h: number }[]
  /**
   * The subjects its words' `tower:` links and its sources name, each once, as they are now; a kind no running part of
   * the tower knows is left out. On every read of messages. @since 2.193
   */
  subjects?: SubjectView[]
}

/**
 * One way a message points at a key, as `messaging/refs` gives it, with the key it names as written there: its thread is
 * homed on it (`home`), a source names it, with the place and the words quoted (`source`), a `tower:` link in its words
 * names it (`inline`), one of its labels points at it, with the word and who set it (`label`), its words mention it where a
 * reader links the mention (`mention`: `m412`, `#releases`, a document's path, as written), or a URL in it that an
 * extension's `links` claims names it (`link`). A `#channel` mention points at the channel holding that name now.
 * @since 2.206
 */
export type RefWay =
  | { how: 'home'; key: string }
  | { how: 'source'; key: string; place?: string; quote?: string }
  | { how: 'inline'; key: string; place?: string }
  | { how: 'label'; key: string; word: string; by: Party; place?: string }
  | { how: 'mention'; key: string; word: string }
  | { how: 'link'; key: string; link: string }

/**
 * A message that points at a key: where it is (its thread's root and home, named in the answer's `names`), who wrote it
 * and when, every way it points there, its first line, and every key it points at, each one a key `messaging/refs` takes.
 * @since 2.206
 */
export type RefRow = { m: number; root: number; home: string; author: Party; at: string; ways: RefWay[]; snippet: string; keys: string[] }

/**
 * The homes and follow targets a read mentions, each by its key, as a person names them: `#releases`, `@HOLMES-42`,
 * `@user`, `./kb/x.md` (a document by its path in its repo), an absolute path, `thread m412`; a subject home by the name
 * its `SubjectView` gives (@since 2.206), its key for a kind nothing running declares. @since 2.109
 */
export type Names = Record<string, string>

/**
 * Why a worker hasn't cleared a message yet, where the tower can tell: it is off duty, its session isn't running, the
 * user's stop holds its wake, its runtime takes no notices, the tower woke it (`at`, epoch ms), or not yet.
 */
export type Held = { t: 'off-duty' } | { t: 'not-running' } | { t: 'stopped' } | { t: 'no-notices' } | { t: 'woken'; at: number } | { t: 'not-woken' }

/** Who a message reached, and who of them still has it, each with why when the tower can tell (`held`, @since 2.111). */
export type Reach = { reached: Party[]; pending: (Party & { held?: Held })[] }

export type MessagingReads = {
  /** Recipients once each, with the same reasons as pending. Mention words omit the leading @. @since 2.173 */
  'messaging/reach': {
    reached: (Party & { reasons: string[] })[]
    mentions: { word: string; worker: Party }[]
    unknown: { word: string; message: string; closest?: string }[]
    names: Names
  }
  /**
   * Activity in message order with all recipients, including followers who cleared it. @since 2.165 Each recipient
   * that cleared it says when (`clearedAt`, epoch ms): by a reply, an ack, a reaction or a label. @since 2.172
   * Each recipient says why it was reached (`reasons`, `reachOf`'s reasons). @since 2.%NEXT:tower%
   */
  'messaging/activity': { messages: (MessageView & { reached: (Party & { reasons: string[]; clearedAt?: number })[]; threadSize: number })[]; names: Names }
  /** One entry per worker or author. goneAt is epoch ms. @since 2.171 */
  'messaging/participants': { home: string; participants: Participant[] }
  /** Document homes and paths by the name requested, including path: homes since 2.171. @since 2.161 */
  'messaging/documents': { documents: Record<string, DocumentInfo> }
  /** The subjects keys and URLs name, as a message read gives a message's: one per URL a claim takes. @since 2.197 */
  'messaging/subjects': { subjects: SubjectView[] }
  /** What a worker still has, oldest first, each with why it reached them. @since 2.105 */
  'messaging/pending': { worker: Party; messages: (MessageView & { reasons: string[] })[]; names: Names }
  /** A worker's own messages, each with who it reached and who still has it. @since 2.105 */
  'messaging/sent': { worker: Party; messages: (MessageView & { reach: Reach })[]; names: Names }
  /** Where each message lives, with the root author and the inbox owner's peers for direct navigation. @since 2.158 */
  'messaging/locations': { locations: { n: number; root: number; home: string; author: string; peers: string[] }[] }
  /**
   * What points at each key asked, newest first: the subject it names as it is now (none for a home or a kind nothing
   * running knows), how many messages point there before the limit, and those messages. @since 2.206
   */
  'messaging/refs': { refs: { key: string; subject?: SubjectView; total: number; rows: RefRow[] }[]; names: Names }
  /** Matching threads by latest activity, with the count before the limit. @since 2.170 */
  'messaging/threads': {
    threads: { root: number; firstLine: string; home: string; participants: Party[]; size: number; lastAt: string }[]
    names: Names
    total: number
  }
  /** A message's thread, its root first, and the message's reach. @since 2.105 */
  'messaging/thread/<m>': {
    m: number
    root: number
    home: string
    /** The named sides of a one-to-one inbox thread, with the caller as "you" where they are a participant. Absent for other threads. @since 2.124 */
    direct?: string
    reach: Reach
    messages: MessageView[]
    names: Names
  }
  /** A home's messages, or the direct messages between the caller and a worker (`with`). @since 2.105 */
  'messaging/history': { home: string; with?: Party; messages: MessageView[]; names: Names }
  /** The log's facts after the cursor; `through`, the last one read; `last`, the log's last. @since 2.105 */
  'messaging/facts': { facts: Enriched[]; through: number; last: number }
  /** Every channel with its home key. @since 2.105 */
  'messaging/channels': { channels: { n: number; name: string; about: string; home: string }[] }
  /** The worker's effective mail notice interval. @since 2.159 */
  'messaging/cooldown': { seconds: number; source: 'assignment' | 'messaging.cooldownSeconds' | 'default' }
  /** A worker's follows, each with the session that made it last. @since 2.106 */
  'messaging/follows': { worker: Party; follows: { on: string; session: string }[]; names: Names }
  /** The workers following a home or a thread. @since 2.106 */
  'messaging/followers': { on: string; followers: Party[]; names: Names }
  /** The calling session's notice while its latest wake is outstanding: the wake's `through` and the fixed text. @since 2.108 */
  'messaging/notice': { notice?: { through: number; wake: number; text: string } }
}

/**
 * The live view's messages, `messaging/live` on the mux: the log's last `n` as watching begins, then each fact as it is
 * written, enriched as the facts read gives it; `error` ends it. A reader catches up to `last` with the facts read from
 * its own cursor, so a reconnect loses nothing. @since 2.107
 */
export type MessagingMsg = { t: 'messaging'; last: number } | { t: 'fact'; fact: Enriched } | { t: 'error'; message: string }
