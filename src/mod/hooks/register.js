/**
 * Posts Claude Code events to the host, which appends each to the session's log as an `h` event named by
 * `hook_event_name`. An event under Claude's name carries Claude's input for it, and Claude's result under
 * `result` where the hook awaits one (`agent.spawn`'s names the started subagent's `agentId`, which its loop's events
 * carry; `tool.check` leaves out the tool input that its `tool.call` carries, and `session.compact` counts the
 * messages it summarizes, which hold the whole conversation).
 * What this mod derives is posted under `tower.*` (`tower.claude`: the release of Claude the session runs, as it starts;
 * `tower.tool.ran`: a call that ran, how long it ran and, when it differs from its `tool.call`'s, the input it ran with). Each
 * hook awaits its post, so events reach the log in the order Claude raised them.
 *
 * It also takes the tower's wakes: from its session's start it asks the tower every `NOTICE_POLL_MS` for a notice of
 * waiting messages (`GET /messaging/notice`, at the `TOWER_URL` the tower started it with), submits the notice's fixed
 * text as its own prompt, which enters a running turn or starts one and leaves the composer alone, and posts
 * `tower.noticed` once Claude took or refused it, `tower.notice-failed` when asking or taking failed (decision
 * `messaging-wakes`).
 */

/**
 * The part of Claude Code's mods API this module calls. Claude writes the whole API's types for each of its builds,
 * beside a mod it loads (`.claude-plugin/types/claude-code/index.d.ts`); they are not in the repo. Event inputs and
 * results are Claude's, forwarded as they come.
 * @typedef {{
 *   env: { get(name: string): Promise<string | undefined> },
 *   http: { fetch(url: string, init: { method: string, socketPath?: string, headers: Record<string, string>, body?: string, timeoutMs?: number }): Promise<{ ok: boolean, status: number, text: string }> },
 *   session: { version(): Promise<object> },
 *   clock: { every(ms: number, fn: () => void): unknown },
 *   prompt: { submit(input: { text: string, wait?: boolean }): Promise<{ drop?: string }> },
 * }} Engine
 * @typedef {((e: any) => any) & { signal: AbortSignal }} Next
 * @typedef {(event: string, hook: ($: Engine, e: any, next: Next) => unknown) => void} On
 */

/**
 * Tool calls whose event was abandoned (the user denied the permission, or interrupted the turn), until the
 * `turn.complete` of their loop. An abandoned event cancels the mods API calls made within it, so the call
 * can't be posted when it settles.
 * @type {{ tool: string, tool_use_id: string, agentId: string | undefined }[]}
 */
let abandoned = []

/**
 * The input of each call in flight as its `tool.call` carried it, until the call settles. Claude runs some calls with
 * another input than the model sent (a tool's defaults filled in, a question dialog's answers added): `tower.tool.ran`
 * carries that one only when it differs, since the call's own is in the log already.
 * @type {Map<string, string>}
 */
const called = new Map()

/**
 * Plain data as JSON with every object's keys in order: two inputs that differ only in key order read the same.
 * @param {unknown} value @returns {string}
 */
const canonical = (value) => JSON.stringify(value, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : v))

/** What a `tool.call` or `tool.run` carries besides the tool's input. */
const CALL_FIELDS = new Set(['tool', 'tool_use_id', 'agentId'])

/** A call's input as a `tool.call` or `tool.run` carries it. @param {Record<string, unknown>} e */
const inputOf = (e) => Object.fromEntries(Object.entries(e).filter(([k]) => !CALL_FIELDS.has(k)))

/** How often the mod asks the tower whether its session has a notice to take. */
const NOTICE_POLL_MS = 2000

/** The mod asks for notices from the first `session.start` on: a later one (a resume, `/clear`) starts no second poll. */
let polling = false

/** A notice is being asked for or submitted: a tick meanwhile asks nothing, so one wake is never submitted twice. */
let noticing = false

/**
 * The number of the last wake whose notice was submitted: until `tower.noticed` folds back, the tower still gives it,
 * and a later tick must not submit it again.
 */
let submitted = 0

/**
 * The notice the tower has for this session, if any. A tower that can't be reached, or one older than the notice read,
 * has none to give now: the next tick asks again.
 * @param {Engine} $ @param {string} tower @returns {Promise<{ through: number, wake: number, text: string } | undefined>}
 */
async function noticeOf($, tower) {
  const session = await $.env.get('TOWER_SESSION_ID')
  const response = await $.http.fetch(`${tower}/messaging/notice`, { method: 'GET', headers: { 'tower-session': String(session) }, timeoutMs: 5000 }).catch(() => undefined)
  if (!response?.ok) return undefined
  return JSON.parse(response.text).notice
}

/** @param {Engine} $ @param {string} tower */
async function takeNotice($, tower) {
  if (noticing) return
  noticing = true
  try {
    const notice = await noticeOf($, tower)
    if (!notice || notice.wake <= submitted) return
    const before = submitted
    submitted = notice.wake
    try {
      const result = await $.prompt.submit({ text: notice.text, wait: false })
      await forward($, 'tower.noticed', { through: notice.through, wake: notice.wake, ...(result.drop !== undefined && { drop: result.drop }) })
    } catch (err) {
      // Without `tower.noticed` the wake stays outstanding and no later wake comes: the next tick takes it again.
      submitted = before
      throw err
    }
  } finally {
    noticing = false
  }
}

/** @param {Engine} $ */
async function pollNotices($) {
  const tower = await $.env.get('TOWER_URL')
  if (polling || !tower) return
  polling = true
  // A hooks module has no console: a failure is posted to the session's log, where the tower and the user read it.
  $.clock.every(NOTICE_POLL_MS, () => void takeNotice($, tower).catch((err) => forward($, 'tower.notice-failed', { message: String(err?.stack ?? err) })))
}

/** @param {Engine} $ @param {string} name @param {object} data */
async function forward($, name, data) {
  const socketPath = await $.env.get('TOWER_HOOKS_SOCKET')
  const sessionId = await $.env.get('TOWER_SESSION_ID')
  const response = await $.http.fetch(`http://host/hooks/${sessionId}`, {
    method: 'POST',
    socketPath,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...data, hook_event_name: name }),
  })
  if (!response.ok) throw new Error(`host answered ${response.status} to ${name}`)
}

/** @param {On} on */
export function register(on) {
  on('session.start', async ($, e, next) => {
    await forward($, 'session.start', e)
    const result = await next(e)
    await forward($, 'tower.claude', await $.session.version())
    await pollNotices($)
    return result
  })
  on('session.end', async ($, e, next) => {
    await forward($, 'session.end', e)
    return next(e)
  })
  on('session.compact', async ($, e, next) => {
    await forward($, 'session.compact', { trigger: e.trigger, instructions: e.instructions, messageCount: e.messages.length })
    return next(e)
  })
  on('session.measure', async ($, e, next) => {
    await forward($, 'session.measure', e)
    return next(e)
  })
  on('session.attach', async ($, e, next) => {
    await forward($, 'session.attach', e)
    return next(e)
  })
  on('session.detach', async ($, e, next) => {
    await forward($, 'session.detach', e)
    return next(e)
  })
  on('session.receive', async ($, e, next) => {
    await forward($, 'session.receive', e)
    return next(e)
  })
  on('session.send', async ($, e, next) => {
    await forward($, 'session.send', e)
    return next(e)
  })
  on('prompt.submit', async ($, e, next) => {
    await forward($, 'prompt.submit', e)
    return next(e)
  })
  on('command.run', async ($, e, next) => {
    await forward($, 'command.run', e)
    return next(e)
  })
  on('agent.spawn', async ($, e, next) => {
    const result = await next(e)
    await forward($, 'agent.spawn', { ...e, result: { model: result.model, agentId: result.agentId, deny: result.deny } })
    return result
  })
  on('turn.start', async ($, e, next) => {
    await forward($, 'turn.start', e)
    return next(e)
  })
  on('turn.step', async function* ($, e, next) {
    const result = yield* next(e)
    if (!next.signal.aborted) await forward($, 'turn.step', { ...e, result: { stopReason: result.stopReason, usage: result.usage, answer: result.answer } })
    return result
  })
  on('turn.complete', async ($, e, next) => {
    for (const call of abandoned.filter((call) => call.agentId === e.agentId)) {
      await forward($, 'tower.tool.abandoned', { ...call, turnId: e.turnId })
    }
    abandoned = abandoned.filter((call) => call.agentId !== e.agentId)
    await forward($, 'turn.complete', e)
    return next(e)
  })
  on('tool.call', async ($, e, next) => {
    await forward($, 'tool.call', e)
    called.set(e.tool_use_id, canonical(inputOf(e)))
    const result = await next(e).finally(() => called.delete(e.tool_use_id))
    if (next.signal.aborted) abandoned.push({ tool: e.tool, tool_use_id: e.tool_use_id, agentId: e.agentId })
    else await forward($, 'tower.tool.result', { tool: e.tool, tool_use_id: e.tool_use_id, agentId: e.agentId, deny: result.deny, isError: result.isError })
    return result
  })
  on('tool.run', async ($, e, next) => {
    const started = Date.now()
    const result = await next(e)
    if (next.signal.aborted) return result
    const input = inputOf(e)
    const ranWith = canonical(input) === called.get(e.tool_use_id) ? {} : { input }
    await forward($, 'tower.tool.ran', { tool: e.tool, tool_use_id: e.tool_use_id, agentId: e.agentId, ms: Date.now() - started, ...ranWith })
    return result
  })
  on('tool.check', async ($, e, next) => {
    const result = await next(e)
    await forward($, 'tool.check', { tool: e.tool, tool_use_id: e.tool_use_id, result })
    return result
  })
}
