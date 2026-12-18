import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setImmediate as tick } from 'node:timers/promises'
import { followPage, type Watch } from '../src/page-versions.ts'
import type { VersionMsg } from '../src/shared/shelf-page.ts'

/**
 * Watches by path as the tower's do, each settling a tick after it is asked for: the files' times, the listeners of
 * each, `change` to say one changed, and how many watches are open.
 */
const fakeWatches = (times: Record<string, number | null>, refuse: ReadonlySet<string> = new Set()) => {
  const listeners = new Map<string, Set<(msg: VersionMsg) => void>>()
  let open = 0
  const watch: Watch = async (file, send) => {
    await tick()
    if (refuse.has(file)) throw new Error(`no watch of ${file}`)
    const set = listeners.get(file) ?? new Set()
    listeners.set(file, set)
    set.add(send)
    open += 1
    send({ t: 'version', modifiedAt: times[file] ?? null })
    return () => {
      set.delete(send)
      open -= 1
    }
  }
  const change = (file: string, at: number | null) => {
    times[file] = at
    for (const send of listeners.get(file) ?? []) send({ t: 'version', modifiedAt: at })
  }
  const fail = (file: string) => {
    for (const send of listeners.get(file) ?? []) send({ t: 'error', message: `The watch of ${file} stopped` })
  }
  return { watch, change, fail, open: () => open }
}

const settle = async () => {
  for (let i = 0; i < 20; i++) await tick()
}

test('a page\'s version is the latest of its own and its files\', and a burst of one save is said once', async () => {
  const files = Array.from({ length: 8 }, (_, i) => `/p/m${i}.js`)
  const w = fakeWatches(Object.fromEntries([['/p/index.html', 100], ...files.map((f) => [f, 50])]))
  const said: VersionMsg[] = []
  const stop = await followPage('/p/index.html', async () => files, w.watch, (m) => said.push(m))
  assert.deepEqual(said, [{ t: 'version', modifiedAt: 100 }])
  for (const f of files) w.change(f, 200)
  await settle()
  assert.deepEqual(said, [{ t: 'version', modifiedAt: 100 }, { t: 'version', modifiedAt: 200 }])
  stop()
  assert.equal(w.open(), 0)
})

test('a file deleted and written again keeps its watch, and both changes are said', async () => {
  const w = fakeWatches({ '/p/index.html': 100, '/p/store.js': 150 })
  const said: (number | null)[] = []
  const stop = await followPage('/p/index.html', async () => ['/p/store.js'], w.watch, (m) => m.t === 'version' && said.push(m.modifiedAt))
  w.change('/p/store.js', null)
  await settle()
  w.change('/p/store.js', 300)
  await settle()
  assert.deepEqual(said, [150, 100, 300])
  stop()
  assert.equal(w.open(), 0)
})

test('a file older than the page deleted, or put back as it was, is a version all the same, said by a time not said last', async () => {
  const w = fakeWatches({ '/p/index.html': 200, '/p/store.js': 150 })
  const said: (number | null)[] = []
  const stop = await followPage('/p/index.html', async () => ['/p/store.js'], w.watch, (m) => m.t === 'version' && said.push(m.modifiedAt))
  w.change('/p/store.js', null)
  await settle()
  w.change('/p/store.js', 150)
  await settle()
  assert.equal(said.length, 3, 'each change to what the page is made of is said')
  assert.equal(said[0], 200)
  for (const [i, at] of said.entries()) if (i) assert.notEqual(at, said[i - 1], 'never the time said last, which a viewer passes over')
  stop()
  assert.equal(w.open(), 0)
})

test('a file whose watch ends is let go with nothing said of it, and followed again on the page\'s next change; the page\'s own watch ending ends the stream, with no path', async () => {
  let files = ['/p/lib/deep.js']
  const w = fakeWatches({ '/p/index.html': 100, '/p/lib/deep.js': 110 })
  const said: VersionMsg[] = []
  const stop = await followPage('/p/index.html', async () => files, w.watch, (m) => said.push(m))
  files = []
  w.fail('/p/lib/deep.js')
  await settle()
  assert.ok(said.every((m) => m.t === 'version'), 'a module\'s folder removed is no error of the page')
  assert.equal(w.open(), 1, 'the page alone, while the module\'s folder is gone')
  files = ['/p/lib/deep.js']
  w.change('/p/index.html', 400)
  await settle()
  assert.equal(w.open(), 2, 'the page\'s next change follows the module again')
  w.change('/p/lib/deep.js', 500)
  await settle()
  assert.equal((said.at(-1) as VersionMsg & { modifiedAt: number }).modifiedAt, 500)
  w.fail('/p/index.html')
  await settle()
  const end = said.at(-1) as VersionMsg
  assert.ok(end.t === 'error', 'the page\'s own watch ending ends the stream')
  assert.ok(!(end as { message: string }).message.includes('/p/'), 'no path in what a viewer may toast')
  assert.equal(w.open(), 0, 'the stream ended: nothing left watched')
  stop()
})

test('a file the page drops is no longer watched, and one it comes to need is', async () => {
  let files = ['/p/a.js']
  const w = fakeWatches({ '/p/index.html': 100, '/p/a.js': 110, '/p/b.js': 120 })
  const stop = await followPage('/p/index.html', async () => files, w.watch, () => {})
  assert.equal(w.open(), 2)
  files = ['/p/b.js']
  w.change('/p/index.html', 130)
  await settle()
  assert.equal(w.open(), 2)
  w.change('/p/a.js', 500)
  w.change('/p/b.js', 140)
  await settle()
  stop()
  assert.equal(w.open(), 0)
})

test('opened and closed back to back, with changes during the first pass, a page leaves no watch open', async () => {
  const w = fakeWatches({ '/p/index.html': 100, '/p/a.js': 110, '/q/b.js': 120 })
  for (let i = 0; i < 50; i++) {
    const opening = followPage('/p/index.html', async () => ['/p/a.js', '/q/b.js'], w.watch, () => {})
    await tick()
    await tick()
    w.change('/p/index.html', 100 + i)
    w.change('/p/a.js', 110 + i)
    const stop = await opening
    stop()
    await settle()
  }
  assert.equal(w.open(), 0)
})

test('a page whose first watch can\'t be made leaves nothing watched', async () => {
  const w = fakeWatches({ '/p/index.html': 100, '/p/a.js': 110 }, new Set(['/q/b.js']))
  await assert.rejects(followPage('/p/index.html', async () => ['/p/a.js', '/q/b.js'], w.watch, () => {}), /no watch of \/q\/b\.js/)
  assert.equal(w.open(), 0)
})
