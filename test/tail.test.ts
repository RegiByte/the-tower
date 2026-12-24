import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { factsOf } from '../src/bridge/facts.ts'
import { statedLines } from '../src/bridge/runtimes/codex-lines.ts'
import { screenAt } from '../src/bridge/screen.ts'
import { BOOTING } from '../src/bridge/status.ts'
import type { SessionLog } from '../src/shared/model.ts'
import { factEvents, readLog, screenEvents, turnEvents } from '../src/tail.ts'
import { asksTimeline, fixture, timeline } from './replay.ts'

const FIXTURES = path.join(import.meta.dirname, 'fixtures')
const names = readdirSync(FIXTURES).filter((file) => file.endsWith('.jsonl') && file !== 'probe-quota.jsonl').map((file) => file.slice(0, -'.jsonl'.length))
const logPath = (name: string) => path.join(FIXTURES, `${name}.jsonl`)

test('the fixtures hold PostToolUse with its tool response, which the fact filter reads by name alone', () => {
  assert.ok(names.some((name) => readFileSync(logPath(name), 'utf8').includes('"hook_event_name":"PostToolUse"')))
})

for (const name of names) {
  test(`${name}: the fact filter folds the same facts as every event`, () => {
    assert.deepEqual(factsOf(readLog(logPath(name), factEvents(fixture(name).header, BOOTING, { escape: '' })).log), factsOf(fixture(name)))
  })

  test(`${name}: the fact filter passes every status the session went through`, () => {
    assert.deepEqual(timeline(readLog(logPath(name), factEvents(fixture(name).header, BOOTING, { escape: '' })).log), timeline(fixture(name)))
  })

  test(`${name}: the screen filter draws the same screen as every event`, async () => {
    assert.deepEqual(await screenAt(readLog(logPath(name), screenEvents).log), await screenAt(fixture(name)))
  })
}

/**
 * A fixture with the output event that holds `escape`, the first after the one that holds `after`, cut in two at every position inside it, its terminator
 * included, the second part written at the same second: the log as the terminal's reads could have cut it.
 */
const cutLogs = (name: string, escape: string, after?: string) => {
  const log = fixture(name)
  const holds = (text: string) => (e: SessionLog['events'][number]) => e[1] === 'o' && String(e[2]).includes(text)
  const from = after === undefined ? 0 : log.events.findIndex(holds(after)) + 1
  const at = log.events.findIndex((e, i) => i >= from && holds(escape)(e))
  const data = String(log.events[at][2])
  const start = data.indexOf(escape)
  const end = data.indexOf('\x1b\\', start) + 2
  return Array.from({ length: end - start - 1 }, (_, i) => start + i + 1).map((cut) => {
    const [t] = log.events[at]
    const events = [...log.events.slice(0, at), [t, 'o', data.slice(0, cut)], [t, 'o', data.slice(cut)], ...log.events.slice(at + 1)] as SessionLog['events']
    return { cut: cut - start, log, lines: events.map((e) => Buffer.from(JSON.stringify(e))) }
  })
}

const filtered = <E>(lines: Buffer[], filter: (line: Buffer) => E | undefined) => lines.map(filter).filter((e): e is E => e !== undefined)

test('codex: a malformed output line breaks the fold without carrying a truncated state escape', () => {
  const { header } = fixture('codex-failed')
  for (const line of ['', '[', '[1,"o","\\u001b]7501;state=error', '[1,"o","\\u001b]7501;state=error"]x']) {
    const carry = { escape: '' }
    const events = filtered([Buffer.from(line)], factEvents(header, BOOTING, carry))
    assert.ok(factsOf({ header, events }).broken, line)
    assert.equal(carry.escape, '')
  }
})

test('codex: the last 80 logged bytes can carry a split state escape after a long redraw', () => {
  const carry = { escape: '' }
  const read = statedLines(carry)
  const line = (text: string) => Buffer.from(JSON.stringify([1, 'o', text]))
  const redraw = '\x1b[0m'.repeat(1000)
  const opening = '\x1b]7501;state=blocked:app=codex:kind='
  const limit = opening.padEnd(80 - 5, 'x') // JSON writes ESC as six bytes.
  read(line(redraw + limit))
  assert.equal(carry.escape, limit)
  assert.equal(read(line('\x07')).output!('\x07'), limit + '\x07')
  read(line(redraw + limit + 'x'))
  assert.equal(carry.escape, '')
})

test('codex: a state escape cut across two output events reads as whole, wherever the cut falls', () => {
  const whole = fixture('codex-permission')
  for (const [escape, after] of [['\x1b]7501;state=blocked'], ['\x1b]7501;state=working', '\x1b]7501;state=blocked']]) {
    for (const { cut, log, lines } of cutLogs('codex-permission', escape, after)) {
      const events = filtered(lines, factEvents(log.header, BOOTING, { escape: '' }))
      assert.deepEqual(asksTimeline({ header: log.header, events: events as SessionLog['events'] }), asksTimeline(whole), `${JSON.stringify(escape)} cut at ${cut}`)
      assert.deepEqual(timeline({ header: log.header, events }), timeline(whole), `${JSON.stringify(escape)} cut at ${cut}`)
    }
  }
  const failed = fixture('codex-failed')
  for (const { cut, log, lines } of cutLogs('codex-failed', '\x1b]7501;state=error')) {
    assert.deepEqual(timeline({ header: log.header, events: filtered(lines, factEvents(log.header, BOOTING, { escape: '' })) }), timeline(failed), `error cut at ${cut}`)
    assert.deepEqual(filtered(lines, turnEvents(log.header)).map((e) => e[2]).join('').includes('\x1b]7501;state=error'), true, `error cut at ${cut}`)
  }
})
