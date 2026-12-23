import { clockOf } from '../extensions/exports/clock.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { crc32, inflateRawSync } from 'node:zlib'
import { belowReport, bundleMarkdown, carriedPath } from '../extensions/exports/bundle.ts'
import { documentOf, shownIn } from '../extensions/exports/files.ts'
import type { history } from '../extensions/exports/history.ts'
import { markdown } from '../extensions/exports/markdown.ts'
import { datable, zip } from '../extensions/exports/zip.ts'

type History = ReturnType<typeof history>

/** Each entry of an archive as its central directory lists it, its bytes read back from its local header. */
const entriesOf = (archive: Uint8Array) => {
  const buf = Buffer.from(archive)
  const end = buf.length - 22
  assert.equal(buf.readUInt32LE(end), 0x06054b50, 'the archive ends with its end record')
  const count = buf.readUInt16LE(end + 10)
  let at = buf.readUInt32LE(end + 16)
  const entries: { name: string; method: number; flags: number; bytes: Buffer }[] = []
  for (let i = 0; i < count; i++) {
    assert.equal(buf.readUInt32LE(at), 0x02014b50)
    const [flags, method, crc, packed, size, nameLength] = [buf.readUInt16LE(at + 8), buf.readUInt16LE(at + 10), buf.readUInt32LE(at + 16), buf.readUInt32LE(at + 20), buf.readUInt32LE(at + 24), buf.readUInt16LE(at + 28)]
    const name = buf.subarray(at + 46, at + 46 + nameLength).toString('utf8')
    const local = buf.readUInt32LE(at + 42)
    assert.equal(buf.readUInt32LE(local), 0x04034b50)
    const start = local + 30 + buf.readUInt16LE(local + 26)
    const data = buf.subarray(start, start + packed)
    const bytes = method === 8 ? inflateRawSync(data) : Buffer.from(data)
    assert.deepEqual([bytes.length, crc32(bytes)], [size, crc], name)
    entries.push({ name, method, flags, bytes })
    at += 46 + nameLength
  }
  return entries
}

test('a ZIP holds each entry by its UTF-8 name, deflated or stored as asked, and the same entries and moment give the same bytes', () => {
  const text = new TextEncoder().encode('# Session\n\n'.repeat(400))
  const image = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])
  const entries = [{ name: 'JANK-22-s1/session.md', bytes: text, deflate: true }, { name: 'JANK-22-s1/assets/d1/résumé shot.png', bytes: image, deflate: false }]
  const at = new Date(2026, 11, 18, 12, 16, 41)
  const archive = zip(entries, at)
  const read = entriesOf(archive)
  assert.deepEqual(read.map((e) => [e.name, e.method, e.flags & 0x0800]), [['JANK-22-s1/session.md', 8, 0x0800], ['JANK-22-s1/assets/d1/résumé shot.png', 0, 0x0800]])
  assert.deepEqual([read[0].bytes, read[1].bytes].map((b) => [...b]), [[...text], [...image]])
  assert.ok(archive.length < text.length, 'the text is deflated')
  assert.deepEqual(zip(entries, at), archive)
  assert.notDeepEqual(zip(entries, new Date(2026, 11, 18, 12, 18, 0)), archive, 'the moment is written')
  assert.deepEqual([new Date(1979, 11, 31), new Date(1980, 0, 1), new Date(2107, 11, 31), new Date(2108, 0, 1)].map(datable), [false, true, true, false])
})

test('a carried file sits under its document\'s handle, a report\'s image at its path below the report', () => {
  assert.equal(belowReport('/lab/reports/audit.md', '/lab/reports/img/a b.png'), 'img/a b.png')
  assert.equal(carriedPath('d1234567', 'img/a b.png'), 'assets/d1234567/img/a b.png')
})

const REPORT = '/lab/reports/audit.md'
const SHOT = '/lab/reports/shot (1).png'
const TRACE = '/lab/trace.bin'
const TEXT = '# Audit\n\n![diff](./diff.png) and ![gone](./gone.png)\n\n```md\n![in code](./diff.png)\n```\n'

const selected = [{
  n: 2, session: 's1', conversation: 'c1',
  turn: {
    startedAt: 1000, answeredAt: 2000, prompt: 'Audit it', answer: 'Done.',
    steps: [REPORT, SHOT, TRACE].map((target) => ({ t: 'shown', kind: 'file', target, at: 1500 })),
  },
}] as unknown as History

const chosen = () => {
  const [report, shot, trace] = shownIn(selected, new Map([[REPORT, 'audit.md'], [SHOT, 'shot (1).png'], [TRACE, 'trace.bin']]), new Map([[REPORT, 1500], [SHOT, 1500], [TRACE, 1500]]))
  return [
    { document: documentOf(report, { modifiedAt: 1400, size: TEXT.length, text: TEXT }), text: TEXT },
    { document: documentOf(shot, { modifiedAt: 1400, size: 7 }) },
    { document: documentOf(trace, { modifiedAt: 1400, size: 3 }) },
  ]
}

test("a bundle's session.md draws what it carries from its path and leaves the rest as the Markdown export writes it", () => {
  const docs = chosen()
  const [report, shot, trace] = docs.map((c) => c.document.handle)
  const write = (files: Map<string, string>) => bundleMarkdown({
    images: new Map([[report, new Map([['./diff.png', carriedPath(report, 'diff.png')]])]]),
    files, assets: {}, loads: {},
  })([{ callsign: 'JANK-22', selected: selected, include: new Set(['prompts', 'answers']), mail: { lines: [], threads: new Map() } }], 'JANK-22 · Tower session', 'Ada', docs, [], clockOf('en-US', 'UTC'))
  const text = write(new Map([[shot, carriedPath(shot, 'shot (1).png')], [trace, carriedPath(trace, 'trace.bin')]]))
  assert.ok(text.includes(`![diff](assets/${report}/diff.png)`), 'a carried image is drawn from its path')
  assert.ok(text.includes('&#33;[gone](./gone.png)'), 'one not carried stays text, as Markdown writes it')
  assert.ok(text.includes('```md\n![in code](./diff.png)\n```'), 'an image in code stays code')
  assert.match(text, /Relative images this report uses, not included:\n\n- ` \.\/gone\.png `\n/)
  assert.ok(!text.includes('- ` ./diff.png `'), 'a carried image is not listed as left out')
  assert.ok(text.includes(`![shot (1).png](assets/${shot}/shot%20%281%29.png)`), 'a chosen image is drawn, its path encoded whole')
  assert.ok(text.includes(`[trace.bin](assets/${trace}/trace.bin)`), 'any other chosen file is linked')
  assert.ok(write(new Map([[trace, carriedPath(trace, 'trace.bin')]])).includes('*Image not carried: its bytes are no png, jpeg, gif or webp image.*'))
  const plain = markdown([{ callsign: 'JANK-22', selected: selected, include: new Set(['prompts', 'answers']), mail: { lines: [], threads: new Map() } }], 'JANK-22 · Tower session', 'Ada', docs, [], clockOf('en-US', 'UTC'))
  assert.equal(text.slice(0, text.indexOf('## Documents')), plain.slice(0, plain.indexOf('## Documents')), 'the turns are the Markdown export\'s')
})

test("a page in a bundle is linked from its path, with what it names but doesn't carry and what its scripts load", () => {
  const PAGE = '/lab/site/index.html'
  const steps = [{ n: 3, session: 's1', conversation: 'c1', turn: { startedAt: 1000, answeredAt: 2000, prompt: 'Build it', answer: 'Built.', steps: [{ t: 'shown', kind: 'file', target: PAGE, at: 1500 }] } }] as unknown as History
  const [page] = shownIn(steps, new Map([[PAGE, 'site/index.html']]), new Map([[PAGE, 1500]]))
  const docs = [{ document: documentOf(page, { modifiedAt: 1400, size: 20, text: '<p>page</p>' }), text: '<p>page</p>' }]
  const h = page.handle
  const text = bundleMarkdown({
    images: new Map([[h, new Map([['img/a.png', carriedPath(h, 'img/a.png')]])]]),
    files: new Map([[h, carriedPath(h, 'index.html')]]),
    assets: { [h]: [{ ref: 'img/a.png', state: 'available', size: 9 }, { ref: 'img/gone.png', state: 'missing' }, { ref: '/design.css', state: 'outside' }, { ref: 'https://cdn.example.com/x.js', state: 'remote' }, { ref: 'data/config.json', state: 'refused', reason: "a link out of the page's folder" }] },
    loads: { [h]: [{ kind: 'fetch', file: 'js/app.js', line: 12 }, { kind: 'storage', file: 'page', line: 3 }] },
  })([{ callsign: 'JANK-22', selected: steps, include: new Set(['prompts', 'answers']), mail: { lines: [], threads: new Map() } }], 'JANK-22 · Tower session', 'Ada', docs, [], clockOf('en-US', 'UTC'))
  assert.ok(text.includes(`[index.html](assets/${h}/index.html)`), 'the page is linked from its path')
  assert.ok(text.includes('with 1 file it loads'), 'what it carries is counted')
  assert.ok(!text.includes('- `img/a.png`'), 'a carried file is not listed as left out')
  assert.ok(text.includes('- `img/gone.png` · missing'))
  assert.ok(text.includes("- `/design.css` · a path from the root of the address the page was shown at"))
  assert.ok(text.includes('- `https://cdn.example.com/x.js` · loads online when the page is opened'))
  assert.ok(text.includes("- `data/config.json` · a link out of the page's folder"), 'a reason of its own is said as given')
  assert.ok(text.includes('- fetch in `js/app.js`, line 12\n- storage in the page, line 3'))
  assert.ok(markdown([{ callsign: 'JANK-22', selected: steps, include: new Set(['prompts']), mail: { lines: [], threads: new Map() } }], 'JANK-22 · Tower session', 'Ada', docs, [], clockOf('en-US', 'UTC')).includes('*A page: Markdown carries text only.'), 'Markdown names the page, never its source')
})
