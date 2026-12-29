/**
 * An archived log split in two (decision `log-retention`): the facts part, itself a log in the same line format that
 * every reader of facts reads as it read the whole, and the screen part, the output lines no fact is read from, each
 * tagged with where it goes back. Merging the two gives the log back byte for byte.
 */
import { existsSync, readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { normalizerOf } from './bridge/normalize.ts'
import { SPLIT_RULE } from './bridge/split-rule.ts'
import type { Frame } from './bridge/screen.ts'
import type { LogEvent, SessionHeader } from './shared/model.ts'
import { codeOf, eventsIn, everyEvent, gzippedFirstLine, isArchived, logBytes, logSize, readHeader, readLog, saidInOutputOf, screenEvents, screenPartOf } from './tail.ts'

/**
 * The screen part's first line: the plain size of the facts part it pairs with, and the rule that split them; `why`,
 * on a part marking an archive kept whole (`KEPT_WHOLE`), why the split failed its check. A screen part Tidy trimmed
 * (`retention.screenDays`) is this line alone: `trimmed`, when (ISO), and `frame`, the last frame as a viewer is sent
 * it, taken from the whole log before its other lines were dropped.
 */
export type ScreenHead = { of: number; rule: string; why?: string; trimmed?: string; frame?: Frame }

const NEWLINE = 0x0a
const OPEN = Buffer.from('[')
const COMMA = Buffer.from(',')
const CLOSE = Buffer.from(']\n')

/** Whether a hook line holds the session's first prompt, as its runtime reads it. */
const promptsIn = (normalize: ReturnType<typeof normalizerOf>) => (line: Buffer): boolean => {
  const event = everyEvent(line)
  if (!event) return false
  try {
    return normalize(event).some((e) => e[1] === 'e' && e[2].t === 'prompt')
  } catch {
    // The fold breaks on an event its runtime can't read and reads no output after it: no prompt starts the screen part.
    return false
  }
}

/**
 * The log's plain bytes split by `SPLIT_RULE` into its facts part and its screen part. Each screen line is
 * `[k,<line>]`, `k` the number of the facts part's lines before it, its header's included; an unfinished last line
 * stays with the facts.
 */
export const splitLog = (header: SessionHeader, plain: Buffer): { facts: Buffer; screen: Buffer } => {
  const prompts = promptsIn(normalizerOf(header))
  const carry = { escape: '' }
  const said = saidInOutputOf(header)?.(carry)
  const facts: Buffer[] = []
  const screen: Buffer[] = []
  let kept = 0
  let factsBytes = 0
  let prompted = false
  const keep = (line: Buffer) => {
    facts.push(line)
    factsBytes += line.length
    kept++
  }
  const headerEnd = plain.indexOf(NEWLINE)
  keep(plain.subarray(0, headerEnd + 1))
  let start = headerEnd + 1
  for (let end = plain.indexOf(NEWLINE, start); end !== -1; start = end + 1, end = plain.indexOf(NEWLINE, start)) {
    const line = plain.subarray(start, end)
    const code = codeOf(line)
    if (code === 'h' && !prompted) prompted = prompts(line)
    if (code !== 'o') {
      keep(plain.subarray(start, end + 1))
      continue
    }
    const from = carry.escape
    const says = said !== undefined && (said(line).said || from !== '' || carry.escape !== '')
    if (says || !prompted) keep(plain.subarray(start, end + 1))
    else screen.push(OPEN, Buffer.from(String(kept)), COMMA, line, CLOSE)
  }
  if (start < plain.length) keep(plain.subarray(start))
  const head: ScreenHead = { of: factsBytes, rule: SPLIT_RULE }
  return { facts: Buffer.concat(facts, factsBytes), screen: Buffer.concat([Buffer.from(`${JSON.stringify(head)}\n`), ...screen]) }
}

/** The screen part's first line. */
export const screenHeadOf = (screen: Buffer): ScreenHead => JSON.parse(screen.toString('utf8', 0, screen.indexOf(NEWLINE)))

/** The log `splitLog` split into `facts` and `screen`, byte for byte; a screen part of another log throws. */
export const mergeLog = (facts: Buffer, screen: Buffer): Buffer => {
  const parts: Buffer[] = []
  let line = 0
  let at = 0
  /** Takes the facts part's lines up to the `k`th. */
  const factsTo = (k: number) => {
    for (; line < k; line++) {
      const end = facts.indexOf(NEWLINE, at)
      if (end === -1) throw new Error(`a screen part's line goes after the facts part's line ${k}, which has ${line}: the two parts are of different logs`)
      parts.push(facts.subarray(at, end + 1))
      at = end + 1
    }
  }
  let start = screen.indexOf(NEWLINE) + 1
  for (let end = screen.indexOf(NEWLINE, start); end !== -1; start = end + 1, end = screen.indexOf(NEWLINE, start)) {
    const comma = screen.indexOf(COMMA, start)
    factsTo(Number(screen.toString('latin1', start + 1, comma)))
    parts.push(screen.subarray(comma + 1, end - 1), Buffer.from([NEWLINE]))
  }
  parts.push(facts.subarray(at))
  return Buffer.concat(parts)
}

/** A trimmed screen part, its head alone, of `head`'s pair. */
export const trimmedScreen = (head: ScreenHead, frame: Frame, at: Date): Buffer => {
  const trimmed: ScreenHead = { of: head.of, rule: head.rule, trimmed: at.toISOString(), frame }
  return Buffer.from(`${JSON.stringify(trimmed)}\n`)
}

/**
 * The screen part paired with an archive, or `undefined` when it has none: never split, or a split cut short before
 * its facts part replaced the whole log, which the screen part's size of its pair tells.
 */
export const pairedScreen = (archive: string): Buffer | undefined => {
  const file = screenPartOf(archive)
  if (!existsSync(file)) return undefined
  const screen = gunzipSync(readFileSync(file))
  return screenHeadOf(screen).of === logSize(archive) ? screen : undefined
}

/** The first line of the screen part an archive pairs with; `undefined` when it has none (`pairedScreen`). */
export const pairedHeadOf = (archive: string): ScreenHead | undefined => {
  const file = screenPartOf(archive)
  if (!existsSync(file)) return undefined
  const head: ScreenHead = JSON.parse(gzippedFirstLine(file)!.toString('utf8'))
  return head.of === logSize(archive) ? head : undefined
}

/** The rule that split an archive, read from the screen part it pairs with (`pairedHeadOf`). */
export const splitRuleOf = (archive: string): string | undefined => pairedHeadOf(archive)?.rule

/**
 * What draws a session's screen and the exit that ends it (`screenEvents`), read from its log, an archive merged with
 * its screen part when it has one; the offset is the plain log's, where a tail of it starts. A trimmed screen part
 * merges nothing: the facts part's own events are what is left, and its head holds the last frame.
 */
export const readScreen = (logPath: string): { log: { header: SessionHeader; events: LogEvent[] }; offset: number } => {
  const screen = isArchived(logPath) ? pairedScreen(logPath) : undefined
  if (!screen || screenHeadOf(screen).trimmed !== undefined) return readLog(logPath, screenEvents)
  const head = readHeader(logPath)!
  const whole = mergeLog(logBytes(logPath), screen)
  const { events, read } = eventsIn(whole.subarray(head.offset), screenEvents)
  return { log: { header: head.header, events }, offset: head.offset + read }
}
