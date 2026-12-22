/**
 * What registries has seen of its sources, folded from its `seen` stream: `t` where a followed ref pointed whenever
 * that changed (`commit: null` once it is gone, `moved` when a tag that pointed elsewhere now points here), `e` what a
 * commit holds, `h` whether a source answers, at each change, `c` that a check ran, `f` a fetch started as a job and
 * `g` what came of it. Each fact names its source by its normal URL, so it survives the source's removal. What the
 * board, the catalog and the tick derive from it is here too. Pure.
 */
import type { StreamFact } from '/lib/extension.js'
import { branchRef, byNewest, keyOf, normalUrl, versionTagOf, type FailCode, type Follow, type Source, type VersionTag } from './sources.ts'
import type { Entry } from './tree.ts'

export const SEEN = 'seen'

/** Where a ref pointed: `last` the commit it pointed at before it went, while `commit` is null. */
export type RefSeen = { ref: string; commit: string | null; at: number; moved?: { from: string | null }; last?: string }
export type Health = { ok: boolean; code?: FailCode; message?: string; at: number }
export type Fetching = { job: string; want: Record<string, string>; at: number }

/** One source's facts, by its normal URL. */
export type SourceSeen = {
  refs: Record<string, RefSeen>
  /** Every move of a tag, oldest first: what a rewritten release is read from. */
  moves: RefSeen[]
  commits: Record<string, Entry[]>
  /** Why a commit offers nothing, when its `e` said: a tag naming no commit, a tree no entry may hold. */
  problems: Record<string, string>
  health?: Health
  checkedAt?: number
  fetching?: Fetching
}

export type SeenState = Record<string, SourceSeen>

export const NO_SEEN: SeenState = {}

const EMPTY: SourceSeen = { refs: {}, moves: [], commits: {}, problems: {} }

const updated = (state: SeenState, url: string, change: (s: SourceSeen) => SourceSeen): SeenState => ({ ...state, [url]: change(state[url] ?? EMPTY) })

export const step = (state: SeenState, [at, code, fact]: StreamFact): SeenState => {
  const { url } = fact as { url: string }
  switch (code) {
    case 't': {
      const { ref, commit, moved } = fact as Omit<RefSeen, 'at' | 'last'>
      const was = state[url]?.refs[ref]
      const last = commit === null ? (was?.commit ?? was?.last) : undefined
      const seen: RefSeen = { ref, commit, at, ...(moved && { moved }), ...(last && { last }) }
      return updated(state, url, (s) => ({ ...s, refs: { ...s.refs, [ref]: seen }, moves: moved ? [...s.moves, seen] : s.moves }))
    }
    case 'e': {
      const { commit, entries, problem } = fact as { commit: string; entries: Entry[]; problem?: string }
      return updated(state, url, (s) => ({ ...s, commits: { ...s.commits, [commit]: entries }, problems: problem ? { ...s.problems, [commit]: problem } : s.problems }))
    }
    case 'h': {
      const { ok, code: failed, message } = fact as Omit<Health, 'at'>
      return updated(state, url, (s) => ({ ...s, health: { ok, ...(failed && { code: failed }), ...(message && { message }), at } }))
    }
    case 'c':
      return updated(state, url, (s) => ({ ...s, checkedAt: at }))
    case 'f': {
      const { job, want } = fact as Omit<Fetching, 'at'>
      return updated(state, url, (s) => ({ ...s, fetching: { job, want, at } }))
    }
    case 'g': {
      const { job } = fact as { job: string }
      return updated(state, url, ({ fetching, ...s }) => (fetching && fetching.job !== job ? { ...s, fetching } : s))
    }
    default:
      throw new Error(`The seen stream holds a fact "${code}", which registries never writes`)
  }
}

/**
 * The `t` facts a listing calls for: each followed ref whose commit changed since its last `t`, and each one of the
 * kind followed that is gone. Only a version tag moves: from the last commit it pointed at, so one deleted and pushed
 * again where it was, or a follow changed and back, moves nothing.
 */
export const refChanges = (seen: SourceSeen | undefined, follow: Follow, listed: Record<string, string>): Omit<RefSeen, 'at'>[] => {
  const known = seen?.refs ?? {}
  const isTag = (ref: string) => versionTagOf(ref) !== undefined
  const followedRef = (ref: string) => (follow === 'tags' ? isTag(ref) : ref === branchRef(follow.branch))
  const changed = Object.entries(listed).flatMap(([ref, commit]) => {
    const was = known[ref]
    if (was?.commit === commit) return []
    const from = was?.commit ?? was?.last
    const moved = isTag(ref) && from !== undefined && from !== commit
    return [{ ref, commit, ...(moved && { moved: { from } }) }]
  })
  const gone = Object.values(known)
    .filter((r) => r.commit !== null && followedRef(r.ref) && !(r.ref in listed))
    .map((r) => ({ ref: r.ref, commit: null, ...(isTag(r.ref) && { moved: { from: r.commit } }) }))
  return [...changed, ...gone]
}

/** Health as it changes: a fact only when whether it answers, or why not, is not what the last `h` said. */
export const healthChange = (seen: SourceSeen | undefined, next: Omit<Health, 'at'>): Omit<Health, 'at'> | undefined => {
  const was = seen?.health
  return was && was.ok === next.ok && was.code === next.code ? undefined : next
}

/** A version on offer: the ref it is offered by, the commit it pins and the entry's content there. */
export type Offered = { ref: string; version: string; commit: string; content: string; at: number; unreleased?: true; moved?: true }

const tagsOf = (seen: SourceSeen): (VersionTag & { commit: string; at: number; moved: boolean })[] =>
  Object.values(seen.refs).flatMap((r) => {
    const tag = versionTagOf(r.ref)
    return tag && r.commit ? [{ ...tag, commit: r.commit, at: r.at, moved: r.moved !== undefined }] : []
  })

/** Whether a tag offers an entry: a tag of the entry's own id, or a repo-wide one when the entry has no tags of its own. */
const tagOffers = (tag: { id?: string } | undefined, entry: { id?: string }, own: Set<string>): boolean =>
  tag?.id === undefined ? !(entry.id !== undefined && own.has(entry.id)) : entry.id === tag.id

/**
 * The version tags at a commit that offer the entry in `dir` there, as the catalog offers them: another entry's tags at
 * the same commit are none of its versions.
 */
export const entryTagsAt = (seen: SourceSeen, commit: string, dir: string): (VersionTag & { commit: string; moved: boolean })[] => {
  const entry = seen.commits[commit]?.find((e) => e.dir === dir)
  if (!entry) return []
  const own = ownTagged(seen)
  return tagsOf(seen).filter((t) => t.commit === commit && tagOffers(t, entry, own))
}

/** Each entry's offered versions, newest first, by its dir: per-entry tags when it has any, else repo-wide ones. */
export const offeredOf = (seen: SourceSeen, follow: Follow): Record<string, { entry: Entry; versions: Offered[] }> => {
  const out: Record<string, { entry: Entry; versions: Offered[] }> = {}
  const add = (entry: Entry, offered: Offered) => {
    const at = (out[entry.dir] ??= { entry, versions: [] })
    at.versions.push(offered)
  }
  if (follow !== 'tags') {
    const tip = seen.refs[branchRef(follow.branch)]
    for (const entry of (tip?.commit && seen.commits[tip.commit]) || [])
      add(entry, { ref: tip!.ref, version: `unreleased (branch ${follow.branch})`, commit: tip!.commit!, content: entry.content, at: tip!.at, unreleased: true })
    return out
  }
  const tags = tagsOf(seen).sort(byNewest)
  const ownTags = ownTagged(seen)
  for (const tag of tags) {
    for (const entry of seen.commits[tag.commit] ?? []) {
      if (tagOffers(tag, entry, ownTags)) add(entry, { ref: tag.ref, version: tag.version, commit: tag.commit, content: entry.content, at: tag.at, ...(tag.moved && { moved: true as const }) })
    }
  }
  return out
}

/** Whether a source's check is due: never checked, or checked about `every` ago or longer, with no fetch of it in flight. */
export const isDue = (seen: SourceSeen | undefined, everyMs: number, now: number, fetchRunning: boolean): boolean =>
  !fetchRunning && (seen?.checkedAt === undefined || now - seen.checkedAt >= everyMs - DUE_SLACK_MS)

/** How early a check counts as due: `checkedAt` is stamped once the listing answers, a little after the tick that started it. */
const DUE_SLACK_MS = 5 * 60_000

/**
 * An extension a registry installed, as B2's installs record it: the folder its `path` names, where it came from and
 * the content it holds. Until installs are recorded there are none, and the notices that need one never arise.
 */
export type Installed = { id: string; folder: string; url: string; ref: string; commit: string; dir: string; content: string }

/**
 * A notice: what the user may want to know, never an ask. `rewritten`: a tag moved and an entry's content at it
 * changed or went; `moved`: a tag moved and no entry's content changed; `outdated`: a newer offered version holds
 * other content for an installed extension's dir; `source-removed`: an installed extension's source is no longer in
 * the settings, so nothing more is said of it.
 */
export type Notice =
  | { t: 'rewritten'; key: string; url: string; ref: string; from: string | null; commit: string | null; dirs: string[]; at: number }
  | { t: 'moved'; key: string; url: string; ref: string; from: string | null; commit: string; at: number }
  | { t: 'outdated'; key: string; id: string; url: string; dir: string; content: string; offered: Offered }
  | { t: 'source-removed'; key: string; id: string; url: string }

/** The ids that have tags of their own: repo-wide tags don't offer them. */
const ownTagged = (seen: SourceSeen): Set<string> => new Set(tagsOf(seen).flatMap((t) => (t.id === undefined ? [] : [t.id])))

/** Each dir's content at a commit, of the entries a tag offers: its own entry's, or every entry without tags of its own. */
const contentsAt = (seen: SourceSeen, commit: string | null, tag: VersionTag | undefined, own: Set<string>): Map<string, string> =>
  new Map(
    (commit === null ? [] : (seen.commits[commit] ?? []))
      .filter((e) => tagOffers(tag, e, own))
      .map((e) => [e.dir, e.content]),
  )

/** The notices of each tag whose newest `t` is a move, once the commit it moved to has been read: an unread `from` counts as changed. */
const moveNotices = (url: string, seen: SourceSeen): Notice[] => {
  const own = ownTagged(seen)
  return Object.values(seen.refs).flatMap((r): Notice[] => {
    if (!r.moved || (r.commit !== null && !seen.commits[r.commit])) return []
    const tag = versionTagOf(r.ref)
    const before = contentsAt(seen, r.moved.from, tag, own)
    const after = contentsAt(seen, r.commit, tag, own)
    const dirs = [...new Set([...before.keys(), ...after.keys()])].filter((d) => before.get(d) !== after.get(d)).sort()
    const key = `${keyOf(url)}:${r.ref}:${r.at}`
    return r.commit === null || dirs.length
      ? [{ t: 'rewritten', key, url, ref: r.ref, from: r.moved.from, commit: r.commit, dirs, at: r.at }]
      : [{ t: 'moved', key, url, ref: r.ref, from: r.moved.from, commit: r.commit, at: r.at }]
  })
}

/** Every notice: each source's moved tags, then each installed extension's newer version or removed source. */
export const noticesOf = (state: SeenState, sources: readonly Source[], installed: readonly Installed[]): Notice[] => {
  const followedBy = new Map(sources.map((s) => [normalUrl(s.url), s.follow]))
  const moves = sources.flatMap((s) => {
    const url = normalUrl(s.url)
    return state[url] ? moveNotices(url, state[url]) : []
  })
  const installs = installed.flatMap((i): Notice[] => {
    const follow = followedBy.get(i.url)
    if (follow === undefined) return [{ t: 'source-removed', key: `${i.id}:source-removed:${i.url}`, id: i.id, url: i.url }]
    const newest = state[i.url] ? offeredOf(state[i.url]!, follow)[i.dir]?.versions[0] : undefined
    return newest && newest.content !== i.content
      ? [{ t: 'outdated', key: `${i.id}:outdated:${newest.content}`, id: i.id, url: i.url, dir: i.dir, content: i.content, offered: newest }]
      : []
  })
  return [...moves, ...installs]
}

/** A source as the board carries it: where it stands, keyed for the catalog. */
export type SourceView = {
  t: 'git'
  url: string
  key: string
  name: string
  follow: Follow
  tip?: RefSeen
  health?: Health
  checkedAt?: number
  fetching?: Fetching
}

export const sourceViewOf = (state: SeenState, source: Source): SourceView => {
  const url = normalUrl(source.url)
  const seen = state[url]
  const key = keyOf(source.url)
  const tip = seen && Object.values(seen.refs).sort((a, b) => b.at - a.at)[0]
  return {
    t: 'git',
    url: source.url,
    key,
    name: key.slice(0, key.lastIndexOf('-')),
    follow: source.follow,
    ...(tip && { tip }),
    ...(seen?.health && { health: seen.health }),
    ...(seen?.checkedAt !== undefined && { checkedAt: seen.checkedAt }),
    ...(seen?.fetching && { fetching: seen.fetching }),
  }
}
