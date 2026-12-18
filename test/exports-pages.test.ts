import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cssRefs, loadsIn, moduleRefs, pageRefs, placeIn, scanOf } from '../extensions/exports/pages.ts'

test('a page lists the files it loads, never the places its links go', () => {
  const { refs } = pageRefs(`<!doctype html><html><head>
<link rel="stylesheet" href="css/site.css"><link rel="icon" href="favicon.png"><link rel="canonical" href="https://example.com/">
<style>body { background: url('img/bg.png') }</style></head>
<body style="background-image: url(img/body.webp)">
<!-- <img src="commented.png"> -->
<img src="shots/a%20b.png" srcset="shots/a.png 1x, shots/a@2x.png 2x" alt="">
<video poster="poster.jpg"><source src="clip.mp4"></video>
<a href="other.html">next</a><form action="/send"></form>
<script src="app.js"></script>
<script type="module">import { x } from './lib/x.js'
fetch('data.json')</script>
</body></html>`)
  assert.deepEqual(refs.map((r) => r.ref), [
    'css/site.css', 'favicon.png', 'img/body.webp', 'shots/a%20b.png', 'shots/a.png', 'shots/a@2x.png', 'poster.jpg', 'clip.mp4', 'app.js',
    'img/bg.png', './lib/x.js',
  ])
})

test("a page's own scripts name what they load while running, by line", () => {
  const html = '<p>one</p>\n<script>\nconst a = 1\nfetch("data.json").then(r => r.json())\nlocalStorage.x = 1\n</script>'
  assert.deepEqual(pageRefs(html).loads, [{ kind: 'fetch', file: 'page', line: 4 }, { kind: 'storage', file: 'page', line: 5 }])
  assert.deepEqual(loadsIn('const w = new Worker("w.js")\nimg.src = url\nimport(name)\nimport("./fixed.js")', 'app.js').map((l) => `${l.kind}:${l.line}`),
    ['Worker:1', 'a src or href set by script:2', 'import() of a computed name:3'])
})

test('a stylesheet loads its imports and urls, a script its written imports', () => {
  assert.deepEqual(cssRefs(`@import url("base.css"); @import 'theme.css';
/* url(ignored.png) */ .a { background: url(img/a.png) } @font-face { src: url("fonts/f.woff2") format("woff2") }`).map((r) => r.ref),
  ['base.css', 'theme.css', 'img/a.png', 'fonts/f.woff2'])
  assert.deepEqual(moduleRefs(`import a from './a.js'\nimport './side.js'\nexport { b } from "../b.js"\nconst c = await import('./c.js')\nconst text = 'import nothing'`).map((r) => r.ref),
    ['./a.js', '../b.js', './side.js', './c.js'])
  assert.deepEqual(scanOf('/p/sub/x.md', 'url(a.png)', 'sub/x.md'), { refs: [], loads: [] })
})

test('a reference is placed by the bounds the shown read serves a page by', () => {
  const page = '/lab/site/index.html'
  assert.deepEqual(placeIn(page, page, 'img/a%20b.png?v=2#top'), { t: 'file', file: '/lab/site/img/a b.png', below: 'img/a b.png' })
  assert.deepEqual(placeIn(page, '/lab/site/css/site.css', '../fonts/f.woff2'), { t: 'file', file: '/lab/site/fonts/f.woff2', below: 'fonts/f.woff2' })
  assert.equal(placeIn(page, '/lab/site/css/site.css', '../../secret.png').t, 'outside')
  assert.equal(placeIn(page, page, '/design.css').t, 'outside')
  assert.equal(placeIn(page, page, 'file:///etc/hosts').t, 'outside')
  assert.equal(placeIn(page, page, 'https://cdn.example.com/lib.js').t, 'remote')
  assert.equal(placeIn(page, page, '//cdn.example.com/lib.js').t, 'remote')
  for (const none of ['#top', 'data:image/png;base64,AA', 'blob:x', 'index.html', './']) assert.equal(placeIn(page, page, none).t, 'none', none)
  assert.equal(placeIn(page, page, '%E0%A4%A').t, 'missing')
  assert.equal(placeIn(page, page, '.secret/key.png').t, 'refused', 'nothing hidden is served')
  assert.equal(placeIn(page, '/lab/site/css/site.css', '../.cache/x.png').t, 'refused')
})
