import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dependenciesOf, placesOf, unsealed } from '../extensions/exports/files.ts'

test('a shown file is named by as few of its folders as tell it apart', () => {
  const places = placesOf(['/lab/site/index.html', '/lab/demo/index.html', '/lab/reports/audit.md', '/a/x/notes.md', '/b/x/notes.md'])
  assert.deepEqual(Object.fromEntries(places), {
    '/lab/site/index.html': 'site/index.html',
    '/lab/demo/index.html': 'demo/index.html',
    '/lab/reports/audit.md': 'audit.md',
    '/a/x/notes.md': 'a/x/notes.md',
    '/b/x/notes.md': 'b/x/notes.md',
  })
})

test('a markdown report depends on the images it embeds by a relative path, outside code', () => {
  const text = [
    '![diff](./diff.png) ![logo](img/logo.png) ![again](./diff.png)',
    '![remote](https://example.com/a.png) ![rooted](/abs/b.png) ![data](data:image/png;base64,AA==)',
    '```md', '![in code](./code.png)', '```',
    '`![inline](./span.png)`',
  ].join('\n')
  assert.deepEqual(dependenciesOf(text), ['./diff.png', 'img/logo.png'])
})

test('a seal names each document whose version changed, appeared or went', () => {
  assert.deepEqual(unsealed('d1.ha,d2.hb', 'd1.ha,d2.hb'), [])
  assert.deepEqual(unsealed('d1.ha,d2.hb', 'd1.ha,d2.hc'), ['d2'])
  assert.deepEqual(unsealed('d1.ha,d2.m1', 'd1.ha'), ['d2'])
  assert.deepEqual(unsealed('d1.ha', 'd1.ha,d3.hx'), ['d3'])
  assert.deepEqual(unsealed('', 'd1.ha'), ['d1'])
})
