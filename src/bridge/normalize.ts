import { runtimeOf, type SessionHeader, type SessionLog } from '../shared/model.ts'
import type { AskCall, AskTable } from './asks.ts'
import type { NormalEvent, Normalizer, RuntimeReader, ToolFormat } from './events.ts'
import { claude } from './runtimes/claude.ts'
import { codex } from './runtimes/codex.ts'
import { opencode } from './runtimes/opencode.ts'
import { contributedRuntime, contributedRuntimes } from '../shared/runtimes.ts'

const READERS: Record<string, RuntimeReader> = { claude, opencode, codex }

/** The reader of `runtime`: the core's, or the module of the extension that contributes it now. */
const readerFor = (runtime: string): Omit<RuntimeReader, 'asks'> & Partial<Pick<RuntimeReader, 'asks'>> | undefined =>
  READERS[runtime] ?? contributedRuntime(runtime)?.module.reader

/**
 * A session's log read by the runtime its header names. One the bridge has no reader for breaks wherever it is
 * folded: its first event throws, naming why. A contributed runtime's comes back with its extension, and its sessions
 * are folded again then (`Checkpoint.fold`).
 */
const readerOf = (header: SessionHeader): Omit<RuntimeReader, 'asks'> => {
  const runtime = runtimeOf(header)
  const reader = readerFor(runtime)
  if (reader) return reader
  const unread = () => {
    throw new Error(`no reader for runtime "${runtime}": the tower reads ${[...Object.keys(READERS), ...contributedRuntimes().map((r) => r.id)].join(', ')} logs, and the extension that contributes "${runtime}" is off, missing or not running (tower extensions)`)
  }
  return { normalizer: () => unread, tools: () => ({ line: unread, label: unread }), askCall: unread }
}

export const normalizerOf = (header: SessionHeader): Normalizer => readerOf(header).normalizer(header)

/** How the session's runtime draws and takes its dialogs, for a runtime the bridge reads and answers them on. */
export const asksOf = (header: SessionHeader): AskTable | undefined => readerFor(runtimeOf(header))?.asks

/** A tool call of the session as the ask about it, read by its runtime. */
export const askCallOf = (header: SessionHeader, tool: string, input: Record<string, unknown>): AskCall | undefined => readerOf(header).askCall(tool, input)

export const toolFormatOf = (header: SessionHeader): ToolFormat => readerOf(header).tools(header)

/**
 * A log's events, normalized up to the first line its runtime's reader can't follow. The facts fold breaks the
 * session on that line and says so on its card (`factsAfter`); a fold that reads the log whole reads it as far, so
 * the bad line costs only what follows it.
 */
export const readableEvents = ({ header, events }: SessionLog): NormalEvent[] => {
  const normalize = normalizerOf(header)
  const read: NormalEvent[] = []
  for (const event of events) {
    try {
      read.push(...normalize(event))
    } catch {
      break
    }
  }
  return read
}
