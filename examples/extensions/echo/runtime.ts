/**
 * The echo runtime's module: how its sessions' logs read, and how the tower starts one. Pure: it imports the library
 * and nothing else, and does no I/O. Its lines are those `agent.mjs` posts; the tower's own facts (`tower.*`) pass
 * through `towerFactOf`.
 */
import {
  HANDBOOK_LINE, KEPT_LINE, opening, promptOf, RESUMES, SHOWING_LINE, STOPPING_LINE, towerFactOf, WHOAMI_LINE,
  type Happening, type LogEvent, type ModEvent, type Normalizer, type ResumeLaunch, type RuntimeModule, type SpawnLaunch,
} from '/lib/runtime.js'

/** The one model echo runs. */
const MODEL = 'echo'

/** What one of the agent's lines means. */
const happeningsOf = (line: ModEvent): Happening[] => {
  switch (line.hook_event_name) {
    case 'echo.started': {
      const started: Happening[] = [{ t: 'runtime.release', version: String(line.version) }]
      const entered: Happening[] = line.resumed ? [] : [{ t: 'conversation.entered', id: String(line.conversation), resumed: false }]
      return [...started, ...entered, { t: 'ready' }]
    }
    case RESUMES:
      return [towerFactOf(line)!, { t: 'conversation.entered', id: String(line.conversation), resumed: true }]
    case 'echo.prompt':
      return [{ t: 'prompt', origin: 'composer', text: String(line.text) }, { t: 'prompt.accepted' }, { t: 'turn.started' }]
    case 'echo.tool':
      return [{ t: 'tool.call', id: String(line.id), tool: String(line.tool), input: line.input as Record<string, unknown> }, { t: 'tool.started' }]
    case 'echo.tool.done':
      return [{ t: 'tool.result', id: String(line.id) }, { t: 'tool.done', id: String(line.id) }]
    case 'echo.answer': {
      // `said` after the calls: the answer reads after the tools that made it; `turn.step` names the model it ran on.
      const answer = String(line.text)
      return [{ t: 'said', text: answer }, { t: 'turn.step', model: MODEL }, { t: 'turn.ended', reason: 'ok', answer }, { t: 'turn.stopped', wakes: false }]
    }
    default:
      return [towerFactOf(line) ?? { t: 'heard' }]
  }
}

const normalizer = (): Normalizer => (event: LogEvent) =>
  event[1] === 'h' ? happeningsOf(event[2]).map((happening) => [event[0], 'e', happening]) : [event]

/** What every echo worker is told: the agent only counts its lines, a real one would put them in its system prompt. */
const briefOf = (s: SpawnLaunch | ResumeLaunch) =>
  [opening(s.user, 'echo'), WHOAMI_LINE, SHOWING_LINE, STOPPING_LINE, KEPT_LINE, HANDBOOK_LINE, ...s.contributed.systemPrompt].join('\n')

const startArgs = (s: SpawnLaunch | ResumeLaunch) => [...s.contributed.args, '--name', s.name, '--brief', briefOf(s)]

const prompted = (prompt: string | undefined) => (prompt ? [prompt] : [])

export default {
  reader: {
    normalizer,
    // A call in words: `line` its argument, beside the tool's name in a brief; `label` both, on a card.
    tools: () => ({
      line: (_tool, input) => String(input.text),
      label: (tool, input) => `${tool} ${String(input.text)}`,
    }),
    askCall: () => undefined,
  },
  spawn: (s) => ({ args: [...startArgs(s), ...prompted(promptOf(s.launch.prompt, s.contributed.prompt))], env: s.contributed.env }),
  resume: (s) => ({ args: [...startArgs(s), '--resume', s.conversation, ...prompted(s.prompt)], env: s.contributed.env }),
} satisfies RuntimeModule
