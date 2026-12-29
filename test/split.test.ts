/**
 * The split of an archived log into its facts part and its screen part (`src/split.ts`), over every fixture.
 * `split-rule.json` holds, under `SPLIT_RULE`, a hash of each fixture and of its facts part: a change to what the rule
 * keeps of a fixture fails it until the rule's name moves. Move `SPLIT_RULE`, then write the file again with
 * `SPLIT_GOLDEN=write npm run test:one -- test/split.test.ts`.
 */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { gunzipSync, gzipSync } from 'node:zlib'
import { archiveLog, splitArchive, trimScreen } from '../src/archive.ts'
import { snapshot } from '../src/bridge/screen.ts'
import { BOOTING } from '../src/bridge/status.ts'
import { checkpointFor, foldLog } from '../src/checkpoints.ts'
import { sessionLogPath, systemPaths } from '../src/shared/paths.ts'
import type { LogEvent, SessionHeader } from '../src/shared/model.ts'
import { KEPT_WHOLE, SPLIT_RULE } from '../src/bridge/split-rule.ts'
import { keptWholeLogs, oldScreens, unsplitLogs, type LogFile } from '../src/bridge/retention.ts'
import { mergeLog, readScreen, screenHeadOf, splitLog, splitRuleOf } from '../src/split.ts'
import { eventsIn, factEvents, logBytes, logSize, readLog, screenEvents, screenPartOf, turnEvents } from '../src/tail.ts'
import { fixture } from './replay.ts'

const FIXTURES = path.join(import.meta.dirname, 'fixtures')
const GOLDEN = path.join(FIXTURES, 'split-rule.json')
const names = readdirSync(FIXTURES).filter((file) => file.endsWith('.jsonl') && file !== 'probe-quota.jsonl').map((file) => file.slice(0, -'.jsonl'.length))
const bytesOf = (name: string) => readFileSync(path.join(FIXTURES, `${name}.jsonl`))

/** What the fold, the timeline and the brief read of a log's plain bytes. */
const reads = (header: SessionHeader, plain: Buffer) => {
  const events = plain.subarray(plain.indexOf(0x0a) + 1)
  return { facts: eventsIn(events, factEvents(header, BOOTING, { escape: '' })).events, turns: eventsIn(events, turnEvents(header)).events }
}

const outputLines = (plain: Buffer) => plain.toString('utf8').split('\n').filter((line) => line.startsWith('[') && line.includes(',"o",')).length

const hashOf = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex').slice(0, 16)
const hashes: Record<string, { log: string; facts: string }> = {}

for (const name of names) {
  const plain = bytesOf(name)
  const { header } = fixture(name)
  const { facts, screen } = splitLog(header, plain)
  hashes[name] = { log: hashOf(plain), facts: hashOf(facts) }

  test(`${name}: the facts part and the screen part merge back to the log byte for byte`, () => {
    assert.ok(mergeLog(facts, screen).equals(plain))
    assert.deepEqual(screenHeadOf(screen), { of: facts.length, rule: SPLIT_RULE })
    assert.equal(outputLines(facts) + screen.toString('utf8').split('\n').length - 2, outputLines(plain))
  })

  test(`${name}: the fold, the timeline and the brief read of the facts part what they read of the whole log`, () => {
    assert.deepEqual(reads(header, facts), reads(header, plain))
  })
}

test('the split moves most of the fixtures\' output to the screen part', () => {
  const moved = names.filter((name) => outputLines(splitLog(fixture(name).header, bytesOf(name)).facts) < outputLines(bytesOf(name)))
  assert.ok(moved.length > names.length / 2, `${moved.length} of ${names.length}`)
})

test(`what ${SPLIT_RULE} keeps of each fixture is what it kept when it was named`, () => {
  const golden = JSON.parse(readFileSync(GOLDEN, 'utf8'))
  const changed = golden.rule === SPLIT_RULE ? names.filter((name) => golden.facts[name]?.log === hashes[name].log && golden.facts[name].facts !== hashes[name].facts) : []
  assert.deepEqual(changed, [], 'what the split keeps changed: move SPLIT_RULE, then write split-rule.json again (this file\'s header)')
  if (process.env.SPLIT_GOLDEN === 'write') writeFileSync(GOLDEN, `${JSON.stringify({ rule: SPLIT_RULE, facts: hashes }, null, 1)}\n`)
  else assert.equal(golden.rule, SPLIT_RULE, 'split-rule.json was written for another rule: write it again (this file\'s header)')
})

test('a screen part merged with the facts part of another log throws', () => {
  const { screen } = splitLog(fixture('codex-basic').header, bytesOf('codex-basic'))
  assert.throws(() => mergeLog(Buffer.from(`${JSON.stringify(fixture('codex-basic').header)}\n`), screen), /different logs/)
})

test('an unfinished last line stays with the facts part', () => {
  const unfinished = Buffer.from('[9.5,"o","cut sh')
  const plain = Buffer.concat([bytesOf('codex-basic'), unfinished])
  const { facts, screen } = splitLog(fixture('codex-basic').header, plain)
  assert.ok(facts.subarray(-unfinished.length).equals(unfinished))
  assert.ok(mergeLog(facts, screen).equals(plain))
})

test('codex: a state escape cut across two output lines after the first prompt stays with the facts part, wherever the cut falls', () => {
  const log = fixture('codex-failed')
  const escape = '\x1b]7501;state=error'
  const at = log.events.findIndex((e) => e[1] === 'o' && String(e[2]).includes(escape))
  const data = String(log.events[at][2])
  const start = data.indexOf(escape)
  const end = data.indexOf('\x1b\\', start) + 2
  for (let cut = start + 1; cut < end; cut++) {
    const [t] = log.events[at]
    const events: LogEvent[] = [...log.events.slice(0, at), [t, 'o', data.slice(0, cut)], [t, 'o', data.slice(cut)], ...log.events.slice(at + 1)]
    const plain = Buffer.from([log.header, ...events].map((e) => `${JSON.stringify(e)}\n`).join(''))
    const { facts, screen } = splitLog(log.header, plain)
    assert.ok(mergeLog(facts, screen).equals(plain), `cut at ${cut - start}`)
    assert.deepEqual(reads(log.header, facts), reads(log.header, plain), `cut at ${cut - start}`)
  }
})

test('the screen of an archive read with its screen part is the screen of the whole log; a screen part of another size is not read', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'tower-split-'))
  const name = 'codex-basic'
  const plain = bytesOf(name)
  const { facts, screen } = splitLog(fixture(name).header, plain)
  const whole = path.join(dir, `${name}.jsonl.gz`)
  writeFileSync(whole, gzipSync(plain))
  const expected = readLog(whole, screenEvents)
  const archive = path.join(dir, `${fixture(name).header.id}.jsonl.gz`)
  writeFileSync(archive, gzipSync(facts))
  writeFileSync(screenPartOf(archive), gzipSync(screen))
  assert.deepEqual(readScreen(archive), { ...expected, offset: plain.length })
  writeFileSync(archive, gzipSync(plain))
  assert.deepEqual(readScreen(archive), readLog(archive, screenEvents))
})

/** A system root of its own holding the fixture's log, plain, as the host left it. */
const rootWith = (name: string) => {
  const paths = systemPaths(path.join(mkdtempSync(path.join(os.tmpdir(), 'tower-split-root-')), 'config.json'))
  mkdirSync(paths.sessions, { recursive: true })
  const { id } = fixture(name).header
  copyFileSync(path.join(FIXTURES, `${name}.jsonl`), sessionLogPath(paths, id))
  return { paths, id }
}

for (const name of names) {
  test(`${name}: Tidy archives the log in two, and every reader reads the pair as it read the plain log`, async () => {
    const { paths, id } = rootWith(name)
    const plain = sessionLogPath(paths, id)
    const folded = foldLog(mkdtempSync(path.join(os.tmpdir(), 'tower-split-cache-')), plain)
    const screen = readLog(plain, screenEvents)
    assert.deepEqual(await archiveLog(paths, id), {})
    const archive = `${plain}.gz`
    assert.deepEqual(readdirSync(paths.sessions).toSorted(), [path.basename(archive), path.basename(screenPartOf(archive))].toSorted())
    assert.equal(checkpointFor(paths.cache, folded!.session.header, logSize(archive))?.offset, logSize(archive), "the facts part's checkpoint reaches its end")
    assert.deepEqual(foldLog(paths.cache, archive)?.session, folded?.session)
    assert.deepEqual(foldLog(mkdtempSync(path.join(os.tmpdir(), 'tower-split-cache-')), archive)?.session, folded?.session)
    assert.deepEqual(readScreen(archive).log, screen.log)
  })
}

test('a log whose first line holds no header is archived whole, and Tidy is told why', async () => {
  const { paths, id } = rootWith('codex-basic')
  const plain = sessionLogPath(paths, id)
  const bytes = readFileSync(plain)
  writeFileSync(plain, Buffer.concat([Buffer.from('not a header\n'), bytes.subarray(bytes.indexOf(0x0a) + 1)]))
  const { whole } = await archiveLog(paths, id)
  assert.match(whole!, /first line/)
  const archive = `${plain}.gz`
  assert.deepEqual(readdirSync(paths.sessions).toSorted(), [`${id}.jsonl.gz`, `${id}.screen.gz`])
  assert.equal(splitRuleOf(archive), KEPT_WHOLE, 'marked kept whole, so Tidy stops offering its split')
  assert.equal(screenHeadOf(gunzipSync(readFileSync(screenPartOf(archive)))).why, whole, 'the mark says why')
  assert.deepEqual(unsplitLogs([{ id, startedAt: 0, enteredAt: 0, live: false, onDuty: false }], new Map([[id, { archived: true, bytes: 1, split: KEPT_WHOLE }]])), [])
  assert.deepEqual(readScreen(archive).log, readLog(archive, screenEvents).log)
})

/** The fixture's log in a root of its own as an older Tidy archived it: gzipped whole. */
const archivedWhole = (name: string) => {
  const { paths, id } = rootWith(name)
  const plain = sessionLogPath(paths, id)
  writeFileSync(`${plain}.gz`, gzipSync(readFileSync(plain)))
  rmSync(plain)
  return { paths, id, archive: `${plain}.gz` }
}

/** Every reader's read of an archive: its session folded from the checkpoint it has and from none, its screen, and the merge of its parts. */
const readsOfArchive = (paths: ReturnType<typeof systemPaths>, archive: string) => ({
  session: foldLog(paths.cache, archive)?.session,
  cold: foldLog(mkdtempSync(path.join(os.tmpdir(), 'tower-split-cache-')), archive)?.session,
  screen: readScreen(archive).log,
})

for (const name of names) {
  test(`${name}: Tidy splits an archive gzipped whole, and every reader reads the pair as it read the archive`, async () => {
    const { paths, id, archive } = archivedWhole(name)
    const before = readsOfArchive(paths, archive)
    assert.deepEqual(await splitArchive(paths, id), {})
    assert.equal(splitRuleOf(archive), SPLIT_RULE)
    assert.equal(checkpointFor(paths.cache, before.session!.header, logSize(archive))?.offset, logSize(archive), "the facts part's checkpoint reaches its end")
    assert.deepEqual(readsOfArchive(paths, archive), before)
    assert.ok(mergeLog(logBytes(archive), gunzipSync(readFileSync(screenPartOf(archive)))).equals(bytesOf(name)))
  })
}

test('an archive split by another rule is split again by this one, and reads the same before and after', async () => {
  const { paths, id, archive } = archivedWhole('codex-failed')
  await splitArchive(paths, id)
  const part = gunzipSync(readFileSync(screenPartOf(archive)))
  const older = Buffer.concat([Buffer.from(`${JSON.stringify({ ...screenHeadOf(part), rule: 'older/0' })}\n`), part.subarray(part.indexOf(0x0a) + 1)])
  writeFileSync(screenPartOf(archive), gzipSync(older))
  assert.equal(splitRuleOf(archive), 'older/0')
  const before = readsOfArchive(paths, archive)
  assert.deepEqual(await splitArchive(paths, id), {})
  assert.equal(splitRuleOf(archive), SPLIT_RULE)
  assert.deepEqual(readsOfArchive(paths, archive), before)
})

test('a screen part left by a split cut short pairs with no archive: the archive reads whole, and splitting it replaces the part', async () => {
  const { paths, id, archive } = archivedWhole('codex-basic')
  const { screen } = splitLog(fixture('codex-basic').header, bytesOf('codex-basic'))
  writeFileSync(screenPartOf(archive), gzipSync(screen))
  assert.equal(splitRuleOf(archive), undefined)
  const before = readsOfArchive(paths, archive)
  assert.deepEqual(before.screen, readLog(archive, screenEvents).log)
  assert.deepEqual(await splitArchive(paths, id), {})
  assert.equal(splitRuleOf(archive), SPLIT_RULE)
  assert.deepEqual(readsOfArchive(paths, archive), before)
})

for (const name of names) {
  test(`${name}: Tidy trims an archive's screen part to the last frame it served, and its facts read the same`, async () => {
    const { paths, id } = rootWith(name)
    await archiveLog(paths, id)
    const archive = `${sessionLogPath(paths, id)}.gz`
    const facts = logBytes(archive)
    const before = { ...readsOfArchive(paths, archive), frame: await snapshot(readScreen(archive).log) }
    const at = new Date(Date.UTC(2026, 0, 31))
    assert.deepEqual(await trimScreen(paths, id, at), {})
    const part = gunzipSync(readFileSync(screenPartOf(archive)))
    assert.equal(part.indexOf(0x0a), part.length - 1, 'the trimmed part is its head alone')
    assert.deepEqual(screenHeadOf(part), { of: facts.length, rule: SPLIT_RULE, trimmed: at.toISOString(), frame: before.frame })
    assert.ok(logBytes(archive).equals(facts), 'the facts part is not touched')
    assert.equal(splitRuleOf(archive), SPLIT_RULE)
    const after = readsOfArchive(paths, archive)
    assert.deepEqual(after.session, before.session)
    assert.deepEqual(after.cold, before.cold)
    assert.deepEqual(after.screen, readLog(archive, screenEvents).log, "a trimmed archive's screen events are its facts part's own")
    assert.match((await trimScreen(paths, id, at)).kept!, /trimmed on 2026-01-31/)
  })
}

test("a screen part that pairs with no archive is not trimmed, and the frame is never taken from the facts part alone", async () => {
  const { paths, id, archive } = archivedWhole('codex-basic')
  assert.match((await trimScreen(paths, id, new Date())).kept!, /no screen part/)
  const { screen } = splitLog(fixture('codex-basic').header, bytesOf('codex-basic'))
  writeFileSync(screenPartOf(archive), gzipSync(screen))
  assert.match((await trimScreen(paths, id, new Date())).kept!, /no screen part/)
  assert.ok(gunzipSync(readFileSync(screenPartOf(archive))).equals(screen))
})

test('Tidy lists an archive split by this rule and not yet trimmed once its worker ended screenDays ago, never splits a trimmed one again, and names the archives kept whole', () => {
  const day = 86_400_000
  const now = 100 * day
  const ended = (id: string, enteredAt: number) => ({ id, startedAt: enteredAt - day, enteredAt, live: false, onDuty: false })
  const sessions = [ended('old', now - 40 * day), ended('recent', now - 10 * day), ended('trimmed', now - 50 * day), ended('older-rule', now - 60 * day), ended('plain', now - 70 * day), ended('kept', now - 80 * day)]
  const logs = new Map<string, LogFile>([
    ['old', { archived: true, bytes: 10, split: SPLIT_RULE, screen: { bytes: 900 } }],
    ['recent', { archived: true, bytes: 10, split: SPLIT_RULE, screen: { bytes: 800 } }],
    ['trimmed', { archived: true, bytes: 10, split: 'older/0', screen: { bytes: 5, trimmed: '2026-01-31T00:00:00.000Z' } }],
    ['older-rule', { archived: true, bytes: 10, split: 'older/0', screen: { bytes: 700 } }],
    ['plain', { archived: false, bytes: 10 }],
    ['kept', { archived: true, bytes: 10, split: KEPT_WHOLE, screen: { bytes: 40, why: 'its facts part folds to other facts than the log' } }],
  ])
  assert.deepEqual(oldScreens(sessions, logs, 30, now), [{ id: 'old', bytes: 900 }])
  assert.deepEqual(oldScreens(sessions, logs, undefined, now), [])
  assert.deepEqual(unsplitLogs(sessions, logs).map((l) => l.id), ['older-rule'])
  assert.deepEqual(keptWholeLogs(sessions, logs), [{ id: 'kept', why: 'its facts part folds to other facts than the log' }])
})
