/**
 * A Codex session as the host starts it: Codex's own TUI, configured by `-c` overrides alone, so nothing is written
 * under the user's `CODEX_HOME` and their auth, config, MCP servers and `codex resume` list stay theirs.
 *
 * Every session runs its own backend (`--no-daemon`): any `-c` forces one anyway, and the flag keeps the warning that
 * says so off the status line. Its hooks are declared per session, one command per event that posts the event to the
 * host as Claude's hooks do, reading the session from its env. Codex runs a hook only once it is trusted by its hash,
 * so the trust is passed too, as one inline table: a dotted `hooks.state."<key>"` is split on the dots of
 * `config.toml` and dropped. The session's folder is trusted the same way, under its realpath, for that session only.
 */
import { createHash } from 'node:crypto'
import type { SessionHeader } from './model.ts'
import {
  flagName, HANDBOOK_LINE, hostStart, MESSAGING_LINE, KEPT_LINE, opening, promptOf, SHOWING_LINE, STOPPING_LINE, WHOAMI_LINE, worktreeLine,
  type HostStart, type Place, type ResumeLaunch, type SpawnLaunch, type Start,
} from './launch.ts'
import { SKILL_FILE, skillId } from './skills.ts'

/** The events the tower hears, in the order Codex declares them. */
export const CODEX_HOOK_EVENTS = [
  'SessionStart', 'UserPromptSubmit', 'PostModelRequest', 'PreToolUse', 'PermissionRequest', 'PostToolUse', 'Stop',
  'Interrupt', 'PreCompact', 'PostCompact', 'SubagentStart', 'SubagentStop', 'SessionEnd',
] as const

/**
 * Every hook's command, the same for every event and session, so its hash is too: the event is in what Codex writes on
 * stdin, the session in the env the host gives.
 */
export const CODEX_HOOK =
  'curl -sSf -m 2 --unix-socket "$TOWER_HOOKS_SOCKET" -H \'content-type: application/json\' --data-binary @- "http://host/hooks/$TOWER_SESSION_ID" >/dev/null'

/** A TOML basic string: JSON's escapes are all TOML's. */
const toml = (text: string) => JSON.stringify(text)

const snake = (event: string) => event.replace(/(?<!^)(?=[A-Z])/g, '_').toLowerCase()

/** The timeout Codex gives a hook declared without one, which its hash covers. */
const timeoutOf = (event: string) => (event === 'SessionEnd' || event === 'Interrupt' ? 1 : 600)

/**
 * Codex's hash of a hook it trusts: sha256 over the compact JSON of the event's declaration with its keys sorted
 * (codex-rs `hook_hash` over `version_for_toml`), the handler normalized to its timeout and `async: false`.
 */
export const codexHookHash = (event: string, command: string): string => {
  const declared = { event_name: snake(event), hooks: [{ async: false, command, timeout: timeoutOf(event), type: 'command' }] }
  return `sha256:${createHash('sha256').update(JSON.stringify(declared)).digest('hex')}`
}

/** Where Codex files a hook passed by `-c`: the session flags' layer, the event's first group, its first handler. */
const trustKey = (event: string) => `/<session-flags>/config.toml:${snake(event)}:0:0`

const hookArgs = (): string[] =>
  CODEX_HOOK_EVENTS.flatMap((event) => ['-c', `hooks.${event}=[{hooks=[{type="command",command=${toml(CODEX_HOOK)}}]}]`])

const trustArgs = (): string[] => [
  '-c',
  `hooks.state={${CODEX_HOOK_EVENTS.map((event) => `${toml(trustKey(event))}={trusted_hash=${toml(codexHookHash(event, CODEX_HOOK))}}`).join(',')}}`,
]

/** Codex keys a folder's trust by its realpath. */
const folderArgs = (real: string) => ['-c', `projects={${toml(real)}={trust_level="trusted"}}`]

/**
 * The question tool, which Codex ships as under development: without it the model asks in prose and no question is
 * an ask. Its startup warning is silenced.
 */
const QUESTION_ARGS = ['--enable', 'default_mode_request_user_input', '-c', 'suppress_unstable_features_warning=true']

/**
 * Codex lists only its queued question tool to the model, and loads the one that waits on demand. A queued question
 * doesn't hold the worker, and Codex drops it if the turn ends first.
 */
const ASKING_LINE =
  "- Asking the user: ask with `request_user_input`, the question tool that waits for the answer (search your tools for it: it isn't listed up front), " +
  "or end your turn with the question. Never ask with `request_user_input_async`: a question still open " +
  'when your turn ends is dropped.'

const towerBrief = (user: string | undefined) =>
  [
    opening(user, 'coding agent'),
    WHOAMI_LINE,
    '- Reaching another worker: `tower agents` (`--all` for every floor) lists them, but this runtime has no messaging ' +
      'between workers: say what another worker needs in your answer, and the user or the worker that hired you passes it on.',
    SHOWING_LINE,
    ASKING_LINE,
    STOPPING_LINE,
    KEPT_LINE,
    MESSAGING_LINE,
    HANDBOOK_LINE,
  ].join('\n')

/**
 * The session's skills, listed the way Codex lists its own: Codex loads skills only from folders it scans, so the model is
 * told each one's file and reads it when its description matches or a prompt names it. An entry is one line.
 */
const skillsBlock = ({ skills }: Place) =>
  [
    '<skills_instructions>',
    "## The tower's skills",
    'Each is a SKILL.md to read and follow when its description matches the task or a prompt names it. A path it gives is from the folder it is in.',
    ...skills.map((s) => `- ${skillId(s)}: ${s.description.replace(/\s+/g, ' ')} (file: ${s.dir}/${SKILL_FILE})`),
    '</skills_instructions>',
  ].join('\n')

/** The tower's brief, the worktree line, what contributors add, and the skills: Codex reads them on every request. */
const instructionsArgs = (s: Start, place: Place) => [
  '-c',
  `developer_instructions=${toml([towerBrief(s.user), ...(s.worktree ? [worktreeLine(s.worktree)] : []), ...s.contributed.systemPrompt, skillsBlock(place)].join('\n\n'))}`,
]

/** Codex names a model's effort in its config, not by a flag. */
const modelArgs = (model: string | undefined, effort: string | undefined): string[] => [
  ...(model ? ['--model', model] : []),
  ...(effort ? ['-c', `model_reasoning_effort=${toml(effort)}`] : []),
]

/** The prompt is Codex's positional argument: after `--`, a prompt starting with `-` is not read as a flag. */
const promptArgs = (prompt: string | undefined) => (prompt ? ['--', prompt] : [])

const NO_DAEMON = '--no-daemon'

/**
 * Codex's offer of a newer release, a dialog at startup with "Update now" highlighted, never shows: a prompt typed to a
 * worker as it boots, by the tower or the phone, would confirm it and upgrade Codex, and Codex reads idle under it.
 * The user updates Codex by hand.
 */
const NO_UPDATE_CHECK = ['-c', 'check_for_update_on_startup=false']

/** What every launch passes, spawn and resume alike, after the contributors' flags. */
const startArgs = (s: Start, place: Place) => [NO_DAEMON, ...NO_UPDATE_CHECK, ...folderArgs(place.real), ...hookArgs(), ...trustArgs(), ...QUESTION_ARGS, ...instructionsArgs(s, place)]

/**
 * Codex submits a positional prompt as it boots, which also starts its conversation: a session spawned without one has
 * no conversation and raises no hook until it gets a prompt.
 */
export const codexSpawn = (s: SpawnLaunch, place: Place): HostStart =>
  hostStart(
    s,
    [...s.contributed.args, ...startArgs(s, place), ...modelArgs(s.launch.model, s.launch.effort), ...promptArgs(promptOf(s.launch.prompt, s.contributed.prompt))],
    s.contributed.env,
    s.launch.command,
  )

/** `resume <thread>` opens the conversation from the user's `CODEX_HOME`; Codex keeps the model it last ran on. */
export const codexResume = (s: ResumeLaunch, place: Place): HostStart =>
  hostStart(s, [...s.contributed.args, 'resume', ...startArgs(s, place), s.conversation, ...promptArgs(s.prompt)], s.contributed.env, s.command)

/**
 * The `tower` verb a Codex session runs under when the config's `runtimes.codex.appServer` is on (`src/codex-session.ts`):
 * the session's own app-server on a unix socket, with Codex's TUI connected to it by `--remote`, so the tower can start
 * a turn in it to give it a notice (decision `messaging-wakes`).
 */
export const APP_SERVER_VERB = 'codex'

/**
 * A Codex session's command line run behind its own app-server: `tower codex <socket> <n> <argv…>`, its argv whole,
 * the first `n` words the config's command.
 */
export const viaAppServer = (argv: string[], command: string[], tower: string, socket: string): string[] => [tower, APP_SERVER_VERB, socket, String(command.length), ...argv]

/** Whether a session ran behind its own app-server, read from its header: only such a Codex takes the tower's notice. */
export const runsAppServer = ({ runtime, argv }: Pick<SessionHeader, 'runtime' | 'argv'>): boolean =>
  runtime === 'codex' && argv[0].endsWith('/tower') && argv[1] === APP_SERVER_VERB

/** The flags that configure Codex, given to the app-server, which runs every turn: its hooks, their trust, the brief. */
const SERVER_FLAGS: ReadonlySet<string> = new Set(['-c', '--config', '--enable', '--disable'])

/**
 * A Codex command line split for its app-server and its TUI: `command`, the config's, starts both, and the rest, as
 * `codexSpawn` or `codexResume` composes it, is shared out. `server`: the app-server listening on `socket`, with every
 * flag that configures Codex. `tui`: the TUI connected to it, with every other flag, a spawn's prompt, or a resume's
 * conversation, which the composer places last before the prompt. `--no-daemon` is dropped: the app-server is the
 * session's own backend.
 */
export const appServerLaunch = ([command, args]: [string[], string[]], socket: string): { server: string[]; tui: string[] } => {
  const dash = args.indexOf('--')
  const flags = dash === -1 ? args : args.slice(0, dash)
  const prompt = dash === -1 ? [] : args.slice(dash)
  const server: string[] = []
  const own: string[] = []
  for (let i = 0; i < flags.length; i++) {
    if (SERVER_FLAGS.has(flags[i])) server.push(flags[i], flags[++i])
    else if (SERVER_FLAGS.has(flagName(flags[i]))) server.push(flags[i])
    else if (flags[i] !== NO_DAEMON) own.push(flags[i])
  }
  const listen = `unix://${socket}`
  const resume = own.indexOf('resume')
  const tui =
    resume === -1
      ? ['--remote', listen, ...own, ...prompt]
      : ['resume', '--remote', listen, ...own.slice(0, resume), ...own.slice(resume + 1, -1), own.at(-1)!, ...prompt]
  return { server: [...command, 'app-server', '--listen', listen, ...server], tui: [...command, ...tui] }
}
