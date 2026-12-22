import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { CallCtx } from '../src/shared/extensions.ts'
import start from '../extensions/exports/server.ts'

const image = Buffer.from('89504e470d0a1a0a', 'hex')
const page = '<img src="https://images.example.org/photo.png"><script src="https://scripts.example.org/go.js"></script>'
const letters = [
  [2, 2, 'First discussion\nalpha-body ![shot](/Users/example/files/photo.png)'],
  [3, 2, 'beta-body'],
  [4, 4, 'Second discussion\ngamma-body'],
  [5, 2, 'delta-body'],
] as const
const ctx = {
  run: async ([, command]: string[]) => ({ exit: 0, stdout: command === 'describe' ? 'v1' : 'https://example.org/repo.git' }),
  cards: () => [{ id: 's1', callsign: 'REEF-24', project: 'lab', lineage: [{ id: 's1' }] }],
  board: () => ({ floors: [], collections: [{ id: 'comms.attachments', dir: '/Users/example/files', items: [
    { id: 'photo.png', tag: 'photo', modifiedAt: 1, size: image.length },
    { id: 'page.html', tag: 'page', modifiedAt: 1, size: page.length },
  ] }] }),
  read: async (route: string, params: Record<string, string>, query: Record<string, string>) => {
    switch (route) {
      case 'tower/config': return { user: { name: 'Ada' } }
      case 'tower/titles/collection/<project>/<collection>': return []
      case 'tower/collection/<project>/<collection>/<item>': return params.item === 'page.html' ? page : { t: 'bytes', bytes: image }
      case 'tower/conversations/<id>': return [{ id: 'c', session: { id: 's1' }, turns: [
        { session: 's1', startedAt: 1000, prompt: 'prompt-body `/Users/example/private folder/notes.md`', answeredAt: 3500, answer: 'answer-body', steps: [] },
      ] }]
      case 'messaging/activity': return {
        messages: letters.filter(([, root]) => !query.thread || letters.some(([n, r]) => r === root && query.thread === 'm' + n)).map(([n, root, text]) => ({
          n, root, text, threadSize: root === 2 ? 3 : 1, at: new Date(n * 1000).toISOString(),
          home: 'channel:1', author: { name: 'REEF-24' }, reached: [],
        })), names: { 'channel:1': '#sample' },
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
  assert.ok(!text.includes('/Users/'))
  assert.equal(ledger.sources[0].paths.length, 2)
  assert.equal((await verbs!.markdown({ ...input, seal, title: 'Changed' }, ctx) as any).code, 'moved')
  const pinned = await verbs!.markdown({ ...input, sources: ['m2?pin=3&messages=2', 'm4'], paths: 'full' }, ctx) as any
  assert.doesNotMatch(pinned.text, /beta-body|delta-body/)
  assert.match(pinned.text, /Left out of this export/)
  assert.ok(pinned.text.includes('/Users/example/private folder/notes.md'))
  assert.equal(pinned.ledger.sources[1].pin, 3)
  const reply = await verbs!.markdown({ session: 'm2?messages=3' }, ctx) as any
  assert.doesNotMatch(reply.filename + reply.text, /First|alpha-body/)
  assert.match(reply.text, /beta-body/)
  assert.equal((await verbs!.markdown({ session: 'm99' }, ctx) as any).message, 'No message m99')
  assert.match((await verbs!.markdown({ session: 'm3' }, ctx) as any).message, /m3 is a reply in m2/)
})

test('the ledger describes the saved HTML and ZIP, including attachment bytes, online sites and credit', async () => {
  const { text, ledger, seal } = await verbs!.html(input, ctx) as any
  assert.equal((await verbs!.html({ ...input, seal }, ctx) as any).text, text)
  assert.equal(ledger.bytes, Buffer.byteLength(text))
  assert.ok(!text.includes('/Users/'))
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
