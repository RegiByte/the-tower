/**
 * The messaging log's facts: what the tower did, for which caller, in which order (decision `messaging-log`). One plain
 * JSON object per line, tagged by `t`, numbered by `n`, one counter over the whole log: a message's id is its `n`.
 */

import type { Boundary } from '../shared/extensions.ts'

/** A reference inside a message: it points at something and adds nobody to its audience. */
export type Ref =
  | { t: 'message'; m: number; quote?: string }
  | { t: 'subject'; id: string; quote?: string; where?: string }
  | { t: 'link'; href: string }

/** What every fact carries: its place in the log, when it was written, the session or actor that acted, and the worker the tower took it for. */
type Stamped = { n: number; at: string; by: string; w: string }

/** What a message carries beside its words. */
type Carried = {
  text: string
  refs?: Ref[]
  /** Worker keys the message is addressed to. */
  to?: string[]
  /** The author's own pending messages this one clears, published together with it. */
  ack?: number[]
  /** Data by extension, `x.<cap>` written only by `<cap>`'s own code (`messaging/blocks.ts`). */
  x?: Record<string, unknown>
  /** The extension verbs a nested call passed through. */
  via?: string[]
  /** Where the extension code that wrote it runs, when an extension's did: what its `x` block is checked against. */
  as?: Boundary
}

export type ChannelFact = Stamped & { t: 'channel'; name: string; about: string }
export type DescribeFact = Stamped & { t: 'describe'; channel: number; name: string; about: string }
/** Opens a thread at `home`; `file` is the absolute path observed for a `doc:` home. */
export type PostFact = Stamped & Carried & { t: 'post'; home: string; file?: string }
export type ReplyFact = Stamped & Carried & { t: 'reply'; re: number }
export type AckFact = Stamped & { t: 'ack'; ids: number[] }
export type ReactFact = Stamped & { t: 'react'; m: number; emoji: string }
export type UnreactFact = Stamped & { t: 'unreact'; m: number; emoji: string }
/** Puts `word` on message `m`, pointing at `ref` when it names one; a word already there is replaced, its setter and ref with it. */
export type LabelFact = Stamped & { t: 'label'; m: number; word: string; ref?: Ref }
/** Takes `word` off message `m`, whoever set it. */
export type UnlabelFact = Stamped & { t: 'unlabel'; m: number; word: string }
/** A worker's notice interval for this assignment. Null restores the configured interval. */
export type CooldownFact = Stamped & { t: 'cooldown'; seconds: number | null }
/** One reason for attention: `on` is a home or `thread:<root>`. */
export type FollowFact = Stamped & { t: 'follow'; on: string; file?: string }
export type UnfollowFact = Stamped & { t: 'unfollow'; on: string }

/** How an assignment ended: a session's own exit, the user letting it go, or the user's explicit retire. */
export type End = 'exit' | 'let-go' | 'user'

/** A session's assignment ended: `ends` are the follows it took away, computed when written. Written by the tower. */
export type RetireFact = Omit<Stamped, 'by'> & { t: 'retire'; by: 'tower'; session: string; end: End; ends?: string[]; endsCooldown?: true }

export type Fact = ChannelFact | DescribeFact | PostFact | ReplyFact | AckFact | ReactFact | UnreactFact | LabelFact | UnlabelFact | CooldownFact | FollowFact | UnfollowFact | RetireFact

export type Message = PostFact | ReplyFact

/** A fact before the writer numbers and times it. */
export type Draft<F extends Fact = Fact> = F extends Fact ? Omit<F, 'n' | 'at'> : never

/** The keys each fact must carry, beside `n`, `at`, `t`, `by` and `w`. */
const REQUIRED: Record<Fact['t'], string[]> = {
  channel: ['name', 'about'],
  describe: ['channel', 'name', 'about'],
  post: ['home', 'text'],
  reply: ['re', 'text'],
  ack: ['ids'],
  react: ['m', 'emoji'],
  unreact: ['m', 'emoji'],
  label: ['m', 'word'],
  unlabel: ['m', 'word'],
  cooldown: ['seconds'],
  follow: ['on'],
  unfollow: ['on'],
  retire: ['session', 'end'],
}

/** A line of the log as its fact. A line that isn't one of the closed set throws, naming what it lacks. */
export const parseFact = (line: string): Fact => {
  const fact = JSON.parse(line) as Record<string, unknown>
  const required = Object.hasOwn(REQUIRED, fact.t as string) ? REQUIRED[fact.t as Fact['t']] : undefined
  if (!required) throw new Error(`not a messaging fact: t is ${JSON.stringify(fact.t)}`)
  const missing = ['n', 'at', 'by', 'w', ...required].filter((key) => fact[key] === undefined)
  if (missing.length) throw new Error(`a ${fact.t} fact without ${missing.join(', ')}`)
  return fact as Fact
}

/** A fact as its line, without the newline. */
export const printFact = (fact: Fact): string => JSON.stringify(fact)
