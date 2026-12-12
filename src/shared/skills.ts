/**
 * The skills the tower gives a session, its own and its floor's extensions', alike on every runtime: each a folder
 * holding a `SKILL.md`, called `<capability>:<name>`. How each runtime is handed them is its launch's
 * (`launch.ts`, `launch-opencode.ts`, `launch-codex.ts`).
 */

/** The file each skill's folder holds, its name and description in its frontmatter. */
export const SKILL_FILE = 'SKILL.md'

/** A skill the tower gives a session. `cap`: the capability it comes with, `tower` for the tower's own. `name`: its folder's. `dir`: that folder, absolute. */
export type Skill = { cap: string; name: string; description: string; dir: string }

/** The name a skill goes by on every runtime. */
export const skillId = ({ cap, name }: Pick<Skill, 'cap' | 'name'>): string => `${cap}:${name}`

/** A skill a worker starts on: its `skillId`, and what is written after it. */
export type SkillCall = { name: string; args?: string }

/** A symbolic link in the tree a runtime is pointed at: `at`, its path in the tree; `to`, the folder it stands for. */
export type SkillLink = { at: string; to: string }

/** The words a runtime with no command for a skill is asked to use one in. */
export const skillAsked = ({ name, args }: SkillCall): string => (args ? `Use the ${name} skill with the arguments: ${args}` : `Use the ${name} skill.`)
