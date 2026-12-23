import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { addedProblems, recordOf, releasedProblems, stamped, treeProblems, unstamped, type Released, type Tree } from '../scripts/stamps.ts'
import { stampsAfter } from '../src/shared/versions.ts'

/** A pending stamp, built from its parts so this file holds none for a release to write. */
const next = (major: number, name: string) => `${major}.%${'NEXT'}:${name}%`

/** Names the last release served. */
const LISTED = { esc: '2.0', noun: '2.0', plural: '2.0', span: '2.0' }

const RELEASED: Released = { tower: '2.180', comms: '1.8', quote: '2.0' }

const record = (released: Released) => `/** The record. */\nexport const RELEASED: Record<string, string> = ${JSON.stringify(released, null, 2)}\n`
const api = (stamp: string) => `/** The API. */\nexport const API_STAMP = '${stamp}'\n`
const manifest = (id: string, version: string, tower: string, wants: Record<string, string> = {}) => `${JSON.stringify({ id, version, requires: { tower }, wants }, null, 2)}\n`
/** The served list as `npm run served:update` writes it, names sorted. */
const served = (names: Record<string, string>) =>
  `${JSON.stringify({ major: 2, served: {}, library: { '/lib/words.js': { runtime: 'generic', values: Object.fromEntries(Object.entries(names).sort(([a], [b]) => (a < b ? -1 : 1)).map(([n, since]) => [n, { since }])), types: {} } }, libUi: {} }, null, 2)}\n`

/** A checkout as the last release left it. */
const releasedTree = (): Tree =>
  new Map([
    ['src/shared/released.ts', record(RELEASED)],
    ['src/shared/api.ts', api('2.180')],
    ['extensions/comms/extension.json', manifest('comms', '1.8', '2.176')],
    ['extensions/quote/extension.json', manifest('quote', '2.0', '2.180', { comms: '1.6' })],
    ['test/served-exports.json', served(LISTED)],
    ['src/shared/board.schema.json', '{ "type": "object" }\n'],
    ['docs/extending/views.md', 'Since 2.179 `document` holds a view. Older pages pin 2.90.\n'],
    ['src/shared/views.ts', '/** A mark. @since 1.128 */\nexport type Mark = { label: string }\n'],
  ])

const edit = (tree: Tree, changes: Record<string, string>): Tree => new Map([...tree, ...Object.entries(changes)])

/** The tree a pull request leaves that adds a library name and a doc line, stamped pending. */
const addingPending = (tree: Tree): Tree =>
  edit(tree, {
    'src/shared/api.ts': api(next(2, 'tower')),
    'test/served-exports.json': served({ ...LISTED, footMark: next(2, 'tower') }),
    'docs/extending/views.md': `Since 2.179 \`document\` holds a view. Older pages pin 2.90.\nSince ${next(2, 'tower')} it holds a foot.\n`,
  })

test('a running tower reads a pending stamp as the number its release will give it', () => {
  const read = stampsAfter(RELEASED)
  assert.equal(read(next(2, 'tower')), '2.181', "the release's minor plus one")
  assert.equal(read(next(3, 'tower')), '3.0', 'a new major')
  assert.equal(read(next(1, 'fresh')), '1.0', 'an extension no release had')
  assert.equal(read(`{"tower": "${next(2, 'tower')}", "wants": {"comms": "${next(1, 'comms')}"}}`), '{"tower": "2.181", "wants": {"comms": "1.9"}}')
  assert.equal(read('Since 2.179, and v2.97.0.'), 'Since 2.179, and v2.97.0.', 'numbers stay as they are')
})

test('a pending build speaks the version its release then serves, so a page loaded from it keeps working', () => {
  const pending = addingPending(releasedTree())
  assert.equal(stampsAfter(recordOf(pending))(pending.get('src/shared/api.ts')!), stamped(pending).get('src/shared/api.ts'))
})

test('a release writes every pending stamp as its number and leaves none behind', () => {
  const tree = edit(addingPending(releasedTree()), {
    'extensions/comms/extension.json': manifest('comms', next(1, 'comms'), next(2, 'tower')),
    'extensions/quote/extension.json': manifest('quote', next(3, 'quote'), next(2, 'tower'), { comms: next(1, 'comms') }),
    'extensions/fresh/extension.json': manifest('fresh', next(1, 'fresh'), next(2, 'tower')),
  })
  const out = stamped(tree)
  assert.deepEqual(releasedProblems(out), [])
  assert.deepEqual(recordOf(out), { tower: '2.181', comms: '1.9', fresh: '1.0', quote: '3.0' }, "the minor after the release's, a new major's 0, a new extension's 1.0")
  assert.match(out.get('docs/extending/views.md')!, /Since 2\.181 it holds a foot\./)
  assert.match(out.get('extensions/quote/extension.json')!, /"comms": "1\.9"/)
  assert.deepEqual(JSON.parse(out.get('test/served-exports.json')!).library['/lib/words.js'].values.footMark, { since: '2.181' })
  assert.ok(releasedProblems(tree).length > 0, 'a tree still pending is not a release')
  assert.deepEqual(treeProblems(out), [], 'a release passes the check against its own record')
})

test('a release refuses a pending stamp that names nothing in the checkout', () => {
  const tree = edit(addingPending(releasedTree()), { 'src/shared/views.ts': `/** A mark. @since ${next(1, 'nowhere')} */\n` })
  assert.throws(() => stamped(tree), /names neither tower nor an extension/)
})

test('two pull requests that add names in parallel merge with no conflict, where numbering them conflicts', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'stamps-'))
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: dir, encoding: 'utf8' })
  const write = (tree: Tree) => {
    for (const [file, text] of tree) {
      mkdirSync(path.join(dir, path.dirname(file)), { recursive: true })
      writeFileSync(path.join(dir, file), text)
    }
  }
  const branch = (name: string, tree: Tree) => {
    git('checkout', '-q', '-b', name, 'main')
    write(tree)
    git('commit', '-qam', name)
  }
  const merges = (a: string, b: string) => spawnSync('git', ['merge-tree', '--write-tree', a, b], { cwd: dir }).status === 0
  try {
    git('init', '-q', '-b', 'main')
    const base = releasedTree()
    write(base)
    git('add', '.')
    git('commit', '-qm', 'released')
    const adding = (name: string, version: string, doc: string) =>
      edit(base, {
        'src/shared/api.ts': api(version),
        'test/served-exports.json': served({ ...LISTED, [name]: version }),
        'extensions/quote/extension.json': manifest('quote', '2.0', version, { comms: '1.6' }),
        'src/shared/views.ts': `${base.get('src/shared/views.ts')}${doc}`,
      })
    branch('a', adding('apple', next(2, 'tower'), `/** An apple. @since ${next(2, 'tower')} */\nexport type Apple = 1\n`))
    branch('b', edit(adding('zebra', next(2, 'tower'), ''), { 'docs/extending/views.md': `${base.get('docs/extending/views.md')}Since ${next(2, 'tower')} a zebra.\n` }))
    assert.ok(merges('a', 'b'), 'pending stamps merge')
    branch('a-numbered', adding('apple', '2.181', ''))
    branch('b-numbered', adding('zebra', '2.182', ''))
    assert.ok(!merges('a-numbered', 'b-numbered'), 'numbers taken one per pull request conflict')
  } finally {
    rmSync(dir, { recursive: true })
  }
})

test('the check refuses a number written by hand above the last release', () => {
  const handStamped = edit(releasedTree(), {
    'src/shared/api.ts': api('2.181'),
    'extensions/quote/extension.json': manifest('quote', '2.0', '2.181'),
    'src/shared/views.ts': '/** A mark. @since 1.128 */\n/** A foot. @since 2.181 */\n',
  })
  const problems = treeProblems(handStamped)
  assert.equal(problems.length, 3, problems.join('\n'))
  assert.match(problems.join('\n'), /api\.ts: tower's version is 2\.181/)
  assert.match(problems.join('\n'), /requires\.tower is 2\.181/)
  assert.match(problems.join('\n'), /views\.ts:2: since 2\.181/)
  assert.deepEqual(treeProblems(releasedTree()), [], 'older versions named are references, not stamps')
  assert.deepEqual(treeProblems(addingPending(releasedTree())), [])
})

test("the check reads the tower's own phrasings of a version, and leaves other products' alone", () => {
  const prose = (line: string) => treeProblems(edit(releasedTree(), { 'docs/extending/views.md': `${line}\n` }))
  for (const line of ['Since 2.181 the board carries it.', 'Added in 2.181.', 'A foot (2.181).', 'API_VERSION 2.181 adds it.', 'requires tower >= 2.181', 'tower v2.181', 'an API minor (2.181)', '(API\n  2.181)']) {
    assert.equal(prose(line).length, 1, line)
  }
  for (const line of ['Safari supports it since 14.0 on macOS.', 'Node since 24.0 strips types.', 'Waits since 10.5 seconds.', 'codex since 0.179.0', 'Since 2.150 the board carries it.', 'Older pages (2.171) pin it.', 'const falloff = Math.exp(2.302) * k', 'transform: scale(2.250);', 'Math.log(2.718)']) {
    assert.deepEqual(prose(line), [], line)
  }
})

test('the check refuses a pending stamp the API does not carry', () => {
  const tree = edit(releasedTree(), { 'src/shared/views.ts': `/** A foot. @since ${next(2, 'tower')} */\n` })
  assert.match(treeProblems(tree).join('\n'), /stamps tower pending, but src\/shared\/api\.ts gives it 2\.180/)
})

test('a pull request that adds to the API and forgets the pending stamp is caught', () => {
  const base = releasedTree()
  const forgot = edit(base, { 'test/served-exports.json': served({ ...LISTED, footMark: '2.180' }) })
  assert.match(addedProblems(base, forgot).join('\n'), /footMark is new, stamped 2\.180/)
  const reshaped = edit(base, { 'src/shared/board.schema.json': '{ "type": "object", "properties": {} }\n' })
  assert.match(addedProblems(base, reshaped).join('\n'), /board\.schema\.json changed, and API_STAMP is still 2\.180/)
  assert.deepEqual(addedProblems(base, addingPending(base)), [])
  const pending = addingPending(base)
  assert.deepEqual(addedProblems(pending, stamped(pending)), [], "a release's stamps add nothing")
})

test('an older pull request with numbers above the last release is written pending again', () => {
  const old = edit(releasedTree(), {
    'src/shared/api.ts': api('2.181'),
    'extensions/quote/extension.json': manifest('quote', '2.1', '2.181', { comms: '1.9' }),
    'extensions/comms/extension.json': manifest('comms', '1.9', '2.176'),
    'test/served-exports.json': served({ ...LISTED, footMark: '2.181' }),
    'src/shared/views.ts': '/** A mark. @since 1.128 */\n/** A foot (API\n  2.181). */\n',
    'src/falloff.ts': 'export const falloff = (k: number) => Math.exp(2.302) * k\n',
  })
  const back = unstamped(old)
  assert.equal(back.get('src/falloff.ts'), old.get('src/falloff.ts'), 'a number in code is no stamp')
  assert.deepEqual(treeProblems(back), [])
  assert.equal(back.get('src/shared/api.ts'), api(next(2, 'tower')))
  assert.equal(back.get('extensions/quote/extension.json'), manifest('quote', next(2, 'quote'), next(2, 'tower'), { comms: next(1, 'comms') }))
  const withoutRecord = (tree: Tree) => [...tree].filter(([file]) => file !== 'src/shared/released.ts')
  assert.deepEqual(withoutRecord(stamped(back)), withoutRecord(old), 'released again, it is what it was')
})
