/**
 * What a review copy holds, read once from disk for its summary: every file with its size and blob id, the manifest,
 * the hook events its runtime plugins declare, its skills, items and policy `check` lines, the packages its lockfile
 * resolves, and the agent config files a runtime would load from it as a working directory. Its index renders each
 * file's parts once into a folder of the cache, with where each part starts, so a part is read by its offset and no
 * read walks a whole file again; every file is read a chunk at a time, awaited, so the tower answers meanwhile. An
 * image, font or audio file is indexed by its type, size and hashes instead of as text. A file of a review copy by its
 * path inside it, refusing any path that leaves it.
 */
import { constants } from 'node:buffer'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync } from 'node:fs'
import { open } from 'node:fs/promises'
import path from 'node:path'
import { lockedOf, needsPrepare, type Locked } from './installs.ts'
import { bytesPager, decoder, lineCutter } from './pages.ts'
import { blobHash, bytesOf } from './tree.ts'

/**
 * A file of the copy: its size, blob id, whether it is executable, and how many parts a reviewer reads it in; a media
 * file its type and sha256, and one part that says them, which no verdict waits on.
 */
export type CopyFile = { path: string; size: number; blob: string; parts: number; executable?: true; media?: Media }

/** A file shown by its type and hash, never as text. */
export type Media = { type: string; sha256: string }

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

/**
 * The formats a review copy shows by type, size and hash, never as text: images, fonts and audio, which a page or a
 * voice loads and nothing runs. A file is one only when its name and its first bytes both say so, and never when it is
 * executable, so a script can't pass as one by its name or by its first bytes alone. What loads one is code among the
 * files read as text. SVG is text and stays so.
 */
const MEDIA: { type: string; name: RegExp; starts: (head: Buffer) => boolean }[] = [
  { type: 'image/png', name: /\.png$/i, starts: (h) => h.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { type: 'image/jpeg', name: /\.jpe?g$/i, starts: (h) => h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff },
  { type: 'image/gif', name: /\.gif$/i, starts: (h) => /^GIF8[79]a$/.test(h.toString('latin1', 0, 6)) },
  { type: 'image/webp', name: /\.webp$/i, starts: (h) => h.toString('latin1', 0, 4) === 'RIFF' && h.toString('latin1', 8, 12) === 'WEBP' },
  { type: 'image/x-icon', name: /\.ico$/i, starts: (h) => h.subarray(0, 4).equals(Buffer.from([0, 0, 1, 0])) },
  { type: 'font/woff', name: /\.woff$/i, starts: (h) => h.toString('latin1', 0, 4) === 'wOFF' },
  { type: 'font/woff2', name: /\.woff2$/i, starts: (h) => h.toString('latin1', 0, 4) === 'wOF2' },
  { type: 'audio/mpeg', name: /\.mp3$/i, starts: (h) => h.toString('latin1', 0, 3) === 'ID3' || (h[0] === 0xff && (h[1]! & 0xe0) === 0xe0) },
  { type: 'audio/wav', name: /\.wav$/i, starts: (h) => h.toString('latin1', 0, 4) === 'RIFF' && h.toString('latin1', 8, 12) === 'WAVE' },
  { type: 'audio/mp4', name: /\.m4a$/i, starts: (h) => h.toString('latin1', 4, 8) === 'ftyp' },
  { type: 'audio/ogg', name: /\.og[ga]$/i, starts: (h) => h.toString('latin1', 0, 4) === 'OggS' },
]

/** How many of a file's first bytes `mediaOf` reads. */
const HEAD = 12

/** The media type of a file by its name and first bytes, or undefined for a file read as text. Pure. */
export const mediaOf = (name: string, head: Buffer, executable: boolean): string | undefined =>
  executable ? undefined : MEDIA.find((m) => m.name.test(name) && m.starts(head))?.type

const headOf = async (file: string): Promise<Buffer> => {
  const handle = await open(file, 'r')
  try {
    const head = Buffer.alloc(HEAD)
    const { bytesRead } = await handle.read(head, 0, HEAD, 0)
    return head.subarray(0, bytesRead)
  } finally {
    await handle.close()
  }
}

/**
 * What a media file's first part says: its type, size and hashes, and that its bytes follow as text in the parts after
 * it, for a reviewer who finds code handing it to anything but a page or a voice. No verdict waits on those parts.
 */
export const mediaWords = (file: Omit<CopyFile, 'parts'> & { media: Media }): string[] => [
  `${file.media.type}, ${file.size} bytes, git blob ${file.blob}, sha256 ${file.media.sha256}`,
  `Shown by type, size and hash: its name and its first bytes both say ${file.media.type}, and it isn't executable. Its bytes follow as text in the parts after this one, which no verdict waits on: read them when code hands this file to a shell, an interpreter, eval or a decoder, since such code runs bytes nobody else reads.`,
]

/** A media file hashed a chunk at a time, then written into `out` as its first part and its bytes paged after it. */
const renderMedia = async (root: string, f: { path: string; size: number }, type: string, out: string): Promise<{ file: CopyFile & { media: Media }; parts: PartsFile }> => {
  const at = path.join(root, f.path)
  const blob = blobHash(f.size)
  const sha = createHash('sha256')
  for await (const chunk of bytesOf(at)) {
    blob.update(chunk)
    sha.update(chunk)
  }
  const hashed = { ...f, blob: blob.digest('hex'), media: { type, sha256: sha.digest('hex') } }
  const parts = await pagedInto(at, out, [mediaWords(hashed)], () => {})
  return { file: { ...hashed, parts: partCount(parts) }, parts }
}

/**
 * Writes `first` and then a file's bytes as parts into `out` as they come, a chunk at a time, each chunk handed to
 * `each` on the way: where each part starts. `out` is written to a file of its own and renamed in place whole.
 */
const pagedInto = async (file: string, out: string, first: string[][], each: (chunk: Uint8Array) => void): Promise<PartsFile> => {
  const pager = bytesPager()
  const partial = `${out}.${process.pid}.${Date.now()}.part`
  const offsets = [0]
  const handle = await open(partial, 'w')
  const write = async (parts: string[][]) => {
    for (const part of parts) {
      const bytes = Buffer.from(`${part.join('\n')}\n`)
      await handle.write(bytes)
      offsets.push(offsets.at(-1)! + bytes.length)
    }
  }
  try {
    await write(first)
    for await (const chunk of bytesOf(file)) {
      each(chunk)
      await write(pager.push(chunk))
    }
    await write(pager.end())
  } finally {
    await handle.close()
  }
  renameSync(partial, out)
  return { file: out, offsets }
}

/** A file's parts as rendered into the cache: the file holding them, and the byte offset of each part and of its end. */
export type PartsFile = { file: string; offsets: number[] }

/**
 * Renders a file's parts into `out` as they come, a chunk of its bytes at a time, and hashes it as a git blob on the
 * way: its blob id and where each part starts. `out` is written to a file of its own and renamed in place whole.
 */
export const renderParts = async (file: string, size: number, out: string): Promise<{ blob: string; parts: PartsFile }> => {
  const hash = blobHash(size)
  const parts = await pagedInto(file, out, [], (chunk) => hash.update(chunk))
  return { blob: hash.digest('hex'), parts }
}

/** How many parts a rendered file holds. */
export const partCount = (parts: PartsFile): number => parts.offsets.length - 1

/** Part `n` of a rendered file, its lines, read by its offset: undefined past the last. */
export const readPart = async (parts: PartsFile, n: number): Promise<string[] | undefined> => {
  if (!Number.isInteger(n) || n < 1 || n > partCount(parts)) return undefined
  const [from, to] = [parts.offsets[n - 1]!, parts.offsets[n]!]
  const handle = await open(parts.file, 'r')
  try {
    const bytes = Buffer.alloc(to - from)
    await handle.read(bytes, 0, bytes.length, from)
    return bytes.toString('utf8').slice(0, -1).split('\n')
  } finally {
    await handle.close()
  }
}

/** The lines of a file that set a policy's `check`, read a chunk at a time, each line cut to what is kept of it. */
const checkLines = async (file: string): Promise<string[]> => {
  const text = decoder()
  const lines = lineCutter(CHECK_KEPT)
  const found: string[] = []
  const keep = (cut: string[]) => found.push(...cut.filter((line) => /"check"\s*:/.test(line)))
  for await (const chunk of bytesOf(file)) keep(lines.push(text.push(chunk)))
  keep(lines.push(text.end()))
  keep(lines.end())
  return found
}

/** Every file below `root` with its size and whether it is executable, by name alone, in a stable order. */
const filesIn = (root: string, rel = ''): { path: string; size: number; executable: boolean }[] =>
  readdirSync(path.join(root, rel))
    .sort()
    .flatMap((name) => {
      const at = rel ? `${rel}/${name}` : name
      const stat = lstatSync(path.join(root, at))
      if (stat.isDirectory()) return filesIn(root, at)
      return stat.isFile() ? [{ path: at, size: stat.size, executable: (stat.mode & 0o111) !== 0 }] : []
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

/** A copy's view, and each file's parts as rendered. */
export type CopyIndex = { view: CopyView; parts: Map<string, PartsFile> }

/** The manifest of the entry in `folder`, or why it can't be read. */
export const manifestRead = (folder: string): { manifest?: Record<string, unknown>; manifestProblem?: string } => {
  const read = existsSync(path.join(folder, 'extension.json')) ? jsonOf(path.join(folder, 'extension.json')) : { why: 'there is none' }
  if (!('value' in read)) return { manifestProblem: `extension.json can't be read: ${read.why}` }
  const manifest = record(read.value)
  return manifest ? { manifest } : { manifestProblem: 'extension.json is not an object' }
}

/**
 * A copy's index: its view for the summary, and each file's parts rendered into `partsDir`, made anew. The copy is
 * read-only, so an index made once stands for as long as its folder and `partsDir` do.
 */
export const indexCopy = async (root: string, partsDir: string): Promise<CopyIndex> => {
  rmSync(partsDir, { recursive: true, force: true })
  mkdirSync(partsDir, { recursive: true })
  const parts = new Map<string, PartsFile>()
  const files: CopyFile[] = []
  for (const [i, { executable, ...f }] of filesIn(root).entries()) {
    const out = path.join(partsDir, `${i}.txt`)
    const type = mediaOf(f.path, await headOf(path.join(root, f.path)), executable)
    if (type) {
      const media = await renderMedia(root, f, type, out)
      parts.set(f.path, media.parts)
      files.push(media.file)
      continue
    }
    const rendered = await renderParts(path.join(root, f.path), f.size, out)
    parts.set(f.path, rendered.parts)
    files.push({ ...f, blob: rendered.blob, parts: partCount(rendered.parts), ...(executable && { executable: true as const }) })
  }
  return { view: await viewOf(root, files), parts }
}

const viewOf = async (root: string, files: CopyFile[]): Promise<CopyView> => {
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
  const { manifest, manifestProblem } = manifestRead(root)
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
  const policyChecks: CopyView['policyChecks'] = []
  for (const i of items.filter((i) => i.collection === 'policies' || i.collection.endsWith('.policies')))
    for (const file of i.files) for (const line of await checkLines(path.join(root, file))) policyChecks.push({ file, line })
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

/**
 * The files an update changes, its base's and its own side by side, by path: added, removed, or changed in its bytes
 * or in whether it is executable. A path that is a media file or none on both sides is left out: no text changed. Pure.
 */
export const diffPairs = (was: CopyFile[], is: CopyFile[]): [CopyFile | undefined, CopyFile | undefined][] => {
  const before = new Map(was.map((f) => [f.path, f]))
  const after = new Map(is.map((f) => [f.path, f]))
  return [...new Set([...before.keys(), ...after.keys()])].sort().flatMap((p): [CopyFile | undefined, CopyFile | undefined][] => {
    const [a, b] = [before.get(p), after.get(p)]
    if (a && b && a.blob === b.blob && a.executable === b.executable) return []
    if ((!a || a.media) && (!b || b.media)) return []
    return [[a, b]]
  })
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
