import assert from 'node:assert/strict'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import type { Card } from '../src/bridge/board.ts'
import { initialFacts, type Session } from '../src/bridge/facts.ts'
import type { SessionHeader } from '../src/shared/model.ts'
import { check, type World } from '../src/messaging/check.ts'
import { parseFact, type Draft, type Fact } from '../src/messaging/facts.ts'
import { clearedAt, enriched, fold, pairOf, pending, thread, type Line } from '../src/messaging/fold.ts'
import { readLines } from '../src/messaging/log.ts'
import { cooldownOf } from '../src/messaging/wakes.ts'
import { MESSAGING_WORDS, printed, requestOf } from '../src/messaging/words.ts'
import { endingsOf, retireOf } from '../src/messaging/retire.ts'
import { openWriter } from '../src/messaging/writer.ts'
import { addresseesOf, authorFollow, isSettled, suggestionNames } from '../src/messaging/desk.ts'
import { absolutePath, documentHome, type Checkout } from '../src/messaging/documents.ts'
import { mentionsIn } from '../src/shared/mentions.ts'
import { blockRulings, messageBlock, MESSAGE_SHAPES, schemasOf, type Provider } from '../src/messaging/blocks.ts'
import type { Manifest } from '../src/shared/extensions.ts'

const FIXTURES = path.join(import.meta.dirname, 'fixtures', 'messaging')
const S = '20261221-080102-a1b2'
const M = '20261221-081500-c3d4'
const M2 = '20261222-090000-e5f6'
const world: World = { workerOf: (key) => ({ [S]: S, [M]: M, [M2]: M })[key], threadKinds: () => new Map([['reviews.thread', 'floor' as const]]) }

const fixtureFacts = (name: string): Fact[] =>
  readFileSync(path.join(FIXTURES, name), 'utf8').split('\n').filter(Boolean).map(parseFact)

/** The facts as lines folded, `month` and `offset` aside: the fold reads neither. */
const asLines = (facts: Fact[]): Line[] => facts.map((fact) => ({ fact, month: '2026-12', offset: 0 }))

test('messaging: a late retire preserves a cooldown set by a later resume until its own assignment ends', () => {
  const at = '2026-12-22T12:00:00Z'
  const choice: Fact = { t: 'cooldown', by: M2, w: M, seconds: 600, n: 1, at }
  const state = fold(asLines([choice]))
  const late = retireOf(state, { session: M, w: M, upTo: [M], end: 'exit' })
  const renewed = fold(asLines([choice, { ...late, n: 2, at }]))
  assert.deepEqual(cooldownOf(renewed, M, { cooldownSeconds: 5 }), { seconds: 600, source: 'assignment' })
  const end = retireOf(renewed, { session: M2, w: M, upTo: [M, M2], end: 'exit' })
  const retired = fold(asLines([choice, { ...late, n: 2, at }, { ...end, n: 3, at }]))
  assert.deepEqual(cooldownOf(retired, M, { cooldownSeconds: 5 }), { seconds: 5, source: 'messaging.cooldownSeconds' })
})

test('messaging: dry runs send only unique mentions from the Markdown and reject a combined --to', () => {
  const word = MESSAGING_WORDS.find((w) => w.word === 'send')!
  const input = { 'dry-run': true, home: '#news', text: '> "@ALPHA-01" and `@BETA-02`\n'.repeat(1000), to: ['@user', '@ALPHA-01'] }
  assert.deepEqual(requestOf(word, input, '/'), { t: 'read', path: '/messaging/reach?home=%23news&mentions=ALPHA-01&to=%40user%2C%40ALPHA-01' })
  assert.equal(requestOf(word, { ...input, to: ['@user,@ALPHA-01'] }, '/').t, 'bad')
  const worker = { w: S, name: 'ALPHA-01', live: true, onDuty: true }
  const reply = { reached: [{ ...worker, reasons: ['to'] }], mentions: [{ word: worker.name, worker }], unknown: [], names: {} }
  assert.match(printed(word, reply, 0, input), /Dry run. Nothing sent.[\s\S]*mentioned as @ALPHA-01/)
})

test('messaging: suggestions put active holders first and omit ambiguous names', () => {
  const card = (callsign: string, id: string, onDuty: boolean) => ({ callsign, lineage: [{ id }], onDuty }) as Card
  assert.deepEqual(suggestionNames([
    card('ALPHA-01', 'a', false), card('ALPHA-02', 'b', false), card('ALPHA-02', 'c', false),
    card('ALPHA-03', 'd', false), card('ALPHA-03', 'e', true),
  ]), ['ALPHA-03', 'ALPHA-01'])
})

test('messaging: cooldown reads, parses seconds and minutes, resets and rejects invalid durations', () => {
  const word = MESSAGING_WORDS.find((w) => w.word === 'cooldown')!
  const request = (duration: string) => requestOf(word, { duration }, '/')
  assert.deepEqual(requestOf(word, {}, '/'), { t: 'read', path: '/messaging/cooldown' })
  const write = (seconds: number | null) => ({ t: 'verb', verb: 'messaging/set-cooldown', body: { seconds } })
  assert.deepEqual(request('10m'), write(600))
  assert.deepEqual(request('15s'), write(15))
  assert.deepEqual(request('default'), write(null))
  assert.equal(request('-1m').t, 'bad')
})

/** A system root's messaging folder holding the fixture as December's file. */
const logDir = (fixture?: string) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'messaging-'))
  if (fixture) copyFileSync(path.join(FIXTURES, fixture), path.join(dir, '2026-12.jsonl'))
  return dir
}

/** A clock reading each instant once, in order. */
const clock = (...instants: string[]) => () => new Date(instants.shift()!)

const draftOf = ({ n, at, ...draft }: Fact) => draft as Draft

const pendingOf = (facts: Fact[], w: string) => pending(fold(asLines(facts)), w)

test('M078: follows reach while they hold, an address reaches without one, a reply reaches the author it answers, and acks clear only the author', () => {
  const facts = fixtureFacts('m078.jsonl')
  const at = (n: number) => pendingOf(facts.slice(0, n), M).map(({ m }) => m)
  assert.deepEqual([at(5), at(7), at(9), at(10), at(11)], [[5], [5, 7], [5, 7], [5, 7, 10], [10]])
  assert.deepEqual(pendingOf(facts.slice(0, 10), M), [
    { m: 5, reasons: ['follow channel:1', 'follow thread:2'] },
    { m: 7, reasons: ['follow thread:2'] },
    { m: 10, reasons: ['to'] },
  ])
  assert.deepEqual(pendingOf(facts, S), [{ m: 11, reasons: ['reply'] }])
  const state = fold(asLines(facts))
  const successor = '20261223-100000-0a0b'
  assert.deepEqual([thread(state, 2, { after: 0, limit: 50 }), pending(state, successor)], [[2, 5, 7, 9, 10, 11], []])
  assert.deepEqual([clearedAt(state, 5, M), clearedAt(state, 7, M), clearedAt(state, 10, M)], [Date.parse(facts[10].at), Date.parse(facts[10].at), undefined])
  for (const w of [M, S, 'user']) assert.deepEqual(state.involved.get(w) ?? [], [...state.msgs].filter(([, msg]) => msg.w === w || msg.reach.has(w)).map(([n]) => n))
  const acked = fold(asLines([...facts, { n: 12, at: '2026-12-21T11:11:00.000Z', t: 'ack', by: M, w: M, ids: [10] }]))
  assert.equal(clearedAt(acked, 10, M), Date.parse('2026-12-21T11:11:00.000Z'))
})

test("a reply in a thread a worker opened in its own inbox reaches it once for each reason, as a direct message's owner and author both", () => {
  const facts: Fact[] = [
    { n: 1, at: '2026-12-21T12:00:00.000Z', t: 'post', by: M, w: M, home: `inbox:${M}`, text: 'Notes to self.' },
    { n: 2, at: '2026-12-21T12:01:00.000Z', t: 'reply', by: S, w: S, re: 1, text: 'Seen.' },
  ]
  assert.deepEqual(enriched(fold(asLines(facts)), facts[1]).reach, { [M]: ['direct', 'reply'] })
})

test('a reaction already in the log clears the message for whoever reacted, only for them, and taking it back clears nothing again', () => {
  const at = (n: number) => `2026-12-21T12:0${n - 12}:00.000Z`
  const facts: Fact[] = [
    ...fixtureFacts('m078.jsonl'),
    { n: 12, at: at(12), t: 'post', by: S, w: S, home: 'channel:1', text: 'Rerun passed.', to: [M, 'user'] },
    { n: 13, at: at(13), t: 'react', by: 'user', w: 'user', m: 12, emoji: '👍' },
    { n: 14, at: at(14), t: 'react', by: M, w: M, m: 10, emoji: '👀' },
    { n: 15, at: at(15), t: 'unreact', by: M, w: M, m: 10, emoji: '👀' },
  ]
  const at13 = fold(asLines(facts.slice(0, 13)))
  assert.deepEqual([pending(at13, 'user'), pending(at13, M).map(({ m }) => m)], [[], [10, 12]])
  assert.deepEqual(pendingOf(facts.slice(0, 14), M).map(({ m }) => m), [12])
  assert.deepEqual([pendingOf(facts, M).map(({ m }) => m), pendingOf(facts, S).map(({ m }) => m)], [[12], [11]])
  const all = fold(asLines(facts))
  assert.deepEqual([clearedAt(all, 12, 'user'), clearedAt(all, 10, M), clearedAt(all, 12, M)], [Date.parse(at(13)), Date.parse(at(14)), undefined])
})

test('a label is held once per word: set again it is replaced in place, any caller takes it off, and setting it clears only the setter', () => {
  const at = (n: number) => `2026-12-21T12:0${n - 12}:00.000Z`
  const commit = { t: 'link' as const, href: 'https://example.com/commit/a1' }
  const facts: Fact[] = [
    ...fixtureFacts('m078.jsonl'),
    { n: 12, at: at(12), t: 'label', by: M, w: M, m: 10, word: 'Landed', ref: { t: 'link', href: 'https://example.com/commit/old' } },
    { n: 13, at: at(13), t: 'label', by: 'user', w: 'user', m: 10, word: 'On hold' },
    { n: 14, at: at(14), t: 'label', by: S, w: S, m: 10, word: 'Landed', ref: commit },
    { n: 15, at: at(15), t: 'unlabel', by: M, w: M, m: 10, word: 'On hold' },
  ]
  const labelsAt = (n: number) => [...(fold(asLines(facts.slice(0, n))).labels.get(10) ?? [])]
  assert.deepEqual(labelsAt(13), [['Landed', { w: M, at: at(12), ref: { t: 'link', href: 'https://example.com/commit/old' } }], ['On hold', { w: 'user', at: at(13) }]])
  assert.deepEqual(labelsAt(15), [['Landed', { w: S, at: at(14), ref: commit }]])
  assert.deepEqual([pendingOf(facts.slice(0, 11), M).map(({ m }) => m), pendingOf(facts, M).map(({ m }) => m)], [[10], []])
  const state = fold(asLines(facts))
  assert.equal(clearedAt(state, 10, M), Date.parse(at(12)))
  const stamp = { n: 16, at: at(16), by: S, w: S }
  assert.equal(check(state, { ...stamp, t: 'unlabel', m: 10, word: 'On hold' }, world)?.code, 'inactive')
  assert.equal(check(state, { ...stamp, t: 'label', m: 99, word: 'Landed' }, world)?.code, 'unknown')
  assert.equal(check(state, { ...stamp, t: 'label', m: 10, word: 'Seen', ref: { t: 'message', m: 99 } }, world)?.code, 'unknown')
})

test('the writer refuses what the log can’t take, and takes an ack of what reached the author already cleared', () => {
  const state = fold(asLines(fixtureFacts('m078.jsonl')))
  const stamp = { n: 12, at: '2026-12-21T12:00:00.000Z' }
  assert.equal(check(state, { ...stamp, t: 'follow', by: S, w: S, on: 'thread:5' }, world)?.code, 'not-root')
  assert.equal(check(state, { ...stamp, t: 'ack', by: S, w: S, ids: [9] }, world)?.code, 'never-reached')
  assert.equal(check(state, { ...stamp, t: 'ack', by: M, w: M, ids: [5] }, world), undefined)
  assert.equal(check(state, { ...stamp, t: 'post', by: S, w: S, home: `inbox:${M2}`, text: 'hi' }, world)?.code, 'not-worker')
  assert.equal(check(state, { ...stamp, t: 'post', by: 'user', w: 'user', home: `inbox:${M}`, text: 'hi' }, world)?.code, 'not-yours')
})

test("a subject home is an own kind a running extension declares threads on, whole; the tower's own kinds are refused with their talk's home", () => {
  const state = fold(asLines(fixtureFacts('m078.jsonl')))
  const stamp = { n: 12, at: '2026-12-21T12:00:00.000Z', by: S, w: S }
  const review = 'reviews.thread:floor:lab/lab/odin-42'
  const posted = (home: string) => check(state, { ...stamp, t: 'post', home, text: 'hi' }, world)
  const followed = (on: string) => check(state, { ...stamp, t: 'follow', on }, world)
  assert.equal(posted(review), undefined)
  assert.equal(followed(review), undefined)
  assert.equal(authorFollow(state, { ...stamp, t: 'post', home: review, text: 'hi' } as Fact & { t: 'post' }), undefined)
  const refused = (r: ReturnType<typeof check>) => [r?.code, r?.message]
  assert.deepEqual(refused(posted(`${review}#risks`)), ['not-home', `${review}#risks is no home: a subject home is the subject whole, so post at ${review} and link the place in the words`])
  assert.deepEqual(refused(posted('pr-status.pr:board/github.com/acme/widgets/412')), [
    'not-home',
    'pr-status.pr:board/github.com/acme/widgets/412 is no home: no running extension declares threads on pr-status.pr. Post at a channel, linking it in the words as [its name](tower:pr-status.pr:board/github.com/acme/widgets/412)',
  ])
  assert.deepEqual(refused(followed(`card:${M2}`)), ['not-home', `card:${M2} is no home: a card's talk is its worker's inbox, inbox:${M}`])
  assert.deepEqual(refused(posted('doc-copy:rich-30/lab/lab/notes/plan.md')), ['not-home', "doc-copy:rich-30/lab/lab/notes/plan.md is no home: a copy's talk is its document's, one for every checkout: post at doc:lab/lab/notes/plan.md"])
  assert.equal(posted('floor:lab')?.message, 'floor:lab is no home: a floor\'s talk is a channel: post at one (`tower m channels` lists them), linking it in the words')
  assert.equal(posted('thread:5')?.message, 'thread:5 is no home: a thread is answered, so reply to m5')
  for (const typo of ['reviews.thread:floor:lab', 'reviews.thread:board/lab/odin-42', 'reviews.thread:x'])
    assert.deepEqual(refused(posted(typo)), ['malformed', `${typo} doesn't fit its kind: a reviews.thread home is reviews.thread:floor:<floor>/<entry>`])
  const off: World = { ...world, threadKinds: () => new Map() }
  assert.equal(check(state, { ...stamp, t: 'post', home: review, text: 'hi' }, off)?.code, 'not-home')
})

test('M005: a line torn by power loss is cut at open, its reply and acks gone together, and the resend gets its n', () => {
  const dir = logDir('m005-torn.jsonl')
  try {
    const writer = openWriter(dir, clock('2026-12-21T11:10:00.000Z'))
    assert.deepEqual([writer.state().last, pending(writer.state(), M).map(({ m }) => m)], [10, [5, 7, 10]])
    const resent = writer.write(draftOf(fixtureFacts('m078.jsonl')[10]), world)
    writer.close()
    assert.deepEqual(resent.t === 'written' && resent.fact.n, 11)
    assert.equal(readFileSync(path.join(dir, '2026-12.jsonl'), 'utf8'), readFileSync(path.join(FIXTURES, 'm078.jsonl'), 'utf8'))
  } finally {
    rmSync(dir, { recursive: true })
  }
})

test('live state is cold state: the writer prints the log line for line, and a fold of what it wrote holds what it held', () => {
  const dir = logDir()
  try {
    const facts = fixtureFacts('m078.jsonl')
    const writer = openWriter(dir, clock(...facts.map((f) => f.at)))
    for (const fact of facts) assert.equal(writer.write(draftOf(fact), world).t, 'written')
    writer.close()
    assert.equal(readFileSync(path.join(dir, '2026-12.jsonl'), 'utf8'), readFileSync(path.join(FIXTURES, 'm078.jsonl'), 'utf8'))
    assert.deepEqual(writer.state(), fold(readLines(dir)))
  } finally {
    rmSync(dir, { recursive: true })
  }
})

const HOUR = 3_600_000

/** A session's log as folded: started at `startedAt`, ended `ran` ms later, by its own exit or the host stopping. */
const session = (id: string, startedAt: string, ran: number, ended: 'exit' | 'host-stop'): Session => {
  const header = { id, project: 'p', cwd: '/', argv: [], startedAt: Date.parse(startedAt), cols: 80, rows: 24 } satisfies SessionHeader
  const facts = initialFacts(header)
  return { header, facts: { ...facts, exitCode: 0, hostStopped: ended === 'host-stop' || undefined, state: { status: 'exited', since: ran / 1000 } } }
}

const M1 = session(M, '2026-12-21T10:00:00.000Z', 2 * HOUR, 'exit')

test('Pass 5: a session that ended while the tower was down is retired once at startup, its follows with it, and a resume follows again', () => {
  const dir = logDir('restart.jsonl')
  const reply = (text: string): Draft => ({ t: 'reply', by: S, w: S, re: 2, text })
  try {
    const endings = endingsOf([M1], new Map())
    const writer = openWriter(dir, clock('2027-01-02T09:00:00.000Z', '2027-01-02T09:01:00.000Z', '2027-01-02T09:02:00.000Z', '2026-12-31T23:00:00.000Z'))
    const retires = writer.reconcile(endings, world)
    assert.deepEqual(retires.map((r) => r.t === 'retire' && [r.n, r.session, r.end, r.ends]), [[6, M, 'exit', ['channel:1', 'thread:2']]])
    writer.write(reply('B'), world)
    writer.write({ t: 'follow', by: M2, w: M, on: 'thread:2' }, world)
    writer.write(reply('C'), world)
    writer.close()
    assert.deepEqual(pending(writer.state(), M).map(({ m }) => m), [5, 9])

    const again = openWriter(dir, clock())
    assert.deepEqual(again.reconcile(endings, world), [])
    assert.deepEqual(again.state(), writer.state())
    again.close()
    assert.deepEqual(readLines(dir).map(({ fact, month }) => [fact.n, month]), [[1, '2026-12'], [2, '2026-12'], [3, '2026-12'], [4, '2026-12'], [5, '2026-12'], [6, '2027-01'], [7, '2027-01'], [8, '2027-01'], [9, '2027-01']])
  } finally {
    rmSync(dir, { recursive: true })
  }
})

test('Pass 5, late: a follow a resume renewed before the retire landed stays, and a host stop retires nobody', () => {
  const dir = logDir('restart.jsonl')
  try {
    const M2s = session(M2, '2026-12-22T09:00:00.000Z', HOUR, 'host-stop')
    const writer = openWriter(dir, clock('2026-12-22T09:30:00.000Z', '2026-12-22T09:31:00.000Z', '2026-12-22T09:32:00.000Z'))
    writer.write({ t: 'follow', by: M2, w: M, on: 'thread:2' }, world)
    const retires = writer.reconcile(endingsOf([M1, M2s], new Map([[M2s, M1]])), world)
    assert.deepEqual(retires.map((r) => r.t === 'retire' && [r.session, r.ends]), [[M, ['channel:1']]])
    writer.write({ t: 'reply', by: S, w: S, re: 2, text: 'C' }, world)
    writer.close()
    assert.deepEqual(pending(writer.state(), M), [{ m: 5, reasons: ['follow channel:1', 'follow thread:2'] }, { m: 8, reasons: ['follow thread:2'] }])
  } finally {
    rmSync(dir, { recursive: true })
  }
})

test('a log missing a line names its file and where it breaks, never reads as a shorter log', () => {
  const dir = logDir()
  try {
    const lines = readFileSync(path.join(FIXTURES, 'm078.jsonl'), 'utf8').split('\n')
    writeFileSync(path.join(dir, '2026-12.jsonl'), [...lines.slice(0, 4), ...lines.slice(5)].join('\n'))
    assert.throws(() => readLines(dir), { message: 'Inbox incomplete: messaging/2026-12.jsonl breaks after n 4: the next line is n 6' })
  } finally {
    rmSync(dir, { recursive: true })
  }
})

test("a session settles into its worker once it has entered a conversation, or at once when it is Claude's and resumes none", () => {
  const launched = (runtime: string | undefined, argv: string[], entered: boolean): Session => {
    const header = { id: M2, project: 'p', cwd: '/', argv, startedAt: 0, cols: 80, rows: 24, ...(runtime && { runtime }) } satisfies SessionHeader
    const facts = initialFacts(header)
    return { header, facts: { ...facts, conversations: (entered ? [{ id: 'c0' }] : []) as typeof facts.conversations } }
  }
  assert.deepEqual(
    [
      isSettled(launched(undefined, ['claude', '--name', 'ODIN-07'], false)),
      isSettled(launched(undefined, ['claude', '--resume', 'c0'], false)),
      isSettled(launched(undefined, ['claude', '--resume', 'c0'], true)),
      isSettled(launched('codex', ['codex', 'resume', 't0'], false)),
      isSettled(launched('codex', ['codex'], false)),
      isSettled(launched('codex', ['codex', 'resume', 't0'], true)),
      isSettled(launched('opencode', ['opencode', '--session', 's0'], false)),
      isSettled(launched('opencode', ['opencode'], true)),
    ],
    [true, false, true, false, false, true, false, true],
  )
})

test("the user's message to a worker, posted in their own inbox to it, is their direct conversation from either side", () => {
  const C = '20261221-090000-0c0c'
  const at = '2026-12-21T11:00:00.000Z'
  const facts: Fact[] = [
    { n: 1, at, t: 'post', by: 'user', w: 'user', home: 'inbox:user', text: 'please look at the schema', to: [M] },
    { n: 2, at, t: 'reply', by: M, w: M, re: 1, text: 'on it' },
    { n: 3, at, t: 'post', by: C, w: C, home: 'inbox:user', text: 'seed data is untouched' },
  ]
  const state = fold(asLines(facts))
  const page = { after: 0, limit: 50 }
  assert.deepEqual([pairOf(state, 'user', M, page), pairOf(state, M, 'user', page), pairOf(state, 'user', C, page)], [[1, 2], [1, 2], [3]])
  assert.deepEqual(pendingOf(facts, 'user').map(({ m }) => m), [2, 3])
})

test("H2: a thread's author at a channel or a document follows it: a worker that opened it, the user that wrote in it at all", () => {
  const C = '20261221-090000-0c0c'
  const at = '2026-12-21T11:00:00.000Z'
  const post = (n: number, w: string, home: string) => ({ n, at, t: 'post', by: w, w, home, text: `m${n}` }) as Fact & { t: 'post' }
  const reply = (n: number, w: string, re: number) => ({ n, at, t: 'reply', by: w, w, re, text: `m${n}` }) as Fact & { t: 'reply' }
  const facts: Fact[] = [{ n: 1, at, t: 'channel', by: 'user', w: 'user', name: 'migration', about: 'the migration' }]
  const followOf = (m: Fact & { t: 'post' | 'reply' }) => {
    facts.push(m)
    const follow = authorFollow(fold(asLines(facts)), m)
    if (follow) facts.push({ n: m.n + 1, at, ...follow } as Fact)
    return follow?.on
  }
  assert.equal(followOf(post(2, S, 'channel:1')), 'thread:2')
  assert.equal(followOf(reply(4, M, 2)), undefined)
  assert.equal(followOf(reply(5, C, 4)), undefined)
  assert.deepEqual(pendingOf(facts, S), [
    { m: 4, reasons: ['follow thread:2', 'reply'] },
    { m: 5, reasons: ['follow thread:2'] },
  ])
  assert.deepEqual([followOf(reply(6, 'user', 5)), followOf(reply(8, 'user', 4))], ['thread:2', undefined])
  assert.deepEqual(pendingOf(facts, 'user'), [])
  assert.equal(followOf(reply(9, M, 2)), undefined)
  assert.deepEqual(pendingOf(facts, 'user').map(({ m, reasons }) => [m, reasons]), [[9, ['follow thread:2']]])
  const state = fold(asLines(facts))
  const at6 = (w: string, home: string) => authorFollow(state, post(10, w, home))?.on
  assert.deepEqual([at6(S, 'inbox:user'), at6(S, `inbox:${M}`), at6('x:lab', 'channel:1'), at6('user', 'doc:the-tower/the-tower/kb/x.md'), at6(M, 'path:/etc/hosts')], [undefined, undefined, undefined, 'thread:10', 'thread:10'])
})

test('documentHome matches checkouts on real paths, keeps linked files in their checkout, and leaves path: homes unresolved', () => {
  const checkouts: Checkout[] = [{ floor: 'lab', repo: 'lab', root: '/private/tmp/sandbox/lab' }]
  const via = (file: string, inDir: string, target = inDir) => documentHome(absolutePath(file, '/Users/u'), inDir, target, checkouts)
  assert.deepEqual(
    [
      via('/tmp/sandbox/lab/README.md', '/private/tmp/sandbox/lab/README.md'),
      via('/private/tmp/sandbox/lab/README.md', '/private/tmp/sandbox/lab/README.md'),
      via('/tmp/sandbox/lab/.worktrees/w1/README.md', '/private/tmp/sandbox/lab/.worktrees/w1/README.md'),
      via('~/link-to-lab/README.md', '/private/tmp/sandbox/lab/README.md'),
      via('/tmp/sandbox/lab/docs/shared.md', '/private/tmp/sandbox/lab/docs/shared.md', '/Users/u/notes/shared.md'),
      via('/tmp/sandbox/lab/.worktrees/w1/docs/shared.md', '/private/tmp/sandbox/lab/.worktrees/w1/docs/shared.md', '/Users/u/notes/shared.md'),
      via('/tmp/sandbox/lab/CLAUDE.md', '/private/tmp/sandbox/lab/CLAUDE.md', '/private/tmp/sandbox/lab/AGENTS.md'),
      via('~/shortcut.md', '/Users/u/shortcut.md', '/private/tmp/sandbox/lab/README.md'),
      via('/tmp/outside.md', '/private/tmp/outside.md'),
      via('~/outside-link.md', '/Users/u/outside-link.md', '/Users/u/real/outside.md'),
    ],
    [
      'doc:lab/lab/README.md',
      'doc:lab/lab/README.md',
      'doc:lab/lab/README.md',
      'doc:lab/lab/README.md',
      'doc:lab/lab/docs/shared.md',
      'doc:lab/lab/docs/shared.md',
      'doc:lab/lab/CLAUDE.md',
      'doc:lab/lab/README.md',
      'path:/tmp/outside.md',
      'path:/Users/u/outside-link.md',
    ],
  )
})

test('a mention is an @ at the start of a word naming a callsign, the user or a worker key, outside code', () => {
  assert.deepEqual(mentionsIn('Hello @HERMES-43 are you there?'), ['HERMES-43'])
  assert.deepEqual(mentionsIn('cc @user. And **@ODIN-07** (@TYR-12) @20261220-225439-860a'), ['user', 'ODIN-07', 'TYR-12', '20261220-225439-860a'])
  assert.deepEqual(mentionsIn('@ODIN-07 then @ODIN-07 again'), ['ODIN-07'], 'each word once')
  assert.deepEqual(mentionsIn("@ODIN-07's turn, @ODIN-07-x"), ['ODIN-07'], 'a word that runs on past the number is none')
  assert.deepEqual(mentionsIn('a@b.com, foo@HERMES-43, ./@ODIN-07, path/@ODIN-07'), [], 'inside a word or a path is none')
  assert.deepEqual(mentionsIn('@types/node, @HERMES, @node-24, @vue-3 and @hermes-43 name no worker'), [], 'a callsign is in capitals, as minted')
  assert.deepEqual(mentionsIn('[@ODIN-07](https://example.com/) and <https://example.com/@TYR-12>'), [], "a link's words are the link's")
  assert.deepEqual(mentionsIn('`@HERMES-43` and\n```\n@ODIN-07\n```'), [], 'code names a worker without addressing it')
})

test("a message's addressees are each worker once, its author never: a self-mention addresses no one", () => {
  assert.equal(addresseesOf(S, [S]), undefined, 'quoting one\'s own callsign')
  assert.deepEqual(addresseesOf(S, [M, S, M, 'user']), [M, 'user'])
  assert.deepEqual(addresseesOf('user', ['user', M]), [M])
  assert.equal(addresseesOf(S, []), undefined)
})

test("a reply reaches everyone on its thread's root to list (never its own author), not a later reply's --to, and keeps reaching one retired", () => {
  const C = '20261221-090000-0c0c'
  const D = '20261221-090500-0d0d'
  const at = '2026-12-21T12:00:00.000Z'
  const facts: Fact[] = [
    { n: 1, at, t: 'channel', by: 'user', w: 'user', name: 'wave', about: 'wave talk' },
    { n: 2, at, t: 'post', by: S, w: S, home: 'channel:1', text: 'start', to: [M, C] },
    { n: 3, at, t: 'follow', by: S, w: S, on: 'thread:2' },
    // Replier on the root's list: reaches the other on root's to list and the root's author, never itself.
    { n: 4, at, t: 'reply', by: M, w: M, re: 2, text: 'from M', ack: [2] },
    // A later reply adds a --to (D): reaches D for that reply only, plus root's list (M, not C) and root's follower (S).
    { n: 5, at, t: 'reply', by: C, w: C, re: 4, text: 'bringing D in', to: [D], ack: [2, 4] },
    // A follow-up after that does not keep D from m5's --to, only root's to list (M, C).
    { n: 6, at, t: 'reply', by: S, w: S, re: 2, text: 'author follow-up' },
    // Retiring C ends follows, not root-to reach: replies still reach C and wait in C's pending.
    { n: 7, at, t: 'retire', by: 'tower', w: C, session: C, end: 'exit' },
    { n: 8, at, t: 'reply', by: M, w: M, re: 6, text: 'after C went home', ack: [5, 6] },
    // The user replying to their own direct message reaches everyone on its to list.
    { n: 9, at, t: 'post', by: 'user', w: 'user', home: 'inbox:user', text: 'both look', to: [M, C] },
    { n: 10, at, t: 'reply', by: 'user', w: 'user', re: 9, text: 'one more thing' },
    { n: 11, at, t: 'reply', by: M, w: M, re: 9, text: 'on it' },
  ]
  const state = fold(asLines(facts))
  const reachOfN = (n: number) => enriched(state, facts[n - 1]!).reach
  assert.deepEqual(reachOfN(4), { [S]: ['follow thread:2', 'reply'], [C]: ['to'] })
  assert.deepEqual(reachOfN(5), { [S]: ['follow thread:2'], [D]: ['to'], [M]: ['to', 'reply'] })
  assert.deepEqual(reachOfN(6), { [M]: ['to'], [C]: ['to'] })
  assert.deepEqual(reachOfN(8), { [S]: ['follow thread:2', 'reply'], [C]: ['to'] })
  assert.deepEqual(reachOfN(10), { [M]: ['to'], [C]: ['to'] })
  assert.deepEqual(reachOfN(11), { user: ['direct', 'reply'], [C]: ['to'] })
  assert.deepEqual(pending(state, C).map(({ m }) => m), [6, 8, 9, 10, 11])
  assert.deepEqual(pending(state, D).map(({ m }) => m), [5])
})

test("messaging: a message's x block off the shape its place declares, or where it declares none, is refused from the rule's tower on and warned below", () => {
  const shape = { type: 'object', required: ['verdict'], properties: { verdict: { enum: ['ship', 'rethink'] } } }
  const manifest = (tower: string): Manifest => ({ id: 'reviews', version: '1.0', title: 'Reviews', requires: { tower }, verbs: { verdict: { input: {}, reply: {}, scope: 'system', message: shape } } }) as Manifest
  const at = (tower: string) => (cap: string): Provider | undefined => (cap === 'reviews' ? { id: 'reviews', manifest: manifest(tower) } : undefined)
  const verdict = { cap: 'reviews', at: 'verbs.verdict' }
  const now = at(MESSAGE_SHAPES)
  assert.deepEqual(blockRulings({ reviews: { verdict: 'ship' } }, verdict, now), [], 'a block on its shape, from its place')
  assert.deepEqual(blockRulings({ reviews: { verdict: 'maybe' } }, verdict, now).map((r) => r.t === 'refused' && r.error.code), ['invalid'])
  assert.deepEqual(blockRulings({ reviews: { verdict: 'ship' } }, { cap: 'reviews', at: 'verbs.note' }, now).map((r) => r.t === 'refused' && r.error.code), ['invalid'], 'a place declaring no message writes none')
  const old = blockRulings({ reviews: { verdict: 'maybe' } }, verdict, at('2.0'))
  assert.deepEqual(old.map((r) => r.t === 'warned' && [r.id, r.path]), [['reviews', 'verbs.verdict.message']])
  assert.deepEqual(blockRulings({ reviews: { verdict: 'ship' } }, { cap: 'chime', at: 'start' }, at('2.0')).map((r) => r.t === 'refused' && r.error.code), ['refused'], 'whatever its manifest requires, no other code writes it')
})

test("messaging: a message's x block reads typed only when its capability's code wrote it on its place's shape, untyped before the rule, and the message reads either way", () => {
  const shape = { type: 'object', required: ['verdict'], properties: { verdict: { enum: ['ship', 'rethink'] } } }
  const manifest = { id: 'reviews', version: '1.0', title: 'Reviews', requires: { tower: MESSAGE_SHAPES }, verbs: { verdict: { input: {}, reply: {}, scope: 'system', message: shape } } } as Manifest
  const providerOf = (cap: string): Provider | undefined => (cap === 'reviews' ? { id: 'reviews', manifest } : undefined)
  const as = { cap: 'reviews', at: 'verbs.verdict' }
  assert.deepEqual(messageBlock({ x: { reviews: { verdict: 'ship' } }, as }, 'reviews', schemasOf(providerOf)), { t: 'checked', block: { verdict: 'ship' } })
  assert.deepEqual(messageBlock({ x: { reviews: { verdict: 'maybe' } }, as }, 'reviews', schemasOf(providerOf)), { t: 'ignored', why: 'off-shape' })
  assert.deepEqual(messageBlock({ x: { reviews: { verdict: 'ship' } }, as: { cap: 'reviews', at: 'verbs.gone' } }, 'reviews', schemasOf(providerOf)), { t: 'ignored', why: 'undeclared' }, 'a place its manifest no longer declares')
  assert.deepEqual(messageBlock({ x: { reviews: { verdict: 'ship' } }, as: { cap: 'pulse', at: 'start' } }, 'reviews', schemasOf(providerOf)), { t: 'ignored', why: 'elsewhere' })
  assert.deepEqual(messageBlock({ x: { reviews: { verdict: 'ship' } }, as }, 'reviews', schemasOf(() => undefined)), { t: 'ignored', why: 'not-running' })
  assert.deepEqual(messageBlock({ x: { reviews: { verdict: 'ship' } }, via: ['reviews/verdict'] }, 'reviews', schemasOf(providerOf)), { t: 'unchecked', block: { verdict: 'ship' }, via: ['reviews/verdict'] }, 'before the rule, left to the reader\'s via check')
  assert.equal(messageBlock({ x: {} }, 'reviews', schemasOf(providerOf)), undefined, 'no block')
})
