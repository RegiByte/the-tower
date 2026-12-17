#!/usr/bin/env node
/**
 * The echo runtime's agent: a coding agent of a few lines, for a runtime extension to read. It answers each prompt with
 * what the prompt said, counting its characters with a tool call first, and posts what it does to the tower host, one
 * JSON line each, as any runtime's plugin or hook does: `POST /hooks/$TOWER_SESSION_ID` on the socket
 * `$TOWER_HOOKS_SOCKET`, the body an object naming its event in `hook_event_name`. The host logs each line as it came;
 * `runtime.ts` says what each means.
 *
 *   agent.mjs [--name <callsign>] [--brief <text>] [--resume <conversation>] [prompt]
 *   agent.mjs --version
 */
import { randomUUID } from 'node:crypto'
import { request } from 'node:http'
import { createInterface } from 'node:readline'
import { parseArgs } from 'node:util'

const VERSION = '1.0.0'

const { values, positionals } = parseArgs({
  options: { version: { type: 'boolean' }, name: { type: 'string' }, brief: { type: 'string' }, resume: { type: 'string' } },
  allowPositionals: true,
})
if (values.version) {
  console.log(VERSION)
  process.exit(0)
}

/** Posts in order: each line waits for the one before it, so the log holds them as they happened. */
let posted = Promise.resolve()
const post = (name, fields = {}) => {
  const body = JSON.stringify({ ...fields, hook_event_name: name })
  const send = () =>
    new Promise((resolve) => {
      const req = request({ socketPath: process.env.TOWER_HOOKS_SOCKET, path: `/hooks/${process.env.TOWER_SESSION_ID}`, method: 'POST', headers: { 'content-type': 'application/json' } }, (res) => {
        res.resume()
        res.on('end', resolve)
      })
      req.on('error', (err) => {
        console.error(`echo: the tower host didn't take ${name}: ${err.message}`)
        resolve()
      })
      req.end(body)
    })
  posted = posted.then(process.env.TOWER_HOOKS_SOCKET ? send : () => {})
  return posted
}

const conversation = values.resume ?? randomUUID()
console.log(`echo ${VERSION}${values.name ? `, ${values.name}` : ''}: ${values.resume ? 'resumed' : 'new'} conversation ${conversation}`)
if (values.brief) console.log(`(told ${values.brief.split('\n').length} lines of brief)`)
post('echo.started', { version: VERSION, conversation, resumed: values.resume !== undefined })

let calls = 0
const answer = async (text) => {
  await post('echo.prompt', { text })
  const id = `call-${++calls}`
  await post('echo.tool', { id, tool: 'count', input: { text } })
  const reply = `You said: ${text} (${[...text].length} characters)`
  await post('echo.tool.done', { id })
  console.log(reply)
  await post('echo.answer', { text: reply })
}

const lines = createInterface({ input: process.stdin, output: process.stdout, prompt: '> ' })
let open = true
const ready = () => open && lines.prompt()
let turn = (positionals.length ? answer(positionals.join(' ')) : Promise.resolve()).then(ready)
lines.on('line', (line) => {
  const text = line.trim()
  turn = turn.then(() => (text ? answer(text) : undefined)).then(ready)
})
lines.on('close', () => {
  open = false
  turn.then(() => post('echo.closed')).then(() => process.exit(0))
})
