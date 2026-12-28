import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DIFF_LAYOUTS, markedChangesHtml, type MarkedChangesView } from '../src/shared/changes-panel.ts'

/** One file with one added line, its line 1 marked by `marks`. */
const view = (marks: Pick<MarkedChangesView['marks'][number], 'label' | 'hint'>[]) =>
  ({
    mount: 'm', card: 'c', failed: undefined, folds: new Set(), pick: undefined, picking: false, checkout: '/w/lab', state: { is: 'live' }, scope: 'all', tree: false, treeFolds: new Set(), pickable: true,
    read: { at: 0, viewed: {}, repos: [{ dir: '/w/lab', against: 'main', since: 'abc1234', commits: [{ sha: 'abc1234', subject: 'one', at: '2026-01-01T00:00:00Z' }], shows: 'all', more: 0, files: [{ path: 'a.txt', change: 'added', binary: false, added: 1, removed: 0, hash: 'h', hunks: [{ old: 0, new: 1, heading: '', lines: ['+one'] }] }] }] },
    marks: marks.map((m) => ({ repo: 'lab', path: 'a.txt', line: 1, ...m })),
  }) as unknown as Omit<MarkedChangesView, 'layout'>

const PAYLOAD = '"><img src=x onerror=alert(1)>'

for (const layout of DIFF_LAYOUTS) {
  test(`a marked line's hint and label are text in its tip, ${layout}`, () => {
    const html = markedChangesHtml({ ...view([{ label: 'unused', hint: `hint ${PAYLOAD}` }, { label: `label ${PAYLOAD}` }]), layout })
    assert.ok(!html.includes('<img'), html)
    const escaped = '&quot;&gt;&lt;img src=x onerror=alert(1)&gt;'
    assert.ok(html.includes(`data-tip="hint ${escaped}; label ${escaped}; `), html)
  })
}
