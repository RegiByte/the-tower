/**
 * An opencode session as the host starts it. opencode applies its config when its server starts, so every session runs
 * its own server (`--standalone`): one attached to a running server would read that server's config and env, another
 * session's brief or no plugin at all, without a word. The config reaches it as `OPENCODE_CONFIG_CONTENT`, merged over
 * the user's and the project's own, so the user's config dir, credentials and sessions stay theirs. The TUI keeps
 * preferences that outrank the config (a model's variant) in its state dir, so each session gets a fresh one.
 */
import {
  hostStart, instructionsOf, MAIL_REACHING_LINE, promptOf, towerBrief, worktreeLine,
  type HostStart, type Place, type ResumeLaunch, type SpawnLaunch, type Start, type WorktreeBrief,
} from './launch.ts'
import { skillId, type Skill, type SkillLink } from './skills.ts'

/** The tower's brief as an opencode worker reads it. */
export const opencodeBrief = (user: string | undefined): string => towerBrief(user, 'coding agent', MAIL_REACHING_LINE)

/**
 * What the tower plugin adds to the system prompt of every request (its `brief` option): the tower's brief, its worktree
 * line, then what launch contributors add (`Contributed`).
 */
export const opencodeInstructions = (user: string | undefined, worktree: WorktreeBrief | undefined, added: string[]): string =>
  instructionsOf([opencodeBrief(user), ...(worktree ? [worktreeLine(worktree)] : [])], added)

/** opencode names a model's effort as its variant: `provider/model#variant`. */
const modelOf = (model: string | undefined, effort: string | undefined): string | undefined => (model === undefined ? undefined : effort ? `${model}#${effort}` : model)

/** opencode names a skill by its folder alone, and of two with one name keeps one: each link carries the full name. */
export const opencodeSkillLinks = (skills: Skill[]): SkillLink[] => skills.map((s) => ({ at: skillId(s), to: s.dir }))

/**
 * The tower plugin's options: the brief, and for a resumed conversation its id (`session`), since opencode raises no
 * event that names it until a prompt comes, and the plugin takes the tower's wakes into it before one does.
 */
type TowerOptions = { brief: string; session?: string }

const briefOf = (s: Start): TowerOptions => ({ brief: opencodeInstructions(s.user, s.worktree, s.contributed.systemPrompt) })

/**
 * The session's config: the tower plugin with its options, the plugins the config and the floor's extensions name, the
 * session's skills, and the model when the launch names one.
 */
const configOf = (s: Start, place: Place, model: string | undefined, tower: TowerOptions) => ({
  plugins: [{ package: `${place.mod}/opencode`, options: tower }, ...s.plugins],
  skills: [place.links],
  ...(model !== undefined && { model }),
})

/** `TOWER_CALLSIGN`: the callsign the tower plugin's TUI part shows above the composer, which gets no plugin options. */
const envOf = (s: Start, place: Place, config: ReturnType<typeof configOf>): Record<string, string> => ({
  ...s.contributed.env,
  TOWER_CALLSIGN: s.name,
  OPENCODE_CONFIG_CONTENT: JSON.stringify(config),
  XDG_STATE_HOME: place.state,
})

/** `--prompt` fills the composer and submits it once the model and agent are ready. */
const promptArgs = (prompt: string | undefined) => (prompt ? ['--prompt', prompt] : [])

const STANDALONE = '--standalone'

export const opencodeSpawn = (s: SpawnLaunch, place: Place): HostStart => {
  const model = modelOf(s.launch.model, s.launch.effort)
  return hostStart(s, [STANDALONE, ...s.contributed.args, ...promptArgs(promptOf(s.launch.prompt, s.contributed.prompt))], envOf(s, place, configOf(s, place, model, briefOf(s))), s.launch.command)
}

/** `-s` opens the conversation saved in opencode's database; the model it last ran on comes from the config again. */
export const opencodeResume = (s: ResumeLaunch, place: Place): HostStart => {
  const model = modelOf(s.ran.model, s.ran.effort)
  return hostStart(s, [STANDALONE, ...s.contributed.args, '-s', s.conversation, ...promptArgs(s.prompt)], envOf(s, place, configOf(s, place, model, { ...briefOf(s), session: s.conversation })), s.command)
}
