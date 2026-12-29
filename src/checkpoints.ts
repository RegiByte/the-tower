/**
 * Sessions folded from their logs, each resumed from the checkpoint its last fold left in the cache: the facts at a line
 * boundary of the log, kept under the hash of the code that folds them. A checkpoint made by other code, past the
 * log's end or for another header is not used, and the log is folded from its start.
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { deserialize, serialize } from 'node:v8'
import { factsAfter, initialFacts, type Facts, type FoldEvent, type Session } from './bridge/facts.ts'
import type { SessionHeader } from './shared/model.ts'
import { afterBreak, factEvents, logSize, readEvents, readEventsAsync, readHeader } from './tail.ts'

export type Checkpoint = { fold: string; header: SessionHeader; offset: number; facts: Facts; escape: string }

/**
 * An import or export statement's relative module, at the start of a line, its braces spanning lines (each line after
 * the first indented or closing them); or a dynamic import's. A type-only statement (`import type`, `export type …
 * from`) is erased before the code runs, so it can't change a fold.
 */
const RELATIVE_IMPORT = /^\s*(?:import|export)\b(?!\s+type\s+(?!from\b))(?:(?:[^;'"\n]|\n(?=\s|\}))*?\bfrom)?\s*['"](\.\.?\/[^'"]+)['"]|\bimport\(\s*['"](\.\.?\/[^'"]+)['"]\s*\)/gm

/** The paths of `file` and of every module it imports by a relative path, transitively, each with its source. */
export const sourcesOf = (file: string): Map<string, string> => {
  const sources = new Map<string, string>()
  const visit = (f: string) => {
    if (sources.has(f)) return
    const text = readFileSync(f, 'utf8')
    sources.set(f, text)
    for (const [, statement, dynamic] of text.matchAll(RELATIVE_IMPORT)) visit(path.resolve(path.dirname(f), statement ?? dynamic))
  }
  visit(file)
  return sources
}

/** One hash of the sources of `file` and the modules it imports, each named by its path relative to `file`'s. */
export const sourceHash = (file: string): string => {
  const sources = sourcesOf(file)
  const hash = createHash('sha256')
  for (const f of [...sources.keys()].sort()) hash.update(`${path.relative(path.dirname(file), f)}\0${sources.get(f)}\0`)
  return hash.digest('hex')
}

/** The code that folds a log: this module and everything it imports, the fold steps and the event filter among them. */
export const FOLD = sourceHash(import.meta.filename)

const checkpointPath = (cache: string, id: string) => path.join(cache, 'facts', `${id}.v8`)

/** Errors of a file system that refuses a write: the fold goes on without its checkpoint. */
const WRITE_REFUSED = new Set(['ENOSPC', 'EDQUOT', 'EACCES', 'EPERM', 'EROFS'])

let refusalSaid = false

/** Each checkpoint is written whole beside its place and renamed into it, so a reader never sees half of one. */
export const writeCheckpoint = (cache: string, checkpoint: Checkpoint) => {
  const file = checkpointPath(cache, checkpoint.header.id)
  const staging = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}`)
  try {
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(staging, serialize(checkpoint))
    renameSync(staging, file)
  } catch (err) {
    if (!WRITE_REFUSED.has((err as NodeJS.ErrnoException).code ?? '')) throw err
    if (!refusalSaid) console.error(`Checkpoints can't be written to ${cache}, logs are folded from their start:`, (err as Error).message)
    refusalSaid = true
  }
}

/** Drops the log's checkpoint, if any: the next fold reads the log from its start. */
export const dropCheckpoint = (cache: string, id: string) => rmSync(checkpointPath(cache, id), { force: true })

/** The checkpoint kept for a log of `header` and `size` bytes, if one holds for it now. */
export const checkpointFor = (cache: string, header: SessionHeader, size: number): Checkpoint | undefined => {
  const file = checkpointPath(cache, header.id)
  let bytes: Buffer
  try {
    bytes = readFileSync(file)
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw err
  }
  let checkpoint: Checkpoint
  try {
    checkpoint = deserialize(bytes)
  } catch (err) {
    console.error(`Checkpoint ${file} is unreadable, its log is folded from its start:`, (err as Error).message)
    return undefined
  }
  const holds = checkpoint?.fold === FOLD && checkpoint.offset <= size && isDeepStrictEqual(checkpoint.header, header)
  return holds ? checkpoint : undefined
}

type Folded = { session: Session; offset: number; escape: string }

type FoldStart = {
  header: SessionHeader
  from: Pick<Checkpoint, 'offset' | 'facts' | 'escape'>
  carry: { escape: string }
  filter: (line: Buffer) => FoldEvent | undefined
}

/**
 * Where a log's fold starts: its header, the checkpoint in `cache` that holds for it (else its first event, with the
 * facts it starts from), and the filter of what it reads on; `undefined` while the host hasn't written the header.
 */
const foldStart = (cache: string, logPath: string): FoldStart | undefined => {
  const head = readHeader(logPath)
  if (!head) return undefined
  const { header, unreadable } = head
  const start = unreadable ? { ...initialFacts(header), broken: unreadable } : initialFacts(header)
  const from = checkpointFor(cache, header, logSize(logPath)) ?? { offset: head.offset, facts: start, escape: '' }
  const carry = { escape: from.escape }
  return { header, from, carry, filter: from.facts.broken ? afterBreak : factEvents(header, from.facts.state, carry) }
}

/** The fold's facts after the events read from its start, its checkpoint moved to where they end. */
const foldEnd = (cache: string, { header, from, carry }: FoldStart, { events, offset }: { events: FoldEvent[]; offset: number }): Folded => {
  const facts = events.reduce(factsAfter(header), from.facts)
  if (offset > from.offset) writeCheckpoint(cache, { fold: FOLD, header, offset, facts, escape: carry.escape })
  return { session: { header, facts }, offset, escape: carry.escape }
}

/**
 * The session's facts, folded from its log in `cache`'s checkpoint on, and the byte offset where the log's next line
 * starts; the checkpoint moves there. `undefined` while the host hasn't written the log's header. A first line that
 * holds no header breaks the session before its first event. A broken session (`Facts.broken`) folds nothing more but
 * being let go, its checkpoint included: one resumed before the break meets it again.
 */
export const foldLog = (cache: string, logPath: string): Folded | undefined => {
  const start = foldStart(cache, logPath)
  return start && foldEnd(cache, start, readEvents(logPath, start.from.offset, start.filter))
}

/** `foldLog`, holding a chunk of the log at a time, an archived one included. */
export const foldLogAsync = async (cache: string, logPath: string): Promise<Folded | undefined> => {
  const start = foldStart(cache, logPath)
  return start && foldEnd(cache, start, await readEventsAsync(logPath, start.from.offset, start.filter))
}
