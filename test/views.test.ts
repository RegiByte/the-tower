import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Board, Card, CardShown } from '../src/bridge/board.ts'
import { mediaTypeOf } from '../src/shared/media.ts'
import { KIT_MEMBERS, type Region } from '../src/shared/regions.ts'
import { ADDRESS_TYPE, directSubject, fileSubject, linesAt, linesSubject, messageSubject, shownSubject, subjectAt, threadSubject, type Subject } from '../src/shared/subjects.ts'
import { CORE_VIEWS, coreViewOf, declaredLayout, displayed, hashOf, layoutOf, locationOf, offeredIn, pickView, shownOf, viewOn, type Location, type Placing, type View } from '../src/shared/views.ts'

const board = { openWith: {}, floors: [{ id: 'p', cards: [{ id: 'w1', shown: [{ kind: 'file', at: 100, target: 'a.md' }, { kind: 'file', at: 200, target: 'a.md' }] }] }] } as unknown as Board

test('views: a location is written by the grammar and read back, every key and arg one segment, ; only before the pane', () => {
  const locations: Location[] = [
    { view: 'grid/grid', subject: 'floor:lab' },
    { view: 'grid/grid' },
    { view: 'tower/card', subject: 'card:20261027-014724-52e9', pane: { view: 'tower/document', subject: 'shown:20261027-014724-52e9/1761529200000' } },
    { view: 'tower/card', subject: 'card:w1', pane: { view: 'tower/changes' } },
    { view: 'tower/shelf', subject: 'shelf:tower/2', args: ['research/spec.html'] },
    { view: 'x/y', subject: 'item.notes:p/a;b#c/d e.md', args: ['1', 'two/;three'] },
    { view: 'tower/card', subject: 'card:w1', pane: { view: 'files/explorer', subject: 'card:w1', shows: 'file:w1/r/docs/a;b#c.md' } },
    { view: 'tower/card', subject: 'card:w1', pane: { view: 'files/explorer', subject: 'card:w1', shows: 'file:w1/r/a.md', args: ['install/;x'] } },
  ]
  for (const l of locations) assert.deepEqual(locationOf(hashOf(l), board), l, hashOf(l))
  assert.equal(hashOf({ view: 'grid/grid', subject: 'floor:lab' }), '#v/grid/grid/floor%3Alab')
  assert.equal(hashOf(locations[2]), '#v/tower/card/card%3A20261027-014724-52e9;tower/document/shown%3A20261027-014724-52e9%2F1761529200000')
  assert.equal(hashOf(locations[4]), '#v/tower/shelf/shelf%3Atower%2F2/research%2Fspec.html')
  assert.equal(hashOf(locations[7]), '#v/tower/card/card%3Aw1;files/explorer/card%3Aw1/file%3Aw1%2Fr%2Fa.md/install%2F%3Bx')
  assert.deepEqual(shownOf(locations[7].pane as { view: string; shows: string; args?: string[] }, 'p'), { kind: 'file', key: 'file:w1/r/a.md', project: 'p', value: { fragment: 'install/;x' } })
  assert.equal(locationOf('', board), undefined)
  assert.equal(locationOf('#v/grid', board), undefined)
})

test("views: a worker's short form names its card and tab, a showing by its target's latest; the floor forms of 1.x name none of their views", () => {
  const cards: [string, Location][] = [
    ['#w1', { view: 'tower/card', subject: 'card:w1' }],
    ['#w1/changes', { view: 'tower/card', subject: 'card:w1', pane: { view: 'tower/changes' } }],
    ['#w1/screen', { view: 'tower/card', subject: 'card:w1', pane: { view: 'tower/terminal' } }],
    ['#w1/shown%3Aa.md', { view: 'tower/card', subject: 'card:w1', pane: { view: 'tower/document', subject: 'shown:w1/200' } }],
  ]
  for (const [hash, location] of cards) assert.deepEqual(locationOf(hash, board), location, hash)
  const floors: [string, Location][] = [
    ['#shelf/p/2/docs%2Fa.md', { view: 'tower/shelf', subject: 'shelf:p/2', args: ['docs/a.md'] }],
    ['#shelf/p/2', { view: 'tower/shelf', subject: 'shelf:p/2' }],
    ['#draft/p', { view: 'drafts/editor', subject: 'collection:p/drafts' }],
    ['#draft/p/d%201.md', { view: 'drafts/editor', subject: 'item.drafts:p/d 1.md' }],
    ['#kept/p/notes', { view: 'tower/collection', subject: 'collection:p/notes' }],
    ['#kept/p/notes/n%2F1.md', { view: 'tower/document', subject: 'item.notes:p/n/1.md' }],
    ['#archive/p', { view: 'tower/archive', subject: 'floor:p' }],
    ['#policies/p', { view: 'policies/policies', subject: 'floor:p' }],
  ]
  for (const [hash, location] of floors) {
    assert.notEqual(locationOf(hash, board)?.view, location.view, hash)
    assert.deepEqual(locationOf(hashOf(location), board), location, hashOf(location))
  }
  for (const hash of ['#shelf/p/2', '#kept/p/notes', '#draft/p/d.md']) assert.equal(locationOf(hash, board), undefined, hash)
})

test('views: an item is drawn by the view accepting its type most specifically, the owner first, the fallback last', () => {
  const board = { openWith: {}, floors: [{ id: 'p', collections: [{ id: 'drafts', by: 'drafts' }, { id: 'notes' }] }] } as unknown as Board
  const editor: View = { id: 'drafts/editor', cap: 'drafts', on: ['item.drafts'], accepts: ['text/markdown'], scales: ['pane'], words: { label: 'Draft' } }
  const wide: View = { id: 'x/any', cap: 'x', on: ['item.*'], accepts: ['text/*'], scales: ['pane'], words: { label: 'Any' } }
  const offered = [...CORE_VIEWS, editor, wide]
  const item = (collection: string, id: string) => ({ kind: `item.${collection}`, key: `item.${collection}:p/${id}`, project: 'p', value: { collection, project: 'p', id, type: mediaTypeOf(id) } }) as Subject
  const pick = (collection: string, id: string, order?: string[]) => pickView(board, offered.filter((v) => viewOn(v.on, item(collection, id))), order, item(collection, id))?.id
  assert.equal(pick('notes', 'a.md'), 'tower/document')
  assert.equal(pick('notes', 'a.py'), 'tower/text')
  assert.equal(pick('notes', 'a.jsonl'), 'tower/text')
  assert.equal(pick('notes', 'a.png'), 'tower/image')
  assert.equal(pick('notes', 'a.htm'), 'tower/html')
  assert.equal(pick('notes', 'a.bin'), 'tower/file')
  assert.equal(pick('drafts', 'a.md'), 'drafts/editor')
  assert.equal(pick('notes', 'a.md', ['x/any']), 'x/any')
  assert.equal(coreViewOf('text/markdown').id, 'tower/document')
  assert.equal(coreViewOf('application/octet-stream').id, 'tower/file')
})

test('views: a file of a checkout is drawn by the views by type, a view for a type first in the order takes it over', () => {
  const board = { openWith: {}, floors: [{ id: 'p', collections: [] }] } as unknown as Board
  const code: View = { id: 'files/code', cap: 'files', on: ['file'], accepts: ['text/plain'], scales: ['pane'], words: { label: 'Code' } }
  const pick = (path: string, type: string, order?: string[]) => {
    const at = fileSubject({ card: 'w1', project: 'p', repo: 'r', path, file: `/r/${path}`, text: `files/raw/${path}`, type })
    return pickView(board, [...CORE_VIEWS, code].filter((v) => viewOn(v.on, at)), order, at)?.id
  }
  assert.equal(pick('a.md', 'text/markdown', ['files/code']), 'tower/document')
  assert.equal(pick('a.ts', 'text/plain', ['files/code']), 'files/code')
  assert.equal(pick('a.html', 'text/html', ['files/code']), 'tower/html')
  assert.equal(pick('a.png', 'image/png', ['files/code']), 'tower/image')
  assert.equal(pick('a.mp4', 'video/mp4', ['files/code']), 'tower/video')
  assert.equal(pick('a.pdf', 'application/pdf', ['files/code']), 'tower/pdf')
  assert.equal(pick('a.bin', 'application/octet-stream', ['files/code']), 'tower/file')
})

test("views: the user's pick for a type outranks a region's order, and a pick the region can't draw falls through to it", () => {
  const code: View = { id: 'files/code', cap: 'files', on: ['file'], accepts: ['text/plain'], scales: ['pane'], words: { label: 'Code' } }
  const at = fileSubject({ card: 'w1', project: 'p', repo: 'r', path: 'a.txt', file: '/r/a.txt', text: 'files/raw/a.txt', type: 'text/plain' })
  const pick = (openWith: Record<string, string>) =>
    pickView({ openWith, floors: [{ id: 'p', collections: [] }] } as unknown as Board, [...CORE_VIEWS, code].filter((v) => viewOn(v.on, at)), ['files/code'], at)?.id
  assert.equal(pick({}), 'files/code')
  assert.equal(pick({ 'text/plain': 'tower/text' }), 'tower/text')
  assert.equal(pick({ 'text/plain': 'mdp/preview' }), 'files/code')
  assert.equal(pick({ 'text/plain': 'tower/image' }), 'files/code')
})

test("views: a worker's showing is drawn by the views by type, an address by tower/link; a user's view for a type takes it over by the order", () => {
  const board = { openWith: {}, floors: [{ id: 'p', collections: [] }] } as unknown as Board
  const card = { id: 'w1', project: 'p' } as unknown as Card
  const mine: View = { id: 'mine/markdown', cap: 'mine', on: ['shown'], accepts: ['text/markdown'], scales: ['pane'], words: { label: 'Mine' } }
  const wasm: View = { id: 'mine/wasm', cap: 'mine', on: ['shown'], accepts: ['application/wasm'], scales: ['pane'], words: { label: 'Wasm' } }
  const offered = [...CORE_VIEWS, mine, wasm]
  const pick = (s: Partial<CardShown>, order?: string[]) => {
    const at = shownSubject(card, { at: 1, session: 'w1', ...s } as CardShown)
    return pickView(board, offered.filter((v) => viewOn(v.on, at)), order, at)?.id
  }
  assert.equal(pick({ kind: 'file', target: '/r/a.md' }), 'tower/document')
  assert.equal(pick({ kind: 'file', target: '/r/a.txt' }), 'tower/text')
  assert.equal(pick({ kind: 'file', target: '/r/a.html' }), 'tower/html')
  assert.equal(pick({ kind: 'file', target: '/r/a.svg' }), 'tower/image')
  assert.equal(pick({ kind: 'file', target: '/r/a.mp4' }), 'tower/video')
  assert.equal(pick({ kind: 'file', target: '/r/a.pdf' }), 'tower/pdf')
  assert.equal(pick({ kind: 'file', target: '/r/a.bin' }), 'tower/file')
  assert.equal(pick({ kind: 'url', target: 'http://localhost:5173/' }), 'tower/link')
  assert.equal(pick({ kind: 'link', target: 'https://example.com/' }), 'tower/link')
  assert.equal(pick({ kind: 'file', target: '/r/a.md' }, ['tower/terminal', 'mine/markdown']), 'mine/markdown')
  assert.equal(pick({ kind: 'url', target: 'http://localhost:5173/' }, ['mine/markdown']), 'tower/link', 'an order taking markdown leaves addresses alone')
  assert.equal(pick({ kind: 'url', target: 'http://localhost:5173/' }, ['tower/text']), 'tower/text', 'an address is text: an order taking text/* draws it as its text')
  assert.equal(pick({ kind: 'file', target: '/r/a.wasm' }), 'mine/wasm', 'a type only the fallback covered is taken by installing a view for it')
  assert.deepEqual(shownSubject(card, { kind: 'url', at: 1, session: 'w1', target: 'http://localhost:5173/' }).value, { kind: 'url', at: 1, session: 'w1', target: 'http://localhost:5173/', card: 'w1', project: 'p', body: 'http://localhost:5173/', type: ADDRESS_TYPE })
})

test('views: a view on collection.<id> is on that one collection, as one on item.* is on every item', () => {
  const drafts = { kind: 'collection', value: { id: 'drafts' } }
  assert.ok(viewOn(['collection.drafts'], drafts))
  assert.ok(!viewOn(['collection.drafts'], { kind: 'collection', value: { id: 'games' } }))
  assert.ok(viewOn(['collection'], drafts))
  assert.ok(viewOn(['item.*'], { kind: 'item.games', value: {} }))
})

test("views: a floor's trays offer views at row only, the collection's owner's on that one collection first, tower/tray the rest", () => {
  const collection = (id: string, by?: string) => ({ id, label: id, dir: `/c/${id}`, items: [], ...(by && { by }) })
  const board = { openWith: {}, floors: [{ id: 'p', cards: [], collections: [collection('drafts', 'drafts'), collection('games')] }], extensions: [] } as unknown as Board
  const tray: View = { id: 'drafts/tray', cap: 'drafts', on: ['collection.drafts'], scales: ['row'], words: { label: 'Drafts' } }
  const editor: View = { id: 'drafts/editor', cap: 'drafts', on: ['item.drafts', 'collection.drafts'], accepts: ['text/markdown'], scales: ['pane'], words: { label: 'Draft' } }
  const views = [...CORE_VIEWS, editor, tray]
  const trays: Region = { id: 'floor.trays', subject: 'collection', holds: ['views'], scale: 'row', arity: 'one' }
  const main: Region = { id: 'board.main', subject: 'board', holds: ['views'], scale: 'pane', arity: 'one' }
  const pick = (region: Region, key: string, order?: string[]) => {
    const at = subjectAt(board, key)!
    return pickView(board, offeredIn(views, region, {}, KIT_MEMBERS, at), order, at)?.id
  }
  assert.equal(pick(trays, 'collection:p/drafts'), 'drafts/tray', "the owner's view on its own collection beats the core's")
  assert.equal(pick(trays, 'collection:p/games'), 'tower/tray')
  assert.equal(pick(trays, 'collection:p/drafts', ['tower/tray']), 'tower/tray', 'an order takes the owner over')
  assert.equal(pick(main, 'collection:p/drafts'), 'drafts/editor', 'the main pane offers no tray, and picks the owner there too')
  assert.equal(pick(main, 'collection:p/games'), 'tower/collection')
})

test("views: the layout takes each field from the highest layer that sets it; hidden is the union less what a higher layer orders", () => {
  const layout = layoutOf(
    { 'floor.section': { hidden: ['policies/policies'] }, 'card.panes': { order: ['a/a'] } },
    { 'card.panes': { order: ['b/b'], options: { 'b/b': { x: 1 } } } },
    { 'floor.section': { order: ['grid/grid'] }, 'card.panes': { options: { 'c/c': { y: 2 } } } },
  )
  assert.deepEqual(layout['floor.section'], { order: ['grid/grid'], hidden: ['policies/policies'] })
  assert.deepEqual(layout['card.panes'], { order: ['b/b'], options: { 'b/b': { x: 1 }, 'c/c': { y: 2 } } })
  assert.deepEqual(layoutOf({ r: { hidden: ['v/v'] } }, {}, { r: { order: ['v/v'] } }).r, { order: ['v/v'] })
  const declaring = { extensions: [{ state: 'started', views: [], commands: [], layout: { 'file.open': { order: ['files/code'], hidden: ['tower/text'] } } }, { state: 'failed', views: [], commands: [], layout: { 'x.y': { order: ['x/x'] } } }] } as unknown as Board
  assert.deepEqual(declaredLayout(declaring, { 'card.panes': { order: ['a/a'] } }), { 'file.open': { order: ['files/code'], hidden: ['tower/text'] }, 'card.panes': { order: ['a/a'] } }, "a started extension's region defaults lie under the renderer's own")
  assert.deepEqual(layoutOf(declaredLayout(declaring, {}), { 'file.open': { order: ['tower/text'] } }, undefined)['file.open'], { order: ['tower/text'] }, 'a higher layer orders a view the default hid')
})

test('views: a view and a command are hidden in the regions they opt out of, until the config or the viewer orders or pins them there', () => {
  const extension = (cap: string, state: string) => ({ provides: cap, state, views: [{ id: `${cap}/view`, optsOut: ['floor.section'] }, { id: `${cap}/other` }], commands: [{ name: 'open', optsOut: ['board.sign', 'floor.section'] }, { name: 'run' }] })
  const board = { extensions: [extension('a', 'started'), extension('b', 'started'), extension('c', 'failed')] } as unknown as Board
  const declared = declaredLayout(board, { 'board.sign': { hidden: ['x/x'] } })
  assert.deepEqual(declared, { 'floor.section': { hidden: ['a/view', 'a/open', 'b/view', 'b/open'] }, 'board.sign': { hidden: ['a/open', 'b/open', 'x/x'] } })
  assert.deepEqual(layoutOf(declared, { 'board.sign': { pinned: ['a/open'] } }, { 'floor.section': { order: ['b/view'] } }), {
    'floor.section': { order: ['b/view'], hidden: ['a/view', 'a/open', 'b/open'] },
    'board.sign': { pinned: ['a/open'], hidden: ['b/open', 'x/x'] },
  })
})

test('views: display places a card on its worker view, its children in its tabs, and a view showing cards on the floor', () => {
  const card = { id: 'w1', project: 'p', conversations: [{ id: 'c1' }], shown: [{ kind: 'file', at: 100, target: 'a.md' }, { kind: 'url', at: 200, target: 'http://localhost:5173/' }, { kind: 'file', at: 300, target: 'notes.txt' }] }
  const board = { openWith: {}, floors: [{ id: 'p', cards: [card], collections: [] }], extensions: [] } as unknown as Board
  const grid: View = { id: 'grid/grid', cap: 'grid', on: ['floor', 'board'], shows: ['card'], scales: ['pane'], words: { label: 'Grid' } }
  const main: Region = { id: 'board.main', subject: 'board', holds: ['views'], scale: 'pane', arity: 'one' }
  const panes: Region = { id: 'card.panes', subject: 'card', holds: ['views'], scale: 'pane', arity: 'tabs' }
  const p: Placing = { board, views: [...CORE_VIEWS, grid], regions: [main, panes], layout: {}, kit: KIT_MEMBERS, main }
  const at = (key: string, view?: string) => displayed(p, subjectAt(board, key)!, view)
  assert.deepEqual(at('card:w1'), { view: 'tower/card', subject: 'card:w1' })
  assert.deepEqual(at('card:w1', 'tower/changes'), { view: 'tower/card', subject: 'card:w1', pane: { view: 'tower/changes', subject: 'card:w1' } })
  assert.deepEqual(at('conversation:c1'), { view: 'tower/card', subject: 'card:w1', pane: { view: 'tower/brief', subject: 'card:w1', shows: 'conversation:c1' } })
  assert.deepEqual(at('shown:w1/100'), { view: 'tower/card', subject: 'card:w1', pane: { view: 'tower/document', subject: 'shown:w1/100' } })
  assert.deepEqual(at('shown:w1/200'), { view: 'tower/card', subject: 'card:w1', pane: { view: 'tower/link', subject: 'shown:w1/200' } })
  assert.deepEqual(at('shown:w1/300'), { view: 'tower/card', subject: 'card:w1', pane: { view: 'tower/text', subject: 'shown:w1/300' } })
  assert.deepEqual(at('shown:w1/100', 'tower/text'), { view: 'tower/card', subject: 'card:w1', pane: { view: 'tower/text', subject: 'shown:w1/100' } })
  assert.deepEqual(at('card:w1', 'grid/grid'), { view: 'grid/grid', subject: 'floor:p' })
  const explorer: View = { id: 'files/explorer', cap: 'files', on: ['card'], shows: ['file'], scales: ['pane', 'cell'], needs: ['region', 'toast'], words: { label: 'Files' } }
  const withExplorer: Placing = { ...p, views: [...CORE_VIEWS, explorer] }
  const file = fileSubject({ card: 'w1', project: 'p', repo: 'r', path: 'PRINCIPLES.md', text: 'files/raw/p/w1/r/PRINCIPLES.md', type: 'text/markdown' })
  assert.deepEqual(displayed(withExplorer, file), { view: 'tower/card', subject: 'card:w1', pane: { view: 'files/explorer', subject: 'card:w1', shows: file.key } }, 'a file goes to the tab that shows files, over a view by type on it, which the pane names it in')
  const atHeading = fileSubject({ ...(file.value as Parameters<typeof fileSubject>[0]), fragment: 'install' })
  assert.deepEqual(displayed(withExplorer, atHeading)?.pane, { view: 'files/explorer', subject: 'card:w1', shows: file.key, args: ['install'] }, "a link's fragment rides as the pane's arg")
  assert.deepEqual(displayed(withExplorer, file, 'tower/document')?.pane, { view: 'tower/document', subject: file.key }, 'a view asked for is still found among the rest')
})

test('views: a lines subject a location names by its key alone is read back from the key, a # in its path kept', () => {
  const lines = { card: 'w1', project: 'p', repo: 'r', path: 'docs/a#b.md', from: 3, to: 12 }
  const { project, ...named } = lines
  assert.deepEqual(linesAt(linesSubject(lines).key), named)
  assert.equal(linesAt('file:w1/r/a.md'), undefined)
})

test('views: displayed walks up to a main view declaring shows for the subject below, and returns undefined when none does', () => {
  const board = { openWith: {}, floors: [], extensions: [] } as unknown as Board
  const main: Region = { id: 'board.main', subject: 'board', holds: ['views'], scale: 'pane', arity: 'one' }
  const home: View = { id: 'comms/home', cap: 'comms', on: ['board'], shows: ['thread', 'direct', 'message'], scales: ['pane'], words: { label: 'Messages' } }
  const threadView: View = { id: 'comms/thread', cap: 'comms', on: ['thread'], scales: ['pane'], optsOut: ['board.main'], words: { label: 'Thread' } }
  const base: Placing = { board, views: [...CORE_VIEWS], regions: [main], layout: {}, kit: KIT_MEMBERS, main }
  assert.equal(displayed(base, threadSubject(2)), undefined, 'without a view showing threads, displayed refuses rather than falling back to the skyline')
  assert.equal(displayed(base, directSubject('20261229-053623-01bd')), undefined)
  const withComms: Placing = { ...base, views: [...CORE_VIEWS, home, threadView], layout: { 'board.main': { hidden: ['comms/thread'] } } }
  assert.deepEqual(displayed(withComms, threadSubject(2)), { view: 'comms/home', subject: 'board' })
  assert.deepEqual(displayed(withComms, directSubject('20261229-053623-01bd')), { view: 'comms/home', subject: 'board' })
  assert.deepEqual(displayed(withComms, messageSubject({ n: 5, root: 2, home: 'channel:1', author: 'user', text: 'hi' })), { view: 'comms/home', subject: 'board' })
  const orderedThread: Placing = { ...withComms, layout: { 'board.main': { order: ['comms/thread'] } } }
  assert.deepEqual(displayed(orderedThread, threadSubject(2)), { view: 'comms/thread', subject: 'thread:2' }, 'ordering comms/thread in board.main still mounts it directly')
})
