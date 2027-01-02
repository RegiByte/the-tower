/**
 * The messaging log folded into an index: who each message reached, what is still pending for whom, who follows what.
 * Pure over the log alone, so the writer's live state and a cold fold of the same lines are equal. No bodies: a
 * message's words stay in its line, found by `month` and `offset`.
 */
import type { Fact, Message, Ref } from './facts.ts'
import { channelHome, inboxHome, messageNumber, placeOf, threadKey, USER } from './keys.ts'

/** A line of the log: its fact, the month file it is in (`2026-12`) and its byte offset there. */
export type Line = { fact: Fact; month: string; offset: number }

/** A label on a message: the worker that set it last, when, and what it points at. */
export type Label = { w: string; at: string; ref?: Ref }

/** An indexed message: where its thread is, who wrote it, whom it addressed, where its line is, and every worker it reached with why (`reachOf`). */
type Indexed = { at: number; root: number; home: string; w: string; to?: readonly string[]; month: string; offset: number; reach: ReadonlyMap<string, string[]> }

export type State = {
  /** The last `n` folded: the writer's next fact is one past it. */
  last: number
  /** When the log's first fact was written: no session that ended before it can hold a follow. */
  began?: string
  /** Each month file's first `n`: a read from a cursor opens no earlier month. */
  months: Map<string, number>
  channels: Map<number, { name: string; about: string }>
  msgs: Map<number, Indexed>
  /** Each thread's messages by its root, in order. */
  threads: Map<number, number[]>
  /** Each home's threads by root, in order. */
  homes: Map<string, number[]>
  /** Each worker's messages, in order. */
  authored: Map<string, number[]>
  /** The messages each worker wrote or was reached by, in order: a worker's activity, read without a walk of the log. */
  involved: Map<string, number[]>
  /** What each worker still has: by worker, each message's reasons. A reply's `ack`, an `ack`, a `react` and a `label` clear the writer's own. */
  pending: Map<string, Map<number, string[]>>
  /** When each worker cleared each message it had, by message then worker, in epoch ms: one cleared stays cleared. */
  clears: Map<number, Map<string, number>>
  cooldowns: Map<string, { session: string; seconds: number }>
  /** Each worker's follows: by target, the session that followed it last. */
  follows: Map<string, Map<string, string>>
  /** Each message's reactions: by emoji, the workers who gave it. */
  reactions: Map<number, Map<string, Set<string>>>
  /** Each message's labels by word, in the order each word was first put on: setting a word again replaces its label in place. */
  labels: Map<number, Map<string, Label>>
  /** The sessions whose assignment ended. */
  retired: Set<string>
}

const emptyState = (): State => ({
  last: 0,
  months: new Map(),
  channels: new Map(),
  msgs: new Map(),
  threads: new Map(),
  homes: new Map(),
  authored: new Map(),
  involved: new Map(),
  pending: new Map(),
  clears: new Map(),
  cooldowns: new Map(),
  follows: new Map(),
  reactions: new Map(),
  labels: new Map(),
  retired: new Set(),
})

/** `map` with `key`'s value replaced by `f` of it: nested values are never changed in place, so a shallow copy of a state is a whole one. */
const updated = <K, V>(map: Map<K, V>, key: K, f: (held: V | undefined) => V) => map.set(key, f(map.get(key)))

const pushed = <K>(map: Map<K, number[]>, key: K, n: number) => updated(map, key, (held) => [...(held ?? []), n])

/** A message's thread: a post opens one at its home, a reply joins the thread of the message it answers. */
export const placeIn = (state: State, m: Message): { root: number; home: string } =>
  m.t === 'post' ? { root: m.n, home: m.home } : { root: state.msgs.get(m.re)!.root, home: state.msgs.get(m.re)!.home }

/** Every worker a message reaches, each with its reasons, each reason once, its author left out. */
export const reachOf = (state: State, m: Message): Map<string, string[]> => {
  const { root, home } = placeIn(state, m)
  const reasons = new Map<string, string[]>()
  const add = (w: string, reason: string) => {
    const held = reasons.get(w) ?? []
    if (!held.includes(reason)) reasons.set(w, [...held, reason])
  }
  const thread = threadKey(root)
  for (const [w, ons] of state.follows) {
    if (ons.has(home)) add(w, `follow ${home}`)
    if (ons.has(thread)) add(w, `follow ${thread}`)
  }
  for (const w of m.to ?? []) add(w, 'to')
  if (m.t === 'reply') for (const w of state.msgs.get(root)!.to ?? []) add(w, 'to')
  const place = placeOf(home)
  if (place.t === 'inbox' && m.t === 'post') add(place.owner, 'inbox')
  if (place.t === 'inbox' && m.t === 'reply') {
    add(place.owner, 'direct')
    add(state.msgs.get(root)!.w, 'direct')
  }
  if (m.t === 'reply') add(state.msgs.get(m.re)!.w, 'reply')
  reasons.delete(m.w)
  return reasons
}

const cleared = (state: State, w: string, ids: number[], at: string) => {
  const held = state.pending.get(w)
  const now = ids.filter((id) => held?.has(id))
  if (!now.length) return
  updated(state.pending, w, () => new Map([...held!].filter(([m]) => !now.includes(m))))
  for (const m of now) updated(state.clears, m, (by) => new Map(by).set(w, Date.parse(at)))
}

const followsChanged = (state: State, w: string, f: (ons: Map<string, string>) => void) =>
  updated(state.follows, w, (held) => {
    const ons = new Map(held)
    f(ons)
    return ons
  })

const reactionsChanged = (state: State, m: number, emoji: string, f: (ws: Set<string>) => void) =>
  updated(state.reactions, m, (held) => {
    const ws = new Set(held?.get(emoji))
    f(ws)
    return new Map(held).set(emoji, ws)
  })

const labelsChanged = (state: State, m: number, f: (words: Map<string, Label>) => void) =>
  updated(state.labels, m, (held) => {
    const words = new Map(held)
    f(words)
    return words
  })

/**
 * The state after one line. It sets entries of `state`'s own maps and never changes a value inside them, so a step on
 * `copyState(state)` leaves `state` as it was: the writer's next state, computed before its line is durable.
 */
export const step = (state: State, { fact, month, offset }: Line): State => {
  state.last = fact.n
  state.began ??= fact.at
  if (!state.months.has(month)) state.months.set(month, fact.n)
  switch (fact.t) {
    case 'channel':
    case 'describe':
      state.channels.set(fact.t === 'channel' ? fact.n : fact.channel, { name: fact.name, about: fact.about })
      break
    case 'post':
    case 'reply': {
      const { root, home } = placeIn(state, fact)
      const reach = reachOf(state, fact)
      state.msgs.set(fact.n, { at: Date.parse(fact.at), root, home, w: fact.w, ...(fact.to && { to: fact.to }), month, offset, reach })
      pushed(state.threads, root, fact.n)
      if (root === fact.n) pushed(state.homes, home, fact.n)
      pushed(state.authored, fact.w, fact.n)
      for (const w of [fact.w, ...reach.keys()]) pushed(state.involved, w, fact.n)
      for (const [w, reasons] of reach) updated(state.pending, w, (held) => new Map(held).set(fact.n, reasons))
      cleared(state, fact.w, fact.ack ?? [], fact.at)
      break
    }
    case 'ack':
      cleared(state, fact.w, fact.ids, fact.at)
      break
    case 'react':
      reactionsChanged(state, fact.m, fact.emoji, (ws) => ws.add(fact.w))
      cleared(state, fact.w, [fact.m], fact.at)
      break
    case 'unreact':
      reactionsChanged(state, fact.m, fact.emoji, (ws) => ws.delete(fact.w))
      break
    case 'label':
      labelsChanged(state, fact.m, (words) => words.set(fact.word, { w: fact.w, at: fact.at, ...(fact.ref && { ref: fact.ref }) }))
      cleared(state, fact.w, [fact.m], fact.at)
      break
    case 'unlabel':
      labelsChanged(state, fact.m, (words) => words.delete(fact.word))
      break
    case 'cooldown':
      if (fact.seconds === null) state.cooldowns.delete(fact.w)
      else state.cooldowns.set(fact.w, { session: fact.by, seconds: fact.seconds })
      break
    case 'follow':
      followsChanged(state, fact.w, (ons) => ons.set(fact.on, fact.by))
      break
    case 'unfollow':
      followsChanged(state, fact.w, (ons) => ons.delete(fact.on))
      break
    case 'retire':
      if (fact.endsCooldown) state.cooldowns.delete(fact.w)
      followsChanged(state, fact.w, (ons) => (fact.ends ?? []).forEach((on) => ons.delete(on)))
      state.retired.add(fact.session)
      break
  }
  return state
}

/** A copy `step` can change without touching `state`: its maps and set copied, the values they hold shared. */
export const copyState = (state: State): State => ({
  ...state,
  months: new Map(state.months),
  channels: new Map(state.channels),
  msgs: new Map(state.msgs),
  threads: new Map(state.threads),
  homes: new Map(state.homes),
  authored: new Map(state.authored),
  involved: new Map(state.involved),
  pending: new Map(state.pending),
  clears: new Map(state.clears),
  cooldowns: new Map(state.cooldowns),
  follows: new Map(state.follows),
  reactions: new Map(state.reactions),
  labels: new Map(state.labels),
  retired: new Set(state.retired),
})

/** Lines folded from the empty state: the cold fold. */
export const fold = (lines: Iterable<Line>): State => {
  let state = emptyState()
  for (const line of lines) state = step(state, line)
  return state
}

/** A page of a list in `n` order: up to `limit` before or after a cursor, oldest first. */
export type Page = ({ before: number } | { after: number }) & { limit: number }

export const paged = (ns: number[], page: Page): number[] =>
  'before' in page ? ns.filter((n) => n < page.before).slice(-page.limit) : ns.filter((n) => n > page.after).slice(0, page.limit)

/** What a worker still has, in `n` order, each with its reasons. */
export const pending = (state: State, w: string): { m: number; reasons: string[] }[] =>
  [...(state.pending.get(w) ?? [])].map(([m, reasons]) => ({ m, reasons }))

/** Each worker's pending messages counted by the home of their thread, by worker key: a worker with none is left out. */
export const countsByHome = (state: State): Map<string, Record<string, number>> =>
  new Map(
    [...state.pending].flatMap(([w, held]) => {
      if (!held.size) return []
      const counts: Record<string, number> = {}
      for (const m of held.keys()) {
        const home = state.msgs.get(m)!.home
        counts[home] = (counts[home] ?? 0) + 1
      }
      return [[w, counts]]
    }),
  )

/** A worker's messages. */
export const sent = (state: State, w: string, page: Page): number[] => paged(state.authored.get(w) ?? [], page)

/** A numbered hit comes first. Only an explicit message id rules out searching other threads by text. */
export const recentThreads = (state: State, home: string | undefined, q: string) => {
  const number = messageNumber(q)
  const root = number === undefined ? undefined : state.msgs.get(number)?.root
  const exact = number !== undefined && q.startsWith('m')
  const roots = exact ? (root ? [root] : []) : home ? state.homes.get(home) ?? [] : state.threads.keys()
  const threads = []
  for (const id of roots) {
    const post = state.msgs.get(id)!
    if (home && post.home !== home) continue
    const ns = state.threads.get(id)!
    const last = ns.at(-1)!
    threads.push({ root: id, home: post.home, ns, last, at: state.msgs.get(last)!.at, numbered: id === root })
  }
  return threads.sort((a, b) => Number(b.numbered) - Number(a.numbered) || b.at - a.at || b.last - a.last)
}

/** A thread's messages, its root first. */
export const thread = (state: State, root: number, page: Page): number[] => paged(state.threads.get(root) ?? [], page)

/** Every message at a home, threads interleaved in `n` order. */
export const history = (state: State, home: string, page: Page): number[] =>
  paged((state.homes.get(home) ?? []).flatMap((root) => state.threads.get(root)!).sort((a, b) => a - b), page)

/** The peers paired with an inbox owner by the root of a direct conversation. */
export const peersOf = (msg: Indexed, owner: string): string[] =>
  msg.w === owner ? [...msg.reach.keys()] : [msg.w]

/**
 * The direct messages between two workers, or a worker and the user: the threads in either's inbox the other opened, or
 * its owner opened and the other was reached by (the user writes to a worker from their own inbox).
 */
export const pairOf = (state: State, a: string, b: string, page: Page): number[] => {
  const opened = (owner: string, other: string) =>
    (state.homes.get(inboxHome(owner)) ?? []).filter((root) => {
      const msg = state.msgs.get(root)!
      return peersOf(msg, owner).includes(other)
    })
  const roots = [...opened(a, b), ...opened(b, a)]
  return paged(roots.flatMap((root) => state.threads.get(root)!).sort((x, y) => x - y), page)
}

/** A worker's follows, each with the session that made it. */
export const followsOf = (state: State, w: string): { on: string; session: string }[] =>
  [...(state.follows.get(w) ?? [])].map(([on, session]) => ({ on, session }))

/** The workers following a home or thread. */
export const followers = (state: State, on: string): string[] => [...state.follows].filter(([, ons]) => ons.has(on)).map(([w]) => w)

/** When a worker cleared a message it had, in epoch ms: `undefined` while it still has it, or never had it. */
export const clearedAt = (state: State, m: number, w: string): number | undefined => state.clears.get(m)?.get(w)

/** Who a message reached, and who of them still has it. */
export const reach = (state: State, m: number): { reached: string[]; pending: string[] } => {
  const reached = [...state.msgs.get(m)!.reach.keys()]
  return { reached, pending: reached.filter((w) => state.pending.get(w)?.has(m)) }
}

/** A channel's key by its current name. */
export const channelNamed = (state: State, name: string): string | undefined => {
  const found = [...state.channels].find(([, c]) => c.name === name)
  return found && channelHome(found[0])
}

/** Whether a home is a worker's inbox, not the user's. */
export const isWorkerInbox = (home: string): boolean => {
  const place = placeOf(home)
  return place.t === 'inbox' && place.owner !== USER
}

/**
 * A fact as the facts read gives it: a message, or a reaction or label on one, with its thread's root and home; a
 * message also with every worker it reached, by worker key, and why (`reachOf`'s reasons: `to`, `reply`, `inbox`,
 * `direct`, `follow <home or thread>`), its author never among them (@since 2.185).
 */
export type Enriched = Fact & { root?: number; home?: string; reach?: Record<string, string[]> }

/** `fact` with its thread's root and home, when it is a message or names one, and a message's reach. */
export const enriched = (state: State, fact: Fact): Enriched => {
  if (fact.t === 'post' || fact.t === 'reply') {
    const msg = state.msgs.get(fact.n)!
    return { ...fact, root: msg.root, home: msg.home, reach: Object.fromEntries(msg.reach) }
  }
  const msg = fact.t === 'react' || fact.t === 'unreact' || fact.t === 'label' || fact.t === 'unlabel' ? state.msgs.get(fact.m) : undefined
  return msg ? { ...fact, root: msg.root, home: msg.home } : fact
}

/** Whether an enriched fact is at a home starting with `prefix`: only messages, reactions and labels are at a home. */
export const atHome = (fact: Enriched, prefix: string): boolean => fact.home !== undefined && fact.home.startsWith(prefix)

/** The months a read after `after` opens: the one holding `after + 1` and every later one. */
export const monthsAfter = (state: State, after: number): string[] => {
  const months = [...state.months].sort((a, b) => a[1] - b[1])
  const from = months.findLastIndex(([, first]) => first <= after + 1)
  return months.slice(Math.max(0, from)).map(([month]) => month)
}

/** Every channel by its `n`, with its current name and description. */
export const channelsOf = (state: State): { n: number; name: string; about: string }[] => [...state.channels].map(([n, c]) => ({ n, ...c }))
