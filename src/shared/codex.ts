/**
 * The Codex releases the tower is tested on, and the surfaces of Codex's it reads. Codex's hook events, its hook trust
 * hash and its `-c` overrides change between releases, so a session outside the range is flagged
 * (`card.runtimeUntested`, `board.runtimes.codex.untested`).
 */
import type { TestedRange } from './claude.ts'
import type { SessionHeader } from './model.ts'

/** The releases recorded with every surface below checked, both included: 0.174.0 is the one the fixtures hold. */
export const CODEX_TESTED: TestedRange = { lowest: '0.174.0', highest: '0.180.0' }

/** What a renderer prints for Codex's runtime instead of naming it. */
export const CODEX_LABEL = 'Codex'

/** What the tower reads of Codex's, each where it is read: what to check again before the range moves. */
export const CODEX_SURFACES: { surface: string; read: string }[] = [
  { surface: 'hook events and their payload fields (SessionStart … SessionEnd)', read: 'src/bridge/runtimes/codex.ts' },
  { surface: 'the hook trust hash (hooks/src/engine/discovery.rs hook_hash) and its key /<session-flags>/config.toml:<event>:0:0', read: 'src/shared/launch-codex.ts' },
  { surface: 'the -c keys hooks.<Event>, hooks.state, projects, developer_instructions, model_reasoning_effort, suppress_unstable_features_warning', read: 'src/shared/launch-codex.ts' },
  { surface: 'the flags --no-daemon, --model, --enable default_mode_request_user_input and the resume subcommand', read: 'src/shared/launch-codex.ts' },
  { surface: 'the question tools request_user_input, which waits and is found by tool search, and request_user_input_async, which the brief tells workers not to ask with', read: 'src/shared/launch-codex.ts' },
  { surface: '`codex debug models` and its fields slug, visibility, supported_reasoning_levels, context_window', read: 'src/codex.ts' },
  { surface: 'the screens drawn before the first prompt: the composer, sign-in, hook review', read: 'src/bridge/runtimes/codex.ts' },
  { surface: 'the program status escape written to the terminal as a turn or a /compact fails, after its last attempt (OSC 7501, state=error:app=codex)', read: 'src/bridge/runtimes/codex.ts' },
  { surface: 'the same escape as a dialog shows (state=blocked, its kind=permission or kind=question) and closes (any other state), one dialog at a time, its hook first, no blocked state for automatic review or queued questions', read: 'src/bridge/runtimes/codex.ts' },
  { surface: 'the queued question tool request_user_input_async: its questions (title, options), the reply it submits as a prompt (send_user_message_question_reply, questionItemId), dropping those left as a turn ends', read: 'src/bridge/runtimes/codex.ts' },
  { surface: 'a queued question as drawn, closed and open, and its keys (Shift+Left, Shift+Right)', read: 'src/bridge/runtimes/codex-asks.ts' },
  { surface: 'the default approvals reviewer: automatic review for eligible workspace-write sessions since 0.180.0, which draws no permission dialog, and approvals_reviewer="user", which the permission scenarios launch with', read: 'scripts/runtime-check.codex.scenarios.ts' },
  { surface: 'the permission dialog and the question dialog (its notes, "None of the above") as drawn, and the keys each takes', read: 'src/bridge/runtimes/codex-asks.ts' },
]

/**
 * The `tower` verb a Codex session runs under when the config's `runtimes.codex.appServer` is on (`src/codex-session.ts`):
 * the session's own app-server on a unix socket, with Codex's TUI connected to it by `--remote`, so the tower can start
 * a turn in it to give it a notice (decision `messaging-wakes`).
 */
export const APP_SERVER_VERB = 'codex'

/** Whether a session ran behind its own app-server, read from its header: only such a Codex takes the tower's notice. */
export const runsAppServer = ({ runtime, argv }: Pick<SessionHeader, 'runtime' | 'argv'>): boolean =>
  runtime === 'codex' && argv[0].endsWith('/tower') && argv[1] === APP_SERVER_VERB

/** The program a session ran: the config's command's, behind the wrapper of a Codex that runs its own app-server. */
export const programOf = (header: Pick<SessionHeader, 'runtime' | 'argv'>): string => header.argv[runsAppServer(header) ? 4 : 0]
