import assert from 'node:assert/strict'
import { test } from 'node:test'
import { contentsShown, documentHtml, markdownHtml, markdownMentions, readmeHtml, readmeRefs, safeHref, sectionsOf, subsectionsOf } from '../src/shared/markdown.ts'

/** What an answer may carry to the page: the payloads of the brief's audit, and the ways around a scheme check. */
const PAYLOADS = [
  '<script>alert(1)</script>',
  '<img src="x" onerror="alert(1)">',
  '<img src="https://example.com/track.png?leak=1">',
  '<a href="javascript:parent.document.title=\'PWNED\'">raw anchor</a>',
  '<meta http-equiv="refresh" content="3;url=https://example.com">',
  '<style>body{background:red !important}</style>',
  '<iframe src="https://example.com"></iframe>',
  '<svg onload="alert(1)"></svg>',
  '<details open ontoggle="alert(1)"><summary>x</summary></details>',
  '[click me js](javascript:alert(document.domain))',
  '[js entity](&#106;avascript:alert(1))',
  '[js colon entity](javascript&#58;alert(1))',
  '[js spaced]( javascript:alert(1))',
  '[js angle](<javascript:alert(1)>)',
  '[js case](JaVaScRiPt:alert(1))',
  '[js tab](java\tscript:alert(1))',
  '[data](data:text/html,<script>alert(1)</script>)',
  '[vb](vbscript:msgbox(1))',
  '<javascript:alert(1)>',
  '![remote](https://example.com/track.png?leak=1)',
  '![protocol relative](//example.com/track.png)',
  '![data](data:image/svg+xml,<svg onload=alert(1)>)',
  '![js](javascript:alert(1))',
  '[![nested](https://example.com/x.png)](javascript:alert(1))',
  '[title](https://example.com "a\\" onmouseover=\\"alert(1)")',
  '| a | <img src=x onerror=alert(1)> |\n|---|---|\n| <style>x</style> | [y](javascript:alert(1)) |',
  '- [ ] task <b onclick="alert(1)">bold</b>',
  '```html\n<script>alert(1)</script>\n```',
  '`<img src=x onerror=alert(1)>`',
  // After one of these tags marked calls the text that follows escaped already, in later blocks too, and a tag it doesn't read as one is that text.
  ...['code', 'kbd', 'pre', 'script'].map((tag) => `see <${tag}><img/src="x"/onerror="alert(1)">`),
  'open <code> here\n\nlater <img/src="x"/onerror="alert(1)">\n\n- item <img/src="x"/onerror="alert(1)">\n\n| a |\n|---|\n| <img/src="x"/onerror="alert(1)"> |',
]

const TAGS = new Set(['p', 'a', 'img', 'em', 'strong', 'del', 'code', 'pre', 'ul', 'ol', 'li', 'input', 'blockquote', 'hr', 'br',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'div', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'figure', 'button', 'span'])
const ATTRIBUTES = new Set(['href', 'src', 'alt', 'title', 'class', 'align', 'start', 'type', 'checked', 'disabled', 'target', 'rel', 'data-copy-code', 'aria-label'])

/** An attribute's value as a browser reads it. */
const unescaped = (value: string) =>
  value.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot);/gi, (_, ref: string) =>
    ref[0] === '#' ? String.fromCodePoint(Number(ref[1].toLowerCase() === 'x' ? `0${ref.slice(1)}` : ref.slice(1)))
      : ({ amp: '&', lt: '<', gt: '>', quot: '"' })[ref.toLowerCase()]!)

/** Each tag of `html` with its attributes as a browser reads them: text holds no `<` of its own once escaped. */
const tagsOf = (html: string) =>
  [...html.matchAll(/<\/?([a-zA-Z][\w-]*)((?:\s+[^\s=>]+(?:="[^"]*")?)*)\s*\/?>/g)].map(([, name, rest]) => ({
    name: name.toLowerCase(),
    attributes: [...rest.matchAll(/([^\s=]+)(?:="([^"]*)")?/g)].map(([, key, value]) => ({ key: key.toLowerCase(), value: unescaped(value ?? '') })),
  }))

const TOWER = 'http://127.0.0.1:4317/r/page/'

test('markdownHtml: every payload comes out as markdown tags alone, links to the web or the tower, images from the tower', () => {
  for (const payload of PAYLOADS) {
    const html = markdownHtml(payload)
    assert.equal(html.split('<').length - 1, tagsOf(html).length, `${payload}\n→ ${html}\na < that opens no tag the scan reads`)
    for (const { name, attributes } of tagsOf(html)) {
      assert.ok(TAGS.has(name), `${payload}\n→ ${html}\n<${name}> is not a markdown tag`)
      for (const { key, value } of attributes) {
        assert.ok(ATTRIBUTES.has(key), `${payload}\n→ ${html}\n${key} is not a markdown attribute`)
        if (key === 'href') assert.match(new URL(value, TOWER).protocol, /^(https?|mailto):$/, `${payload}\n→ ${html}`)
        if (key === 'target') assert.equal(value, '_blank', `${payload}\n→ ${html}`)
        if (key === 'src') assert.equal(new URL(value, TOWER).origin, new URL(TOWER).origin, `${payload}\n→ ${html}`)
      }
    }
  }
})

test('markdownHtml: an entity written in the words is drawn as its character, after a raw tag too', () => {
  assert.equal(markdownHtml('a &copy; b & c'), '<p>a &copy; b &amp; c</p>\n')
  assert.equal(markdownHtml('<kbd>a &copy; b & c</kbd>'), '<p>&lt;kbd&gt;a &copy; b &amp; c&lt;/kbd&gt;</p>\n')
})

test('markdownMentions: words after a raw tag are escaped, the mention drawn as its caller says', () => {
  assert.equal(
    markdownMentions('<code> @user <img/src="x"/onerror="alert(1)">', (word) => `<b>${word}</b>`),
    '<p>&lt;code&gt; <b>user</b> &lt;img/src=&quot;x&quot;/onerror=&quot;alert(1)&quot;&gt;</p>\n',
  )
})

/** A README's own payloads beside the answer's: the raw HTML it may keep, used to carry what it may not. */
const README_PAYLOADS = [
  '<p align="center" style="position:fixed" onclick="alert(1)"><img src="docs/logo.png" width="120" onerror="alert(1)"></p>',
  '<p align="javascript:alert(1)">x</p>',
  '<img src="java&#115;cript:alert(1)"> <img src="data:image/svg+xml,<svg onload=alert(1)>">',
  '<a href="javascript:alert(1)" onmouseover="alert(1)">x</a> <a href="docs/usage.md">usage</a>',
  '<picture><source srcset="javascript:alert(1) 2x" media="(prefers-color-scheme: dark)"><img src="docs/logo.png"></picture>',
  '<details open ontoggle="alert(1)"><summary onclick="alert(1)">x</summary></details>',
  '<img src="docs/logo.png" width="100px;background:url(x)" height="50%">',
  '<kbd>Ctrl</kbd> H<sub>2</sub>O <b>bold</b> <!-- <script>alert(1)</script> -->',
  '<object data="x"></object><embed src="x"><form action="x"><input></form><base href="https://example.com/">',
]

test('readmeHtml: every payload comes out as its allowed tags alone, each address as the caller resolves it', () => {
  const refs = {
    image: (href: string) => (href.startsWith('docs/') ? { src: `/registries/readme-file/k/c/${href}` } : /^https:\/\//.test(href) ? { src: href } : undefined),
    link: (href: string) => (href.startsWith('docs/') ? `/registries/readme-file/k/c/${href}` : /^(https?|mailto):/.test(href) ? href : undefined),
  }
  const allowed = new Set([...TAGS, 'picture', 'source', 'b', 'i', 'kbd', 'sub', 'sup', 'details', 'summary'])
  for (const payload of [...PAYLOADS, ...README_PAYLOADS]) {
    const html = readmeHtml(payload, refs)
    assert.equal(html.split('<').length - 1, tagsOf(html).length, `${payload}\n→ ${html}\na < that opens no tag the scan reads`)
    for (const { name, attributes } of tagsOf(html)) {
      assert.ok(allowed.has(name), `${payload}\n→ ${html}\n<${name}> is not allowed`)
      for (const { key, value } of attributes) {
        assert.ok([...ATTRIBUTES, 'width', 'height', 'srcset', 'media', 'open', 'loading', 'decoding'].includes(key), `${payload}\n→ ${html}\n${key} is not allowed`)
        if (key === 'href') assert.match(new URL(value, TOWER).protocol, /^(https?|mailto):$/, `${payload}\n→ ${html}`)
        if (key === 'src' || key === 'srcset') assert.ok(value.startsWith('/registries/readme-file/') || value.startsWith('https://'), `${payload}\n→ ${html}`)
        if (key === 'width' || key === 'height') assert.match(value, /^\d+%?$/, `${payload}\n→ ${html}`)
        if (key === 'align') assert.match(value, /^(left|center|right)$/, `${payload}\n→ ${html}`)
      }
    }
  }
})

test('readmeHtml: a run of unclosed tags is read in linear time', () => {
  const refs = { image: () => undefined, link: () => undefined }
  for (const shape of ['<a b', '<a b="', "<a b='"]) {
    const started = performance.now()
    readmeHtml(`<div>\n${shape.repeat(16_000)}`, refs)
    assert.ok(performance.now() - started < 500, `${JSON.stringify(shape)} × 16,000 took ${Math.round(performance.now() - started)} ms`)
  }
})

test('readmeHtml: every tag it keeps open is closed at its end, and a closing tag that closes nothing is dropped', () => {
  const refs = { image: () => undefined, link: (href: string) => href }
  assert.match(readmeHtml('text <a href="https://ok.example">unclosed', refs), /<\/a>$/)
  assert.match(readmeHtml('<details><summary>x</summary>\n\nbody', refs), /<\/details>$/)
  assert.equal(readmeHtml('a </b> <b><i>x</b> y', refs), '<p>a  <b><i>x</i></b> y</p>\n')
})

test("readmeHtml: a README's layout stays, its files and web images go where the caller says", () => {
  const refs = { image: (href: string) => (href === 'gone.png' ? undefined : href.startsWith('http') ? { href } : { src: `/f/${href}` }), link: () => undefined }
  assert.match(readmeHtml('one\ntwo', refs), /one\s+two/)
  assert.match(readmeHtml('one  \ntwo\\\nthree', refs), /one<br>two<br>three/)
  const html = readmeHtml('<p align="center"><img src="logo.png" alt="Logo"></p>\n\nPress <kbd>K</kbd>. ![web](https://example.com/a.png) ![gone](gone.png)', refs)
  assert.match(html, /<p align="center"><img src="\/f\/logo.png" alt="Logo" loading="lazy" decoding="async"><\/p>/)
  assert.match(html, /<kbd>K<\/kbd>/)
  assert.match(html, /<a href="https:\/\/example.com\/a.png"[^>]*>web<\/a> gone/, 'a web image the caller keeps unloaded is a link, one it lacks its words')
  assert.deepEqual(readmeRefs('<img src="logo.png">\n\n![a](b.png) [c](d.md)'), { images: ['logo.png', 'b.png'], links: ['d.md'] })
})

test('markdownHtml: raw HTML shows as its text, a refused link as its words, a remote image as a link to it', () => {
  assert.equal(markdownHtml('<style>body{}</style>'), '<p>&lt;style&gt;body{}&lt;/style&gt;</p>\n')
  assert.equal(markdownHtml('say <b>hi</b>'), '<p>say &lt;b&gt;hi&lt;/b&gt;</p>\n')
  assert.equal(markdownHtml('[click](javascript:alert(1))'), '<p>click</p>\n')
  assert.equal(markdownHtml('![chart](https://example.com/c.png)'), '<p><a href="https://example.com/c.png" target="_blank" rel="noopener noreferrer">chart</a></p>\n')
  assert.equal(markdownHtml('![chart](shots/c.png)'), '<p><img src="shots/c.png" loading="lazy" decoding="async" alt="chart"></p>\n')
})

const namesOf = (html: string) => tagsOf(html).map(({ name }) => name)
/** The attributes of each `tag` that has any: a closing tag has none. */
const attributesOf = (html: string, tag: string) =>
  tagsOf(html).filter(({ name, attributes }) => name === tag && attributes.length > 0).map(({ attributes }) => Object.fromEntries(attributes.map(({ key, value }) => [key, value])))
/** What a reader sees of the code a fence holds. */
const codeOf = (html: string) => unescaped(html.match(/<pre><code>(.*)<\/code><\/pre>/s)![1].replace(/<[^>]+>/g, ''))

test('markdownHtml: markdown itself renders as before', () => {
  const html = markdownHtml('## Plan\n\n**bold** and `code` [docs](https://example.com) [kb](kb/dist/tower.html)')
  assert.deepEqual(namesOf(html), ['h2', 'h2', 'p', 'strong', 'strong', 'code', 'code', 'a', 'a', 'a', 'a', 'p'])
  assert.match(html, /<h2>Plan<\/h2>/)
  assert.deepEqual(attributesOf(html, 'a'), [{ href: 'https://example.com', target: '_blank', rel: 'noopener noreferrer' }, { href: 'kb/dist/tower.html', target: '_blank', rel: 'noopener noreferrer' }])
  const table = markdownHtml('| f | n |\n|---|--:|\n| a | 1 |')
  assert.deepEqual([...new Set(namesOf(table))], ['div', 'table', 'thead', 'tr', 'th', 'tbody', 'td'])
  assert.deepEqual(attributesOf(table, 'th'), [{ align: 'right' }])
  assert.deepEqual(attributesOf(table, 'td'), [{ align: 'right' }])
})

test('markdownHtml: a line break is kept, as in a comment on GitHub', () => {
  const html = markdownHtml('**bug** · correctness\nWhat goes wrong.')
  assert.deepEqual(namesOf(html), ['p', 'strong', 'strong', 'br', 'p'])
  assert.match(html, /<br\s*\/?>/)
})

test('markdownHtml: a fence is a figure with its syntax marked and a button to copy it', () => {
  const marked = markdownHtml('```typescript\nconst a = 1\n```')
  assert.deepEqual(namesOf(marked).slice(0, 4), ['figure', 'button', 'button', 'pre'])
  assert.deepEqual(attributesOf(marked, 'figure'), [{ class: 'code' }])
  assert.deepEqual(attributesOf(marked, 'button').map((b) => b['data-copy-code']), [''])
  assert.equal(codeOf(marked), 'const a = 1')
  assert.ok(attributesOf(marked, 'span').length > 0 && attributesOf(marked, 'span').every((s) => s.class.startsWith('hljs-')), 'its syntax is marked in spans')
  const plain = markdownHtml('```\n<b>\n```')
  assert.equal(codeOf(plain), '<b>')
  assert.ok(!namesOf(plain).includes('b'), 'markup in a fence is its text')
})

test('documentHtml: raw HTML stays as written for a frame without scripts, markdown links never leave the web, relative images read beside the file', () => {
  const html = documentHtml('<details><summary>more</summary>kept</details>\n\n[js](javascript:alert(1)) [web](https://example.com) ![a](img/a.png) ![r](https://example.com/r.png)', '/shown/s1/tmp/notes/a.md')
  assert.match(html, /<details><summary>more<\/summary>kept<\/details>/)
  assert.equal(documentHtml('<a href="javascript:alert(1)">raw</a>', '/a.md'), '<p><a href="javascript:alert(1)">raw</a></p>\n', 'the frame contains raw HTML, not documentHtml')
  assert.match(html, /<p>js <a href="https:\/\/example.com">web<\/a> <img src="\/shown\/s1\/tmp\/notes\/img\/a.png" loading="lazy" decoding="async" alt="a"> <img src="https:\/\/example.com\/r.png" loading="lazy" decoding="async" alt="r"><\/p>/)
})

test('safeHref: http(s), mailto and relative paths only', () => {
  for (const href of ['https://example.com', 'http://127.0.0.1:4317/', 'mailto:a@b.c', 'notes/a.md', '../a.md', '/r/page/', '#top', '?q=1'])
    assert.equal(safeHref(href), true, href)
  for (const href of ['javascript:alert(1)', ' JavaScript:alert(1)', 'java\nscript:alert(1)', 'data:text/html,x', 'vbscript:x', 'file:///etc/passwd', 'blob:http://x/1', 'http://['])
    assert.equal(safeHref(href), false, href)
})

test('contentsShown: a document of two top-level sections still has contents for the headings under them', () => {
  const twoTitles = '# Title\n\n## A\n\n## B\n\n# Round 2\n\n## C\n'
  assert.deepEqual(contentsShown(twoTitles).map((e) => e.label), ['Title', 'A', 'B', 'Round 2', 'C'])
  assert.deepEqual(contentsShown('# One\n\ntext\n\n# Two\n\ntext\n'), [], 'two entries are not worth a contents')
})

test('subsectionsOf: each heading below the split level runs to the next at its level or shallower, sections untouched', () => {
  const text = '# Title\n\nOpening.\n\n## A\n\nUnder A.\n\n### A1\n\nOne.\n\n#### A1a\n\nDeep.\n\n### A2\n\nTwo.\n\n## B\n\n### B1\n\nLast.\n'
  assert.deepEqual(sectionsOf(text).map((s) => [s.n, s.heading ?? s.title]), [[0, 'Title'], [1, 'A'], [2, 'B']])
  assert.deepEqual(
    subsectionsOf(text).map(({ heading, depth, section, from, to }) => [heading, depth, section, from, to]),
    [
      ['A1', 3, 1, 9, 15],
      ['A1a', 4, 1, 13, 15],
      ['A2', 3, 1, 17, 19],
      ['B1', 3, 2, 23, 25],
    ],
  )
  assert.equal(subsectionsOf(text)[0].body, '### A1\n\nOne.\n\n#### A1a\n\nDeep.\n\n')
  assert.deepEqual(subsectionsOf('# One\n\n## a\n\n### b\n'), [], 'a document with no level repeated is one section, with none')
  assert.deepEqual(
    subsectionsOf('### Intro\n\nx\n\n#### Aside\n\nw\n\n## A\n\ny\n\n## B\n\nz\n').map((s) => s.heading),
    ['Aside'],
    "the heading section 0 opens with titles it, and is no sub-section of it",
  )
})
