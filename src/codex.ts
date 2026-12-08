/**
 * What a Codex launch reads from the machine before it starts: the tower mod's skills, which Codex is told of by file,
 * and the models the Codex it runs can start a worker on, logged as a fact of the session.
 */
import { execFile } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import type { RuntimeModel } from './bridge/events.ts'
import type { ModSkill } from './shared/launch.ts'
import type { ModEvent, SessionCommand } from './shared/model.ts'

/** A `SKILL.md`'s frontmatter field, on a line of its own. */
const field = (frontmatter: string, name: string): string | undefined => new RegExp(`^${name}:\\s*(.+)$`, 'm').exec(frontmatter)?.[1].trim()

const skillOf = (file: string): ModSkill => {
  const frontmatter = /^---\n([\s\S]*?)\n---/.exec(readFileSync(file, 'utf8'))?.[1]
  const name = frontmatter && field(frontmatter, 'name')
  const description = frontmatter && field(frontmatter, 'description')
  if (!name || !description) throw new Error(`${file} has no name or description in its frontmatter: every skill of the tower mod needs both`)
  return { name, description, file }
}

/** The skills under `mod`'s `skills/`, each a folder holding a `SKILL.md`. */
export const modSkills = (mod: string): ModSkill[] => {
  const root = path.join(mod, 'skills')
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => skillOf(path.join(root, entry.name, 'SKILL.md')))
}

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
