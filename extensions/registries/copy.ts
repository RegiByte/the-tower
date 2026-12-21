/**
 * What a review copy holds, read once from disk for its summary: every file with its size and blob id, the manifest,
 * the hook events its runtime plugins declare, its skills, items and policy `check` lines, the packages its lockfile
 * resolves, and the agent config files a runtime would load from it as a working directory. A file of a review copy
 * by its path inside it, refusing any path that leaves it.
 */
import { constants } from 'node:buffer'
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import path from 'node:path'
import { lockedOf, needsPrepare, type Locked } from './installs.ts'
import { decodedChunks, linesFrom, numberedLines, partsFrom } from './pages.ts'
import { blobHash, bytesOf, tapped } from './tree.ts'

/** A file of the copy: its size, blob id, and how many parts a reviewer reads it in. */
export type CopyFile = { path: string; size: number; blob: string; parts: number }

export type CopyView = {
  files: CopyFile[]
  manifest?: Record<string, unknown>
  manifestProblem?: string
  hooks: { file: string; events: string[] }[]
  opencodePlugins: string[]
  skills: string[]
  items: { collection: string; files: string[] }[]
  policyChecks: { file: string; line: string }[]
  locked?: Record<string, Locked>
  /** Files the summary reads for what they declare and couldn't: each with why, so the summary says so. */
  unreadable: { file: string; why: string }[]
  /** Whether its package.json declares dependencies npm installs at an act: `locked` lists what it pins. */
  prepares: boolean
  agentConfig: string[]
}

/** How much of a policy item's line is kept to find its `check`: the summary shows less of it. */
const CHECK_KEPT = 8_000

/** Files and folders a runtime loads as configuration from its working directory, or that address agents by name. */
const AGENT_CONFIG = /^(\.claude|\.codex|\.opencode|\.agents|\.cursor|\.mcp\.json|opencode\.jsonc?|CLAUDE\.md|AGENTS\.md|GEMINI\.md|CLAUDE\.local\.md)$/i

/** The parts a reviewer reads a file in, read from disk a chunk at a time. */
export const fileParts = (file: string): Iterable<string[]> => partsFrom(numberedLines(decodedChunks(bytesOf(file))))

/** A file's blob id and how many parts it is read in, from one pass over its bytes. */
const fileFacts = (file: string, size: number): { blob: string; parts: number } => {
  const hash = blobHash(size)
  let parts = 0
  for (const _ of partsFrom(numberedLines(decodedChunks(tapped(bytesOf(file), (chunk) => hash.update(chunk)))))) parts++
  return { blob: hash.digest('hex'), parts }
}

const walk = (root: string, rel = ''): CopyFile[] =>
  readdirSync(path.join(root, rel))
    .sort()
    .flatMap((name) => {
      const at = rel ? `${rel}/${name}` : name
      const stat = lstatSync(path.join(root, at))
      if (stat.isDirectory()) return walk(root, at)
      if (!stat.isFile()) return []
      return [{ path: at, size: stat.size, ...fileFacts(path.join(root, at), stat.size) }]
    })

/** A JSON file's value, or why it can't be read: one too long to be a string here is never read into memory. */
const jsonOf = (file: string): { value: unknown } | { why: string } => {
  const size = statSync(file).size
  if (size > constants.MAX_STRING_LENGTH) return { why: `it is ${size} bytes, longer than a string can be here, so it isn't parsed` }
  try {
    return { value: JSON.parse(readFileSync(file, 'utf8')) }
  } catch (err) {
    return { why: (err as Error).message }
  }
}

const json = (file: string): unknown => {
  if (!existsSync(file)) return undefined
  const read = jsonOf(file)
  return 'value' in read ? read.value : undefined
}

const record = (v: unknown): Record<string, unknown> | undefined => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined)

/**
 * A manifest-named folder inside the copy, normalized as the manifest's paths are (`./skills` is `skills`, `.` the
 * copy itself, as ''), or `undefined` when it names none there.
 */
const folderIn = (root: string, rel: unknown): string | undefined => {
  if (typeof rel !== 'string' || rel.startsWith('/')) return undefined
  const normal = path.posix.normalize(rel).replace(/\/+$/, '')
  if (normal === '..' || normal.startsWith('../')) return undefined
  const folder = normal === '.' ? '' : normal
  const at = path.join(root, folder)
  return existsSync(at) && lstatSync(at).isDirectory() ? folder : undefined
}

export const readCopy = (root: string): CopyView => {
  const files = walk(root)
  const inside = (folder: string) => files.filter((f) => folder === '' || f.path.startsWith(`${folder}/`))
  const unreadable: CopyView['unreadable'] = []
  /** A JSON file the copy holds, or undefined: one it holds but can't read is listed as unreadable. */
  const declared = (rel: string): unknown => {
    if (!files.some((f) => f.path === rel)) return undefined
    const read = jsonOf(path.join(root, rel))
    if ('value' in read) return read.value
    unreadable.push({ file: rel, why: read.why })
    return undefined
  }
  let manifest: Record<string, unknown> | undefined
  let manifestProblem: string | undefined
  const manifestRead = existsSync(path.join(root, 'extension.json')) ? jsonOf(path.join(root, 'extension.json')) : { why: 'there is none' }
  if ('value' in manifestRead) {
    manifest = record(manifestRead.value)
    if (!manifest) manifestProblem = 'extension.json is not an object'
  } else manifestProblem = `extension.json can't be read: ${manifestRead.why}`
  const hooks = files
    .filter((f) => path.basename(f.path) === 'hooks.json')
    .map((f) => ({ file: f.path, events: Object.keys(record(record(declared(f.path))?.hooks) ?? {}) }))
  const runtimes = record(manifest?.runtimes) ?? {}
  const opencodeFolder = folderIn(root, record(runtimes.opencode)?.plugins)
  const skillsFolder = folderIn(root, manifest?.skills)
  const items = Object.entries(record(manifest?.items) ?? {}).flatMap(([collection, rel]) => {
    const folder = folderIn(root, rel)
    return folder !== undefined ? [{ collection, files: inside(folder).map((f) => f.path) }] : []
  })
  const policyChecks = items
    .filter((i) => i.collection === 'policies' || i.collection.endsWith('.policies'))
    .flatMap((i) => i.files.flatMap((file) => [...linesFrom(decodedChunks(bytesOf(path.join(root, file))), CHECK_KEPT)].filter((line) => /"check"\s*:/.test(line)).map((line) => ({ file, line }))))
  const lock = record(declared('package-lock.json'))
  const locked = lock ? lockedOf(lock) : undefined
  return {
    files,
    ...(manifest && { manifest }),
    ...(manifestProblem && { manifestProblem }),
    hooks,
    opencodePlugins: opencodeFolder !== undefined ? inside(opencodeFolder).map((f) => f.path) : [],
    skills: skillsFolder !== undefined ? inside(skillsFolder).filter((f) => path.basename(f.path) === 'SKILL.md').map((f) => path.dirname(f.path)) : [],
    items,
    policyChecks,
    ...(locked && { locked }),
    unreadable,
    prepares: needsPrepare(record(declared('package.json'))),
    agentConfig: files.flatMap((f) => f.path.split('/').filter((part) => AGENT_CONFIG.test(part)).slice(0, 1).map((part) => f.path.slice(0, f.path.indexOf(part) + part.length))).filter((p, i, all) => all.indexOf(p) === i),
  }
}

/**
 * The packages npm installs for the entry in `folder`, or undefined when its package.json declares none: read from its
 * package.json and lockfile alone, so an installed folder is read without walking it.
 */
export const dependenciesIn = (folder: string): Record<string, Locked> | undefined => {
  if (!needsPrepare(record(json(path.join(folder, 'package.json'))))) return undefined
  return lockedOf(record(json(path.join(folder, 'package-lock.json'))) ?? {})
}

/** Every file's path inside `root`, read by name alone. */
export const pathsIn = (root: string, rel = ''): string[] =>
  readdirSync(path.join(root, rel))
    .sort()
    .flatMap((name) => {
      const at = rel ? `${rel}/${name}` : name
      const stat = lstatSync(path.join(root, at))
      return stat.isDirectory() ? pathsIn(root, at) : stat.isFile() ? [at] : []
    })

/**
 * The absolute path of `rel` inside the copy at `root`, or `undefined` when it names no file there: a path that
 * leaves the copy, by `..` or through a link, names none.
 */
export const fileIn = (root: string, rel: string): string | undefined => {
  if (!rel || rel.startsWith('/') || rel.split('/').some((part) => part === '..' || part === '')) return undefined
  const at = path.join(root, rel)
  if (!existsSync(at)) return undefined
  const real = realpathSync(at)
  const base = realpathSync(root)
  return real.startsWith(`${base}${path.sep}`) && lstatSync(real).isFile() ? real : undefined
}
