/**
 * Budgets on what the tower sends, in bytes, never in time: a timing gate flakes on a shared runner, while the bytes of
 * a board built from the same logs barely move. A tower alone (`scripts/tower-alone.ts`) runs every bundled extension
 * over every recorded session log in `test/fixtures/`, once started minutes ago, on the board, and once days ago, in its
 * floor's archive. Its first board, averaged per floor and per card, and its archives, per archived card, are held to
 * the budgets below by part, each about a quarter over what was measured, the `rest` about half.
 *
 * A part without a budget of its own counts in its level's `rest`. Paths count the same wherever the checkout and the
 * temporary directory sit. The board's timestamps and an extension's `slow`
 * problem (a fold over `SLOW_MS` on a busy runner) move a few bytes between runs: the headroom takes them.
 *
 * The text a new Claude worker is launched with (`GET /runtimes/claude/launch`) is held to `LAUNCH` exactly, by part,
 * for a floor of a tower alone running every bundled extension on its defaults: every worker reads it on every request,
 * and it grows a reasonable paragraph at a time. It has no timestamps, so it has no headroom either. Codex and opencode
 * compose the same brief lines, contributor texts and skill descriptions with a few lines of their own, so Claude's
 * measure moves for any change theirs would.
 */
import assert from 'node:assert/strict'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import type { Board } from '../src/bridge/board.ts'
import type { LaunchText } from '../src/shared/launch.ts'
import { withTower } from '../scripts/tower-alone.ts'

/** Bytes the board's message spends on each top-level part. */
const BOARD: Record<string, number> = {
  extensions: 89_000,
  runtimes: 36_000,
  adds: 18_000,
  collections: 5_300,
  'x.inbox': 3_700,
  keys: 1_700,
  rest: 1_300,
}
/** Bytes per floor on each of a floor's parts but its cards. */
const FLOOR: Record<string, number> = {
  collections: 1_300,
  rest: 600,
}
/** Bytes per card on the board on each of a card's parts. */
const CARD: Record<string, number> = {
  conversations: 480,
  actions: 190,
  'x.reviews': 140,
  lineage: 74,
  rest: 460,
}
/** Bytes per card in an archive (`GET /archive/<project>`) on each of a card's parts. */
const ARCHIVED: Record<string, number> = {
  conversations: 490,
  actions: 160,
  'x.reviews': 140,
  lineage: 79,
  rest: 480,
}

/**
 * The bytes of the text a new Claude worker on a floor is launched with, by part (`<in> <name>`), and `system`, the
 * whole appended system prompt, the rules between its parts included.
 */
const LAUNCH: Record<string, number> = {
  system: 2_103,
  'system brief': 1_806,
  'system drafts': 290,
  'skill tower:guide': 382,
  'skill tower:handbook': 385,
  'skill tower:messaging': 422,
  'skill reviews:review': 461,
  'skill reviews:threads': 378,
}

/** A zone of whole hours where now is about noon, so every session started minutes ago started today (`onBoard`). */
const noonZone = (now: number) => {
  const behind = new Date(now).getUTCHours() - 12
  return behind === 0 ? 'Etc/GMT' : `Etc/GMT${behind > 0 ? '+' : '-'}${Math.abs(behind)}`
}
process.env.TZ = noonZone(Date.now())

const FIXTURES = path.join(import.meta.dirname, 'fixtures')
const MIN = 60_000
const DAY = 24 * 60 * MIN

/** Each recorded session log, by its file's lines: its header parsed, its events as written. */
const logs = readdirSync(FIXTURES)
  .filter((f) => f.endsWith('.jsonl'))
  .sort()
  .map((f) => readFileSync(path.join(FIXTURES, f), 'utf8').trim().split('\n'))
  .map(([header, ...events]) => ({ header: JSON.parse(header!) as { id: string; project?: string }, events }))
  .filter((log) => log.header.project !== undefined)
const projects = [...new Set(logs.map((log) => log.header.project!))]

/** Every log written twice into the root's sessions, each in its project's hub: started minutes ago, and days ago under another id. */
function seed(root: string) {
  seededAt = root
  const hubOf = (project: string) => path.join(root, project)
  for (const project of projects) mkdirSync(hubOf(project))
  const now = Date.now()
  logs.forEach(({ header, events }, n) => {
    const write = (id: string, startedAt: number) =>
      writeFileSync(path.join(root, 'sessions', `${id}.jsonl`), [JSON.stringify({ ...header, id, cwd: hubOf(header.project!), startedAt }), ...events].join('\n') + '\n')
    write(header.id, now - (n + 1) * MIN)
    write(`${header.id}-past`, now - 3 * DAY - n * MIN)
  })
  return {
    runtimes: { claude: { argv: ['claude'] }, codex: { argv: ['codex'] }, opencode: { argv: ['opencode'] } },
    projects: Object.fromEntries(projects.map((project) => [project, { name: project, hub: hubOf(project), repos: [] }])),
    extensions: { quota: { off: true } },
  }
}

/** The system root the tower runs over, written by `seed`. */
let seededAt = ''
const CHECKOUT = path.resolve(import.meta.dirname, '..')

/** JSON bytes, paths under the system root counted as `<root>` and under the checkout as `<checkout>`, wherever either sits. */
const bytes = (value: unknown) => Buffer.byteLength((JSON.stringify(value) ?? '').replaceAll(seededAt, '<root>').replaceAll(CHECKOUT, '<checkout>'))

/** The bytes per item of `items` on each of their parts, `x.<cap>` for an extension's, leaving out `skip`. */
const perItem = (items: Record<string, unknown>[], skip: string[] = []): Map<string, number> => {
  const sums = new Map<string, number>()
  for (const item of items) {
    const { x, ...own } = item as { x?: Record<string, unknown> }
    const parts = [...Object.entries(own), ...Object.entries(x ?? {}).map(([cap, part]) => [`x.${cap}`, part] as const)]
    for (const [key, value] of parts) if (!skip.includes(key)) sums.set(key, (sums.get(key) ?? 0) + bytes(value))
  }
  return new Map([...sums].map(([key, sum]) => [key, Math.round(sum / items.length)]))
}

type Measure = { level: string; budgets: Record<string, number>; measured: Map<string, number> }

/** Each part over its budget, and each `rest` over its own, in words that say what grew. */
const overs = ({ level, budgets, measured }: Measure): string[] => {
  const budgeted = [...measured].filter(([key]) => key in budgets)
  const rest = [...measured].filter(([key]) => !(key in budgets)).sort((a, b) => b[1] - a[1])
  const restBytes = rest.reduce((n, [, b]) => n + b, 0)
  return [
    ...budgeted.filter(([key, b]) => b > budgets[key]!).map(([key, b]) => `${level} on ${key}: ${b}, over its budget of ${budgets[key]}`),
    ...(restBytes > budgets.rest!
      ? [`${level} on the parts without a budget of their own: ${restBytes}, over the rest's budget of ${budgets.rest}; the largest: ${rest.slice(0, 5).map(([key, b]) => `${key} ${b}`).join(', ')}`]
      : []),
  ]
}

/** Each budget naming a part the tower no longer sends. */
const stale = ({ level, budgets, measured }: Measure): string[] =>
  Object.keys(budgets).filter((key) => key !== 'rest' && !measured.has(key)).map((key) => `${level}: ${key}`)

/** The board message the tower sends first at `GET /board`. */
async function firstBoard(url: string): Promise<{ served: unknown; board: Board }> {
  const res = await fetch(`${url}/board`)
  const reader = res.body!.getReader()
  const decoder = new TextDecoder()
  let text = ''
  while (!text.includes('\n\n')) {
    const { value, done } = await reader.read()
    assert.ok(!done, 'GET /board ended before its first event')
    text += decoder.decode(value, { stream: true })
  }
  await reader.cancel()
  const data = text.split('\n\n')[0]!.split('\n').filter((line) => line.startsWith('data:')).map((line) => line.slice(5)).join('\n')
  return JSON.parse(data)
}

test('the board and the archives stay within their byte budgets', async () => {
  const measures = await withTower('budgets', seed, async (url): Promise<Measure[]> => {
    const message = await firstBoard(url)
    const { board } = message
    const cards = board.floors.flatMap((f) => f.cards)
    assert.ok(cards.length >= logs.length, `the board holds ${cards.length} cards, fewer than the ${logs.length} sessions started minutes ago`)
    const archived = (await Promise.all(projects.map((p) => fetch(`${url}/archive/${p}`).then((r) => r.json() as Promise<Board['floors'][number]['cards']>)))).flat()
    assert.ok(archived.length > 0, 'the archives hold no card')
    const { board: _, ...rest } = message
    return [
      { level: 'bytes on the board', budgets: BOARD, measured: new Map([...perItem([{ ...board, ...rest }], ['floors'])]) },
      { level: 'bytes per floor', budgets: FLOOR, measured: perItem(board.floors as unknown as Record<string, unknown>[], ['cards']) },
      { level: 'bytes per card', budgets: CARD, measured: perItem(cards as unknown as Record<string, unknown>[]) },
      { level: 'bytes per archived card', budgets: ARCHIVED, measured: perItem(archived as unknown as Record<string, unknown>[]) },
    ]
  })
  if (process.env.BUDGETS_PRINT) for (const m of measures) console.log(m.level, JSON.stringify(Object.fromEntries([...m.measured].sort((a, b) => b[1] - a[1]))))
  const grown = measures.flatMap(overs)
  assert.deepEqual(
    grown,
    [],
    `What the tower sends for the recorded sessions grew past its budget:\n  ${grown.join('\n  ')}\nIf the growth is deliberate, raise the budget in test/budgets.test.ts in this PR; if not, find what made it grow.`,
  )
  const gone = measures.flatMap(stale)
  assert.deepEqual(gone, [], `These budgets name parts the tower no longer sends: remove them from test/budgets.test.ts.\n  ${gone.join('\n  ')}`)
})

/** Each part of `LAUNCH` whose measure moved, or that is gone, or that is new, in words that say which. */
const launchMoves = (measured: Map<string, number>): string[] => [
  ...[...measured].filter(([key, b]) => LAUNCH[key] !== b).map(([key, b]) => (key in LAUNCH ? `${key}: ${b}, ${b > LAUNCH[key]! ? 'grown from' : 'down from'} ${LAUNCH[key]}` : `${key}: ${b}, new`)),
  ...Object.keys(LAUNCH).filter((key) => !measured.has(key)).map((key) => `${key}: gone`),
]

test('the text a new worker is launched with stays at its measure', async () => {
  const launch = await withTower(
    'launch',
    (root) => {
      mkdirSync(path.join(root, 'hub'))
      return { runtimes: { claude: { argv: ['claude'] } }, projects: { floor: { name: 'floor', hub: path.join(root, 'hub'), repos: [] } } }
    },
    async (url): Promise<LaunchText> => (await fetch(`${url}/runtimes/claude/launch?project=floor`)).json() as Promise<LaunchText>,
  )
  assert.deepEqual(launch.dropped, [], 'a bundled launch contributor failed')
  const measured = new Map([['system', launch.system.bytes], ...launch.parts.map((p) => [`${p.in} ${p.name}`, p.bytes] as [string, number])])
  if (process.env.BUDGETS_PRINT) console.log('launch', JSON.stringify(Object.fromEntries(measured)))
  const moved = launchMoves(measured)
  assert.deepEqual(
    moved,
    [],
    `The text a new Claude worker is launched with changed size:\n  ${moved.join('\n  ')}\nEvery worker reads it in every request. If the change is deliberate, set LAUNCH in test/budgets.test.ts to the new measure in this PR, and say why it grew; text a worker needs only for some tasks belongs in a skill, which it reads when the task calls for it. \`tower launch --runtime codex\` shows the same change on Codex, whose instructions also list every skill.`,
  )
})
