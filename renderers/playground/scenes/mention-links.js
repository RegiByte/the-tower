import { fail } from '../checks.js'

/** Words a reader might link a message or channel in, each a message of its own: code, fences, links, formatting, tables, lists, html. */
const TEXTS = [
  'See m3 and #releases.',
  '`m2` in code, m2 in prose.\n\n```\nm4 in a fence\n```',
  '**m2** and _m3_ and ~~m5~~.',
  '| a | m2 |\n|---|---|\n| #releases | `m3` |',
  '- m3\n- [m4](https://example.com/m5) and m5',
  '> quoted m2\n\nafter the quote m4',
  'x.m2 m2. (m3) m99 #nope, #releases,',
  '<b>m2</b> and \\#releases and m3',
  'one line\nm4 after a break',
]

/** The one case the read counts that a reader leaves as text: an escaped character just before the number. */
const RESIDUE = '&amp;m2 stays text'

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'mention-links',
  title: 'Mention links in messages',
  about: 'A message links `m412` and `#channel` exactly where `referencedIn` reads them, the definition `messaging/refs` counts mentions by: outside code, fences and links, only a message or a channel there is.',
  size: [760, 640],
  css: '#messages { height: 600px; }',
  html: () => '<div id="messages" data-view="comms/home"></div>',
  async wire(doc, win) {
    const { mount } = await import('/x/comms/home.js')
    const { referencedIn } = await import('/lib/view.js')
    const author = { w: '20261229-053623-01bd', name: 'ORION-12', live: true, onDuty: true }
    const at = new Date().toISOString()
    const home = 'channel:1'
    const messages = [...TEXTS, RESIDUE].map((text, i) => ({ n: i + 2, root: i + 2, at, home, t: 'post', author, text }))
    const numbers = new Set(messages.map((m) => m.n))
    const channel = { name: 'releases', home }
    const state = { get: async () => undefined, set() {}, on: () => () => {} }
    const tower = {
      store: state, messaging() {}, text: async () => '',
      async get(/** @type {string} */ path) {
        if (path.startsWith('messaging/locations')) {
          const ids = new URLSearchParams(path.slice(path.indexOf('?'))).get('ids')?.split(',').map(Number) ?? []
          return { locations: ids.filter((n) => numbers.has(n)).map((n) => ({ n, root: n, home, author: author.w, peers: [] })) }
        }
        if (path.startsWith('messaging/threads?')) return { total: messages.length }
        return { home, messages, names: {}, channels: [channel], last: 0, follows: [], followers: [] }
      },
    }
    const board = { extensions: [], floors: [], collections: [], adds: {} }
    Object.assign(win, { tower: { archive: async () => [], subscribe: (/** @type {Function} */ fn) => { fn(board); return () => {} } } })
    const ctx = /** @type {import('/lib/view.js').ViewCtx} */ (/** @type {unknown} */ ({
      tower, board, state, kit: { toast: console.error, display() {}, bus: { publish() {}, clear() {}, at() {} }, region: () => ({ update() {}, close() {} }) }, subject: { key: 'board' }, args: [home],
    }))
    const host = doc.getElementById('messages')
    if (!host) throw new Error('Missing Messages host')
    await mount(host, ctx)

    /** What `referencedIn` reads in a message's words that names a message or channel there is, as the words a reader sees. */
    const read = (/** @type {string} */ text) => {
      const { messages: ns, channels } = referencedIn(text)
      return [...ns.filter((n) => numbers.has(n)).map((n) => `m${n}`), ...channels.filter((c) => c === channel.name).map((c) => `#${c}`)].sort()
    }
    /** The message and channel links Messages drew in message `n`'s words. */
    const drawn = (/** @type {number} */ n) => [...(host.querySelector(`.msg[data-row="${n}"]`)?.querySelectorAll('a.mention') ?? [])].map((a) => a.textContent ?? '').sort()
    const until = async (/** @type {() => unknown} */ ok, /** @type {string} */ what) => {
      for (let i = 0; i < 100 && !ok(); i++) await new Promise((r) => setTimeout(r, 50))
      if (!ok()) fail(`${what} should be drawn`, {})
    }

    /** Every message draws as links exactly what `referencedIn` reads in it; the escaped case alone is counted and left as text. */
    const agree = async () => {
      await until(() => drawn(2).length, 'the first message’s links')
      const apart = messages.filter((m) => m.text !== RESIDUE).flatMap((m) => {
        const [want, got] = [read(m.text), drawn(m.n)]
        return JSON.stringify(want) === JSON.stringify(got) ? [] : [{ text: m.text, read: want, drawn: got }]
      })
      if (apart.length) fail('the links drawn should be what referencedIn reads', apart)
      const residue = messages.at(-1)
      if (!residue || drawn(residue.n).length || !read(residue.text).length) fail('an escaped character before m2 should be read and left as text', { read: residue && read(residue.text), drawn: residue && drawn(residue.n) })
      return messages.map((m) => ({ n: m.n, links: drawn(m.n) }))
    }
    // Checked as the scene wires, so `test:playground`, which every pull request must pass, fails on a disagreement.
    await agree()
    return { agree }
  },
}
