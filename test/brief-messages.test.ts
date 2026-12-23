import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Step, Turn } from '../src/bridge/turns.ts'
import { claudeTools } from '../src/bridge/runtimes/claude.ts'
import type { SessionHeader } from '../src/shared/model.ts'
import { absorbed, joinSent } from '../src/shared/brief-messages.ts'

type Tool = Extract<Step, { t: 'tool' }>

const S = '20261222-100000-aaaa'
const call = (id: string, at: number, line: string, more: Partial<Tool> = {}): Tool => ({ t: 'tool', at, id, tool: 'Bash', line, outcome: 'ok', ...more })
const turnOf = (...steps: Step[]): Turn => ({ startedAt: 0, prompt: 'Go.', session: S, steps })

test('a sent message joins the call that ran when it was written, past a permission wait its duration leaves out', () => {
  const turn = turnOf(call('a', 1000, 'tower m send @GAUSS-27 "go"', { ms: 400, endedAt: 9000 }), call('b', 9500, 'ls', { ms: 10, endedAt: 9510 }))
  assert.deepEqual([...joinSent([turn], [{ n: 1, at: 8800, by: S, hints: [] }])], [[1, `${S}:a`]])
})

test('of calls running side by side, the one that runs tower sent it; a call with no logged end runs until the next starts', () => {
  const side = turnOf(call('a', 1000, 'tower m reply m4 "ok"', { endedAt: 1600 }), call('b', 1010, 'npm test', { endedAt: 5000 }))
  assert.deepEqual([...joinSent([side], [{ n: 2, at: 1500, by: S, hints: [] }])], [[2, `${S}:a`]])
  const codex = turnOf(call('a', 1000, 'git fetch && tower m post "#x" hi'), call('b', 20_000, 'ls'))
  assert.deepEqual([...joinSent([codex], [{ n: 3, at: 15_000, by: S, hints: [] }, { n: 4, at: 15_000, by: 'other-session', hints: [] }])], [[3, `${S}:a`]])
})

test('sends running side by side each join their own call, by whom they went to, else one no earlier message took', () => {
  const sends = turnOf(...['A', 'B', 'C'].map((w, i) => call(w.toLowerCase(), 1000 + i * 3, `tower m send @GAUSS-${w} "go"`, { endedAt: 1410 })))
  const by = (hints: string[][]) => [...joinSent([sends], hints.map((h, i) => ({ n: i + 1, at: 1250 + i * 10, by: S, hints: h })))]
  assert.deepEqual(by([['@GAUSS-C'], ['@GAUSS-A'], ['@GAUSS-B']]), [[1, `${S}:c`], [2, `${S}:a`], [3, `${S}:b`]])
  assert.deepEqual(by([[], [], []]), [[1, `${S}:a`], [2, `${S}:b`], [3, `${S}:c`]])
})

test('a send that wrote no message stays a call; one that wrote one, and a call only clearing messages, are absorbed', () => {
  const refused = call('a', 1000, 'tower m send @GAUSS-27 "go"', { endedAt: 1200 })
  assert.equal(absorbed(refused, `${S}:a`, new Set()), false)
  assert.equal(absorbed(refused, `${S}:a`, new Set([`${S}:a`])), true)
  assert.equal(absorbed(call('b', 0, 'tower m react m4 👍'), `${S}:b`, new Set()), true)
  assert.equal(absorbed(call('c', 0, 'tower m pending', { outcome: 'error' }), `${S}:c`, new Set()), false)
  assert.equal(absorbed(call('d', 0, 'git push origin main && tower m post "#x" shipped'), `${S}:d`, new Set([`${S}:d`])), false)
  assert.equal(absorbed(call('e', 0, 'tower m react m4 👍 && rm -rf build'), `${S}:e`, new Set()), false)
  assert.equal(absorbed(call('f', 0, 'tower m react m4 👍 >/dev/null; tower m send @GAUSS-27 "ok"'), `${S}:f`, new Set([`${S}:f`])), true)
})

test('a command worded in part, a later line or its end cut, stays a call; a quoted ; or && is the words of one piece', () => {
  const claude = claudeTools({ cwd: '/w' } as SessionHeader)
  const worded = (command: string, id: string): Tool => call(id, 0, claude.line('Bash', { command }), claude.clipped('Bash', { command }) ? { clipped: true } : {})
  assert.equal(absorbed(worded('tower m ack m4\ngit push origin main', 'a'), `${S}:a`, new Set()), false)
  assert.equal(absorbed(worded('tower m pending\nrm -rf build', 'b'), `${S}:b`, new Set()), false)
  assert.equal(absorbed(worded(`tower m send @GAUSS-27 '${'a long message '.repeat(12)}'`, 'c'), `${S}:c`, new Set([`${S}:c`])), false)
  assert.equal(absorbed(worded("tower m send @A-1 'done; next step && then'", 'd'), `${S}:d`, new Set([`${S}:d`])), true)
  assert.equal(absorbed(worded('tower m send @A-1 "done; next" ; ls', 'e'), `${S}:e`, new Set([`${S}:e`])), false)
})
