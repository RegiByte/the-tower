import assert from 'node:assert/strict'
import { test } from 'node:test'
import { entryOf, placeIn, type HistoryEntry, type HistoryWindow } from '../src/shared/history.ts'

/** A tab's history as a browser keeps it: entries of a state and a URL, popstate on a traversal or a hash typed, hashchange too when the hash moves. */
const tab = (url = '/r/phone/') => {
  const entries: { state: unknown; url: string }[] = [{ state: null, url }]
  let at = 0
  const listeners = new Map<string, Set<() => void>>()
  const fire = (type: string) => listeners.get(type)?.forEach((fn) => fn())
  const resolve = (u: string | URL | null | undefined) => (u ? (String(u).startsWith('#') ? `${entries[at].url.split('#')[0]}${u}` : String(u)) : entries[at].url)
  const hashOf = (u: string) => (u.includes('#') ? u.slice(u.indexOf('#')) : '')
  const win: HistoryWindow = {
    history: {
      get state() {
        return entries[at].state
      },
      pushState: (state, _, u) => void (entries.splice(at + 1), entries.push({ state, url: resolve(u) }), at++),
      replaceState: (state, _, u) => void (entries[at] = { state, url: resolve(u) }),
      back: () => {
        if (!at) return
        const was = hashOf(entries[at].url)
        at--
        fire('popstate')
        if (hashOf(entries[at].url) !== was) fire('hashchange')
      },
    },
    location: {
      get pathname() {
        return entries[at].url.split('#')[0]
      },
      search: '',
      get hash() {
        return hashOf(entries[at].url)
      },
    },
    addEventListener: (type, fn) => void listeners.set(type, (listeners.get(type) ?? new Set()).add(fn)),
    removeEventListener: (type, fn) => void listeners.get(type)?.delete(fn),
    document: { addEventListener: () => {}, removeEventListener: () => {}, visibilityState: 'visible' },
  }
  /** The viewer types a hash in the bar: an entry with no state. */
  const typed = (hash: string) => (entries.splice(at + 1), entries.push({ state: null, url: `${url}${hash}` }), at++, fire('popstate'), fire('hashchange'))
  return { win, typed, url: () => entries[at].url, fire }
}

test('history: a pushed screen keeps what the one left kept, and Back finds it there; Back on the opened entry goes home', () => {
  const t = tab()
  let scroll = 0
  const moves: HistoryEntry[] = []
  const place = placeIn(t.win, () => ({ scroll }), (e) => moves.push(e))
  assert.equal(place.entry().own, false)
  let homes = 0
  place.back(() => homes++)
  assert.equal(homes, 1, 'the entry the renderer opened on is not its own')
  place.push('#shelf')
  scroll = 1500
  place.push('#d/doc')
  scroll = 0
  place.back(() => homes++)
  assert.equal(t.url(), '/r/phone/#shelf')
  assert.equal(place.view('scroll'), 1500)
  assert.equal(moves.at(-1)?.own, true)
  assert.equal(moves.length, 3, 'two pushes and one Back, each heard once')
  place.back(() => homes++)
  assert.equal(t.url(), '/r/phone/')
  assert.equal(homes, 1)
})

test('history: a hash typed is an entry of its own; naming a screen in place keeps its entry; pushing home drops the hash', () => {
  const t = tab()
  const place = placeIn(t.win, () => ({}), () => {})
  t.typed('#w/A')
  assert.equal(place.entry().own, true)
  place.replace('#d/doc~a.md')
  assert.equal(t.url(), '/r/phone/#d/doc~a.md')
  assert.equal(place.entry().own, true)
  place.push('#d/doc~a.md')
  place.push('')
  assert.equal(t.url(), '/r/phone/')
  place.back(() => assert.fail('the typed entry is the renderer\'s own'))
  assert.equal(t.url(), '/r/phone/#d/doc~a.md', 'a push to the screen stood on adds no entry')
})

test('history: a sheet is an entry of its own, closed by Back and by closing it, and the state of others is kept', () => {
  const t = tab()
  t.win.history.replaceState({ theirs: 1 }, '')
  const place = placeIn(t.win, () => ({}), () => {})
  assert.deepEqual((t.win.history.state as { theirs: number }).theirs, 1)
  place.openSheet('outline')
  assert.equal(place.entry().sheet, 'outline')
  place.back(() => assert.fail('a sheet is closed, never left for home'))
  assert.equal(place.entry().sheet, undefined)
  place.openSheet('outline')
  place.closeSheet()
  assert.equal(entryOf(t.win.history.state)?.sheet, undefined)
})
