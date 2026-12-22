/**
 * The messaging log on disk: `messaging/YYYY-MM.jsonl`, one file per UTC month, a closed month gzipped in place by Tidy
 * and read as the plain file it was (decision `log-retention`). The tower alone writes it (decision `messaging-log`).
 */
import { closeSync, existsSync, fstatSync, fsyncSync, ftruncateSync, mkdirSync, openSync, readdirSync, truncateSync, writeSync } from 'node:fs'
import path from 'node:path'
import { wholeLinesLength } from '../shared/log-file.ts'
import { ARCHIVED, isArchived, logBytes } from '../tail.ts'
import { parseFact, printFact, type Fact, type Message } from './facts.ts'
import { monthsAfter, type Line, type State } from './fold.ts'

const MONTH_FILE = /^(\d{4}-\d{2})\.jsonl(\.gz)?$/

/** The UTC month of an ISO instant: `2026-12`. */
export const monthOf = (at: string): string => at.slice(0, 7)

const plainFile = (dir: string, month: string) => path.join(dir, `${month}.jsonl`)

/** The log's month files, oldest first, each plain or archived; while Tidy archives a month and both are there, the plain one. */
export const monthFiles = (dir: string): { month: string; file: string }[] => {
  const names = readdirSync(dir)
  return names
    .flatMap((f) => {
      const match = MONTH_FILE.exec(f)
      return match && !(match[2] && names.includes(`${match[1]}.jsonl`)) ? [{ month: match[1], file: path.join(dir, f) }] : []
    })
    .sort((a, b) => a.month.localeCompare(b.month))
}

/** The log can't be read whole: a month lost, doubled or holding a line that is no fact. Its message says where. */
export class LogBroken extends Error {
  readonly code = 'incomplete'
}

/**
 * Every line of the log, in order. `n` must rise by one from 1 across the months: a gap, a repeat or a line that
 * isn't a fact throws `LogBroken` naming the file and the last `n` read whole, never a shorter log.
 */
export const readLines = (dir: string): Line[] => {
  const lines: Line[] = []
  for (const { month, file } of monthFiles(dir)) {
    const bytes = logBytes(file)
    const broken = (why: string) => new LogBroken(`Inbox incomplete: messaging/${path.basename(file)} breaks after n ${lines.at(-1)?.fact.n ?? 0}: ${why}`)
    for (let offset = 0; offset < bytes.length; ) {
      const end = bytes.indexOf(0x0a, offset)
      if (end === -1) throw broken('its last line is unfinished')
      let fact: Fact
      try {
        fact = parseFact(bytes.subarray(offset, end).toString('utf8'))
      } catch (err) {
        throw broken((err as Error).message)
      }
      const expected = (lines.at(-1)?.fact.n ?? 0) + 1
      if (fact.n !== expected) throw broken(`the next line is n ${fact.n}`)
      lines.push({ fact, month, offset })
      offset = end + 1
    }
  }
  return lines
}

/** The facts after `after`, in order, at most `limit`: read from the month that holds the first of them on. */
export const factsAfter = (dir: string, state: State, after: number, limit: number): Fact[] => {
  const facts: Fact[] = []
  for (const month of monthsAfter(state, after)) {
    const plain = plainFile(dir, month)
    const bytes = logBytes(existsSync(plain) ? plain : `${plain}${ARCHIVED}`)
    for (let offset = 0; offset < bytes.length && facts.length < limit; ) {
      const end = bytes.indexOf(0x0a, offset)
      const fact = parseFact(bytes.subarray(offset, end).toString('utf8'))
      if (fact.n > after && fact.n <= state.last) facts.push(fact)
      offset = end + 1
    }
    if (facts.length >= limit) break
  }
  return facts
}

/** The latest month's unfinished last line cut away: a write that never returned published nothing. */
export const cutTail = (dir: string) => {
  const latest = monthFiles(dir).at(-1)
  if (latest && !isArchived(latest.file)) truncateSync(latest.file, wholeLinesLength(latest.file))
}

/** Read indexed messages, opening and decompressing each month at most once per request. */
export const messageReader = (dir: string, state: State) => {
  const months = new Map<string, Buffer>()
  return (n: number): Message => {
    const { month, offset } = state.msgs.get(n)!
    let bytes = months.get(month)
    if (!bytes) {
      const plain = plainFile(dir, month)
      bytes = logBytes(existsSync(plain) ? plain : `${plain}${ARCHIVED}`)
      months.set(month, bytes)
    }
    return parseFact(bytes.subarray(offset, bytes.indexOf(0x0a, offset)).toString('utf8')) as Message
  }
}

/** Appends whole lines to the month files, each durable before `append` returns. */
export type Appender = {
  /** Where `month`'s next line starts: its file's size, 0 before its first line. */
  end: (month: string) => number
  /** Appends `fact`'s line to `month`'s file and syncs it to the disk. A write that throws leaves the file as it was. */
  append: (month: string, fact: Fact) => void
  close: () => void
}

/** A month file is made by its first append; its folder is synced then, so the file outlives a power loss as its lines do. */
const syncFolder = (dir: string) => {
  const fd = openSync(dir, 'r')
  try {
    fsyncSync(fd)
  } finally {
    closeSync(fd)
  }
}

export const appender = (dir: string): Appender => {
  mkdirSync(dir, { recursive: true })
  let open: { month: string; fd: number } | undefined
  const fdOf = (month: string): number => {
    if (open?.month === month) return open.fd
    if (open) closeSync(open.fd)
    const file = plainFile(dir, month)
    const made = !existsSync(file)
    open = { month, fd: openSync(file, 'a') }
    if (made) syncFolder(dir)
    return open.fd
  }
  return {
    end: (month) => fstatSync(fdOf(month)).size,
    append: (month, fact) => {
      const fd = fdOf(month)
      const size = fstatSync(fd).size
      try {
        writeSync(fd, `${printFact(fact)}\n`)
        fsyncSync(fd)
      } catch (err) {
        ftruncateSync(fd, size)
        throw err
      }
    },
    close: () => {
      if (open) closeSync(open.fd)
      open = undefined
    },
  }
}
