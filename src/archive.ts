import { createReadStream, createWriteStream, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import { isDeepStrictEqual } from 'node:util'
import { createGzip, gzipSync } from 'node:zlib'
import { factsOf, type Facts } from './bridge/facts.ts'
import { BOOTING } from './bridge/status.ts'
import { FOLD, foldLog, writeCheckpoint, type Checkpoint } from './checkpoints.ts'
import { sessionLogPath } from './shared/paths.ts'
import type { SystemPaths } from './shared/model.ts'
import { mergeLog, splitLog } from './split.ts'
import { ARCHIVED, eventsIn, factEvents, readHeader, screenPartOf } from './tail.ts'

/**
 * Gzips a log no one appends to again in place, `<file>.gz` (decision `log-retention`). The archive is written whole
 * beside it and renamed into place before the plain log is removed: every reader finds one whole log at any moment.
 */
const gzipInPlace = async (plain: string) => {
  const archive = `${plain}${ARCHIVED}`
  const staging = `${archive}.${process.pid}`
  try {
    await pipeline(createReadStream(plain), createGzip(), createWriteStream(staging, { flags: 'wx' }))
  } catch (err) {
    rmSync(staging, { force: true })
    throw err
  }
  renameSync(staging, archive)
  rmSync(plain)
}

/** Writes `bytes` gzipped whole to a staging name beside `file`, then renames it into place. */
const writeGzipped = (file: string, bytes: Buffer) => {
  const staging = `${file}.${process.pid}`
  try {
    writeFileSync(staging, gzipSync(bytes), { flag: 'wx' })
  } catch (err) {
    rmSync(staging, { force: true })
    throw err
  }
  renameSync(staging, file)
}

/** A log split in two (`splitLog`) and the checkpoint its facts part leaves at its end. */
type Split = { facts: Buffer; screen: Buffer; checkpoint: Checkpoint }

/**
 * The log's split, checked before anything is replaced: the parts merge back to `plain` byte for byte, and the facts
 * part folds to `whole`, the whole log's facts. Otherwise why not, the log kept whole.
 */
const checkedSplit = (logPath: string, plain: Buffer, whole: Facts): Split | { whole: string } => {
  const head = readHeader(logPath)!
  if (head.unreadable) return { whole: `its first line ${head.unreadable.message}` }
  const { header } = head
  const { facts, screen } = splitLog(header, plain)
  if (!mergeLog(facts, screen).equals(plain)) return { whole: 'its split does not merge back to the log' }
  const carry = { escape: '' }
  const read = eventsIn(facts.subarray(head.offset), factEvents(header, BOOTING, carry))
  const folded = factsOf({ header, events: read.events })
  if (!isDeepStrictEqual(folded, whole)) return { whole: 'its facts part folds to other facts than the log' }
  return { facts, screen, checkpoint: { fold: FOLD, header, offset: head.offset + read.read, facts: folded, escape: carry.escape } }
}

/**
 * An ended session's log archived in two (decision `log-retention`): its facts part as `<id>.jsonl.gz`, and its screen
 * part as `<id>.screen.gz`, which names the facts part's plain size. The screen part is renamed into place first, then
 * the facts part, then the plain log is removed and the facts part's checkpoint written: at every moment one whole log
 * exists, plain until it is removed, and a screen part beside an archive of another size is not read. A split that
 * fails its check is archived whole, gzipped in place, and why is said. The log is folded first, so its checkpoint
 * reaches its end.
 */
export const archiveLog = async (paths: SystemPaths, id: string): Promise<{ whole?: string }> => {
  const plain = sessionLogPath(paths, id)
  const folded = foldLog(paths.cache, plain)!
  const split = checkedSplit(plain, readFileSync(plain), folded.session.facts)
  if ('whole' in split) {
    await gzipInPlace(plain)
    return split
  }
  const archive = `${plain}${ARCHIVED}`
  writeGzipped(screenPartOf(archive), split.screen)
  writeGzipped(archive, split.facts)
  rmSync(plain)
  writeCheckpoint(paths.cache, split.checkpoint)
  return {}
}

/**
 * Where a stream's month is: by its path under `streams/` (`system/probe.quota/2026-09.jsonl`), or the jobs log's
 * (`jobs/2026-09.jsonl`) or the messaging log's (`messaging/2026-09.jsonl`) under its own folder.
 */
export const monthPath = (paths: SystemPaths, file: string): string => {
  const [folder, rest] = [file.slice(0, file.indexOf('/')), file.slice(file.indexOf('/') + 1)]
  if (folder === 'jobs') return path.join(paths.jobs, rest)
  if (folder === 'messaging') return path.join(paths.messaging, rest)
  return path.join(paths.streams, file)
}

/** A stream's closed month, named as `monthPath` names it. */
export const archiveStream = (paths: SystemPaths, file: string) => gzipInPlace(monthPath(paths, file))
