import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { checkFolder } from '../src/extension-check.ts'
import { BUNDLED_DIR } from '../src/extensions.ts'
import { BUNDLED } from '../src/shared/extensions.ts'
import type { Config } from '../src/shared/model.ts'

/**
 * Every bundled extension and every example under `examples/extensions/` loads as `tower extensions check` reads it:
 * its manifest, its contract and its start. An example that stops loading fails here, before a user copies it.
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
