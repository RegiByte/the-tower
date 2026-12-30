/**
 * Claude Code's sessions as the folds read them: its classic hooks (posted by curl) and its mod's events, each read
 * here into what it means. Every other reader of a log works on what this gives, so Claude's field names stay here.
 */
import type { ClaudeHookInput, LogEvent, ModEvent, SessionHeader } from '../../shared/model.ts'
import { askOption, listsQuestions, permissionAsk, withWrites, type AskCall, type WritesFields } from '../asks.ts'
import { claudeAsks } from './claude-asks.ts'
import { readClaudeComposer } from './claude-composer.ts'
import { towerFactOf, type AskKind, type Happening, type Normalizer, type RuntimeReader, type ToolFormat } from '../events.ts'
import type { RateLimit, Tokens } from '../facts.ts'
import { sliceWhole } from '../../shared/format.ts'

type Hook = ClaudeHookInput | ModEvent

/** The fields of a tool's input that say in a line what a call does, the first one present winning. */
const LINE_FIELDS: Record<string, string[]> = {
  Bash: ['description', 'command'],
  Read: ['file_path'],
  Write: ['file_path'],
  Edit: ['file_path'],
  NotebookEdit: ['notebook_path'],
  Grep: ['pattern'],
  Glob: ['pattern'],
  Skill: ['skill'],
  Agent: ['description'],
  Task: ['description'],
  ToolSearch: ['query'],
  WebFetch: ['url'],
  WebSearch: ['query'],
  SendMessage: ['summary', 'to'],
}

/** The fields that say a described call's own argument, beside the description its line gives. */
const ARG_FIELDS: Record<string, string[]> = { Bash: ['command'], Agent: ['subagent_type'], Task: ['subagent_type'] }

/** What a `tool.call` carries besides the tool's input. */
const CALL_FIELDS = new Set(['tool', 'tool_use_id', 'hook_event_name', 'agentId'])

/** A tool call's input as Claude gave it. */
const inputOf = (call: Hook): Record<string, unknown> => Object.fromEntries(Object.entries(call).filter(([k]) => !CALL_FIELDS.has(k)))

const LINE_CHARS = 160

const clipped = (line: string) => (line.length > LINE_CHARS ? `${sliceWhole(line, LINE_CHARS - 1)}…` : line)

/** One question of a worker's `AskUserQuestion`, as Claude logs it. */
type DialogQuestion = { question: string; header?: string }

/**
 * A question dialog in one line: each question, led by its header, and the label chosen, with the user's note
 * when they gave one. Claude logs the answers only in `PostToolUse`'s input, so a dialog not answered says so. It is
 * never clipped: a dialog is at most four questions, and `tower agent` has nothing to open a clipped decision with.
 */
const dialogLine = (input: Record<string, unknown>): string => {
  const questions = input.questions as DialogQuestion[]
  const answers = input.answers as Record<string, string> | undefined
  const annotations = (input.annotations ?? {}) as Record<string, { notes?: string }>
  const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()
  return questions
    .map(({ question, header }) => {
      const answer = answers?.[question]
      const note = annotations[question]?.notes
      return `${header ? `${header}: ` : ''}${oneLine(question)} → ${answer === undefined ? 'unanswered' : `${oneLine(answer)}${note ? ` (${oneLine(note)})` : ''}`}`
    })
    .join(' · ')
}

/** A tool's telling field: its tool's line field, else its first string. */
const tellingOf = (tool: string, input: Record<string, unknown>) =>
  (LINE_FIELDS[tool] ?? []).find((f) => typeof input[f] === 'string' && input[f]) ?? Object.keys(input).find((f) => typeof input[f] === 'string' && input[f])

/** A tool's input in one line: its telling field's first line, a path under the session's folder relative to it. */
const lineOf = (tool: string, input: Record<string, unknown>, cwd: string): string => {
  if (tool === 'AskUserQuestion' && Array.isArray(input.questions)) return dialogLine(input)
  const field = tellingOf(tool, input)
  const value = field ? String(input[field]).split('\n')[0] : ''
  const line = value.startsWith(`${cwd}/`) ? value.slice(cwd.length + 1) : value
  return clipped(line)
}

/** A card says a little more of the current call than a brief's line does. */
const LABEL_CHARS = 280

const TOOL_ARG_KEYS = ['command', 'file_path', 'pattern', 'url', 'description', 'prompt']

/** The tool and its first telling argument (`command` for Bash), a heredoc's whole script included. */
const labelOf = (tool: string, input: Record<string, unknown>): string => {
  const arg = TOOL_ARG_KEYS.map((key) => input[key]).find((value) => typeof value === 'string') as string | undefined
  if (!arg) return tool
  const label = `${tool} ${arg}`
  return label.length > LABEL_CHARS ? `${sliceWhole(label, LABEL_CHARS - 1)}…` : label
}

type Usage = { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number }

const tokensOf = (u: Usage): Tokens => ({
  input: u.input_tokens ?? 0, output: u.output_tokens ?? 0, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0,
})

/**
 * Claude's `Stop` lists the background tasks (subagents, shells, monitors) still running and the session's crons
 * (`/loop`, `ScheduleWakeup`, `CronCreate`): each can wake the main loop into a new turn, which ends in its own `Stop`.
 */
const wakes = (hook: Hook): boolean => {
  const tasks = hook.background_tasks as { status: string }[]
  const crons = hook.session_crons as unknown[]
  return tasks.some((task) => task.status === 'running') || crons.length > 0
}

type SpawnResult = { model?: string; agentId?: string; deny?: string }

/**
 * Classic hooks carry the subagent whose loop raised them as `agent_id` (a compaction's since Claude 2.1.323), the
 * mod's events as `agentId`; no event carries both.
 */
const agentOf = (hook: Hook) => (hook.agent_id ?? hook.agentId) as string | undefined

const withAgent = (hook: Hook) => {
  const agent = agentOf(hook)
  return agent === undefined ? {} : { agent }
}

/** The asks Claude raises as a tool's permission request that ask something else than a permission. */
const ASK_KINDS: Record<string, AskKind> = { AskUserQuestion: 'question', ExitPlanMode: 'plan' }

/**
 * What one hook line means. A call that ran ends in the mod's `tower.tool.ran`, with the input it ran with when that
 * differs from its call's. A log the mod wrote before it heard `tool.run` ends the call in Claude's classic
 * `PostToolUse`, that input always in it, after a classic `PreToolUse` saying the call started. A compaction starts with the classic `PreCompact`, and outside a Team or Enterprise
 * organization also with the mod's `session.compact`: both carry the trigger, a trigger other than `manual` read as an
 * automatic one. It ends with `SessionStart` and `source: compact`, under the conversation it compacted.
 */
const happeningOf = (hook: Hook): Happening => {
  const agent = withAgent(hook)
  switch (hook.hook_event_name) {
    case 'SessionStart':
      return hook.source === 'compact'
        ? { t: 'compaction.ended', ...agent, conversation: String(hook.session_id) }
        : { t: 'conversation.entered', ...agent, id: String(hook.session_id), resumed: hook.source === 'resume' }
    case 'PreCompact':
    case 'session.compact':
      return { t: 'compaction.started', ...agent, trigger: hook.trigger === 'manual' ? 'manual' : 'auto' }
    case 'UserPromptSubmit':
      return { t: 'prompt.accepted', ...agent, ...(typeof hook.prompt === 'string' && { text: hook.prompt }) }
    case 'prompt.submit':
      return { t: 'prompt', origin: (hook.origin as { kind: string }).kind, text: String(hook.text) }
    case 'command.run': {
      const origin = (hook.origin as { kind?: string } | undefined)?.kind
      return { t: 'command', ...(origin !== undefined && { origin }) }
    }
    case 'turn.start':
      return { t: 'turn.started', ...agent, ...(typeof hook.text === 'string' && { text: hook.text }) }
    case 'turn.step': {
      const { answer, usage, stopReason } = hook.result as { answer?: string; usage?: Usage; stopReason?: string | null }
      return {
        t: 'turn.step', ...agent, model: String(hook.model),
        ...(hook.effort !== undefined && { effort: hook.effort as string }),
        ...(answer !== undefined && { answer }),
        ...(typeof stopReason === 'string' && { stopReason }),
        ...(usage && { tokens: tokensOf(usage) }),
      }
    }
    case 'turn.complete':
      return { t: 'turn.ended', ...agent, reason: String(hook.reason), ...(hook.answer ? { answer: String(hook.answer) } : {}), ...(hook.reason === 'aborted' && { by: 'user' as const }) }
    case 'Stop':
      return { t: 'turn.stopped', ...agent, wakes: wakes(hook) }
    case 'tool.call':
      return { t: 'tool.call', ...agent, id: String(hook.tool_use_id), tool: String(hook.tool), input: inputOf(hook) }
    case 'PreToolUse':
      return { t: 'tool.started', ...agent }
    case 'tool.check':
      return { t: 'tool.checked', id: String(hook.tool_use_id), result: hook.result as Record<string, unknown> }
    case 'tower.tool.result':
      return { t: 'tool.result', ...agent, id: String(hook.tool_use_id), deny: hook.deny, isError: hook.isError }
    case 'tower.tool.ran':
      return { t: 'tool.done', ...agent, id: String(hook.tool_use_id), ...(hook.input !== undefined && { input: hook.input as Record<string, unknown> }), ms: hook.ms as number }
    case 'PostToolUse':
      return { t: 'tool.done', ...agent, id: String(hook.tool_use_id), input: hook.tool_input as Record<string, unknown>, ms: hook.duration_ms as number | undefined }
    case 'PostToolUseFailure':
      return { t: 'tool.failed', ...agent, id: String(hook.tool_use_id), ms: hook.duration_ms as number | undefined, error: String(hook.error) }
    case 'tower.tool.abandoned':
      return { t: 'tool.abandoned', ...agent, id: String(hook.tool_use_id) }
    case 'PermissionRequest':
      return { t: 'permission.requested', ...agent, kind: ASK_KINDS[String(hook.tool_name)] ?? 'permission', asked: { tool: String(hook.tool_name), input: hook.tool_input as Record<string, unknown> } }
    case 'Notification':
      return { t: 'notified', ...agent, kind: hook.notification_type === 'permission_prompt' ? 'permission' : String(hook.notification_type) }
    case 'session.measure': {
      const context = (hook.context as { percent?: number } | undefined)?.percent
      const cost = hook.cost as { usd: number } | undefined
      return { t: 'measured', ...(context !== undefined && { context }), ...(cost && { cost }), rateLimits: hook.rateLimits as RateLimit[] }
    }
    case 'agent.spawn': {
      const result = hook.result as SpawnResult | undefined
      const resumes = (hook.resume as { agentId: string } | undefined)?.agentId
      return {
        t: 'agent.spawned', call: String(hook.tool_use_id), type: String(hook.subagentType), description: String(hook.description),
        background: hook.background === true,
        ...(hook.parentAgentId !== undefined && { parent: hook.parentAgentId as string }),
        ...(result?.agentId !== undefined && { id: result.agentId }),
        ...(result?.model !== undefined && { model: result.model }),
        ...(result?.deny !== undefined && { deny: result.deny }),
        ...(resumes !== undefined && { resumes }),
      }
    }
    case 'tower.claude':
      return { t: 'runtime.release', version: String(hook.version) }
    case 'session.send':
      return { t: 'claude.sent', ...agent, to: String(hook.to), text: String(hook.text) }
    case 'session.receive':
      return { t: 'claude.received', text: String(hook.text) }
    default:
      return towerFactOf(hook) ?? { t: 'heard' }
  }
}

/**
 * A conversation's start is also Claude at its prompt: a compaction's ends inside the turn it ran in, or idle as it was.
 * The mod posts `session.start`, then `tower.claude`, as the session starts, and `prompt.submit` before each prompt;
 * Claude's classic `UserPromptSubmit` comes after them, so one with none of the three before it says the mod didn't
 * load (Claude refuses a hooks module it can't read whole, as one naming an event its release lacks). Any of the three
 * says it started, so a built-in mod keeping one of them from the tower's flags no worker.
 */
const happeningsOf = (hook: Hook): Happening[] => {
  switch (hook.hook_event_name) {
    case 'SessionStart':
      return hook.source !== 'compact' ? [{ t: 'ready', ...withAgent(hook) }, happeningOf(hook)] : [happeningOf(hook)]
    case 'session.start':
      return [{ t: 'plugin.started' }]
    case 'tower.claude':
    case 'prompt.submit':
      return [happeningOf(hook), { t: 'plugin.started' }]
    case 'UserPromptSubmit':
      return [happeningOf(hook), { t: 'plugin.expected' }]
    default:
      return [happeningOf(hook)]
  }
}

const normalizeClaude = (_header: SessionHeader): Normalizer => (event: LogEvent) =>
  event[1] === 'h' ? happeningsOf(event[2]).map((happening) => [event[0], 'e', happening]) : [event]

/** A described call's own argument in one line (`ToolFormat.arg`). */
const argFieldOf = (tool: string, input: Record<string, unknown>) =>
  typeof input.description !== 'string' || !input.description || !ARG_FIELDS[tool] ? undefined : ARG_FIELDS[tool].find((f) => typeof input[f] === 'string' && input[f])

const argOf = (tool: string, input: Record<string, unknown>, cwd: string): string | undefined => {
  const field = argFieldOf(tool, input)
  return field === undefined ? undefined : lineOf(tool, { [field]: input[field] }, cwd)
}

/** Whether the field a call's command is worded from (`ToolFormat.clipped`) runs past its first line or the line's length. */
const clippedOf = (tool: string, input: Record<string, unknown>) => {
  if (tool === 'AskUserQuestion' && Array.isArray(input.questions)) return false
  const field = argFieldOf(tool, input) ?? tellingOf(tool, input)
  const value = field ? String(input[field]) : ''
  return value.includes('\n') || value.length > LINE_CHARS
}

/** Claude's tool calls in words: a path in a line relative to the session's folder. */
export const claudeTools = ({ cwd }: SessionHeader): ToolFormat => ({ line: (tool, input) => lineOf(tool, input, cwd), label: labelOf, arg: (tool, input) => argOf(tool, input, cwd), clipped: clippedOf })

/** A question of `AskUserQuestion`'s input. */
type ClaudeQuestion = { question: string; header?: string; multiSelect?: boolean; options: { label: string; description?: string }[] }

/** The input fields of Claude's tools that say what a permission touches. */
const TOUCHES = [['command', 'command'], ['file_path', 'path'], ['notebook_path', 'path'], ['path', 'path'], ['url', 'url'], ['pattern', 'pattern']] as const

/** The input fields of Claude's tools that edit or write a file. */
const WRITES: Record<string, WritesFields> = {
  Edit: { path: 'file_path', old: 'old_string', new: 'new_string' },
  Write: { path: 'file_path', text: 'content' },
}

/** A Claude tool call as the ask about it. Each question offers an answer of one's own: Claude draws one under every question. */
export const claudeAskCall = (tool: string, input: Record<string, unknown>): AskCall | undefined => {
  const kind = ASK_KINDS[tool] ?? 'permission'
  if (kind === 'plan') return typeof input.plan === 'string' ? { t: 'plan', plan: input.plan } : undefined
  if (kind === 'permission') return withWrites(permissionAsk(tool, input, TOUCHES), input, WRITES[tool])
  if (!listsQuestions(input)) return undefined
  return {
    t: 'question',
    questions: (input.questions as ClaudeQuestion[]).map((q) => ({
      ...(q.header && { header: q.header }),
      text: q.question,
      options: q.options.map(askOption),
      many: q.multiSelect === true,
      typed: true,
    })),
  }
}

/** Esc stops a running turn, the composer's text kept; Ctrl+C does too, but on an empty composer it arms the exit. */
const claudeInterrupt = { presses: ['\x1b'], gapMs: 0 }

/**
 * A prompt submitted while a turn runs waits in Claude's queue ("Queued · ctrl+x ctrl+s to send now") until the turn's
 * next step: Claude moves a running foreground command to the background to reach one, and an Esc that stops the turn
 * starts the next on the queued prompt (recorded on 2.1.349).
 */
const claudeMidTurn = 'queue'

export const claude: RuntimeReader = { normalizer: normalizeClaude, tools: claudeTools, askCall: claudeAskCall, asks: claudeAsks, composer: readClaudeComposer, interrupt: claudeInterrupt, midTurn: claudeMidTurn }
