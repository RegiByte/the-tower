import { clockOf } from '../extensions/exports/clock.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { drawnRefs, EMBED_TOTAL_LIMIT, overTotal, placeOf, realInside, sniffed } from '../extensions/exports/assets.ts'
import { documentOf, handleOf, shownIn } from '../extensions/exports/files.ts'
import type { history } from '../extensions/exports/history.ts'
import { creditHtml, creditMarkdown, webUrlOf } from '../extensions/exports/credit.ts'
import { html, policyOf, reportHtml, safeToken, TOKEN_NAMES } from '../extensions/exports/html.ts'
import { markdown } from '../extensions/exports/markdown.ts'
import type { Embedding, LeftBehind } from '../extensions/exports/embed.ts'

type History = ReturnType<typeof history>

test('a token value is inlined only as a plain colour, font list or length', () => {
  for (const ok of ['#1d2629', 'rgb(0 0 0 / 50%)', 'oklch(0.7 0.1 200)', 'color-mix(in oklab, red 40%, blue)', "'Inter', system-ui, sans-serif", '12px', '.5rem', 'transparent', "'Noto Sans JP', 'ヒラギノ角ゴ', 'Café Sans', sans-serif"])
    assert.ok(safeToken(ok), ok)
  for (const bad of ['url(https://x.test/a.png)', 'red; background: url(x)', '@import "x"', 'red } body { color: red', '\\75 rl(x)', 'expression(alert(1))', '0 1px 0 #0000000d', "'Café\\'s', serif", "'ヒラギノ'; color: red", "'a\"b'"])
    assert.ok(!safeToken(bad), bad)
  assert.ok(TOKEN_NAMES.has('ink') && TOKEN_NAMES.has('panel-2') && TOKEN_NAMES.has('ui'))
  assert.ok(!TOKEN_NAMES.has('shadow'), 'a shadow is no colour')
})

test('a report reaches only the images the shown read serves beside or below it', () => {
  const report = '/lab/reports/audit.md'
  assert.deepEqual(placeOf(report, './diff.png'), { t: 'file', file: '/lab/reports/diff.png' })
  assert.deepEqual(placeOf(report, 'img/a%20b.png?v=2'), { t: 'file', file: '/lab/reports/img/a b.png' })
  assert.deepEqual(placeOf(report, 'https://x.test/a.png'), { t: 'remote' })
  for (const ref of ['../secret.png', '/abs/a.png', '.hidden/a.png', 'notes.txt', 'img/../../a.png'])
    assert.deepEqual(placeOf(report, ref), { t: 'outside' }, ref)
  assert.deepEqual(placeOf(report, '%E0%A4%A.png'), { t: 'missing' })
  assert.deepEqual(placeOf(report, 'logo.svg'), { t: 'refused' }, 'svg can hold script')
  assert.deepEqual(placeOf('/lab/reports/audit.markdown', './diff.png'), { t: 'outside' }, 'the shown read serves images beside .md only')
})

const REPORT = '/lab/reports/audit.md'
const TEXT = '# Audit\n\n![diff](./diff.png) and ![gone](./gone.png)\n\n```md\n![in code](./diff.png)\n```\n'

const selected = [{
  n: 2, session: 's1', conversation: 'c1',
  turn: {
    startedAt: 1000, answeredAt: 2000, prompt: 'Audit <b>it</b>', answer: 'Done.',
    steps: [{ t: 'shown', kind: 'file', target: REPORT, title: 'Escaping audit', at: 1500 }],
  },
}] as unknown as History

const exported = (inlined: ReadonlyMap<string, ReadonlyMap<string, string>>, include = ['prompts', 'answers'], lead: string[] = []) => {
  const [shown] = shownIn(selected, new Map([[REPORT, 'audit.md']]), new Map([[REPORT, 1500]]))
  const document = documentOf(shown, { modifiedAt: 1400, size: TEXT.length, text: TEXT })
  return html({
    origins: new Map(), full: false, title: 'JANK-22 · Tower session', sections: [{ mail: { lines: [], threads: new Map() }, callsign: 'JANK-22', selected, include: new Set(include) }], chosen: [{ document, text: TEXT }], images: new Map(),
    assets: { [document.handle]: [{ ref: './diff.png', state: 'available', size: 4 }, { ref: './gone.png', state: 'missing' }] },
    inlined, pages: new Map(), left: {}, markdown: '# md\n', markdownName: 'JANK-22-s1.md', user: 'Ada', zone: 'America/Sao_Paulo', locale: 'en-US', scheme: 'light', tokens: {}, lead,
  })
}

test('a remote is credited by its web address, never its credentials, and a remote with none by no link', () => {
  for (const remote of ['git@github.com:owner/tower.git', 'ssh://git@github.com/owner/tower.git', 'https://github.com/owner/tower', 'https://user:token@github.com/owner/tower.git/'])
    assert.equal(webUrlOf(remote), 'https://github.com/owner/tower', remote)
  for (const remote of ['/lab/tower', '../tower', 'file:///lab/tower', 'git@alias:owner/tower.git', 'git@github.com-work:owner/tower.git', 'https://github.com/'])
    assert.equal(webUrlOf(remote), undefined, remote)
})

test('both exports open with the same attribution under their title, in the sender\'s clock', () => {
  const credit = { release: 'v2.59.0', user: 'Ada <b>', at: Date.UTC(2026, 11, 18, 15, 16), url: 'https://github.com/owner/tower' }
  const line = creditMarkdown(credit, 'en-US', 'America/Sao_Paulo')
  assert.equal(line, '*Exported from the tower v2.59.0 by Ada \\<b\\> · Dec 18, 2026, 12:16 PM GMT-3 · [github.com/owner/tower](https://github.com/owner/tower)*')
  assert.equal(creditMarkdown({ at: credit.at }, 'en-US', 'UTC'), '*Exported from the tower · Dec 18, 2026, 3:16 PM UTC*', 'no release, user or address: each left out')
  assert.ok(markdown([{ callsign: 'JANK-22', selected: selected, include: new Set(['prompts']), mail: { lines: [], threads: new Map() } }], 'JANK-22 · Tower session', 'Ada', [], [line], clockOf('en-US', 'UTC')).startsWith('# JANK-22 · Tower session\n\n' + line + '\n\nTurn 2'))
  const page = exported(new Map(), ['prompts', 'answers', 'timing'], [creditHtml(credit, 'en-US', 'America/Sao_Paulo')])
  assert.doesNotMatch(page, /times in/)
  assert.match(page, /<h1>[^<]*<\/h1>\n<p class="credit">Exported from the tower v2\.59\.0 by Ada &lt;b&gt; · <time datetime="2026-12-18T15:16:00\.000Z">Dec 18, 2026, 12:16 PM GMT-3<\/time> · <a href="https:\/\/github\.com\/owner\/tower" target="_blank" rel="noopener noreferrer">github\.com\/owner\/tower<\/a><\/p>/)
  assert.equal(/content="([^"]+)"/.exec(page)![1], /content="([^"]+)"/.exec(exported(new Map()))![1], 'the link loads nothing: the policy is unchanged')
})

test('Markdown keeps step labels below the speakers and uses the sender’s clock', () => {
  const include = new Set(['prompts', 'answers', 'shown', 'timing'])
  const text = markdown([{ callsign: 'JANK-22', selected, include, mail: { lines: [], threads: new Map() } }],
    'Audit', 'Ada', [], [], clockOf('en-US', 'America/Sao_Paulo'))
  assert.ok(text.includes('Turn 2 · Dec 31, 9:00 PM\n\n**Ada**'))
  assert.ok(text.includes('*Shown file* · 9:00:01 PM'))
  assert.ok(text.includes('**JANK-22** · 9:00 PM\n\nDone.'))
  assert.doesNotMatch(text, /^##|1970-01-01T/m)
})

test('an HTML export draws the Brief, a section per document by its title, and the Markdown', () => {
  const h = handleOf(REPORT)
  const page = exported(new Map())
  const nav = /<nav class="toc"[^>]*>(.*?)<\/nav>/s.exec(page)![1]
  assert.deepEqual([...nav.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]), ['brief', 'doc-' + h, 'markdown'])
  assert.match(nav, /<span class="title">Escaping audit<\/span><span class="file">audit\.md<\/span>/)
  assert.match(page, new RegExp(`<p class="shown">Shown <a href="#doc-${h}">Escaping audit</a></p>`))
  assert.match(page, /shown in <a href="#turn-2">#2<\/a>/)
  assert.match(page, /Audit &lt;b&gt;it&lt;\/b&gt;/)
  assert.doesNotMatch(page, /\/lab\//, 'no path')
  assert.doesNotMatch(page, /<img/, 'no image until one is chosen')
  assert.match(page, /<span class="image-ref">Image “diff” · <code>\.\/diff\.png<\/code> · not included<\/span>/)
  assert.ok(page.includes(`base64,${Buffer.from('# md\n').toString('base64')}`))
})

test('a turn reads as a conversation: the user by name, then the worker, its number only an anchor', () => {
  const page = exported(new Map())
  const turn = /<article class="turn" id="turn-2"[^>]*>(.*?)<\/article>/s.exec(page)![1]
  assert.match(turn, /^<a class="n" href="#turn-2">#2<\/a><section class="said prompt"><p class="who"><strong>Ada<\/strong><\/p>/)
  assert.match(turn, /<section class="said answer"><p class="who"><strong>JANK-22<\/strong><\/p>/)
  assert.doesNotMatch(page, /<time/, 'no time unless timing is chosen')
  const timed = exported(new Map(), ['prompts', 'answers', 'timing'])
  assert.match(timed, /<strong>Ada<\/strong><time datetime="1970-01-01T00:00:01\.000Z">Dec 31, 9:00 PM<\/time>/, 'in the sender\'s zone')
  assert.match(timed, /<strong>JANK-22<\/strong><time datetime="1970-01-01T00:00:02\.000Z">9:00 PM<\/time>/, 'the same day by time alone')
  assert.match(timed, /Dec 31, 1969 · times in GMT-3/)
  assert.doesNotMatch(timed, />1970-01-01T/, 'no raw ISO time is read')
  assert.throws(() => clockOf('en-US', 'Mars/Olympus'), RangeError)
  assert.throws(() => clockOf('en_US<b>', 'UTC'), RangeError)
})

test('a chosen image is drawn in place of its ref, never inside code', () => {
  const h = handleOf(REPORT)
  const page = exported(new Map([[h, new Map([['./diff.png', 'data:image/png;base64,AAAA']])]]))
  assert.equal(page.match(/<img class="inlined" src="data:image\/png;base64,AAAA" alt="diff">/g)?.length, 1)
  assert.match(/<pre>(.*?)<\/pre>/s.exec(page)![1], /in code.*\.\/diff\.png/)
  assert.match(page, /<span class="image-ref">Image “gone” · <code>\.\/gone\.png<\/code> · missing<\/span>/)
  assert.doesNotMatch(page, /href="\.\/gone\.png"|!<a/, 'an image is never a stray mark and a link')
  assert.doesNotMatch(page, /Image “diff”/)
})

test('an HTML export embeds at most its total, naming the largest images past it', () => {
  const mb = 1024 * 1024
  assert.equal(overTotal([{ name: 'a', size: 20 * mb }, { name: 'b', size: 20 * mb }, { name: 'c', size: 10 * mb }]), undefined)
  assert.equal(EMBED_TOTAL_LIMIT, 50 * mb)
  const refused = overTotal([{ name: 'small', size: mb }, { name: 'a', size: 20 * mb }, { name: 'b', size: 19 * mb }, { name: 'c', size: 18 * mb }])!
  assert.match(refused, /hold 58\.0 MB, more than the 50 MB/)
  assert.match(refused, /The largest: a, 20\.0 MB; b, 19\.0 MB; c, 18\.0 MB\./)
  assert.doesNotMatch(refused, /small/)
})

test('an image is inlined only when its first bytes are the image its name says', () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])
  assert.equal(sniffed(png), 'image/png')
  assert.equal(sniffed(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg')
  assert.equal(sniffed(Buffer.from('GIF89a..')), 'image/gif')
  assert.equal(sniffed(Buffer.from('RIFF\0\0\0\0WEBPVP8 ')), 'image/webp')
  assert.equal(sniffed(Buffer.from('\0\0\0\x1cftypavif')), 'image/avif')
  for (const other of ['-----BEGIN OPENSSH PRIVATE KEY-----', '<svg xmlns="http://www.w3.org/2000/svg">', '<?xml version="1.0"?>', ''])
    assert.equal(sniffed(Buffer.from(other)), undefined, other)
})

test('a report draws and lists the same images: references and angled destinations too, never inside a tag', () => {
  const text = '![diagram][d] and ![spaced](<a b.png>)\n\n[l](https://x.test "t ![i](i.png) post") `![code](c.png)`\n\n[d]: ./d.png\n'
  assert.deepEqual(drawnRefs(text), ['./d.png', 'a b.png', 'i.png'])
  const page = reportHtml(text, new Map([['./d.png', 'data:image/png;base64,AAAA']]), [{ ref: 'a b.png', state: 'missing' }])
  assert.match(page, /<img class="inlined" src="data:image\/png;base64,AAAA" alt="diagram">/)
  assert.match(page, /Image “spaced” · <code>a b\.png<\/code> · missing/)
  assert.match(page, /<a href="https:\/\/x\.test" title="t  post"[^>]*>l<\/a>/, 'a placeholder in a title is dropped')
  assert.match(page, /<code>!\[code\]\(c\.png\)<\/code>/)
  assert.doesNotMatch(page, /!<a|&#33;|\uE000/)
})

test('an image a report points at is embedded only from inside the report\'s real folder', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'exports-'))
  try {
    const dir = path.join(root, 'reports'), report = path.join(dir, 'r.md')
    await mkdir(path.join(dir, 'img'), { recursive: true })
    await writeFile(report, '# r\n')
    await writeFile(path.join(dir, 'img', 'a.png'), 'x')
    await writeFile(path.join(root, 'secret.txt'), 'x')
    await symlink(path.join(root, 'secret.txt'), path.join(dir, 'out.png'))
    await symlink(path.join(dir, 'loop.png'), path.join(dir, 'loop.png'))
    assert.equal(await realInside(report, path.join(dir, 'img', 'a.png')), true)
    assert.equal(await realInside(report, path.join(dir, 'gone.png')), undefined)
    assert.equal(await realInside(report, path.join(dir, 'out.png')), false, 'a link out of the folder')
    assert.equal(await realInside(report, path.join(dir, 'loop.png')), false, 'a link loop')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('the policy names each page\'s online origins under their kind\'s directive alone, and an export without them names no host', () => {
  const page = (online: { ref: string; origin: string; directive: 'script-src' | 'img-src' | 'font-src' }[]) => ({ html: '', scripts: ["'sha256-p'"], handlers: [], online, lost: [], notes: [], loads: [] })
  const closed = policyOf(new Map([['d1', page([])]]))
  assert.doesNotMatch(closed, /https?:/)
  const open = policyOf(new Map([['d1', page([{ ref: 'https://cdn.example/a.js', origin: 'https://cdn.example', directive: 'script-src' }, { ref: 'https://cdn.example/b.js', origin: 'https://cdn.example', directive: 'script-src' }])],
    ['d2', page([{ ref: 'https://fonts.example/f.woff2', origin: 'https://fonts.example', directive: 'font-src' }])]]))
  assert.match(open, /script-src 'sha256-[^']+' 'sha256-p' https:\/\/cdn\.example;/)
  assert.match(open, /font-src data: https:\/\/fonts\.example;/)
  assert.match(open, /img-src data:; /)
  assert.doesNotMatch(open, /connect-src|\*/)
  assert.equal(policyOf(new Map()).includes('font-src'), false, 'an export without pages keeps the policy it had')
})

const PAGE = '/lab/site/index.html'
const pageExport = (page: Partial<Embedding>, left: Record<string, LeftBehind> = {}) => {
  const steps = [{ t: 'shown', kind: 'file', target: PAGE, title: 'Release notes', at: 1500 }]
  const turns = [{ n: 2, session: 's1', conversation: 'c1', turn: { startedAt: 1000, answeredAt: 2000, prompt: 'Show it', answer: 'Shown.', steps } }] as unknown as History
  const [shown] = shownIn(turns, new Map([[PAGE, 'site/index.html']]), new Map([[PAGE, 1500]]))
  const document = documentOf(shown, { modifiedAt: 1400, size: 9, text: '<p>x</p>' })
  const embedding: Embedding = { html: '<p>x</p>', scripts: [], handlers: [], online: [], lost: [], notes: [], loads: [], ...page }
  const text = html({
    origins: new Map(), full: false, title: 'JANK-22 · Tower session', sections: [{ mail: { lines: [], threads: new Map() }, callsign: 'JANK-22', selected: turns, include: new Set(['prompts', 'answers']) }], chosen: [{ document, text: '<p>x</p>' }], images: new Map(), assets: {},
    inlined: new Map(), pages: new Map([[document.handle, embedding]]), left: Object.fromEntries(Object.entries(left).map(([, l]) => [document.handle, l])),
    markdown: '# md\n', markdownName: 'JANK-22-s1.md', user: 'Ada', zone: 'America/Sao_Paulo', locale: 'en-US', scheme: 'light', tokens: {}, lead: [],
  })
  const pane = text.slice(text.indexOf(`id="doc-${document.handle}"`))
  return { facts: /<p class="meta">(.*?)<\/p>/.exec(pane)![1], about: /<details class="about">.*?<\/details>/s.exec(pane.slice(0, pane.indexOf('</section>')))?.[0] }
}

test("a page's facts line names only the files it was left without, and what the export did with it is folded under its frame", () => {
  const clean = pageExport({})
  assert.doesNotMatch(clean.facts, /left out|online|carried/, 'no line for a page that lost nothing')
  assert.equal(clean.about, undefined, 'nothing to fold')

  const online = pageExport({ online: [{ ref: 'https://img.example/a.png', origin: 'https://img.example', directive: 'img-src' }], loads: ['fetch in the page, line 3'], notes: ['https://fonts.example: a hint to connect ahead, dropped, since it would reach its host'] })
  assert.doesNotMatch(online.facts, /left out|online|img\.example/, 'what loads online or while running is for the sender, not the top line')
  assert.match(online.about!, /<summary>About this export<\/summary>/)
  assert.match(online.about!, /Loads while running, and nothing here answers<\/h3><ul><li>fetch in the page, line 3/)
  assert.match(online.about!, /Loads online when this export is opened<\/h3><ul><li>https:\/\/img\.example\/a\.png/)
  assert.match(online.about!, /Also<\/h3><ul><li>https:\/\/fonts\.example: a hint/)
  assert.doesNotMatch(online.about!, /<details class="about" open/, 'folded')

  const lost = pageExport({ lost: ['img/a.png: left out of this export', 'img/<b>.png: missing'] }, { any: { reason: 'too-large', limit: 50 * 1024 * 1024 } })
  assert.match(lost.facts, /2 files it loads left out, named in About this export below/)
  assert.match(lost.about!, /<p>Its files were left out: they don’t fit in the 50 MB an export carries in all\.<\/p><h3>Left out<\/h3><ul><li>img\/a\.png: left out of this export<\/li><li>img\/&lt;b&gt;\.png: missing/)
})
