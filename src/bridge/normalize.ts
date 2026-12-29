import { runtimeOf, type Runtime, type SessionHeader, type SessionLog } from '../shared/model.ts'
import type { AskCall, AskTable } from './asks.ts'
import type { ComposerRead, InterruptKeys, MidTurn, NormalEvent, Normalizer, RuntimeReader, ToolFormat } from './events.ts'
import { claude } from './runtimes/claude.ts'
import { codex } from './runtimes/codex.ts'
import { opencode } from './runtimes/opencode.ts'

const READERS: Record<string, RuntimeReader> = { claude, opencode, codex }

/**
 * A session's log read by the runtime its header names. One the bridge has no reader for breaks wherever it is
 * folded: its first event throws.
 */
const readerOf = (header: SessionHeader): Omit<RuntimeReader, 'asks' | 'midTurn'> => {
  const runtime = runtimeOf(header)
  const reader = READERS[runtime]
  if (reader) return reader
  const unread = () => {
    throw new Error(`no normalizer for runtime "${runtime}": the tower reads ${Object.keys(READERS).join(', ')} logs`)
  }
  return {
    normalizer: () => unread,
    tools: () => ({ line: unread, label: unread, arg: unread, clipped: unread }),
    askCall: unread,
    get interrupt(): InterruptKeys {
      return unread()
    },
  }
}

export const normalizerOf = (header: SessionHeader): Normalizer => readerOf(header).normalizer(header)

/** How the session's runtime draws and takes its dialogs, for a runtime the bridge reads and answers them on. */
export const asksOf = (header: SessionHeader): AskTable | undefined => READERS[runtimeOf(header)]?.asks

/** How the session's runtime draws its composer, for a runtime that takes a pasted image after the keys that follow it. */
export const composerOf = (header: SessionHeader): ComposerRead | undefined => READERS[runtimeOf(header)]?.composer

/** The keys that stop the session's running turn. */
export const interruptOf = (header: SessionHeader): InterruptKeys => readerOf(header).interrupt

/** What the session's runtime does with a prompt typed while its turn runs, for a runtime the bridge reads. */
export const midTurnOf = (header: SessionHeader): MidTurn | undefined => READERS[runtimeOf(header)]?.midTurn

/** What a runtime the tower runs does with a prompt typed while its turn runs. */
export const runtimeMidTurn = (runtime: Runtime): MidTurn => READERS[runtime]!.midTurn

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
