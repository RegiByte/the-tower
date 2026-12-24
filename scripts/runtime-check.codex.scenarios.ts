/**
 * The scenarios `scripts/runtime-check.ts` drives on a new Codex release, as data: one per fixture recorded from real
 * Codex in `test/fixtures/codex-*.jsonl`, each driven the way its fixture was so an unchanged release replays to the
 * same statuses. What a scenario is: `runtime-check.scenario.ts`.
 *
 * Codex runs on its user's own config and account; the tower trusts each scenario's folder and the tower's hooks per
 * session, so no step answers a trust screen. A session ends as its fixture's did, `/exit` typed and sent, unless the
 * scenario is about how it is killed. Codex's sandbox asks before a command writes outside the session's folder,
 * which is how the permission scenarios raise an ask.
 */
import type { On, Scenario as AnyScenario, Step } from './runtime-check.scenario.ts'

/**
 * A launch is the config's `argv` for Codex: `autocompact` lowers the token limit that triggers a compaction, `manual`
 * routes Codex's permission checks to the user's dialog (`approvals_reviewer="user"`), which eligible sessions skip
 * for automatic review by default since 0.180.0, `reviewed` has Codex's automatic review settle its permission checks
 * with no dialog (`--approve-for-me`), `refused`
 * and `limited` run on the local provider that fails their requests (`runtime-check.codex.fakes.ts`), `queued` on the
 * same provider asking by the queued question tool, which a model told by the tower's brief not to seldom does.
 */
export type CodexLaunch = { name: string; argv: string[] }

type Scenario = AnyScenario<CodexLaunch>

/** Codex on the local provider at `{provider}`, its requests taken as `how` says. */
const onFixture = (how: string) => [
  'codex',
  '-c', `model_providers.fixture={name="fixture",base_url="http://127.0.0.1:{provider}/${how}/v1",wire_api="responses"}`,
  '-c', 'model_provider="fixture"',
]

export const LAUNCHES = {
  plain: { name: 'plain', argv: ['codex'] },
  autocompact: { name: 'autocompact', argv: ['codex', '-c', 'model_auto_compact_token_limit=8000'] },
  manual: { name: 'manual', argv: ['codex', '-c', 'approvals_reviewer="user"'] },
  reviewed: { name: 'reviewed', argv: ['codex', '--approve-for-me'] },
  queued: { name: 'queued', argv: onFixture('queued') },
  refused: { name: 'refused', argv: onFixture('refused') },
  limited: { name: 'limited', argv: onFixture('limited') },
} satisfies Record<string, CodexLaunch>

/** The model every scenario runs on: the fast one of the release the fixtures hold, at its lowest effort. */
export const MODEL = 'gpt-6.2-sol'

const EFFORT = 'low'

const ESC = '\x1b'
const ENTER = '\r'
const DOWN = '\x1b[B'
const TAB = '\t'

const DONE: On = { status: 'done' }
const IDLE: On = { status: 'idle' }
const FAILED: On = { status: 'failed' }
const ASKED: On = { event: 'PermissionRequest' }
const QUESTION: On = { event: 'PreToolUse', where: { tool_name: 'request_user_input' } }

const QUEUED: On = { event: 'PreToolUse', where: { tool_name: 'request_user_input_async' } }

const README = { 'README.md': '# lab\n\nA folder for trying things.\n' }

/** `/exit` typed, sent, and the exit waited on: how every fixture's session ended. */
const exit = (): Step[] => [
  { pause: 1500, do: { keys: '/exit' } },
  { pause: 700, do: { keys: ENTER } },
  { on: { exit: true, within: 30_000 } },
]

/**
 * A scenario of one session, named and recorded as its fixture `codex-<name>`. Its spawn waits until the session has
 * started, at its first hook or, with no prompt, its composer drawn idle.
 */
const one = (name: string, s: { launch?: CodexLaunch; prompt?: string; steps: Step[] }): Scenario => ({
  name,
  launch: s.launch ?? LAUNCHES.plain,
  seed: README,
  recordings: { [name]: { fixture: `codex-${name}` } },
  steps: [{ do: { spawn: name, effort: EFFORT, ...(s.prompt && { prompt: s.prompt }) } }, ...s.steps],
})

const LS = 'Run `ls` in the shell, then reply with one short sentence.'

/** A write outside the session's folder, which Codex's sandbox asks about. */
const OUTSIDE = (file: string) => `Create the file {root}/${file} with \`touch\`. It is outside this folder: request escalated permissions for it. Then reply with one short sentence.`

/** A write outside the session's folder after a wait, so the call still runs a while once it is approved: a submit names no `{root}`. */
const SLOW_OUTSIDE = (file: string) => `Run \`sleep 20 && touch ../${file}\` in the shell. It writes outside this folder: request escalated permissions for it. Then reply with one short sentence.`

export const SCENARIOS: Scenario[] = [
  one('basic', { prompt: LS, steps: [{ on: DONE }, ...exit()] }),
  one('boot', { steps: [{ pause: 1000, do: { atPrompt: LS } }, { on: DONE }, ...exit()] }),
  one('permission', { launch: LAUNCHES.manual, prompt: OUTSIDE('allowed.txt'), steps: [{ on: ASKED, pause: 1500, do: { keys: ENTER } }, { on: DONE }, ...exit()] }),
  one('auto-review', { launch: LAUNCHES.reviewed, prompt: OUTSIDE('reviewed.txt'), steps: [{ on: DONE }, ...exit()] }),
  one('deny', { launch: LAUNCHES.manual, prompt: OUTSIDE('denied.txt'), steps: [{ on: ASKED, pause: 1500, do: { keys: ESC } }, { on: IDLE }, ...exit()] }),
  one('interrupt', {
    launch: LAUNCHES.manual,
    prompt: 'Run `sleep 30` in the shell, then reply with one short sentence.',
    steps: [
      { on: { event: 'PreToolUse', where: { tool_name: 'Bash' } }, pause: 2500, do: { keys: ESC } },
      { on: { event: 'Interrupt' }, pause: 1500, do: { atPrompt: 'Write a 1500-word story about a lighthouse keeper. Do not use any tools.' } },
      { on: { event: 'UserPromptSubmit' }, pause: 2500, do: { keys: ESC } },
      { on: { event: 'Interrupt' }, pause: 1500, do: { atPrompt: SLOW_OUTSIDE('slow.txt') } },
      { on: ASKED, pause: 1500, do: { keys: ENTER } },
      { pause: 4000, do: { keys: ESC } },
      { on: { event: 'Interrupt' } },
      ...exit(),
    ],
  }),
  one('question', {
    prompt: 'Use your question tool to ask me one question: which colour I prefer, red or blue. Then reply with the colour I picked, in one word.',
    steps: [{ on: { event: 'PreToolUse', where: { tool_name: 'request_user_input' } }, pause: 2000, do: { keys: DOWN } }, { pause: 700, do: { keys: ENTER } }, { on: DONE }, ...exit()],
  }),
  one('compact', {
    prompt: LS,
    steps: [{ on: DONE, pause: 1000, do: { keys: '/compact' } }, { pause: 700, do: { keys: ENTER } }, { on: { event: 'PostCompact' } }, ...exit()],
  }),
  one('compact-auto', {
    launch: LAUNCHES.autocompact,
    prompt: LS,
    steps: [{ on: DONE, pause: 1000, do: { atPrompt: 'Run `cat README.md` in the shell, then reply with one short sentence.' } }, { on: { event: 'PostCompact' } }, { on: DONE }, ...exit()],
  }),
  one('ask-permission', {
    launch: LAUNCHES.manual,
    prompt: OUTSIDE('allowed.txt'),
    steps: [
      { on: ASKED, pause: 1500, do: { answer: { t: 'deny', reason: 'not now' }, refused: 'not_offered' } },
      { pause: 500, do: { answer: { t: 'allow' } } },
      { on: DONE, pause: 1000, do: { atPrompt: 'Now create denied.txt beside allowed.txt the same way, with escalated permissions. Then reply with one short sentence.' } },
      { on: ASKED, pause: 1500, do: { answer: { t: 'deny' } } },
      { on: IDLE },
      ...exit(),
    ],
  }),
  one('ask-questions', {
    prompt: 'Use your question tool once with two questions: which colour I prefer (red or blue), then which size (small or large). Then reply with my answers in one short sentence.',
    steps: [
      { on: QUESTION, pause: 2500, do: { keys: TAB } },
      { pause: 900, do: { keys: 'Hi' } },
      { pause: 900, do: { answer: { t: 'pick', answers: [{ labels: ['Purple'] }, { labels: ['Large'] }] }, refused: 'no_option' } },
      { pause: 500, do: { answer: { t: 'pick', answers: [{ labels: ['Blue'] }, { labels: ['Large'] }] } } },
      { on: DONE, pause: 1000, do: { atPrompt: 'Use your question tool once more, with one question: which colour I prefer (red or blue). Then reply with my answer in one word.' } },
      { on: QUESTION, pause: 2500, do: { answer: { t: 'pick', answers: [{ labels: [], other: 'Teal' }] } } },
      { on: DONE },
      ...exit(),
    ],
  }),
  one('queued', {
    launch: LAUNCHES.queued,
    prompt: 'Ask two questions, and wait for both answers.',
    steps: [
      { on: QUEUED, pause: 4000, do: { answer: { t: 'pick', answers: [{ labels: ['Purple'] }] }, refused: 'no_option' } },
      { pause: 500, do: { answer: { t: 'pick', answers: [{ labels: ['Blue'] }] } } },
      { on: { event: 'UserPromptSubmit', where: { prompt: /send_user_message_question_reply/ } }, pause: 1500, do: { answer: { t: 'pick', answers: [{ labels: [], other: 'Medium' }] } } },
      { on: DONE, pause: 1000, do: { atPrompt: 'Ask one, and end your turn.' } },
      { on: QUEUED },
      { on: DONE },
      ...exit(),
    ],
  }),
  one('no-reply', { prompt: 'Testing a note. Do nothing, and reply with nothing at all.', steps: [{ on: DONE }, ...exit()] }),
  one('failed', {
    launch: LAUNCHES.refused,
    prompt: LS,
    steps: [
      { on: FAILED, pause: 1000, do: { atPrompt: 'Try once more.' } },
      { on: DONE, pause: 1000, do: { keys: '/compact' } },
      { pause: 700, do: { keys: ENTER } },
      { on: FAILED },
      ...exit(),
    ],
  }),
  one('retried', { launch: LAUNCHES.limited, prompt: LS, steps: [{ on: DONE }, ...exit()] }),
  one('sent-home', { prompt: LS, steps: [{ on: DONE, pause: 1000, do: { kill: true } }] }),
]

/** What Codex raises that no scenario records yet, and why. */
export const UNRECORDED: Record<string, string> = {
  SubagentStart: 'the model spawns no subagent in the default mode',
  SubagentStop: 'the model spawns no subagent in the default mode',
}
