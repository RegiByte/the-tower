import { sessionDirs, worktreeName, worktreePath, type ModEvent, type Project, type Runtime, type SessionCommand } from './model.ts'
import type { ToHost } from './protocol.ts'
import type { Skill, SkillCall, SkillLink } from './skills.ts'

/** What a new session is asked for. Whatever is left out is Claude's own default. */
export type Launch = { model?: string; effort?: string; prompt?: string; command?: string }

/** Sessions are headless until someone watches them; a viewer resizes to its own terminal. */
const SPAWN_SIZE = { cols: 120, rows: 40 }

const opening = (user: string | undefined, sessions: string) =>
  `You are a worker in the tower, the HQ where the user${user ? ` (${user})` : ''} runs their ${sessions} sessions. ` +
  'Each project is a floor. Each worker has a callsign (like HOLMES-42). The `tower` command is on your PATH.'

const WHOAMI_LINE =
  '- Run `tower whoami` as you start. Once measured, read your context use there and each worker\'s in `tower agents`. ' +
  "Don't guess it."

const SHOWING_LINE =
  '- Showing what you made: the user watches you from the tower and sees only what you show. Every file or page you ' +
  'make for the user (a report, a plan, a picture, an html page) gets `tower show <file|url> [title]`, which puts it beside ' +
  'you: naming its path in your answer does not. Keep it where it lasts (the project, or a notes folder the ' +
  "user's instructions name), not a temporary folder, unless it is truly throwaway. Show it again after you " +
  'change it. Before `tower show` of an html page you wrote, `tower look` at it: its picture, size and console errors. ' +
  'Still answer the user. Make local html pages. Publish a claude.ai artifact only on request.'

const STOPPING_LINE =
  "- Stopping what you started: other workers' command lines carry their briefs and paths, so `pkill -f` or " +
  '`killall` with a pattern can end them. Save the PID of anything you start (`… & echo $! > server.pid`) and ' +
  'stop it with `kill <pid>`.'

const KEPT_LINE = '- Edit kept items in place (`tower kept` gives the path). Never keep a second copy.'

const HANDBOOK_LINE =
  '- Load tower:handbook for hiring, crews, sending workers home, kept items, the shelf, config, worktrees and the API.'

const WORKTREES_LINE = "- Don't create or remove git worktrees unless the user asks."

/** How a worker on a runtime with no SendMessage reaches another: by the tower's mail, which reaches every runtime. */
export const MAIL_REACHING_LINE =
  '- Reaching another worker: run `tower agents` (`--all` for every floor), then `tower m send @CALLSIGN <text>`.'

const MESSAGING_LINE = '- For mail that outlives sessions (`tower m`), load tower:messaging.'

const CLAUDE_REACHING_LINE =
  '- Reaching another worker: run `tower agents` (`--all` for every floor). For SendMessage, use the worker\'s ' +
  '**message as** name for `to`, never its callsign.'

/** The shared recipes every worker needs before loading a skill. */
export const towerBrief = (user: string | undefined, sessions: string, reaching: string, ...runtimeLines: string[]) =>
  [
    opening(user, sessions),
    WHOAMI_LINE,
    reaching + ' Sign with your callsign and name the commits and paths involved. The worker has none of your context.',
    SHOWING_LINE,
    ...runtimeLines,
    STOPPING_LINE,
    WORKTREES_LINE,
    KEPT_LINE,
    MESSAGING_LINE,
    HANDBOOK_LINE,
  ].join('\n')

/**
 * Where a worker in a worktree works, told on every spawn and resume: its directories hold Claude's only file access,
 * but auto and bypass modes skip that guard, and the hub's CLAUDE.md and memory name the main checkouts' paths.
 * `links`: the absolute sources of the worktree's links, which lie outside its directories.
 */
export type WorktreeBrief = { name: string; branch: string | undefined; dirs: string[]; mains: string[]; links: string[] }

/**
 * `branch`: the one checked out in `cwd`, `undefined` on a detached HEAD. `links`: the sources of the links a cut makes
 * (`linkedSources`). `undefined` for a main checkout.
 */
export const worktreeBrief = (project: Project, cwd: string, branch: string | undefined, links: string[]): WorktreeBrief | undefined => {
  const name = worktreeName(project, cwd)
  if (name === undefined) return undefined
  const dirs = sessionDirs(project, cwd)
  const suffix = worktreePath('', name)
  return { name, branch, dirs, mains: dirs.map((dir) => dir.slice(0, -suffix.length)), links }
}

const list = (paths: string[]) => paths.map((p) => `\`${p}\``).join(', ')

export const worktreeLine = ({ name, branch, dirs, mains }: WorktreeBrief): string =>
  `You work in worktree \`${name}\`${branch ? ` on branch \`${branch}\`` : ', on a detached HEAD'}. Your directories are ${list(dirs)}. ` +
  `They are your copies of ${list(mains)}. Paths that point to those main checkouts mean your copies: edit only yours, ` +
  'because the main checkouts belong to the user and other workers.'

/**
 * A gone worktree a resume brought back before it started, under its old name (`restoreOf`): how, and each repo's
 * worktree as it came back, checked out from `from` (its branch, or for `fresh` the base it was cut from) at `commit`.
 */
export type Restored = { name: string; how: 'lost' | 'kept' | 'fresh'; repos: { dir: string; from: string; commit: string }[] }

const placesOf = ({ repos }: Restored) =>
  repos.map(({ dir, from, commit }) => `\`${from}\` at \`${commit.slice(0, 7)}\`${repos.length > 1 ? ` in \`${dir}\`` : ''}`).join(', ')

/** What a resumed worker is told of its worktree's restore, so it doesn't look for a branch or commits that are gone. */
const restoredNote = (r: Restored): string =>
  r.how === 'fresh'
    ? `Your worktree \`${r.name}\` was removed after you went home, with its branch, which the tower deletes only once its work has landed. ` +
      `It was recut on a new branch from ${placesOf(r)}: your earlier work is there, not on your old branch or at its commits.`
    : r.how === 'kept'
      ? `Your worktree \`${r.name}\` was removed after you went home, its branch kept: it was checked out again from ${placesOf(r)}.`
      : `Your worktree \`${r.name}\`'s folders were deleted: they were checked out again from ${placesOf(r)}, without whatever was uncommitted in them.`

/** What a worker told only of its restore does with the turn the telling spends. */
const RESTORED_WAIT = "Make no changes now: answer briefly that you've read this, then wait for the next message."

/**
 * The prompt of a resume that restored the worker's worktree (`Restored`): the note, then the resume's own prompt in the
 * same message (a user's, a hirer's, or `CARRY_ON`), or, with none, the note alone, asking the worker to wait. A resume
 * keeps the system prompt its conversation started with, so the note can only reach Claude as a prompt.
 */
export const restoredPrompt = (r: Restored, prompt: string | undefined): string => `${restoredNote(r)}\n\n${prompt || RESTORED_WAIT}`

/**
 * A session's instructions: the core's paragraphs as one block, then each section after a rule of its own, so a
 * contributor's closing list or heading doesn't read as running on into the next contributor's text.
 */
export const instructionsOf = (core: string[], sections: string[]): string => [core.join('\n\n'), ...sections].join('\n\n---\n\n')

/**
 * The tower's brief, its worktree line, then what launch contributors add to the session's instructions. Claude reads
 * them when a conversation starts: `--resume` keeps the conversation's own and ignores new ones.
 */
const briefArgs = (user: string | undefined, worktree: WorktreeBrief | undefined, added: string[]) => ['--append-system-prompt', claudeInstructions(user, worktree, added)]

/** The tower's brief as a Claude worker reads it. */
export const claudeBrief = (user: string | undefined): string => towerBrief(user, 'Claude Code', CLAUDE_REACHING_LINE)

/** Claude's appended system prompt: the tower's brief, its worktree line, then what launch contributors add (`Contributed`). */
export const claudeInstructions = (user: string | undefined, worktree: WorktreeBrief | undefined, added: string[]): string =>
  instructionsOf([claudeBrief(user), ...(worktree ? [worktreeLine(worktree)] : [])], added)

/**
 * One part of the text a worker is launched with. `in`: `system`, the instructions every request carries (Claude's
 * appended system prompt, Codex's developer instructions, what opencode's tower plugin adds to its system prompt);
 * `prompt`, after its first prompt; `skill`, a skill as the worker is told of it in every request: its description,
 * which Claude and opencode list themselves, or on Codex its entry in the instructions' `skills` part. `by`: `tower` for
 * the core's own, else the capability that gives it. `name`: the part among those `in` the same place, `brief`,
 * `worktree` and on Codex `skills` for the core's system prompt, a capability for a contributor's, a skill's id.
 * `bytes`: its text's in UTF-8.
 */
export type LaunchPart = { in: 'system' | 'prompt' | 'skill'; by: string; name: string; bytes: number; text: string }

/**
 * The text a new worker on a floor is launched with: `system`, the whole of its instructions as its runtime is given
 * them, the rules between parts included; `parts`, each piece of them, then what contributors add after its first
 * prompt, then each skill it is given; `dropped`, each launch contributor that failed, whose parts a launch leaves out.
 */
export type LaunchText = { system: { bytes: number; text: string }; parts: LaunchPart[]; dropped: { by: string; message: string }[] }

/** The bytes of `text` in UTF-8. */
export const utf8Bytes = (text: string): number => new TextEncoder().encode(text).length

/** A prompt and what contributors add after it, as one: none when both are empty. */
export const promptOf = (prompt: string | undefined, added: string[]): string | undefined => [prompt, ...added].filter(Boolean).join('\n\n') || undefined

/** The prompt is Claude's positional argument: after `--`, a prompt starting with `-` is not read as a flag. */
const launchArgs = ({ model, effort, prompt }: Launch): string[] => [
  ...(model ? ['--model', model] : []),
  ...(effort ? ['--effort', effort] : []),
  ...(prompt ? ['--', prompt] : []),
]

/**
 * What a session's launch asked for, read back from its header's argv: the parts the composer places last, after the
 * config's `argv` (whichever command it names) and the flags placed before them. `name`: the worker's callsign
 * (`nameArgs`). `resume`: the conversation a resume continues (`resumeArgs`). `model` and `effort`: what a spawn asked
 * for (`launchArgs`), never what the config passes every session; a resume asks for neither. `prompt`: Claude's first
 * prompt, after `--`.
 */
export type LaunchRead = { name?: string; resume?: string; model?: string; effort?: string; prompt?: string }

/** The value after the last `flag` among `flags`: the composer's, as the config's `argv` comes first and no contributor passes a flag the core composes. */
const lastValue = (flags: string[], flag: string): string | undefined => {
  const at = flags.lastIndexOf(flag)
  return at === -1 ? undefined : flags[at + 1]
}

export const launchOf = (argv: string[]): LaunchRead => {
  const prompt = argv.at(-2) === '--' ? argv.at(-1) : undefined
  const flags = prompt === undefined ? argv : argv.slice(0, -2)
  const effort = flags.at(-2) === '--effort' ? flags.at(-1) : undefined
  const rest = effort === undefined ? flags : flags.slice(0, -2)
  const model = rest.at(-2) === '--model' ? rest.at(-1) : undefined
  return { name: lastValue(flags, '--name'), resume: lastValue(flags, '--resume'), model, effort, prompt }
}

/** What a worker the host cut off mid-turn is told as it resumes (a card's `carry-on`). */
export const CARRY_ON = 'You were cut off mid-turn: your session stopped before your turn ended. Carry on where you left off.'

/** `conversation` is Claude's session id. Claude files conversations by directory: resume in the same cwd. */
const resumeArgs = (conversation: string, prompt: string | undefined): string[] => ['--resume', conversation, ...(prompt ? ['--', prompt] : [])]

/** Sortable by start time, readable in a directory listing: `20260930-141203-a1b2`. */
export const sessionId = (startedAt: Date, suffix: string): string =>
  `${startedAt.toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-')}-${suffix}`

/** The second a `sessionId` was made in (epoch ms); 0 for an id of another shape. */
export const startOfSessionId = (id: string): number => Date.parse(id.replace(/^(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)-.*$/, '$1-$2-$3T$4:$5:$6Z')) || 0

export const newSessionId = (): string =>
  sessionId(new Date(), [...crypto.getRandomValues(new Uint8Array(2))].map((b) => b.toString(16).padStart(2, '0')).join(''))

/** Claude's session name, the one its peers message it by: the worker's callsign. */
const nameArgs = (name: string) => ['--name', name]

/**
 * Claude reads one `--settings`, the last it is given. `env`: what launch contributors set in the session's environment,
 * which Claude applies to itself and every command it runs. `granted`: the directories beyond the one the session starts
 * in (`grantedDirs`), granted file access only, so their CLAUDE.md and `.claude/` skills, commands and agents stay out of
 * the session, and a skill copied into several repos shows up once. Claude asks to trust a directory passed as
 * `--add-dir` outside a trusted one, each session again, since such a directory's `.claude/` loads; a granted one it
 * doesn't ask about. Claude's fullscreen TUI keeps the conversation on the alternate screen and reads the mouse, so a
 * viewer's wheel scrolls Claude's transcript.
 */
const settingsArgs = (granted: string[], env: Record<string, string>) => [
  '--settings',
  JSON.stringify({ permissions: { additionalDirectories: granted }, tui: 'fullscreen', ...(Object.keys(env).length && { env }) }),
]

/**
 * A session's directories after its own (`sessionDirs`); the items its floor keeps (`kept`), which a worker edits in
 * place; and a worktree's link sources in the main checkouts, so writing through a link asks no permission.
 */
const grantedDirs = (s: Start): string[] => [...s.dirs.slice(1), ...s.kept, ...(s.worktree?.links ?? [])]

/** The plugins the config names for the session's project (`runtimePlugins`) and the extensions on its floor, loaded beside the tower mod the host passes. */
const pluginArgs = (plugins: string[]) => plugins.flatMap((dir) => ['--plugin-dir', dir])

/**
 * What launch contributors add to a session, merged in fold order, as the runtime places it: text after the tower's
 * brief (one entry per contributor, its parts joined), prompts after the first one, environment variables, and flags placed before every flag the core composes.
 */
export type Contributed = { systemPrompt: string[]; prompt: string[]; env: Record<string, string>; args: string[] }

export const NOTHING_CONTRIBUTED: Contributed = { systemPrompt: [], prompt: [], env: {}, args: [] }

/**
 * A session the host starts. `name`: the worker's callsign (`callsignsOf`), or a fork's own (`resumeName`). `dirs`: the
 * session's directories (`sessionDirs`). `user`: the config's `user.name`. `worktree`: the brief of the worktree `cwd`
 * is, `undefined` in a main checkout (`worktreeBrief`). `kept`: the directories its worker keeps items in, the
 * project's collections and the tower-wide ones (`keptPaths`). `plugins`: the plugin directories for the project (`runtimePlugins`, and the extensions'
 * on its floor). `facts`: `tower.*` facts the host logs before the session's first event.
 */
export type Start = {
  runtime: Runtime
  id: string
  name: string
  project: string
  cwd: string
  dirs: string[]
  user: string | undefined
  worktree: WorktreeBrief | undefined
  kept: string[]
  plugins: string[]
  contributed: Contributed
  facts: ModEvent[]
}

/** A new worker, on what its spawn asked for. */
export type SpawnLaunch = Start & { kind: 'spawn'; launch: Launch }

/**
 * A resume continues a session's conversation in the directory it ran in, under the same project: as the same worker,
 * or a new one on a fork (`resumeName`). `prompt`: Claude's first prompt in it, as a spawn's.
 */
export type ResumeLaunch = Start & { kind: 'resume' | 'fork'; conversation: string; prompt: string | undefined; command?: string; ran: Ran }

/**
 * The model and effort the conversation a resume continues last ran on, as its session's facts saw them: Claude's
 * transcript keeps its own; opencode takes them from its config, which each launch composes again.
 */
export type Ran = { model?: string; effort?: string }

const startArgs = (s: Start): string[] => [
  ...s.contributed.args,
  ...nameArgs(s.name),
  ...settingsArgs(grantedDirs(s), s.contributed.env),
  ...pluginArgs(s.plugins),
  ...briefArgs(s.user, s.worktree, s.contributed.systemPrompt),
]

/**
 * A session composed for the host, before it is said as a spawn (`hostSpawn`). `args` are Claude's own, after the
 * command and the mod; `command` names one of the config's `argv`.
 */
export type HostStart = { id: string; project: string; cwd: string; runtime: Runtime; args: string[]; env: Record<string, string>; command?: string; facts: ModEvent[] }

/**
 * Where a session's runtime finds what the tower gives it: `mod`, the tower mod's directory (`src/mod`); `state`, the
 * session's own state directory, for a runtime whose own state would otherwise outrank what the tower composes;
 * `skills`, the skills the session is given, the tower's own first; `links`, the folder holding the links its runtime
 * loads them from (`skillLinks`); `real`, the session's folder as its realpath, for a runtime that keys a folder by it.
 */
export type Place = { mod: string; state: string; skills: Skill[]; links: string; real: string }

/**
 * The fact a session's callsign is logged as, before the session starts, for every runtime: the tower's surfaces name
 * the worker from it, whether or not its runtime's TUI can show a name.
 */
export const NAMED = 'tower.named'

/** The variable every session the tower starts finds the tower's address in, for its mod or plugin to read from. */
export const TOWER_URL = 'TOWER_URL'

export const hostStart = (s: Start, args: string[], env: Record<string, string>, command: string | undefined): HostStart => ({
  id: s.id,
  project: s.project,
  cwd: s.cwd,
  runtime: s.runtime,
  args,
  env,
  ...(command !== undefined && { command }),
  facts: [{ hook_event_name: NAMED, callsign: s.name }, ...s.facts],
})

/** The skills Claude is given by link: the extensions'. The tower's own come with the mod, a Claude plugin of that name. */
const linkedOnClaude = (skills: Skill[]) => skills.filter((s) => s.cap !== 'tower')

/** Claude names a plugin with no `plugin.json`, and so its skills, by its folder: one plugin per capability, linking its skills. */
export const claudeSkillLinks = (skills: Skill[]): SkillLink[] => linkedOnClaude(skills).map(({ cap, name, dir }) => ({ at: `${cap}/skills/${name}`, to: dir }))

/** Claude runs a skill as a command, its arguments after its name. */
export const claudeSkillPrompt = ({ name, args }: SkillCall): string => (args ? `/${name} ${args}` : `/${name}`)

/**
 * The plugins the tower gives each Claude, read as it starts: the tower mod, which posts Claude's events to the host,
 * then one per extension with skills.
 */
const modArgs = ({ mod, skills, links }: Place) => pluginArgs([mod, ...new Set(linkedOnClaude(skills).map(({ cap }) => `${links}/${cap}`))])

export const claudeSpawn = (s: SpawnLaunch, place: Place): HostStart =>
  hostStart(s, [...modArgs(place), ...startArgs(s), ...launchArgs({ ...s.launch, prompt: promptOf(s.launch.prompt, s.contributed.prompt) })], {}, s.launch.command)

export const claudeResume = (s: ResumeLaunch, place: Place): HostStart => hostStart(s, [...modArgs(place), ...startArgs(s), ...resumeArgs(s.conversation, s.prompt)], {}, s.command)

/**
 * `start` as a whole command line: `command`'s argv, then its own args, which for Claude can end with `-- <prompt>`,
 * with its env over the command's. The header names the command by the name it resolved to.
 */
export const hostSpawn = ({ id, project, cwd, runtime, args, env, facts }: HostStart, command: SessionCommand): Extract<ToHost, { t: 'spawn' }> => ({
  t: 'spawn',
  id,
  project,
  cwd,
  runtime,
  argv: [...command.argv, ...args],
  env: { ...command.env, ...env },
  ...(command.name !== undefined && { command: command.name }),
  ...(facts.length && { facts }),
  ...SPAWN_SIZE,
})

/** A flag's name: `--model` of `--model` and of `--model=opus`. */
export const flagName = (arg: string): string => arg.split('=')[0]

/** A launch with every part the core composes, so the flags it passes can be read from it. */
export const EVERY_PART: Start = {
  runtime: 'claude', id: 'id', name: 'name', project: 'project', cwd: 'cwd', dirs: ['dir', 'other'], user: 'user', kept: ['kept'],
  worktree: { name: 'name', branch: 'branch', dirs: ['dir'], mains: ['main'], links: ['link'] }, plugins: ['plugin'], contributed: NOTHING_CONTRIBUTED, facts: [],
}

export const EVERY_PLACE: Place = { mod: 'mod', state: 'state', skills: [{ cap: 'cap', name: 'skill', description: 'description', dir: 'dir' }], links: 'links', real: 'real' }
