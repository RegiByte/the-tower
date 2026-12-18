import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { bundledPage, type ModuleRead } from '../src/tower/shown-modules.ts'

const PAGE = '/lab/demo/index.html'
const BASE = '/shown/s1'

/** A reader over `files` alone, as the shown read would serve them, logging every path it is asked for. */
const reader = (files: Record<string, string>, asked: string[]): ModuleRead => (file) => {
  asked.push(file)
  return Object.hasOwn(files, file) ? { t: 'module', text: files[file]! } : { t: 'refused', why: 'not served' }
}

const page = (files: Record<string, string>, asked: string[] = []) => ({ file: PAGE, base: BASE, read: reader(files, asked) })

test('a page with no local module comes back as it was', async () => {
  for (const html of [
    '<!doctype html><p>plain</p><script src="app.js"></script>',
    '<script type="module">document.title = "inline, imports nothing"</script>',
    '<script type="importmap">{"imports":{"three":"https://cdn.test/three.js"}}</script><script type="module">import "three"</script>',
    '<script type="module" src="https://cdn.test/m.js" integrity="sha384-x" crossorigin="anonymous"></script>',
  ]) assert.equal(await bundledPage(html, page({})), html)
})

test('a page\'s module scripts run as one graph: a module two of them import is bundled once', async () => {
  const files = {
    '/lab/demo/a.js': 'import { n } from "./store.js"; window.a = n',
    '/lab/demo/b.js': 'import { n } from "./lib/../store.js"; window.b = n',
    '/lab/demo/store.js': 'export const n = Math.random()',
  }
  const html = '<body><script type="module" src="a.js"></script><script type="module" src="./b.js"></script></body>'
  const out = await bundledPage(html, page(files))
  assert.equal(out.match(/Math\.random/g)?.length, 1)
  assert.equal(out.match(/<script/g)?.length, 1, 'the second script joins the first')
  assert.ok(!out.includes('src='))
  assert.ok(!out.includes('role="note"'))
})

test('an address of the page\'s own route by its path is read like a relative one; any other session\'s is not', async () => {
  const files = { '/lab/demo/m.js': 'export const m = 1' }
  const own = await bundledPage(`<script type="module">import { m } from "${BASE}/lab/demo/m.js"; window.m = m</script>`, page(files))
  assert.match(own, /m = 1/)
  const asked: string[] = []
  const other = await bundledPage('<script type="module">import { m } from "/shown/s2/lab/demo/m.js"</script>', page(files, asked))
  assert.deepEqual(asked, [])
  assert.match(other, /an address the shown read doesn&#39;t serve this page/)
})

test('a module that imports what the read refuses stays as written, named on a bar; the others still run', async () => {
  const asked: string[] = []
  const files = { '/lab/demo/ok.js': 'export const ok = 1' }
  const html = '<body><script type="module">import { x } from "./.hidden/x.js"</script><script type="module">import { ok } from "./ok.js"; window.ok = ok</script></body>'
  const out = await bundledPage(html, page(files, asked))
  assert.ok(asked.includes('/lab/demo/.hidden/x.js'), 'the read decides, not the bundler')
  assert.ok(out.includes('import { x } from "./.hidden/x.js"'))
  assert.match(out, /This page runs in the tower without a module script it loads/)
  assert.match(out, /\.\/\.hidden\/x\.js in the page can&#39;t load here, not served/)
  assert.match(out, /ok = 1/)
})

test('nothing is read from disk but through the read: a file beside the page that the read refuses stays out', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'shown-modules-'))
  try {
    await writeFile(path.join(dir, 'secret.js'), 'export const secret = "on disk"')
    const html = '<script type="module">import { secret } from "./secret.js"; import(`./${"secret"}.js`)</script>'
    const out = await bundledPage(html, { file: path.join(dir, 'index.html'), base: BASE, read: reader({}, []) })
    assert.ok(!out.includes('"on disk"'))
  } finally {
    await rm(dir, { recursive: true })
  }
})

test('a script left as written keeps its attributes; an address elsewhere stays external', async () => {
  const files = { '/lab/demo/c.js': 'import * as T from "three"; import "https://cdn.test/x.js"; window.T = T' }
  const html = '<script type="importmap">{"imports":{"three":"https://cdn.test/three.js"}}</script><script type="module" src="c.js"></script>'
  const out = await bundledPage(html, page(files))
  assert.match(out, /from "three"/)
  assert.match(out, /import "https:\/\/cdn\.test\/x\.js"/)
  assert.ok(out.includes('<script type="importmap">'))
})
