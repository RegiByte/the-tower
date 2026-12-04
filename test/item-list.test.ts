import assert from 'node:assert/strict'
import { test } from 'node:test'
import { byMonth, dateInName, type ListRow, rowsMatching } from '../src/shared/item-list.ts'
import { firstLineIn, headlineOf } from '../src/shared/titles.ts'

const row = (key: string, at: number | undefined, title = key, line = '', meta = ''): ListRow => ({ key, title, line, meta, at })
const day = (y: number, m: number, d: number) => new Date(y, m - 1, d).getTime()

test('a markdown file says its first line after the title, as plain words, past headings and fenced blocks', () => {
  const policy = '# Nightly sweep\n\n```json\n{ "when": { "cron": ["0 3 * * *"] } }\n```\n\nSweep the **stale** drafts, then [report](notes.md).\n'
  assert.equal(firstLineIn('sweep.md', policy), 'Sweep the stale drafts, then report.')
  assert.equal(firstLineIn('log.md', '# Log\n\n## Done\n\n- `#12`, the list\n'), '#12, the list')
  assert.equal(firstLineIn('only.md', '# Only a title\n'), '')
  assert.equal(firstLineIn('page.html', '<title>A page</title><p>words</p>'), '')
})

test('a file whose text names no title is called by its name', () => {
  assert.deepEqual(headlineOf('page.html', 'page', '<p>no title</p>', 5), { id: 'page.html', title: 'page', line: '', modifiedAt: 5 })
  assert.deepEqual(headlineOf('cabinet.zip', 'cabinet', undefined, 5), { id: 'cabinet.zip', title: 'cabinet', line: '', modifiedAt: 5 })
  assert.equal(headlineOf('a.md', 'a', '# Field notes\nTides came in.', 5).title, 'Field notes')
})

test('rows group by month where it changes, in the order given, undated rows apart', () => {
  const rows = [row('a', day(2026, 12, 4)), row('b', day(2026, 12, 1)), row('c', day(2026, 11, 30)), row('d', undefined)]
  assert.deepEqual(
    byMonth(rows).map((g) => [g.month, g.rows.map((r) => r.key).join('')]),
    [['December 2026', 'ab'], ['November 2026', 'c'], ['', 'd']],
  )
})

test('a search keeps the rows whose title, first line and meta hold every word, any case', () => {
  const rows = [row('a', 0, 'Phone pass', 'the board as changes', 'plucky-tulip · RANGER-14'), row('b', 0, 'Board diffs', 'lists diffed by id'), row('c', 0, 'Lights', 'the tower at night')]
  assert.deepEqual(rowsMatching(rows, 'BOARD').map((r) => r.key), ['a', 'b'])
  assert.deepEqual(rowsMatching(rows, 'board phone').map((r) => r.key), ['a'])
  assert.deepEqual(rowsMatching(rows, 'plucky-tulip').map((r) => r.key), ['a'])
  assert.equal(rowsMatching(rows, '  ').length, 3)
})

test('a date in a file name dates it, a date in a folder does not', () => {
  assert.equal(dateInName('sessions/2026-12-04-phone-pass.md'), day(2026, 12, 4))
  assert.equal(dateInName('2026-12-04/notes.md'), undefined)
  assert.equal(dateInName('NEXT_STEPS.md'), undefined)
})
