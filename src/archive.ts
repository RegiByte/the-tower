import { createReadStream, createWriteStream, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import { isDeepStrictEqual, promisify } from 'node:util'
import { createGzip, gunzip, gzip } from 'node:zlib'
import { factsOf, type Facts } from './bridge/facts.ts'
import { BOOTING } from './bridge/status.ts'
import { dropCheckpoint, FOLD, foldLog, foldLogAsync, writeCheckpoint, type Checkpoint } from './checkpoints.ts'
import { sessionLogPath } from './shared/paths.ts'
import type { SystemPaths } from './shared/model.ts'
import { KEPT_WHOLE } from './bridge/split-rule.ts'
import { mergeLog, pairedHeadOf, readScreen, splitLog, splitRuleOf, trimmedScreen, type ScreenHead } from './split.ts'
import { snapshot } from './bridge/screen.ts'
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

const gzipped = promisify(gzip)
const gunzipped = promisify(gunzip)

/** Writes `bytes` gzipped whole, off the main thread, to a staging name beside `file`, then renames it into place. */
const writeGzipped = async (file: string, bytes: Buffer) => {
  const staging = `${file}.${process.pid}`
  try {
    writeFileSync(staging, await gzipped(bytes), { flag: 'wx' })
  } catch (err) {
    rmSync(staging, { force: true })
    throw err
  }
  renameSync(staging, file)
}

/**
 * Marks an archive whose split failed its check as kept whole: a screen part of no lines that pairs with it
 * (`KEPT_WHOLE`), so Tidy stops offering the split until the rule moves, and says why beside it. `plainBytes`: the
 * archive's plain size.
 */
const keptWhole = (archive: string, plainBytes: number, why: string) =>
  writeGzipped(screenPartOf(archive), Buffer.from(`${JSON.stringify({ of: plainBytes, rule: KEPT_WHOLE, why } satisfies ScreenHead)}\n`))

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
 * fails its check is archived whole, gzipped in place and marked so (`keptWhole`), and why is said. The log is folded first, so its checkpoint
 * reaches its end.
 */
export const archiveLog = async (paths: SystemPaths, id: string): Promise<{ whole?: string }> => {
  const plain = sessionLogPath(paths, id)
  const folded = foldLog(paths.cache, plain)!
  const bytes = readFileSync(plain)
  const split = checkedSplit(plain, bytes, folded.session.facts)
  if ('whole' in split) {
    await gzipInPlace(plain)
    await keptWhole(`${plain}${ARCHIVED}`, bytes.length, split.whole)
    return split
  }
  const archive = `${plain}${ARCHIVED}`
  await writeGzipped(screenPartOf(archive), split.screen)
  await writeGzipped(archive, split.facts)
  rmSync(plain)
  writeCheckpoint(paths.cache, split.checkpoint)
  return {}
}

/**
 * An archive gzipped whole, or split by another rule than this tower's, split in two as `archiveLog` splits a log
 * (decision `log-retention`): why not when its split fails the check, the archive left whole and marked so (`keptWhole`). One split by another rule
 * is first put back whole, its checkpoint dropped (a facts part's offset would fall mid-line in the whole log) and its
 * screen part removed; a screen part that pairs with no archive, left by a split cut short, is removed. At every
 * moment one whole log exists.
 */
export const splitArchive = async (paths: SystemPaths, id: string): Promise<{ whole?: string }> => {
  const archive = `${sessionLogPath(paths, id)}${ARCHIVED}`
  const part = screenPartOf(archive)
  let plain: Buffer = await gunzipped(readFileSync(archive))
  if (splitRuleOf(archive) !== undefined) {
    plain = mergeLog(plain, await gunzipped(readFileSync(part)))
    dropCheckpoint(paths.cache, id)
    await writeGzipped(archive, plain)
  }
  rmSync(part, { force: true })
  const folded = (await foldLogAsync(paths.cache, archive))!
  const split = checkedSplit(archive, plain, folded.session.facts)
  if ('whole' in split) {
    await keptWhole(archive, plain.length, split.whole)
    return split
  }
  await writeGzipped(part, split.screen)
  await writeGzipped(archive, split.facts)
  writeCheckpoint(paths.cache, split.checkpoint)
  return {}
}

/**
 * A split archive's screen part trimmed to its last frame (`retention.screenDays`, decision `log-retention`): the frame
 * a viewer of the ended session is sent, taken from the whole log, the two parts merged, kept in the part's first line
 * alone. Its facts part is not touched. The trimmed part is written under a staging name and renamed over the old one,
 * so at every moment one of the two is there. An archive without an untrimmed screen part it pairs with is left as it
 * is, and why is said: its last frame is never taken from its facts part alone.
 */
export const trimScreen = async (paths: SystemPaths, id: string, at: Date): Promise<{ kept?: string }> => {
  const archive = `${sessionLogPath(paths, id)}${ARCHIVED}`
  const head = pairedHeadOf(archive)
  if (!head) return { kept: 'it has no screen part that pairs with it' }
  if (head.trimmed !== undefined) return { kept: `its screen part was trimmed on ${head.trimmed}` }
  const frame = await snapshot(readScreen(archive).log)
  await writeGzipped(screenPartOf(archive), trimmedScreen(head, frame, at))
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
