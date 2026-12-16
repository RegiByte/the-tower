import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Draft, type DraftIo, edit, follow, leave, newDraft } from '../extensions/drafts/client/drafts.ts'

/** A draft open in an editor whose file a worker took: every read and write of it says it is gone, and a new one can be made. */
const opened = (): { d: Draft; io: DraftIo; created: string[] } => {
  const created: string[] = []
  const gone = Object.assign(new Error('gone'), { code: 'not_found' })
  const call = (verb: string, body: { content?: string }) =>
    verb === 'collection/create' ? (created.push(body.content!), Promise.resolve({ t: 'created', id: 'b.md', modifiedAt: 2 })) : Promise.reject(gone)
  return { d: { ...newDraft('p'), id: 'a.md', text: 'first', saved: 'first', modifiedAt: 1 }, io: { call, read: () => Promise.reject(gone), failed: assert.fail } as unknown as DraftIo, created }
}

test('a draft gone under an editor: unsaved words become a new draft, once, and an unedited one is gone', async () => {
  const typing = opened()
  edit(typing.d, 'first, and more')
  assert.deepEqual(await Promise.all([follow(typing.io, typing.d, undefined), follow(typing.io, typing.d, undefined)]), ['apart', 'same'])
  assert.deepEqual([typing.d.id, typing.created], ['b.md', ['first, and more']])
  const reading = opened()
  assert.equal(await follow(reading.io, reading.d, undefined), 'gone')
  assert.deepEqual(reading.created, [])
})

test('an editor closed on unsaved words before the board says its draft is gone keeps them', async () => {
  const { d, io, created } = opened()
  edit(d, 'typed last')
  assert.equal(await leave(io, d), true)
  assert.deepEqual(created, ['typed last'])
})
