/**
 * The local model provider Codex's failure and queued question scenarios run on, so a turn fails, is tried again, or
 * asks by the tool the tower's brief sends workers away from, on cue and at no cost:
 * OpenAI's Responses API, listening on a port the system picks in the runner's own process, so it stops with it.
 *
 * The first part of a request's path says how its thread's requests are taken: `refused` refuses every other one, the
 * first included, with an error Codex doesn't try again (400); `limited` refuses the first two with one it does (429,
 * retry after 1 s); `queued` asks by the queued question tool what the prompt says (`queuedTurn`). Any other is answered
 * in a few words.
 */
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import type { Services } from './runtime-check.scenario.ts'

type Refusal = { status: number; message: string; type: string; headers?: Record<string, string> }

/** Why a path refuses the `n`th request of a thread, counted from 0, or `undefined` when it answers it. */
const REFUSALS: Record<string, (n: number) => Refusal | undefined> = {
  refused: (n) => (n % 2 === 0 ? { status: 400, message: 'The fixture model refuses this request.', type: 'invalid_request_error' } : undefined),
  limited: (n) => (n < 2 ? { status: 429, message: 'The fixture model is rate limited.', type: 'rate_limit_exceeded', headers: { 'retry-after': '1' } } : undefined),
}

/** What a model answers a request with: words, or a call of one of its tools. */
type Output = { text: string } | { namespace: string; name: string; args: object }

const itemOf = (output: Output, id: string) =>
  'text' in output
    ? { type: 'message', role: 'assistant', id: `msg_${id}`, content: [{ type: 'output_text', text: output.text }] }
    : { type: 'function_call', id: `fc_${id}`, call_id: `call_${id}`, namespace: output.namespace, name: output.name, arguments: JSON.stringify(output.args) }

type InputItem = { type: string; role?: string; name?: string; content?: { text?: string }[] }

const QUEUED = 'request_user_input_async'

const queue = (questions: { title: string; options: string[] }[]): Output => ({ namespace: 'functions', name: QUEUED, args: { questions } })

/**
 * The next step of a turn that queues what it asks. "Ask two": two questions in one call, slept on until both are
 * answered, as a model waits for them. Any other prompt: one question, and the turn ended with it open.
 */
const queuedTurn = (input: InputItem[]): Output => {
  const said = (item: InputItem) => (item.type === 'message' && item.role === 'user' ? (item.content ?? []).map((c) => c.text ?? '').join('') : '')
  const isReply = (item: InputItem) => said(item).includes('<send_user_message_question_reply>')
  const at = input.findLastIndex((item) => said(item) && !isReply(item))
  const since = input.slice(at + 1)
  const asked = since.some((item) => item.name === QUEUED)
  if (!said(input[at]).includes('Ask two')) return asked ? { text: 'Asked.' } : queue([{ title: 'Which shape do you prefer?', options: ['Circle', 'Square'] }])
  if (!asked) return queue([{ title: 'Which colour do you prefer?', options: ['Red', 'Blue'] }, { title: 'Which size do you prefer?', options: ['Small', 'Large'] }])
  return since.filter(isReply).length < 2 ? { namespace: 'clock', name: 'sleep', args: { duration_ms: 60_000 } } : { text: 'Both answered.' }
}

function answer(res: http.ServerResponse, id: string, output: Output) {
  const usage = { input_tokens: 900, input_tokens_details: { cached_tokens: 0 }, output_tokens: 5, output_tokens_details: { reasoning_tokens: 0 }, total_tokens: 905 }
  const events = [
    { type: 'response.created', response: { id } },
    { type: 'response.output_item.done', output_index: 0, item: itemOf(output, id) },
    { type: 'response.completed', response: { id, usage } },
  ]
  res.writeHead(200, { 'content-type': 'text/event-stream' })
  res.end(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''))
}

function provider(): http.Server {
  const taken = new Map<string, number>()
  return http.createServer((req, res) => {
    let body = ''
    req.on('data', (d) => (body += d))
    req.on('end', () => {
      if (!req.url!.endsWith('/responses')) return res.writeHead(404).end()
      const how = req.url!.split('/')[1]
      const { prompt_cache_key: thread, input } = JSON.parse(body) as { prompt_cache_key: string; input: InputItem[] }
      const n = taken.get(thread) ?? 0
      taken.set(thread, n + 1)
      const refusal = REFUSALS[how]?.(n)
      if (!refusal) return answer(res, `resp_${n}`, how === 'queued' ? queuedTurn(input) : { text: 'Fine, this time.' })
      const { status, message, type, headers } = refusal
      res.writeHead(status, { 'content-type': 'application/json', ...headers }).end(JSON.stringify({ error: { message, type } }))
    })
  })
}

/** The provider listening: `{provider}` is its port. */
export async function fakes(): Promise<Services> {
  const server = provider()
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return {
    vars: { provider: String((server.address() as AddressInfo).port) },
    close: async () => {
      server.closeAllConnections()
      await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())))
    },
  }
}
