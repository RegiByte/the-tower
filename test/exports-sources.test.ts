import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { CallCtx } from '../src/shared/extensions.ts'
import { handleOf } from '../extensions/exports/files.ts'
import { pathHints, writePaths } from '../extensions/exports/sections.ts'
import start from '../extensions/exports/server.ts'

const image = Buffer.from('89504e470d0a1a0a', 'hex')
const page = '<img src="https://images.example.org/photo.png"><script src="https://scripts.example.org/go.js"></script>'
const artifact = '/Users/ada/lab/repo/README.md'
const letters = [
  [2, 2, 'First discussion\nalpha-body ![shot](/Users/example/files/photo.png)'],
  [3, 2, 'beta-body ' + artifact],
  [4, 4, 'Second discussion\ngamma-body'],
  [5, 2, 'delta-body'],
  [6, 6, 'Review plan'],
] as const
const targets = ['/lab/site/index.md', '/lab/demo/index.md']
const ctx = {
  deps: {},
  run: async ([, command]: string[]) => ({ exit: 0, stdout: command === 'describe' ? 'v1' : 'https://example.org/repo.git' }),
  cards: () => [{ id: 's1', callsign: 'REEF-24', project: 'lab', lineage: [{ id: 's1' }] },
    { id: 's2', callsign: 'WAVE-11', project: 'other', lineage: [{ id: 's2' }] }],
  board: () => ({ floors: ['lab', 'other'].map((id) => ({ id, collections: [
    { id: 'drafts', dir: '/' + id, items: [{ id: 'page.html', tag: id, modifiedAt: 1, size: page.length }] },
  ] })), collections: [{ id: 'comms.attachments', dir: '/Users/example/files', items: [
    { id: 'plan.md', tag: 'plan', modifiedAt: 1, size: 4 },
    { id: 'photo.png', tag: 'photo', modifiedAt: 1, size: image.length },
    { id: 'page.html', tag: 'page', modifiedAt: 1, size: page.length },
  ] }] }),
  read: async (route: string, params: Record<string, string>, query: Record<string, string>) => {
    switch (route) {
      case 'tower/config': return { user: { name: 'Ada' } }
      case 'tower/titles/collection/<project>/<collection>': return []
      case 'tower/collection/<project>/<collection>/<item>': return params.item === 'plan.md' ? 'Plan' : params.item === 'page.html' ? page : { t: 'bytes', bytes: image }
      case 'tower/document/<project>/<repo>/<path>': return params.path === 'README.md' ? 'Répo' : { t: 'error', code: 'not_found', message: 'Gone' }
      case 'tower/titles/shown/<id>': return targets.map((id) => ({ id, size: 4, modifiedAt: 1 }))
      case 'tower/shown/<id>/<path>': return 'Body'
      case 'tower/conversations/<id>': return [{ id: 'c', session: { id: params.id }, turns: [
        { session: params.id, startedAt: 1000, prompt: 'prompt-body `/Users/example/private folder/notes.md`', answeredAt: 3500,
          answer: 'answer-body', steps: targets.map((target) => ({ t: 'shown', kind: 'file', at: 1500, target })) },
      ] }]
      case 'messaging/activity': return {
        messages: letters.filter(([n]) => !query.worker || n < 5).filter(([, root]) => !query.thread || letters.some(([n, r]) => r === root && query.thread === 'm' + n)).map(([n, root, text]) => ({
          n, root, text, documents: ['README.md', 'gone.md'].map((word) => ({ home: 'doc:lab/repo/' + word, word: word === 'README.md' ? artifact : word })), threadSize: root === 2 ? 3 : 1, at: new Date(n * 1000).toISOString(),
          home: root === 6 ? 'path:/Users/example/files/plan.md' : 'channel:1',
          labels: n === 3 ? [{ word: 'Approved', by: { name: 'Ada' }, at: new Date(60000).toISOString() }] : [],
          author: { name: 'REEF-24' }, reached: [],
        })), names: { 'channel:1': '#sample', 'path:/Users/example/files/plan.md': '/Users/example/files/plan.md' },
      }
      default: throw new Error(route)
    }
  },
} as unknown as CallCtx
const { verbs, reads } = await start(ctx)
const input = { session: 's1', sources: ['m2', 'm4'], title: 'Summary', include: 'prompts,answers,messages,attachments', documents: 'page', zone: 'UTC', at: Date.UTC(2026, 0) }

test('a worker and two overlapping threads own each message once in reading order', async () => {
  const { text, ledger, seal } = await verbs!.markdown(input, ctx) as any
  assert.match(text, /prompt-body.*alpha-body.*beta-body.*answer-body.*gamma-body.*delta-body/s)
  for (const word of ['alpha', 'beta', 'gamma', 'delta']) assert.equal(text.split(word + '-body').length, 2)
  assert.deepEqual(ledger.sources.map((s: { messages: number }) => s.messages), [4, 0, 0])
  assert.match(text, /Written in section 1/)
  assert.equal(ledger.bytes, Buffer.byteLength(text))
  assert.ok(text.includes('/Users/example/private folder/notes.md'))
  assert.equal(ledger.sources[0].paths.length, 3)
  assert.equal((await verbs!.markdown({ ...input, seal, title: 'Changed' }, ctx) as any).code, 'moved')
  const pinned = await verbs!.markdown({ ...input, sources: ['m2?pin=3&messages=2', 'm4'], paths: 'full' }, ctx) as any
  assert.doesNotMatch(pinned.text, /beta-body|delta-body/)
  assert.match(pinned.text, /Left out of this export/)
  assert.ok(pinned.text.includes('/Users/example/private folder/notes.md'))
  assert.equal(pinned.ledger.sources[1].pin, 3)
  const reply = await verbs!.markdown({ session: 'm2?messages=3', locale: 'en-US', zone: 'UTC' }, ctx) as any
  assert.match(reply.text, /^# Thread m2 in #sample · Messages/)
  assert.ok(reply.text.includes('**REEF-24** · Jan 1, 12:00 AM'))
  assert.ok(reply.text.includes('Approved · Ada · Jan 1, 12:01 AM'))
  assert.doesNotMatch(reply.text, /In #sample|1970-01-01T/)
  assert.doesNotMatch(reply.filename + reply.text, /First|alpha-body/)
  assert.match(reply.text, /beta-body/)
  assert.equal((await verbs!.markdown({ session: 'm99' }, ctx) as any).message, 'No message m99')
  assert.match((await verbs!.markdown({ session: 'm3' }, ctx) as any).message, /m3 is a reply in m2/)
})

test('default thread titles use the same document name as the ledger in every format', async () => {
  const request = { session: 'm6', documents: 'plan' }
  for (const write of [verbs!.markdown, verbs!.html, verbs!.bundle]) {
    const { text, ledger } = await write(request, ctx) as any
    assert.equal(ledger.title, 'Thread m6 in plan.md · Review plan · Messages')
    assert.ok(text.includes(ledger.title))
    assert.doesNotMatch(text, /\/Users\/example\/files\/plan\.md/)
    assert.deepEqual(ledger.sources[0].shortenedPaths, ['/Users/example/files/plan.md'])
  }
})

test('the ledger describes the saved HTML and ZIP, including attachment bytes, online sites and credit', async () => {
  const { text, ledger, seal } = await verbs!.html(input, ctx) as any
  assert.equal((await verbs!.html({ ...input, seal }, ctx) as any).text, text)
  assert.equal(ledger.bytes, Buffer.byteLength(text))
  assert.ok(!text.includes('/Users/example/files/photo.png'))
  assert.deepEqual(ledger.sources[0].shortenedPaths, ['/Users/example/files/photo.png'])
  assert.deepEqual(ledger.sources[0].paths, ['/Users/example/private folder/notes.md', artifact])
  assert.ok(text.includes('Thread m2 · 1 message<'))
  assert.ok(text.includes('data:image/png;base64,' + image.toString('base64')))
  assert.equal(ledger.documents[1].bytes, image.length)
  assert.equal(ledger.documents[1].carried, true)
  assert.deepEqual(ledger.documents[0].sites.sort(), ['images.example.org', 'scripts.example.org'])
  for (const site of ledger.documents[0].sites) assert.ok(text.includes(site))
  assert.equal(ledger.attribution.zone, 'UTC')
  assert.equal(ledger.attribution.user, 'Ada')
  assert.ok(text.includes('by Ada') && text.includes(ledger.attribution.url))
  const bundle = await verbs!.bundle(input, ctx) as any
  const query = { ...input, sources: 'm2 m4', at: String(input.at), seal: bundle.seal }
  const { bytes } = await reads!.zip({ params: {}, query }, ctx) as any
  assert.equal(bundle.ledger.bytes, bytes.length)
  assert.ok(Buffer.from(bytes).includes(image))
})

test('thread summaries count bodies and references point outside the current section only when needed', async () => {
  const thread = await verbs!.html({ session: 'm2?messages=3' }, ctx) as any
  assert.match(thread.text, /<p class="meta">1 message<\/p>/)
  const worker = await verbs!.markdown({ session: 's1', include: 'messages' }, ctx) as any
  assert.match(worker.text, /Written above\./)
  assert.doesNotMatch(worker.text, /Written in section/)
})

test('ZIP lists each available repository file once with every contributing source', async () => {
  const request = { session: 'm2', include: 'messages,artifacts' }
  const bundle = await verbs!.bundle({ ...request, sources: ['m4?include=messages,artifacts'] }, ctx) as any
  const [doc] = bundle.ledger.documents
  assert.deepEqual(bundle.ledger.documents, [{ handle: doc.handle, name: 'lab/repo/README.md', kind: 'markdown',
    bytes: Buffer.byteLength('Répo'), sources: [0, 1], attachment: false, carried: true, sites: [] }])
  assert.equal(bundle.files[1].size, doc.bytes)
  assert.ok(!bundle.text.includes(artifact))
  assert.ok(bundle.text.includes('[README.md](assets/documents/lab/repo/README.md)'))
  assert.deepEqual(bundle.ledger.sources[0].paths, ['/Users/example/files/photo.png'])
  assert.deepEqual(bundle.ledger.sources[0].shortenedPaths, [artifact])
  for (const sources of ['', '  ']) assert.equal((await reads!.zip({ params: {}, query: { ...request, sources } }, ctx) as any).t, 'bytes')
})

test('shown files use distinct names and link to the source that chose them', async () => {
  const [first, second] = targets.map(handleOf)
  const request = { session: 's1', documents: first, sources: ['s2?documents=' + second] }
  const { text } = await verbs!.html(request, ctx) as any
  assert.ok(text.includes('site/index.md') && text.includes('demo/index.md'))
  assert.ok(text.includes('shown in <a href="#turn-2-1">'))
  const full = await verbs!.markdown({ ...request, paths: 'full' }, ctx) as any
  for (const path of targets) assert.ok(full.text.includes(path))
})

test('kept aliases resolve on contributing floors and ambiguous short names require a handle', async () => {
  const alone = 'drafts/page.html'
  const sources = ['s2?documents=' + alone]
  for (const options of [{ alone }, { assets: alone }]) {
    const result = await verbs!.html({ session: 'm2', sources, ...options }, ctx) as any
    assert.equal(result.ledger.documents.length, 1)
  }
  const ambiguous = await verbs!.html({ session: 's1', documents: alone, sources, alone }, ctx) as any
  assert.match(ambiguous.message, /several chosen documents/)
})

test('only standalone carried paths change, and the ledger flags other local-looking text', () => {
  const target = '/Users/ada/report (2).md'
  const prose = [
    "`/r/tower3d/` /messaging/threads fetch('/api/v1/board') [docs](/docs/extending/api.md)",
    'const re = /foo/g; `/r/tower3d/ is broken` "/start and a/b"',
    'https://example.com/?next=/a/b http://[::1]/a/b Check /Users/ada/repo/src/.',
    '~/notes.md ~/.zshrc file:///notes.md gcc -I/Users/ada/include PATH=/bin:/Users/ada/bin',
    target + '.bak /prefix' + target + ' https://example.com/?next=' + target,
  ].join('\n')
  const mail = { title: prose + '\n`' + target + '` ' + target + '.', lines: [], threads: new Map() }
  const { paths, shortenedPaths } = writePaths(new Map([[target, 'report (2).md']]))({
    selected: [], callsign: 'REEF-24', include: new Set(), mail,
  })
  assert.equal(mail.title, prose + '\n`report (2).md` report (2).md.')
  assert.deepEqual([...shortenedPaths], [target])
  for (const path of ['~/notes.md', '~/.zshrc', 'file:///notes.md', '/Users/ada/include', '/Users/ada/bin']) assert.ok(paths.has(path))
  assert.ok(!paths.has('/messaging/threads'))
})

test('path hints ignore URLs, relative paths and prose after a quoted path', () => {
  const prose = [
    'https://example.com/home/page https://example.com/?next=/tmp/a',
    'https://github.com/example/project/blob/main/src/mod/bin/tower src/mod/bin/tower',
    '"/Users/ada/repo is broken" Run `/Users/ada/bin/foo && echo hi`',
    "See '/Users/ada/a.txt\nand don't forget this",
  ].join('\n')
  assert.deepEqual([...pathHints(prose)], ['/Users/ada/repo', '/Users/ada/bin/foo', '/Users/ada/a.txt'])
})
