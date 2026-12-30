/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'references',
  title: 'References in messages',
  about: 'Inline references in the words open what they name; sources sit under the words, a quote folding open in place. A gone one is struck and says so; a kind nothing knows is its words alone. Tab follows the reading order.',
  size: [760, 560],
  css: '#messages { height: 520px; }',
  html: () => '<div id="messages" data-view="comms/home"></div>',
  async wire(doc, win) {
    const { mount } = await import('/x/comms/home.js')
    const worker = { w: '20261229-053623-01bd', name: 'ORION-12', live: true, onDuty: true }
    const you = { w: 'user', name: 'You', live: true, onDuty: true }
    const at = new Date().toISOString()
    const ask = { n: 2, root: 2, at, home: 'channel:1', t: 'post', author: worker, text: 'The host restart ends every running session, so I will warn the floor an hour ahead.' }
    const passage = {
      n: 3, root: 2, re: 2, at, home: 'channel:1', t: 'reply', author: worker,
      text: 'About [this passage of m2, line 1](tower:message:2#L1)\n> The host restart ends every running session.\n\nAn hour is short: the migration runs about 90 minutes. Two hours?',
      subjects: [{ key: 'message:2', kind: 'message', name: 'm2', where: 'by ORION-12', open: 'tower m read m2' }],
    }
    const answer = {
      n: 4, root: 2, re: 3, at, home: 'channel:1', t: 'reply', author: you,
      text: "Agreed, two hours: [ORION-12](tower:card:20261229-053623-01bd)'s migration took 88 minutes. I'll change [the Risks line of the plan](tower:doc:lab/lab/notes/plan.md#L11). REL-42 [tracks it](tower:issues.issue:REL-42), and [the old plan](tower:doc:lab/lab/notes/old.md) is gone.",
      refs: [
        { t: 'subject', id: 'file:20261229-053623-01bd/lab/logs/migration.log#L1-2', quote: 'migrate: 41 tables\nmigrate: done in 88m 12s' },
        { t: 'subject', id: 'shown:20261229-053623-482e/1798522600137' },
        { t: 'subject', id: 'file:20261229-053623-01bd/lab/logs/old.log', quote: 'migrate: done in 61m' },
      ],
      subjects: [
        { key: 'card:20261229-053623-01bd', kind: 'card', name: 'ORION-12', open: 'tower agent ORION-12' },
        { key: 'doc:lab/lab/notes/plan.md', kind: 'doc', name: 'plan.md', open: '/lab/notes/plan.md' },
        { key: 'doc:lab/lab/notes/old.md', kind: 'doc', name: 'old.md', gone: 'no checkout holds it now' },
        { key: 'file:20261229-053623-01bd/lab/logs/migration.log', kind: 'file', name: 'migration.log', where: 'in ORION-12’s worktree', open: '/lab/.worktrees/orion/logs/migration.log' },
        { key: 'shown:20261229-053623-482e/1798522600137', kind: 'shown', name: 'Release plan', where: 'shown by VEGA-30', open: '/lab/notes/plan.md' },
        { key: 'file:20261229-053623-01bd/lab/logs/old.log', kind: 'file', name: 'old.log', where: 'in ORION-12’s worktree', gone: 'its worktree was removed' },
      ],
    }
    const thread = [ask, passage, answer]
    const channel = { name: 'releases', home: ask.home }
    const state = { get: async () => undefined, set() {}, on: () => () => {} }
    const tower = {
      store: state, messaging() {}, text: async () => '',
      async get(/** @type {string} */ path) {
        if (path.startsWith('messaging/locations')) return { locations: [{ n: 2, root: 2, home: ask.home, author: worker.w, peers: [] }] }
        if (path.startsWith('messaging/threads?')) return { total: 1 }
        if (path.startsWith('messaging/thread')) return { home: ask.home, messages: thread, names: {} }
        return { home: ask.home, messages: thread, names: {}, channels: [channel], last: 0, follows: [], followers: [] }
      },
    }
    const board = { extensions: [], floors: [], collections: [], adds: {} }
    Object.assign(win, { tower: { archive: async () => [], subscribe: (/** @type {Function} */ fn) => { fn(board); return () => {} } } })
    const ctx = /** @type {import('/lib/view.js').ViewCtx} */ (/** @type {unknown} */ ({
      tower, board, state, kit: { toast: console.error, display() {}, bus: { publish() {}, clear() {}, at() {} }, region: () => ({ update() {}, close() {} }) }, subject: { key: 'board' }, args: [ask.home, 'm2'],
    }))
    const host = doc.getElementById('messages')
    if (!host) throw new Error('Missing Messages host')
    await mount(host, ctx)
    return {}
  },
}
