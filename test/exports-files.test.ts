import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dependenciesOf, documentOf, placesOf, unsealed } from '../extensions/exports/files.ts'

test('a shown file is named by as few of its folders as tell it apart', () => {
  const places = placesOf(['/lab/site/index.html', '/lab/demo/index.html', '/lab/reports/audit.md', '/a/x/notes.md', '/b/x/notes.md'], '/home/someone')
  assert.deepEqual(Object.fromEntries(places), {
    '/lab/site/index.html': 'site/index.html',
    '/lab/demo/index.html': 'demo/index.html',
    '/lab/reports/audit.md': 'audit.md',
    '/a/x/notes.md': 'a/x/notes.md',
    '/b/x/notes.md': 'b/x/notes.md',
  })
})

test('a shown file is never named by the home folder, which holds the user name', () => {
  const places = placesOf(['/home/someone/notes.md', '/home/someone/p/notes.md', '/home/someone/q/a.md', '/tmp/q/a.md'], '/home/someone')
  assert.deepEqual(Object.fromEntries(places), {
    '/home/someone/notes.md': '~/notes.md',
    '/home/someone/p/notes.md': 'p/notes.md',
    '/home/someone/q/a.md': '~/q/a.md',
    '/tmp/q/a.md': 'tmp/q/a.md',
  })
})

test('a shown file is never named by a folder its namesakes share, such as another account\'s', () => {
  const places = placesOf(['/Users/other/notes.md', '/Users/other/p/notes.md', '/Volumes/disk/x/a.md', '/Volumes/disk/y/a.md'], '/Users/someone')
  assert.deepEqual(Object.fromEntries(places), {
    '/Users/other/notes.md': './notes.md',
    '/Users/other/p/notes.md': 'p/notes.md',
    '/Volumes/disk/x/a.md': 'x/a.md',
    '/Volumes/disk/y/a.md': 'y/a.md',
  })
  assert.equal(placesOf(['/a/b/n.md', '/x/a/b/n.md'], '/Users/someone').get('/a/b/n.md'), './a/b/n.md')
})

test('a file is changed against the worker\'s latest showing, whatever the selection', () => {
  const shown = { handle: 'd1', kind: 'markdown' as const, mediaType: 'text/markdown', target: '/l/a.md', name: 'a.md', where: 'a.md', titles: [], session: 's' }
  const early = { ...shown, showings: [{ n: 3, at: 100 }], lastShownAt: 300 }
  assert.equal(documentOf(early, { modifiedAt: 200 }).state, 'current')
  assert.equal(documentOf(early, { modifiedAt: 400 }).state, 'changed')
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
