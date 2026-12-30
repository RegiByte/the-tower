import assert from 'node:assert/strict'
import { test } from 'node:test'
import { inTurns, insertPlace, keptWith, wordsAt } from '../src/shared/draft-insert.ts'
import type { Draft } from '../src/shared/subjects.ts'

const withAurelius: Draft = { t: 'kept', key: 'view.chat/input.draft.aurelius' }
const withFigaro: Draft = { t: 'kept', key: 'view.chat/input.draft.figaro' }
const hireForm: Draft = { t: 'open', key: 'spawn:3' }

test('text a tool hands back goes to the draft it was started in, never to the composer the user moved to', () => {
  const movedOn = [{ draft: withFigaro.key, focused: true }]
  assert.deepEqual(insertPlace(withAurelius, movedOn), { t: 'kept', key: withAurelius.key }, 'its composer closed: kept with its draft')
  const both = [{ draft: withFigaro.key, focused: true }, { draft: withAurelius.key, focused: false }]
  assert.deepEqual(insertPlace(withAurelius, both), { t: 'caret', at: 1 }, 'still open: at its own caret, though another has the focus')
  assert.deepEqual(insertPlace(withAurelius, []), { t: 'kept', key: withAurelius.key })
})

test('of two composers open on one draft, the one holding the focus takes the text', () => {
  const twice = [{ draft: withAurelius.key, focused: false }, { draft: withAurelius.key, focused: true }]
  assert.deepEqual(insertPlace(withAurelius, twice), { t: 'caret', at: 1 })
  assert.deepEqual(insertPlace(withAurelius, twice.map((c) => ({ ...c, focused: false }))), { t: 'caret', at: 0 })
})

test('a draft that lives only while its composer is open has nowhere to go once it closed', () => {
  assert.deepEqual(insertPlace(hireForm, [{ draft: 'spawn:4', focused: true }]), { t: 'closed' }, 'the form opened again is another draft')
  assert.deepEqual(insertPlace(hireForm, [{ draft: hireForm.key, focused: false }]), { t: 'caret', at: 0 })
})

test('handed-over words are set apart from the words they land beside', () => {
  assert.equal(wordsAt('', 0, 0, 'hello'), 'hello')
  assert.equal(wordsAt('say', 3, 3, 'hello'), ' hello')
  assert.equal(wordsAt('say ', 4, 4, 'hello'), 'hello')
  assert.equal(wordsAt('saythere', 3, 3, 'hello'), ' hello ')
  assert.equal(wordsAt('say there', 3, 4, 'hello'), ' hello ', 'over a selection, its ends read')
  assert.equal(wordsAt('line\n', 5, 5, 'hello'), 'hello')
})

test('a kept draft grows at its end, in the shape it was kept in', () => {
  assert.equal(keptWith(undefined, 'hello'), 'hello')
  assert.equal(keptWith(null, 'hello'), 'hello')
  assert.equal(keptWith('half typed', 'hello'), 'half typed hello')
  assert.deepEqual(keptWith({ text: 'see [File 1]', items: [{ marker: '[File 1]' }] }, 'hello'), { text: 'see [File 1] hello', items: [{ marker: '[File 1]' }] })
  assert.throws(() => keptWith(42, 'hello'), /neither text nor an object/)
})

test('inserts into one draft that overlap each read what the one before wrote, so none is lost', async () => {
  const kept = new Map<string, unknown>([['k', 'x']])
  const store = { get: async (key: string) => (await new Promise((r) => setTimeout(r, 5)), kept.get(key)), set: (key: string, value: unknown) => void kept.set(key, value) }
  const turn = inTurns()
  const append = (text: string) => turn('k', async () => store.set('k', keptWith(await store.get('k'), text)))
  await Promise.all([append('a'), append('b'), turn('other', async () => store.set('other', 'apart'))])
  assert.equal(kept.get('k'), 'x a b')
})
