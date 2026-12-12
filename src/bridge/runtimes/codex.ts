/**
 * Codex's sessions as the folds read them: its hook events, each posted as Codex wrote it on the hook's stdin, and the
 * models the tower logged as the session started. Codex's field names stay here.
 *
 * Codex raises no hook before its first prompt: a session spawned without one is read as at its prompt from its
 * screen, once its composer is drawn. A tool's permission (`PermissionRequest`) names no call, and its input carries a
 * `description` its call's doesn't: it is about the call in flight with its tool and the rest of its input, any of
 * which Codex's sandbox may ask about as it runs. A question is the question tool's call itself, its dialog up until
 * the call ends.
 * A model request is a step of the turn only when it samples: a compaction's request is the compaction's.
 * Codex raises no hook as a turn or a `/compact` fails. Each failed attempt raises a `PostModelRequest` that doesn't
 * say whether Codex tries again; its terminal says it gave up, once, after the last one (`FAILED`).
 */
import type { LogEvent, ModEvent, SessionHeader } from '../../shared/model.ts'
import { screenText } from '../blocked.ts'
import { askOption, listsQuestions, permissionAsk, type AskCall } from '../asks.ts'
import { codexAsks } from './codex-asks.ts'
import { RESUMES, towerFactOf, type Happening, type Normalizer, type RuntimeModel, type RuntimeReader, type ToolFormat } from '../events.ts'
import type { Tokens } from '../facts.ts'
import { identityOf } from '../status.ts'

/** The fact the tower logs the models a Codex reported in, before its session starts (`src/codex.ts`). */
const MODELS = 'tower.codex.models'

/** The question tool, raised as a tool call whose dialog shows until the call ends. */
const QUESTION_TOOL = 'request_user_input'

/** What Codex's empty composer shows, as `screenText` reads it: drawn once it boots, and again whenever the composer empties. */
const COMPOSER = 'AskCodextodoanything'

/**
 * What Codex's terminal writes as its work fails, by the program status protocol (OSC 7501, `ESC ] 7501 ;
 * state=<state>:app=codex ST`). It is read within one output event: an escape the terminal's reads cut in two is missed,
 * and the session reads as working until its next event.
 */
export const FAILED = '\x1b]7501;state=error:app=codex'

type Usage = { input_tokens: number; cached_input_tokens: number; cache_write_input_tokens: number; output_tokens: number }

/** Codex counts the cached part of a request's input inside its input; the tower counts them apart. */
const tokensOf = (u: Usage): Tokens => ({ input: u.input_tokens - u.cached_input_tokens, output: u.output_tokens, cacheRead: u.cached_input_tokens, cacheWrite: u.cache_write_input_tokens })

/**
 * What a permission asks about, as the call it holds would end with it: its tool and its input without the
 * `description` Codex adds to the request. Its call's end answers it.
 */
const calledOf = (input: unknown): Record<string, unknown> => {
  const { description: _, ...called } = input as Record<string, unknown>
  return called
}

const requestOf = (tool: unknown, input: unknown): string => identityOf(String(tool), calledOf(input))

/** What one hook line means: none, one or several events. */
const happeningsOf = (hook: ModEvent): Happening[] => {
  switch (hook.hook_event_name) {
    case MODELS:
      return [{ t: 'runtime.models', models: hook.models as RuntimeModel[] }]
    case RESUMES:
      return [towerFactOf(hook)!, { t: 'conversation.entered', id: String(hook.conversation), resumed: true }]
    case 'SessionStart':
      return hook.source === 'compact' ? [{ t: 'heard' }] : [{ t: 'ready' }, { t: 'conversation.entered', id: String(hook.session_id), resumed: hook.source === 'resume' }]
    case 'UserPromptSubmit':
      return [{ t: 'prompt', origin: 'composer', text: String(hook.prompt) }, { t: 'prompt.accepted' }, { t: 'turn.started' }]
    case 'PostModelRequest':
      if (hook.status === 'failed') return [{ t: 'turn.error', error: String(hook.error) }]
      return hook.kind === 'sampling' ? [{ t: 'turn.step', model: String(hook.model), tokens: tokensOf(hook.token_usage as Usage) }] : [{ t: 'heard' }]
    case 'PreToolUse': {
      const call = { t: 'tool.call', id: String(hook.tool_use_id), tool: String(hook.tool_name), input: hook.tool_input as Record<string, unknown> } as const
      return hook.tool_name === QUESTION_TOOL
        ? [call, { t: 'tool.started' }, { t: 'permission.requested', kind: 'question', call: String(hook.tool_use_id) }]
        : [{ ...call, askable: true }, { t: 'tool.started' }]
    }
    case 'PermissionRequest':
      return [{ t: 'permission.requested', kind: 'permission', request: requestOf(hook.tool_name, hook.tool_input), asked: { tool: String(hook.tool_name), input: calledOf(hook.tool_input) } }]
    case 'PostToolUse':
      return [
        { t: 'tool.done', id: String(hook.tool_use_id) },
        { t: 'tool.result', id: String(hook.tool_use_id) },
        { t: 'permission.answered', reply: 'ran', request: requestOf(hook.tool_name, hook.tool_input) },
      ]
    case 'Stop':
      return [{ t: 'turn.ended', reason: 'ok', ...(hook.last_assistant_message ? { answer: String(hook.last_assistant_message) } : {}) }, { t: 'turn.stopped', wakes: false }]
    case 'Interrupt':
      return [{ t: 'turn.ended', reason: 'aborted' }]
    case 'PreCompact':
      return [{ t: 'compaction.started', trigger: hook.trigger === 'manual' ? 'manual' : 'auto' }]
    case 'PostCompact':
      return [{ t: 'compaction.ended' }]
    default:
      return [towerFactOf(hook) ?? { t: 'heard' }]
  }
}

/** What output says that no hook does: the composer drawn, which counts only while the session boots, and a turn that failed. */
const outputOf = (output: string): Happening[] => [
  ...(screenText(output).includes(COMPOSER) ? [{ t: 'composer.drawn' } as const] : []),
  ...(output.includes(FAILED) ? [{ t: 'turn.ended', reason: 'error' } as const] : []),
]

export const normalizeCodex = (_header: SessionHeader): Normalizer => (event: LogEvent) => {
  if (event[1] === 'h') return happeningsOf(event[2]).map((happening) => [event[0], 'e', happening])
  if (event[1] === 'o') return [event, ...outputOf(event[2]).map((happening): [number, 'e', Happening] => [event[0], 'e', happening])]
  return [event]
}

/** The fields of a tool's input that say in a line what a call does, the first one present winning. */
const LINE_FIELDS: Record<string, string[]> = {
  Bash: ['command'],
  apply_patch: ['command'],
  [QUESTION_TOOL]: [],
}

const LINE_CHARS = 160

const LABEL_CHARS = 280

const clipped = (text: string, chars: number) => (text.length > chars ? `${text.slice(0, chars - 1)}…` : text)

/** The telling argument of a call: its tool's line field, else its first string. */
const argOf = (tool: string, input: Record<string, unknown>): string | undefined => {
  const field = (LINE_FIELDS[tool] ?? []).find((f) => typeof input[f] === 'string' && input[f]) ?? Object.keys(input).find((f) => typeof input[f] === 'string' && input[f])
  return field === undefined ? undefined : String(input[field])
}

/** A question call in one line: its questions, each led by its header. */
const questionsLine = (input: Record<string, unknown>) =>
  (input.questions as CodexQuestion[]).map((q) => `${q.header ? `${q.header}: ` : ''}${q.question}`).join(' · ')

/** Codex's tool calls in words: a path under the session's folder relative to it, under either spelling of it. */
export const codexTools = ({ cwd }: SessionHeader): ToolFormat => {
  const roots = [`${cwd}/`, `/private${cwd}/`]
  const relative = (line: string) => roots.reduce((text, root) => text.replaceAll(root, ''), line)
  return {
    line: (tool, input) => clipped(tool === QUESTION_TOOL && listsQuestions(input) ? questionsLine(input) : relative((argOf(tool, input) ?? '').split('\n')[0]), LINE_CHARS),
    label: (tool, input) => {
      const arg = argOf(tool, input)
      return arg === undefined ? tool : clipped(`${tool} ${arg}`, LABEL_CHARS)
    },
  }
}

/** A question of Codex's question tool's input: Codex adds "None of the above" to every one, with a note. */
type CodexQuestion = { id: string; header?: string; question: string; options: { label: string; description?: string }[] }

const TOUCHES = [['command', 'command']] as const

/** A Codex tool call as the ask about it. */
export const codexAskCall = (tool: string, input: Record<string, unknown>): AskCall | undefined =>
  tool !== QUESTION_TOOL
    ? permissionAsk(tool, input, TOUCHES)
    : !listsQuestions(input)
      ? undefined
      : {
        t: 'question',
        questions: (input.questions as CodexQuestion[]).map((q) => ({
          ...(q.header && { header: q.header }),
          text: q.question,
          options: q.options.map(askOption),
          many: false,
          typed: true,
        })),
      }

export const codex: RuntimeReader = { normalizer: normalizeCodex, tools: codexTools, askCall: codexAskCall, asks: codexAsks }
