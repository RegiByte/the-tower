import assert from 'node:assert/strict'
import { appendFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { mock, test } from 'node:test'
import { deserialize } from 'node:v8'
import { factsAfter, factsOf, initialFacts, type Facts } from '../src/bridge/facts.ts'
import { FOLD, foldLog, sourceHash, sourcesOf, writeCheckpoint, type Checkpoint } from '../src/checkpoints.ts'
import { gzipSync } from 'node:zlib'
import { factEvents, screenEvents, readLog } from '../src/tail.ts'
import { fixture } from './replay.ts'
import { scratchDir } from './scratch.ts'

const SCRATCH = scratchDir('tower-checkpoints-')

const FIXTURES = path.join(import.meta.dirname, 'fixtures')
const names = readdirSync(FIXTURES).filter((file) => file.endsWith('.jsonl') && file !== 'probe-quota.jsonl').map((file) => file.slice(0, -'.jsonl'.length))
const logPath = (name: string) => path.join(FIXTURES, `${name}.jsonl`)
const freshCache = () => mkdtempSync(path.join(SCRATCH, 'cache-'))

const checkpointFile = (cache: string, id: string) => path.join(cache, 'facts', `${id}.v8`)

/** The byte offset where each line of the log starts, the header's included, and the end of its last line. */
const lineStarts = (buf: Buffer): number[] => {
  const starts = [0]
  for (let end = buf.indexOf(0x0a); end !== -1; end = buf.indexOf(0x0a, end + 1)) starts.push(end + 1)
  return starts
}

for (const name of names) {
  test(`${name}: facts resumed from a checkpoint at any event boundary are the facts folded from the start`, () => {
    const log = fixture(name)
    const { header, events } = log
    const bytes = readFileSync(logPath(name))
    const starts = lineStarts(bytes)
    const cache = freshCache()
    const file = path.join(cache, `${name}.jsonl`)
    const checkpoint = checkpointFile(cache, header.id)
    const step = factsAfter(header)
    let facts = initialFacts(header)
    const carry = { escape: '' }
    const filter = factEvents(header, facts.state, carry)
    writeFileSync(file, bytes.subarray(0, starts[1]))
    writeCheckpoint(cache, { fold: FOLD, header, offset: starts[1], facts, escape: carry.escape })
    for (let k = 0; k < events.length; k++) {
      const offset = starts[k + 2]
      const line = bytes.subarray(starts[k + 1], offset)
      appendFileSync(file, line)
      const event = filter(line.subarray(0, -1))
      if (event) facts = step(facts, event)
      const folded = foldLog(cache, file)!
      assert.deepEqual(folded.session.facts, facts, `resumed after event ${k}`)
      assert.equal(folded.offset, offset)
      assert.deepEqual(deserialize(readFileSync(checkpoint)), { fold: FOLD, header, offset, facts, escape: carry.escape }, `checkpoint after event ${k + 1}`)
    }
    const resumed = foldLog(cache, file)!
    assert.deepEqual(resumed.session.facts, factsOf(log), `resumed after event ${events.length}`)
    assert.equal(resumed.offset, bytes.length)
    rmSync(cache, { recursive: true })
  })
}

test('a Codex error escape split across a checkpoint fails the turn on resume', () => {
  const { header, events } = fixture('codex-failed')
  const opening = '\x1b]7501;'
  const failure = opening + 'state=error'
  const at = events.findIndex((event) => event[1] === 'o' && event[2].includes(failure))
  const [time, , output] = events[at]
  assert.ok(typeof output === 'string')
  const cut = output.indexOf(failure) + opening.length
  const cache = freshCache()
  const file = path.join(cache, 'codex-failed.jsonl')
  const prefix = [header, ...events.slice(0, at), [time, 'o', output.slice(0, cut)]]
  writeFileSync(file, prefix.map((line) => JSON.stringify(line) + '\n').join(''))
  const before = foldLog(cache, file)!
  assert.equal(before.session.facts.state.status, 'working')
  assert.equal(before.escape, opening)
  appendFileSync(file, JSON.stringify([time, 'o', output.slice(cut)]) + '\n')
  const resumed = foldLog(cache, file)!
  assert.equal(resumed.session.facts.state.status, 'failed')
  assert.deepEqual(resumed, foldLog(path.join(cache, 'cold'), file))
  rmSync(cache, { recursive: true })
})

/** The fixture as Tidy archives it: gzipped in place, `<name>.jsonl.gz`, in a dir of its own. */
const archived = (name: string) => {
  const file = path.join(freshCache(), `${name}.jsonl.gz`)
  writeFileSync(file, gzipSync(readFileSync(logPath(name))))
  return file
}

for (const name of names) {
  test(`${name}: an archived log folds to the plain log's facts and offset, from its start and from the checkpoint it leaves`, () => {
    const file = archived(name)
    const plain = foldLog(freshCache(), logPath(name))!
    const cache = freshCache()
    assert.deepEqual(foldLog(cache, file), plain)
    assert.deepEqual(foldLog(cache, file), plain)
    assert.deepEqual(readLog(file, screenEvents), readLog(logPath(name), screenEvents))
  })
}

const name = names[0]
const { header } = fixture(name)
const whole = factsOf(fixture(name))
const headerEnd = lineStarts(readFileSync(logPath(name)))[1]
const planted: Facts = { ...initialFacts(header), turns: 999 }

test('a log with no checkpoint is folded from its start, and leaves one at its end', () => {
  const cache = freshCache()
  assert.deepEqual(foldLog(cache, logPath(name))!.session.facts, whole)
  const kept: Checkpoint = deserialize(readFileSync(checkpointFile(cache, header.id)))
  assert.equal(kept.offset, statSync(logPath(name)).size)
  assert.deepEqual(kept.facts, whole)
  rmSync(cache, { recursive: true })
  assert.deepEqual(foldLog(cache, logPath(name))!.session.facts, whole)
})

for (const [why, checkpoint] of [
  ['made by other fold code', { fold: 'other', header, offset: headerEnd, facts: planted, escape: '' }],
  ['past the end of its log', { fold: FOLD, header, offset: statSync(logPath(name)).size + 1, facts: planted, escape: '' }],
  ['for another header', { fold: FOLD, header: { ...header, startedAt: header.startedAt + 1 }, offset: headerEnd, facts: planted, escape: '' }],
] satisfies [string, Checkpoint][]) {
  test(`a checkpoint ${why} is not used`, () => {
    const cache = freshCache()
    writeCheckpoint(cache, checkpoint)
    assert.deepEqual(foldLog(cache, logPath(name))!.session.facts, whole)
    rmSync(cache, { recursive: true })
  })
}

test('an unreadable checkpoint is a miss, said once', () => {
  const cache = freshCache()
  mkdirSync(path.dirname(checkpointFile(cache, header.id)), { recursive: true })
  writeFileSync(checkpointFile(cache, header.id), 'not a checkpoint')
  const said = mock.method(console, 'error', () => {})
  try {
    assert.deepEqual(foldLog(cache, logPath(name))!.session.facts, whole)
    assert.deepEqual(foldLog(cache, logPath(name))!.session.facts, whole)
    assert.equal(said.mock.callCount(), 1)
  } finally {
    said.mock.restore()
    rmSync(cache, { recursive: true })
  }
})

test('the fold hash covers every module the fold imports to run, statically or dynamically, and changes with any of them', () => {
  const covered = [...sourcesOf(path.join(import.meta.dirname, '../src/checkpoints.ts')).keys()].map((f) => path.relative(path.join(import.meta.dirname, '..'), f))
  for (const module of ['src/tail.ts', 'src/bridge/facts.ts', 'src/bridge/status.ts', 'src/bridge/conversation.ts', 'src/bridge/blocked.ts']) assert.ok(covered.includes(module), module)
  for (const module of ['src/shared/api.ts', 'src/bridge/board.ts']) assert.ok(!covered.includes(module), module)

  const dir = freshCache()
  mkdirSync(path.join(dir, 'lib'))
  writeFileSync(
    path.join(dir, 'main.ts'),
    "/** Like `import { gone } from './gone.ts'`. */\nimport {\n  step,\n} from './lib/step.ts'\nexport const path = './unrelated.ts'\nconst later = () => import('./later.ts')\n",
  )
  writeFileSync(
    path.join(dir, 'lib', 'step.ts'),
    "export type { Kind } from '../kind.ts'\nexport const first = 1\nimport type { Shape } from '../shape.ts'\nimport { type Mixed, mixed } from '../mixed.ts'\nexport const step = mixed\n",
  )
  writeFileSync(path.join(dir, 'kind.ts'), 'export type Kind = string\n')
  writeFileSync(path.join(dir, 'shape.ts'), 'export type Shape = string\n')
  writeFileSync(path.join(dir, 'mixed.ts'), 'export type Mixed = string\nexport const mixed = 1\n')
  writeFileSync(path.join(dir, 'later.ts'), 'export const later = 1\n')
  writeFileSync(path.join(dir, 'unrelated.ts'), 'export const other = 1\n')
  assert.deepEqual([...sourcesOf(path.join(dir, 'main.ts')).keys()].map((f) => path.relative(dir, f)).sort(), ['later.ts', 'lib/step.ts', 'main.ts', 'mixed.ts'])
  const before = sourceHash(path.join(dir, 'main.ts'))
  writeFileSync(path.join(dir, 'unrelated.ts'), 'export const other = 2\n')
  writeFileSync(path.join(dir, 'kind.ts'), 'export type Kind = number\n')
  writeFileSync(path.join(dir, 'shape.ts'), 'export type Shape = number\n')
  assert.equal(sourceHash(path.join(dir, 'main.ts')), before)
  writeFileSync(path.join(dir, 'mixed.ts'), 'export type Mixed = string\nexport const mixed = 2\n')
  assert.notEqual(sourceHash(path.join(dir, 'main.ts')), before)
  rmSync(dir, { recursive: true })
})

/** A broken fact's message without the JSON parser's own account of the line, which is the runtime's wording. */
const withoutParserDetail = (facts: Facts): Facts => ({ ...facts, broken: facts.broken && { ...facts.broken, message: facts.broken.message.replace(/(isn't JSON) \(.*\)$/, '$1') } })

test('a line that isn\'t JSON, left by a host that died mid-write and ended by a let-go, breaks the fold there and the let-go is still folded', () => {
  const name = 'tool-turn'
  const file = path.join(freshCache(), `${name}.jsonl`)
  writeFileSync(file, readFileSync(logPath(name)))
  const cache = freshCache()
  const before = foldLog(cache, file)!
  writeFileSync(file, '[40.5,"h",{"hook_event_name":"Sto\n[41.25,"h",{"hook_event_name":"tower.letGo"}]\n', { flag: 'a' })
  const message = 'a line that isn\'t JSON'
  const expected = { ...factsOf(fixture(name)), broken: { message, at: 40.5, code: 'h' }, letGoAt: 41.25 }
  assert.deepEqual(withoutParserDetail(foldLog(cache, file)!.session.facts), expected, 'from the checkpoint before it')
  assert.deepEqual(withoutParserDetail(foldLog(freshCache(), file)!.session.facts), expected, 'from the start')
  assert.equal(before.session.facts.broken, undefined)
})

const LOST = '20261002-023909-f6dc'
const LOST_AT = Date.UTC(2026, 9, 2, 2, 39, 9)

/** The fixture with its first line replaced by `first`, under a log file named as the host names one. */
const headless = (first: string, name = 'tool-turn') => {
  const file = path.join(freshCache(), `${LOST}.jsonl`)
  writeFileSync(file, `${first}\n${readFileSync(logPath(name), 'utf8').split('\n').slice(1).join('\n')}`)
  return file
}

for (const [first, message] of [
  ['{"id":"20261002', "its first line isn't JSON"],
  ['null', "its first line isn't a session's header (null)"],
  ['{}', "its first line isn't a session's header ({})"],
  ['[0.1,"o","output"]', 'its first line isn\'t a session\'s header ([0.1,"o","output"])'],
] as const) {
  test(`a first line ${first} costs its session alone: the log folds to a session broken from its start, as plain or archived, and every reader reads it`, () => {
    const file = headless(first)
    const cwd = fixture('tool-turn').header.cwd
    const { session, offset } = foldLog(freshCache(), file)!
    assert.deepEqual(session.header, { id: LOST, project: '', cwd, argv: [], startedAt: LOST_AT, cols: 80, rows: 24 })
    assert.deepEqual(withoutParserDetail(session.facts), { ...initialFacts(session.header), broken: { message, at: 0, code: 'header' } })
    assert.equal(offset, statSync(file).size)
    assert.equal(readLog(file, screenEvents).log.header.id, LOST)
    assert.ok(readLog(file, screenEvents).log.events.length > 0)
    const zipped = path.join(path.dirname(file), `${LOST}.jsonl.gz`)
    writeFileSync(zipped, gzipSync(readFileSync(file)))
    assert.deepEqual(foldLog(freshCache(), zipped)!.session, session)
  })
}

test('a broken header is folded the same from the checkpoint it leaves, and a log that holds no hook has no directory', () => {
  const file = headless('null')
  const cache = freshCache()
  assert.deepEqual(foldLog(cache, file), foldLog(cache, file))
  const bare = path.join(freshCache(), `${LOST}.jsonl`)
  writeFileSync(bare, 'null\n')
  assert.equal(foldLog(freshCache(), bare)!.session.header.cwd, '')
})

test("a log with no whole line isn't a broken session: the host hasn't written its header yet", () => {
  const file = path.join(freshCache(), `${LOST}.jsonl`)
  writeFileSync(file, '{"id":"2026')
  assert.equal(foldLog(freshCache(), file), undefined)
})

for (const line of ['null', '{}', '5', '"text"', '[]', '[1]']) {
  test(`an event line ${line} breaks the fold there and says what it found, and the screen skips it`, () => {
    const file = path.join(freshCache(), 'tool-turn.jsonl')
    writeFileSync(file, readFileSync(logPath('tool-turn')))
    const cache = freshCache()
    const before = foldLog(cache, file)!
    const screen = readLog(file, screenEvents).log.events
    writeFileSync(file, `${line}\n[41.25,"h",{"hook_event_name":"tower.letGo"}]\n`, { flag: 'a' })
    const expected = { ...before.session.facts, broken: { message: `a line that isn't an event (${line})`, at: 0, code: '?' }, letGoAt: 41.25 }
    assert.deepEqual(foldLog(cache, file)!.session.facts, expected, 'from the checkpoint before it')
    assert.deepEqual(foldLog(freshCache(), file)!.session.facts, expected, 'from the start')
    assert.deepEqual(readLog(file, screenEvents).log.events, screen)
  })
}
