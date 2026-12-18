import assert from 'node:assert/strict'
import { test } from 'node:test'
import { placeOf } from '../extensions/exports/assets.ts'
import { documentOf, handleOf, shownIn } from '../extensions/exports/files.ts'
import type { history } from '../extensions/exports/history.ts'
import { html, safeToken, TOKEN_NAMES } from '../extensions/exports/html.ts'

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

const exported = (inlined: ReadonlyMap<string, ReadonlyMap<string, string>>) => {
  const [shown] = shownIn(selected, new Map([[REPORT, 'audit.md']]), new Map([[REPORT, 1500]]))
  const document = documentOf(shown, { modifiedAt: 1400, size: TEXT.length, text: TEXT })
  return html({
    callsign: 'JANK-22', selected, include: new Set(['prompts', 'answers']), chosen: [{ document, text: TEXT }], images: new Map(),
    assets: { [document.handle]: [{ ref: './diff.png', state: 'available', size: 4 }, { ref: './gone.png', state: 'missing' }] },
    inlined, markdown: '# md\n', markdownName: 'JANK-22-s1.md', scheme: 'light', tokens: {},
  })
}

test('an HTML export draws the Brief, a tab per document by its title, and the Markdown', () => {
  const h = handleOf(REPORT)
  const page = exported(new Map())
  const tabs = /<nav class="tabs"[^>]*>(.*?)<\/nav>/s.exec(page)![1]
  assert.deepEqual([...tabs.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]), ['brief', 'doc-' + h, 'markdown'])
  assert.match(tabs, /Escaping audit <span class="hint">· audit\.md<\/span>/)
  assert.match(page, new RegExp(`<p class="shown">Shown: <a href="#doc-${h}">Escaping audit`))
  assert.match(page, /<a href="#turn-2">Back to turn 2<\/a>/)
  assert.match(page, /Audit &lt;b&gt;it&lt;\/b&gt;/)
  assert.doesNotMatch(page, /\/lab\//, 'no path')
  assert.doesNotMatch(page, /<img/, 'no image until one is chosen')
  assert.match(page, /<span class="image-ref">Image “diff” · <code>\.\/diff\.png<\/code> · not included<\/span>/)
  assert.ok(page.includes(`base64,${Buffer.from('# md\n').toString('base64')}`))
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
