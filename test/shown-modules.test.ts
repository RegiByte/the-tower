import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { bundledPage, readModule, type ShownPage } from '../src/tower/shown-modules.ts'

const PAGE = '/lab/demo/index.html'
const BASE = '/shown/s1'

/** A page whose read serves `files` alone, logging every path it is asked about. */
const pageAt = (file: string, files: Record<string, string>, asked: string[] = []): ShownPage => ({
  file,
  base: BASE,
  refusal: (f) => (asked.push(f), Object.hasOwn(files, f) ? undefined : 'not served'),
  read: (f) => files[f]!,
})

const page = (files: Record<string, string>, asked: string[] = []) => pageAt(PAGE, files, asked)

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
    const out = await bundledPage(html, pageAt(path.join(dir, 'index.html'), {}))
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

test('a bundled module\'s import.meta answers for its own address, not the page\'s', async () => {
  const files = { '/lab/demo/lib/a.js': 'const m = import.meta; window.icon = new URL("./icon.png", import.meta.url); window.r = import.meta.resolve("./b.js"); window.u = m.url; window.s = "import.meta.url"' }
  const out = await bundledPage('<script type="module" src="lib/a.js"></script>', page(files))
  assert.ok(out.includes('new URL("lib/a.js", location.href)'), 'the module\'s address, relative to the page\'s')
  assert.match(out, /new URL\("\.\/icon\.png", __towerModuleMeta\d*\.url\)/)
  assert.match(out, /__towerModuleMeta\d*\.resolve\("\.\/b\.js"\)/)
  assert.match(out, /m = __towerModuleMeta\d*;/, 'import.meta held in a name answers for the module too')
  assert.ok(out.includes('"import.meta.url"'), 'a string is left as written')
})

test('a module script inside a template, a noscript or a textarea is left where it is, and the others run', async () => {
  const files = { '/lab/demo/a.js': 'window.a = 1', '/lab/demo/b.js': 'window.b = 2' }
  for (const inert of ['template', 'noscript', 'textarea']) {
    const html = `<${inert}><script type="module" src="a.js"></script></${inert}><script type="module" src="b.js"></script>`
    const out = await bundledPage(html, page(files))
    assert.ok(out.startsWith(`<${inert}><script type="module" src="a.js"></script></${inert}>`), inert)
    assert.match(out, /window\.b = 2/, inert)
    assert.doesNotMatch(out, /window\.a = 1/, inert)
  }
})

test('a module the read can\'t read is named on the bar, and the page is still served', async () => {
  const out = await bundledPage('<body><script type="module" src="gone.js"></script></body>', {
    ...page({ '/lab/demo/gone.js': '' }),
    read: () => { throw new Error('EACCES: permission denied') },
  })
  assert.match(out, /gone\.js: couldn&#39;t be bundled \(EACCES: permission denied in gone\.js\)/)
})

test('the bar names a file by its path below the page\'s folder, never by its path on disk', async () => {
  const files = { '/lab/demo/lib/broken.js': 'let x = ;', '/lab/demo/lib/gone.js': '' }
  const html = '<body><script type="module" src="lib/broken.js"></script><script type="module">import "./lib/hidden/../.secret.js"</script><script type="module" src="lib/gone.js"></script></body>'
  const out = await bundledPage(html, { ...page(files), read: (f) => { if (f.endsWith('gone.js')) throw new Error('ENOENT'); return files[f as keyof typeof files] } })
  const bar = /<div role="note"[\s\S]*?<\/div>/.exec(out)?.[0] ?? ''
  assert.match(bar, /in lib\/broken\.js, line 1/)
  assert.match(bar, /in lib\/gone\.js\)/)
  assert.doesNotMatch(bar, /\/lab\/demo/)
})

test('a page served with its modules says nothing of its folder on disk, whatever fails', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'shown-folder-'))
  const site = path.join(dir, 'secret-proj', 'site')
  try {
    await mkdir(path.join(site, 'lib'), { recursive: true })
    const files: Record<string, string> = {
      'lib/a.js': 'import { nope } from "./b.js"; window.a = nope',
      'lib/b.js': 'export const yes = 1',
      'lib/locked.js': 'export const locked = 1',
      'lib/meta.js': 'window.icon = new URL("./icon.png", import.meta.url)',
      'lib/meta-broken.js': 'window.u = import.meta.url; let x = ;',
      'lib/ok.js': 'import { yes } from "./b.js"; window.ok = yes',
    }
    for (const [f, text] of Object.entries(files)) await writeFile(path.join(site, f), text)
    await chmod(path.join(site, 'lib/locked.js'), 0o000)
    const html = '<body>' + Object.keys(files).filter((f) => f !== 'lib/b.js').map((f) => `<script type="module" src="${f}"></script>`).join('')
      + '<script type="module">import { zz } from "./lib/b.js"</script></body>'
    const out = await bundledPage(html, { file: path.join(site, 'index.html'), base: BASE, refusal: () => undefined, read: readModule })
    assert.ok(!out.includes(dir), 'no part of the page\'s folder on disk')
    assert.ok(!out.includes(BASE), 'no module address but one relative to the page')
    assert.match(out, /lib\/locked\.js: couldn&#39;t be bundled \(can&#39;t be read: EACCES in lib\/locked\.js\)/)
    assert.match(out, /No matching export in &quot;carried:lib\/b\.js&quot; for import &quot;nope&quot;/)
    assert.match(out, /lib\/meta-broken\.js: couldn&#39;t be bundled \(Unexpected &quot;;&quot; in lib\/meta-broken\.js, line 1\)/)
    assert.match(out, /\/\/ carried:lib\/ok\.js/)
    assert.match(out, /new URL\("lib\/meta\.js", location\.href\)/)
  } finally {
    await chmod(path.join(site, 'lib/locked.js'), 0o644).catch(() => {})
    await rm(dir, { recursive: true })
  }
})
