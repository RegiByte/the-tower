import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { parseContract } from '../src/bridge/extensions.ts'
import { checkFolder, frozenIn, repliesOfFolders } from '../src/extension-check.ts'
import { BUNDLED_DIR, CONTRACT_FILE } from '../src/extensions.ts'
import { BUNDLED } from '../src/shared/extensions.ts'
import type { Config } from '../src/shared/model.ts'

/**
 * Every bundled extension and every example under `examples/extensions/` loads as `tower extensions check` reads it:
 * its manifest, its contract and its start. An example that stops loading fails here, before a user copies it. A
 * bundled extension that ships a contract ships it as `tower extensions freeze` would write it now: a name its manifest
 * or client offers and its contract lacks isn't held by the contract check, so a replacement could drop it unseen.
 */

const EXAMPLES = path.join(import.meta.dirname, '..', 'examples', 'extensions')

const foldersIn = (root: string) =>
  readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(root, entry.name))

const CONFIG: Config = { runtimes: { claude: { argv: ['claude'] } }, projects: {} }

/** What the check says of a copy of the example `name` with `change` made to it. */
const changedProblems = async (name: string, change: (dir: string) => void) => {
  const dir = path.join(mkdtempSync(path.join(os.tmpdir(), 'tower-example-')), name)
  cpSync(path.join(EXAMPLES, name), dir, { recursive: true })
  change(dir)
  const { problems } = await checkFolder(dir, CONFIG, undefined)
  rmSync(path.dirname(dir), { recursive: true })
  return problems.map((p) => [p.level, p.path, p.message])
}

test('a runtimes.claude.plugins that teaches nothing is a warning at its key, and the extension still loads; plugins.claude refuses it', async () => {
  const warned = async (change: (dir: string) => void, message: RegExp) => {
    const problems = await changedProblems('tabline-remind', change)
    assert.deepEqual(problems.map(([level, at]) => [level, at]), [['warn', 'runtimes.claude.plugins']])
    assert.match(String(problems[0][2]), message)
  }
  await warned((dir) => rmSync(path.join(dir, 'plugin'), { recursive: true }), /plugin is no folder of this extension.*: add the folder, or fix runtimes\.claude\.plugins$/)
  await warned((dir) => rmSync(path.join(dir, 'plugin', '.claude-plugin'), { recursive: true }), /plugin holds no \.claude-plugin\/plugin\.json.*: add one naming the plugin$/)
  const old = await changedProblems('tabline-remind', (dir) => {
    const file = path.join(dir, 'extension.json')
    const { runtimes, ...manifest } = JSON.parse(readFileSync(file, 'utf8'))
    writeFileSync(file, JSON.stringify({ ...manifest, plugins: { claude: runtimes.claude.plugins } }))
  })
  assert.deepEqual(old.map(([level, at]) => [level, at]), [['error', 'plugins']])
  assert.match(String(old[0][2]), /^plugins\.claude moved to runtimes\.claude\.plugins in 2\.0/)
})

test('a skills folder that gives no skill, or one only Claude understands in full, is a warning, and the extension still loads', async () => {
  const note = (text: string) => (dir: string) => writeFileSync(path.join(dir, 'skills', 'note', 'SKILL.md'), text)
  const warned = async (change: (dir: string) => void, ...messages: RegExp[]) => {
    const problems = await changedProblems('handoff', change)
    assert.deepEqual(problems.map(([level, at]) => [level, at]), messages.map(() => ['warn', 'skills']))
    for (const [i, message] of messages.entries()) assert.match(String(problems[i][2]), message)
  }
  await warned((dir) => rmSync(path.join(dir, 'skills'), { recursive: true }), /^skills is no folder of this extension: add the folder, or fix skills$/)
  await warned((dir) => (rmSync(path.join(dir, 'skills', 'note', 'SKILL.md')), mkdirSync(path.join(dir, 'skills', 'note', 'SKILL.md'))), /^skills\/note\/SKILL\.md can't be read: EISDIR/)
  await warned(note('---\nname: note\n---\nWrite it.'), /^skills\/note\/SKILL\.md has no description/)
  await warned(note('---\ndescription: Leaves a note.\n---\nWrite it.'), /^skills\/note\/SKILL\.md has no name/)
  await warned(note('---\nname: other\ndescription: Leaves a note.\n---\nWrite it.'), /^skills\/note\/SKILL\.md is named other/)
  await warned(note('---\nname: note\ndescription: Use when: asked.\n---\nWrite it.'), /frontmatter is no YAML/)
  await warned(note('---\nname: note\ndescription: >-\n  Leaves a note,\n  when: asked.\n---\nWrite it.'))
  await warned(note('---\nname: note\ndescription: Leaves a note.\n---\nOn $ARGUMENTS, read ${CLAUDE_PLUGIN_ROOT}/x.md.\n\nIt is !`date`.'), /\$ARGUMENTS/, /CLAUDE_/, /!`command`/)
})

test('every folder under extensions/ is a bundled extension, and every bundled extension has its folder', () => {
  assert.deepEqual(foldersIn(BUNDLED_DIR).map((dir) => path.basename(dir)).sort(), [...BUNDLED].sort())
})

for (const dir of [...foldersIn(BUNDLED_DIR), ...foldersIn(EXAMPLES)]) {
  test(`${path.relative(path.join(import.meta.dirname, '..'), dir)} loads with no problem`, async () => {
    const { problems } = await checkFolder(dir, CONFIG, undefined)
    assert.deepEqual(problems, [])
  })
}

for (const dir of foldersIn(BUNDLED_DIR).filter((dir) => existsSync(path.join(dir, CONTRACT_FILE)))) {
  const at = path.relative(path.join(import.meta.dirname, '..'), dir)
  test(`${at} ships its contract as a freeze writes it`, () => {
    const { contract, files } = frozenIn(dir)
    const held = parseContract(readFileSync(path.join(dir, CONTRACT_FILE), 'utf8'))
    const added = typeof held === 'string' ? contract.names : contract.names.filter((name) => !held.names.includes(name))
    const stale = files.filter((f) => !existsSync(f.path) || readFileSync(f.path, 'utf8') !== f.text).map((f) => path.basename(f.path))
    assert.deepEqual(stale, [], `${stale.join(' and ')} behind the manifest: run tower extensions freeze ${at} and commit what it writes${added.length ? `; it adds ${added.join(', ')}` : ''}`)
  })
}

test("replies over a log both wrote say where two implementations' answers part, what each misses of what is expected, and what couldn't be asked", async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'tower-replies-'))
  const reads = { tasks: { scope: 'system', reply: { type: 'array' } }, urgent: { scope: 'system', reply: { type: 'array' } }, 'task/<key>': { scope: 'system', reply: { type: 'object' } }, board: { scope: 'system', reply: { type: 'object' } }, broken: { scope: 'system', reply: { type: 'object' } } }
  const log = { scope: 'system', facts: { a: { schema: { type: 'object', required: ['key'], properties: { key: { type: 'string' }, priority: { type: 'number' } } } } } }
  const implementation = (id: string, version: string, urgent: number) => {
    const dir = path.join(root, id)
    mkdirSync(dir)
    writeFileSync(path.join(dir, 'extension.json'), JSON.stringify({ id, provides: 'tasks', title: 'Tasks', version, requires: { tower: '2.0' }, server: 'server.mjs', streams: { log }, reads }))
    writeFileSync(
      path.join(dir, 'server.mjs'),
      `export default (ctx) => ({
        reduce: { log: { init: [], step: (s, [, , f]) => [...s, f] } },
        reads: {
          tasks: () => ctx.own.streams('log').map((t) => t.key),
          urgent: () => ctx.own.streams('log').filter((t) => t.priority === ${urgent}).map((t) => t.key),
          'task/<key>': ({ params }) => ctx.own.streams('log').find((t) => t.key === params.key) ?? {},
          board: () => ({ floors: ctx.board().floors.length }),
          broken: () => ctx.own.streams('log').length,
        },
      })`,
    )
    return dir
  }
  const [a, b] = [implementation('tasks-a', '1.0', 1), implementation('tasks-b', '1.1', 3)]
  const streams = path.join(root, 'streams')
  mkdirSync(path.join(streams, 'tasks.log'), { recursive: true })
  const startedAt = Date.parse('2026-12-01T00:00:00Z')
  const lines = [{ stream: 'tasks.log', startedAt, version: 1 }, [60, 'a', { key: 't1', priority: 1 }, 'tasks-a@1.0'], [120, 'a', { key: 't2', priority: 3 }, 'tasks-b@1.1'], [180, 'a', { key: 't3', priority: 'high' }, 'tasks-a@1.0']]
  writeFileSync(path.join(streams, 'tasks.log', '2026-12.jsonl'), lines.map((l) => `${JSON.stringify(l)}\n`).join(''))
  writeFileSync(path.join(streams, 'replies.json'), JSON.stringify([{ read: 'urgent', expect: ['t1'] }, { read: 'tasx', expect: [] }, { read: 'board', expect: {} }]))
  const replies = await repliesOfFolders(a, b, streams)
  rmSync(root, { recursive: true })
  assert.ok('compared' in replies)
  assert.deepEqual(
    replies.compared.map((c) => [c.ask.read, c.t, ...(c.t === 'differ' ? [c.parting] : []), ...c.missed.map((m) => [m.stamp, 'parting' in m ? m.parting : m.replied.t])]),
    [
      ['urgent', 'differ', { path: '[0]', a: 't1', b: 't2' }, ['tasks-b@1.1', { path: '', a: ['t1'], b: ['t2'] }]],
      ['tasx', 'uncompared', ['tasks-a@1.0', 'unknown'], ['tasks-b@1.1', 'unknown']],
      ['board', 'uncompared', ['tasks-a@1.0', 'unasked'], ['tasks-b@1.1', 'unasked']],
      ['tasks', 'same'],
      ['task/<key>', 'uncompared'],
      ['broken', 'failed'],
    ],
  )
  assert.deepEqual(replies.folds.map((f) => f.notes), [[{ stream: 'log', readPast: 1 }], [{ stream: 'log', readPast: 1 }]])
})
