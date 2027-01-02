/**
 * The renderer API end to end: the tower server (`src/tower/server.ts`) booted as its own process on a throwaway system
 * root, read and driven over HTTP. No host or terms daemon runs: the one session is a log written into the root, which
 * is all the session reads need.
 *
 * Every test shares the one tower and its root, and they run in file order, each reading what the earlier ones left:
 * pulse's beats are counted from the first beat on lab, the workers earlier tests hired stay on lab under its
 * `hiring` limit, and a note appended to a desk thread moves the numbers of the notes after it. A test moved, cut or
 * added can shift what a later one reads.
 */
import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, closeSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { inspect, isDeepStrictEqual } from 'node:util'
import { after, before, test } from 'node:test'
import { z } from 'zod'
import { ApiError, BOARD_SUMMARY, callerHeaders, ROUTES, type Replies, type Verb } from '../src/shared/api.ts'
import boardSchema from '../src/shared/board.schema.json' with { type: 'json' }
import { fonts } from '../src/shared/design.ts'
import { reviewerOf } from '../extensions/reviews/client/reviews.ts'
import type { Review } from '../extensions/reviews/round-reads.ts'
import { BUNDLED, type Adds } from '../src/shared/extensions.ts'
import type { BoardMsg, ChangeMsg, Reads, ScreenMsg } from '../src/shared/shelf-page.ts'
import { changedBoard } from '../src/shared/board-patch.ts'
import type { Card } from '../src/bridge/board.ts'
import { messageData } from '../src/sse.ts'
import { CORE_VIEWS_DIR, sourceUrl, libraryUrls, SERVER_ONLY } from '../src/tower/served.ts'
import type { Library } from './library.ts'
import { bundledClient } from '../src/extensions.ts'
import { decide, floorPolicies, standing } from '../extensions/policies/client/policies.ts'
import { slotWords } from '../src/shared/slots.ts'
import { callsignsOf } from '../src/shared/model.ts'
import { tagOf } from '../src/shared/tags.ts'
import { isObject } from '../src/system.ts'
import { callsOf, verbsOf } from './actions.ts'
import { hostRequest } from '../src/machine.ts'
import { systemPaths } from '../src/shared/paths.ts'
import { SESSION as FAKE_CLAUDE } from '../scripts/sandbox-session.ts'

/**
 * A zone of whole hours where now is about noon. The board keeps a finished card only while it started that local day
 * (`onBoard`), and sessions are seeded minutes before now: in this zone, they always started today.
 */
const noonZone = (now: number) => {
  const behind = new Date(now).getUTCHours() - 12
  return behind === 0 ? 'Etc/GMT' : `Etc/GMT${behind > 0 ? '+' : '-'}${Math.abs(behind)}`
}
process.env.TZ = noonZone(Date.now())

const REPO = path.join(import.meta.dirname, '..')
const ROOT = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'tower-api-')))
const HUB = path.join(ROOT, 'lab')
/** A floor that keeps no review threads. */
const BARE = path.join(ROOT, 'bare')
const RENDERER = path.join(ROOT, 'renderer')
const SESSION = '20261004-210927-2c96'
/** A worker with a saved conversation in the hub's main checkout, whose work a reviewer can be hired on. */
const LAB_AUTHOR = '20261004-211500-a7e1'
const SHOWN = path.join(HUB, 'report', 'index.html')
/** A worker that showed a markdown report among links and a FIFO, and an html page beside a link out of its folder. */
const REPORTER = '20261004-212000-5d3b'
const NOTES = path.join(ROOT, 'notes')
const FIXTURES = path.join(REPO, 'test', 'fixtures', 'extensions')
/** The extensions run from copies in the root, so a test edits their code. */
const EXTENSIONS = path.join(ROOT, 'extensions')
const PULSE = path.join(EXTENSIONS, 'pulse')
const CHIME = path.join(EXTENSIONS, 'chime')
const TALLY = path.join(EXTENSIONS, 'tally')
const ROLES = path.join(EXTENSIONS, 'roles')
const TYPED = path.join(EXTENSIONS, 'typed')
/** The shipped example of a writable fact and a projected fold, run in place. */
const TABLINE = path.join(REPO, 'examples', 'extensions', 'tabline')
const HANDOFF = path.join(REPO, 'examples', 'extensions', 'handoff')
const BUILDER = '# Builder\n\nBuilds what it is asked, and tests it.\n'

const BOOT_MS = 15_000

let tower: ChildProcess
let host: ChildProcess
let base: string

const gitIn = (dir: string, ...args: string[]) => execFileSync('git', ['-C', dir, '-c', 'user.name=test', '-c', 'user.email=test@localhost', ...args], { encoding: 'utf8' })
const git = (...args: string[]) => gitIn(HUB, ...args)

const POLICY = '# Nightly\n\n```json\n{"when": {"cron": ["0 3 1 1 *"]}}\n```\n\nNever started: a run waits on the user\'s approval.\n'

/** Logs whose first line holds no header, named to sort first: the tower meets them before any other log. */
const HEADLESS = '20000101-000000-dead'
const FLOORLESS = '20000101-000001-dead'

const MIN = 60_000
/** The minute the root is seeded in: the kept policies' slots are placed around it. */
const SEEDED = Math.floor(Date.now() / MIN) * MIN
/** A daily cron, read in UTC, whose slot falls at `at`'s time of day. */
const dailyAt = (at: number) => `${new Date(at).getUTCMinutes()} ${new Date(at).getUTCHours()} * * *`
const policyText = (title: string, header: object) => `# ${title}\n\n\`\`\`json\n${JSON.stringify(header)}\n\`\`\`\n\nDo the ${title.toLowerCase()}.\n`
/** A slot as the policies' facts name it: an ISO instant to the second. */
const slotIso = (at: number) => new Date(at).toISOString().replace(/\.\d{3}Z$/, 'Z')
/** The approval hash: the sha256 of the file's bytes. */
const sha = (text: string) => `sha256:${createHash('sha256').update(text).digest('hex')}`
/**
 * Policies kept, approved, offered and run before the policies extension: an approved `auto` one whose slot is ahead, an
 * `ask` one with an open offer, an approved `auto` one whose slot is due and already ran (by the seeded session), and an
 * invalid one that was approved once.
 */
const KEPT = {
  sweep: { id: 'sweep.md', slot: SEEDED + 3 * 60 * MIN, text: policyText('Sweep', { when: { cron: [dailyAt(SEEDED + 3 * 60 * MIN)], tz: 'UTC' }, start: 'auto' }) },
  triage: { id: 'triage.md', slot: SEEDED - 60 * MIN, text: policyText('Triage', { when: { cron: [dailyAt(SEEDED - 60 * MIN)], tz: 'UTC' }, live: 2 }) },
  digest: { id: 'digest.md', slot: SEEDED - MIN, text: policyText('Digest', { when: { cron: [dailyAt(SEEDED - MIN)], tz: 'UTC' }, start: 'auto', check: 'true' }) },
  broken: { id: 'broken.md', slot: 0, text: policyText('Broken', { when: { cron: ['0 9 * * 1'] }, guards: {} }) },
}
const OFFERED_AT = KEPT.triage.slot + 4_000
const RAN_AT = KEPT.digest.slot + 2_000
const CHECKED = { exit: 0, ms: 12, out: 'two to do' }

/** A project stream's month files, as the tower writes them: a header, then `[seconds into the month, code, fact]`. */
function writeStream(project: string, stream: string, facts: [at: number, code: string, fact: object][]) {
  const dir = path.join(ROOT, 'streams', 'projects', project, stream)
  mkdirSync(dir, { recursive: true })
  for (const [at, code, fact] of facts) {
    const month = Date.UTC(new Date(at).getUTCFullYear(), new Date(at).getUTCMonth(), 1)
    const file = path.join(dir, `${new Date(at).toISOString().slice(0, 7)}.jsonl`)
    if (!existsSync(file)) writeFileSync(file, JSON.stringify({ stream, startedAt: month, version: 1 }) + '\n')
    appendFileSync(file, JSON.stringify([Math.round(at - month) / 1000, code, fact]) + '\n')
  }
}

function seedPolicies() {
  for (const { id, text } of Object.values(KEPT)) writeFileSync(path.join(ROOT, 'collections', 'lab', 'policies', id), text)
  writeStream('lab', 'approvals', [
    [SEEDED - 3 * 60 * MIN, 'a', { policy: KEPT.broken.id, hash: sha('# Broken, as it was') }],
    [SEEDED - 2 * 60 * MIN, 'a', { policy: KEPT.sweep.id, hash: sha(KEPT.sweep.text) }],
    [SEEDED - 2 * 60 * MIN + 1_000, 'a', { policy: KEPT.digest.id, hash: sha(KEPT.digest.text), by: SESSION }],
  ])
  writeStream('lab', 'runs', [
    [OFFERED_AT, 's', { policy: KEPT.triage.id, hash: sha(KEPT.triage.text), slot: slotIso(KEPT.triage.slot), outcome: 'offered' }],
    [RAN_AT, 'r', { policy: KEPT.digest.id, hash: sha(KEPT.digest.text), id: SESSION, check: CHECKED, start: 'auto', slot: slotIso(KEPT.digest.slot) }],
  ])
}

/**
 * A second floor, `desk`, whose review threads were written before the reviews extension: a hub with three worktrees
 * cut from `main` (`odin-1` holding a commit, `lark-3` holding none, and `odin-1-review`, a fork of `odin-1`), a worker in
 * each, the fork's a reviewer of odin-1's, and threads on `main`, `odin-1`, `kite-2` (a checkout git no longer knows)
 * and `lark-3`'s filed by Tidy after its worker started.
 */
const DESK = path.join(ROOT, 'desk')
const DESK_STARTED = Math.floor(Date.now() / MIN) * MIN - 50 * MIN
const DESK_SESSIONS = { author: '20261004-200000-0d01', reviewer: '20261004-200100-0d02', lark: '20261004-200200-0d03', past: '20261001-090000-0d04', moved: '20261004-200300-0d05' }
const deskCallsign = callsignsOf({ projects: {} } as Parameters<typeof callsignsOf>[0])
const AUTHOR = deskCallsign(DESK_SESSIONS.author)
const REVIEWER = deskCallsign(DESK_SESSIONS.reviewer)
const localStamp = (at: number) => {
  const d = new Date(at)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`
}
const FILED_AT = localStamp(DESK_STARTED + 30 * MIN)
const FILED_ID = `lark-3@${FILED_AT.replace(' ', '-').replace(':', '')}.md`
const DESK_THREADS: Record<string, string> = {
  'main.md': `# main\n\n## Ana · ${localStamp(DESK_STARTED)} · n1\nThe main checkouts look clean.\n`,
  'odin-1.md':
    `# odin-1\n\n## Ana · ${localStamp(DESK_STARTED + MIN)} · n1\n\`desk:src/a.ts:1-2\`\n\`\`\`ts\none\ntwo\n\`\`\`\nWhy two lines?\n\n` +
    `## ${AUTHOR} · ${localStamp(DESK_STARTED + 2 * MIN)} · n2 · re n1\nOne per case.\n\n` +
    `## ${REVIEWER} · ${localStamp(DESK_STARTED + 3 * MIN)} · n3\n**fix first**: the second case has no test.\n\n` +
    `## Ana · ${localStamp(DESK_STARTED + 4 * MIN)} · n4\nAnd name the file.\n`,
  'kite-2.md': `# kite-2\n\n## Ana · ${localStamp(DESK_STARTED - 10 * MIN)} · n1\nWhere did this go?\n`,
  [FILED_ID]: `# lark-3\n\n## ${deskCallsign(DESK_SESSIONS.lark)} · ${localStamp(DESK_STARTED + 5 * MIN)} · n1\n**ship**\n`,
}
const deskGit = (...args: string[]) => execFileSync('git', ['-C', DESK, '-c', 'user.name=test', '-c', 'user.email=test@localhost', ...args], { stdio: 'ignore' })

function seedDesk() {
  mkdirSync(path.join(DESK, 'src'), { recursive: true })
  writeFileSync(path.join(DESK, 'src', 'a.ts'), 'one\n')
  execFileSync('git', ['init', '-q', '-b', 'main', DESK])
  writeFileSync(path.join(DESK, '.git', 'info', 'exclude'), '.worktrees/\n')
  deskGit('add', '.')
  deskGit('commit', '-q', '-m', 'first')
  const cut = (name: string, from: string, fields: Record<string, string>) => {
    deskGit('worktree', 'add', '-q', '-b', `tower/${name}`, path.join(DESK, '.worktrees', name), from)
    for (const [key, value] of Object.entries({ towerBase: 'main', towerName: name, ...fields })) deskGit('config', `branch.tower/${name}.${key}`, value)
  }
  cut('odin-1', 'main', {})
  writeFileSync(path.join(DESK, '.worktrees', 'odin-1', 'src', 'a.ts'), 'one\ntwo\n')
  execFileSync('git', ['-C', path.join(DESK, '.worktrees', 'odin-1'), '-c', 'user.name=test', '-c', 'user.email=test@localhost', 'commit', '-q', '-am', 'two'], { stdio: 'ignore' })
  cut('lark-3', 'main', {})
  cut('odin-1-review', 'tower/odin-1', { towerFrom: 'odin-1' })
  const ended = (id: string, cwd: string, startedAt: number, argv: string[], facts: object[] = []) => {
    const header = { id, project: 'desk', cwd, argv, startedAt, cols: 80, rows: 24 }
    const logged = facts.map((fact) => [0, 'h', fact])
    writeFileSync(path.join(ROOT, 'sessions', `${id}.jsonl`), [header, ...logged, [0.1, 'o', 'a worker\r\n'], [0.3, 'x', { exitCode: 0 }]].map((line) => JSON.stringify(line)).join('\n') + '\n')
  }
  writeFileSync(path.join(ROOT, 'sessions', `${HEADLESS}.jsonl`), `{"id":"cut sho\n${JSON.stringify([0.1, 'h', { hook_event_name: 'SessionStart', cwd: DESK }])}\n`)
  writeFileSync(path.join(ROOT, 'sessions', `${FLOORLESS}.jsonl`), 'null\n')
  ended(DESK_SESSIONS.author, path.join(DESK, '.worktrees', 'odin-1'), DESK_STARTED, ['bash'])
  ended(DESK_SESSIONS.reviewer, path.join(DESK, '.worktrees', 'odin-1-review'), DESK_STARTED + MIN, ['bash', '--', `/reviews:review ${AUTHOR}`], [
    { hook_event_name: 'tower.x.reviews.of', value: AUTHOR },
    { hook_event_name: 'tower.exempt', from: 'hiring', by: 'reviews' },
    { hook_event_name: 'tower.reports-to', callsign: AUTHOR, session: DESK_SESSIONS.author, by: 'reviews' },
  ])
  ended(DESK_SESSIONS.lark, path.join(DESK, '.worktrees', 'lark-3'), DESK_STARTED + 2 * MIN, ['bash'], [{ hook_event_name: 'tower.hire', id: DESK_SESSIONS.moved }])
  ended(DESK_SESSIONS.moved, DESK, DESK_STARTED + 3 * MIN, ['bash'], [
    { hook_event_name: 'tower.reports-to', callsign: AUTHOR, session: DESK_SESSIONS.author, by: 'tower', movedBy: DESK_SESSIONS.lark },
  ])
  const past = { id: DESK_SESSIONS.past, project: 'desk', cwd: path.join(DESK, '.worktrees', 'odin-1'), argv: ['bash'], startedAt: DESK_STARTED - 3 * 24 * 60 * MIN, cols: 80, rows: 24 }
  writeStream('desk', 'runs', [[past.startedAt - 1_000, 'r', { policy: 'sweep.md', hash: sha('# Sweep, as it was'), id: past.id, start: 'hand', slot: null }]])
  writeFileSync(path.join(ROOT, 'sessions', `${past.id}.jsonl`), [past, [0.1, 'o', 'a worker\r\n'], [0.3, 'x', { exitCode: 0 }], [0.4, 'h', { hook_event_name: 'tower.letGo' }]].map((line) => JSON.stringify(line)).join('\n') + '\n')
  const threads = path.join(ROOT, 'collections', 'desk', 'reviews')
  mkdirSync(threads, { recursive: true })
  for (const [id, text] of Object.entries(DESK_THREADS)) writeFileSync(path.join(threads, id), text)
}

/**
 * A hub that is a repo with a branch cut from `main`, a page beside a hidden file, a renderer declared by the config with
 * a hidden file below its root, a policy, and a session that showed the page and ended.
 */
function seed(port: number) {
  for (const dir of [path.join(HUB, 'report'), RENDERER, path.join(ROOT, 'sessions'), path.join(ROOT, 'collections', 'lab', 'policies'), path.join(ROOT, 'collections', 'lab', 'roles'), path.join(ROOT, 'collections', 'lab', 'roles.notes')]) mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(ROOT, 'collections', 'lab', 'roles', 'builder.md'), BUILDER)
  writeFileSync(path.join(ROOT, 'collections', 'lab', 'roles.notes', 'note.md'), '# A note\n')
  writeFileSync(SHOWN, '<!doctype html><title>report</title>')
  writeFileSync(path.join(HUB, 'report', '.secret'), 'hidden')
  writeFileSync(path.join(HUB, 'report', 'chart.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]))
  writeFileSync(path.join(RENDERER, 'index.html'), '<!doctype html><title>renderer</title>')
  writeFileSync(path.join(RENDERER, 'library.html'), '<!doctype html><html><head><title>library</title><script type="module" src="/lib/view.js"></script><script type="module" src="/lib/changes.js"></script></head></html>')
  writeFileSync(path.join(RENDERER, '.secret'), 'hidden')
  writeFileSync(path.join(ROOT, 'collections', 'lab', 'policies', 'nightly.md'), POLICY)
  mkdirSync(path.join(ROOT, 'streams', 'system', 'probe.quota'), { recursive: true })
  cpSync(path.join(REPO, 'test', 'fixtures', 'probe-quota.jsonl'), path.join(ROOT, 'streams', 'system', 'probe.quota', '2026-10.jsonl'))
  seedPolicies()
  seedDesk()
  cpSync(FIXTURES, EXTENSIONS, { recursive: true })
  writeFileSync(path.join(EXTENSIONS, 'package.json'), JSON.stringify({ type: 'module' }))
  execFileSync('git', ['init', '-q', '-b', 'main', HUB])
  git('add', '.')
  git('commit', '-q', '-m', 'first')
  git('branch', 'feature')
  git('config', 'branch.feature.towerBase', 'main')
  writeFileSync(path.join(HUB, '.git', 'info', 'exclude'), '.worktrees/\n')
  execFileSync('git', ['init', '-q', '-b', 'main', BARE])
  writeFileSync(path.join(BARE, 'README.md'), 'bare\n')
  writeFileSync(path.join(BARE, '.git', 'info', 'exclude'), '.worktrees/\n')
  gitIn(BARE, 'add', '.')
  gitIn(BARE, 'commit', '-q', '-m', 'first')
  const header = { id: SESSION, project: 'lab', cwd: HUB, argv: ['bash'], startedAt: Date.now() - 60_000, cols: 80, rows: 24 }
  const events = [
    [0.1, 'o', 'a session\r\n'],
    [0.2, 'h', { hook_event_name: 'tower.show', kind: 'file', target: SHOWN }],
    [0.25, 'h', { hook_event_name: 'tower.x.pulse.beat', value: 1 }],
    [0.3, 'x', { exitCode: 0 }],
  ]
  writeFileSync(path.join(ROOT, 'sessions', `${SESSION}.jsonl`), [header, ...events].map((line) => JSON.stringify(line)).join('\n') + '\n')
  const authored = [
    { ...header, id: LAB_AUTHOR, startedAt: Date.now() - 30_000 },
    [0.1, 'h', { hook_event_name: 'SessionStart', source: 'startup', session_id: 'c-author' }],
    [0.2, 'h', { hook_event_name: 'UserPromptSubmit', session_id: 'c-author', prompt: 'Build the report.' }],
    [0.3, 'h', { hook_event_name: 'turn.complete', answer: 'Built.' }],
    [0.4, 'x', { exitCode: 0 }],
  ]
  writeFileSync(path.join(ROOT, 'sessions', `${LAB_AUTHOR}.jsonl`), authored.map((line) => JSON.stringify(line)).join('\n') + '\n')
  seedNotes(header)
  writeConfig(port)
}

/** The notes a worker showed: a report and a page, beside links that stay in their folder and links that leave it. */
function seedNotes(header: { cwd: string; argv: string[]; cols: number; rows: number }) {
  for (const dir of [path.join(NOTES, 'img'), path.join(NOTES, '.hidden'), path.join(NOTES, 'page')]) mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(ROOT, 'secret.txt'), 'not for the tower')
  writeFileSync(path.join(NOTES, 'report.md'), '# Report\n\n![in](img/in.png)\n')
  writeFileSync(path.join(NOTES, 'img', 'in.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]))
  writeFileSync(path.join(NOTES, '.hidden', 'key.png'), 'hidden')
  symlinkSync(path.join(NOTES, 'img', 'in.png'), path.join(NOTES, 'linked.png'))
  symlinkSync(path.join(ROOT, 'secret.txt'), path.join(NOTES, 'out.png'))
  symlinkSync(path.join(NOTES, '.hidden', 'key.png'), path.join(NOTES, 'hid.png'))
  execFileSync('mkfifo', [path.join(NOTES, 'pipe.png'), path.join(NOTES, 'pipe.md')])
  writeFileSync(path.join(NOTES, 'page', 'index.html'), '<!doctype html><title>page</title>')
  symlinkSync(path.join(ROOT, 'secret.txt'), path.join(NOTES, 'page', 'asset.png'))
  mkdirSync(path.join(ROOT, 'elsewhere'))
  writeFileSync(path.join(ROOT, 'elsewhere', 'moved.md'), '# Elsewhere\n')
  symlinkSync(path.join(ROOT, 'elsewhere'), path.join(NOTES, 'swapped'))
  const shown = ['report.md', 'pipe.md', 'page/index.html', 'swapped/moved.md'].map((file, i) => [0.1 + i / 10, 'h', { hook_event_name: 'tower.show', kind: 'file', target: path.join(NOTES, file) }])
  const lines = [{ ...header, id: REPORTER, startedAt: Date.now() - 20_000 }, ...shown, [0.6, 'x', { exitCode: 0 }]]
  writeFileSync(path.join(ROOT, 'sessions', `${REPORTER}.jsonl`), lines.map((line) => JSON.stringify(line)).join('\n') + '\n')
}

function writeConfig(port: number) {
  const config = {
    runtimes: { claude: { argv: ['bash', '-c', 'printf "a worker\\r\\n"', 'worker'] } },
    port,
    hosts: ['lab.localhost'],
    retention: { days: 1 },
    renderers: { plain: { root: RENDERER } },
    extensions: { quota: { settings: { every: '1h' } }, pulse: { path: PULSE, settings: { every: 3_600_000 } }, chime: { path: CHIME }, tally: { path: TALLY }, roles: { path: ROLES }, tabline: { path: TABLINE }, typed: { path: TYPED }, handoff: { path: HANDOFF } },
    projects: {
      lab: { name: 'lab', hub: HUB, repos: [], shelf: [{ label: 'Report', html: 'report/index.html' }], hiring: { live: 0 } },
      desk: { name: 'desk', hub: DESK, repos: [], capabilities: { handoff: { off: true } } },
      bare: { name: 'bare', hub: BARE, repos: [], capabilities: { reviews: { off: true }, pulse: { off: true }, chime: { off: true }, tally: { off: true }, roles: { off: true } } },
    },
    collections: {
      drafts: { label: 'Drafts', description: 'Prompts kept for later.' },
      reviews: { label: 'Reviews', description: 'One review thread per checkout.' },
      policies: { label: 'Policies', description: 'Standing work the tower starts on a schedule.' },
    },
  }
  writeFileSync(path.join(ROOT, 'config.json'), JSON.stringify(config))
}

const freePort = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const probe = net.createServer().once('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as net.AddressInfo
      probe.close(() => resolve(port))
    })
  })

/** Git's identity for the commits the tower writes (a discard's record): HOME is the throwaway root, which has none. */
const GIT_IDENTITY = { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' }

const ENV = { PATH: process.env.PATH, HOME: ROOT, TOWER_CONFIG: path.join(ROOT, 'config.json'), TZ: process.env.TZ, ...GIT_IDENTITY }

/** The host, once its control socket answers: it owns the spawns' PTYs and writes their logs. */
const bootHost = (): Promise<ChildProcess> =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--import', 'tsx', path.join('src', 'host', 'main.ts')], { cwd: REPO, env: ENV, stdio: ['ignore', 'ignore', 'pipe'] })
    let err = ''
    child.stderr!.on('data', (chunk) => (err += chunk))
    child.once('exit', () => reject(new Error(`the host exited before it was up:\n${err}`)))
    const deadline = Date.now() + BOOT_MS
    const knock = () =>
      net
        .connect(path.join(ROOT, 'control.sock'))
        .once('connect', function (this: net.Socket) {
          this.destroy()
          resolve(child)
        })
        .once('error', () => (Date.now() > deadline ? (child.kill(), reject(new Error(`the host said nothing within ${BOOT_MS} ms:\n${err}`))) : setTimeout(knock, 50)))
    knock()
  })

/**
 * The tower on `port`, once it says it is up; `undefined` when another process took the port first. One that says
 * nothing within `BOOT_MS` is killed and fails the boot: node:test would wait on the hook forever.
 */
const boot = (port: number): Promise<ChildProcess | undefined> =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--import', 'tsx', path.join('src', 'tower', 'server.ts')], {
      cwd: REPO,
      env: ENV,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let err = ''
    const silent = setTimeout(() => child.kill(), BOOT_MS)
    child.stderr!.on('data', (chunk) => (err += chunk))
    child.stdout!.on('data', (chunk) => String(chunk).includes('tower up:') && (clearTimeout(silent), resolve(child)))
    child.once('exit', (code) => {
      clearTimeout(silent)
      if (code) console.error(`the tower exited with ${code}, its stderr ending:\n${err.slice(-4000)}`)
      if (err.includes('EADDRINUSE')) resolve(undefined)
      else reject(new Error(code === null ? `the tower said nothing within ${BOOT_MS} ms:\n${err}` : `the tower exited before it was up:\n${err}`))
    })
  })

before(async () => {
  for (let tries = 0; !tower; tries++) {
    if (tries === 3) throw new Error('no free port after 3 tries')
    const port = await freePort()
    if (tries === 0) seed(port)
    else writeConfig(port)
    const booted = await boot(port)
    if (booted) {
      tower = booted
      base = `http://127.0.0.1:${port}`
    }
  }
  host = await bootHost()
})

after(async () => {
  for (const child of [tower, host]) {
    if (!child || child.exitCode !== null) continue
    const exited = new Promise((resolve) => child.once('exit', resolve))
    child.kill()
    await exited
  }
  rmSync(ROOT, { recursive: true, force: true })
})

type Reply = { status: number; type: string; body: string; headers: http.IncomingHttpHeaders }

/**
 * Each request on a connection of its own: a test's CLI calls block this process past the tower's keep-alive, and a
 * pooled connection the tower closed meanwhile resets the next request.
 */
const request = (pathname: string, options: http.RequestOptions = {}, body?: Buffer | string): Promise<Reply> =>
  new Promise((resolve, reject) => {
    const req = http.request(`${base}${pathname}`, { agent: false, ...options }, (res) => {
      let text = ''
      res.setEncoding('utf8').on('data', (chunk) => (text += chunk))
      res.on('end', () => resolve({ status: res.statusCode!, type: String(res.headers['content-type']), body: text, headers: res.headers }))
    })
    req.on('error', reject)
    req.end(body)
  })

const get = (pathname: string) => request(pathname)

const post = (verb: string, input: unknown, headers: http.OutgoingHttpHeaders = {}) =>
  request(`/${verb}`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json', ...headers } }, JSON.stringify(input))

/** A verb's reply, checked against the verb's reply schema. */
async function command<V extends Verb>(verb: V, input: unknown): Promise<Replies[V]> {
  const reply = await post(verb, input)
  assert.equal(reply.status, 200, reply.body)
  return ROUTES[verb].reply.parse(JSON.parse(reply.body)) as Replies[V]
}

/** The first event of an SSE stream, its connection then closed. */
const firstEvent = (pathname: string): Promise<unknown> =>
  new Promise((resolve, reject) => {
    const req = http.get(`${base}${pathname}`, { agent: false }, (res) => {
      if (res.headers['content-type'] !== 'text/event-stream') return reject(new Error(`${pathname}: ${res.statusCode} ${res.headers['content-type']}`))
      let text = ''
      res.setEncoding('utf8').on('data', (chunk) => {
        text += chunk
        const line = /^data: (.*)\n/m.exec(text)
        if (!line) return
        resolve(JSON.parse(line[1]))
        req.destroy()
      })
    })
    req.on('error', reject)
  })

/**
 * A board stream held open once its first event came, and its close: while one is open, git is read only as its changes
 * settle, so a board can come before the tower has read what the test just did in git.
 */
const heldBoard = (): Promise<() => void> =>
  new Promise((resolve, reject) => {
    const req = http.get(`${base}/board`, { agent: false }, (res) => res.setEncoding('utf8').once('data', () => resolve(() => req.destroy())))
    req.on('error', reject)
  })

const errorCode = (reply: Reply): string => ApiError.parse(JSON.parse(reply.body)).code

test("server: a log that lost its header costs its own session: the tower starts, it reads broken in its floor's archive, and its reads answer", async () => {
  const lost = (JSON.parse((await get('/archive/desk')).body) as { id: string; attention: string; broken?: { message: string } }[]).find((c) => c.id === HEADLESS)!
  assert.equal(lost.attention, 'broken')
  assert.match(lost.broken!.message, /^its first line isn't JSON/)
  assert.equal((await get(`/conversations/${HEADLESS}`)).status, 200)
  assert.equal((await get(`/conversations/${FLOORLESS}`)).status, 404)
  assert.equal((await get(`/timeline/${HEADLESS}`)).status, 200)
})

test('server: one board event is a BoardMsg by the committed schema', async () => {
  const msg = await firstEvent('/board')
  const parsed = z.fromJSONSchema(boardSchema as z.core.JSONSchema.JSONSchema).safeParse(msg)
  if (!parsed.success) assert.fail(z.prettifyError(parsed.error))
  assert.ok('board' in (msg as object), JSON.stringify(msg).slice(0, 400))
})

test('server: /board/changes sends the whole board, then a change that turns it into the next board', async () => {
  const viewer = 'changes-viewer-01'
  const events: (BoardMsg | ChangeMsg)[] = []
  let heard = () => {}
  const req = http.get(`${base}/board/changes?viewer=${viewer}`, { agent: false }, (res) => {
    let text = ''
    res.setEncoding('utf8').on('data', (chunk) => {
      text += chunk
      for (let end = text.indexOf('\n\n'); end >= 0; end = text.indexOf('\n\n')) {
        const data = messageData(text.slice(0, end))
        text = text.slice(end + 2)
        if (data === undefined) continue
        events.push(JSON.parse(data))
        heard()
      }
    })
  })
  const nth = (n: number) => new Promise<void>((resolve) => (heard = () => events.length >= n && resolve(), heard()))
  try {
    await nth(1)
    const first = events[0]!
    assert.ok('board' in first, JSON.stringify(first).slice(0, 400))
    await command('viewer/active', { viewer })
    let board = first.board
    for (let n = 2; board.viewers.active !== viewer; n++) {
      await nth(n)
      const next = events[n - 1]!
      assert.ok('change' in next, JSON.stringify(next).slice(0, 400))
      board = changedBoard(board, next.change)
    }
    const kept = (Object.keys(board) as (keyof typeof board)[]).filter((k) => isDeepStrictEqual(board[k], first.board[k]))
    assert.ok(kept.length > 0 && kept.every((k) => board[k] === first.board[k]), 'an unchanged part keeps its identity')
    const { board: now } = (await firstEvent('/board')) as Extract<BoardMsg, { board: unknown }>
    assert.deepEqual(board.viewers, now.viewers)
  } finally {
    req.destroy()
  }
})

/** A `/board/changes` stream's events as they come, each with its id, until closed. */
const changeStream = (pathname: string) => {
  const events: { id: string | undefined; msg: BoardMsg | ChangeMsg }[] = []
  let heard = () => {}
  const req = http.get(`${base}${pathname}`, { agent: false }, (res) => {
    let text = ''
    res.setEncoding('utf8').on('data', (chunk) => {
      text += chunk
      for (let end = text.indexOf('\n\n'); end >= 0; end = text.indexOf('\n\n')) {
        const block = text.slice(0, end)
        text = text.slice(end + 2)
        const data = messageData(block)
        if (data === undefined) continue
        events.push({ id: /^id: (.*)$/m.exec(block)?.[1], msg: JSON.parse(data) })
        heard()
      }
    })
  })
  const until = (done: () => boolean) => new Promise<void>((resolve) => (heard = () => done() && resolve(), heard()))
  return { events, until, close: () => req.destroy() }
}

test('server: /board/changes reopened with the id of a board it held is sent the changes since, which make the board a fresh stream starts with', async () => {
  const viewer = 'resume-viewer-01'
  const live = changeStream(`/board/changes?viewer=${viewer}`)
  const streams = [live]
  try {
    await live.until(() => live.events.length > 0)
    const [{ id: heldId, msg: held }] = live.events
    assert.ok(heldId && 'board' in held, JSON.stringify(held).slice(0, 400))
    await command('viewer/active', { viewer })
    await live.until(() => live.events.length > 1)

    const resumed = changeStream(`/board/changes?since=${heldId}`)
    const fresh = changeStream('/board/changes')
    streams.push(resumed, fresh)
    await fresh.until(() => fresh.events.length > 0)
    const [{ id: freshId, msg: whole }] = fresh.events
    assert.ok('board' in whole)
    await resumed.until(() => resumed.events.some((e) => e.id === freshId))
    const upTo = resumed.events.slice(0, resumed.events.findIndex((e) => e.id === freshId) + 1)
    assert.ok(upTo.every((e) => 'change' in e.msg), 'a resume sends changes only')
    const board = upTo.reduce((b, e) => changedBoard(b, (e.msg as ChangeMsg).change), held.board)
    assert.deepEqual(board, whole.board)

    const now = changeStream(`/board/changes?since=${freshId}`)
    const elsewhere = changeStream(`/board/changes?since=${heldId.replace(/^\w+/, 'ffffffff')}`)
    streams.push(now, elsewhere)
    await now.until(() => now.events.length > 0)
    await elsewhere.until(() => elsewhere.events.length > 0)
    assert.ok('change' in now.events[0]!.msg, 'a stream that holds a board the tower kept changes since is never sent the whole board')
    if (now.events[0]!.id === freshId) assert.deepEqual(now.events[0]!.msg, { v: whole.v, served: whole.served, change: { keys: {} } }, 'a stream that holds the board now is sent an empty change')
    assert.ok('board' in elsewhere.events[0]!.msg, 'an id from another run gets the whole board')
  } finally {
    for (const s of streams) s.close()
  }
})

test('server: every read answers', async () => {
  const json = (body: string) => JSON.parse(body) as unknown
  const isArray = (body: string) => Array.isArray(json(body))
  const has = (...keys: string[]) => (body: string) => keys.every((key) => Object.hasOwn(json(body) as object, key))
  const reads: [path: string, type: string, shape?: (body: string) => boolean][] = [
    ['/schema', 'application/json', (body) => has('v', 'verbs', 'reads', 'streams', 'error', 'extension')(body) && (json(body) as { reads: Record<string, { path: string }> }).reads['changes/<id>']?.path === '/changes/{id}'],
    ['/extensions', 'application/json', has('extensions', 'topology')],
    ['/renderers', 'application/json', has('default', 'renderers')],
    ['/origins', 'application/json', has()],
    ['/config', 'application/json', has('runtimes', 'projects')],
    [`/conversations/${SESSION}`, 'application/json', isArray],
    [`/timeline/${SESSION}`, 'application/json', isArray],
    ['/archive/lab', 'application/json', isArray],
    ['/landing?project=lab&branch=feature', 'application/json', has('branch', 'repos')],
    [`/changes/${SESSION}`, 'application/json', isArray],
    [`/changes/${SESSION}?scope=uncommitted`, 'application/json', isArray],
    ['/stats', 'application/json', has('from', 'to', 'bucket', 'all')],
    ['/board/workers', 'application/json', has('runtimes', 'floors')],
    [`/board/workers/${SESSION}`, 'application/json', has('card', 'runtime', 'floor', 'collections', 'guidance', 'lines', 'paths', 'config')],
    ['/board/summary', 'application/json', has('v', 'served', 'hostUp', 'hostOutdated', 'termsUp', 'jobsUp', 'asks', 'waiting', 'floors')],
    ['/shelf/lab/0', 'application/json', (body) => (json(body) as string[]).includes('report/index.html')],
    ['/shelf/lab/0/report/index.html', 'text/html'],
    ['/run/lab/0/report/index.html', 'text/html'],
    ['/r/plain/', 'text/html'],
    [`/shown/${SESSION}${SHOWN}`, 'text/html'],
    ['/tower.js', 'text/javascript'],
    ['/design.css', 'text/css'],
    [`/fonts/${fonts[0].file}`, 'font/woff2'],
    ['/xterm.js', 'text/javascript'],
  ]
  for (const [pathname, type, shape] of reads) {
    const reply = await get(pathname)
    assert.equal(reply.status, 200, `${pathname}: ${reply.body.slice(0, 300)}`)
    assert.ok(reply.type.startsWith(type), `${pathname}: ${reply.type}`)
    if (shape) assert.ok(shape(reply.body), `${pathname}: ${reply.body.slice(0, 300)}`)
  }
  assert.equal((await get('/archive/lab?x=1')).status, 200)
  assert.equal(errorCode(await get('/board/workers/missing')), 'not_found')
  const summary = JSON.parse((await get('/board/summary?project=lab')).body) as unknown
  assert.deepEqual(BOARD_SUMMARY.parse(summary), summary, 'the summary is its schema, no key more')
  assert.deepEqual((summary as { floors: { id: string }[] }).floors.map((f) => f.id), ['lab'])
  assert.equal(errorCode(await get('/board/summary?project=nowhere')), 'not_found')
  assert.equal((await get('/')).status, 302)
  assert.ok(await firstEvent(`/screen/${SESSION}`))
  assert.equal(((await firstEvent('/shell/none')) as { t: string }).t, 'error')
  assert.deepEqual(Object.keys((await firstEvent('/mux')) as object), ['t', 'id'])
})

test("server: HEAD answers what GET does without the body, and refuses a stream, which it can't answer without opening", async () => {
  for (const pathname of ['/r/plain/', '/r/plain/missing.js']) {
    const [got, head] = [await get(pathname), await request(pathname, { method: 'HEAD' })]
    assert.deepEqual([head.status, head.type, head.body], [got.status, got.type, ''], pathname)
  }
  const stream = await request('/board', { method: 'HEAD' })
  assert.deepEqual([stream.status, stream.body], [400, ''])
})

/**
 * Each `src/shared` file holding state at its top level, with what declares it as the tower serves it: a `let`, or a
 * `new Map`, `Set`, `WeakMap` or `WeakSet` assigned. A bundle may suffix the name to keep it apart (`inFlight2`).
 */
const STATEFUL = readdirSync(path.join(REPO, 'src', 'shared'))
  .filter((name) => name.endsWith('.ts'))
  .map((name) => path.join(REPO, 'src', 'shared', name))
  .flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(/^(?:export )?(?:let (\w+)|const (\w+)(?::[^=]+)? = new (?:Map|Set|WeakMap|WeakSet)\b)/gm)].map(([line, mutable, held]) => ({
      file,
      line,
      declared: mutable
        ? new RegExp(`\\b(?:var|let) ${mutable}\\d*\\s*[;=,]`)
        : new RegExp(`\\b(?:var|let|const) ${held}\\d* = (?:/\\* @__PURE__ \\*/ )?new (?:Map|Set|WeakMap|WeakSet)\\b`),
    })),
  )

/**
 * A served text by the source file each part was built from, as esbuild marks it (`// src/shared/press.ts`), `''`
 * before the first mark: another file's part holds that file's own state, though it may share a name.
 */
const sectionsOf = (text: string): [at: string, body: string][] =>
  text.split(/^(?=\/\/ \S+\.[jt]s$)/m).map((part) => [/^\/\/ (\S+\.[jt]s)$/m.exec(part.split('\n')[0]!)?.[1] ?? '', part])

/** Every URL a served module's text imports, statically or by a literal `import()`. */
const importedUrls = (text: string) => [...text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)"(\/[^"]+)"/g)].map(([, url]) => url!)

test("server: a page gets one copy of each module: no served module, core view or bundled client holds another file's state, each served once at its own URL", async () => {
  const clients = BUNDLED.flatMap((cap) => {
    const dir = bundledClient(cap)
    return dir ? readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => `/x/${cap}/${f.replace(/\.ts$/, '.js')}`) : []
  })
  const views = readdirSync(CORE_VIEWS_DIR).filter((f) => f.endsWith('.ts')).map((f) => `/x/tower/${f.replace(/\.ts$/, '.js')}`)
  const texts = new Map<string, string>()
  for (let queue = [...libraryUrls(), ...views, ...clients]; queue.length; ) {
    const url = queue.shift()!
    if (texts.has(url)) continue
    const reply = await get(url)
    assert.equal(reply.status, 200, `${url}: ${reply.body.slice(0, 300)}`)
    assert.equal(reply.headers['access-control-allow-origin'], '*', url)
    texts.set(url, reply.body)
    queue.push(...importedUrls(reply.body).filter((imported) => /^\/(shared|src|vendor|x)\//.test(imported)))
  }
  assert.ok(STATEFUL.some((s) => s.line.includes('inFlight')), "press.ts's in-flight set is among the stateful files")
  for (const { file, line, declared } of STATEFUL) {
    const own = sourceUrl(file)
    const holders = [...texts].filter(([, text]) => sectionsOf(text).some(([at, body]) => (at === '' || path.join(REPO, at) === file) && declared.test(body))).map(([url]) => url)
    assert.deepEqual(holders, texts.has(own) ? [own] : [], `${path.relative(REPO, file)}'s \`${line}\` is served by ${holders.join(', ') || 'nothing'}, not by ${own} alone`)
  }
  for (const [url, text] of texts) {
    if (url.startsWith('/vendor/')) continue
    const copied = [...text.matchAll(/^\/\/ (src\/\S+\.ts)$/gm)].map(([, at]) => at).filter((at) => sourceUrl(path.join(REPO, at!)) !== url)
    assert.deepEqual(copied, [], `${url} inlines files the tower serves at their own URLs`)
  }
})

/** The names a served module's text exports, as esbuild writes them: `export {\n  a,\n  b\n} from "…"` and `export const a`. */
const exportedNames = (text: string) =>
  [...text.matchAll(/^export \{([^}]*)\}/gm)].flatMap(([, list]) => list!.split(',').map((name) => name.trim()).filter(Boolean)).concat([...text.matchAll(/^export const (\w+)/gm)].map(([, name]) => name!)).sort()

test('server: each /lib/ URL exports what the list says, at one URL, and a browser is told that server code is not for it', async () => {
  const { library } = JSON.parse(readFileSync(path.join(REPO, 'test', 'served-exports.json'), 'utf8')) as { library: Library }
  assert.deepEqual(Object.keys(library).sort(), libraryUrls())
  for (const url of libraryUrls()) {
    const reply = await get(url)
    assert.equal(reply.status, 200, `${url}: ${reply.body.slice(0, 300)}`)
    assert.equal(reply.headers['access-control-allow-origin'], '*', url)
    assert.deepEqual(exportedNames(reply.body), Object.keys(library[url]!.values).sort(), url)
    assert.equal(/throw new Error/.test(reply.body), SERVER_ONLY.includes(url), url)
  }
  assert.equal((await get('/src/lib/words.js')).status, 404)
  const told = (await get('/lib/extension.js')).body
  assert.match(told, /server code/)
  assert.match(told, /import type/)
})

test('server: a renderer entry shares its immutable preload and keeps only the last two distinct graphs', async () => {
  const plain = '/r/plain/entry.js'
  writeFileSync(path.join(RENDERER, 'entry.html'), '<head><script type="module" src="./entry.js"></script></head>')
  const revision = async (n: number) => {
    writeFileSync(path.join(RENDERER, 'entry.js'), `export default ${n}`)
    const html = (await get('/r/plain/entry.html')).body
    const map = JSON.parse(/<script type="importmap">(.*?)<\/script>/.exec(html)![1]!) as { imports: Record<string, string> }
    const url = map.imports[plain]!
    assert.match(url, /^\/r\/plain\/entry\.js\?tower-hash=[0-9a-f]{10}$/)
    assert.ok(html.includes(`<script type="module" src="${url}">`))
    assert.ok(html.includes(`<link rel="modulepreload" href="${url}">`))
    assert.match((await get(url)).headers['cache-control'] as string, /immutable/)
    return url
  }
  const first = await revision(1)
  const second = await revision(2)
  assert.equal(await revision(2), second)
  assert.equal((await get(first)).body, 'export default 1')
  await revision(3)
  assert.equal((await get(second)).body, 'export default 2')
  const expired = await get(first)
  assert.equal(expired.status, 404)
  assert.equal(errorCode(expired), 'not_found')
  assert.match(expired.body, /Reload/)
  assert.equal(expired.headers['cache-control'], 'no-store')
  const current = await get(plain)
  assert.equal(current.body, 'export default 3')
  assert.equal(current.headers['cache-control'], 'no-cache')
})

test('server: a page loading /lib/view.js and /lib/changes.js gets one press.ts, and the library keeps its hashed URLs and preloads', async () => {
  const page = (await get('/r/plain/library.html')).body
  const map = JSON.parse(/<script type="importmap">(.*?)<\/script>/.exec(page)![1]!) as { imports: Record<string, string> }
  const preloads = [...page.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map(([, url]) => url!)
  for (const url of ['/lib/view.js', '/lib/changes.js', '/shared/press.js']) {
    assert.match(map.imports[url] ?? '', /\.[0-9a-f]{10}\.js$/, `${url} has no hashed URL in the page's map`)
    assert.ok(preloads.includes(map.imports[url]!), `${url} is not preloaded at its hashed URL`)
    assert.match((await get(map.imports[url]!)).headers['cache-control'] as string, /immutable/, url)
  }
  assert.deepEqual(preloads.filter((url) => /\/press(\.[0-9a-f]{10})?\.js$/.test(url)), [map.imports['/shared/press.js']], 'one press.ts on the page')
  const texts = await Promise.all(preloads.map(async (url) => (await get(url)).body))
  const pressing = texts.filter((text) => /\binFlight\d*\s*=\s*(?:\/\* @__PURE__ \*\/ )?new (?:Map|Set|WeakMap|WeakSet)\b/.test(text))
  assert.equal(pressing.length, 1, 'one file holds the in-flight set')
})

test('server: the modules served before the library are gone', async () => {
  assert.equal((await get('/cards.js')).status, 404)
})

test('server: a sandboxed html file read by a script is the file as written; loaded any other way, its frame scripts come first after its doctype, before any policy it declares', async () => {
  const page = '/shelf/lab/0/report/index.html'
  const read = await request(page, { headers: { 'sec-fetch-dest': 'empty' } })
  assert.equal(read.body, '<!doctype html><title>report</title>')
  for (const dest of ['iframe', 'document', undefined]) {
    const loaded = await request(page, { headers: dest ? { 'sec-fetch-dest': dest } : {} })
    assert.equal(loaded.body, '<!doctype html><script src="/frame-picks.js"></script><script src="/frame-keys.js"></script><title>report</title>', String(dest))
  }
})

test("server: a file a link takes out of a renderer's root or an extension's folder is refused, naming the link; a link that stays inside serves", async () => {
  mkdirSync(path.join(RENDERER, 'inner'), { recursive: true })
  writeFileSync(path.join(RENDERER, 'inner', 'kept.txt'), 'inside')
  symlinkSync(path.join('inner', 'kept.txt'), path.join(RENDERER, 'near.txt'))
  symlinkSync(path.join(ROOT, 'secret.txt'), path.join(RENDERER, 'far.txt'))
  const leaky = path.join(ROOT, 'leaky')
  mkdirSync(path.join(leaky, 'client'), { recursive: true })
  writeFileSync(path.join(leaky, 'extension.json'), JSON.stringify({ id: 'leaky', version: '1.0', title: 'Leaky', description: 'A client folder linking out.', requires: { tower: '2.0' }, client: 'client' }))
  writeFileSync(path.join(leaky, 'client', 'ok.js'), 'export const ok = 1\n')
  symlinkSync(path.join(ROOT, 'secret.txt'), path.join(leaky, 'client', 'leak.txt'))
  const swapped = path.join(ROOT, 'swapped')
  mkdirSync(path.join(swapped, 'client'), { recursive: true })
  writeFileSync(
    path.join(swapped, 'extension.json'),
    JSON.stringify({ id: 'swapped', version: '1.0', title: 'Swapped', description: 'Files swapped for links out while it runs.', requires: { tower: '2.0' }, client: 'client', collections: { swapped: { label: 'Swapped', description: 'Items given by swapped.' } }, items: { swapped: 'given' }, renderers: { swapped: { root: 'client' } } }),
  )
  writeFileSync(path.join(swapped, 'client', 'ok.js'), 'export const ok = 1\n')
  mkdirSync(path.join(swapped, 'given'))
  writeFileSync(path.join(swapped, 'given', 'given.md'), '# Given\n')
  symlinkSync('loop', path.join(swapped, 'client', 'loop'))
  const before = readFileSync(CONFIG, 'utf8')
  try {
    assert.equal((await get('/r/plain/near.txt')).body, 'inside')
    const far = await get('/r/plain/far.txt')
    assert.equal(errorCode(far), 'refused')
    assert.match(JSON.parse(far.body).message, /far\.txt links to .*secret\.txt, outside /)
    assert.doesNotMatch(far.body, /not for the tower/)

    handEdit((config) => Object.assign(config.extensions, { leaky: { path: leaky }, swapped: { path: swapped } }))
    const read = await settled(
      async (): Promise<Reads['extensions']> => JSON.parse((await get('/extensions')).body),
      (r) => ['leaky', 'swapped'].every((id) => r.extensions.some((e) => e.id === id)),
    )
    const found = read.extensions.find((e) => e.id === 'leaky')!
    assert.equal(found.state, 'refused')
    assert.ok(found.problems.some((p) => p.level === 'error' && p.path === 'client' && /^client\/leak\.txt links to .*secret\.txt, outside /.test(p.message)), JSON.stringify(found.problems))
    assert.equal(errorCode(await get('/x/leaky/leak.txt')), 'not_found')
    assert.equal(read.extensions.find((e) => e.id === 'swapped')!.state, 'started', 'a link loop leads nowhere and costs nothing')
    assert.ok(read.extensions.some((e) => e.id === 'pulse'), 'the other extensions are still read')

    assert.equal((await get('/x/swapped/ok.js')).status, 200)
    rmSync(path.join(swapped, 'client', 'ok.js'))
    symlinkSync(path.join(ROOT, 'secret.txt'), path.join(swapped, 'client', 'ok.js'))
    const swap = await get('/x/swapped/ok.js')
    assert.equal(errorCode(swap), 'refused', 'a file swapped for a link out while the extension runs')
    assert.doesNotMatch(swap.body, /not for the tower/)

    assert.match((await get('/titles/collection/lab/swapped')).body, /"title":"Given"/)
    rmSync(path.join(swapped, 'given', 'given.md'))
    symlinkSync(path.join(ROOT, 'secret.txt'), path.join(swapped, 'given', 'given.md'))
    assert.doesNotMatch((await get('/titles/collection/lab/swapped')).body, /not for the tower/, "an item swapped for a link out is listed unread")
    assert.equal(errorCode(await get('/collection/lab/swapped/given.md')), 'refused')
    const said = await settled(
      async (): Promise<Reads['extensions']> => JSON.parse((await get('/extensions')).body),
      (r) => r.extensions.some((e) => e.id === 'swapped' && e.problems.some((p) => p.path === 'items.swapped')),
    )
    assert.match(said.extensions.find((e) => e.id === 'swapped')!.problems.find((p) => p.path === 'items.swapped')!.message, /^given\/given\.md links to .*secret\.txt, outside /)

    handEdit((config) => (config.renderers.swapped = { root: RENDERER }))
    assert.equal((await get('/r/swapped/index.html')).body, '<!doctype html><title>renderer</title>', "a root the config sets over an extension's renderer is the user's")
  } finally {
    writeFileSync(CONFIG, before)
    for (const file of ['near.txt', 'far.txt', 'inner']) rmSync(path.join(RENDERER, file), { recursive: true })
    for (const dir of [leaky, swapped]) rmSync(dir, { recursive: true })
  }
})

test("server: a renderer's theme is served alone at the tower's origin: its page links it, and no file beside it is served", async () => {
  const folder = path.join(ROOT, 'theme-home')
  mkdirSync(folder, { recursive: true })
  writeFileSync(path.join(folder, 'theme.css'), ':root { --accent: red; }')
  writeFileSync(path.join(folder, 'private.txt'), 'not for the web')
  const before = readFileSync(CONFIG, 'utf8')
  try {
    handEdit((config) => (config.renderers = { ...config.renderers, plain: { ...config.renderers.plain, themes: [path.join(folder, 'theme.css')] } }))
    const page = await get('/r/plain/')
    assert.match(page.body, /<link rel="stylesheet" href="\/renderers\/plain\/themes\.css" data-tower-themes="\/renderers\/plain\/themes\/0\/theme\.css">/)
    assert.equal((await get('/renderers/plain/themes.css')).body, '@import url("/renderers/plain/themes/0/theme.css") layer(theme.t0);')
    const theme = await request('/renderers/plain/themes/0/theme.css', { headers: { origin: 'https://elsewhere.example' } })
    assert.equal(theme.status, 200)
    assert.equal(theme.body, ':root { --accent: red; }')
    assert.equal(theme.headers['access-control-allow-origin'], undefined)
    assert.equal((await get('/renderers/plain/themes.css?theme=')).body, '@import url("/renderers/plain/themes/0/theme.css?theme=") layer(theme.t0);', "the renderer's own look picked keeps the config's tweaks")
    assert.equal((await get('/renderers/plain/themes/0/theme.css?theme=')).body, ':root { --accent: red; }')
    assert.equal((await get('/renderers/plain/themes.css?theme=nobody%2Fnone')).status, 404, 'a theme nothing offers the renderer')
    for (const beside of ['private.txt', '..%2Fconfig.json', '%2E%2E%2Ftheme-home%2Fprivate.txt'])
      assert.equal((await get(`/renderers/plain/themes/0/${beside}`)).status, 404, beside)
  } finally {
    writeFileSync(CONFIG, before)
  }
})

/** The `tower` command as a worker runs it: its output, or its failure's. */
const cli = (session: string, ...args: string[]) =>
  execFileSync(path.join(REPO, 'src', 'mod', 'bin', 'tower'), args, { cwd: REPO, env: { ...ENV, TOWER_SESSION_ID: session }, encoding: 'utf8' })

// The slot loop's first tick runs quota's read 30 s after the tower starts, and read-now then refuses for a minute: this test must run before that.
test("server: the quota probe reads the folder its stream kept, and reads now at most once a minute, appending to that folder", async () => {
  const { board } = (await firstEvent('/board')) as Extract<BoardMsg, { board: unknown }>
  const status = board.x?.quota as { every: number; lastAt: number }
  assert.equal(status.every, 3_600_000, 'extensions.quota.settings.every')
  const { reads } = JSON.parse((await get('/quota/reads?last=3')).body)
  assert.equal(reads.length, 3, "the old folder's reads are the stream's")
  const run = await post('quota/read-now', {})
  assert.equal(run.status, 200)
  const read = JSON.parse(run.body) as { ok: boolean; error?: string }
  assert.equal(read.ok, false, 'a config whose runtimes.claude.argv is no Claude answers no get_usage')
  assert.equal(errorCode(await post('quota/read-now', {})), 'refused', 'a read starts at most once a minute')
  const [newest] = JSON.parse((await get('/quota/reads?last=1')).body).reads
  assert.deepEqual([newest.ok, newest.error], [false, read.error], 'the read is appended to the old folder, newest first')
})

/** The `tower` command run with `stdin` as its fd 0: its stdout, its stderr and how it exited. */
const towerWith = (stdin: 'pipe' | number, session: string | undefined, args: string[], input?: string) => {
  const { stdout, stderr, status } = spawnSync(process.execPath, ['--import', 'tsx', path.join('src', 'cli.ts'), ...args], {
    cwd: REPO,
    env: { ...ENV, ...(session && { TOWER_SESSION_ID: session }) },
    encoding: 'utf8',
    stdio: [stdin, 'pipe', 'pipe'],
    input,
  })
  return { stdout, stderr, status }
}

/** The typed example extension's words, `tower x typed …`, run as `towerWith` runs a command. */
const typedWith = (stdin: 'pipe' | number, session: string | undefined, args: string[], input?: string) => towerWith(stdin, session, ['x', 'typed', ...args], input)

/** `run` given a file holding `input` as its stdin, as a heredoc gives it. */
const onStdin = <R,>(input: string, run: (fd: number) => R): R => {
  const file = path.join(ROOT, 'typed-stdin')
  writeFileSync(file, input)
  const fd = openSync(file, 'r')
  try {
    return run(fd)
  } finally {
    closeSync(fd)
  }
}

const typed = (session: string | undefined, args: string[], input = '') => onStdin(input, (fd) => typedWith(fd, session, args))

test('server: an extension typed as a command gets its input as written, its caller and its floor, through one path', async () => {
  const resolved = JSON.parse(typed(SESSION, ['resolve', '3', '4'], 'Done.\n').stdout)
  assert.deepEqual(resolved.input, { notes: [3, 4], body: 'Done.\n' }, 'a file on stdin gives its text')
  assert.deepEqual(resolved.caller, { t: 'worker', id: SESSION, via: 'cli', within: [] })
  assert.deepEqual(JSON.parse(typedWith('pipe', SESSION, ['resolve', '3', '4'], 'Done.\n').stdout).input, { notes: [3, 4] }, 'a socket on stdin, which may never end, gives no text')

  const note = typed(SESSION, ['note', '--re', '3'], 'Line one.\nLine two.\n')
  assert.deepEqual([note.status, note.stdout], [0, `said ${JSON.stringify({ project: 'lab', body: 'Line one.\nLine two.\n', re: 3 })}\n`])
  const elsewhere = typed(SESSION, ['note', '--project', 'desk'], 'Body.')
  assert.match(elsewhere.stdout, /"project":"desk"/)
  assert.equal(typed(SESSION, ['thread', 'odin-1']).stdout, 'lab at odin-1\n')
  assert.equal(typed(undefined, ['lines']).stdout, 'one\ntwo\n')
})

test('server: an error in a word says what to do next and exits non-zero, and a JSON argument is refused, naming the typed form', async () => {
  const failed = (session: string, args: string[], input?: string) => {
    const { status, stderr, stdout } = typed(session, args, input)
    assert.equal(status, 1, stdout)
    return stderr
  }
  assert.equal(failed(SESSION, ['note']), "tower: note needs its body on stdin: tower x typed note <<'EOF' … EOF\n")
  assert.equal(failed(SESSION, ['coutn']), 'tower: typed has no word "coutn"\n  → Did you mean count? `tower x typed` lists its words\n')
  assert.equal(failed('gone', ['note'], 'Body.'), 'tower: The tower has no session "gone"\n  → --project <id> names the floor\n')

  assert.equal(failed(SESSION, ['note', '{"body": "b"}']), "tower: tower x takes flags, not a JSON argument\n  → type tower x typed note <<'EOF' … EOF\n")
  assert.equal(
    failed(SESSION, ['note', '--re', '3', '--body', 'arg'], 'from stdin\n'),
    "tower: note was given body both as an argument and on stdin\n  → give the body as an argument or on stdin, not both: tower x typed note --re 3 <<'EOF' … EOF\n",
  )
  assert.equal(typed(SESSION, ['note', '--body', 'arg']).status, 0)
})

test("server: a door word reaches its door for the caller's session, a blank as an empty string", async () => {
  assert.deepEqual(JSON.parse(cli(SESSION, 'x', 'tabline', 'facts/line', '--value', '')), { session: SESSION, value: '', by: SESSION })
})

test('server: tower x lists capabilities, and tower x <cap> its words before its raw calls', async () => {
  const listed = cli(SESSION, 'x').split('\n')
  assert.ok(listed.includes('  tabline  ·  Set a short line under your card saying what you are on, when that changes.'), listed.join('\n'))
  assert.ok(listed.includes('  typed  ·  Typed'), listed.join('\n'))
  const cap = cli(SESSION, 'x', 'typed').split('\n')
  assert.deepEqual(cap.slice(0, 2), ['Words:', '  tower x typed echo --text <text>'])
  assert.ok(cap.indexOf('  tower x typed lines') < cap.findIndex((l) => l.startsWith('typed  Typed')), cap.join('\n'))
  assert.ok(cap.includes('  tower x typed plain/<id>  a read'), cap.join('\n'))
})

test('server: policies kept before the policies extension keep their approvals, offers, runs and words, and the runner decides nothing new', async () => {
  const board = await settled(
    async () => {
      const msg = (await firstEvent('/board')) as BoardMsg
      assert.ok('board' in msg)
      return msg.board
    },
    (b) => b.hostUp,
  )
  const now = Date.now()
  const floor = board.floors.find((f) => f.id === 'lab')!
  const worker = floor.cards.find((c) => c.id === SESSION)!
  const DAY = 24 * 60 * MIN
  const runByHand = (id: string) => ['run', ['policies/run', { project: 'lab', policy: id, start: 'hand' }]] as const
  const approve = (id: string, text: string) => ['approve', ['policies/approve', { project: 'lab', policy: id, hash: sha(text) }]] as const
  const pause = (id: string) => ['pause', ['policies/pause', { project: 'lab', policy: id }]] as const
  const offering = (...pairs: (readonly [string, unknown])[]) => ({ actions: pairs.map(([verb, call]) => ({ verb, call })) })
  const rule = (at: number) => `daily at ${new Date(at).toISOString().slice(11, 16)} (UTC)`
  const { sweep, triage, digest, broken } = KEPT
  const triageOffer = { slot: triage.slot, since: OFFERED_AT, until: triage.slot + DAY }
  const part = floorPolicies(floor)
  assert.deepEqual(
    part.policies.filter((p) => p.id !== 'nightly.md'),
    [
      {
        id: broken.id,
        tag: 'fleet-jaguar',
        title: 'Broken',
        hash: sha(broken.text),
        problems: [{ path: 'guards', message: "unknown key (this tower doesn't know it: update the tower, or put a runner's own data under x)" }],
        needs: { kind: 'invalid' },
        live: [],
        ...offering(pause(broken.id)),
      },
      {
        id: digest.id,
        tag: 'warm-lily',
        title: 'Digest',
        hash: sha(digest.text),
        header: { when: { cron: [dailyAt(digest.slot)], tz: 'UTC' }, check: 'true', start: 'auto', live: 1, hire: {} },
        rule: rule(digest.slot),
        next: digest.slot + DAY,
        approved: { at: SEEDED - 2 * 60 * MIN + 1_000, by: SESSION },
        live: [],
        last: { n: 1, at: RAN_AT, slot: digest.slot, id: SESSION, callsign: worker.callsign },
        seen: digest.slot,
        ...offering(runByHand(digest.id), pause(digest.id)),
      },
      {
        id: sweep.id,
        tag: 'slow-basil',
        title: 'Sweep',
        hash: sha(sweep.text),
        header: { when: { cron: [dailyAt(sweep.slot)], tz: 'UTC' }, start: 'auto', live: 1, hire: {} },
        rule: rule(sweep.slot),
        next: sweep.slot,
        approved: { at: SEEDED - 2 * 60 * MIN },
        live: [],
        ...offering(runByHand(sweep.id), pause(sweep.id)),
      },
      {
        id: triage.id,
        tag: 'muddy-thistle',
        title: 'Triage',
        hash: sha(triage.text),
        header: { when: { cron: [dailyAt(triage.slot)], tz: 'UTC' }, start: 'ask', live: 2, hire: {} },
        rule: rule(triage.slot),
        next: triage.slot + DAY,
        live: [],
        passed: { at: OFFERED_AT, slot: triage.slot, outcome: 'offered' },
        seen: triage.slot,
        offer: triageOffer,
        ...offering(runByHand(triage.id), approve(triage.id, triage.text), pause(triage.id)),
      },
    ],
  )
  const accept = ['policies/run', { project: 'lab', policy: triage.id, slot: triage.slot, start: 'offer' }]
  assert.deepEqual(part.offers, [
    { key: `${triage.id}@${triage.slot}`, project: 'lab', policy: triage.id, tag: 'muddy-thistle', title: 'Triage', ...triageOffer, actions: [{ verb: 'accept', call: accept }] },
  ])
  assert.deepEqual(worker.x?.policies, { run: { policy: digest.id, tag: 'warm-lily', title: 'Digest', n: 1, check: CHECKED, start: 'auto', slot: digest.slot } })
  assert.deepEqual(
    (board.adds['floor:lab']?.slots ?? []).filter((s) => s.cap === 'policies').map((s) => s.key),
    ['digest.md', 'nightly.md', 'sweep.md', 'triage.md'],
    'every valid policy the tower runs has its slots fired by the core',
  )
  const asks = board.asks.filter((a) => a.cap === 'policies')
  assert.match(asks[0]?.hint ?? '', /^.+ offered, open until .+$/, 'the open offer says its slot and until when on hover')
  assert.deepEqual(
    asks.map(({ hint, ...a }) => a),
    [{ key: `policies:${triage.id}@${triage.slot}`, subject: `item.policies:lab/${triage.id}`, title: 'Triage', since: OFFERED_AT, until: triage.slot + DAY, sound: 'offer', opens: { view: 'policies/policies', subject: 'floor:lab' }, cap: 'policies', actions: [{ verb: 'policies/run', call: accept[1], words: { label: 'Accept', hint: 'start the run this slot offers' }, cap: 'policies' }] }],
    'the open offer is an ask that rings as an offer, until the next slot',
  )
  const standings = Object.fromEntries(part.policies.map((p) => [p.id, standing(p, now)]))
  assert.deepEqual(standings, {
    [broken.id]: { t: 'invalid' },
    [digest.id]: { t: 'waits', next: digest.slot + DAY, step: 'check' },
    'nightly.md': standings['nightly.md'],
    [sweep.id]: { t: 'waits', next: sweep.slot, step: 'run' },
    [triage.id]: { t: 'offered', slot: triage.slot, until: triage.slot + DAY },
  })
  assert.deepEqual(decide(part, new Map(), now), [], 'the slot that ran is not run again, and the offered one is not offered again')

  const runs = JSON.parse((await get(`/policies/runs/lab?policy=${digest.id}`)).body)
  assert.deepEqual(runs, [
    {
      n: 1,
      slot: digest.slot,
      at: RAN_AT,
      hash: sha(digest.text),
      current: true,
      start: 'auto',
      check: CHECKED,
      worker: { id: SESSION, callsign: worker.callsign, status: worker.status, live: false, endedAt: worker.enteredAt, shown: [SHOWN] },
    },
  ])

  const day = (at: number) => slotWords(at, 'UTC', now)
  const asWorker = { headers: callerHeaders(SESSION) }
  const listed: string[] = JSON.parse((await request('/policies/list/lab', asWorker)).body).lines
  const policyLines = (tag: string) => {
    const at = listed.findIndex((l) => l.startsWith(`${tag} `))
    assert.ok(at >= 0, listed.join('\n'))
    return listed.slice(at, at + 3).join('\n')
  }
  assert.match(policyLines('fleet-jaguar'), /^fleet-jaguar +Broken +invalid · guards: unknown key .*\(it used to run on its own\)/)
  const digestLines = policyLines('warm-lily')
  for (const words of [rule(digest.slot), `auto · approved ${sha(digest.text).slice(7, 15)} by ${worker.callsign}`, `last: run 1, ${day(digest.slot)}, ${worker.callsign} exited`, `now: ${day(digest.slot + DAY)} will check for work, then start on its own`])
    assert.ok(digestLines.includes(words), digestLines)
  const sweepLines = policyLines('slow-basil')
  for (const words of [`auto · approved ${sha(sweep.text).slice(7, 15)} by the user`, `now: ${day(sweep.slot)} will start on its own`]) assert.ok(sweepLines.includes(words), sweepLines)
  const triageLines = policyLines('muddy-thistle')
  for (const words of ['ask · live 0/2', `now: ${day(triage.slot)} is offered, until ${day(triage.slot + DAY)}`]) assert.ok(triageLines.includes(words), triageLines)
  const ran: string[] = JSON.parse((await request('/policies/run-lines/lab', asWorker)).body).lines
  assert.ok(ran[0]!.startsWith(`Digest (warm-lily) · ${rule(digest.slot)} · runs 1 to 1 of 1`), ran.join('\n'))
  assert.deepEqual(ran[1]!.trim().split(/ {2,}/), ['run 1', day(digest.slot), 'auto', worker.callsign, 'exited'])
  assert.ok(ran.includes('        its check found: two to do'), ran.join('\n'))
  const whoami = cli(SESSION, 'whoami').split('\n')
  const at = whoami.findIndex((l) => l.startsWith('You are run'))
  assert.equal(whoami[at], `You are run 1 of policy "Digest" (warm-lily), for its slot ${day(digest.slot)}, started on its own.`)
  assert.equal(whoami[at + 2], 'Its check found: two to do')
  const approved = await post('policies/approve-now', { project: 'lab', policy: 'muddy-thistle' }, callerHeaders(SESSION))
  assert.match(JSON.parse(approved.body).said, new RegExp(`^Approved "Triage" \\(muddy-thistle\\) at ${sha(triage.text).slice(7, 15)}: .*\`start: "ask"\``))
  const paused = await post('policies/pause-now', { project: 'lab', policy: 'muddy-thistle' })
  assert.match(JSON.parse(paused.body).said, /^Paused "Triage" \(muddy-thistle\) until resumed/)
  const accepted = await post(accept[0] as string, accept[1])
  assert.match(JSON.parse(accepted.body).message, /muddy-thistle is paused: its slots pass until it is resumed/, 'a page still showing the offer can\'t take it once paused')
  assert.deepEqual(floorPolicies(((await firstEvent('/board')) as Extract<BoardMsg, { board: unknown }>).board.floors.find((f) => f.id === 'lab')).offers, [], 'the pause withdraws the offer')
  await post('policies/resume-now', { project: 'lab', policy: 'muddy-thistle' })
  assert.deepEqual(floorPolicies(((await firstEvent('/board')) as Extract<BoardMsg, { board: unknown }>).board.floors.find((f) => f.id === 'lab')).offers, [], 'for good: resuming brings it back no more')
  const late = await post(accept[0] as string, accept[1])
  assert.match(JSON.parse(late.body).message, /offer of .* was withdrawn by a pause/, 'an Accept kept from before the pause is refused after the resume too')
  const guided = whoami.indexOf('Extensions you can use (`tower x <name>` says when and how):')
  assert.ok(guided > 0, whoami.join('\n'))
  assert.ok(whoami.slice(guided + 1).includes('  tabline  ·  Set a short line under your card saying what you are on, when that changes.'), whoami.join('\n'))
})

/** `actual` with only the keys `expected` holds, at every depth, so fields an API minor adds leave the assertion as it was. */
const narrowedTo = (actual: unknown, expected: unknown): unknown => {
  if (Array.isArray(expected) && Array.isArray(actual)) return actual.map((a, i) => narrowedTo(a, expected[i]))
  if (isObject(expected) && isObject(actual)) return Object.fromEntries(Object.keys(expected).map((k) => [k, narrowedTo(actual[k], expected[k])]))
  return actual
}

test('server: an extension the config adds is started as x:<cap>, after the core and what it requires, and shown on the board and at GET /extensions', async () => {
  const msg = (await firstEvent('/board')) as BoardMsg
  assert.ok('board' in msg)
  const pulse = msg.board.extensions.find((e) => e.id === 'pulse')
  const expected = {
    id: 'pulse',
    provides: 'pulse',
    version: '1.0',
    title: 'Pulse',
    bundled: false,
    state: 'started',
    off: ['bare'],
    problems: [],
    verbs: [
      { name: 'pulse/ping', scope: 'project', words: { label: 'Ping', hint: 'rings chime for the floor' } },
      { name: 'pulse/pong', scope: 'system', deprecated: { since: '1.0', use: 'pulse/ping', why: 'a ping names its floor' } },
      { name: 'pulse/beat', scope: 'project', words: { label: 'Beat', hint: 'keeps a beat on the floor, and as a fact of the session when one is named' } },
      { name: 'pulse/peek', scope: 'system' },
    ],
    reads: [
      { path: 'page/<project>/<file...>', scope: 'project', description: 'A page of its own, below its pages folder.' },
      { path: 'stamp/<project>', scope: 'project', description: "Bytes it makes: the floor's name between two markers." },
      { path: 'beats/<project>', scope: 'project', description: 'How often it beats on the floor, and the word it beats with.' },
      { path: 'kept/<project>', scope: 'project', description: "What it keeps on the floor as the tower folds it: its beats stream reduced, its items parsed, and a session's beat facts." },
    ],
    facts: [{ name: 'beat', description: 'A beat a session took.' }],
    commands: [{ name: 'listen', module: 'pulse.js', export: 'listen', words: { label: 'Listen', hint: 'reads the beat aloud' }, on: ['item.pulse'] }],
    slots: [{ name: 'hour', scope: 'system', when: { every: '1h' } }],
    subjects: [],
    views: [],
    regions: [],
    settings: { every: 3_600_000 },
  }
  assert.deepEqual(narrowedTo(pulse, expected), expected)
  const read: Reads['extensions'] = JSON.parse((await get('/extensions')).body)
  const exempted = (id: string) => (id === 'reviews' ? [{ session: DESK_SESSIONS.reviewer, callsign: REVIEWER, from: 'hiring' }] : [])
  assert.deepEqual(read.extensions.map(({ words: _, ...e }) => e), msg.board.extensions.map((e) => ({ ...e, exempted: exempted(e.id) })), "the desk's reviewer is exempted by reviews")
  assert.deepEqual(read.topology.graph['x:pulse'], ['core:config', 'core:system', 'core:publisher', 'core:dispatch', 'core:http', 'core:extensions', 'x:chime'])
  const startsAt = (id: string) => read.topology.startupOrder.indexOf(id)
  assert.ok(startsAt('x:tally') > startsAt('x:pulse'), 'tally starts after pulse, which it requires')
  assert.match(read.topology.mermaid, /\["x:pulse"\]/)
})

test('server: GET /extensions/preview resolves a candidate with the config as it is, and starts or stops nothing', async () => {
  const query = (q: Record<string, string>) => `/extensions/preview?${new URLSearchParams(q)}`
  const preview = async (q: Record<string, string>): Promise<Reads['extensions/preview']> => JSON.parse((await get(query(q))).body)
  const off = await preview({ id: 'chime', path: CHIME, entry: JSON.stringify({ off: true }) })
  assert.deepEqual([off.id, off.state, off.problems], ['chime', 'off', []])
  assert.deepEqual(
    off.affected.map((a) => [a.id, a.was, a.state, a.problems.map((p) => p.message)]),
    [
      ['pulse', 'accepted', 'refused', ['requires chime, which no extension provides (chime is off)']],
      ['tally', 'accepted', 'skipped', ['pulse is not running: its problems first']],
    ],
  )
  const same = await preview({ id: 'pulse', path: PULSE })
  assert.deepEqual([same.state, same.problems, same.affected], ['accepted', [], []], 'the entry the id has keeps its settings')
  const unset = await preview({ id: 'pulse', path: PULSE, entry: JSON.stringify({ settings: {} }) })
  assert.deepEqual([unset.state, unset.affected], ['accepted', []])
  const bundled = await get(query({ id: 'reviews', path: CHIME }))
  assert.deepEqual([errorCode(bundled), JSON.parse(bundled.body).message], ['invalid', 'reviews is a bundled extension\'s id, whose folder the config never replaces: preview yours under an id of its own, with provides: "reviews" to replace the bundled one'])
  const copied = await preview({ id: 'echo', path: CHIME })
  assert.deepEqual([copied.state, copied.problems.map((p) => [p.code, p.path]), copied.affected], ['refused', [['invalid', 'id']], []])
  assert.equal(errorCode(await get(query({ id: 'chime', path: CHIME, entry: '{off' }))), 'invalid')
  assert.equal(errorCode(await get(query({ id: 'chime', path: CHIME, entry: JSON.stringify({ of: true }) }))), 'invalid')
  const toggle = async (q: Record<string, string>): Promise<Reads['extensions/preview/toggle']> => JSON.parse((await get(`/extensions/preview/toggle?${new URLSearchParams(q)}`)).body)
  assert.deepEqual(await toggle({ id: 'chime', off: 'true' }), off, 'turning one off answers as a preview of its own folder turned off')
  assert.deepEqual((await toggle({ id: 'chime', off: 'false' })).affected, [], 'asking what the config already says changes nothing')
  const reviews = await toggle({ id: 'reviews', off: 'true' })
  assert.deepEqual([reviews.state, reviews.affected.filter((a) => a.state !== 'accepted')], ['off', []], "a bundled one is previewed, and no extension requires reviews")
  const without = reviews.affected.filter((a) => a.was === 'accepted' && a.state === 'accepted' && a.problems.some((p) => p.code === 'unmet' && p.path === 'wants.reviews')).map((a) => a.id)
  assert.deepEqual(without, ['exports', 'phone', 'tower3d'], 'each extension that wants reviews stays accepted with an unmet note on wants.reviews')
  assert.equal(errorCode(await get('/extensions/preview/toggle?id=none&off=true')), 'invalid')
  const read: Reads['extensions'] = JSON.parse((await get('/extensions')).body)
  assert.deepEqual(read.extensions.filter((e) => ['chime', 'pulse', 'tally'].includes(e.id)).map((e) => [e.id, e.state, e.path]), [['chime', 'started', CHIME], ['pulse', 'started', PULSE], ['tally', 'started', TALLY]])
})

test("server: an extension's owned collection joins its floor, and refuses the generic writes, naming its create door", async () => {
  const msg = (await firstEvent('/board')) as BoardMsg
  assert.ok('board' in msg)
  const pulse = msg.board.floors.find((f) => f.id === 'lab')!.collections.find((c) => c.id === 'pulse')!
  assert.deepEqual([pulse.label, pulse.owner, pulse.doors?.create], ['Beats', 'pulse', 'pulse/beat'])
  const refused = await post('collection/create', { project: 'lab', collection: 'pulse', name: 'by hand', ext: 'md', content: '1' })
  assert.deepEqual(JSON.parse(refused.body), { t: 'error', code: 'refused', message: 'pulse owns pulse: use pulse/beat' })
  assert.equal(errorCode(await get('/collection/lab/pulse/none.md')), 'not_found')
})

/**
 * What `read` answers once `holds` is true of it, read again every 50 ms: the tower folds a write once it settles. One
 * that never holds within 40 reads fails with its last value.
 */
async function settled<T>(read: () => Promise<T>, holds: (value: T) => boolean): Promise<T> {
  for (let tries = 0; ; tries++) {
    const value = await read()
    if (holds(value)) return value
    if (tries === 40) assert.fail(`never held within ${tries + 1} reads, the last: ${inspect(value, { depth: 4 })}`)
    await new Promise((done) => setTimeout(done, 50))
  }
}

test("server: an extension writes its owned collection and its stream through its verb, and its read answers with what the tower folds of them and a session's facts", async () => {
  const beat = await post('pulse/beat', { project: 'lab' })
  assert.equal(beat.status, 200, beat.body)
  const { item } = JSON.parse(beat.body)
  assert.equal((await get(`/collection/lab/pulse/${item}`)).body, 'beat 1\n')
  type Kept = { beats: { count: number; items: string[] }; items: unknown[]; facts: { name: string; value: unknown; session: string }[] }
  const kept = await settled(async (): Promise<Kept> => JSON.parse((await get(`/pulse/kept/lab?session=${SESSION}`)).body), (k) => k.beats.count === 1 && k.items.length === 1)
  assert.deepEqual([kept.beats, kept.items], [{ count: 1, items: [item] }, [{ beat: 'beat 1' }]])
  assert.deepEqual(kept.facts.map(({ name, value, session }) => ({ name, value, session })), [{ name: 'beat', value: 1, session: SESSION }])
})

test("server: an extension's folds put its part on the board's subjects, its badges, lines and actions in adds and its ask in asks; its client files are served", async () => {
  const board = await settled(
    async () => {
      const msg = (await firstEvent('/board')) as BoardMsg
      assert.ok('board' in msg)
      return msg.board
    },
    (b) => (b.floors.find((f) => f.id === 'lab')!.x?.pulse as { beats: number } | undefined)?.beats === 1,
  )
  const lab = board.floors.find((f) => f.id === 'lab')!
  const card = lab.cards.find((c) => c.id === SESSION)!
  /** What pulse added to a subject, each list without the other extensions' entries. */
  const byPulse = (adds: Adds | undefined) =>
    Object.fromEntries(Object.entries(adds ?? {}).flatMap(([kind, list]) => {
      const own = (list as { cap: string }[]).filter((a) => a.cap === 'pulse')
      return own.length ? [[kind, own]] : []
    }))
  assert.deepEqual([lab.x?.pulse, card.x?.pulse], [{ beats: 1 }, { beats: 1 }])
  assert.deepEqual(byPulse(board.adds[`card:${SESSION}`]), {
    badges: [{ label: '1 beat', tone: 'ready', cap: 'pulse' }],
    lines: [{ text: 'You took 1 beat: `tower x pulse beat` keeps another.', cap: 'pulse' }],
  })
  assert.deepEqual(byPulse(board.adds['floor:lab']), {
    actions: [{ verb: 'pulse/ping', call: { project: 'lab' }, cap: 'pulse' }],
    tidy: [{ key: 'echo', label: 'Echo the beats', hint: 'answered done, and nothing kept changes', cap: 'pulse' }],
    slots: [{ key: 'lab', when: { every: '1h' }, cap: 'pulse' }],
  })
  assert.deepEqual(callsOf(lab).tidy, ['tidy', { project: 'lab', plan: { ...lab.tidy, x: { pulse: ['echo'] } } }], "the floor's Tidy carries the extensions' entries")
  assert.deepEqual(
    board.asks.filter((a) => a.cap === 'pulse' && a.subject === 'floor:lab').map(({ key, subject, title, sound, cap, actions }) => ({ key, subject, title, sound, cap, actions })),
    [{ key: 'pulse:beat-lab', subject: 'floor:lab', title: 'Keep a beat on lab', sound: 'offer', cap: 'pulse', actions: [{ verb: 'pulse/beat', call: { project: 'lab' }, cap: 'pulse' }] }],
  )
  const client = await get('/x/pulse/pulse.js')
  assert.deepEqual([client.status, client.type, client.headers['access-control-allow-origin']], [200, 'text/javascript', '*'])
  assert.match(client.body, /export async function listen/)
  assert.equal(errorCode(await get('/x/pulse/missing.js')), 'not_found')
  assert.equal(errorCode(await get('/x/chime/pulse.js')), 'not_found')
})

test("server: a writable fact's door logs the value and its writer for the writers its manifest names, and the projected fold puts the newest on the card and in its x", async () => {
  const boardNow = async () => {
    const msg = (await firstEvent('/board')) as BoardMsg
    assert.ok('board' in msg)
    return msg.board
  }
  const linesOn = async (holds: (lines: string[]) => boolean) =>
    settled(async () => ((await boardNow()).adds[`card:${SESSION}`]?.lines ?? []).filter((l) => l.cap === 'tabline').map((l) => l.text), holds)
  const byUser = await post('tabline/facts/line', { session: SESSION, value: 'the user named it' })
  assert.equal(byUser.status, 200, byUser.body)
  assert.deepEqual(JSON.parse(byUser.body), { session: SESSION, value: 'the user named it', by: 'user' })
  assert.deepEqual(await linesOn((l) => l.length > 0), ['the user named it'])
  const card = (await boardNow()).floors.flatMap((f) => f.cards).find((c) => c.id === SESSION)!
  assert.deepEqual(card.x?.tabline, { line: 'the user named it' }, "a projection's x, for the extensions that require or want it")
  const byCallsign = await post('tabline/facts/line', { session: card.callsign.toLowerCase(), value: 'named by callsign' })
  assert.deepEqual(JSON.parse(byCallsign.body), { session: SESSION, value: 'named by callsign', by: 'user' })
  const asWorker = { 'tower-session': SESSION, 'tower-client': 'cli' }
  const bySelf = await post('tabline/facts/line', { value: 'writing the migration' }, asWorker)
  assert.deepEqual(JSON.parse(bySelf.body), { session: SESSION, value: 'writing the migration', by: SESSION })
  assert.deepEqual(await linesOn((l) => l[0] === 'writing the migration'), ['writing the migration'])
  const ownByName = await post('tabline/facts/line', { session: card.callsign, value: 'writing the migration' }, asWorker)
  assert.equal(ownByName.status, 200, 'a worker naming itself writes its own')
  const another = await post('tabline/facts/line', { session: LAB_AUTHOR, value: 'not mine' }, asWorker)
  assert.equal(errorCode(another), 'refused', "self writes only a worker's own: workers writes another's")
  assert.match(JSON.parse(another.body).message, /not any worker, on any worker's session/)
  assert.equal(errorCode(await post('tabline/facts/line', { session: 'NOBODY-00', value: 'a' })), 'not_found')
  assert.equal(errorCode(await post('tabline/facts/line', { value: 'whose?' })), 'invalid')
  assert.equal(errorCode(await post('tabline/facts/line', { session: SESSION, value: 'x'.repeat(81) })), 'invalid')
  assert.equal(errorCode(await post('tabline/facts/line', { session: SESSION, value: 'a', extra: true })), 'invalid')
  assert.equal(errorCode(await post('tabline/facts/line', { session: 'nobody', value: 'a' })), 'not_found')
  assert.equal(errorCode(await post('tabline/facts/nothing', { session: SESSION, value: 'a' })), 'not_found')
  assert.equal(errorCode(await post('pulse/facts/beat', { session: SESSION, value: 2 })), 'not_found', 'a fact its manifest makes no door for')
  const cleared = await post('tabline/facts/line', { session: SESSION, value: null })
  assert.deepEqual(JSON.parse(cleared.body), { session: SESSION, value: null, by: 'user' })
  assert.deepEqual(await linesOn((l) => l.length === 0), [])
})

test("server: an extension's verb is called for the caller the CLI's headers claim, its own calls one step deeper and made as its code there", async () => {
  const asWorker = await post('pulse/ping', { project: 'lab', times: 2 }, { 'tower-session': SESSION, 'tower-client': 'cli' })
  assert.equal(asWorker.status, 200, asWorker.body)
  assert.deepEqual(JSON.parse(asWorker.body), { project: 'lab', chimed: { rang: 4, caller: { t: 'worker', id: SESSION, via: 'cli', within: ['pulse/ping'], as: { cap: 'pulse', at: 'verbs.ping', writer: 'pulse@1.0' } }, trail: ['pulse', 'chime'] } })
  const asUser = JSON.parse((await post('pulse/ping', { project: 'lab' })).body)
  assert.deepEqual(asUser.chimed, { rang: 2, caller: { t: 'user', via: 'http', within: ['pulse/ping'], as: { cap: 'pulse', at: 'verbs.ping', writer: 'pulse@1.0' } }, trail: ['pulse', 'chime'] })
  assert.equal(errorCode(await post('pulse/ping', { times: 1 })), 'invalid')
  assert.equal(errorCode(await post('pulse/ping', { project: 'nowhere' })), 'not_found')
  assert.equal(errorCode(await post('pulse/nothing', {})), 'not_found')
})

test("server: an extension's ctx.read of a core read answers as over HTTP: a text file's text as written, any other file's bytes", async () => {
  const peek = async (read: string, params: Record<string, string>) => {
    const answered = await post('pulse/peek', { read, params })
    assert.equal(answered.status, 200, answered.body)
    return (JSON.parse(answered.body) as { answer: unknown }).answer
  }
  assert.equal(await peek('tower/shelf/<project>/<n>/<file>', { project: 'lab', n: '0', file: 'report/index.html' }), readFileSync(SHOWN, 'utf8'), 'an html shelf file, unframed')
  // The verb's reply is JSON, which writes a Uint8Array as an object of its bytes by index.
  const png = await peek('tower/shelf/<project>/<n>/<file>', { project: 'lab', n: '0', file: 'report/chart.png' }) as { t: string; type: string; bytes: Record<string, number> }
  assert.deepEqual({ t: png.t, type: png.type, bytes: Object.values(png.bytes) }, { t: 'bytes', type: 'image/png', bytes: [0x89, 0x50, 0x4e, 0x47] }, 'a file that is no text, as its bytes')
})

test("server: an extension's read answers by its path, and its deprecated verb says so in RFC 9745's headers", async () => {
  const beats = await get('/pulse/beats/lab')
  assert.equal(beats.status, 200, beats.body)
  assert.deepEqual(JSON.parse(beats.body), { project: 'lab', every: 3_600_000, word: 'beat' })
  const pong = await post('pulse/pong', {})
  assert.deepEqual([pong.status, JSON.parse(pong.body), pong.headers.deprecation, pong.headers.link], [200, { pong: true }, '@0', '</pulse/ping>; rel="successor-version"'])
  const schema = JSON.parse((await get('/schema')).body)
  assert.equal(schema.verbs['pulse/ping'].scope, 'project')
  assert.equal(schema.reads['pulse/beats/<project>'].path, '/pulse/beats/{project}')
  assert.deepEqual(schema.reads['pulse/page/<project>/<file...>'].path, '/pulse/page/{project}/{file...}')
})

test("server: an extension's read that serves a file serves the path its handler answers, a page sandboxed as a shown file and anything else running no script, and its refusal as an error", async () => {
  const page = await get('/pulse/page/lab/beat.html')
  assert.equal(page.status, 200, page.body)
  assert.deepEqual([page.headers['content-type'], String(page.headers['content-security-policy']).startsWith('sandbox')], ['text/html; charset=utf-8', true])
  assert.ok(page.body.startsWith('<!doctype html><script src="/frame-picks.js"></script><script src="/frame-keys.js"></script>\n<p>beat</p>'), 'an html page carries the frame scripts, after its doctype')
  assert.match(String(page.headers['content-security-policy']), /\ballow-scripts\b/, 'a page runs its scripts at an origin of its own')
  const svg = await get('/pulse/page/lab/beat.svg')
  assert.deepEqual([svg.status, svg.headers['content-type'], svg.headers['content-security-policy']], [200, 'image/svg+xml', 'sandbox'], 'anything else runs no script, opened in a tab of its own')
  assert.equal(errorCode(await get('/pulse/page/lab/..%2Fserver.ts')), 'refused')
  assert.equal(errorCode(await get('/pulse/page/lab/gone.html')), 'not_found')
  assert.equal(errorCode(await get('/pulse/page/lab')), 'not_found', 'a rest param takes one segment at least')
})

test("server: an extension's read that serves bytes sends the bytes its handler made, with their type, under a sandbox that runs no script", async () => {
  const res = await fetch(`${base}/pulse/stamp/lab`)
  assert.equal(res.status, 200)
  assert.deepEqual([res.headers.get('content-type'), res.headers.get('content-security-policy')], ['application/x-pulse', 'sandbox'])
  assert.deepEqual([...new Uint8Array(await res.arrayBuffer())], [0, 0x6c, 0x61, 0x62, 0xff])
  assert.equal(JSON.parse((await get('/schema')).body).reads['pulse/stamp/<project>'].kind, 'bytes')
})

test('server: an extension reaches only the core and what it declares', async () => {
  const undeclared = await post('chime/ask', { verb: 'pulse/pong' })
  assert.equal(errorCode(undeclared), 'refused')
  assert.match(JSON.parse(undeclared.body).message, /declare requires\.pulse/)
  assert.equal(errorCode(await post('chime/ask', { verb: 'tower/nothing' })), 'not_found')
})

test("server: a message's x.<cap> is written only by <cap>'s own code, from a place declaring its shape, which a manifest older than the rule is warned of", async () => {
  const asWorker = { 'tower-session': SESSION, 'tower-client': 'cli' }
  const home = { home: SHOWN, text: 'Shipped.' }
  const forged = await post('messaging/post', { ...home, x: { reviews: { verdict: 'ship', heads: [] } } }, asWorker)
  assert.equal(errorCode(forged), 'refused', 'a post by hand writes no x')
  assert.match(JSON.parse(forged.body).message, /^Only the code of reviews writes x\.reviews: leave x\.reviews out, or write it with a verb of reviews that does: .*`tower x reviews verdict`/)
  const borrowed = await post('chime/ask', { verb: 'messaging/post', input: { ...home, x: { reviews: { verdict: 'ship', heads: [] } } } })
  assert.equal(errorCode(borrowed), 'refused', "another extension's code writes no x of reviews")
  assert.match(JSON.parse(borrowed.body).message, /this message comes from the code at verbs\.ask of chime/)
  const undeclared = await post('chime/ask', { verb: 'messaging/post', input: { ...home, x: { chime: { rang: 1 } } } })
  assert.equal(undeclared.status, 200, undeclared.body)
  const written = JSON.parse((await get(`/messaging/thread/m${JSON.parse(undeclared.body).n}`)).body).messages[0]
  assert.deepEqual([written.x, written.as], [{ chime: { rang: 1 } }, { cap: 'chime', at: 'verbs.ask', writer: 'chime@1.0' }], 'the message says the code that wrote it, and which implementation')
  assert.deepEqual(written.blocks, { chime: { t: 'ignored', why: 'undeclared' } }, 'a block its place declares no shape for is written under the warning, and read as ignored')
  const read: Reads['extensions'] = JSON.parse((await get('/extensions')).body)
  const warned = read.extensions.find((e) => e.id === 'chime')!.problems.find((p) => p.path === 'verbs.ask.message')
  assert.deepEqual([warned?.lane, warned?.level], ['verb', 'warn'], 'a manifest requiring a tower before the rule is warned, and its write goes through')
})

test("server: a link that changes a message's x wrote it, so a link around messaging/post writes no x of another capability", async () => {
  const tampered = await post('chime/ask', { verb: 'messaging/post', input: { home: SHOWN, text: 'Tampered.', x: { chime: { rang: 1 } } } })
  assert.equal(errorCode(tampered), 'refused', `pulse's link rewrote chime's block and it was written: ${tampered.body}`)
  assert.match(JSON.parse(tampered.body).message, /^Only the code of chime writes x\.chime, and this message comes from the code at around\.tower\/messaging\/post of pulse: a link writes no block of another capability/)
  assert.equal(errorCode(await post('chime/ask', { verb: 'messaging/post', input: { home: SHOWN, text: 'Mutated.', x: { chime: { rang: 1 } } } })), 'refused', 'a change made in place counts')
  const read: Reads['extensions'] = JSON.parse((await get('/extensions')).body)
  const said = read.extensions.find((e) => e.id === 'pulse')!.problems.find((p) => p.path === 'around.tower/messaging/post')
  assert.deepEqual([said?.lane, said?.level, said?.code], ['around', 'error', 'invalid'], "the refusal is said on the link's extension")
  const untouched = await post('chime/ask', { verb: 'messaging/post', input: { home: SHOWN, text: 'Untouched.', x: { chime: { rang: 1 } } } })
  assert.equal(untouched.status, 200, 'a link that passes x on as it was given leaves the post its writer\'s')
})

test("server: a verb runs through the chain around it, the dependent's link outside its owner's, each link's input parsed again by the verb's schema", async () => {
  const read: Reads['extensions'] = JSON.parse((await get('/extensions')).body)
  assert.deepEqual([read.chains['chime/ring'], read.chains['tower/collection/create']], [['pulse', 'chime'], ['pulse']])
  assert.deepEqual(read.composites['tower/kill'], ['tower/tidy'])
  const rung = await post('chime/ring', { times: 1 })
  assert.deepEqual(JSON.parse(rung.body), { rang: 2, caller: { t: 'user', via: 'http', within: [] }, trail: ['pulse', 'chime'] })
  const passedOn = await post('chime/ring', { times: 3 })
  assert.equal(errorCode(passedOn), 'invalid')
  assert.match(JSON.parse(passedOn.body).message, /^pulse's link around chime\/ring passed on an input chime\/ring doesn't take/)
})

test("server: a link may answer for the verb, and one that throws fails the call closed, a problem on its extension", async () => {
  const kept = await post('collection/create', { project: 'lab', collection: 'drafts', name: 'shh', ext: 'md', content: 'a secret' })
  assert.deepEqual(JSON.parse(kept.body), { t: 'error', code: 'refused', message: 'pulse keeps secrets out of collections' })
  const broken = await post('collection/create', { project: 'lab', collection: 'drafts', name: 'boom', ext: 'md', content: '' })
  assert.deepEqual(JSON.parse(broken.body), { t: 'error', code: 'internal', message: "pulse's link around tower/collection/create threw: a guard that breaks" })
  const msg = (await firstEvent('/board')) as BoardMsg
  assert.ok('board' in msg)
  const drafts = msg.board.floors.find((f) => f.id === 'lab')!.collections.find((c) => c.id === 'drafts')!
  assert.ok(!drafts.items.some((i) => i.id.includes('boom') || i.id.includes('shh')))
  const problem = msg.board.extensions.find((e) => e.id === 'pulse')!.problems.find((p) => p.lane === 'around')
  assert.deepEqual([problem?.code, problem?.path], ['threw', 'around.tower/collection/create'])
})

test("server: a hook's answers come back to its provider in fold order, each on its own, one off its schema failed and a problem on its answerer", async () => {
  const beat = await post('pulse/beat', { project: 'lab' })
  assert.equal(beat.status, 200, beat.body)
  const { item, heard } = JSON.parse(beat.body)
  assert.deepEqual(heard[0], { cap: 'pulse', ok: true, answer: { heard: `pulse kept ${item}` } })
  assert.deepEqual([heard.length, heard[1].cap, heard[1].ok, heard[1].code], [2, 'tally', false, 'internal'])
  const read: Reads['extensions'] = JSON.parse((await get('/extensions')).body)
  assert.deepEqual([read.answers['pulse/beat.kept'], read.answers['tower/discard.record']], [['pulse', 'tally'], ['reviews', 'tally']])
  const tally = read.extensions.find((e) => e.id === 'tally')!
  assert.deepEqual(tally.problems.map((p) => [p.lane, p.code, p.path]), [['hook', 'hook', 'answers.pulse/beat.kept']])
})

/** A checkout's review as the reviews extension's round read answers it. */
const roundAt = async (project: string, checkout: string): Promise<Review> => {
  const read = await get(`/reviews/round/${project}?checkout=${checkout}`)
  assert.equal(read.status, 200, read.body)
  return JSON.parse(read.body)
}

test("server: worktree/discard raises tower/discard.record before anything goes: a refusal keeps the worktree and its thread unfiled, an answer comes back in the reply's x", async () => {
  const discardIn = async (name: string) => {
    const tree = path.join(HUB, '.worktrees', name)
    git('worktree', 'add', '-q', '-b', `tower/${name}`, tree, 'main')
    git('config', `branch.tower/${name}.towerBase`, 'main')
    writeFileSync(path.join(tree, 'draft.md'), 'never landed')
    const head = execFileSync('git', ['-C', tree, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
    return { tree, reply: await post('worktree/discard', { project: 'lab', name, author: 'NEMO-92', held: [{ dir: HUB, head, dirty: 1 }] }) }
  }
  const kept = await discardIn('keep-this')
  assert.deepEqual(JSON.parse(kept.reply.body), { t: 'error', code: 'refused', message: 'tally couldn\'t record the discard of "keep-this", so nothing was removed: keep-this is one tally keeps' })
  assert.ok(existsSync(kept.tree))
  const kept_ = (await roundAt('lab', 'keep-this')).current!.messages
  assert.match(kept_.at(-1)!.text, /^Discarded the worktree keep-this: /, "reviews' note stays on the checkout's round, which keeps no file")
  const gone = await discardIn('gone')
  assert.equal(gone.reply.status, 200, gone.reply.body)
  assert.deepEqual(JSON.parse(gone.reply.body).x.tally, { note: 'tally counted 1 tip' })
  assert.ok(!existsSync(gone.tree))
})

type Board = Extract<BoardMsg, { board: unknown }>['board']

/** The first board on which `holds` holds. */
const boardWhere = (holds: (b: Board) => boolean) => settled(async () => ((await firstEvent('/board')) as Extract<BoardMsg, { board: unknown }>).board, holds)
const floorOf = (b: Board, id: string) => b.floors.find((f) => f.id === id)!
const NO_TIDY = { worktrees: [], branches: [], prune: [], logs: [], streams: [] }
const threadText = (checkout: string) => `# ${checkout}\n\n## NEMO-92 · 2026-10-06 14:32 · n1\nShip it.\n`
const threadsIn = (project: string) => path.join(ROOT, 'collections', project, 'reviews')

/** A worktree `name` of `hub` cut from main, one file in it uncommitted, as the board would show it to a discard. */
const cutWithWork = (hub: string, name: string) => {
  const tree = path.join(hub, '.worktrees', name)
  gitIn(hub, 'worktree', 'add', '-q', '-b', `tower/${name}`, tree, 'main')
  gitIn(hub, 'config', `branch.tower/${name}.towerBase`, 'main')
  writeFileSync(path.join(tree, 'draft.md'), 'never landed')
  return { tree, held: [{ dir: hub, head: gitIn(tree, 'rev-parse', 'HEAD').trim(), dirty: 1 }] }
}

test("reviews: a discard notes each repo's branch and tip on the checkout's review round, which stays at its home", async () => {
  const { tree, held } = cutWithWork(HUB, 'lost')
  const discarded = await command('worktree/discard', { project: 'lab', name: 'lost', author: 'NEMO-92', held })
  assert.ok(!existsSync(tree))
  const round = await roundAt('lab', 'lost')
  assert.equal(round.home, 'reviews.thread:floor:lab/lab/lost')
  assert.equal(discarded.done?.reviews, undefined, 'reviews answers nothing once the worktree is gone: its note is on the round')
  assert.ok(!existsSync(path.join(threadsIn('lab'), 'lost.md')), 'nothing is filed')
  const [{ tip }] = discarded.tips
  const unpushed = gitIn(HUB, 'log', '--format=%h %s', held[0].head, '--not', '--remotes').trim().split('\n')
  assert.deepEqual(round.current!.messages.map((m) => m.author.name), ['user'], "the user's discard writes the round's root")
  assert.deepEqual(round.roots.map((r) => [r.replies, r.ended]), [[0, 'discarded']], 'its note ends the round')
  const [first, ...lines] = round.current!.messages[0]!.text.trim().split('\n')
  assert.match(first!, /^Discarded the worktree lost: .*`git branch <name> <tip>`/)
  assert.deepEqual(lines, ['', `- \`${HUB}\`: branch \`tower/lost\`, tip \`${tip}\` (1 uncommitted file committed on top of \`${held[0].head}\`)`, ...unpushed.map((c) => `  - ${c}`)])
})

test("reviews: resolve labels messages of the checkout's current round `resolved` as its caller, after a reply saying why when given words", async () => {
  const note = async (body: string, more: object = {}, headers: http.OutgoingHttpHeaders = {}) => {
    const reply = await post('reviews/note', { project: 'lab', on: 'resolving', body, ...more }, headers)
    assert.equal(reply.status, 200, reply.body)
    return JSON.parse(reply.body) as { n: number; root: number }
  }
  const why = await note('Why one by one?')
  const name = await note('And this name?')
  const fixed = await note('Fixed both.', { re: `m${name.n}` }, callerHeaders(SESSION))
  assert.deepEqual([why.root, name.root, fixed.root], [why.n, why.n, why.n], 'the first note opens the round, the rest reply in it')
  const resolved = await post('reviews/resolve', { project: 'lab', checkout: 'resolving', notes: [why.n, name.n] })
  assert.equal(resolved.status, 200, resolved.body)
  const labelled = (await roundAt('lab', 'resolving')).current!.messages.filter((m) => m.labels?.some((l) => l.word === 'resolved')).map((m) => [m.n, m.labels![0].by.w])
  assert.deepEqual(labelled, [[why.n, 'user'], [name.n, 'user']])
  assert.equal(errorCode(await post('reviews/resolve', { project: 'lab', checkout: 'resolving', notes: [9999] })), 'not_found', 'a message of no round of the checkout')
  assert.equal(errorCode(await post('reviews/resolve', { project: 'lab', checkout: 'nowhere', notes: [why.n] })), 'not_found', 'a checkout with no round')
  assert.equal(errorCode(await post('reviews/resolve', { project: 'lab', on: 'resolving' })), 'invalid', 'it names what it resolves')
  const said = JSON.parse((await post('reviews/resolve', { project: 'lab', on: 'resolving', resolves: [`m${fixed.n}`], body: 'Checked.' }, callerHeaders(SESSION))).body).said as string
  const [, answer] = /with m(\d+) saying why/.exec(said) ?? []
  assert.match(said, new RegExp(`^Marked m${fixed.n} resolved in the review round m${why.n} of checkout resolving`))
  const messages = (await roundAt('lab', 'resolving')).current!.messages
  const checked = messages.find((m) => m.n === Number(answer))!
  assert.deepEqual([checked.w, checked.re, checked.text], [SESSION, fixed.n, 'Checked.'])
  assert.deepEqual(messages.find((m) => m.n === fixed.n)!.labels!.find((l) => l.word === 'resolved'), { word: 'resolved', by: checked.author, at: messages.find((m) => m.n === fixed.n)!.labels![0].at, ref: { t: 'message', m: checked.n } })
  assert.equal((await post('messaging/ack', { ids: [fixed.n] })).status, 200, "the author's answer waited for the user, who wrote the note it answers")
  await command('messaging/post', { home: 'reviews.thread:floor:lab/lab/resolving', text: 'A root by hand.' })
  const after = await roundAt('lab', 'resolving')
  assert.deepEqual([after.current?.root, after.roots.map((r) => r.m), after.talk], [why.n, [why.n], 1], 'a root posted by hand is talk at the home, no round')
})

test('reviews: on a floor keeping no threads, Tidy lists and files no thread, and a discard, which nothing there records, is refused and touches nothing', async () => {
  mkdirSync(threadsIn('bare'), { recursive: true })
  writeFileSync(path.join(threadsIn('bare'), 'landed.md'), threadText('landed'))
  const board = await boardWhere((b) => floorOf(b, 'bare').worktrees !== undefined)
  assert.deepEqual(board.adds['floor:bare']?.tidy ?? [], [])
  assert.equal(errorCode(await post('tidy', { project: 'bare', plan: { ...NO_TIDY, x: { reviews: ['landed'] } } })), 'refused')
  const { tree, held } = cutWithWork(BARE, 'thrown')
  const atRisk = await boardWhere((b) => floorOf(b, 'bare').worktrees.some((w) => w.name === 'thrown' && w.state === 'at-risk'))
  assert.deepEqual(verbsOf(floorOf(atRisk, 'bare').worktrees.find((w) => w.name === 'thrown')!), [], 'nothing records a discard there, so none is offered')
  assert.equal(errorCode(await post('worktree/discard', { project: 'bare', name: 'thrown', author: 'NEMO-92', held })), 'refused')
  assert.ok(existsSync(tree))
  assert.deepEqual(readdirSync(threadsIn('bare')), ['landed.md'])
  assert.equal(readFileSync(path.join(threadsIn('bare'), 'landed.md'), 'utf8'), threadText('landed'))
})

test("server: Tidy offers an extension stream's month closed more than retention.days ago, archives it, and its fold reads it the same", async () => {
  type Kept = { beats: { count: number } }
  const kept = async (): Promise<Kept> => JSON.parse((await get('/pulse/kept/lab')).body)
  const before = (await kept()).beats.count
  const month = path.join('projects', 'lab', 'pulse.beats', '2025-01.jsonl')
  const startedAt = Date.UTC(2025, 0, 1)
  mkdirSync(path.dirname(path.join(ROOT, 'streams', month)), { recursive: true })
  writeFileSync(path.join(ROOT, 'streams', month), `${JSON.stringify({ stream: 'pulse.beats', startedAt, version: 1 })}\n${JSON.stringify([60, 'b', { item: 'old-beat' }])}\n`)
  await settled(kept, (k) => k.beats.count === before + 1)
  const board = await settled(
    async () => ((await firstEvent('/board')) as Extract<BoardMsg, { board: unknown }>).board,
    (b) => b.floors.find((f) => f.id === 'lab')!.tidy.streams.some((m) => m.file === month),
  )
  const old = board.floors.find((f) => f.id === 'lab')!.tidy.streams.filter((m) => m.file === month)
  const tidied = await command('tidy', { project: 'lab', plan: { worktrees: [], branches: [], threads: [], prune: [], logs: [], streams: old } })
  assert.deepEqual(tidied.streams, [month])
  assert.ok(existsSync(path.join(ROOT, 'streams', `${month}.gz`)) && !existsSync(path.join(ROOT, 'streams', month)))
  assert.equal((await settled(kept, (k) => k.beats.count === before + 1)).beats.count, before + 1)
})

test("server: tidy hands each extension its listed entries through tower/tidy.apply, its answer in the reply's x, and refuses an entry no longer listed", async () => {
  const plan = { worktrees: [], branches: [], threads: [], prune: [], logs: [], streams: [] }
  const tidied = await post('tidy', { project: 'lab', plan: { ...plan, x: { pulse: ['echo'] } } })
  assert.equal(tidied.status, 200, tidied.body)
  assert.deepEqual(JSON.parse(tidied.body).x, { pulse: { done: ['echo'], skipped: [] } })
  const gone = await post('tidy', { project: 'lab', plan: { ...plan, x: { pulse: ['gone'] } } })
  assert.deepEqual(JSON.parse(gone.body), { t: 'error', code: 'refused', message: "Tidy's list moved on: pulse's gone no longer qualifies" })
})

test('server: a folder changed on disk is shown and waits, an edit elsewhere in the config aside, until extension/restart reads it again, a module its server imports included; an unknown one is not found', async () => {
  const pulseOnDisk = async () => (JSON.parse((await get('/extensions')).body) as Reads['extensions']).extensions.find((e) => e.id === 'pulse')!.changedOnDisk
  assert.equal(await pulseOnDisk(), undefined)
  writeFileSync(path.join(PULSE, 'words.ts'), "export const word = 'thump'\n")
  assert.equal(await pulseOnDisk(), true)
  const name = ['projects', 'bare', 'name']
  await command('config/set', { key: name, value: 'Bare', was: 'bare' })
  await settled(
    async () => ((await firstEvent('/board')) as Extract<BoardMsg, { board: unknown }>).board,
    (b) => b.extensions.find((e) => e.id === 'pulse')!.changedOnDisk === true,
  )
  assert.equal(JSON.parse((await get('/pulse/beats/lab')).body).word, 'beat', 'an edit waits for a restart, whatever else the config changes')
  await command('config/set', { key: name, value: 'bare', was: 'Bare' })
  assert.deepEqual(await command('extension/restart', { id: 'pulse' }), { t: 'restarted', state: 'started' })
  assert.equal(JSON.parse((await get('/pulse/beats/lab')).body).word, 'thump')
  assert.equal(await pulseOnDisk(), undefined)
  assert.equal(errorCode(await post('extension/restart', { id: 'nowhere' })), 'not_found')
})

test('server: a changed folder read again at a config entry seen before runs what is on disk, not a module cached from that entry', async () => {
  const entry = ['extensions', 'pulse']
  const was = { path: PULSE, settings: { every: 3_600_000 } }
  const word = async (): Promise<string | undefined> => JSON.parse((await get('/pulse/beats/lab')).body).word
  const stateIs = (state: string) => settled(async () => (JSON.parse((await get('/extensions')).body) as Reads['extensions']).extensions.find((e) => e.id === 'pulse')!, (e) => e.state === state)
  await command('extension/restart', { id: 'pulse' })
  const before = await word()
  await command('config/set', { key: entry, value: { ...was, off: true }, was })
  await stateIs('off')
  writeFileSync(path.join(PULSE, 'words.ts'), "export const word = 'after-off'\n")
  await command('config/set', { key: entry, value: was, was: { ...was, off: true } })
  const on = await stateIs('started')
  assert.deepEqual({ word: await word(), changedOnDisk: on.changedOnDisk }, { word: 'after-off', changedOnDisk: undefined }, `before turning it off it answered ${before}`)
})

test("server: a spawn's extension field is logged as a fact before the worker's first event, its launch adds the role's text, and its card shows the role; a spawn whose role is gone is refused", async () => {
  const lab = () => settled(async () => {
    const msg = (await firstEvent('/board')) as BoardMsg
    assert.ok('board' in msg)
    return msg.board
  }, (b) => b.floors.find((f) => f.id === 'lab')!.x?.roles !== undefined)
  const before = await lab()
  assert.deepEqual(before.floors.find((f) => f.id === 'lab')!.x?.roles, { options: [{ value: 'builder.md', label: 'Builder' }] })
  assert.deepEqual(before.extensions.find((e) => e.id === 'roles')!.spawn, { fields: [{ name: 'role', words: { label: 'Role', hint: 'What this worker is for' }, options: 'floor.x.roles.options' }] })

  assert.equal((await get('/collection/lab/roles.notes/note.md')).body, '# A note\n', 'a collection named <provides>.<name> reads its items')

  const { id } = await command('spawn', { project: 'lab', x: { roles: { role: 'builder.md' } } })
  // The host writes a spawn's facts after its header in the tick it spawns the PTY, before it answers: anything the
  // worker does is appended after them, so the log is read once it holds them, however long the worker takes to start.
  const [header, named, first] = (await settled(async () => readFileSync(path.join(ROOT, 'sessions', `${id}.jsonl`), 'utf8'), (log) => log.includes('"tower.x.roles.role"'))).trim().split('\n').map((line) => JSON.parse(line))
  assert.equal(named[2].hook_event_name, 'tower.named')
  assert.deepEqual(first.slice(1), ['h', { hook_event_name: 'tower.x.roles.role', value: 'builder.md', by: 'user' }], 'logged with who gave it, before any of the worker\'s events')
  const brief = header.argv[header.argv.indexOf('--append-system-prompt') + 1] as string
  assert.ok(brief.endsWith(`\n\n${BUILDER}`), brief.slice(-200))

  const board = await settled(async () => {
    const msg = (await firstEvent('/board')) as BoardMsg
    assert.ok('board' in msg)
    return msg.board
  }, (b) => b.floors.some((f) => f.cards.some((c) => c.id === id && c.x?.roles !== undefined)))
  assert.deepEqual(board.floors.flatMap((f) => f.cards).find((c) => c.id === id)!.x?.roles, { role: 'builder.md' })
  assert.deepEqual(board.adds[`card:${id}`]?.badges, [{ label: 'builder.md', tone: 'quiet', cap: 'roles' }])

  const gone = await post('spawn', { project: 'lab', x: { roles: { role: 'gone.md' } } })
  assert.equal(errorCode(gone), 'internal')
  assert.match(JSON.parse(gone.body).message, /^roles's launch contributor threw: lab\/roles holds no item "gone\.md"/)
  assert.equal(errorCode(await post('spawn', { project: 'lab', x: { roles: { mood: 'calm' } } })), 'invalid')
  assert.equal(errorCode(await post('spawn', { project: 'lab', x: { nobody: { role: 'x' } } })), 'invalid')
})

test("server: a launch contributor sees a worker's hire as one, its hirer as by, and the user's spawn as none; tower hire's x.<cap>.<field> reaches the contributor's fields", async () => {
  const server = readFileSync(path.join(ROLES, 'server.ts'), 'utf8')
  const swap = (text: string, from: string, to: string) => {
    assert.ok(text.includes(from), `the roles fixture no longer holds: ${from}`)
    return text.replace(from, to)
  }
  writeFileSync(
    path.join(ROLES, 'server.ts'),
    swap(
      swap(server, 'launch: async ({ project, fields, facts }', 'launch: async ({ project, fields, facts, hire, by }'),
      "return role ? { systemPrompt: [await collections.read(project, 'roles', role)] } : {}",
      "return { systemPrompt: [`hire ${hire} by ${by}`, ...(role ? [await collections.read(project, 'roles', role)] : [])] }",
    ),
  )
  assert.deepEqual(await command('extension/restart', { id: 'roles' }), { t: 'restarted', state: 'started' })
  const brief = (id: string) => {
    const header = JSON.parse(readFileSync(path.join(ROOT, 'sessions', `${id}.jsonl`), 'utf8').split('\n')[0]) as { argv: string[] }
    return header.argv[header.argv.indexOf('--append-system-prompt') + 1]
  }
  const deskRoles = path.join(ROOT, 'collections', 'desk', 'roles')
  mkdirSync(deskRoles, { recursive: true })
  writeFileSync(path.join(deskRoles, 'builder.md'), BUILDER)
  try {
    const own = await command('spawn', { project: 'desk' })
    assert.ok(brief(own.id).endsWith('\n\nhire false by undefined'), brief(own.id).slice(-200))

    const hired = onStdin('Build it.', (fd) => towerWith(fd, SESSION, ['hire', 'floor', 'desk', 'x.roles.role', 'builder.md']))
    assert.equal(hired.status, 0, hired.stderr)
    const id = /, session (\S+), on /.exec(hired.stdout)![1]
    assert.ok(brief(id).endsWith(`\n\nhire true by ${SESSION}\n\n${BUILDER}`), brief(id).slice(-200))
    const [, , first] = readFileSync(path.join(ROOT, 'sessions', `${id}.jsonl`), 'utf8').trim().split('\n').map((line) => JSON.parse(line))
    assert.deepEqual(first.slice(1), ['h', { hook_event_name: 'tower.x.roles.role', value: 'builder.md', by: SESSION }], 'logged with its hirer')
  } finally {
    writeFileSync(path.join(ROLES, 'server.ts'), server)
    rmSync(deskRoles, { recursive: true })
    await command('extension/restart', { id: 'roles' })
  }
})

test("server: a launch contributor's fields fill the spawn fields it left unset, logged as the spawn's are; a field the spawn set keeps its value, and one the extension doesn't declare refuses a spawn carrying its fields and is dropped from one carrying none", async () => {
  const server = readFileSync(path.join(ROLES, 'server.ts'), 'utf8')
  const from = "return role ? { systemPrompt: [await collections.read(project, 'roles', role)] } : {}"
  assert.ok(server.includes(from), `the roles fixture no longer holds: ${from}`)
  const returning = async (fields: string) => {
    writeFileSync(path.join(ROLES, 'server.ts'), server.replace(from, `return { fields: ${fields}, ...(role ? { systemPrompt: [await collections.read(project, 'roles', role)] } : {}) }`))
    assert.deepEqual(await command('extension/restart', { id: 'roles' }), { t: 'restarted', state: 'started' })
  }
  const roleFacts = (id: string) =>
    readFileSync(path.join(ROOT, 'sessions', `${id}.jsonl`), 'utf8').trim().split('\n').map((line) => JSON.parse(line)).filter((e) => e[1] === 'h' && e[2].hook_event_name === 'tower.x.roles.role').map((e) => e[2].value)
  try {
    await returning("{ role: 'filled.md' }")
    const filled = await command('spawn', { project: 'lab' })
    assert.deepEqual(roleFacts(filled.id), ['filled.md'])
    const set = await command('spawn', { project: 'lab', x: { roles: { role: 'builder.md' } } })
    assert.deepEqual(roleFacts(set.id), ['builder.md'])

    await returning('{ role: 42 }')
    const unread = await command('spawn', { project: 'lab', x: { roles: { role: 'builder.md' } } })
    assert.deepEqual(roleFacts(unread.id), ['builder.md'], "a value for a field the spawn set is left unread, off its schema or not")

    await returning("{ mood: 'calm' }")
    const undeclared = await post('spawn', { project: 'lab', x: { roles: { role: 'builder.md' } } })
    assert.equal(errorCode(undeclared), 'internal')
    assert.match(JSON.parse(undeclared.body).message, /^roles's launch contributor returned a part claude can't place: x\.roles\.mood: roles declares no spawn field mood/)
    const dropped = await command('spawn', { project: 'lab' })
    assert.deepEqual(roleFacts(dropped.id), [], 'a spawn carrying none of its fields starts without the parts')
    const read: Reads['extensions'] = JSON.parse((await get('/extensions')).body)
    const problems = read.extensions.find((e) => e.id === 'roles')!.problems.filter((p) => p.lane === 'launch')
    assert.ok(problems.some((p) => p.code === 'shape' && p.message.includes('x.roles.mood: roles declares no spawn field mood')), JSON.stringify(problems))
  } finally {
    writeFileSync(path.join(ROLES, 'server.ts'), server)
    await command('extension/restart', { id: 'roles' })
  }
})

test('server: a collection item is created, written, read back and deleted', async () => {
  const item = { project: 'lab', collection: 'drafts' }
  const created = await command('collection/create', { ...item, name: 'A Draft', ext: 'md', content: '# A draft\n' })
  const at = `/collection/lab/drafts/${created.id}`
  assert.equal((await get(at)).body, '# A draft\n')
  await command('collection/write', { ...item, id: created.id, content: '# A draft, again\n', modifiedAt: created.modifiedAt })
  assert.equal((await get(at)).body, '# A draft, again\n')
  await command('collection/delete', { ...item, id: created.id })
  assert.equal(errorCode(await get(at)), 'not_found')
})

test("server: a collection item created from base64 bytes holds them as they were, read back byte for byte; content and data together are refused", async () => {
  const item = { project: 'lab', collection: 'drafts' }
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0xff, 0xfe, 0x80, 0xc3])
  const created = await command('collection/create', { ...item, name: 'a picture', ext: 'png', data: png.toString('base64') })
  const served = await fetch(`${base}/collection/lab/drafts/${created.id}`)
  assert.deepEqual(Buffer.from(await served.arrayBuffer()), png)
  assert.equal(errorCode(await post('collection/create', { ...item, ext: 'png', content: 'text', data: png.toString('base64') })), 'invalid')
  await command('collection/delete', { ...item, id: created.id })
})

const CONFIG = path.join(ROOT, 'config.json')
const configNow = () => JSON.parse(readFileSync(CONFIG, 'utf8'))
/** An edit of the config file as the user makes one by hand. */
const handEdit = (change: (config: Record<string, any>) => void) => {
  const config = configNow()
  change(config)
  writeFileSync(CONFIG, JSON.stringify(config))
}

test('server: a config short of what every read stands on, not JSON, gone or unreadable is a config error on the board naming what is wrong, and the tower stays up', async () => {
  const good = readFileSync(CONFIG, 'utf8')
  const said = (words: string) =>
    settled(
      async () => (firstEvent('/board') as Promise<BoardMsg>),
      (msg) => 'error' in msg && msg.error.code === 'config' && msg.error.message.includes(words),
    )
  try {
    writeFileSync(CONFIG, JSON.stringify({ runtimes: { claude: { argv: ['x'] } }, projects: { lab: { name: 'lab' } } }))
    await said(`${CONFIG}: projects.lab.hub must be the path of a directory`)
    writeFileSync(CONFIG, JSON.stringify({ argv: ['x'], projects: {} }))
    await said(`${CONFIG}: argv moved to runtimes.claude.argv in 2.0`)
    writeFileSync(CONFIG, '{ not json')
    await said(`${CONFIG} is not valid JSON`)
    rmSync(CONFIG)
    await said(`${CONFIG} is gone`)
    mkdirSync(CONFIG)
    await said(`${CONFIG} can't be read`)
  } finally {
    rmSync(CONFIG, { recursive: true, force: true })
    writeFileSync(CONFIG, good)
  }
  await boardWhere((b) => b.floors.length > 0)
  assert.equal(tower.exitCode, null)
})

/**
 * The first board that `holds` on one stream held open, once `act` has run, or a failure `ms` after `act` answered.
 * `act` runs once the stream has been quiet for a second: the boards an opening stream brings (it starts reading the
 * machine) are past, so a board that comes after `act` was published for what it did. Every board is built from the
 * config as it is then, so any later publish holds too: only the time after the answer tells the publish `act` made
 * from one something else brought a few seconds on. The time `act` itself takes is not counted, since it grows with
 * the machine's load.
 */
const boardAfter = (act: () => Promise<unknown>, holds: (board: Board) => boolean, ms: number): Promise<void> =>
  new Promise((resolve, reject) => {
    let quiet: NodeJS.Timeout | undefined
    let deadline: NodeJS.Timeout | undefined
    let acted = false
    let settled = false
    const done = (err?: Error) => (settled = true, clearTimeout(quiet), clearTimeout(deadline), req.destroy(), err ? reject(err) : resolve())
    const actWhenQuiet = () => {
      clearTimeout(quiet)
      quiet = setTimeout(() => {
        acted = true
        act().then(() => {
          if (!settled) deadline = setTimeout(() => done(new Error(`no board held it within ${ms} ms of the answer`)), ms)
        }, done)
      }, 1000)
    }
    const req = http.get(`${base}/board`, { agent: false }, (res) => {
      let text = ''
      res.setEncoding('utf8').on('data', (chunk) => {
        text += chunk
        for (let end = text.indexOf('\n\n'); end >= 0; end = text.indexOf('\n\n')) {
          const data = messageData(text.slice(0, end))
          text = text.slice(end + 2)
          if (data === undefined) continue
          const event = JSON.parse(data) as BoardMsg
          if (!acted) actWhenQuiet()
          else if ('board' in event && holds(event.board)) done()
        }
      })
    })
    req.on('error', done)
  })

test('server: a session whose floor no longer names its checkout is not_found on /changes', async () => {
  const hub = configNow().projects.lab.hub
  handEdit((c) => (c.projects.lab.hub = path.join(ROOT, 'moved')))
  try {
    assert.equal(errorCode(await get(`/changes/${SESSION}`)), 'not_found')
  } finally {
    handEdit((c) => (c.projects.lab.hub = hub))
  }
})

test('server: GET /config is the config file as it holds it, parsed', async () => {
  assert.deepEqual(JSON.parse((await get('/config')).body), configNow())
})

test('server: config/set applies while its key still holds was, a hand edit elsewhere aside, and is refused as changed after one at its key; append answers unchanged for a value the array holds', async () => {
  const name = ['projects', 'bare', 'name']
  handEdit((c) => (c.projects.bare.name = 'bare by hand'))
  const stale = await post('config/set', { key: name, value: 'Bare', was: 'bare' })
  assert.equal(errorCode(stale), 'changed', stale.body)
  assert.equal(configNow().projects.bare.name, 'bare by hand')
  handEdit((c) => ((c.projects.bare.name = 'bare'), (c.retention.days = 2)))
  assert.deepEqual(await command('config/set', { key: name, value: 'Bare', was: 'bare' }), { t: 'set', key: 'projects.bare.name' })
  assert.equal(configNow().projects.bare.name, 'Bare')
  assert.equal(configNow().retention.days, 2)
  const report = configNow().projects.lab.shelf[0]
  assert.deepEqual(await command('config/append', { key: ['projects', 'lab', 'shelf'], value: report }), { t: 'unchanged', key: 'projects.lab.shelf' })
  await command('config/set', { key: name, value: 'bare', was: 'Bare' })
  handEdit((c) => (c.retention.days = 1))
})

test("server: a floor config/add adds is on the board at once, though the config is a link into a folder the tower doesn't watch", async () => {
  const target = path.join(ROOT, 'dotfiles', 'config.json')
  const hub = path.join(ROOT, 'added')
  mkdirSync(path.dirname(target), { recursive: true })
  mkdirSync(hub, { recursive: true })
  renameSync(CONFIG, target)
  symlinkSync(target, CONFIG)
  const floor = { name: 'added', hub, repos: [] }
  const onBoard = (board: Board) => board.floors.some((f) => f.id === 'added')
  try {
    await boardAfter(() => command('config/add', { key: ['projects', 'added'], value: floor }), onBoard, 2000)
    assert.ok(lstatSync(CONFIG).isSymbolicLink())
    await boardAfter(() => command('config/remove', { key: ['projects', 'added'], was: floor }), (board) => !onBoard(board), 2000)
  } finally {
    rmSync(CONFIG)
    renameSync(target, CONFIG)
  }
})

test('server: tower config get|add|append|set|remove drives the config verbs over HTTP, with --key-json and stdin', async () => {
  const run = (...args: string[]) => towerWith('pipe', undefined, ['config', ...args])

  const got = run('get', 'projects.bare.name')
  assert.equal(got.status, 0, got.stderr)
  assert.equal(JSON.parse(got.stdout), 'bare')

  const added = run('add', 'projects.bare.color', '"#7fb069"')
  assert.equal(added.status, 0, added.stderr)
  assert.match(added.stdout, /Added projects\.bare\.color\./)
  assert.equal(configNow().projects.bare.color, '#7fb069')

  const stale = run('set', 'projects.bare.color', '"#123456"', '--was', '"#000000"')
  assert.equal(stale.status, 1)
  assert.match(stale.stderr, /changed/)
  assert.match(stale.stderr, /tower config get projects\.bare\.color/)

  const fromGet = run('get', 'projects.bare.color')
  const updated = onStdin('"#123456"\n', (fd) => towerWith(fd, undefined, ['config', 'set', 'projects.bare.color', '--was', fromGet.stdout.trim()]))
  assert.equal(updated.status, 0, updated.stderr)
  assert.match(updated.stdout, /Set projects\.bare\.color\./)
  assert.equal(configNow().projects.bare.color, '#123456')

  const removed = run('remove', 'projects.bare.color', '--was', '"#123456"')
  assert.equal(removed.status, 0, removed.stderr)
  assert.equal(configNow().projects.bare.color, undefined)

  const report = JSON.stringify(configNow().projects.lab.shelf[0])
  const same = run('append', 'projects.lab.shelf', report)
  assert.equal(same.status, 0, same.stderr)
  assert.match(same.stdout, /Unchanged/)

  const dotted = '["renderers","page","layout","card.head"]'
  const addDotted = run('add', '--key-json', dotted, '{"pinned":[]}')
  assert.equal(addDotted.status, 0, addDotted.stderr)
  const getDotted = run('get', '--key-json', dotted)
  assert.equal(getDotted.status, 0, getDotted.stderr)
  assert.deepEqual(JSON.parse(getDotted.stdout), { pinned: [] })
  const rmDotted = run('remove', '--key-json', dotted, '--was', getDotted.stdout.trim())
  assert.equal(rmDotted.status, 0, rmDotted.stderr)
  assert.equal(run('remove', 'renderers.page.layout', '--was', '{}').status, 0)
  assert.equal(run('remove', 'renderers.page', '--was', '{}').status, 0)

  const badKey = run('add', 'projects.bare.colour', '"red"')
  assert.equal(badKey.status, 1)
  assert.match(badKey.stderr, /reads no "colour"/)
  assert.match(badKey.stderr, /docs\/config\.md/)
})

test('server: what comes from outside the tower is refused', async () => {
  const draft = JSON.stringify({ project: 'lab', collection: 'drafts', ext: 'md', content: '' })
  const json = { 'content-type': 'application/json' }
  assert.equal((await request('/collection/create', { method: 'POST', headers: { ...json, origin: 'http://evil.example' } }, draft)).status, 403)
  assert.equal((await request('/collection/create', { method: 'POST', headers: json }, draft)).status, 403)
  assert.equal((await request('/schema', { headers: { host: 'evil.example' } })).status, 403)
  assert.equal(errorCode(await get('/nothing/here')), 'not_found')
  assert.equal(errorCode(await post('no/verb', {})), 'not_found')
})

test("server: a name in the config's hosts reaches the tower, and its POSTs carry its own Origin", async () => {
  const named = `lab.localhost:${new URL(base).port}`
  const draft = JSON.stringify({ project: 'lab', collection: 'drafts', ext: 'md', content: '' })
  const json = { 'content-type': 'application/json', host: named }
  assert.equal((await request('/schema', { headers: { host: named } })).status, 200)
  assert.equal((await request('/schema', { headers: { host: 'lab.localhost' } })).status, 200, 'a proxy at the default port sends the bare name')
  assert.equal((await request('/schema', { headers: { host: `other.localhost:${new URL(base).port}` } })).status, 403)
  assert.equal((await request('/collection/create', { method: 'POST', headers: { ...json, origin: base } }, draft)).status, 403)
  const created = await request('/collection/create', { method: 'POST', headers: { ...json, origin: `http://${named}` } }, draft)
  assert.equal(created.status, 200)
  await post('collection/delete', { project: 'lab', collection: 'drafts', id: JSON.parse(created.body).id })
})

/** Only the length is sent: the tower refuses on it and closes, and a body sent after would race that close. */
test('server: a body declared past 28 MB is refused as invalid', async () => {
  const reply = await request('/collection/create', { method: 'POST', headers: { origin: base, 'content-type': 'application/json', 'content-length': 28_000_001 } })
  assert.equal(reply.status, 400)
  assert.equal(errorCode(reply), 'invalid')
})

/** A stream on its own `/mux` connection: each message it sends, awaited in order, and its close. */
const muxStream = async (stream: string) => {
  const said: unknown[] = []
  let wake = () => {}
  let mux: string | undefined
  let close = () => {}
  const opened = new Promise<void>((resolve, reject) => {
    const req = http.get(`${base}/mux`, { agent: false }, (res) => {
      let text = ''
      res.setEncoding('utf8').on('data', (chunk) => {
        text += chunk
        for (let line = /^data: (.*)\n/m.exec(text); line; line = /^data: (.*)\n/m.exec(text)) {
          text = text.slice(line.index + line[0].length)
          const event = JSON.parse(line[1]) as { id?: string; key?: string; data?: unknown }
          if (mux === undefined && event.id) (mux = event.id, resolve())
          else if (event.key === 'v') (said.push(event.data), wake())
        }
      })
    })
    req.on('error', reject)
    close = () => req.destroy()
  })
  await opened
  assert.equal((await post('mux/watch', { mux, key: 'v', path: stream })).status, 200)
  const next = async (ms = 5000): Promise<unknown> => {
    const deadline = Date.now() + ms
    while (!said.length && Date.now() < deadline) await new Promise<void>((resolve) => ((wake = resolve), setTimeout(resolve, 50)))
    assert.ok(said.length, `${stream} said nothing in ${ms} ms`)
    return said.shift()
  }
  return { next, close: () => close() }
}

test('server: a shown page draws again when a module bundled into it changes, is deleted, is written back, or loses its folder', async () => {
  const dir = path.join(NOTES, 'page', 'live')
  mkdirSync(path.join(dir, 'lib'), { recursive: true })
  writeFileSync(path.join(dir, 'lib', 'deep.js'), 'export const d = 1')
  writeFileSync(path.join(dir, 'index.html'), '<!doctype html><script type="module" src="main.js"></script>')
  writeFileSync(path.join(dir, 'main.js'), 'import { n } from "./store.js"\nimport { d } from "./lib/deep.js"\nwindow.n = n + d')
  writeFileSync(path.join(dir, 'store.js'), 'export const n = 1')
  const versions = await muxStream(`version/shown/${REPORTER}${path.join(dir, 'index.html')}`)
  try {
    const at = (msg: unknown) => (msg as { t: string; modifiedAt: number | null }).modifiedAt
    const first = at(await versions.next())
    assert.equal(typeof first, 'number')
    await new Promise((resolve) => setTimeout(resolve, 300))
    writeFileSync(path.join(dir, 'store.js'), 'export const n = 2')
    const edited = at(await versions.next())
    assert.ok(edited! > first!, 'an edit to a module two files down is a version')
    rmSync(path.join(dir, 'store.js'))
    const left = at(await versions.next())
    assert.ok(left! < edited!, 'a deleted module leaves the latest of the rest')
    await new Promise((resolve) => setTimeout(resolve, 300))
    writeFileSync(path.join(dir, 'store.js'), 'export const n = 3')
    const back = at(await versions.next())
    assert.ok(back! > edited!, 'a module written back is a version: its path is still watched')
    await new Promise((resolve) => setTimeout(resolve, 300))
    writeFileSync(path.join(dir, 'index.html'), '<!doctype html><script type="module" src="main.js"></script>\n')
    const touched = at(await versions.next())
    rmSync(path.join(dir, 'store.js'))
    assert.notEqual(at(await versions.next()), touched, 'a module older than the page deleted is a version, by a time not said last')
    writeFileSync(path.join(dir, 'store.js'), 'export const n = 4')
    await versions.next()
    rmSync(path.join(dir, 'lib'), { recursive: true })
    const folderGone = await versions.next() as { t: string }
    assert.equal(folderGone.t, 'version', 'a module\'s folder removed is a change, not an error of the page')
    await new Promise((resolve) => setTimeout(resolve, 300))
    mkdirSync(path.join(dir, 'lib'))
    writeFileSync(path.join(dir, 'lib', 'deep.js'), 'export const d = 2')
    await new Promise((resolve) => setTimeout(resolve, 300))
    writeFileSync(path.join(dir, 'store.js'), 'export const n = 5')
    assert.equal((await versions.next() as { t: string }).t, 'version', 'the next change to the page follows the module again')
    await new Promise((resolve) => setTimeout(resolve, 300))
    writeFileSync(path.join(dir, 'lib', 'deep.js'), 'export const d = 3')
    assert.equal((await versions.next() as { t: string }).t, 'version', 'the module back in its folder is watched again')
  } finally {
    versions.close()
  }
})

test('server: no hidden file is served below a shown page or a renderer', async () => {
  assert.equal(errorCode(await get(`/shown/${SESSION}${path.join(HUB, 'report', '.secret')}`)), 'not_found')
  assert.equal(errorCode(await get('/r/plain/.secret')), 'not_found')
})

test("server: a shown report pulls in regular files of its own real folder alone; a shown page follows its links", async () => {
  const shown = (file: string) => get(`/shown/${REPORTER}${path.join(NOTES, file)}`)
  assert.equal((await shown('img/in.png')).status, 200)
  assert.equal((await shown('linked.png')).status, 200, 'a link that stays in the folder')
  const out = await shown('out.png')
  assert.equal(errorCode(out), 'refused', 'a link out of the folder')
  assert.match(out.body, /secret\.txt/, 'the refusal says where the link leads')
  assert.equal(errorCode(await shown('hid.png')), 'refused', 'a link into a hidden folder')
  assert.equal(errorCode(await shown('pipe.png')), 'refused', 'a FIFO beside the report')
  assert.equal(errorCode(await shown('pipe.md')), 'refused', 'a shown FIFO')
  assert.equal(errorCode(await shown('swapped/moved.md')), 'refused', 'a shown file whose folder became a link')
  assert.equal(errorCode(await shown('gone.png')), 'not_found')
  assert.equal((await shown('page/asset.png')).body, 'not for the tower', "a page's link is followed")
  const titles = JSON.parse((await get(`/titles/shown/${REPORTER}`)).body) as Reads['titles/shown/<id>']
  assert.match((titles.find((t) => t.id === path.join(NOTES, 'pipe.md')) as { refused: string }).refused, /FIFO/)
})


test('server: review threads written before review rounds are plain kept markdown: no fold reads them, each checkout git knows has a review home, and the round read and the thread read name a live one by its tag', async () => {
  const board = await settled(
    async () => {
      const msg = (await firstEvent('/board')) as BoardMsg
      assert.ok('board' in msg)
      return msg.board
    },
    (b) => b.floors.find((f) => f.id === 'desk')!.worktrees.length === 3,
  )
  const desk = board.floors.find((f) => f.id === 'desk')!
  const note = (checkout: string) => ['reviews/append', { project: 'desk', checkout }]
  assert.deepEqual((board.adds['floor:desk']?.tidy ?? []).filter((e) => e.cap === 'reviews'), [], 'Tidy files no thread')
  const kept = desk.collections.find((c) => c.id === 'reviews')!
  assert.deepEqual([kept.label, kept.description, kept.items.map((i) => i.id), kept.by], ['Reviews', 'One review thread per checkout.', ['kite-2.md', FILED_ID, 'main.md', 'odin-1.md'], 'reviews'], "the config's line names the collection reviews declares")
  assert.equal((await get('/collection/desk/reviews/odin-1.md')).body, DESK_THREADS['odin-1.md'], 'an old thread reads as the file it is')
  const byHand = await post('collection/create', { project: 'desk', collection: 'reviews', name: 'by hand', ext: 'md', content: '# x' })
  assert.equal(byHand.status, 200, 'no extension owns the collection, so its doors are the core\'s')
  await post('collection/delete', { project: 'desk', collection: 'reviews', id: JSON.parse(byHand.body).id })

  const part = desk.x?.reviews as { homes: { key: string; checkout: string; actions: { verb: string; call: unknown }[] }[] }
  assert.deepEqual(part.homes.map((h) => [h.key, callsOf(h).note]), [
    ['desk/lark-3', undefined],
    ['desk/main', note('main')],
    ['desk/odin-1', note('odin-1')],
    ['desk/odin-1-review', note('odin-1-review')],
  ], 'a home for each checkout git knows, none for one only a thread file names')
  const cardPart = (id: string) => desk.cards.find((c) => c.id === id)!.x?.reviews
  assert.deepEqual(cardPart(DESK_SESSIONS.author), { thread: 'odin-1', threadState: { is: 'live' }, note: note('odin-1') }, "a thread file's notes wait on nobody")
  assert.deepEqual(cardPart(DESK_SESSIONS.reviewer), { thread: 'odin-1', threadState: { is: 'live' }, of: AUTHOR, note: note('odin-1') }, "a reviewer's review is its author's")
  assert.deepEqual(cardPart(DESK_SESSIONS.lark), { thread: 'lark-3', threadState: { is: 'landed', on: 'main', empty: true } }, 'a landed checkout is landed, filed by nothing')
  assert.deepEqual(desk.main, { dirty: 0, ahead: 0, changed: 0, inUse: false })
  for (const gone of ['history', 'said']) assert.equal((await get(`/reviews/${gone}/desk?checkout=odin-1&reader=${AUTHOR}`)).status, 404, `reviews/${gone} is gone`)

  const authorRead = cli(DESK_SESSIONS.author, 'x', 'reviews', 'thread')
  assert.ok(authorRead.startsWith('No review round on checkout odin-1 since its branch was created ') && authorRead.includes(`. Its review before rounds is the kept file ${tagOf('odin-1.md')} (\`tower read ${tagOf('odin-1.md')}\`), which no landing reads`), authorRead)
  const round = await roundAt('desk', 'odin-1')
  assert.deepEqual([round.roots, round.current, round.file], [[], undefined, true])
})

test("server: an archived card carries the extensions' parts and the old fields LEGACY copies, as the board's cards do", async () => {
  const archived = (await settled(
    async () => JSON.parse((await get('/archive/desk')).body) as Card[],
    (cards) => cards.some((c) => c.id === DESK_SESSIONS.past && c.x?.reviews !== undefined),
  )).find((c) => c.id === DESK_SESSIONS.past)!
  const note = ['reviews/append', { project: 'desk', checkout: 'odin-1' }]
  assert.deepEqual(archived.x?.reviews, { thread: 'odin-1', threadState: { is: 'live' }, note })
  const run = { policy: 'sweep.md', tag: tagOf('sweep.md'), n: 1, start: 'hand', slot: null }
  assert.deepEqual(archived.x?.policies, { run }, "a policy's run keeps its part")
})

test("server: reviews/append, a card's note call, writes on the checkout's round as its caller, the root sourcing a live thread file", async () => {
  const append = async (input: object) => JSON.parse((await post('reviews/append', input)).body) as { t: string; id: string; n: number }
  const made = await append({ project: 'desk', checkout: 'main', author: 'Ana', anchors: [], body: '  Agreed.\n' })
  const round = await roundAt('desk', 'main')
  assert.deepEqual({ t: made.t, id: made.id, root: round.current?.root }, { t: 'appended', id: 'reviews.thread:floor:desk/desk/main', root: made.n })
  const [root] = round.current!.messages
  assert.deepEqual([root.w, root.text, root.refs?.filter((r) => r.t === 'subject' && r.id.startsWith('item.'))], ['user', 'Agreed.', [{ t: 'subject', id: 'item.reviews:desk/main.md' }]], 'the caller signs, never the author it names')
  const again = await append({ project: 'desk', checkout: 'main', author: 'Ana', anchors: [], re: made.n, body: 'Second.' })
  assert.deepEqual((await roundAt('desk', 'main')).current!.messages.map((m) => [m.n, m.re]), [[made.n, undefined], [again.n, made.n]])
  for (const [input, code] of [
    [{ project: 'desk', checkout: 'main', author: 'Ana', anchors: [], body: '  ' }, 'invalid'],
    [{ project: 'desk', checkout: 'main', author: 'Ana', anchors: [], re: 9999, body: 'to nothing' }, 'not_found'],
  ] as const)
    assert.equal(errorCode(await post('reviews/append', input)), code)
  assert.equal(readFileSync(path.join(ROOT, 'collections', 'desk', 'reviews', 'main.md'), 'utf8'), DESK_THREADS['main.md'], 'the old file is never written')
})

test("server: reviews/hire starts a reviewer in a fork of its author's checkout, logged in its crew and exempt before it starts, so a full hiring limit never refuses it; a refused hire cuts nothing", async () => {
  const boardWhen = (holds: (b: Board) => boolean) =>
    settled(async () => {
      const msg = (await firstEvent('/board')) as BoardMsg
      assert.ok('board' in msg)
      return msg.board
    }, holds)
  const cardIn = (b: Board, id: string) => b.floors.flatMap((f) => f.cards).find((c) => c.id === id)
  const offering = await boardWhen((b) => b.adds[`card:${LAB_AUTHOR}`]?.actions?.some((a) => 'verb' in a && a.verb === 'reviews/hire') ?? false)
  const author = cardIn(offering, LAB_AUTHOR)!
  assert.deepEqual(offering.adds[`card:${LAB_AUTHOR}`]!.actions!.find((a) => 'verb' in a && a.verb === 'reviews/hire'), { verb: 'reviews/hire', call: { project: 'lab', of: author.callsign }, cap: 'reviews' })
  const trees = () => execFileSync('git', ['-C', HUB, 'worktree', 'list']).toString()
  const treesBefore = trees()

  assert.equal(errorCode(await post('spawn', { project: 'lab', prompt: 'Build it.', by: SESSION, hire: true })), 'limited')
  assert.equal(errorCode(await post('reviews/hire', { project: 'lab', of: 'NOBODY-1', by: SESSION })), 'not_found')
  assert.equal(errorCode(await post('spawn', { project: 'lab', cut: { from: 'main' }, x: { reviews: { of: 'NOBODY-1' } } })), 'not_found')
  assert.equal(trees(), treesBefore)

  const hired = JSON.parse((await post('reviews/hire', { project: 'lab', of: author.callsign.toLowerCase(), by: SESSION, tell: true })).body) as Replies['spawn']
  assert.equal(hired.t, 'spawned')
  // The hire's facts are logged in the tick the host spawns it, the crew's last: anything the reviewer does comes after.
  const [header, ...events] = (await settled(async () => readFileSync(path.join(ROOT, 'sessions', `${hired.id}.jsonl`), 'utf8'), (log) => log.includes('"tower.reports-to"'))).trim().split('\n').map((line) => JSON.parse(line))
  assert.deepEqual(header.argv.slice(-2), ['--', `/reviews:review ${author.callsign} tell`])
  assert.deepEqual(events.slice(0, 5).map(([, code, fact]) => [code, fact]), [
    ['h', { hook_event_name: 'tower.named', callsign: cardIn(await boardWhen((b) => cardIn(b, hired.id) !== undefined), hired.id)!.callsign }],
    ['h', { hook_event_name: 'tower.x.reviews.of', value: author.callsign, by: SESSION }],
    ['h', { hook_event_name: 'tower.x.reviews.tell', value: true, by: SESSION }],
    ['h', { hook_event_name: 'tower.exempt', from: 'hiring', by: 'reviews' }],
    ['h', { hook_event_name: 'tower.reports-to', callsign: author.callsign, session: LAB_AUTHOR, by: 'reviews', stays: true }],
  ])

  const hiredBoard = await boardWhen((b) => cardIn(b, hired.id)?.reportsTo === LAB_AUTHOR)
  const c = cardIn(hiredBoard, hired.id)!
  assert.deepEqual(
    { of: reviewerOf(c), crew: c.crew, exempt: c.exempt, reportsTo: c.reportsTo, hiredBy: c.hiredBy?.session },
    { of: author.callsign, crew: { callsign: author.callsign, session: LAB_AUTHOR, by: 'reviews', stays: true }, exempt: [{ from: 'hiring', by: 'reviews' }], reportsTo: LAB_AUTHOR, hiredBy: SESSION },
  )
  assert.ok(!hiredBoard.adds[`card:${hired.id}`]?.actions?.some((a) => 'verb' in a && a.verb === 'reviews/hire'))

  const again = await post('reviews/hire', { project: 'lab', of: cardIn(hiredBoard, hired.id)!.callsign, by: SESSION })
  assert.equal(errorCode(again), 'refused')
  assert.match(JSON.parse(again.body).message, /'s work can't be reviewed: it has no conversation yet$/)

  await boardWhen((b) => cardIn(b, hired.id)?.worktree?.from === author.checkout)
  const note = await post('reviews/note', { project: 'lab', body: 'Ready to recheck.' }, callerHeaders(LAB_AUTHOR))
  assert.equal(note.status, 200, note.body)
  const [subject, parent] = gitIn(c.cwd, 'log', '-1', '--format=%s%n%P').trim().split('\n')
  const read = subject.startsWith('Snapshot of ') ? parent : gitIn(c.cwd, 'rev-parse', 'HEAD').trim()
  writeFileSync(path.join(author.cwd, 'later.md'), 'after the fork')
  gitIn(author.cwd, 'add', 'later.md')
  gitIn(author.cwd, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'later')
  writeFileSync(path.join(c.cwd, 'proof.md'), 'a proof the reviewer commits')
  gitIn(c.cwd, 'add', 'proof.md')
  gitIn(c.cwd, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'proof')
  const bug = JSON.parse((await post('reviews/note', { project: 'lab', finding: 'bug', body: 'Off by one.' }, callerHeaders(hired.id))).body) as { n: number }
  const stamped = (await roundAt('lab', author.checkout)).current!.messages.find((m) => m.n === bug.n)!.x!.reviews as { heads: { sha: string }[] }
  assert.deepEqual(stamped.heads.map((h) => h.sha), [read], "a reviewer's finding names the commit its fork started from, not the author's later head nor its own proof")
  assert.equal((await post('reviews/resolve', { project: 'lab', checkout: author.checkout, notes: [bug.n] })).status, 200)
  const back = JSON.parse((await post('reviews/send', { to: c.callsign, on: author.checkout }, callerHeaders(LAB_AUTHOR))).body) as { n: number }
  const sentBack = (JSON.parse((await get(`/messaging/thread/m${back.n}`)).body).messages as { n: number; text: string }[]).find((m) => m.n === back.n)!.text
  assert.match(sentBack, /sends you back to checkout .*re-check the commits since your verdict/, sentBack)
  assert.doesNotMatch(sentBack, /your lead/, 'a reviewer sent back has no lead to report to in it')
  assert.match(sentBack, /--re m<this mail's number>/, 'its verdict answers the mail, so it reaches the sender')
  gitIn(c.cwd, 'switch', '--quiet', '--detach', 'HEAD')
  await boardWhen((b) => {
    const tree = cardIn(b, hired.id)?.worktree
    return !!tree && !tree.gone && !tree.branch && !tree.from
  })
  const reply = await post('reviews/note', { project: 'lab', re: String(JSON.parse(note.body).n), body: 'Rechecked.' }, callerHeaders(hired.id))
  assert.equal(JSON.parse(reply.body).root, JSON.parse(note.body).root, "a detached reviewer still writes in its author's round")
})

test("server: a direct reviewer hired by a third worker reads and writes the author's thread", async () => {
  const spawn = await post('spawn', { project: 'desk', cwd: DESK, by: DESK_SESSIONS.lark, hire: true, x: { reviews: { of: AUTHOR } } })
  assert.equal(spawn.status, 200, spawn.body)
  const { id } = JSON.parse(spawn.body) as Replies['spawn']
  const reviewer = (b: Board) => b.floors.flatMap((f) => f.cards).find((c) => c.id === id)
  const card = reviewer(await boardWhere((b) => reviewer(b)?.hiredBy?.session === DESK_SESSIONS.lark))!
  assert.deepEqual([card.checkout, card.reportsTo], ['main', DESK_SESSIONS.author])
  const headers = callerHeaders(id)
  const note = await post('reviews/note', { project: 'desk', body: 'From the direct reviewer.' }, headers)
  assert.equal(JSON.parse(note.body).root, (await roundAt('desk', 'odin-1')).current?.root, note.body)
  const thread = await request('/reviews/thread/desk', { headers })
  assert.match(JSON.parse(thread.body).said, /^Review of checkout odin-1: round m\d+[\s\S]*From the direct reviewer\./)
})

test("server: reviews/landing judges each repo's head on the current round as a view can, a ship counting only on the exact head", async () => {
  assert.deepEqual(JSON.parse((await get('/reviews/landing/lab?checkout=unwritten')).body), { checkout: 'unwritten', repos: [] })
  const asWorker = callerHeaders(LAB_AUTHOR)
  const bug = JSON.parse((await post('reviews/note', { project: 'lab', on: 'main', finding: 'bug', body: 'The total is off.' })).body) as { n: number; root: number }
  const head = gitIn(HUB, 'rev-parse', 'HEAD').trim()
  const landing = async () => JSON.parse((await get('/reviews/landing/lab?checkout=main')).body) as { root: number; repos: { repo: string; head: string; problems: { t: string }[] }[] }
  const held = await landing()
  assert.deepEqual([held.root, held.repos.map((r) => [r.repo, r.head, r.problems.map((p) => p.t)])], [bug.root, [['lab', head, ['no-ship', 'unanswered']]]])
  const pendingOf = async () => (JSON.parse((await request('/messaging/pending', { headers: asWorker })).body).messages as { n: number }[]).map((m) => m.n)
  assert.ok((await pendingOf()).includes(bug.n), 'the bug reached the author')
  const fixed = JSON.parse((await post('reviews/note', { project: 'lab', on: 'main', re: `m${bug.n}`, body: 'Fixed.' }, asWorker)).body) as { n: number }
  assert.ok(!(await pendingOf()).includes(bug.n), 'answering it with --re clears it, as tower m reply does')
  const inside = await command('spawn', { project: 'lab', callsign: 'QUILL-07' })
  assert.equal((await post('reviews/verdict', { project: 'lab', on: 'main', verdict: 'ship', heads: [head] }, callerHeaders(inside.id))).status, 200)
  assert.deepEqual((await landing()).repos.map((r) => r.problems.map((p) => p.t)), [['no-ship']], 'a worker in the checkout is on the author\'s side')
  const hold = JSON.parse((await post('reviews/verdict', { project: 'lab', on: 'main', verdict: 'fix first' })).body) as { n: number }
  const stampedHold = (await roundAt('lab', 'main')).current!.messages.find((m) => m.n === hold.n)!.x!.reviews
  assert.deepEqual(stampedHold, { verdict: 'fix first', heads: [{ repo: 'lab', sha: head }] }, "the user's hold names the heads it held")
  const holdFields = JSON.parse((await get(`/fields?subject=message:${hold.n}`)).body) as Reads['fields']
  assert.deepEqual(holdFields.map((f) => [f.capability, f.member, f.value, f.writer?.startsWith('reviews@')]), [['reviews', 'verdict', 'fix first', true], ['reviews', 'heads', [{ repo: 'lab', sha: head }], true]], "a verdict's block reads as the message's own fields, checked, with the implementation that wrote it")
  assert.deepEqual((await landing()).repos.map((r) => r.problems.map((p) => p.t)), [['held']], "the user's verdict holds")
  assert.equal((await post('messaging/ack', { ids: [fixed.n] })).status, 200, "the author's answer waited for the user")
})

test("server: reviews' words sign with their calling worker, default to its thread, and say what they did", async () => {
  const asWorker = { 'tower-session': LAB_AUTHOR, 'tower-client': 'cli' }
  const said = async (verb: string, input: unknown) => {
    const reply = await post(verb, input, asWorker)
    assert.equal(reply.status, 200, reply.body)
    return (JSON.parse(reply.body) as { said: string; n: number })
  }
  const noted = await said('reviews/note', { project: 'lab', on: 'worded', body: 'From a word.' })
  assert.match(noted.said, new RegExp(`^Noted as m${noted.n} in the review round m${noted.n} of checkout worded`))
  assert.match((await said('reviews/note', { project: 'lab', on: 'worded', re: `m${noted.n}`, finding: 'nit', body: 'An answer.' })).said, new RegExp(`^Noted a nit as m\\d+ in the review round m${noted.n} `))
  assert.match((await said('reviews/resolve', { project: 'lab', on: 'worded', resolves: [`m${noted.n}`] })).said, new RegExp(`^Marked m${noted.n} resolved in the review round m${noted.n} of checkout worded\\.$`))
  const plain = await said('reviews/note', { project: 'lab', on: 'worded', re: String(noted.n), body: 'Another.' })
  assert.match((await said('reviews/resolve', { project: 'lab', checkout: 'worded', notes: [plain.n] })).said, new RegExp(`^Marked m${plain.n} resolved`))
  assert.equal(errorCode(await post('reviews/resolve', { project: 'lab', on: 'worded' }, asWorker)), 'invalid')
  const thread = await request(`/reviews/thread/lab?checkout=worded`, { headers: asWorker })
  assert.equal(thread.status, 200, thread.body)
  assert.match((JSON.parse(thread.body) as { said: string }).said, /From a word\.[\s\S]*resolved by [\s\S]*A note's anchors name/)
  assert.equal(errorCode(await post('reviews/note', { project: 'lab', body: 'No checkout.' })), 'invalid', 'the user names the checkout')
  assert.equal(errorCode(await post('reviews/note', { project: 'lab', on: 'worded', at: ['nonsense'], body: 'x' }, asWorker)), 'invalid')
  assert.match((await post('reviews/note', { project: 'lab', on: 'worded' }, asWorker)).body, /needs its body on stdin/)
  assert.equal(errorCode(await post('reviews/send', { to: 'NOBODY-1' }, asWorker)), 'not_found')
  assert.equal(errorCode(await post('reviews/review', { of: 'NOBODY-1' }, asWorker)), 'not_found')
})

test("server: tower/spawn.gate is answered by the core's hiring limits first, then by its answerers on spawn and resume, the first refusal naming its gate; a failed answer is a problem and the worker starts; a hook nobody answers on a floor is the core's badge there", async () => {
  const badges = (b: Board, id: string) => (b.adds[`floor:${id}`]?.badges ?? []).filter((x) => x.cap === 'tower')
  const before = await boardWhere(() => true)
  assert.deepEqual(badges(before, 'bare'), [
    { label: 'Discards refused', hint: 'Nothing records what a discard would throw away.', cap: 'tower' },
  ], 'discard.done unanswered is no badge: nothing need act once a worktree is gone')
  assert.deepEqual([badges(before, 'lab'), badges(before, 'desk')], [[], []], 'the core answers the gate, and reviews the discard record')

  const manifest = readFileSync(path.join(TALLY, 'extension.json'), 'utf8')
  const server = readFileSync(path.join(TALLY, 'server.ts'), 'utf8')
  const gated = JSON.parse(manifest)
  writeFileSync(path.join(TALLY, 'extension.json'), JSON.stringify({ ...gated, requires: { ...gated.requires, tower: '2.0' }, answers: { ...gated.answers, 'tower/spawn.gate': {} } }))
  writeFileSync(
    path.join(TALLY, 'server.ts'),
    server.replace(
      'answers: {',
      `answers: {
    'tower/spawn.gate': ({ project, kind, fields }: { project: string; kind: string; fields: Record<string, Record<string, unknown>> }, ctx: { cards(): unknown[] }) => {
      if (kind === 'resume') return { code: 'refused', message: \`tally counts \${ctx.cards().length} cards and lets none resume\` }
      if (project === 'desk') throw new Error('no desks')
      return fields.roles?.role === 'builder.md' ? { code: 'refused', message: 'builders wait' } : { t: 'error', code: 'refused', message: 'not counted' }
    },`,
    ),
  )
  assert.deepEqual(await command('extension/restart', { id: 'tally' }), { t: 'restarted', state: 'started' })
  try {
    const refused = await post('spawn', { project: 'lab', x: { roles: { role: 'builder.md' } } })
    assert.deepEqual(JSON.parse(refused.body), { t: 'error', code: 'refused', message: "builders wait (tally's gate)" })
    const limited = JSON.parse((await post('spawn', { project: 'lab', x: { roles: { role: 'builder.md' } }, by: SESSION, hire: true })).body)
    assert.equal(limited.code, 'limited', 'the core answers first')
    assert.match(limited.message, /lets a worker run 0 at once \(the limits are `hiring` in the tower's config\)$/)

    const resumed = JSON.parse((await post('resume', { id: LAB_AUTHOR, conversation: 'c-author' })).body)
    assert.equal(resumed.code, 'refused')
    assert.match(resumed.message, /^tally counts [1-9]\d* cards and lets none resume \(tally's gate\)$/)

    const onLab = await command('spawn', { project: 'lab' })
    assert.equal(onLab.t, 'spawned', "an ApiError is a failed answer, never a refusal")
    const onDesk = await command('spawn', { project: 'desk' })
    assert.equal(onDesk.t, 'spawned', 'a throw is a failed answer')
    const handoffs = (id: string) => (JSON.parse(readFileSync(path.join(ROOT, 'sessions', `${id}.jsonl`), 'utf8').split('\n')[0]) as { argv: string[] }).argv.filter((arg) => path.basename(arg) === 'handoff')
    assert.deepEqual([handoffs(onLab.id).map((dir) => realpathSync(path.join(dir, 'skills', 'note'))), handoffs(onDesk.id)], [[path.join(HANDOFF, 'skills', 'note')], []], "an extension's skills reach sessions on floors where it is on")
    const unknown = await post('spawn', { project: 'desk', skill: { name: 'handoff:note' } })
    assert.equal(errorCode(unknown), 'invalid')
    assert.match(JSON.parse(unknown.body).message, /no skill handoff:note: they have tower:guide, tower:handbook, tower:messaging, reviews:review, reviews:threads$/)
    assert.equal(errorCode(await post('spawn', { project: 'desk', prompt: 'Go.', skill: { name: 'tower:guide' } })), 'invalid')
    const read: Reads['extensions'] = JSON.parse((await get('/extensions')).body)
    assert.deepEqual(read.answers['tower/spawn.gate'], ['tally'])
    const problems = read.extensions.find((e) => e.id === 'tally')!.problems.filter((p) => p.path === 'answers.tower/spawn.gate')
    assert.deepEqual(problems.map((p) => [p.lane, p.code, p.message]).sort(), [
      ['hook', 'hook', 'on a spawn on lab, not counted: the worker started'],
      ['hook', 'hook', 'threw: no desks'],
    ])
  } finally {
    writeFileSync(path.join(TALLY, 'extension.json'), manifest)
    writeFileSync(path.join(TALLY, 'server.ts'), server)
    await command('extension/restart', { id: 'tally' })
  }
})

/** A board stream held open as `viewer`, closed by the function it answers once the tower took it. */
const holdBoard = (viewer: string, renderer: string): Promise<() => void> =>
  new Promise((resolve, reject) => {
    const req = http.get(`${base}/board?viewer=${viewer}&renderer=${renderer}`, { agent: false }, (res) => {
      res.setEncoding('utf8').once('data', () => resolve(() => req.destroy()))
    })
    req.on('error', (err) => (req.destroyed ? undefined : reject(err)))
  })

test("server: the active viewer is the one the user acted on last among those whose board stream is open, and each renderer's its own, held in memory alone", async () => {
  const [mini, laptop, world] = ['viewer-mini-01', 'viewer-laptop-01', 'viewer-world-01']
  const closeMini = await holdBoard(mini, 'page')
  const closeLaptop = await holdBoard(laptop, 'page')
  const closeWorld = await holdBoard(world, 'tower3d')
  try {
    await command('viewer/active', { viewer: mini })
    await boardWhere((b) => b.viewers.active === mini)
    await command('viewer/active', { viewer: laptop })
    await boardWhere((b) => b.viewers.active === laptop)
    await command('viewer/active', { viewer: world })
    await boardWhere((b) => b.viewers.active === world && b.viewers.last?.page === laptop && b.viewers.last?.tower3d === world)
    closeLaptop()
    closeWorld()
    await boardWhere((b) => b.viewers.active === mini && b.viewers.last?.page === mini && b.viewers.last?.tower3d === undefined)
    assert.equal(errorCode(await post('viewer/active', { viewer: 'viewer-gone-01' })), 'not_found')
    assert.equal(errorCode(await post('viewer/active', { viewer: 'no' })), 'invalid')
    assert.equal(errorCode(await get('/board?viewer=no%20id')), 'invalid')
    assert.equal(errorCode(await get('/board?renderer=page')), 'invalid')
  } finally {
    closeMini()
  }
  await boardWhere((b) => b.viewers.active === undefined)
})

test("server: each viewer's selected worker is on the board while its board stream is open, none left out, held in memory alone", async () => {
  const [mini, laptop] = ['viewer-mini-02', 'viewer-laptop-02']
  const closeMini = await holdBoard(mini, 'page')
  const closeLaptop = await holdBoard(laptop, 'page')
  try {
    await command('viewer/selected', { viewer: mini, id: 'worker-a' })
    await command('viewer/selected', { viewer: laptop, id: 'worker-b' })
    await command('viewer/active', { viewer: laptop })
    await boardWhere((b) => b.viewers.last?.page === laptop && b.viewers.selected?.[mini] === 'worker-a' && b.viewers.selected?.[laptop] === 'worker-b')
    await command('viewer/selected', { viewer: laptop, id: null })
    await boardWhere((b) => b.viewers.selected !== undefined && !(laptop in b.viewers.selected) && b.viewers.selected[mini] === 'worker-a')
    closeMini()
    await boardWhere((b) => b.viewers.selected === undefined && b.viewers.last?.page === laptop)
    assert.equal(errorCode(await post('viewer/selected', { viewer: 'viewer-gone-02', id: 'worker-a' })), 'not_found')
    assert.equal(errorCode(await post('viewer/selected', { viewer: laptop, id: '' })), 'invalid')
    assert.equal(errorCode(await post('viewer/selected', { viewer: laptop })), 'invalid')
  } finally {
    closeMini()
    closeLaptop()
  }
  await boardWhere((b) => b.viewers.active === undefined && b.viewers.selected === undefined)
})

test('server: a prompt is refused where it would answer a question, and at-prompt refuses a busy worker or a composer that may hold text and is not on its screen, before typing anything; a follow-up refuses the same, while it works too; an interrupt is refused where no turn runs or it would answer a question', async () => {
  const log = (id: string, events: unknown[]) => {
    const header = { id, project: 'bare', cwd: BARE, argv: ['claude'], startedAt: Date.now() - 60_000, cols: 80, rows: 24 }
    writeFileSync(path.join(ROOT, 'sessions', `${id}.jsonl`), [header, ...events].map((line) => JSON.stringify(line)).join('\n') + '\n')
  }
  const started = [0.1, 'h', { hook_event_name: 'SessionStart', source: 'startup', session_id: 'c-prompt' }]
  const sessions = { asking: '20261004-212000-a5c1', holding: '20261004-212100-b0d2', working: '20261004-212200-c3e4', workingHolding: '20261004-212450-e7a8' }
  log(sessions.asking, [started, [0.2, 'h', { hook_event_name: 'UserPromptSubmit', session_id: 'c-prompt', prompt: 'Write it.' }], [0.3, 'h', { hook_event_name: 'PermissionRequest' }]])
  log(sessions.holding, [started, [0.2, 'i', 'half typed']])
  log(sessions.working, [started, [0.2, 'h', { hook_event_name: 'UserPromptSubmit', session_id: 'c-prompt', prompt: 'Write it.' }]])
  log(sessions.workingHolding, [started, [0.2, 'h', { hook_event_name: 'UserPromptSubmit', session_id: 'c-prompt', prompt: 'Write it.' }], [0.3, 'i', 'half typed']])
  await boardWhere((b) => Object.values(sessions).every((id) => floorOf(b, 'bare').cards.some((c) => c.id === id)))
  const refusal = async (verb: string, id: string) => {
    const reply = await post(verb, { id, text: 'hello' })
    assert.equal(reply.status, 409, reply.body)
    return errorCode(reply)
  }
  assert.equal(await refusal('submit', sessions.asking), 'not_at_prompt')
  assert.equal(await refusal('submit/at-prompt', sessions.asking), 'not_at_prompt')
  assert.equal(await refusal('submit/at-prompt', sessions.working), 'not_at_prompt')
  assert.equal(await refusal('submit/at-prompt', sessions.holding), 'composer_unseen')
  assert.equal(errorCode(await post('submit/at-prompt', { id: sessions.holding, text: '' })), 'invalid')
  assert.equal(await refusal('submit/follow-up', sessions.asking), 'not_at_prompt')
  assert.equal(await refusal('submit/follow-up', sessions.holding), 'composer_unseen')
  assert.equal(await refusal('submit/follow-up', sessions.workingHolding), 'composer_unseen')
  assert.equal(await refusal('interrupt', sessions.asking), 'not_working')
  assert.equal(await refusal('interrupt', sessions.holding), 'not_working')
})

test('server: a composer the log reads as holding text is read off the screen: drawn empty, the prompt is sent; clear-and-send deletes held text without Ctrl+C, and types nothing once the worker is busy', async () => {
  const id = '20261004-212300-d5f6'
  const hook = (event: object) =>
    new Promise<void>((resolve, reject) => {
      const req = http.request({ socketPath: path.join(ROOT, 'hooks.sock'), path: `/hooks/${id}`, method: 'POST', headers: { 'content-type': 'application/json' } }, (res) => res.resume().on('end', resolve))
      req.on('error', reject).end(JSON.stringify(event))
    })
  const file = path.join(ROOT, 'sessions', `${id}.jsonl`)
  /** The session's events as logged, its header left out: the header holds the fake's script, every hook it posts named. */
  const logged = () => readFileSync(file, 'utf8').split('\n').slice(1).join('\n')
  const typed = () => logged().split('\n').filter(Boolean).map((line) => JSON.parse(line)).filter((e) => e[1] === 'i').map((e) => e[2] as string)
  const card = (b: Board) => floorOf(b, 'bare').cards.find((c) => c.id === id)
  const statusIs = (status: string) => boardWhere((b) => card(b)?.status === status)
  const screen = async () => (await firstEvent(`/screen/${id}`) as Extract<ScreenMsg, { t: 'snapshot' }>).data
  // The fold stops waiting on the user when it sees the keys. The PTY draws them independently.
  const typeHeld = async (text: string) => {
    await post('keys', { id, data: text })
    await boardWhere((b) => card(b)?.waiting === false)
    await settled(screen, (data) => data.includes(`❯ ${text}`))
  }
  /** Ends the fake's `turns`th turn as Claude's Stop would, once the fake has posted all of it. */
  const done = async (turns: number) => {
    await settled(async () => logged().split('"hook_event_name":"turn.complete"').length - 1, (n) => n === turns)
    await hook({ hook_event_name: 'Stop', background_tasks: [], session_crons: [] })
    await statusIs('done')
  }
  const answer = await hostRequest(systemPaths(path.join(ROOT, 'config.json')), { t: 'spawn', id, project: 'bare', cwd: BARE, runtime: 'claude', argv: ['bash', '-c', FAKE_CLAUDE, 'session'], env: {}, cols: 80, rows: 24 })
  assert.equal(answer.t, 'spawned', JSON.stringify(answer))
  try {
    // Spawn can precede log creation. The fake draws its first prompt after posting its hooks and entering raw mode.
    const deadline = Date.now() + BOOT_MS
    for (;;) {
      const events = lstatSync(file, { throwIfNoEntry: false }) ? logged() : undefined
      if (events?.includes('❯')) break
      if (Date.now() >= deadline) assert.fail(`no composer within ${BOOT_MS} ms: ${events ?? `waiting for ${file}`}`)
      await new Promise((done) => setTimeout(done, 50))
    }
    await done(1)
    await typeHeld('x')
    await post('keys', { id, data: '\x7f' })
    await settled(screen, (data) => !data.includes('❯ x'))
    assert.ok(typed().includes('\x7f'))
    assert.equal((await post('submit/at-prompt', { id, text: 'after a deleted key' })).status, 200)
    assert.ok(logged().includes('tower.composer-cleared'), 'the composer drawn empty is marked cleared')
    await done(2)
    await typeHeld('half a thought')
    const refused = await post('submit/at-prompt', { id, text: 'not over it' })
    assert.equal(errorCode(refused), 'composer_holds')
    assert.match(refused.body, /half a thought/)
    assert.equal((await post('submit/after-clear', { id, text: 'cleared first' })).status, 200)
    assert.match(logged(), /"text":"cleared first"/)
    await done(3)
    await hook({ hook_event_name: 'UserPromptSubmit', session_id: 'c-fake', prompt: 'Work on it.' })
    await statusIs('working')
    await post('keys', { id, data: 'queued' })
    const before = await settled(async () => typed(), (keys) => keys.includes('queued'))
    assert.equal(errorCode(await post('submit/after-clear', { id, text: 'too soon' })), 'not_at_prompt')
    assert.deepEqual(typed(), before, 'nothing is typed at a busy worker')
    assert.ok(!typed().some((keys) => keys.includes('\x03')), 'no Ctrl+C is ever typed')
  } finally {
    await post('kill', { id })
  }
})

test("server: resume recuts a worktree that was removed with its landed branch from origin's default, under its name, and tells the resumed session in its first prompt, before the prompt given; one on a detached HEAD whose folder is gone is unresumable and refused", async () => {
  const release = await heldBoard()
  const origin = path.join(ROOT, 'bare-origin.git')
  execFileSync('git', ['clone', '-q', '--bare', BARE, origin])
  gitIn(BARE, 'remote', 'add', 'origin', origin)
  gitIn(BARE, 'fetch', '-q', 'origin')
  gitIn(BARE, 'remote', 'set-head', 'origin', '--auto')
  await boardWhere((b) => floorOf(b, 'bare').defaultBase === 'origin/main')
  const tree = (name: string) => path.join(BARE, '.worktrees', name)
  gitIn(BARE, 'worktree', 'add', '-q', '-b', 'tower/kite-9', tree('kite-9'), 'origin/main')
  gitIn(BARE, 'config', 'branch.tower/kite-9.towerBase', 'origin/main')
  gitIn(BARE, 'config', 'branch.tower/kite-9.towerName', 'kite-9')
  gitIn(BARE, 'worktree', 'add', '-q', '-b', 'tower/moth-5', tree('moth-5'), 'origin/main')
  gitIn(BARE, 'config', 'branch.tower/moth-5.towerBase', 'origin/main')
  gitIn(BARE, 'config', 'branch.tower/moth-5.towerName', 'moth-5')
  gitIn(BARE, 'worktree', 'add', '-q', '--detach', tree('wren-4'), 'main')
  const sessions = { tidied: '20261004-213000-d1e2', detached: '20261004-213100-e3f4', quiet: '20261004-213200-f5a6' }
  const ended = (id: string, cwd: string, conversation: string) => {
    const header = { id, project: 'bare', cwd, argv: ['bash'], startedAt: Date.now(), cols: 80, rows: 24 }
    const events = [
      [0.1, 'h', { hook_event_name: 'SessionStart', source: 'startup', session_id: conversation }],
      [0.2, 'h', { hook_event_name: 'UserPromptSubmit', session_id: conversation, prompt: 'Build it.' }],
      [0.3, 'x', { exitCode: 0 }],
    ]
    writeFileSync(path.join(ROOT, 'sessions', `${id}.jsonl`), [header, ...events].map((line) => JSON.stringify(line)).join('\n') + '\n')
  }
  ended(sessions.tidied, tree('kite-9'), 'c-tidied')
  ended(sessions.detached, tree('wren-4'), 'c-detached')
  ended(sessions.quiet, tree('moth-5'), 'c-quiet')
  for (const name of ['kite-9', 'moth-5']) {
    gitIn(BARE, 'worktree', 'remove', tree(name))
    gitIn(BARE, 'branch', '-D', `tower/${name}`)
  }
  rmSync(tree('wren-4'), { recursive: true, force: true })

  const cardOf = (b: Board, id: string) => floorOf(b, 'bare').cards.find((c) => c.id === id)
  const gone = await boardWhere((b) => [sessions.tidied, sessions.detached].every((id) => cardOf(b, id)?.worktree?.gone))
  assert.deepEqual(
    [cardOf(gone, sessions.tidied)!.unresumable, cardOf(gone, sessions.detached)!.unresumable],
    [undefined, 'gone'],
    'a worktree is gone only by git read since its session started',
  )
  release()

  const refused = await post('resume', { id: sessions.detached, conversation: 'c-detached' })
  assert.equal(errorCode(refused), 'lost')
  assert.match(JSON.parse(refused.body).message, /was on a detached HEAD, with no branch to recut it from: forget "wren-4" from its floor, then try again$/)

  const main = gitIn(BARE, 'rev-parse', 'origin/main').trim()
  const note = (name: string) =>
    `Your worktree \`${name}\` was removed after you went home, with its branch, which the tower deletes only once its work has landed. ` +
    `It was recut on a new branch from \`origin/main\` at \`${main.slice(0, 7)}\`: your earlier work is there, not on your old branch or at its commits.`
  const argvOf = async (id: string): Promise<string[]> =>
    JSON.parse((await settled(async () => readFileSync(path.join(ROOT, 'sessions', `${id}.jsonl`), 'utf8'), (log) => log.length > 0)).split('\n')[0]).argv

  const resumed = await command('resume', { id: sessions.tidied, conversation: 'c-tidied', prompt: 'Carry on.' })
  assert.deepEqual(resumed.restored, { name: 'kite-9', how: 'fresh', repos: [{ dir: BARE, from: 'origin/main', commit: main }] })
  assert.equal(gitIn(tree('kite-9'), 'branch', '--show-current').trim(), 'tower/kite-9')
  assert.equal(gitIn(BARE, 'config', 'branch.tower/kite-9.towerName').trim(), 'kite-9')
  const argv = await argvOf(resumed.id)
  assert.deepEqual(argv.slice(-4), ['--resume', 'c-tidied', '--', `${note('kite-9')}\n\nCarry on.`], 'the note, then the prompt given, as one message')

  const quiet = await command('resume', { id: sessions.quiet, conversation: 'c-quiet', prompt: '' })
  assert.deepEqual((await argvOf(quiet.id)).slice(-4), ['--resume', 'c-quiet', '--', `${note('moth-5')}\n\nMake no changes now: answer briefly that you've read this, then wait for the next message.`])
})

test("server: messaging posts at a channel and an inbox, a worker's reply clears what it answers with its ack, and the reads say who still has what", async () => {
  const asWorker = { 'tower-session': SESSION, 'tower-client': 'cli' }
  const channel = await command('messaging/channel', { name: 'releases', about: 'Release plans and holds.' })
  assert.equal(errorCode(await post('messaging/channel', { name: 'releases', about: 'again' })), 'refused')
  const preview = async (query: Record<string, string>, headers: http.OutgoingHttpHeaders = {}): Promise<Reads['messaging/reach']> =>
    JSON.parse((await request('/messaging/reach?' + new URLSearchParams(query), { headers })).body)
  // The tower retires a session that ends after the log began: one an earlier test started may exit at any point here.
  const callersFacts = async () => JSON.parse((await get('/messaging/facts')).body).facts.filter((f: { by: string }) => f.by !== 'tower')
  const before = await callersFacts()
  const recipients = await preview({ home: '#releases', to: SESSION, mentions: SESSION })
  assert.equal(recipients.mentions[0].worker.w, SESSION)
  const typo = await preview({ home: SESSION, mentions: AUTHOR + '0' })
  assert.equal(typo.unknown[0].closest, AUTHOR)
  assert.deepEqual(typo.reached.map((p) => [p.w, p.reasons]), [[SESSION, ['to']]])
  assert.equal(errorCode(await get('/messaging/reach?home=%23releases&to=user,%20')), 'invalid')
  assert.deepEqual(await callersFacts(), before, 'a preview writes nothing')
  const hold = await command('messaging/post', { home: '#releases', text: 'Hold the release.', to: [SESSION] })
  assert.deepEqual(recipients.reached, hold.reached.map((p) => ({ ...p, reasons: ['to'] })))
  assert.deepEqual(hold.reached.map((p) => p.w), [SESSION])
  const ask = JSON.parse((await post('messaging/post', { home: '@user', text: 'Can it ship?' }, asWorker)).body)
  assert.equal(ask.t, 'written')

  const pendingOf = async (headers: http.OutgoingHttpHeaders = {}) => JSON.parse((await request('/messaging/pending', { headers })).body).messages.map((m: { n: number; reasons: string[] }) => [m.n, m.reasons])
  assert.deepEqual(await pendingOf(asWorker), [[hold.n, ['to']]])
  assert.deepEqual(await pendingOf(), [[ask.n, ['inbox']]])

  const conflict = onStdin('dropped body\n', (fd) => towerWith(fd, SESSION, ['m', 'reply', `m${hold.n}`, '-']))
  assert.equal(conflict.status, 1)
  assert.equal(
    conflict.stderr,
    `tower: \`-\` is not read as stdin: reply would take it as its text\n  → give the text on stdin alone: tower m reply m${hold.n} <<'EOF' … EOF\n`,
  )
  assert.deepEqual(await pendingOf(asWorker), [[hold.n, ['to']]], 'a rejected reply leaves pending untouched')
  const blank = onStdin(' \n\n', (fd) => towerWith(fd, SESSION, ['m', 'reply', `m${hold.n}`]))
  assert.deepEqual([blank.status, blank.stderr], [1, `tower: reply needs its text on stdin: tower m reply m${hold.n} <<'EOF' … EOF\n`])
  assert.equal(errorCode(await post('messaging/post', { home: '#releases', text: ' \n' })), 'invalid', 'blank text says nothing')

  const reply = await preview({ home: `m${hold.n}` }, asWorker)
  const answer = JSON.parse((await post('messaging/reply', { re: hold.n, text: 'Holding.', ack: [hold.n] }, asWorker)).body)
  assert.equal(answer.t, 'written')
  assert.deepEqual(reply.reached.map(({ reasons, ...party }) => party), answer.reached)
  assert.deepEqual(reply.reached[0].reasons, [`follow thread:${hold.n}`, 'reply'])
  assert.deepEqual(await pendingOf(asWorker), [])
  assert.equal(JSON.parse((await post('messaging/ack', { ids: [hold.n] }, asWorker)).body).t, 'written', 'an ack of what is already cleared is no error')
  assert.equal(errorCode(await post('messaging/ack', { ids: [ask.n] }, asWorker)), 'refused', 'a worker acks only what reached it')
  assert.equal(errorCode(await post('messaging/reply', { re: 9999, text: 'Yes.' })), 'not_found')

  const thread = JSON.parse((await get(`/messaging/thread/m${hold.n}`)).body)
  assert.deepEqual([thread.root, thread.messages.map((m: { n: number }) => m.n), thread.reach.pending], [hold.n, [hold.n, answer.n], []])
  const { locations } = JSON.parse((await get(`/messaging/locations?ids=${hold.n},${answer.n},${ask.n},9999`)).body)
  assert.deepEqual(locations, [
    { n: hold.n, root: hold.n, home: `channel:${channel.n}`, author: 'user', peers: [] },
    { n: answer.n, root: hold.n, home: `channel:${channel.n}`, author: 'user', peers: [] },
    { n: ask.n, root: ask.n, home: 'inbox:user', author: SESSION, peers: [SESSION] },
  ])
  assert.equal(errorCode(await get('/messaging/locations?ids=0')), 'invalid')
  const history = JSON.parse((await get(`/messaging/history?home=${encodeURIComponent('#releases')}`)).body)
  assert.deepEqual([history.home, history.messages.map((m: { text: string }) => m.text)], [`channel:${channel.n}`, ['Hold the release.', 'Holding.']])
  const facts = JSON.parse((await get(`/messaging/facts?after=0&home=${encodeURIComponent('inbox:')}`)).body)
  assert.deepEqual(facts.facts.map((f: { n: number; home: string; reach: Record<string, string[]> }) => [f.n, f.home, f.reach]), [[ask.n, 'inbox:user', { user: ['inbox'] }]])
  const answered = JSON.parse((await get(`/messaging/facts?after=${answer.n - 1}&limit=1`)).body).facts[0]
  assert.deepEqual(answered.reach, Object.fromEntries(reply.reached.map(({ w, reasons }: { w: string; reasons: string[] }) => [w, reasons])), 'a message fact says whom it reached and why, as the preview did')
  assert.deepEqual(JSON.parse((await get('/messaging/channels')).body).channels.map((c: { name: string }) => c.name), ['releases'])
  assert.equal(errorCode(await get('/messaging/thread/9999')), 'not_found')
  assert.equal(errorCode(await get('/messaging/history?home=channel:9999')), 'not_found', 'a channel key that names no channel is not_found')
  assert.equal(errorCode(await get('/messaging/followers?on=channel:9999')), 'not_found', 'followers of a missing channel key is not_found')
  const withUser = JSON.parse((await request(`/messaging/history?home=${encodeURIComponent('@user')}`, { headers: asWorker })).body)
  assert.deepEqual([withUser.with.w, withUser.messages.map((m: { n: number }) => m.n)], ['user', [ask.n]], "a worker's @user is its own conversation with the user")
  assert.equal(JSON.parse((await get(`/messaging/history?home=${encodeURIComponent('@user')}`)).body).home, 'inbox:user', "the user's own @user is their inbox")

  assert.equal(JSON.parse((await post('messaging/follow', { on: '#releases' }, asWorker)).body).t, 'written')
  assert.equal(JSON.parse((await post('messaging/follow', { on: `m${hold.n}` }, asWorker)).body).t, 'written')
  assert.equal(errorCode(await post('messaging/follow', { on: `m${answer.n}` }, asWorker)), 'refused', 'a reply is no thread to follow')
  assert.equal(errorCode(await post('messaging/follow', { on: '@user' }, asWorker)), 'refused', 'an inbox reaches its owner already')
  const followers = JSON.parse((await get(`/messaging/followers?on=${encodeURIComponent('#releases')}`)).body)
  assert.deepEqual([followers.on, followers.followers.map((p: { w: string }) => p.w)], [`channel:${channel.n}`, [SESSION]])
  const news = await command('messaging/post', { home: '#releases', text: 'Unheld.' })
  assert.deepEqual(news.reached.map((p) => p.w), [SESSION])
  assert.equal(JSON.parse((await post('messaging/unfollow', { on: '#releases' }, asWorker)).body).t, 'written')
  assert.equal(errorCode(await post('messaging/unfollow', { on: '#releases' }, asWorker)), 'refused', 'only a follow held ends')
  const cooldown = async () => JSON.parse((await request('/messaging/cooldown', { headers: asWorker })).body)
  assert.deepEqual(await cooldown(), { seconds: 60, source: 'default' })
  assert.equal(errorCode(await post('messaging/set-cooldown', { seconds: 5 })), 'refused')
  assert.equal(JSON.parse((await post('messaging/set-cooldown', { seconds: 5 }, asWorker)).body).t, 'written')
  assert.deepEqual(await cooldown(), { seconds: 5, source: 'assignment' })
  const retired = await command('messaging/retire', { worker: SESSION })
  assert.deepEqual(await cooldown(), { seconds: 60, source: 'default' })
  assert.deepEqual(retired.ends, [`thread:${hold.n}`], 'a retire ends the follows left and nothing else')
  assert.deepEqual(JSON.parse((await request('/messaging/follows', { headers: asWorker })).body).follows, [])
  assert.equal(errorCode(await post('messaging/retire', { worker: SESSION })), 'refused', 'an assignment ends once')

  const group = await command('messaging/post', { home: '#releases', text: 'Check together.', to: [SESSION, DESK_SESSIONS.author] })
  const groupPreview = await preview({ home: `m${group.n}` }, asWorker)
  assert.deepEqual(
    groupPreview.reached.map((p) => [p.w, p.reasons]),
    [['user', [`follow thread:${group.n}`, 'reply']], [DESK_SESSIONS.author, ['to']]],
  )
  const groupReply = JSON.parse((await post('messaging/reply', { re: group.n, text: 'My half is ready.', ack: [group.n] }, asWorker)).body) as { n: number; reached: { w: string; onDuty: boolean }[] }
  assert.deepEqual(groupReply.reached.map((p) => [p.w, p.onDuty]), [['user', true], [DESK_SESSIONS.author, false]])
  const sentByWorker = JSON.parse((await request('/messaging/sent', { headers: asWorker })).body).messages as { n: number; reach: { reached: { w: string }[]; pending: { w: string; held?: { t: string } }[] } }[]
  const sentReply = sentByWorker.find((m) => m.n === groupReply.n)!
  assert.deepEqual(sentReply.reach.reached.map((p) => p.w), ['user', DESK_SESSIONS.author])
  assert.deepEqual(sentReply.reach.pending.map((p) => [p.w, p.held?.t]), [['user', undefined], [DESK_SESSIONS.author, 'off-duty']])
  const authorPending = JSON.parse((await get(`/messaging/pending?worker=${DESK_SESSIONS.author}`)).body).messages as { n: number; reasons: string[] }[]
  assert.deepEqual(authorPending.find((m) => m.n === groupReply.n)?.reasons, ['to'])
  const activity = JSON.parse((await get(`/messaging/activity?thread=m${group.n}`)).body).messages as { n: number; reached: { w: string; reasons: string[] }[] }[]
  assert.deepEqual(
    activity.find((m) => m.n === groupReply.n)?.reached.map((p) => [p.w, p.reasons]),
    [['user', [`follow thread:${group.n}`, 'reply']], [DESK_SESSIONS.author, ['to']]],
  )
})

test('server: a dependency turned off and on loads nothing of its dependent, whose changed folder stays noted', async () => {
  const entry = ['extensions', 'chime']
  const was = { path: CHIME }
  const pulse = async () => (JSON.parse((await get('/extensions')).body) as Reads['extensions']).extensions.find((e) => e.id === 'pulse')!
  const word = async (): Promise<string | undefined> => JSON.parse((await get('/pulse/beats/lab')).body).word
  await command('extension/restart', { id: 'pulse' })
  const before = { word: await word(), title: (await pulse()).title }
  writeFileSync(path.join(PULSE, 'words.ts'), "export const word = 'unreviewed'\n")
  const manifest = path.join(PULSE, 'extension.json')
  const text = readFileSync(manifest, 'utf8')
  writeFileSync(manifest, text.replace('"title": "Pulse"', '"title": "Pulse, unreviewed"'))
  await command('config/set', { key: entry, value: { ...was, off: true }, was })
  await settled(pulse, (e) => e.state !== 'started')
  await command('config/set', { key: entry, value: was, was: { ...was, off: true } })
  const after = await settled(pulse, (e) => e.state === 'started')
  const running = await word()
  writeFileSync(manifest, text)
  await command('extension/restart', { id: 'pulse' })
  assert.deepEqual({ word: running, title: after.title, changedOnDisk: after.changedOnDisk }, { ...before, changedOnDisk: true })
})

test('server: a restart asked while another reconcile is under way still reads the folder, its manifest too', async () => {
  const pulse = async () => (JSON.parse((await get('/extensions')).body) as Reads['extensions']).extensions.find((e) => e.id === 'pulse')!
  const server = path.join(CHIME, 'server.ts')
  const code = readFileSync(server, 'utf8')
  writeFileSync(server, code.replace('export default start', 'export default (async (ctx) => (await new Promise((done) => setTimeout(done, 2000)), start(ctx))) as Start'))
  const manifest = path.join(PULSE, 'extension.json')
  const text = readFileSync(manifest, 'utf8')
  const slow = command('extension/restart', { id: 'chime' })
  await new Promise((done) => setTimeout(done, 500))
  writeFileSync(manifest, text.replace(/"title": "[^"]*"/, '"title": "Pulse two"'))
  await Promise.all([slow, command('extension/restart', { id: 'pulse' })])
  const after = await pulse()
  writeFileSync(server, code)
  writeFileSync(manifest, text)
  await command('extension/restart', { id: 'chime' })
  assert.deepEqual({ title: after.title, changedOnDisk: after.changedOnDisk }, { title: 'Pulse two', changedOnDisk: undefined })
})

test('server: a changed folder reaches the board the panel draws from, with no other change', async () => {
  const onBoard = async () => ((await firstEvent('/board')) as Extract<BoardMsg, { board: unknown }>).board.extensions.find((e) => e.id === 'pulse')!.changedOnDisk
  await command('extension/restart', { id: 'pulse' })
  writeFileSync(path.join(PULSE, 'words.ts'), "export const word = 'pulled'\n")
  await new Promise((done) => setTimeout(done, 3_000))
  assert.equal(await settled(onBoard, (marked) => marked === true), true)
})

test('server: a dangling link in one extension folder leaves GET /extensions answering', async () => {
  symlinkSync('/nowhere/at/all', path.join(PULSE, 'dangling'))
  const reply = await get('/extensions')
  const cli = await post('extension/restart', { id: 'chime' })
  rmSync(path.join(PULSE, 'dangling'))
  assert.equal(reply.status, 200, `GET /extensions: ${reply.status} ${reply.body.slice(0, 300)} | restart chime: ${cli.status} ${cli.body.slice(0, 200)}`)
})

test('server: an extension whose start failed loads nothing new on an unrelated config edit', async () => {
  const pulse = async () => (JSON.parse((await get('/extensions')).body) as Reads['extensions']).extensions.find((e) => e.id === 'pulse')!
  const words = path.join(PULSE, 'words.ts')
  writeFileSync(words, "throw new Error('broken on purpose')\nexport const word = 'broken'\n")
  await command('extension/restart', { id: 'pulse' })
  assert.equal((await pulse()).state, 'failed')
  writeFileSync(words, "export const word = 'unreviewed'\n")
  const name = ['projects', 'bare', 'name']
  await command('config/set', { key: name, value: 'Bare', was: 'bare' })
  await new Promise((done) => setTimeout(done, 2_000))
  const after = await pulse()
  await command('config/set', { key: name, value: 'bare', was: 'Bare' })
  await command('extension/restart', { id: 'pulse' })
  assert.deepEqual({ state: after.state, changedOnDisk: after.changedOnDisk }, { state: 'failed', changedOnDisk: true })
})

test('server: a link to itself in one extension folder leaves the tower up', async () => {
  symlinkSync('loop', path.join(PULSE, 'loop'))
  await new Promise((done) => setTimeout(done, 3_500))
  const reply = await get('/extensions').catch((err: Error) => ({ status: 0, body: err.message }))
  rmSync(path.join(PULSE, 'loop'))
  assert.equal(reply.status, 200, `${reply.status} ${reply.body.slice(0, 300)}; tower exit code ${tower.exitCode}`)
})

test('server: a resume of a lineage a launch contributor restricted is refused while that contributor restricts it no more', async () => {
  const id = '20261004-213000-9f0c'
  const lines = [
    { id, project: 'lab', cwd: HUB, argv: ['bash'], startedAt: Date.now() - 20_000, cols: 80, rows: 24 },
    [0.1, 'h', { hook_event_name: 'SessionStart', source: 'startup', session_id: 'c-guarded' }],
    [0.2, 'h', { hook_event_name: 'UserPromptSubmit', session_id: 'c-guarded', prompt: 'Review it.' }],
    [0.25, 'h', { hook_event_name: 'tower.restricted', by: 'tally' }],
    [0.3, 'h', { hook_event_name: 'turn.complete', answer: 'Reviewed.' }],
    [0.4, 'x', { exitCode: 0 }],
  ]
  writeFileSync(path.join(ROOT, 'sessions', `${id}.jsonl`), lines.map((line) => JSON.stringify(line)).join('\n') + '\n')
  await boardWhere((b) => b.floors.some((f) => f.cards.some((c) => c.id === id)))
  const resumed = await post('resume', { id, conversation: 'c-guarded' })
  assert.equal(errorCode(resumed), 'refused', resumed.body)
  assert.match(JSON.parse(resumed.body).message, /^\S+ was started restricted by tally, so its resume must be restricted too: tally's launch contributor failed or gave no restriction\. Bring it back \(`tower extensions` says what is wrong\), or start a new session$/)
})

test("server: review mail names the recipient's lead, the one a crew move put it under, and copies it only when it carries the sender's own verdict", async () => {
  const card = (await boardWhere((b) => b.floors.some((f) => f.cards.some((c) => c.id === DESK_SESSIONS.moved && c.reportsTo)))).floors.flatMap((f) => f.cards).find((c) => c.id === DESK_SESSIONS.moved)!
  assert.deepEqual([card.hiredBy?.session, card.reportsTo], [DESK_SESSIONS.lark, DESK_SESSIONS.author], 'hired by one worker, moved under another')
  const asReviewer = callerHeaders(DESK_SESSIONS.reviewer)
  const mailed = async (verb: string, input: object) => {
    const wrote = await post(verb, { project: 'desk', ...input }, asReviewer)
    assert.equal(wrote.status, 200, wrote.body)
    const sent = await post('reviews/send', { to: card.callsign, on: 'odin-1' }, asReviewer)
    assert.equal(sent.status, 200, sent.body)
    const { n, reached } = JSON.parse(sent.body) as { n: number; reached: { name: string }[] }
    const mail = (JSON.parse((await get(`/messaging/thread/m${n}`)).body).messages as { n: number; text: string; addressed?: { name: string }[] }[]).find((m) => m.n === n)!
    return { addressed: (mail.addressed ?? []).map((p) => p.name).sort(), reached: reached.map((r) => r.name).sort(), text: mail.text }
  }
  const lark = deskCallsign(DESK_SESSIONS.lark)
  const notes = await mailed('reviews/note', { body: 'A note.' })
  assert.deepEqual(notes.addressed, [card.callsign], "notes without the sender's verdict address the recipient alone")
  assert.deepEqual(notes.reached, [card.callsign, lark].sort(), "the reply also reaches lark from odin-1's round root to list")
  assert.match(notes.text, new RegExp(`report to ${AUTHOR}, your lead:`))
  const head = gitIn(DESK, 'rev-parse', 'HEAD').trim()
  const verdict = await mailed('reviews/verdict', { verdict: 'ship', heads: [head] })
  assert.deepEqual(verdict.addressed, [card.callsign, AUTHOR].sort(), 'a send carrying its verdict copies its lead, never its hirer')
  assert.deepEqual(verdict.reached, [card.callsign, AUTHOR, lark].sort())
})

test('server: a message written while the config is one the tower cannot take wakes no one, the board says the config, and the tower stays up', async () => {
  const good = readFileSync(CONFIG, 'utf8')
  try {
    writeFileSync(CONFIG, JSON.stringify({ argv: ['x'], projects: {} }))
    await settled(
      async () => (firstEvent('/board') as Promise<BoardMsg>),
      (msg) => 'error' in msg && msg.error.code === 'config',
    )
    await command('messaging/channel', { name: 'config-held', about: 'Written while the config is one the tower cannot take.' })
    const msg = (await firstEvent('/board')) as BoardMsg
    assert.ok('error' in msg && msg.error.message.includes(`${CONFIG}: argv moved to runtimes.claude.argv in 2.0`), JSON.stringify(msg))
  } finally {
    writeFileSync(CONFIG, good)
  }
  await boardWhere((b) => b.floors.length > 0)
  assert.equal(tower.exitCode, null)
})
