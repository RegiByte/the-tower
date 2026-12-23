/**
 * An entry's folder from git's objects, and its content id. The id is the git tree id of the entry's folder, named by
 * its kind (`git-tree:<oid>`); `contentIdOf` computes it from the bytes on disk, not from git's word. `materialize`
 * writes one folder of a commit blob by blob into a folder it claims, applying no filter and writing nothing beside it, refuses what would
 * reach outside it, make it a repo or collapse on macOS (symlinks, gitlinks, `.git`, names differing only by case), checks the folder against
 * the tree it came from and makes it read-only. `entriesAt` reads which manifests a commit holds.
 */
import { createHash } from 'node:crypto'
import { chmodSync, lstatSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { open } from 'node:fs/promises'
import path from 'node:path'
import type { RunResult } from '/lib/extension.js'

/** A git call in a bare repo, its argv after `git`. */
export type Git = (argv: string[], cwd?: string) => Promise<RunResult>

/** A content id's kind, then its id. */
export const GIT_TREE = 'git-tree:'

/** What a commit holds: an entry per manifest at its root or one folder deep. `invalid` when its manifest isn't one. */
export type Entry = { dir: string; content: string; id?: string; version?: string; invalid?: string }

/** A refusal of what a tree holds or what was written: `unsupported` or `mismatch`, its message opening with the word. */
export class TreeRefused extends Error {
  readonly code: 'unsupported' | 'mismatch'

  constructor(code: 'unsupported' | 'mismatch', message: string) {
    super(message)
    this.code = code
  }
}

/** The most `ctx.run` keeps of stdout: a listing this long may be cut short. */
const KEPT = 64 * 1024

const MANIFEST = 'extension.json'
const SKIPPED = 'node_modules'

const ran = async (git: Git, argv: string[], cwd?: string): Promise<string> => {
  const r = await git(argv, cwd)
  if (r.exit !== 0) throw new Error(`git ${argv.join(' ')} failed: ${(r.stderr.trim() || r.stdout.trim()).split('\n').at(-1)}`)
  return r.stdout
}

/** One tree's entries, as `git ls-tree -z` lists them. */
type TreeEntry = { mode: string; type: string; oid: string; name: string }

export const lsTree = async (git: Git, treeish: string, paths: string[] = [], options: string[] = []): Promise<TreeEntry[]> => {
  const out = await ran(git, ['ls-tree', '-z', ...options, treeish, '--', ...paths])
  if (out.length >= KEPT) throw new TreeRefused('unsupported', `unsupported: ${treeish} lists more entries than one folder may hold here`)
  return out
    .split('\0')
    .filter(Boolean)
    .map((line) => {
      const tab = line.indexOf('\t')
      const [mode, type, oid] = line.slice(0, tab).split(' ')
      return { mode: mode!, type: type!, oid: oid!, name: line.slice(tab + 1) }
    })
}

/** Git's id of an object: sha1 over its kind, its size and its bytes. */
const objectId = (kind: 'blob' | 'tree', body: Buffer): string =>
  createHash('sha1').update(`${kind} ${body.length}\0`).update(body).digest('hex')

/** How much of a file is read at once: a file costs this much memory, whatever its size. */
const CHUNK = 1 << 20

/**
 * A file's bytes, a chunk at a time, each read awaited so the tower answers between chunks: a large file costs time
 * spread over many turns of the event loop, never one long one. Each chunk is valid only until the next is asked for.
 */
export async function* bytesOf(file: string): AsyncGenerator<Uint8Array> {
  const handle = await open(file, 'r')
  const buffer = Buffer.allocUnsafe(CHUNK)
  try {
    for (let n; (n = (await handle.read(buffer, 0, CHUNK, null)).bytesRead) > 0; ) yield buffer.subarray(0, n)
  } finally {
    await handle.close()
  }
}

/** A hash of a file's git blob id, read so far: its header given, the bytes to come. */
export const blobHash = (size: number) => createHash('sha1').update(`blob ${size}\0`)

/** A file's git blob id, read a chunk at a time. */
export const blobIdOf = async (file: string, size: number): Promise<string> => {
  const hash = blobHash(size)
  for await (const chunk of bytesOf(file)) hash.update(chunk)
  return hash.digest('hex')
}

/** Git orders a tree's entries by name, a folder's as if it ended in `/`. */
const treeOrder = (a: { name: string; mode: string }, b: { name: string; mode: string }): number =>
  Buffer.compare(Buffer.from(a.mode === '40000' ? `${a.name}/` : a.name), Buffer.from(b.mode === '40000' ? `${b.name}/` : b.name))

/**
 * The git tree id of a folder as it is on disk, `node_modules` left out at any depth: what `prepare` adds is derived
 * from the lockfile, which is inside it. A link is refused; a folder holding no file is none, as in git.
 */
export const treeIdOf = async (dir: string): Promise<string | undefined> => {
  const entries: { mode: string; name: string; oid: string }[] = []
  for (const name of readdirSync(dir)) {
    if (name === SKIPPED) continue
    const at = path.join(dir, name)
    const stat = lstatSync(at)
    if (stat.isSymbolicLink()) throw new TreeRefused('unsupported', `unsupported: ${at} is a link`)
    if (stat.isDirectory()) {
      const oid = await treeIdOf(at)
      if (oid !== undefined) entries.push({ mode: '40000', name, oid })
      continue
    }
    if (!stat.isFile()) throw new TreeRefused('unsupported', `unsupported: ${at} is neither a file nor a folder`)
    entries.push({ mode: stat.mode & 0o100 ? '100755' : '100644', name, oid: await blobIdOf(at, stat.size) })
  }
  if (!entries.length) return undefined
  entries.sort(treeOrder)
  return objectId('tree', Buffer.concat(entries.map((e) => Buffer.concat([Buffer.from(`${e.mode} ${e.name}\0`), Buffer.from(e.oid, 'hex')]))))
}

/** The empty tree's id, what a folder with no file comes to. */
const EMPTY_TREE = objectId('tree', Buffer.alloc(0))

/** A folder's content id, from its bytes on disk. */
export const contentIdOf = async (dir: string): Promise<string> => `${GIT_TREE}${(await treeIdOf(dir)) ?? EMPTY_TREE}`

/** The tree-ish naming a folder of a commit: its root's tree, or the folder's. */
const treeAt = (commit: string, dir: string): string => (dir === '' ? `${commit}^{tree}` : `${commit}:${dir}`)

/** A file to write: where in the folder, its blob, and whether it runs. */
type Planned = { rel: string; oid: string; exec: boolean }

const ENTRY_MODES: Record<string, boolean> = { '100644': false, '100755': true }

/** Every file of a tree, or the refusal of the first thing in it no folder of the tower may hold. */
const planOf = async (git: Git, tree: string, rel = ''): Promise<Planned[]> => {
  const planned: Planned[] = []
  for (const e of await lsTree(git, tree)) {
    const at = rel ? `${rel}/${e.name}` : e.name
    if (e.name === '' || e.name === '.' || e.name === '..' || e.name.includes('/') || e.name.includes('\\'))
      throw new TreeRefused('unsupported', `unsupported: the tree names an entry ${JSON.stringify(at)}, which no folder can hold`)
    if (e.mode === '120000') throw new TreeRefused('unsupported', `unsupported: ${at} is a symlink: a registry entry holds files and folders only`)
    if (e.mode === '160000') throw new TreeRefused('unsupported', `unsupported: ${at} is a submodule (gitlink): a registry entry holds its own files only`)
    const folded = e.name.toLowerCase()
    if (folded === '.git' || folded === 'git~1') throw new TreeRefused('unsupported', `unsupported: ${at} would make the folder a git repo whose config the registry wrote`)
    if (folded === SKIPPED) throw new TreeRefused('unsupported', `unsupported: ${at} is committed: an entry's dependencies come from its lockfile`)
    if (e.type === 'tree') planned.push(...(await planOf(git, e.oid, at)))
    else if (e.type === 'blob' && e.mode in ENTRY_MODES) planned.push({ rel: at, oid: e.oid, exec: ENTRY_MODES[e.mode]! })
    else throw new TreeRefused('unsupported', `unsupported: ${at} has mode ${e.mode}, which no file of an entry has`)
  }
  return planned
}

/** The first two paths that differ only by case, folders included: macOS would make them one. */
export const caseClash = (paths: readonly string[]): [string, string] | undefined => {
  const seen = new Map<string, string>()
  for (const p of paths) {
    const parts = p.split('/')
    for (let i = 1; i <= parts.length; i++) {
      const prefix = parts.slice(0, i).join('/')
      const folded = prefix.toLowerCase()
      const had = seen.get(folded)
      if (had !== undefined && had !== prefix) return [had, prefix]
      seen.set(folded, prefix)
    }
  }
  return undefined
}

/**
 * Every file and folder below `dir` made read-only, or writable again by its owner. A link is left alone: chmod follows
 * it, and `npm ci` writes links into `node_modules` (`.bin`) that may name a file outside the folder.
 */
export const setWritable = (dir: string, writable: boolean): void => {
  for (const name of readdirSync(dir)) {
    const at = path.join(dir, name)
    const stat = lstatSync(at)
    if (stat.isSymbolicLink()) continue
    if (stat.isDirectory()) setWritable(at, writable)
    else chmodSync(at, writable ? stat.mode | 0o200 : stat.mode & ~0o222)
  }
  chmodSync(dir, writable ? statSync(dir).mode | 0o200 : statSync(dir).mode & ~0o222)
}

/** A folder `materialize` wrote, removed: read-only, so made writable first. */
export const removeFolder = (dir: string): void => {
  try {
    setWritable(dir, true)
  } catch {
    // A folder half made, or gone, is removed as it is.
  }
  rmSync(dir, { recursive: true, force: true })
}

/**
 * `<commit>:<dir>` from the bare repo into a new folder `<parent>/<content oid>-<n>`, claimed before anything is awaited,
 * so two acts at once each get their own: each blob unpacked raw (`git unpack-file`, no filter) inside it and moved into
 * place, the executable bit kept. The folder's content id, computed from disk, must be `content`, else `mismatch`; on
 * any refusal the folder is removed. Answers the folder.
 */
export const materialize = async (git: Git, commit: string, dir: string, content: string, parent: string): Promise<string> => {
  const into = claimFolder(parent, content)
  try {
    const plan = await planOf(git, treeAt(commit, dir))
    const clash = caseClash(plan.map((p) => p.rel))
    if (clash) throw new TreeRefused('unsupported', `unsupported: ${clash[0]} and ${clash[1]} differ only by case, and macOS would make them one`)
    for (const p of plan) {
      const target = path.join(into, p.rel)
      mkdirSync(path.dirname(target), { recursive: true })
      const temp = (await ran(git, ['unpack-file', p.oid], into)).trim()
      renameSync(path.join(into, temp), target)
      chmodSync(target, p.exec ? 0o755 : 0o644)
    }
    const written = await contentIdOf(into)
    if (written !== content) throw new TreeRefused('mismatch', `mismatch: the folder written holds ${written}, not ${content}`)
    setWritable(into, false)
    return into
  } catch (err) {
    removeFolder(into)
    throw err
  }
}

/** A manifest's id and version, or why it is none. */
const manifestOf = (text: string): Pick<Entry, 'id' | 'version' | 'invalid'> => {
  let manifest: unknown
  try {
    manifest = JSON.parse(text)
  } catch (err) {
    return { invalid: `extension.json is no JSON: ${(err as Error).message}`.slice(0, 200) }
  }
  const { id, version } = (manifest ?? {}) as { id?: unknown; version?: unknown }
  if (typeof id !== 'string' || !id) return { invalid: 'extension.json names no id' }
  return { id, ...(typeof version === 'string' && { version }) }
}

/** A blob's text, or undefined when it is larger than `ctx.run` keeps. */
export const blobText = async (git: Git, oid: string): Promise<string | undefined> => {
  const out = await ran(git, ['cat-file', 'blob', oid])
  return out.length >= KEPT ? undefined : out
}

/** The entries a commit holds: `extension.json` at its root or in a folder one deep, dot folders and `node_modules` skipped. */
export const entriesAt = async (git: Git, commit: string): Promise<Entry[]> => {
  const root = await lsTree(git, `${commit}^{tree}`, [], ['-d'])
  const rootTree = (await ran(git, ['rev-parse', '--verify', `${commit}^{tree}`])).trim()
  const dirs = root.filter((e) => e.type === 'tree' && !e.name.startsWith('.') && e.name !== SKIPPED)
  const treeOf = new Map<string, string>([['', rootTree], ...dirs.map((d) => [d.name, d.oid] as [string, string])])
  const manifests = await lsTree(git, commit, [MANIFEST, ...dirs.map((d) => `${d.name}/${MANIFEST}`)])
  const entries: Entry[] = []
  for (const m of manifests) {
    const dir = m.name === MANIFEST ? '' : m.name.slice(0, -(MANIFEST.length + 1))
    const content = `${GIT_TREE}${treeOf.get(dir)!}`
    if (m.type !== 'blob' || !(m.mode in ENTRY_MODES)) {
      entries.push({ dir, content, invalid: 'extension.json is no file' })
      continue
    }
    const text = await blobText(git, m.oid)
    entries.push({ dir, content, ...(text === undefined ? { invalid: 'extension.json is too large to read' } : manifestOf(text)) })
  }
  return entries.sort((a, b) => a.dir.localeCompare(b.dir))
}

/** The manifest of an entry at a commit, parsed, or undefined when the bare repo doesn't hold it. */
export const manifestAt = async (git: Git, commit: string, dir: string): Promise<Record<string, unknown> | undefined> => {
  const spec = `${commit}:${dir ? `${dir}/` : ''}${MANIFEST}`
  const r = await git(['rev-parse', '--verify', '-q', spec])
  if (r.exit !== 0) return undefined
  const text = await blobText(git, r.stdout.trim())
  if (text === undefined) return undefined
  try {
    const parsed = JSON.parse(text)
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? parsed : undefined
  } catch {
    return undefined
  }
}

/**
 * The skills of an entry at a commit, by name: each folder of the one its manifest's `skills` names that holds a
 * `SKILL.md`, dot folders aside, read from the trees alone. None when it names no folder inside the entry.
 */
export const skillNamesAt = async (git: Git, commit: string, dir: string, skills: unknown): Promise<string[]> => {
  if (typeof skills !== 'string' || skills.startsWith('/')) return []
  const folder = path.posix.normalize(path.posix.join(dir || '.', skills)).replace(/\/+$/, '')
  if (folder === '..' || folder.startsWith('../')) return []
  const tree = `${commit}:${folder === '.' ? '' : folder}`
  const kind = await git(['cat-file', '-t', tree])
  if (kind.exit !== 0 || kind.stdout.trim() !== 'tree') return []
  const names = (await lsTree(git, tree)).filter((e) => e.type === 'tree' && !e.name.startsWith('.')).map((e) => e.name)
  if (!names.length) return []
  const held = await lsTree(git, tree, names.map((name) => `${name}/SKILL.md`))
  return names.filter((name) => held.some((e) => e.type === 'blob' && e.name === `${name}/SKILL.md`)).sort()
}

/** `<parent>/<content oid>-<n>`, made empty, `n` the first number no folder there takes: each act writes a folder of its own. */
export const claimFolder = (parent: string, content: string): string => {
  mkdirSync(parent, { recursive: true })
  const base = path.join(parent, content.slice(GIT_TREE.length))
  for (let n = 1; ; n++) {
    try {
      mkdirSync(`${base}-${n}`)
      return `${base}-${n}`
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err
    }
  }
}
