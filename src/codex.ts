/**
 * What a Codex launch reads from the machine before it starts: the models the Codex it runs can start a worker on,
 * logged as a fact of the session.
 */
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { RuntimeModel } from './bridge/events.ts'
import type { ModEvent, SessionCommand } from './shared/model.ts'

/** The fact the models a Codex reported are logged as, before its session starts. */
export const CODEX_MODELS = 'tower.codex.models'

/** A model as `codex debug models` prints it: those it hides are not offered. */
type DebugModel = { slug: string; visibility: string; context_window: number; supported_reasoning_levels: { effort: string }[] }

export const modelsOf = (printed: string): RuntimeModel[] =>
  (JSON.parse(printed) as { models: DebugModel[] }).models
    .filter((m) => m.visibility === 'list')
    .map((m) => ({ id: m.slug, efforts: m.supported_reasoning_levels.map((level) => level.effort), context: m.context_window }))

const run = promisify(execFile)

/** How long a spawn waits on `codex debug models`, which reads a cache but may refresh it over the network. */
const MODELS_TIMEOUT_MS = 5000

/**
 * The models the Codex `command` starts can run, as the fact a spawn logs. `codex debug models` reads the user's own
 * account and cache, and writes nothing.
 */
export const codexModelsFact = async (command: SessionCommand, env: NodeJS.ProcessEnv): Promise<ModEvent> => {
  const [file, ...args] = command.argv
  const { stdout } = await run(file, [...args, 'debug', 'models'], { env: { ...env, ...command.env }, maxBuffer: 16 * 1024 * 1024, timeout: MODELS_TIMEOUT_MS })
  return { hook_event_name: CODEX_MODELS, models: modelsOf(stdout) }
}
