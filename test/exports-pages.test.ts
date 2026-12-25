import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import { test } from 'node:test'
import type { Asset } from '../extensions/exports/assets.ts'
import { embedPage, FRAGMENTS, hashSource, moduleEntries, NO_MODULES, onlineOf, originOf, scriptSafe, type Listed, type ModuleGraph } from '../extensions/exports/embed.ts'
import { bundleModules } from '../extensions/exports/modules.ts'
import { bare, cssRefs, tagsOf, loadsIn, mapped, moduleRefs, pageRefs, placeIn, scanOf, type Load } from '../extensions/exports/pages.ts'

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
  assert.deepEqual(scanOf('/p/sub/x.md', 'url(a.png)', 'sub/x.md'), { refs: [], loads: [], imports: {} })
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

test("a module named bare resolves through the page's import map, never as a file beside it", () => {
  const { refs, imports } = pageRefs(`<script type="importmap">{"imports":{"three":"https://cdn.example.com/three.module.js","lib/":"./vendor/lib/"}}</script>
<script type="module">import * as THREE from 'three'\nimport { x } from 'lib/x.js'\nimport { y } from 'nowhere'\nimport { z } from './z.js'</script>`)
  assert.deepEqual(refs.map((r) => r.ref), ['three', 'lib/x.js', 'nowhere', './z.js'])
  assert.deepEqual(refs.map((r) => bare(r.ref)), [true, true, true, false])
  assert.equal(mapped('three', imports), 'https://cdn.example.com/three.module.js')
  assert.equal(mapped('lib/x.js', imports), './vendor/lib/x.js', 'the longest prefix ending in a slash')
  assert.equal(mapped('nowhere', imports), undefined)
  assert.equal(bare('https://cdn.example.com/a.js'), false)
  assert.equal(bare('/abs.js'), false)
})

test("a srcset keeps a data: candidate whole, a base href is named, and a script's lines count past comments and twins", () => {
  const { refs } = pageRefs('<img srcset="data:image/png;base64,AAAA 1x, b.png 2x"><img srcset="c.png 1x,d.png 2x">')
  assert.deepEqual(refs.map((r) => r.ref), ['data:image/png;base64,AAAA', 'b.png', 'c.png', 'd.png'])
  const html = '<base href="sub/">\n<!-- a\ncomment -->\n<script>fetch("a")</script>\n<script>fetch("a")</script>'
  assert.deepEqual(pageRefs(html).loads.map((l) => `${l.kind.slice(0, 13)}:${l.line}`), ['a <base href>:1', 'fetch:4', 'fetch:5'])
})

test('a page not named .html reaches none of the files beside it, as the shown read serves them', () => {
  const place = placeIn('/lab/site/old.htm', '/lab/site/old.htm', 'img/a.png')
  assert.equal(place.t, 'refused')
  assert.match((place as { why: string }).why, /ends in \.html/)
  assert.equal(placeIn('/lab/site/old.htm', '/lab/site/old.htm', 'https://cdn.example.com/x.js').t, 'remote')
})

test('only a script\'s imports are modules: a stylesheet\'s @import is a file beside it, never a bare name', () => {
  const css = scanOf('/p/css/site.css', '@import "theme.css"; @import url(fonts.css)', 'css/site.css').refs
  assert.deepEqual(css.map((r) => [r.ref, r.module === true]), [['theme.css', false], ['fonts.css', false]])
  assert.deepEqual(placeIn('/p/index.html', '/p/css/site.css', 'theme.css'), { t: 'file', file: '/p/css/theme.css', below: 'css/theme.css' })
  const page = pageRefs('<style>@import "local.css";</style><script type="module">import "three"</script>').refs
  assert.deepEqual(page.map((r) => [r.ref, r.module === true]), [['local.css', false], ['three', true]])
})

const bytes = (text: string) => new TextEncoder().encode(text)
const carriedOf = (carried: [string, string, string][]) => new Map(carried.map(([below, type, body]) => [below, { type, bytes: bytes(body) }]))
const embedOf = (text: string, files: Asset[], carried: [string, string, string][], loads: Load[] = [], modules: ModuleGraph = NO_MODULES) => embedPage({
  target: '/lab/site/index.html', text, files, loads, carried: carriedOf(carried),
  tower: new Map([['/design.css', ':root { --ink: #111; }']]), modules,
})
/** A page as embedded, without the fragment script every embedded page opens with, which its own test covers. */
const embedded = (...args: Parameters<typeof embedOf>) => {
  const page = embedOf(...args)
  const own = `<script>${FRAGMENTS}</script>`
  assert.equal(page.html.split(own).length, 2, 'the fragment script, once')
  return { ...page, html: page.html.replace(own, ''), scripts: page.scripts.filter((h) => h !== hashSource(FRAGMENTS)) }
}

test('every embedded page opens with the fragment script, before anything of its own, and names it among its scripts', () => {
  const own = `<script>${FRAGMENTS}</script>`
  const csp = '<meta http-equiv="Content-Security-Policy" content="script-src \'none\'">'
  const places: [string, string][] = [
    [`<!doctype html><html lang="en"><head data-x>${csp}<title>t</title></head><body></body></html>`, `<!doctype html><html lang="en"><head data-x>${own}${csp}`],
    [`<html><body><p>x</p></body></html>`, `<html>${own}<body>`],
    [`<!doctype html>${csp}<p>x</p>`, `<!doctype html>${own}${csp}`],
    ['<p>x</p>', `${own}<p>x</p>`],
  ]
  for (const [text, start] of places) {
    const page = embedOf(text, [], [])
    assert.ok(page.html.startsWith(start), text)
    assert.ok(page.scripts.includes(hashSource(FRAGMENTS)), text)
  }
})

test('an embedded page has what it was given inlined where it names it, and every other reference as written', () => {
  const page = embedded(`<!doctype html><html><head><link rel="stylesheet" href="css/site.css"><link rel="stylesheet" href="/design.css?v=2">
<script src="js/app.js"></script></head><body><img src="img/a.png" srcset="img/a.png 1x, img/b.png 2x"><img src="https://cdn.example/x.png">
<a href="next.html">next</a><iframe src="inner.html"></iframe></body></html>`, [
    { ref: 'css/site.css', state: 'available' }, { ref: 'css/bg.png', state: 'available' }, { ref: '/design.css?v=2', state: 'outside' },
    { ref: 'js/app.js', state: 'available' }, { ref: 'img/a.png', state: 'available' }, { ref: 'img/b.png', state: 'available' },
    { ref: 'https://cdn.example/x.png', state: 'remote' }, { ref: 'inner.html', state: 'available' },
  ], [
    ['css/site.css', 'text/css', 'body { background: url(bg.png) } </style>'], ['css/bg.png', 'image/png', 'PNG'], ['js/app.js', 'text/javascript', 'const s = "</script>"'],
    ['img/a.png', 'image/png', 'A'], ['inner.html', 'text/html', '<p>inner</p>'],
  ])
  assert.match(page.html, /<style>body \{ background: url\("data:image\/png;base64,UE5H"\) \} <\\\/style><\/style>/, 'a stylesheet inlined, its url() too, its end tag escaped')
  assert.match(page.html, /<style>:root \{ --ink: #111; \}<\/style>/, 'the tower\'s design stylesheet carried')
  assert.match(page.html, /<script>const s = "<\\\/script>"<\/script>/, 'a classic script inlined, its end tag escaped')
  assert.match(page.html, /<img src="data:image\/png;base64,QQ==" srcset="data:image\/png;base64,QQ== 1x, img\/b.png 2x">/, 'a file not carried keeps its reference')
  assert.match(page.html, /<a href="next.html">next<\/a><iframe src="inner.html">/, 'a link and a frame stay as written')
  assert.deepEqual(page.lost, [
    'img/b.png: left out of this export', 'https://cdn.example/x.png: loads nothing in this file',
    'inner.html: carried, but an HTML export inlines only the images, fonts, media, stylesheets and scripts a page names, and the modules they import',
  ])
  assert.doesNotMatch(page.html, /role="note"|exported without/, 'nothing written into the page about it')
})

test('an embedded page names exactly the scripts and handlers it runs, and a deferred script still runs after parsing', () => {
  const page = embedded(`<html><head><script src="late.js" defer></script><script type="importmap">{"imports":{}}</script>
<script type="application/json">{"data":1}</script></head><body onload="go(&quot;a&#39;&#x21;&quot;)"><p>text</p>
<script>
  inline()\r\n</script></body></html>`, [{ ref: 'late.js', state: 'available' }], [['late.js', 'text/javascript', 'late()']], [{ kind: 'fetch', file: 'page', line: 3 }])
  assert.match(page.html, /<script>\n {2}inline\(\)\n<\/script><script>late\(\)<\/script><\/body>/, 'moved to the end of the body, line ends as the parser reads them')
  assert.match(page.html, /<head><script type="importmap">/, 'gone from where it stood')
  assert.deepEqual(page.scripts.toSorted(), [hashSource('{"imports":{}}'), hashSource('\n  inline()\n'), hashSource('late()')].toSorted(), 'no data block')
  assert.deepEqual(page.handlers, [hashSource('go("a\'!")')], 'a handler as the browser decodes it')
  assert.deepEqual(page.lost, [])
  assert.deepEqual(page.loads, ['fetch in the page, line 3'])
})

test('a page keeps its text as written, whatever it loses', () => {
  assert.equal(embedded('<p>hi</p>', [], []).html, '<p>hi</p>')
  const page = embedded('<!doctype html><head><title>t</title></head><p>hi</p>', [{ ref: 'x.png', state: 'missing' }], [])
  assert.equal(page.html, '<!doctype html><head><title>t</title></head><p>hi</p>')
  assert.deepEqual(page.lost, ['x.png: missing'])
})

test('a deferred script finds the end tag the parser reads, never one in a script or a comment', () => {
  const page = embedded('<html><head><script>const h = "</head>"</script></head><body><script>const t = "</body>"; go()</script><!-- </body> --><p>x</p><script src="late.js" defer></script></body></html>',
    [{ ref: 'late.js', state: 'available' }, { ref: 'gone.png', state: 'missing' }], [['late.js', 'text/javascript', 'late()']])
  assert.match(page.html, /<script>const t = "<\/body>"; go\(\)<\/script><!-- <\/body> --><p>x<\/p><script>late\(\)<\/script><\/body><\/html>$/)
})

test('a comment opener inside a script is the script\'s, so every script after it is still named', () => {
  const page = embedded('<script>if (x <!-- y) {}</script><p>mid</p><!-- c --><script>two()</script>', [], [])
  assert.deepEqual(page.scripts.toSorted(), [hashSource('if (x <!-- y) {}'), hashSource('two()')].toSorted())
})

test('an imported sheet keeps its layer, supports and media conditions', () => {
  const page = embedded('<link rel="stylesheet" href="s.css">', [{ ref: 's.css', state: 'available' }, { ref: 't.css', state: 'available' }, { ref: 'u.css', state: 'available' }], [
    ['s.css', 'text/css', '@import "t.css" layer(base);\n@import url(u.css) layer supports(display: grid) screen;'], ['t.css', 'text/css', 'p{color:red}'], ['u.css', 'text/css', 'q{}'],
  ])
  assert.match(page.html, /@layer base \{\np\{color:red\}\n\}/)
  assert.match(page.html, /@layer \{\n@supports \(display: grid\) \{\n@media screen \{\nq\{\}\n\}\n\}\n\}/)
})

test('a hint to connect ahead is dropped and named, and a handler the export can\'t read is named', () => {
  const page = embedded('<link rel="preconnect" href="https://fonts.example"><link rel="dns-prefetch" href="//cdn.example"><link rel="prerender" href="http://next.example/"><button onclick="say(\'a&hellip;\')">x</button>', [], [])
  assert.doesNotMatch(page.html, /<link/)
  assert.deepEqual(page.lost, [])
  assert.deepEqual(page.notes, [
    'https://fonts.example: a hint to connect ahead, dropped, since it would reach its host',
    '//cdn.example: a hint to connect ahead, dropped, since it would reach its host',
    'http://next.example/: a hint to connect ahead, dropped, since it would reach its host',
    'the handler of <button onclick>: holds a character reference the export can\'t read, so it may not run',
  ])
  assert.deepEqual(loadsIn('l.rel = "preconnect"', 'page').map((l) => l.kind), ['a preconnect, dns-prefetch or prerender hint'])
})

test('a reference carries the directive its load is held to, a frame none', () => {
  const { refs } = pageRefs(`<link rel="stylesheet" href="a.css"><link rel="modulepreload" href="m.js"><link rel="preload" as="font" href="f.woff2">
<script src="s.js"></script><img src="i.png" srcset="i2.png 2x"><video poster="p.jpg" src="v.mp4"></video><iframe src="f.html"></iframe>
<style>@import "b.css"; @font-face { src: url(g.woff2) } body { background: url(bg.png) }</style><script type="module">import 'three'</script>`)
  assert.deepEqual(refs.map((r) => [r.ref, r.directive]), [
    ['a.css', 'style-src'], ['m.js', 'script-src'], ['f.woff2', 'font-src'], ['s.js', 'script-src'], ['i.png', 'img-src'], ['i2.png', 'img-src'],
    ['p.jpg', 'img-src'], ['v.mp4', 'media-src'], ['f.html', undefined], ['b.css', 'style-src'], ['g.woff2', 'font-src'], ['bg.png', 'img-src'], ['three', 'script-src'],
  ])
})

test('an embedded page loads online only an https address a directive holds, by its exact origin', () => {
  const remote = (ref: string, directive?: 'script-src' | 'img-src') => ({ ref, state: 'remote' as const, from: ['page'], ...(directive && { directive }) })
  const fromPage = (from: string) => from === 'page'
  assert.deepEqual(onlineOf(remote('https://cdn.example:8443/lib/x.js?v=1', 'script-src'), fromPage), { ref: 'https://cdn.example:8443/lib/x.js?v=1', origin: 'https://cdn.example:8443', directive: 'script-src' })
  for (const a of [remote('http://cdn.example/x.js', 'script-src'), remote('https://cdn.example/frame.html'), remote('//cdn.example/x.js', 'script-src'), { ref: 'x.js', state: 'missing' as const }])
    assert.equal(onlineOf(a, fromPage), undefined, a.ref)
  const page = embedded('<body><img src="https://img.example/a.png"><script src="http://cdn.example/x.js"></script></body>',
    [remote('https://img.example/a.png', 'img-src'), remote('http://cdn.example/x.js', 'script-src')], [])
  assert.deepEqual(page.online, [{ ref: 'https://img.example/a.png', origin: 'https://img.example', directive: 'img-src' }])
  assert.deepEqual(page.lost, ['http://cdn.example/x.js: an http: address, which an export never loads'])
  assert.match(page.html, /<img src="https:\/\/img\.example\/a\.png">/, 'kept as written')
})

test('an origin enters the policy only from a plain public DNS name, built from the parsed address', () => {
  for (const [ref, origin] of [['https://CDN.Example/x.js', 'https://cdn.example'], ['https://cdn.example:443/x', 'https://cdn.example'], ['https://bücher.example/x', 'https://xn--bcher-kva.example']])
    assert.deepEqual(originOf(ref), { origin }, ref)
  const why = (ref: string) => (originOf(ref) as { why: string }).why
  for (const ref of ['https://*/x.png', 'https://*.com/x.js', 'https://a;style-src/x.js', 'https://a"b.example/x.js', "https://a'b.example/x", 'https://a,b.example/x'])
    assert.equal(why(ref), 'an address the export can\'t name in its policy', ref)
  for (const ref of ['https://localhost/x', 'https://app.localhost/x', 'https://printer.local/x', 'https://intranet/x', 'https://127.0.0.1:4318/x', 'https://0x7f.1/x', 'https://192.168.1.10/x', 'https://[::1]/x'])
    assert.equal(why(ref), 'a local or IP address: not let into the export\'s policy', ref)
  assert.equal(why('https://user:pw@cdn.example/x'), 'an address with credentials: not let into the export\'s policy')
  const page = embedded('<img src="https://*/x.png"><img src="https://127.0.0.1/y.png">', [
    { ref: 'https://*/x.png', state: 'remote', directive: 'img-src', from: ['page'] }, { ref: 'https://127.0.0.1/y.png', state: 'remote', directive: 'img-src', from: ['page'] },
  ] as Listed[], [])
  assert.deepEqual(page.online, [])
  assert.deepEqual(page.lost, ['https://*/x.png: an address the export can\'t name in its policy', 'https://127.0.0.1/y.png: a local or IP address: not let into the export\'s policy'])
})

test('an origin enters the policy only from the page or a file the export inlined', () => {
  const files = [
    { ref: 's.css', state: 'available' }, { ref: 'https://fonts.example/css', state: 'remote', directive: 'style-src', from: ['s.css'] },
    { ref: 'https://img.example/a.png', state: 'remote', directive: 'img-src', from: ['main.js', 'page'] },
  ] as Listed[]
  const alone = embedded('<link rel="stylesheet" href="s.css"><img src="https://img.example/a.png">', files, [])
  assert.deepEqual(alone.online.map((o) => o.origin), ['https://img.example'], 'a stylesheet left out lets nothing in')
  assert.ok(alone.lost.includes('https://fonts.example/css: loads nothing in this file'))
  const carried = embedded('<link rel="stylesheet" href="s.css">', files, [['s.css', 'text/css', '@import url(https://fonts.example/css);']])
  assert.deepEqual(carried.online.map((o) => o.origin).toSorted(), ['https://fonts.example', 'https://img.example'])
})


const JS = 'text/javascript'
const GRAPH: [string, string, string][] = [
  ['js/main.js', JS, "import { a } from './a.js'\nimport { b } from '../lib/b.mjs'\nimport * as THREE from 'three'\nimport { store } from '../lib/store.js'\nstore.push(a + b + THREE.REVISION)"],
  ['js/a.js', JS, "import { c } from '../lib/c.js'\nexport const a = 'a' + c"],
  ['lib/b.mjs', JS, "export const b = '</script><!--b'"],
  ['lib/c.js', JS, "export const c = 'c'"],
  ['lib/store.js', JS, "globalThis.made = (globalThis.made ?? 0) + 1\nexport const store = []"],
  ['lib/unused.js', JS, 'export const unused = 1'],
  ['lib/out.js', JS, "import { up } from '../../up.js'\nimport { abs } from '/abs.js'\nexport const out = up + abs"],
  ['lib/broken.js', JS, 'export default ('],
  ['lib/glob.js', JS, 'export const load = (n) => import(`./dir/${n}.js`)'],
  ['lib/concat.js', JS, "export const load = (n) =>\n  require('./dir/' + n)"],
  ['lib/split.js', JS, '// a comment\nexport const load = (n) => import(/* chunk */ `./dir/${n}.js`)'],
  ['lib/told.js', JS, "/** Loads a locale: import(`./locale/${lang}.js`) */\nexport const told = 'import(`./x/${y}`)'"],
]
const PAGE = `<html><head><link rel="modulepreload" href="js/main.js"><script type="module" src="js/main.js" async></script></head><body>
<script type="module">import { store } from './lib/store.js'
store.push('inline')</script>
<script type="module">import { out } from './lib/out.js'</script>
<script type="module">import x from './lib/broken.js'</script>
<script type="module">console.log('alone')</script>
<script type="module" src="js/missing.js"></script>
<script type="module" src="https://cdn.example/extra.js" integrity="sha384-AAAA" crossorigin="anonymous"></script>
<script type="module">import { load } from './lib/glob.js'</script>
</body></html>`
const IMPORTS = { three: 'https://cdn.example/three.module.js' }
const graphOf = (html: string, carried = GRAPH) => bundleModules(moduleEntries(html), { target: '/lab/site/index.html', carried: carriedOf(carried), imports: IMPORTS })

test("a page's module scripts are bundled as one graph from the carried files alone, each that can't run left as written", async () => {
  const { bundle, left } = await graphOf(PAGE)
  assert.ok(bundle)
  assert.deepEqual(bundle.joined, [0, 1, 4], 'carried and inline scripts, in document order')
  assert.deepEqual(bundle.used.toSorted(), ['js/a.js', 'js/main.js', 'lib/b.mjs', 'lib/c.js', 'lib/store.js'])
  assert.equal(bundle.text.split('// carried:lib/store.js').length - 1, 1, 'a module two scripts import is held once')
  const order = ['// carried:js/main.js', '// page:1', '// page:4'].map((c) => bundle.text.indexOf(c))
  assert.deepEqual(order, order.toSorted((x, y) => x - y), 'the scripts run in document order')
  assert.match(bundle.text, /import \* as THREE from "three"/, 'a bare name the import map sends online stays as written')
  assert.ok(!bundle.text.includes('extra.js'), 'an online module script stays out of the graph')
  assert.deepEqual(left.get(2), { t: 'unresolved', reached: ['lib/out.js'], unresolved: [
    { spec: '../../up.js', importer: 'lib/out.js', key: '../../up.js' }, { spec: '/abs.js', importer: 'lib/out.js', key: '/abs.js' },
  ] })
  assert.deepEqual(left.get(3), { t: 'failed', why: 'Unexpected end of file (lib/broken.js, line 1)', reached: ['lib/broken.js'] })
  assert.deepEqual(left.get(7), { t: 'failed', why: 'an import of a computed name (lib/glob.js, line 1)', reached: ['lib/glob.js'] })
  assert.deepEqual([...left.keys()].toSorted(), [2, 3, 7], 'a script by src that is not carried, online or missing, is neither joined nor left: it stays as written')
})

test('an import of a computed relative name fails its script; any other computed name, a require, or the pattern in a comment, stays as written', async () => {
  for (const [html, file, line] of [['glob', 'lib/glob.js', 1], ['split', 'lib/split.js', 2]] as const) {
    const { bundle, left } = await graphOf(`<script type="module">import './lib/${html}.js'</script>`)
    assert.equal(bundle, undefined)
    assert.deepEqual(left.get(0), { t: 'failed', why: `an import of a computed name (${file}, line ${line})`, reached: [file] })
  }
  const runtime = ['`https://cdn.example/${n}.js`', "'/abs/' + n", '`${base}/x.js`', 'n']
  const kept = await graphOf('<script type="module">import \'./lib/c.js\'\nimport { load } from \'./lib/concat.js\'\n'
    + `globalThis.later = [load, ${runtime.map((r) => `() => import(${r})`).join(', ')}]` + '</script>')
  assert.equal(kept.left.size, 0, 'a computed name that is not relative stays an import() that runs as written')
  for (const r of runtime) assert.ok(kept.bundle!.text.includes(`((name) => name)(${r.replace(/'/g, '"')}))`), r)
  assert.match(kept.bundle!.text, /\(0, globalThis\.require\)\("\.\/dir\/" \+ \w+\)/, 'a require is the global it is in a browser')
  const told = await graphOf('<script type="module">import { told } from \'./lib/told.js\'\nglobalThis.told = told</script>')
  assert.deepEqual([told.left.size, told.bundle?.used], [0, ['lib/told.js']], 'the pattern in a comment or a string is only text')
})

/**
 * `bundleGraph` run by a node started in `cwd`, as the tower is started in some folder: esbuild searches the folder its
 * process started in, which a later `process.chdir` doesn't move. Each file is carried by its name.
 */
const graphStartedIn = (cwd: string, files: Record<string, string>, src: string) => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `
import { bundleGraph } from ${JSON.stringify(new URL('../src/page-modules.ts', import.meta.url).href)}
const files = ${JSON.stringify(files)}
const place = (ref) => Object.hasOwn(files, ref.slice(2)) ? { t: 'file', file: ref.slice(2) } : { t: 'refused', reason: ref }
const { bundle, left } = await bundleGraph([{ t: 'src', src: ${JSON.stringify(src)} }], {}, { place, read: (f) => files[f], name: (f) => f })
console.log(JSON.stringify({ bundle: bundle?.text, left: [...left] }))
`], { cwd, encoding: 'utf8', timeout: 15_000 })) as unknown

test('a module graph reads nothing from disk on its own, an import of a pattern that climbs or that esbuild folds included', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'modules-'))
  try {
    mkdirSync(path.join(dir, 'dir'))
    for (const f of ['dir/secret.js', 'secret.js']) writeFileSync(path.join(dir, f), "export default 'DISK SECRET'")
    writeFileSync(path.join(dir, 'settings.json'), '{ // a comment esbuild would fail on\n}')
    const relative = {
      'glob.js': 'export const load = (n) => import(`./dir/${n}.js`)',
      'any.js': 'export const load = (n) => import(`./${n}`)',
      'parent.js': 'export const load = (n) => import(`../${n}`)',
      'climb.js': `export const load = (n) => import(\`../../..${dir}/dir/\${n}.js\`)`,
      'concat.js': "export const load = (n) => import(('./dir/') + n)",
    }
    for (const file of Object.keys(relative)) {
      assert.deepEqual(graphStartedIn(dir, relative, `./${file}`),
        { left: [[0, { t: 'failed', why: 'an import of a computed name', where: { file, line: 1 }, reached: [file] }]] }, file)
    }
    const kept = {
      'folded.js': "globalThis.a = (n) => import('' + './dir/' + n)",
      'filled.js': "globalThis.b = (n) => import(`${''}../dir/${n}.js`)",
      'required.js': "globalThis.c = (n) => require('./dir/' + n)",
    }
    for (const file of Object.keys(kept)) {
      const { bundle, left } = graphStartedIn(dir, kept, `./${file}`) as { bundle: string; left: unknown[] }
      assert.deepEqual(left, [], file)
      assert.ok(!bundle.includes('DISK SECRET') && !bundle.includes('__glob'), `${file}: runs as written, nothing from disk`)
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("an embedded page runs its module graph in place of its first module script, and names each script left as written and why", async () => {
  const modules = await graphOf(PAGE)
  const files: Listed[] = [
    ...GRAPH.map(([ref]): Listed => ({ ref, state: 'available' })), { ref: '../../up.js', state: 'outside' }, { ref: '/abs.js', state: 'outside' },
    { ref: 'js/missing.js', state: 'missing' },
    { ref: 'https://cdn.example/three.module.js', state: 'remote', directive: 'script-src', from: ['js/main.js'] },
    { ref: 'https://cdn.example/extra.js', state: 'remote', directive: 'script-src', from: ['page'] },
  ]
  const page = embedded(PAGE, files, GRAPH, [], modules)
  const { scripts } = tagsOf(page.html)
  const run = scripts.filter((s) => s.attrs.get('type') === 'module')
  assert.equal(run[0].text.includes('// carried:js/main.js'), true, 'the graph stands where the first module script stood')
  assert.doesNotMatch(page.html, /modulepreload|async|store\.push\('inline'\)<\/script>|console\.log\('alone'\)/, 'the joined scripts and the preload are gone')
  assert.deepEqual(run.slice(1).map((s) => s.attrs.get('src') ?? s.text), [
    "import { out } from './lib/out.js'", "import x from './lib/broken.js'", 'js/missing.js', 'https://cdn.example/extra.js', "import { load } from './lib/glob.js'",
  ], 'each script the graph does not hold stays as written')
  assert.match(page.html, /<script type="module" src="https:\/\/cdn\.example\/extra\.js" integrity="sha384-AAAA" crossorigin="anonymous"><\/script>/, 'an online module script keeps its integrity')
  assert.match(run[0].text, /<\\\/script>\\x3C!--b/, 'the bundle cannot end its script early')
  assert.deepEqual(page.scripts.toSorted(), run.filter((s) => !s.attrs.has('src')).map((s) => hashSource(s.text)).toSorted())
  assert.deepEqual(page.online.map((o) => o.origin), ['https://cdn.example', 'https://cdn.example'])
  assert.deepEqual(page.lost, [
    'lib/unused.js: carried, but an HTML export inlines only the images, fonts, media, stylesheets and scripts a page names, and the modules they import',
    'lib/concat.js: carried, but an HTML export inlines only the images, fonts, media, stylesheets and scripts a page names, and the modules they import',
    'lib/split.js: carried, but an HTML export inlines only the images, fonts, media, stylesheets and scripts a page names, and the modules they import',
    'lib/told.js: carried, but an HTML export inlines only the images, fonts, media, stylesheets and scripts a page names, and the modules they import',
    '../../up.js: outside the page’s folder', '/abs.js: a path from the tower’s root: not carried', 'js/missing.js: missing',
    "the inline module at line 4: left as written, since it imports what this export doesn't hold; it runs only as far as its imports load",
    "the inline module at line 5: left as written, since the export couldn't bundle it (Unexpected end of file (lib/broken.js, line 1)); it runs only as far as its imports load",
    "the inline module at line 9: left as written, since the export couldn't bundle it (an import of a computed name (lib/glob.js, line 1)); it runs only as far as its imports load",
  ], 'a file only a script left out reaches is covered by that script\'s line')
})

test('script-safe text still parses, a comment opener in a u or v regex included, and means what it did', () => {
  const js = 'globalThis.out = ["</script><!--", /<!--/u.test("x<!--"), /<\\/script>/v.test("</script>"), `<!--`, /<!--[a]/v.test("<!--a")]'
  const safe = scriptSafe(js)
  assert.doesNotMatch(safe, /<\/script|<!--/i)
  const context: { out?: unknown } = {}
  new vm.Script(safe).runInNewContext(context)
  const plain: { out?: unknown } = {}
  new vm.Script(js).runInNewContext(plain)
  assert.equal(JSON.stringify(context.out), JSON.stringify(plain.out))
})
