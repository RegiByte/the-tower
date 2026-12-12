/**
 * Each runtime's composer of the sessions the host starts, and the flags each composes, which no contributor may pass:
 * the core's runtimes' here, a contributed runtime's from its module (`src/shared/runtimes.ts`), wrapped the same way.
 */
import { isCoreRuntime, type CoreRuntime, type Runtime } from './model.ts'
import { skillAsked, type Skill, type SkillCall, type SkillLink } from './skills.ts'
import { claudeResume, claudeSkillLinks, claudeSkillPrompt, claudeSpawn, EVERY_PART, EVERY_PLACE, flagName, hostStart, type HostStart, type ModPlace, type ResumeLaunch, type SpawnLaunch } from './launch.ts'
import { codexResume, codexSpawn } from './launch-codex.ts'
import { opencodeResume, opencodeSkillLinks, opencodeSpawn } from './launch-opencode.ts'
import { contributedRuntime } from './runtimes.ts'

/**
 * `links`: what the runtime loads the session's skills through, none for one told of them by file. `skillPrompt`: the
 * first prompt of a worker that starts on a skill.
 */
type Composer = {
  spawn: (s: SpawnLaunch, place: ModPlace) => HostStart
  resume: (s: ResumeLaunch, place: ModPlace) => HostStart
  links: (skills: Skill[]) => SkillLink[]
  skillPrompt: (call: SkillCall) => string
}

const COMPOSERS: Record<CoreRuntime, Composer> = {
  claude: { spawn: claudeSpawn, resume: claudeResume, links: claudeSkillLinks, skillPrompt: claudeSkillPrompt },
  opencode: { spawn: opencodeSpawn, resume: opencodeResume, links: opencodeSkillLinks, skillPrompt: skillAsked },
  codex: { spawn: codexSpawn, resume: codexResume, links: () => [], skillPrompt: skillAsked },
}

/**
 * The composer of `runtime`: the core's, or the module of the extension that contributes it, which composes the
 * arguments and environment while the core adds the command and the facts. A contributed runtime is told of the
 * session's skills by file (`ModPlace.skills`) and asked in words to use one. One no extension contributes now is
 * refused where a launch meets it.
 */
const composerOf = (runtime: Runtime): Composer => {
  if (isCoreRuntime(runtime)) return COMPOSERS[runtime]
  const module = contributedRuntime(runtime)?.module
  if (!module) throw new Error(`no runtime "${runtime}": no running extension contributes it`)
  return {
    spawn: (s, place) => {
      const { args, env } = module.spawn(s, place)
      return hostStart(s, args, env, s.launch.command)
    },
    resume: (s, place) => {
      const { args, env } = module.resume(s, place)
      return hostStart(s, args, env, s.command)
    },
    links: () => [],
    skillPrompt: skillAsked,
  }
}

export const spawnRequest = (s: SpawnLaunch, place: ModPlace): HostStart => composerOf(s.runtime).spawn(s, place)

export const resumeRequest = (s: ResumeLaunch, place: ModPlace): HostStart => composerOf(s.runtime).resume(s, place)

export const skillLinks = (runtime: Runtime, skills: Skill[]): SkillLink[] => composerOf(runtime).links(skills)

export const skillPrompt = (runtime: Runtime, call: SkillCall): string => composerOf(runtime).skillPrompt(call)

/**
 * The flags the core composes for `runtime`, read from what its composer composes with every part: a contributor may
 * pass none of them. Claude's `--` ends the flags before a prompt; its `--plugin-dir` also loads the tower mod.
 */
export const coreFlags = (runtime: Runtime): string[] => [
  ...new Set(
    [
      ...spawnRequest({ ...EVERY_PART, runtime, kind: 'spawn', launch: { model: 'model', effort: 'effort', prompt: 'prompt' } }, EVERY_PLACE).args,
      ...resumeRequest({ ...EVERY_PART, runtime, kind: 'resume', conversation: 'conversation', prompt: 'prompt', ran: {} }, EVERY_PLACE).args,
    ].flatMap((arg) => (arg.startsWith('-') ? [flagName(arg)] : [])),
  ),
]
