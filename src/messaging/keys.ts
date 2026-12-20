/** The names messaging writes: its actors, message ids and homes (decision `messaging-log`). */
import path from 'node:path'

/** The user's actor and worker. */
export const USER = 'user'

/** Messaging's own actor, the author of every `retire`. */
export const TOWER = 'tower'

/** An extension's actor: the capability it provides, whichever extension provides it now. */
export const extensionActor = (cap: string) => `x:${cap}`

/** A message as people name it: `m412`. */
export const messageLabel = (n: number) => `m${n}`

/** A message's `n` from `412` or `m412`; `undefined` for anything else. */
export const messageNumber = (word: string): number | undefined => {
  const match = /^m?([1-9]\d*)$/.exec(word)
  return match ? Number(match[1]) : undefined
}

export const channelHome = (n: number) => `channel:${n}`

export const inboxHome = (owner: string) => `inbox:${owner}`

/** A thread as a follow names it: by its root. */
export const threadKey = (root: number) => `thread:${root}`

/** What a home or follow target is, read from its key. A home no kind here names is an extension's subject. */
export type Place =
  | { t: 'channel'; channel: number }
  | { t: 'inbox'; owner: string }
  | { t: 'doc' }
  | { t: 'path' }
  | { t: 'thread'; root: number }
  | { t: 'subject' }

export const placeOf = (key: string): Place => {
  const colon = key.indexOf(':')
  const [kind, rest] = colon === -1 ? [key, ''] : [key.slice(0, colon), key.slice(colon + 1)]
  if (kind === 'channel' && /^[1-9]\d*$/.test(rest)) return { t: 'channel', channel: Number(rest) }
  if (kind === 'thread' && /^[1-9]\d*$/.test(rest)) return { t: 'thread', root: Number(rest) }
  if (kind === 'inbox' && rest) return { t: 'inbox', owner: rest }
  if (kind === 'doc' && rest) return { t: 'doc' }
  if (kind === 'path' && rest.startsWith('/')) return { t: 'path' }
  return { t: 'subject' }
}

/** A checkout of a floor's repo: the hub's or a worktree's, at its absolute root. */
export type Checkout = { floor: string; repo: string; root: string }

/**
 * A document's home: `doc:<floor>/<repo>/<path in the repo>` for a file inside any checkout of a floor's repo, so every
 * checkout's copy shares one discussion; otherwise `path:<absolute path>`, a leading `~` expanded to `home`, links
 * left as they are.
 */
export const documentHome = (file: string, checkouts: Checkout[], home: string): string => {
  const absolute = file === '~' || file.startsWith('~/') ? path.join(home, file.slice(1)) : path.resolve(file)
  const inside = checkouts
    .map((c) => ({ c, rel: path.relative(c.root, absolute) }))
    .filter(({ rel }) => rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel))
    .sort((a, b) => a.rel.length - b.rel.length)[0]
  return inside ? `doc:${inside.c.floor}/${inside.c.repo}/${inside.rel.split(path.sep).join('/')}` : `path:${absolute}`
}
