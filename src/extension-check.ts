/**
 * The author's loop, before any tower runs an extension: `tower extensions check <dir>` reads a folder's manifest as the
 * tower would, resolves it against the running tower's registry, and starts it in a throwaway process to say whether
 * `start` returns what the manifest declares (`mismatch`) and its folds what the running tower's board takes
 * (`fold-check.ts`); `tower extensions freeze <dir>` writes its `contract.json`.
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { z } from 'zod'
import type { Board } from './bridge/board.ts'
import { type Contract, contractOf, frozenShapes, goneFrom, type Accepted, parseContract, parseShapes, readOne, rendererLayoutProblems, replacedShapesProblems, replacementProblem, siblingContractProblems, type LoadProblem } from './bridge/extensions.ts'
import { CliError } from './cli-error.ts'
import { BUNDLED_DIR, contributedIn, CONTRACT_FILE, discover, foundIn, MANIFEST_FILE, SHAPES_FILE } from './extensions.ts'
import { readStamps } from './shared/versions.ts'
import { compareReplies, unseenBy, type Ask, type Compared, type Replied, type Unseen } from './bridge/replay.ts'
import { streamFacts, type StreamFact } from './bridge/streams.ts'
import { logBytes, logFilesIn } from './tail.ts'
import { rendererRegions } from './renderers.ts'
import { runProcess } from './run.ts'
import { claudeOnlyIn, skillsIn } from './skills.ts'
import { API_VERSION } from './shared/api.ts'
import { BUNDLED, capabilityOf, Manifest, meets, stampOf, type ExtensionView, type RunResult } from './shared/extensions.ts'
import type { Config } from './shared/model.ts'

/** The running tower an extension is checked against: its extensions, and its board, which the folds run on. */
export type Running = { views: ExtensionView[]; board: Board }

/** What the throwaway start says as a fold of a subject kind first runs. */
export type Folding = { folding: string }

/** What it says once every fold has run: what hangs after it, such as `halt`, is no fold. */
export type Folded = { folded: true }

/** What the throwaway start says last: `{mismatch?}` and its folds' problems, why its server module can't be imported, or why start threw. */
export type StartVerdict = { mismatch?: string; folds: LoadProblem[] } | { unloadable: string } | { threw: string }

const REPO = path.join(import.meta.dirname, '..')
const START_SCRIPT = path.join(import.meta.dirname, 'extension-start.ts')
const REPLIES_SCRIPT = path.join(import.meta.dirname, 'extension-replies.ts')

/** The throwaway start's own 10 s, and room for node and tsx to load and for its folds to run. */
const START_PROCESS_MS = 30_000

const problem = (level: LoadProblem['level'], code: LoadProblem['code'], message: string, at?: string): LoadProblem => ({ lane: 'load', level, code, message, ...(at && { path: at }) })

/** What the running tower's registry says of a manifest: another provider of its capability, what it requires missing, down or out of range. */
const runningProblems = (manifest: Manifest, id: string, views: ExtensionView[]): LoadProblem[] => {
  const cap = capabilityOf(manifest)
  const providerOf = (needed: string) => views.find((v) => v.provides === needed && v.state !== 'off' && v.id !== id)
  const other = providerOf(cap)
  return [
    ...(other ? [problem('error', 'conflict', `${other.id} provides ${cap} in the running tower: set extensions.${other.id}.off to replace it`)] : []),
    ...Object.entries(manifest.requires).flatMap(([needed, version]): LoadProblem[] => {
      if (needed === 'tower') return []
      const provider = providerOf(needed)
      if (!provider) return [problem('error', 'unmet', `requires ${needed}, which no extension of the running tower provides`, `requires.${needed}`)]
      if (!meets(provider.version, version)) return [problem('error', 'unmet', `requires ${needed} ${version}; ${provider.id} provides ${provider.version}`, `requires.${needed}`)]
      return provider.state === 'started' ? [] : [problem('error', 'skipped', `requires ${needed}, which is ${provider.state} in the running tower`, `requires.${needed}`)]
    }),
    ...Object.entries(manifest.wants ?? {}).flatMap(([wanted, version]) => {
      const provider = providerOf(wanted)
      return provider?.state === 'started' && meets(provider.version, version) ? [] : [problem('info', 'unmet', `wants ${wanted} ${version}, which the running tower doesn't run: it would run without it`, `wants.${wanted}`)]
    }),
  ]
}

/** What in its skills only Claude understands, though every runtime's workers are given them. */
const claudeOnlyProblems = (dir: string, { skills }: Manifest): LoadProblem[] =>
  skills === undefined ? [] : skillsIn(path.join(dir, skills)).skills.flatMap((s) => claudeOnlyIn(s.dir).map((why) => problem('warn', 'invalid', `${skills}/${s.name}: ${why}`, 'skills')))

/** Why the throwaway start gave no verdict: a fold that never returned, or how its process ended. */
const unsaid = (ran: RunResult, last: string | undefined): LoadProblem => {
  if (ran.timedOut && last?.startsWith('{"folding"')) return problem('error', 'failed', `it had not returned when the check stopped it after ${START_PROCESS_MS / 1000} s, on the running tower's board: the tower can't stop a fold, so every board would wait on it`, `folds.${(JSON.parse(last) as Folding).folding}`)
  return problem('error', 'failed', `its start couldn't be checked: ${ran.timedOut ? 'timed out' : `exit ${ran.exit}`}: ${ran.stderr.trim().split('\n').at(-1) ?? ''}`)
}

/** `start` run in a throwaway process, and its folds there on the board of the tower that runs, when one does: the verdict as problems. */
const startProblems = async (dir: string, settings: unknown, running: Running | undefined): Promise<LoadProblem[]> => {
  const scratch = mkdtempSync(path.join(os.tmpdir(), 'tower-extension-check-'))
  const ran = await runProcess([process.execPath, '--import', 'tsx', START_SCRIPT, dir, JSON.stringify(settings ?? null), scratch], { cwd: REPO, timeoutMs: START_PROCESS_MS, ...(running && { stdin: JSON.stringify(running) }) }).finally(() =>
    rmSync(scratch, { recursive: true, force: true }),
  )
  const line = ran.stdout.trim().split('\n').at(-1)
  if (ran.exit !== 0 || !line) return [unsaid(ran, line)]
  const verdict: StartVerdict = JSON.parse(line)
  if ('unloadable' in verdict) return [problem('error', 'failed', `its server can't be imported, so the tower can't start it: ${verdict.unloadable}`)]
  if ('threw' in verdict) return [problem('warn', 'threw', `start threw with a ctx that reaches nothing, so its names are unchecked: ${verdict.threw}`)]
  return [...(verdict.mismatch ? [problem('error', 'mismatch', verdict.mismatch)] : []), ...verdict.folds]
}

/**
 * Every problem the tower would find in the folder: its manifest and settings (the config's, when it names the
 * extension), what in its skills only Claude understands, a layout of a region a renderer declares, its contract and, replacing a bundled capability, the bundled one's, else each other implementation's the config names; against the
 * registry of the tower that runs, when one does; then its start, and its folds on that tower's board. A manifest that doesn't load isn't started; one that does is answered with them.
 */
export const checkFolder = async (dir: string, config: Config, running: Running | undefined): Promise<{ id: string; problems: LoadProblem[]; manifest?: Manifest }> => {
  const raw = JSON.parse(readFileSync(path.join(dir, MANIFEST_FILE), 'utf8')) as { id?: unknown }
  const id = typeof raw.id === 'string' ? raw.id : path.basename(dir)
  const bundled = (BUNDLED as readonly string[]).includes(id) && path.resolve(dir) === path.join(BUNDLED_DIR, id)
  const found = foundIn(id, bundled, dir)
  const read = readOne(found, { ...config.extensions?.[id], path: dir }, API_VERSION)
  if (!read.manifest || read.problems.some((p) => p.level === 'error')) return { id, problems: read.problems }
  const cap = capabilityOf(read.manifest)
  const bundledFound = (BUNDLED as readonly string[]).includes(cap) ? foundIn(cap, true, path.join(BUNDLED_DIR, cap)) : undefined
  const replaced = bundledFound && replacementProblem(read.manifest, found, bundledFound)
  const siblings = discover(config)
    .filter((f) => f.contract !== undefined && f.id !== id)
    .map((f) => ({ found: f, manifest: readOne(f, config.extensions?.[f.id], API_VERSION).manifest }))
  const problems = [...read.problems, ...claudeOnlyProblems(dir, read.manifest), ...rendererLayoutProblems(read.manifest, rendererRegions(config, contributedIn(config))), ...(replaced ? [replaced] : [...replacedShapesProblems(read.manifest, found, bundledFound), ...siblingContractProblems(read.manifest, found, siblings)]), ...(running ? runningProblems(read.manifest, id, running.views) : [])]
  return { id, problems: [...problems, ...(await startProblems(dir, read.settings, running))], manifest: read.manifest }
}

/** What a freeze of a folder writes: each file's path and its text, what it freezes, and the shapes kept as first frozen. */
export type Frozen = { contract: Contract; files: { path: string; text: string }[]; shapes: number; narrowed: string[] }

/**
 * What `freezeFolder` would write for the folder, with nothing written: its `contract.json`, its capability's names at
 * its major, its client modules' exports among them; and beside it `contract.schemas.json`, its stored shapes'
 * schemas, each kept as first frozen at the major where the manifest's now takes less (`narrowed`). Refused while a
 * link leads out of the folder, while its manifest or a client module doesn't parse, or while the contract there holds
 * names gone from it at the same major.
 */
export const frozenIn = (dir: string): Frozen => {
  const found = foundIn(path.basename(dir), false, dir)
  if (found.escapes) throw new CliError(found.escapes.map((e) => `${e.key}: ${e.message}`).join('\n'), 'tower extensions check <dir> says each problem')
  const parsed = Manifest.safeParse(JSON.parse(readStamps(readFileSync(path.join(dir, MANIFEST_FILE), 'utf8'))))
  if (!parsed.success) throw new CliError(`${MANIFEST_FILE} doesn't parse: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`, 'tower extensions check <dir> says each problem')
  const manifest = parsed.data
  const { contract: held, client } = found
  const unreadable = Object.keys(client?.unreadable ?? {})
  if (unreadable.length) throw new CliError(`${unreadable.join(', ')} doesn't parse, so its exports can't be frozen`, 'tower extensions check <dir> says why')
  const before = held === undefined ? undefined : parseContract(held)
  const gone = before && typeof before !== 'string' ? goneFrom(before, manifest, client) : []
  const contract = contractOf(manifest, client)
  if (gone.length) throw new CliError(`${gone.join(', ')} would leave the contract at major ${contract.major}`, 'put them back, or move the major of version and say what to use instead in its CHANGELOG.md')
  const heldShapes = found.shapes === undefined ? undefined : parseShapes(found.shapes)
  if (typeof heldShapes === 'string') throw new CliError(`${SHAPES_FILE} is no shapes file: ${heldShapes}`, `fix it, or delete it to freeze the shapes afresh`)
  const { shapes, narrowed } = frozenShapes(manifest, heldShapes)
  const files = [
    { path: path.join(dir, CONTRACT_FILE), text: `${JSON.stringify(contract, null, 2)}\n` },
    { path: path.join(dir, SHAPES_FILE), text: `${JSON.stringify(shapes, null, 2)}\n` },
  ]
  return { contract, files, shapes: Object.keys(shapes.schemas).length, narrowed }
}

/** Writes what `frozenIn` says a freeze of the folder holds. */
export const freezeFolder = (dir: string): { file: string; names: number; major: number; provides: string; shapes: number; narrowed: string[] } => {
  const { contract, files, shapes, narrowed } = frozenIn(dir)
  for (const f of files) writeFileSync(f.path, f.text)
  return { file: files[0].path, names: contract.names.length, major: contract.major, provides: contract.provides, shapes, narrowed }
}

/** An implementation as `replay` and `replies` read it: what the tower would accept of its folder, and its writer stamp, `<id>@<version>`. */
export type Loaded = Pick<Accepted, 'id' | 'provides' | 'manifest' | 'schemas' | 'reads' | 'settings'> & { stamp: string }

/** A folder's implementation as the tower would accept it, read alone, or a refusal naming why it can't be read. */
export const loadedIn = (dir: string): Loaded => {
  const raw = JSON.parse(readFileSync(path.join(dir, MANIFEST_FILE), 'utf8')) as { id?: unknown }
  const id = typeof raw.id === 'string' ? raw.id : path.basename(dir)
  const found = foundIn(id, (BUNDLED as readonly string[]).includes(id) && path.resolve(dir) === path.join(BUNDLED_DIR, id), dir)
  const read = readOne(found, { path: dir }, API_VERSION)
  const errors = read.problems.filter((p) => p.level === 'error')
  if (!read.manifest || !read.schemas || !read.reads || errors.length) throw new CliError(`${dir} doesn't load: ${errors.map((p) => (p.path ? `${p.path}: ${p.message}` : p.message)).join('; ')}`, 'tower extensions check <dir> says each problem')
  return { id, provides: capabilityOf(read.manifest), stamp: stampOf(read.manifest.id, read.manifest.version), manifest: read.manifest, schemas: read.schemas, reads: read.reads, settings: read.settings }
}

/** Each stream folder below `dir` (`<cap>.<stream>/`, as a system's or a project's streams hold them) with its facts in order. */
const fixtureStreams = (dir: string): Map<string, StreamFact[]> => {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) throw new CliError(`${dir} is no folder of streams`, 'give the folder holding <cap>.<stream>/YYYY-MM.jsonl, such as a copy of streams/system/')
  return new Map(
    readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => {
        const folder = path.join(dir, d.name)
        const files = logFilesIn(readdirSync(folder).filter((f) => /^\d{4}-\d{2}\.jsonl(\.gz)?$/.test(f))).sort()
        return [d.name, files.flatMap((f) => streamFacts(logBytes(path.join(folder, f)).toString('utf8')).facts)] as const
      }),
  )
}

/** What each of two implementations, by writer stamp, no longer sees of a fixture's streams, one way and then the other; `elsewhere`, how many of its streams are another capability's, read past. */
export type Replay = { a: string; b: string; aReading: Unseen[]; bReading: Unseen[]; elsewhere: number }

/**
 * Two implementations of one capability and a fixture's streams of it, with how many of its streams are another's.
 * Refused when either doesn't load, they provide different capabilities, or they are one id at one version.
 */
const pairOver = (dirA: string, dirB: string, streamsDir: string): { a: Loaded; b: Loaded; streams: Map<string, StreamFact[]>; elsewhere: number } => {
  const [a, b] = [loadedIn(dirA), loadedIn(dirB)]
  if (a.provides !== b.provides) throw new CliError(`${a.stamp} provides ${a.provides} and ${b.stamp} provides ${b.provides}: a replay reads two implementations of one capability`, 'name two folders that provide the same capability')
  if (a.stamp === b.stamp) throw new CliError(`both folders are ${a.stamp}, so their stream lines can't be told apart`, "move one's version, as each release does")
  const all = fixtureStreams(streamsDir)
  const streams = new Map([...all].filter(([stream]) => stream.startsWith(`${a.provides}.`)))
  return { a, b, streams, elsewhere: all.size - streams.size }
}

/**
 * The replay of a fixture's streams through two implementations of one capability, from their manifests alone: what
 * each no longer sees of facts the other, or anyone, wrote. Streams of other capabilities are read past.
 */
export const replayFolders = (dirA: string, dirB: string, streamsDir: string): Replay => {
  const { a, b, streams, elsewhere } = pairOver(dirA, dirB, streamsDir)
  return { a: a.stamp, b: b.stamp, aReading: unseenBy(a, b, streams), bReading: unseenBy(b, a, streams), elsewhere }
}

/** The file of asks beside a fixture's stream folders: each read to ask, its params and query, and what it is expected to reply. */
export const REPLIES_FILE = 'replies.json'

const Asks = z.array(
  z.strictObject({
    read: z.string(),
    params: z.record(z.string(), z.string()).optional(),
    query: z.record(z.string(), z.string()).optional(),
    expect: z.unknown().optional(),
  }),
)

/** How a stream folded in the throwaway replies process: how many facts it read past, and why its step threw, when one did. */
export type FoldNote = { stream: string; readPast: number; threw?: string }

/** What the throwaway replies process says: each ask's reply and each stream's fold, or why the implementation gave none. */
export type RepliesVerdict = { replies: Replied[]; folds: FoldNote[] } | { unloadable: string } | { threw: string } | { mismatch: string }

/**
 * The asks of a fixture: those `replies.json` beside its stream folders names, in its order, then each read either
 * implementation declares that it doesn't name, asked with no params and an empty query.
 */
const asksIn = (streamsDir: string, a: Loaded, b: Loaded): Ask[] => {
  const file = path.join(streamsDir, REPLIES_FILE)
  const named = existsSync(file) ? Asks.safeParse(JSON.parse(readFileSync(file, 'utf8'))) : { success: true as const, data: [] }
  if (!named.success) throw new CliError(`${file} doesn't parse: ${named.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`, 'give a list of {read, params?, query?, expect?}, each read a path below the capability')
  const asked = new Set(named.data.map((ask) => ask.read))
  const declared = [...new Set([...a.reads.keys(), ...b.reads.keys()])].filter((read) => !asked.has(read))
  return [...named.data, ...declared.map((read) => ({ read }))]
}

/** One implementation's replies to the asks over its capability's streams, from a throwaway process. */
const repliesOf = async (dir: string, streams: Map<string, StreamFact[]>, asks: Ask[]): Promise<RepliesVerdict> => {
  const scratch = mkdtempSync(path.join(os.tmpdir(), 'tower-extension-replies-'))
  const ran = await runProcess([process.execPath, '--import', 'tsx', REPLIES_SCRIPT, dir, scratch], { cwd: REPO, timeoutMs: START_PROCESS_MS, stdin: JSON.stringify({ streams: [...streams], asks }) }).finally(() =>
    rmSync(scratch, { recursive: true, force: true }),
  )
  const line = ran.stdout.trim().split('\n').at(-1)
  if (ran.exit !== 0 || !line) return { threw: `its process gave no replies: ${ran.timedOut ? `timed out after ${START_PROCESS_MS / 1000} s` : `exit ${ran.exit}`}: ${ran.stderr.trim().split('\n').at(-1) ?? ''}` }
  return JSON.parse(line) as RepliesVerdict
}

/** What two implementations answer over one fixture: each ask compared, each one's folds, or why one gave no replies. */
export type ReplyComparison = { a: string; b: string; elsewhere: number } & ({ compared: Compared[]; folds: { stamp: string; notes: FoldNote[] }[] } | { none: { stamp: string; why: string } })

/**
 * Two implementations of one capability started each in a throwaway process, each folding the fixture's streams of
 * it with its own `reduce`, and their reads asked: each reply compared, and held to what `replies.json` expects.
 */
export const repliesOfFolders = async (dirA: string, dirB: string, streamsDir: string): Promise<ReplyComparison> => {
  const { a, b, streams, elsewhere } = pairOver(dirA, dirB, streamsDir)
  const asks = asksIn(streamsDir, a, b)
  const [va, vb] = await Promise.all([repliesOf(dirA, streams, asks), repliesOf(dirB, streams, asks)])
  const head = { a: a.stamp, b: b.stamp, elsewhere }
  for (const [stamp, v] of [[a.stamp, va], [b.stamp, vb]] as const) {
    if ('unloadable' in v) return { ...head, none: { stamp, why: `its server can't be imported: ${v.unloadable}` } }
    if ('threw' in v) return { ...head, none: { stamp, why: `its start threw: ${v.threw}` } }
    if ('mismatch' in v) return { ...head, none: { stamp, why: v.mismatch } }
  }
  const [ra, rb] = [va, vb] as Extract<RepliesVerdict, { replies: Replied[] }>[]
  return { ...head, compared: compareReplies({ stamp: a.stamp, replies: ra.replies }, { stamp: b.stamp, replies: rb.replies }), folds: [{ stamp: a.stamp, notes: ra.folds }, { stamp: b.stamp, notes: rb.folds }] }
}
