import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { startFixture } from '../extensions/tower3d/renderer/src/fixture-file.ts'
import { mdPage } from '../extensions/tower3d/renderer/src/md-page.ts'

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

// Its frame's popups leave the sandbox with the tower's origin, and WebKit opens a javascript: link in one: the page's
// policy is what refuses it, however the document writes the link, so it stands before anything the document wrote.
test('a document Tower 3D draws holds the policy that runs no script, before its own HTML', () => {
  const link = '<a target="_blank" rel="opener" href="javascript:alert(1)">x</a>'
  const page = mdPage(link, '/shelf/lab/0/a.md', { root: '', links: '' })
  assert.ok(page.includes(link), 'the document is drawn as written')
  assert.match(page, /^<!doctype html><html ><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="script-src 'none'">/)
})
