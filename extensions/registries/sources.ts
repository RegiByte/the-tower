/**
 * A registry's source as data: which URLs git may be handed, how a URL is spelled for matching, the key a source is
 * read by, which tags are versions, and what `git ls-remote` and git's failures say. Pure.
 */
import { createHash } from 'node:crypto'

/** How a source follows its repo: its version tags, or one branch, whose every commit is unreleased. */
export type Follow = 'tags' | { branch: string }

/** A source as the settings hold it. */
export type Source = { t: 'git'; url: string; follow: Follow }

/** The schemes git may be handed: `ext::` and every other transport are refused before git sees them. */
const SCHEMES = new Set(['https:', 'ssh:', 'file:'])

/** `user@host:path`, the scp-like spelling of an ssh URL. */
const SCP = /^([^\s/:@]+)@([^\s/:]+):(.+)$/

/** Why git may not be handed `url`, opening with `unsupported:`; undefined when it may. */
export const urlProblem = (url: string): string | undefined => {
  if (url.startsWith('-')) return `unsupported: ${JSON.stringify(url)} starts with "-", which git would read as an option`
  if (/^[A-Za-z][A-Za-z0-9+.-]*::/.test(url)) return `unsupported: ${JSON.stringify(url)} names a git transport ("<transport>::"), which runs a command: use an https, ssh or file URL`
  if (/[\s\x00-\x1f\x7f]/.test(url)) return `unsupported: ${JSON.stringify(url)} holds whitespace or a control character`
  const scheme = /^([A-Za-z][A-Za-z0-9+.-]*):\/\//.exec(url)
  if (scheme) {
    let parsed: URL
    try {
      parsed = new URL(url)
    } catch {
      return `unsupported: ${JSON.stringify(url)} is no URL`
    }
    if (!SCHEMES.has(parsed.protocol)) return `unsupported: ${parsed.protocol.slice(0, -1)} URLs aren't fetched: use https:, ssh:, file: or user@host:path`
    if (parsed.password !== '' || (parsed.protocol === 'https:' && parsed.username !== ''))
      return 'unsupported: the URL carries credentials, which the jobs log would keep: use an SSH key, or a credential helper named in the settings'
    if (parsed.protocol === 'file:' && parsed.host !== '') return `unsupported: ${url} names a host: a local repo is file:///<absolute path>`
    return undefined
  }
  if (SCP.test(url)) return undefined
  return `unsupported: ${JSON.stringify(url)} is neither an https, ssh or file URL nor user@host:path (a local repo is file:///<absolute path>)`
}

const trimmed = (path: string): string => path.replace(/\/+$/, '').replace(/\.git$/, '').replace(/\/+$/, '')

/** A URL as sources are matched by, for a URL `urlProblem` passes: its host lowercased, a trailing `/` and `.git` dropped, the scheme kept. */
export const normalUrl = (url: string): string => {
  const scp = SCP.exec(url)
  if (scp) return `${scp[1]}@${scp[2]!.toLowerCase()}:${trimmed(scp[3]!)}`
  const parsed = new URL(url)
  const user = parsed.username ? `${parsed.username}@` : ''
  return `${parsed.protocol}//${user}${parsed.host.toLowerCase()}${trimmed(decodeURIComponent(parsed.pathname))}`
}

/** The key a source is read by (`registries/catalog/<key>`): its repo's name and a hash of its normal URL. */
export const keyOf = (url: string): string => {
  const normal = normalUrl(url)
  const name = (normal.split(/[/:]/).pop() ?? '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'repo'
  return `${name}-${createHash('sha256').update(normal).digest('hex').slice(0, 8)}`
}

/** A source the settings hold that git may not be handed, and why: shown, removable, never checked. */
export type BadSource = { url: string; problem: string }

/** The settings' sources split into those git may be handed and those it may not, so one bad entry costs only itself. */
export const splitSources = (sources: readonly Source[]): { good: Source[]; bad: BadSource[] } => {
  const good: Source[] = []
  const bad: BadSource[] = []
  for (const s of sources) {
    const problem = urlProblem(s.url)
    if (problem) bad.push({ url: withoutUserinfo(s.url), problem: withoutUserinfo(problem) })
    else good.push(s)
  }
  return { good, bad }
}

/** The source in `sources` that `url` names: by its normal spelling, or, for a URL git may not be handed, as written or as shown (userinfo dropped). */
export const sourceAt = (sources: readonly Source[], url: string): { source: Source; index: number } | undefined => {
  const normal = urlProblem(url) === undefined ? normalUrl(url) : undefined
  const index = sources.findIndex((s) => {
    if (urlProblem(s.url) !== undefined) return s.url === url || withoutUserinfo(s.url) === url
    return s.url === url || (normal !== undefined && normalUrl(s.url) === normal)
  })
  return index < 0 ? undefined : { source: sources[index]!, index }
}

/** A version tag: repo-wide (`v1.2.0`, `1.2`), or one entry's (`<id>/v1.2.0`). Pre-releases are none. */
export type VersionTag = { ref: string; id?: string; version: string; parts: [number, number, number] }

const VERSION = /^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?$/

/** The version tag `ref` names, or undefined when it names none. */
export const versionTagOf = (ref: string): VersionTag | undefined => {
  if (!ref.startsWith('refs/tags/')) return undefined
  const name = ref.slice('refs/tags/'.length)
  const slash = name.lastIndexOf('/')
  const id = slash < 0 ? undefined : name.slice(0, slash)
  const version = name.slice(slash + 1)
  const match = VERSION.exec(version)
  if (!match || id === '' || id?.includes('/')) return undefined
  const parts: [number, number, number] = [Number(match[1]), Number(match[2] ?? 0), Number(match[3] ?? 0)]
  return { ref, ...(id !== undefined && { id }), version, parts }
}

/** Newest first: by version, then by name, so `v1.2` and `v1.2.0` keep one order. */
export const byNewest = (a: VersionTag, b: VersionTag): number =>
  b.parts[0] - a.parts[0] || b.parts[1] - a.parts[1] || b.parts[2] - a.parts[2] || b.ref.localeCompare(a.ref)

/** The ref a branch is listed by. */
export const branchRef = (branch: string): string => `refs/heads/${branch}`

/** `git ls-remote`'s lines as each ref's commit, an annotated tag's peeled (`^{}`) over the tag object. */
export const lsRemoteRefs = (stdout: string): Record<string, string> => {
  const refs: Record<string, string> = {}
  const peeled: Record<string, string> = {}
  for (const line of stdout.split('\n')) {
    const [oid, ref] = line.split('\t')
    if (!oid || !ref) continue
    if (ref.endsWith('^{}')) peeled[ref.slice(0, -3)] = oid
    else refs[ref] = oid
  }
  return { ...refs, ...peeled }
}

/** The refs a source follows, as listed: every version tag, or its branch. */
export const followed = (follow: Follow, listed: Record<string, string>): Record<string, string> =>
  follow === 'tags'
    ? Object.fromEntries(Object.entries(listed).filter(([ref]) => versionTagOf(ref)))
    : Object.fromEntries(Object.entries(listed).filter(([ref]) => ref === branchRef(follow.branch)))

/** Why a check of a source failed, as stored: the core code it maps to is `coreCodeOf`'s. */
export type FailCode = 'unreachable' | 'auth' | 'not-found' | 'moved' | 'timeout'

/** Userinfo in URLs dropped, so no credential reaches a fact. */
export const withoutUserinfo = (text: string): string => text.replace(/([a-z][a-z0-9+.-]*:\/\/)[^/@\s]*@/gi, '$1')

/** What git said, as one line for a fact: its first `fatal:` or `error:` line, else its last, userinfo dropped, capped. */
export const gitWords = (stderr: string): string => {
  const lines = stderr.split('\n').map((l) => l.trim()).filter(Boolean)
  const said = lines.find((l) => /^(fatal|error):/.test(l)) ?? lines.at(-1) ?? ''
  return withoutUserinfo(said).slice(0, 300)
}

/** The code a failed git call against a remote comes to, read from its stderr. */
export const failCodeOf = (stderr: string, timedOut: boolean): FailCode => {
  if (timedOut) return 'timeout'
  if (/authentication failed|permission denied|could not read (username|password)|terminal prompts disabled|host key verification failed|publickey/i.test(stderr)) return 'auth'
  if (/repository not found|not found|does not appear to be a git repository|does not exist|no such file or directory/i.test(stderr)) return 'not-found'
  return 'unreachable'
}

/** The core's error code each stored code maps to (the spec's codes table): the stored word opens the message. */
export const coreCodeOf = (code: FailCode): 'offline' | 'not_found' | 'changed' =>
  code === 'not-found' ? 'not_found' : code === 'moved' ? 'changed' : 'offline'
