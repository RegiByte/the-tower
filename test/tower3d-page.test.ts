import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { startFixture } from '../extensions/tower3d/renderer/src/fixture-file.ts'

const FIXTURES = readdirSync(path.join(import.meta.dirname, '../extensions/tower3d/renderer/fixtures')).map((file) => path.basename(file, '.json'))

test('a fixture board is asked for by a plain name alone, so ?board= reads no other file the tower serves', async (t) => {
  const asked: string[] = []
  t.mock.method(globalThis, 'fetch', (url: URL) => {
    asked.push(path.basename(url.pathname))
    return Promise.resolve(Response.json({ boards: [] }))
  })
  for (const name of ['../../../shown/abc/board.html?', '..%2f..%2fshown', 'busy?', 'busy#', 'a/b', 'a\\b', '//example.com/x', 'busy\n', '']) {
    await assert.rejects(startFixture(name), /no fixture board/, JSON.stringify(name))
  }
  assert.deepEqual(asked, [])
  for (const name of FIXTURES) await startFixture(name)
  assert.deepEqual(asked, FIXTURES.map((name) => `${name}.json`))
})
