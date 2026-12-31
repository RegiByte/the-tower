import { z } from 'zod'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { undeclaredIn } from '../src/shared/json-schema.ts'
import { unseenBy } from '../src/bridge/replay.ts'
import { narrowings } from '../src/shared/narrowings.ts'
import { chainOrder, contractOf, frozenShapes, goneFrom, mismatchOf, registry, resolve, settingsOn, withRendererLayouts, type Found, type Link, type Outcome, type Resolved } from '../src/bridge/extensions.ts'
import { floorSettingsOf, matchRead, MAX_DEPTH, nestedIn, qualifiedOf, settingsOf, tooDeep, type Caller, type ExtensionView } from '../src/shared/extensions.ts'
import { extensionFactOf, type Session } from '../src/bridge/facts.ts'
import { collectionItems, contributedTo, floorCollections, ownedRefusal, sessionFacts } from '../src/bridge/stores.ts'
import type { Config } from '../src/shared/model.ts'
import { stateName } from '../src/shared/extension-words.ts'
import { replacingView } from '../src/shared/views.ts'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { appendFact } from '../src/streams.ts'
import { streamFacts, type StreamFact } from '../src/bridge/streams.ts'
import { offOwnSchema, readPastProblem } from '../src/bridge/own-facts.ts'
import { foldOn, type StreamFold } from '../src/system.ts'
import { API_VERSION } from '../src/shared/api.ts'

const TOWER = '1.81'
const NOW = Date.parse('2026-10-24T12:00:00Z')

const config = (over: Partial<Config> = {}): Config => ({
  runtimes: { claude: { argv: ['claude'] } },
  projects: { app: { name: 'App', hub: '/app', repos: [] }, site: { name: 'Site', hub: '/site', repos: [] } },
  ...over,
})

type Fields = { provides?: string; version?: string; requires?: Record<string, string>; wants?: Record<string, string>; settings?: object } & Record<string, unknown>

/** An extension folder holding the manifest `fields` make, under `id`; `bundled` ones live in the checkout. */
const ext = (id: string, fields: Fields = {}, bundled = false): Found => ({
  id,
  bundled,
  dir: `/ext/${id}`,
  text: JSON.stringify({ id, version: '1.0', title: id, ...fields, requires: { tower: TOWER, ...fields.requires } }),
})

/** The config entries that add each user extension of `found` by its folder. */
const added = (found: Found[]): Config['extensions'] => Object.fromEntries(found.filter((f) => !f.bundled).map((f) => [f.id, { path: f.dir }]))

const resolved = (found: Found[], over: Partial<Config> = {}) => resolve(found, config({ ...over, extensions: { ...added(found), ...over.extensions } }), TOWER)

const codes = (r: Resolved, id: string) => r.refused.get(id)?.problems.map((p) => p.code)

test('a met graph starts in dependency order, ties by capability; wants order it too', () => {
  const r = resolved([ext('roles', { requires: { github: '1.0' } }), ext('github', { wants: { audit: '1.0' } }), ext('audit'), ext('zebra')])
  assert.deepEqual(r.order, ['audit', 'github', 'roles', 'zebra'])
  assert.equal(r.refused.size, 0)
  assert.deepEqual(r.accepted.get('github')!.wants, ['audit'])
})

test("a manifest is refused at its path: an unknown key, a reserved name, a bundled one's id, a copied folder, no tower requirement", () => {
  const r = resolved([ext('typo', { verbz: {} }), ext('spawn'), ext('quota'), { ...ext('copy'), text: ext('original').text }, { id: 'bare', bundled: false, dir: '/ext/bare', text: '{"id":"bare","version":"1.0","title":"b","requires":{}}' }])
  const problem = (id: string) => r.refused.get(id)!.problems[0]
  assert.equal(problem('typo').path, 'verbz')
  assert.match(problem('typo').message, /unknown key verbz: this tower is 1\.81/)
  assert.equal(problem('spawn').path, 'id')
  assert.match(problem('quota').message, /a bundled extension's id: give yours an id of its own, with provides: "quota" to replace the bundled one, or delete its entry if it is a copy of the bundled one/)
  assert.deepEqual([problem('copy').code, problem('copy').path], ['invalid', 'id'])
  assert.equal(problem('bare').path, 'requires.tower')
  assert.ok([...r.refused.values()].every((x) => x.state === 'refused'))
})

test("the config's entry: a new id takes an absolute path, and a folder without a manifest is refused", () => {
  const r = resolve([{ id: 'nowhere', bundled: false }, { id: 'relative', bundled: false }, { id: 'empty', bundled: false, dir: '/ext/empty' }], config({ extensions: { nowhere: {}, relative: { path: 'ext/relative' }, empty: { path: '/ext/empty' } } }), TOWER)
  assert.match(r.refused.get('nowhere')!.problems[0].message, /takes path/)
  assert.match(r.refused.get('relative')!.problems[0].message, /absolute folder/)
  assert.match(r.refused.get('empty')!.problems[0].message, /no extension\.json in \/ext\/empty/)
})

test('requires.tower is read before any other key: a newer tower is too-new, an older major too-old, whatever else the manifest holds', () => {
  const r = resolved([ext('future', { requires: { tower: '1.92' }, verbz: {} }), ext('next', { requires: { tower: '2.0' } }), ext('past', { requires: { tower: '0.9' } })])
  assert.deepEqual([codes(r, 'future'), codes(r, 'next'), codes(r, 'past')], [['too-new'], ['too-new'], ['too-old']])
  assert.match(r.refused.get('future')!.problems[0].message, /needs tower 1\.92; this is 1\.81: tower update/)
})

test('a requirement no extension provides, or out of its range, is unmet; a refused provider skips its dependents, until nothing changes', () => {
  const r = resolved([
    ext('roles', { requires: { github: '1.0' } }),
    ext('lonely', { requires: { reviews: '1.0' } }),
    ext('picky', { requires: { audit: '1.4' } }),
    ext('audit', { version: '1.2' }),
    ext('github', { requires: { tower: '9.0' } }),
    ext('deep', { requires: { roles: '1.0' } }),
  ])
  assert.deepEqual(codes(r, 'lonely'), ['unmet'])
  assert.match(r.refused.get('picky')!.problems[0].message, /requires audit 1\.4; audit provides 1\.2/)
  assert.deepEqual([r.refused.get('roles')!.state, r.refused.get('deep')!.state], ['skipped', 'skipped'])
  assert.match(r.refused.get('roles')!.problems[0].message, /github is not running/)
  assert.deepEqual(r.order, ['audit'])
})

test('an extension turned off is off, and a dependent says so', () => {
  const r = resolved([ext('reviews', {}, true), ext('notes', { requires: { reviews: '1.0' } })], { extensions: { reviews: { off: true } } })
  assert.equal(r.refused.get('reviews')!.state, 'off')
  assert.match(r.refused.get('notes')!.problems[0].message, /requires reviews, which no extension provides \(reviews, bundled, is off\)/)
})

test('a bundled extension that ships off is off until its off is false, and says so', () => {
  const shipsOff: Found = { ...ext('registries', {}, true), offUntilOn: true }
  const found = [shipsOff, ext('mirror', { requires: { registries: '1.0' } })]
  const unset = resolved(found)
  assert.equal(unset.refused.get('registries')!.state, 'off')
  assert.match(unset.refused.get('mirror')!.problems[0].message, /\(registries, bundled, is off until turned on\)/)
  const view = registry(unset, new Map(), NOW).extensions.find((e) => e.id === 'registries')!
  assert.deepEqual([view.state, view.offUntilOn, stateName(view)], ['off', true, 'off until turned on'])
  assert.deepEqual(resolved(found, { extensions: { registries: { off: false } } }).order, ['registries', 'mirror'])
  assert.equal(resolved(found, { extensions: { registries: { off: true } } }).refused.get('registries')!.state, 'off')
  assert.match(resolved(found, { extensions: { registries: { off: true } } }).refused.get('mirror')!.problems[0].message, /\(registries, bundled, is off\)$/)
})

test('a cycle among requires and wants refuses each member, and skips their dependents', () => {
  const r = resolved([ext('ant', { requires: { bee: '1.0' } }), ext('bee', { wants: { ant: '1.0' } }), ext('cat', { requires: { ant: '1.0' } }), ext('dog')])
  assert.deepEqual([codes(r, 'ant'), codes(r, 'bee'), r.refused.get('cat')!.state], [['cycle'], ['cycle'], 'skipped'])
  assert.match(r.refused.get('ant')!.problems[0].message, /in a cycle: ant → bee → ant/)
  assert.deepEqual(r.order, ['dog'])
})

test('two providers of a capability: a bundled one is kept and the user one refused; two users both refused', () => {
  const r = resolved([ext('reviews', {}, true), ext('my-reviews', { provides: 'reviews' }), ext('one', { provides: 'notes' }), ext('two', { provides: 'notes' })])
  assert.deepEqual(r.order, ['reviews'])
  assert.match(r.refused.get('my-reviews')!.problems[0].message, /my-reviews and reviews \(bundled\) all provide reviews: set extensions\.reviews\.off to replace it/)
  assert.deepEqual([codes(r, 'one'), codes(r, 'two')], [['conflict'], ['conflict']])
})

test('settings are parsed by the manifest schema with its defaults, and a config that breaks it refuses the extension', () => {
  const settings = { type: 'object', additionalProperties: false, properties: { every: { type: 'integer', default: 5 } } }
  const r = resolved([ext('ok', { settings }), ext('bad', { settings }), ext('none')], { extensions: { bad: { path: '/ext/bad', settings: { every: 'often' } }, none: { path: '/ext/none', settings: { x: 1 } } } })
  assert.deepEqual(r.accepted.get('ok')!.settings, { every: 5 })
  assert.match(r.refused.get('bad')!.problems[0].message, /^extensions\.bad\.settings\.every: /)
  assert.match(r.refused.get('none')!.problems[0].message, /takes no settings/)
})

test('views are read in their shape: a view\'s regions its own, one region id one meaning', () => {
  const grid = { module: 'grid.js', export: 'mount', on: ['floor'], scales: ['pane'], regions: ['card.cell'], words: { label: 'Grid' } }
  const cell = { subject: 'card', holds: ['views'], scale: 'cell', arity: 'one' }
  const at = (found: Found[]) => resolve(found, config({ extensions: added(found) }), '1.104')
  const r = at([
    ext('grid', { requires: { tower: '1.104' }, views: { grid }, regions: { 'card.cell': cell } }),
    ext('loose', { requires: { tower: '1.104' }, views: { grid } }),
  ])
  assert.deepEqual(r.accepted.get('grid')!.problems, [])
  assert.match(r.refused.get('loose')!.problems[0].message, /declares region card\.cell, which regions doesn't hold/)
  const clash = at([ext('one', { requires: { tower: '1.104' }, views: { grid }, regions: { 'card.cell': cell } }), ext('two', { requires: { tower: '1.104' }, views: { grid }, regions: { 'card.cell': { ...cell, scale: 'row' } } })])
  assert.deepEqual([codes(clash, 'one'), codes(clash, 'two')], [['conflict'], ['conflict']])
})

test('a view replaces a core view by id; two replacing one are both a problem, and neither replaces it', () => {
  const home = { module: 'home.js', export: 'mount', on: ['board'], scales: ['pane'], words: { label: 'Home' }, replaces: 'tower/extensions' }
  const at = (found: Found[]) => resolve(found, config({ extensions: added(found) }), '2.144')
  const views = (r: Resolved) => [...r.accepted.values()].map((a) => ({ state: 'started' as ExtensionView['state'], problems: a.problems.map((p) => ({ ...p, at: NOW, count: 1 })), views: Object.entries(a.manifest.views ?? {}).map(([name, v]) => ({ id: `${a.provides}/${name}`, ...v })) }))
  const one = at([ext('mine', { requires: { tower: '2.144' }, views: { home } })])
  assert.deepEqual(one.accepted.get('mine')!.problems, [])
  assert.equal(replacingView(views(one), 'tower/extensions'), 'mine/home')
  assert.match(at([ext('typo', { requires: { tower: '2.144' }, views: { home: { ...home, replaces: 'tower/nowhere' } } })]).refused.get('typo')!.problems[0].message, /replaces tower\/nowhere, which is no core view/)
  const two = at([ext('one', { requires: { tower: '2.144' }, views: { home } }), ext('two', { requires: { tower: '2.144' }, views: { home } })])
  assert.deepEqual(['one', 'two'].map((id) => two.accepted.get(id)!.problems.map((p) => [p.level, p.code, p.path])), [[['warn', 'conflict', 'views.home.replaces']], [['warn', 'conflict', 'views.home.replaces']]])
  assert.equal(replacingView(views(two), 'tower/extensions'), 'tower/extensions')
  const [first, second] = views(two)
  for (const state of ['failed', 'skipped', 'restarting'] as const) assert.equal(replacingView([{ ...first!, state }, second!], 'tower/extensions'), 'tower/extensions')
  const [only] = views(one)
  assert.equal(replacingView([{ ...first!, state: 'off', problems: [] }, only!], 'tower/extensions'), 'mine/home')
  assert.equal(replacingView([{ ...only!, state: 'restarting' }], 'tower/extensions'), 'tower/extensions')
})

test('a capability off on a floor turns off every extension that requires it there, derived, never restarted', () => {
  const r = resolved([ext('github'), ext('roles', { requires: { github: '1.0' } }), ext('other')], { projects: { ...config().projects, app: { name: 'App', hub: '/app', repos: [], capabilities: { github: { off: true } } } } })
  assert.deepEqual([r.accepted.get('github')!.off, r.accepted.get('roles')!.off, r.accepted.get('other')!.off], [['app'], ['app'], []])
})

test('the registry: bundled first then by id; a failed start fails it and skips what requires it; refusals keep their problems', () => {
  const r = resolved([ext('github'), ext('roles', { requires: { github: '1.0' } }), ext('zeta', {}, true), ext('typo', { verbz: 1 })])
  const outcomes = new Map<string, Outcome>([
    ['github', { at: NOW, error: { code: 'mismatch', message: 'start returned verbs, which its manifest doesn\'t declare' } }],
    ['roles', { at: NOW, error: { code: 'failed', message: 'Missing required dependencies' } }],
    ['zeta', { at: NOW }],
  ])
  const views = registry(r, outcomes, NOW).extensions
  assert.deepEqual(views.map((v) => [v.id, v.state]), [['zeta', 'started'], ['github', 'failed'], ['roles', 'skipped'], ['typo', 'refused']])
  assert.deepEqual(views[1].problems.map((p) => [p.lane, p.code]), [['start', 'mismatch']])
  assert.deepEqual(views[2].problems.map((p) => [p.code, p.message]), [['skipped', 'github is not running: its problems first']])
  assert.deepEqual(views[3].problems.map((p) => [p.lane, p.code, p.at, p.count]), [['load', 'invalid', NOW, 1]])
})

test("a qualified name splits at its first /: the core's is tower, and the provider's own name keeps its slashes", () => {
  assert.deepEqual(qualifiedOf('tower/collection/write'), { cap: 'tower', name: 'collection/write' })
  assert.deepEqual(qualifiedOf('my-reviews/history/<project>'), { cap: 'my-reviews', name: 'history/<project>' })
  assert.deepEqual(['spawn', '/spawn', 'pulse/', 'Pulse/ping', 'a/ping'].map(qualifiedOf), [undefined, undefined, undefined, undefined, undefined])
})

test("a call inside a handler keeps the handler's caller with its verb in within, and one past the depth is refused with its chain", () => {
  const worker: Caller = { t: 'worker', id: 'w1', via: 'cli', within: [] }
  assert.deepEqual(nestedIn(nestedIn(worker, 'pulse/ping'), 'chime/ring'), { t: 'worker', id: 'w1', via: 'cli', within: ['pulse/ping', 'chime/ring'] })
  const deepest = Array.from({ length: MAX_DEPTH - 1 }, () => 'pulse/ping').reduce(nestedIn, worker)
  assert.equal(tooDeep(deepest, 'pulse/ping'), undefined)
  assert.match(tooDeep(nestedIn(deepest, 'pulse/ping'), 'chime/ring')!, /nested more than 8 calls deep: pulse\/ping → .* → chime\/ring$/)
})

test("a read's path matches its words and takes each param decoded", () => {
  assert.deepEqual(matchRead('beats/<project>', 'beats/my%20lab'), { project: 'my lab' })
  assert.deepEqual(matchRead('history', 'history'), {})
  assert.deepEqual(['beats', 'beats/', 'beats/lab/more', 'beat/lab'].map((path) => matchRead('beats/<project>', path)), [undefined, undefined, undefined, undefined])
  assert.deepEqual(matchRead('raw/<id>/<file...>', 'raw/w1/src/a%20b.ts'), { id: 'w1', file: 'src/a b.ts' })
  assert.deepEqual(['raw/w1', 'raw/w1/', 'raw/w1/src//a.ts'].map((path) => matchRead('raw/<id>/<file...>', path)), [undefined, undefined, undefined])
})

const DOORS = { list: 'tower/board', read: 'tower/collection/<project>/<collection>/<item>', create: 'pulse/keep', edit: { none: 'a beat is never rewritten' }, delete: { none: 'beats are kept' } }

/** A verb `keep` for the doors to name, and a deprecated `stamp`. */
const KEEP = {
  keep: { input: { type: 'object' }, reply: { type: 'object' }, scope: 'system' },
  stamp: { input: { type: 'object' }, reply: { type: 'object' }, scope: 'system', deprecated: { since: '1.0', use: 'pulse/keep' } },
}

test("stores break their loader rules at their paths: a collection named apart from the capability, an owned one without doors, a door of another's, a code that is no letter", () => {
  const r = resolved([
    ext('named', { collections: { notes: { label: 'Notes', description: 'd' } } }),
    ext('doorless', { collections: { doorless: { label: 'D', description: 'd', owned: true } } }),
    ext('borrow', { collections: { borrow: { label: 'B', description: 'd', owned: true, doors: { ...DOORS, create: 'reviews/append' } } } }),
    ext('coded', { streams: { beats: { scope: 'system', facts: { bb: { schema: {} } } } } }),
  ])
  const problem = (id: string) => [r.refused.get(id)!.problems[0].path, r.refused.get(id)!.problems[0].message]
  assert.deepEqual(problem('named'), ['collections.notes', 'collection notes is named by the capability: named, or named.<name>'])
  assert.deepEqual(problem('doorless'), ['collections.doorless.doors', 'an owned collection declares its doors: list, read, create, edit, delete'])
  assert.deepEqual(problem('borrow'), ['collections.borrow.doors.create', "reviews/append is reviews's: a door names a verb or read of borrow or of the core (tower/…)"])
  assert.equal(problem('coded')[0], 'streams.beats.facts.bb')
})

test("a door that reads names a read of its owner's or the core's, a door that acts a verb of its owner's, neither deprecated", () => {
  const owned = (doors: object) => ({ verbs: KEEP, reads: { 'kept/<project>': { reply: { type: 'object' }, scope: 'project' } }, collections: { pulse: { label: 'B', description: 'd', owned: true, doors: { ...DOORS, ...doors } } } })
  const message = (doors: object) => {
    const r = resolved([ext('pulse', owned(doors))])
    return r.refused.get('pulse')?.problems.map((p) => [p.path, p.message])
  }
  assert.equal(message({}), undefined)
  assert.equal(message({ list: 'pulse/kept/<project>' }), undefined)
  assert.deepEqual(message({ create: 'pulse/make' }), [['collections.pulse.doors.create', "create is a door that acts, and pulse/make names no verb of pulse's manifest"]])
  assert.deepEqual(message({ edit: 'pulse/kept/<project>' }), [['collections.pulse.doors.edit', "edit is a door that acts, and pulse/kept/<project> names no verb of pulse's manifest"]])
  assert.deepEqual(message({ read: 'pulse/keep' }), [['collections.pulse.doors.read', "read is a door that reads, and pulse/keep names no read of pulse's manifest"]])
  assert.deepEqual(message({ create: 'tower/board' }), [['collections.pulse.doors.create', "create is a door that acts, and tower/board is the core's: it names a verb of pulse's, the one writer of the store"]])
  assert.deepEqual(message({ create: 'pulse/stamp' }), [['collections.pulse.doors.create', 'pulse/stamp is deprecated since 1.0: a door names what is current, pulse/keep']])
  assert.deepEqual(message({ list: 'tower/spawn' }), [['collections.pulse.doors.list', "tower/spawn is no read of the core's: a door names the core's generic reads (tower/board, tower/collection/<project>/<collection>/<item>)"]])
})

test('a manifest within the rules is accepted with its stores, each schema read as zod', () => {
  const r = resolved([
    ext('pulse', {
      verbs: KEEP,
      collections: { pulse: { label: 'Beats', description: 'd', owned: true, doors: DOORS }, 'pulse.notes': { label: 'Notes', description: 'd' } },
      streams: { beats: { scope: 'project', facts: { b: { schema: { type: 'object', properties: { n: { type: 'integer' } }, required: ['n'] } } } } },
      facts: { beat: { schema: { type: 'integer' } } },
    }),
  ])
  const pulse = r.accepted.get('pulse')!
  assert.deepEqual(pulse.problems, [])
  assert.equal(pulse.schemas.streams.get('beats')!.get('b')!.safeParse({ n: 'x' }).success, false)
  assert.equal(pulse.schemas.facts.get('beat')!.safeParse(3).success, true)
  assert.deepEqual(registry(r, new Map([['pulse', { at: NOW }]]), NOW).stores.map((s) => [s.provides, Object.keys(s.collections)]), [['pulse', ['pulse', 'pulse.notes']]])
})

test("a floor's collections: the config's, then an extension's where it is on, by it, the config's words over its own; off, only the config's stay, open", () => {
  const stores = [{ provides: 'pulse', chain: ['pulse'], answers: [], contributed: {}, shelf: [], collections: { pulse: { label: 'Beats', description: 'Its beats', owned: true, doors: DOORS }, 'pulse.notes': { label: 'Notes', description: 'Its notes' } } }]
  const c = config({
    collections: { drafts: { label: 'Drafts' }, pulse: { label: 'Our beats' } },
    projects: { app: { name: 'App', hub: '/app', repos: [] }, site: { name: 'Site', hub: '/site', repos: [], capabilities: { pulse: { off: true } } } },
  })
  const app = floorCollections(c, 'app', stores)
  assert.deepEqual(Object.keys(app), ['drafts', 'pulse', 'pulse.notes'])
  assert.deepEqual(app.pulse, { label: 'Our beats', description: 'Its beats', by: 'pulse', owner: 'pulse', doors: DOORS })
  assert.deepEqual(app['pulse.notes'], { label: 'Notes', description: 'Its notes', by: 'pulse' })
  assert.deepEqual(floorCollections(c, 'site', stores), { drafts: { label: 'Drafts' }, pulse: { label: 'Our beats' } })
  assert.equal(ownedRefusal('pulse', app.pulse), 'pulse owns pulse: use pulse/keep')
  assert.equal(ownedRefusal('pulse', { ...app.pulse, doors: { ...DOORS, create: { none: 'beats come from its clock' } } }), 'pulse owns pulse: only pulse writes it (beats come from its clock)')
  assert.equal(ownedRefusal('pulse.notes', app['pulse.notes']), undefined)
})

test("a capability's session facts over a lineage: in order, each session once, its own only; tower.x.<cap>.<name> splits at the capability's end", () => {
  assert.deepEqual(extensionFactOf('tower.x.pulse.beat.count'), { cap: 'pulse', name: 'beat.count' })
  assert.equal(extensionFactOf('tower.show'), undefined)
  const session = (id: string, facts: Session['facts']['extensionFacts']) => ({ header: { id }, facts: { extensionFacts: facts } }) as unknown as Session
  const first = session('s1', [[1, 'pulse', 'beat', 1], [2, 'roles', 'role', 'fixer']])
  const then = session('s2', [[3, 'pulse', 'beat', 2]])
  assert.deepEqual(sessionFacts('pulse', [first, then, then]), [
    { name: 'beat', value: 1, at: 1, session: 's1' },
    { name: 'beat', value: 2, at: 3, session: 's2' },
  ])
})

const link = (cap: string, order: { before?: string[]; after?: string[] } = {}): Link => ({ cap, before: order.before ?? [], after: order.after ?? [] })

/** `a` depends on `b` when `b` is in `a`'s list, directly or through another's. */
const dependsIn = (deps: Record<string, string[]>) => {
  const reach = (a: string, b: string): boolean => (deps[a] ?? []).some((d) => d === b || reach(d, b))
  return reach
}

test('a chain runs a capability inside every capability that depends on it, directly or not, so the owner is innermost; ties go to the earlier name, outside', () => {
  const deps = dependsIn({ audit: ['reviews'], redact: ['audit'], lint: ['reviews'] })
  assert.deepEqual(chainOrder([link('reviews'), link('audit'), link('redact'), link('lint')], deps).order, ['lint', 'redact', 'audit', 'reviews'])
  assert.deepEqual(chainOrder([link('zeta'), link('alpha'), link('mid')], () => false).order, ['alpha', 'mid', 'zeta'])
})

test('declared before and after come first, over the dependency rule and the names', () => {
  const deps = dependsIn({ audit: ['reviews'], redact: ['reviews'] })
  assert.deepEqual(chainOrder([link('reviews'), link('audit', { after: ['redact'] }), link('redact')], deps).order, ['redact', 'audit', 'reviews'])
  assert.deepEqual(chainOrder([link('reviews', { before: ['audit'] }), link('audit')], deps).order, ['reviews', 'audit'])
  assert.deepEqual(chainOrder([link('b', { after: ['c'] }), link('a', { after: ['b'] }), link('c')], () => false).order, ['c', 'b', 'a'])
  assert.deepEqual(chainOrder([link('a', { before: ['gone'] }), link('b')], () => false).order, ['a', 'b'])
})

test('a cycle of before and after leaves out every link in it, named in order; the rest of the chain runs', () => {
  const { order, cycles } = chainOrder([link('a', { before: ['b'] }), link('b', { before: ['a'] }), link('c'), link('d', { before: ['d'] })], () => false)
  assert.deepEqual(order, ['c'])
  assert.deepEqual(cycles.sort(), ['a → b → a', 'd → d'])
})

const LINE = { schema: { type: 'string', maxLength: 80 }, writable: ['user', 'self'] }
const PROJECTED = { card: { project: { lines: { from: 'fact:line', pick: 'last' } } } }
const atWritable = (found: Found[]) => resolve(found, config({ extensions: added(found) }), '1.126')
const lined = (id: string, fields: Fields) => ext(id, { ...fields, requires: { tower: '1.126' } })

test("a projected card fold is the newest value of its fact over the lineage, none when empty or null, published as its x; start returns no fold for it", () => {
  const tabline = atWritable([lined('tabline', { facts: { line: LINE }, folds: PROJECTED })]).accepted.get('tabline')!
  assert.deepEqual(tabline.problems, [])
  const { adds, projected, x } = tabline.folds.get('card')!
  assert.deepEqual(adds, ['lines'])
  const own = (...values: unknown[]) => ({ own: { streams: {}, collections: {}, facts: values.map((value, at) => ({ name: 'line', value, at, session: 's' })) } }) as never
  assert.deepEqual(projected!({} as never, own('first', 'then')), { part: { lines: ['then'], x: { line: 'then' } }, outside: [] })
  assert.ok(x!.safeParse({ line: 'then' }).success, "its x by the fact's schema")
  assert.ok(!x!.safeParse({ line: 'x'.repeat(81) }).success)
  assert.ok(!x!.safeParse({ other: 'then' }).success, 'only the facts it projects')
  assert.deepEqual([own('first', ''), own('first', '  '), own('first', null), own()].map((ctx) => projected!({} as never, ctx).part), [{}, {}, {}, {}])
  assert.equal(mismatchOf({}, tabline.manifest), undefined)
  assert.match(mismatchOf({ folds: { card: () => ({}) } }, tabline.manifest)!, /which its manifest projects/)
})

test('a projected fact logged under an older, wider schema still puts its line on the card: its x holds no value its schema refuses, and says which it left out', () => {
  const tabline = atWritable([lined('tabline', { facts: { line: LINE }, folds: PROJECTED })]).accepted.get('tabline')!
  const { projected, x } = tabline.folds.get('card')!
  const logged = 'x'.repeat(81)
  const { part, outside } = projected!({} as never, { own: { streams: {}, collections: {}, facts: [{ name: 'line', value: logged, at: 0, session: 's' }] } } as never)
  assert.deepEqual(part.lines, [logged])
  assert.ok(part.x === undefined || x!.safeParse(part.x).success, 'checkPart refuses the whole part, line included, when its x is off the schema')
  assert.deepEqual(outside.map((o) => o.name), ['line'], 'and it says which fact it left out of x')
  assert.match(outside[0].why, /^line: /)
})

test("a projection is refused off a card, beside x or adds, from a fact not declared or not a string; a read a door shadows is a conflict", () => {
  const r = atWritable([
    lined('floored', { facts: { line: LINE }, folds: { floor: { project: { lines: { from: 'fact:line', pick: 'last' } } } } }),
    lined('mixed', { facts: { line: LINE }, folds: { card: { ...PROJECTED.card, adds: ['lines'] } } }),
    lined('unnamed', { folds: PROJECTED }),
    lined('counted', { facts: { line: { schema: { type: 'integer' } } }, folds: PROJECTED }),
    lined('shadowed', { facts: { line: LINE }, reads: { 'facts/<name>': { scope: 'system', reply: { type: 'object' } } } }),
  ])
  const refusedAt = (id: string) => r.refused.get(id)?.problems.map((p) => [p.code, p.path])
  assert.deepEqual(refusedAt('floored'), [['invalid', 'folds.floor.project']])
  assert.deepEqual(refusedAt('mixed'), [['invalid', 'folds.card.project']])
  assert.deepEqual(refusedAt('unnamed'), [['invalid', 'folds.card.project.lines.from']])
  assert.deepEqual(refusedAt('counted'), [['invalid', 'folds.card.project.lines.from']])
  assert.deepEqual(r.accepted.get('shadowed')!.problems.map((p) => [p.level, p.code, p.path]), [['warn', 'conflict', 'reads.facts/<name>']])
})

const GUIDE = { brief: 'Say a short memo aloud to the user', full: 'Speak only when it is worth their ears.' }
const atGuidance = (found: Found[], extensions: Config['extensions'] = {}) =>
  resolve(found, config({ extensions: Object.fromEntries(Object.entries(added(found)!).map(([id, entry]) => [id, { ...entry, ...extensions[id] }])) }), '1.129')
const guided = (id: string, fields: Fields = {}) => ext(id, { ...fields, requires: { tower: '1.129' } })

test("an extension's guidance is its manifest's, the config's brief and full over it and its also after the full text", () => {
  const r = atGuidance([guided('plain', { guidance: GUIDE }), guided('replaced', { guidance: GUIDE }), guided('added', { guidance: GUIDE }), guided('given'), guided('silent')], {
    replaced: { guidance: { brief: 'Mine', full: 'All mine.' } },
    added: { guidance: { also: 'Never after midnight.' } },
    given: { guidance: { brief: 'Only a brief' } },
  })
  const guidanceOf = (id: string) => r.accepted.get(id)!.guidance
  assert.deepEqual(guidanceOf('plain'), GUIDE)
  assert.deepEqual(guidanceOf('replaced'), { brief: 'Mine', full: 'All mine.' })
  assert.deepEqual(guidanceOf('added'), { brief: GUIDE.brief, full: `${GUIDE.full}\n\nThe user adds: Never after midnight.` })
  assert.deepEqual(guidanceOf('given'), { brief: 'Only a brief' })
  assert.equal(guidanceOf('silent'), undefined)
})

test('guidance is refused with no brief to list it by, with a brief over a line or a key it does not take', () => {
  const r = atGuidance([guided('briefless'), guided('long', { guidance: { brief: 'two\nlines' } }), guided('typo', { guidance: GUIDE })], {
    briefless: { guidance: { also: 'More.' } },
    typo: { guidance: { breif: 'x' } as never },
  })
  assert.deepEqual(codes(r, 'briefless'), ['invalid'])
  assert.match(r.refused.get('briefless')!.problems[0].message, /give one/)
  assert.deepEqual(r.refused.get('long')!.problems.map((p) => p.path), ['guidance.brief'])
  assert.match(r.refused.get('typo')!.problems[0].message, /^extensions\.typo\.guidance/)
})

test("an extension lays out only its own regions: its layout of a renderer's region is dropped, with a warning", () => {
  const region = (layout: object) => ({ subject: 'card', holds: ['commands'], layout })
  const found = [ext('stress', { requires: { tower: '1.114' }, regions: { 'card.head': region({ hidden: ['grid/add'] }), 'stress.own': region({ order: ['a/a'] }) } })]
  const r = withRendererLayouts(resolve(found, config({ extensions: added(found) }), '1.138'), [{ name: 'page', regions: ['card.head'] }, { name: 'tower3d', regions: ['card.desk'] }])
  const stress = r.accepted.get('stress')!
  assert.equal(stress.manifest.regions!['card.head'].layout, undefined)
  assert.deepEqual(stress.manifest.regions!['stress.own'].layout, { order: ['a/a'] }, 'its own region keeps its layout')
  assert.deepEqual(
    stress.problems.map((p) => [p.level, p.path, p.message]),
    [['warn', 'regions.card.head.layout', 'stress lays out region card.head, which page declares: an extension lays out only its own regions, so this layout is ignored']],
  )
})

test("a cli naming a missing or mistyped field, or a word two share, refuses the extension with the cli problem at its key", () => {
  const verb = (input: object, cli: object) => ({ scope: 'system', input: { type: 'object', properties: input }, reply: { type: 'object', properties: { said: { type: 'string' }, n: { type: 'integer' } } }, cli })
  const read = (cli: object) => ({ scope: 'system', reply: { type: 'object', properties: {} }, cli })
  const NOTE = { body: { type: 'string' }, n: { type: 'integer' }, at: { type: 'array', items: { type: 'string' } } }
  const found = [
    ext('fine', { requires: { tower: '1.153' }, guidance: { brief: 'Its words.' }, verbs: { note: verb(NOTE, { stdin: 'body', positional: ['n', 'at'], print: 'said', usage: 'note <n> <at> …' }), hire: verb({}, { word: 'review' }) } }),
    ext('nostdin', { requires: { tower: '1.153' }, verbs: { a1: verb(NOTE, { stdin: 'text' }) } }),
    ext('intstdin', { requires: { tower: '1.153' }, verbs: { a1: verb(NOTE, { stdin: 'n' }) } }),
    ext('nopositional', { requires: { tower: '1.153' }, verbs: { a1: verb(NOTE, { positional: ['to'] }) } }),
    ext('earlyarray', { requires: { tower: '1.153' }, verbs: { a1: verb(NOTE, { positional: ['at', 'n'] }) } }),
    ext('noprint', { requires: { tower: '1.153' }, verbs: { a1: verb(NOTE, { print: 'text' }) } }),
    ext('intprint', { requires: { tower: '1.153' }, verbs: { a1: verb(NOTE, { print: 'n' }) } }),
    ext('shared', { requires: { tower: '1.153' }, verbs: { a1: verb(NOTE, { word: 'same' }), a2: verb(NOTE, { word: 'same' }) } }),
    ext('nameclash', { requires: { tower: '1.153' }, verbs: { a1: verb(NOTE, { word: 'a2' }), a2: verb(NOTE, {}) } }),
    ext('wordless', { requires: { tower: '1.153' }, reads: { a1: read({ usage: 'a1 --n <n>' }) } }),
    ext('badusage', { requires: { tower: '1.153' }, verbs: { a1: verb(NOTE, { usage: 'other --n <n>' }) } }),
    ext('unguided', { requires: { tower: '1.153' }, verbs: { a1: verb(NOTE, { print: 'said' }) } }),
    ext('nowords', { requires: { tower: '1.153' }, verbs: { a1: { ...verb(NOTE, {}), cli: undefined } } }),
  ]
  const r = resolve(found, config({ extensions: added(found) }), '1.153')
  const refusal = (id: string) => r.refused.get(id)?.problems.map((p) => [p.code, p.path, p.message])
  assert.equal(r.accepted.get('fine')?.problems.length, 0)
  assert.deepEqual(refusal('nostdin'), [['cli', 'verbs.a1.stdin', 'stdin names text, which it has no field of']])
  assert.deepEqual(refusal('intstdin'), [['cli', 'verbs.a1.stdin', 'stdin names n, which is no string: stdin is text']])
  assert.deepEqual(refusal('nopositional'), [['cli', 'verbs.a1.positional', 'positional names to, which it has no field of']])
  assert.deepEqual(refusal('earlyarray'), [['cli', 'verbs.a1.positional', 'at is an array and takes all that is left: only the last positional may be one']])
  assert.deepEqual(refusal('noprint'), [['cli', 'verbs.a1.print', 'print names text, which its reply has no field of']])
  assert.deepEqual(refusal('intprint'), [['cli', 'verbs.a1.print', 'print names n, which is neither a string nor lines']])
  assert.deepEqual(refusal('shared'), [
    ['cli', 'verbs.a1.word', 'same is also verb a2: two words may not share a name'],
    ['cli', 'verbs.a2.word', 'same is also verb a1: two words may not share a name'],
  ])
  assert.deepEqual(refusal('nameclash')?.[0], ['cli', 'verbs.a1.word', 'a2 is also verb a2: two words may not share a name'])
  assert.deepEqual(refusal('wordless'), [['cli', 'reads.a1', 'a read is a word when its cli names one: add word']])
  assert.deepEqual(refusal('badusage'), [['cli', 'verbs.a1.usage', 'usage starts with its word, a1']])
  assert.deepEqual(r.accepted.get('unguided')!.problems.map((p) => [p.level, p.code, p.path]), [['warn', 'cli', 'guidance']], 'words nothing teaches are a warning')
  assert.equal(r.accepted.get('nowords')?.problems.length, 0, 'a verb with no cli declares no word for workers')
})

const FLASHING = ext('flashing', { settings: { type: 'object', additionalProperties: false, properties: { flash: { type: 'string', enum: ['off', 'blink'], default: 'off' }, every: { type: 'integer', default: 5 } } } })
const onFloors = (site: Record<string, unknown>, app?: Record<string, unknown>) =>
  config({
    extensions: { flashing: { path: FLASHING.dir, settings: { every: 9 } } },
    projects: { app: { name: 'App', hub: '/app', repos: [], ...(app && { extensions: { flashing: { settings: app } } }) }, site: { name: 'Site', hub: '/site', repos: [], extensions: { flashing: { settings: site } } } },
  })

test('a floor sets its own settings over the system\'s, and a floor without any reads the system\'s', () => {
  const c = onFloors({ flash: 'blink' })
  const a = resolve([FLASHING], c, TOWER).accepted.get('flashing')!
  assert.deepEqual(a.settings, { flash: 'off', every: 9 })
  assert.deepEqual(a.floorSettings, { site: { flash: 'blink', every: 9 } })
  assert.deepEqual(settingsOn(c, a, 'site'), { flash: 'blink', every: 9 })
  assert.deepEqual(settingsOn(c, a, 'app'), { flash: 'off', every: 9 })
})

test('a floor its schema refuses costs only its override: one problem, the system\'s settings there, every other floor as set', () => {
  const c = onFloors({ flash: 'strobe' }, { flash: 'blink' })
  const a = resolve([FLASHING], c, TOWER).accepted.get('flashing')!
  assert.deepEqual(a.problems.map((p) => [p.code, p.message.split(':')[0]]), [['invalid', 'projects.site.extensions.flashing.settings.flash']])
  assert.deepEqual(a.floorSettings, { app: { flash: 'blink', every: 9 } })
  assert.deepEqual(settingsOn(c, a, 'site'), a.settings)
  assert.deepEqual(settingsOn(c, a, 'app'), { flash: 'blink', every: 9 })
})

test('the board carries each extension\'s settings, its floors\' among them, for a client to read with no server code', () => {
  const r = resolve([FLASHING, ext('plain')], onFloors({ flash: 'blink' }), TOWER)
  const board = registry(r, new Map([['flashing', { at: NOW }], ['plain', { at: NOW }]]), NOW)
  assert.deepEqual(settingsOf(board, 'flashing'), { flash: 'off', every: 9 })
  assert.deepEqual(floorSettingsOf(board, 'flashing', 'site'), { flash: 'blink', every: 9 })
  assert.deepEqual(floorSettingsOf(board, 'flashing', 'app'), { flash: 'off', every: 9 })
  assert.equal(settingsOf(board, 'plain'), undefined)
})

test('settingsOf reads the running provider of a capability when a user extension replaces a bundled one', () => {
  const schema = { type: 'object', additionalProperties: false, properties: { flash: { type: 'string', default: 'off' } } }
  const bundled = ext('grid', { settings: schema }, true)
  const mine = ext('my-grid', { provides: 'grid', settings: schema })
  const c = config({ extensions: { grid: { off: true }, 'my-grid': { path: mine.dir, settings: { flash: 'blink' } } } })
  const r = resolve([bundled, mine], c, TOWER)
  const board = registry(r, new Map([['my-grid', { at: NOW }]]), NOW)
  assert.deepEqual(board.extensions.map((e) => [e.id, e.provides, e.state]), [['grid', 'grid', 'off'], ['my-grid', 'grid', 'started']])
  assert.deepEqual(settingsOf(board, 'grid'), { flash: 'blink' })
})

test('a floor setting settings on an extension that takes none is a problem, as it is on the system', () => {
  const c = config({ extensions: { plain: { path: '/ext/plain' } }, projects: { app: { name: 'App', hub: '/app', repos: [], extensions: { plain: { settings: { a: 1 } } } } } })
  assert.deepEqual(resolve([ext('plain')], c, TOWER).accepted.get('plain')?.problems.map((p) => [p.code, p.message]), [['invalid', 'projects.app.extensions.plain.settings: plain takes no settings']])
})

test("a collection's items: the user's and the extensions' on the floor, the first contributor's of an id, a user's item shadowing one of its id", () => {
  const item = (id: string) => ({ id, size: 1, modifiedAt: 1 })
  const stores = [
    { provides: 'guides', chain: ['guides'], answers: [], shelf: [], collections: {}, contributed: { notes: { dir: '/g', within: '/', items: [item('a.md'), item('b.md')] } } },
    { provides: 'more', chain: ['more'], answers: [], shelf: [], collections: {}, contributed: { notes: { dir: '/m', within: '/', items: [item('b.md'), item('c.md')] } } },
  ]
  const c = config({ projects: { app: { name: 'App', hub: '/app', repos: [], capabilities: { more: { off: true } } } } })
  const contributed = contributedTo(c, 'app', 'notes', stores)
  assert.deepEqual(
    contributed.map((i) => [i.id, i.from, i.file]),
    [
      ['a.md', 'guides', '/g/a.md'],
      ['b.md', 'guides', '/g/b.md'],
    ],
    "an extension off on the floor contributes nothing there",
  )
  assert.deepEqual(
    contributedTo(c, '_tower', 'notes', stores).map((i) => [i.id, i.from]),
    [
      ['a.md', 'guides'],
      ['b.md', 'guides'],
      ['c.md', 'more'],
    ],
    'tower-wide, every extension contributes, the first keeping an id',
  )
  const own = [{ project: 'app', collection: 'notes', ...item('b.md') }, { project: 'app', collection: 'notes', ...item('z.md') }]
  assert.deepEqual(
    collectionItems(own, contributed).map((i) => [i.id, i.from, i.shadows]),
    [
      ['a.md', 'guides', undefined],
      ['b.md', undefined, 'guides'],
      ['z.md', undefined, undefined],
    ],
  )
})

test("a name another capability's provider lacks leaves only that part idle, with a warning naming it, under requires as under wants", () => {
  const HOOK = { failure: 'reported', payload: { type: 'object' }, answer: { type: 'object' } }
  const LIST = { type: 'object', properties: { tasks: { type: 'array', items: { type: 'object', properties: { key: { type: 'string' } }, required: ['key'] } } } }
  const board = ext('tasks-a', { provides: 'tasks', version: '1.2', client: 'client', verbs: {}, hooks: { added: HOOK }, folds: { floor: { x: LIST } }, subjects: { task: { in: 'floor', list: 'tasks' } } })
  const kanban = { ...ext('kanban', { provides: 'tasks', version: '1.2', client: 'client', folds: { floor: { x: LIST } }, subjects: { item: { in: 'floor', list: 'tasks' } } }), client: { exports: {}, imports: {}, unreadable: {}, svgs: [] } }
  const view = { module: 'v.js', export: 'mount', scales: ['pane'], words: { label: 'Plan' } }
  const gantt = {
    ...ext('gantt', {
      requires: { tasks: '1.0' },
      client: 'client',
      verbs: { plan: { scope: 'system', input: { type: 'object' }, reply: { type: 'object' } } },
      answers: { 'tasks/added': {} },
      folds: { 'tasks.task': { adds: ['badges'] } },
      views: { chart: { ...view, on: ['tasks.task'] } },
    }),
    client: { exports: { 'v.js': ['mount'] }, imports: { 'v.js': ['/x/tasks/board.js'] }, unreadable: {}, svgs: [] },
  }
  const triage = ext('triage', { wants: { tasks: '1.0' }, answers: { 'tasks/added': {} } })
  const withBoard = resolved([{ ...board, client: { exports: { 'board.js': ['rows'] }, imports: {}, unreadable: {}, svgs: [] } }, gantt, triage])
  assert.equal(withBoard.refused.size, 0)
  assert.deepEqual(['gantt', 'triage'].map((id) => withBoard.accepted.get(id)!.problems), [[], []], 'the original board holds every name')
  const r = resolved([kanban, gantt, triage])
  assert.equal(r.refused.size, 0, 'a missing hook no longer refuses its answerer, wanted or required')
  const lines = (id: string) => r.accepted.get(id)!.problems.map((p) => [p.level, p.code, p.path, p.message])
  assert.deepEqual(lines('gantt'), [
    ['warn', 'unmet', 'answers.tasks/added', 'kanban provides tasks 1.2, which has no hook added, so this answer stays idle until it does'],
    ['warn', 'unmet', 'folds.tasks.task', 'kanban provides tasks 1.2, which has no subject kind task, so this fold stays idle until it does'],
    ['warn', 'unmet', 'views.chart.on', 'kanban provides tasks 1.2, which has no subject kind task, so this view stays idle until it does'],
    ['warn', 'unmet', 'client.v.js', 'imports /x/tasks/board.js, and kanban provides tasks 1.2, which serves no client module board.js: what uses it fails in the page'],
  ])
  assert.deepEqual(lines('triage').map(([level, , path]) => [level, path]), [['warn', 'answers.tasks/added']])
  const outOfRange = resolved([kanban, ext('old', { requires: { tasks: '2.0' }, answers: { 'tasks/added': {} } })])
  assert.deepEqual(codes(outOfRange, 'old'), ['unmet'], 'a provider out of range is unmet, as before, and its names are not read')
  assert.match(resolved([ext('mine', { answers: { 'tower/nothing': {} } })]).refused.get('mine')!.problems[0].message, /tower has no hook nothing/, "the core's names stay an error")
})

test("a contract names a manifest's hooks, subject kinds, regions and its folds' top-level x; a kind of name this tower doesn't derive is read past", () => {
  const LIST = { type: 'object', properties: { threads: { type: 'array', items: { type: 'object', properties: { key: { type: 'string' } }, required: ['key'] } }, open: { type: 'integer' } } }
  const manifest = {
    id: 'reviews',
    version: '2.1',
    title: 'Reviews',
    requires: { tower: TOWER },
    hooks: { noted: { failure: 'reported', payload: { type: 'object' }, answer: { type: 'object' } } },
    folds: { floor: { x: LIST }, card: { adds: ['badges'] } },
    subjects: { thread: { in: 'floor', list: 'threads' } },
    regions: { 'reviews.round': { subject: 'reviews.thread', holds: ['view'] } },
  } as never
  const contract = contractOf(manifest, undefined)
  assert.deepEqual(contract.names, ['hooks.noted', 'subjects.thread', 'regions.reviews.round', 'x.floor.threads', 'x.floor.open'])
  assert.deepEqual(goneFrom({ ...contract, names: [...contract.names, 'x.floor.rounds', 'shapes.thread'] }, manifest, undefined), ['x.floor.rounds'])
})

test("a provider lacking a name another implementation of its capability froze at its major is warned, never refused; a later sibling's names, another major's and a bundled one's are not its", () => {
  const sibling = (id: string, version: string, names: string[]) => ({ ...ext(id, { provides: 'tasks', version }), contract: JSON.stringify({ provides: 'tasks', major: Number(version.split('.')[0]), names }) })
  const mine = ext('mine', { provides: 'tasks', version: '1.2', verbs: { add: { scope: 'system', input: { type: 'object' }, reply: { type: 'object' } } } })
  const found = [mine, sibling('ours', '1.1', ['verbs.add', 'verbs.archive']), sibling('newer', '1.4', ['verbs.later']), sibling('next', '2.0', ['verbs.other'])]
  const r = resolved(found, { extensions: { ...added(found), ours: { path: '/ext/ours', off: true }, newer: { path: '/ext/newer', off: true }, next: { path: '/ext/next', off: true } } })
  assert.deepEqual(
    r.accepted.get('mine')!.problems.map((p) => [p.level, p.code, p.message]),
    [['warn', 'contract', "mine provides tasks 1.2 but has no verbs.archive, which the contract of ours (tasks 1.x) holds: whatever used it there finds nothing here"]],
  )
})

test("the members a fact holds that its schema doesn't name are found below declared properties and through items, never where the schema gives the rest a schema", () => {
  const schema = { type: 'object', properties: { key: { type: 'string' }, steps: { type: 'array', items: { type: 'object', properties: { title: { type: 'string' } } } }, meta: { type: 'object', additionalProperties: { type: 'string' } }, any: {} } }
  const fact = { key: 'a1', priority: 'high', steps: [{ title: 'one', owner: 'x' }, { title: 'two', owner: 'y', due: 1 }], meta: { free: 'yes' }, any: { whatever: 1 } }
  assert.deepEqual(undeclaredIn(schema, fact), ['priority', 'steps[].owner', 'steps[].due'])
  assert.deepEqual(undeclaredIn(schema, { key: 'a2' }), [])
  assert.deepEqual(undeclaredIn({ type: 'object' }, { anything: 1 }), [])
  const loose = z.toJSONSchema(z.looseObject({ key: z.string(), steps: z.array(z.looseObject({ t: z.string() })) }))
  assert.deepEqual(undeclaredIn(loose, { key: 'a', extra: 1, steps: [{ t: 'x', owner: 'y' }] }), ['extra', 'steps[].owner'])
  assert.deepEqual(undeclaredIn({ type: 'object', properties: { a: {} }, allOf: [{ properties: { b: {} } }], anyOf: [{ properties: { c: {} } }] }, { a: 1, b: 2, c: 3, d: 4 }), ['d'])
})

test("a later schema narrows an earlier one where it takes less: a member gone, another type, newly required, a value dropped, a bound tightened; widening says nothing", () => {
  const before = {
    type: 'object',
    required: ['key'],
    properties: {
      key: { type: 'string' },
      days: { type: 'number' },
      priority: { type: 'string' },
      state: { anyOf: [{ const: 'open', title: 'Open' }, { const: 'done', title: 'Done' }, { type: 'string' }] },
      kind: { enum: ['bug', 'task'] },
      note: { type: 'string', maxLength: 200 },
      tags: { type: 'array', items: { type: 'string' } },
    },
  }
  assert.deepEqual(narrowings(before, before), [])
  const wider = { ...before, properties: { ...before.properties, kind: { enum: ['bug', 'task', 'epic'] }, note: { type: 'string', maxLength: 400 }, days: { type: ['number', 'string'] }, extra: { type: 'boolean' } } }
  assert.deepEqual(narrowings(before, wider), [])
  const { days: _, ...rest } = before.properties
  const narrower = {
    ...before,
    required: ['key', 'priority'],
    properties: { ...rest, priority: { type: 'number' }, state: { anyOf: [{ const: 'open', title: 'Open' }, { type: 'string' }] }, kind: { enum: ['bug'] }, note: { type: 'string', maxLength: 100, pattern: '^[a-z ]*$' }, tags: { type: 'array', items: { type: 'integer' } } },
  }
  assert.deepEqual(narrowings(before, narrower), [
    { at: 'priority', words: 'is newly required' },
    { at: 'days', words: 'is gone (removed or renamed)' },
    { at: 'priority', words: 'changes type from string to number' },
    { at: 'kind', words: 'no longer takes "task"' },
    { at: 'note', words: 'adds pattern "^[a-z ]*$"' },
    { at: 'note', words: 'tightens maxLength from 200 to 100' },
    { at: 'tags[]', words: 'changes type from string to integer' },
  ])
  assert.deepEqual(narrowings({ type: 'string' }, { type: 'string', enum: ['a'] }), [{ at: '', words: 'takes only "a"' }])
  const openMap = { type: 'object', additionalProperties: { type: 'object', properties: { n: { type: 'number' } } } }
  const closedMap = { type: 'object', additionalProperties: { type: 'object', properties: { n: { type: 'number' } }, additionalProperties: false } }
  assert.deepEqual(narrowings(openMap, closedMap), [{ at: '{}', words: 'closes to the members it names (additionalProperties false)' }])
  assert.deepEqual(narrowings({ type: 'object' }, { type: 'object', unevaluatedProperties: false }), [{ at: '', words: 'closes to the members it names (unevaluatedProperties false)' }])
  assert.deepEqual(narrowings(closedMap, openMap), [], 'opening one is widening')
  assert.deepEqual(narrowings({ type: 'object', additionalProperties: false }, { type: 'object', unevaluatedProperties: false }), [], 'closed by either keyword before, it closes nothing')
  assert.deepEqual(narrowings({ type: 'integer' }, { type: 'number' }), [])
  const open = { anyOf: [{ const: 'open' }, { type: 'string' }] }
  assert.deepEqual(narrowings(open, { enum: ['open'] }), [{ at: '', words: 'takes only "open"' }])
  assert.deepEqual(narrowings(open, { anyOf: [{ const: 'open' }] }), [{ at: '', words: 'takes only "open"' }])
  assert.deepEqual(narrowings(open, { anyOf: [{ const: 'open' }, { const: 'done' }, { type: 'string' }] }), [])
  assert.deepEqual(narrowings({ enum: ['a', 'b'] }, { type: 'string', enum: ['a', 'b'] }), [])
  assert.deepEqual(narrowings({ anyOf: [{ type: 'string' }, { type: 'number' }] }, { type: ['string', 'number'] }), [])
  assert.deepEqual(narrowings({ anyOf: [{ type: 'string' }, { type: 'number' }] }, { type: 'string' }), [{ at: '', words: 'changes type from string or number to string' }])
  const one = { type: 'object', properties: { key: { type: 'string' }, role: { type: 'string' } } }
  assert.deepEqual(narrowings(one, { anyOf: [one, { type: 'array', items: one }] }), [])
  assert.deepEqual(narrowings({ type: 'object', properties: { assignee: one } }, { type: 'object', properties: { assignee: { anyOf: [one, { type: 'array', items: one }] } } }), [])
  assert.deepEqual(narrowings({ type: 'string', maxLength: 200 }, { anyOf: [{ type: 'string', maxLength: 200 }, { type: 'array', items: { type: 'string' } }] }), [])
  assert.deepEqual(narrowings(one, { anyOf: [{ type: 'object', properties: {} }, { type: 'array', items: one }] }), [
    { at: 'key', words: 'is gone (removed or renamed)' },
    { at: 'role', words: 'is gone (removed or renamed)' },
  ])
  assert.deepEqual(narrowings({ type: 'string' }, { anyOf: [{ const: 'a' }, { type: 'string' }] }), [])
  const ab = { type: 'object', properties: { a: { type: 'string' }, b: { type: 'string' } } }
  assert.deepEqual(narrowings(ab, { ...ab, anyOf: [{ properties: { c: { type: 'number' } } }, { properties: { d: { type: 'number' } }, required: ['d'] }] }), [])
  const map = (priority: object) => ({ type: 'object', additionalProperties: { type: 'object', properties: { priority } } })
  assert.deepEqual(narrowings(map({ type: 'string' }), map({ type: 'number' })), [{ at: '{}.priority', words: 'changes type from string to number' }])
})

test("a stored shape that takes less than one frozen at its major is warned against its own freeze, the bundled one it replaces and its siblings, never refused; freeze keeps the shape first frozen", () => {
  const log = (priority: object) => ({ log: { scope: 'system', facts: { a: { schema: { type: 'object', properties: { key: { type: 'string' }, priority } } } } } })
  const shapes = (provides: string, priority: object) => JSON.stringify({ provides, major: 1, schemas: { 'streams.log.a': { type: 'object', properties: { key: { type: 'string' }, priority } } } })
  const mine = { ...ext('mine', { provides: 'tasks', version: '1.2', streams: log({ type: 'number' }) }), contract: JSON.stringify({ provides: 'tasks', major: 1, names: ['streams.log.a'] }), shapes: shapes('tasks', { type: 'string' }) }
  const ours = { ...ext('ours', { provides: 'tasks', version: '1.1' }), contract: JSON.stringify({ provides: 'tasks', major: 1, names: [] }), shapes: shapes('tasks', { type: 'string' }) }
  const r = resolved([mine, ours], { extensions: { ...added([mine]), ours: { path: '/ext/ours', off: true } } })
  assert.deepEqual(
    r.accepted.get('mine')!.problems.map((p) => [p.level, p.code, p.path, p.message]),
    [
      ['warn', 'contract', 'streams.log.facts.a.schema', 'streams.log.a takes less than its own contract.schemas.json froze at tasks 1.x: priority changes type from string to number. What was written to it before may no longer be read: widen it back, or write the narrower shape under a new name'],
      ['warn', 'contract', 'streams.log.facts.a.schema', 'streams.log.a takes less than ours froze at tasks 1.x: priority changes type from string to number. What was written to it before may no longer be read: widen it back, or write the narrower shape under a new name'],
    ],
  )
  const wider = { ...mine, text: ext('mine', { provides: 'tasks', version: '1.2', streams: log({ type: ['string', 'number'] }) }).text }
  assert.deepEqual(resolved([wider]).accepted.get('mine')!.problems, [])
  const broken = { ...wider, shapes: '{"provides":' }
  assert.deepEqual(resolved([broken]).accepted.get('mine')!.problems.map((p) => [p.level, p.code]), [['warn', 'contract']])
  const manifest = (priority: object, version = '1.2') => JSON.parse(ext('mine', { provides: 'tasks', version, streams: log(priority) }).text!)
  const held = JSON.parse(shapes('tasks', { type: 'string' }))
  assert.deepEqual(frozenShapes(manifest({ type: 'number' }), held), { shapes: held, narrowed: ['streams.log.a.priority changes type from string to number'] })
  assert.deepEqual(frozenShapes(manifest({ type: 'number' }, '2.0'), held).shapes.schemas['streams.log.a'], manifest({ type: 'number' }).streams.log.facts.a.schema)
  const heldOpen = JSON.parse(shapes('tasks', { type: 'object' }))
  assert.deepEqual(frozenShapes(manifest({ type: 'object', additionalProperties: false }), heldOpen), { shapes: heldOpen, narrowed: ['streams.log.a.priority closes to the members it names (additionalProperties false)'] }, 'a freeze keeps the open schema and says the closing, which a load says once, as closedFacts')
})

test("a replay through two implementations says what each no longer sees of the other's facts: a moved stream, a split code, a renamed member", () => {
  const reader = (id: string, streams: object) => {
    const r = resolved([ext(id, { provides: 'tasks', version: '1.0', streams })]).accepted.get(id)!
    return { stamp: `${id}@1.0`, manifest: r.manifest, schemas: r.schemas }
  }
  const task = (properties: object) => ({ schema: { type: 'object', required: ['key'], properties: { key: { type: 'string' }, ...properties } } })
  const a = reader('tasks-a', { log: { scope: 'system', facts: { a: task({ days: { type: 'number' }, assignee: { type: 'string' } }) } } })
  const b = reader('tasks-b', { log: { scope: 'system', facts: { a: task({ duration: { type: 'number' } }), s: task({ assignee: { type: 'string' } }) } }, items: { scope: 'system', facts: { a: task({}) } } })
  const at = Date.parse('2026-12-01T00:00:00Z')
  const streams = new Map([
    ['tasks.log', [
      [at, 'a', { key: 't1', days: 3, assignee: 'x' }, 'tasks-a@1.0'],
      [at + 1, 'a', { key: 't2', duration: 2 }, 'tasks-b@1.0'],
      [at + 2, 's', { key: 't2', assignee: 'y' }, 'tasks-b@1.0'],
      [at + 3, 'a', { key: 't3', days: 1 }, 'tasks-a@1.0'],
    ] as StreamFact[]],
    ['tasks.items', [[at + 4, 'a', { key: 't4' }, 'tasks-b@1.0']] as StreamFact[]],
  ])
  const words = (unseen: ReturnType<typeof unseenBy>) => unseen.map((u) => [u.stream, u.code, u.writer, u.why, u.count])
  assert.deepEqual(words(unseenBy(a, b, streams)), [
    ['tasks.log', 'a', 'tasks-b@1.0', "doesn't declare duration", 1],
    ['tasks.log', 's', 'tasks-b@1.0', 'declares no code s', 1],
    ['tasks.log', 'a', 'tasks-b@1.0', "declares days, which tasks-b@1.0 doesn't declare and none of its facts holds", 1],
    ['tasks.log', 'a', 'tasks-b@1.0', "declares assignee, which tasks-b@1.0 doesn't declare and none of its facts holds", 1],
    ['tasks.items', 'a', 'tasks-b@1.0', 'declares no stream items', 1],
  ])
  assert.deepEqual(words(unseenBy(b, a, streams)), [
    ['tasks.log', 'a', 'tasks-a@1.0', "doesn't declare days", 2],
    ['tasks.log', 'a', 'tasks-a@1.0', "doesn't declare assignee", 1],
    ['tasks.log', 'a', 'tasks-a@1.0', "declares duration, which tasks-a@1.0 doesn't declare and none of its facts holds", 2],
  ])
})

test("items into a collection of a capability it wants are a note while that capability doesn't run, and a warning when it runs without the collection", () => {
  const items = (id: string, fields: Fields) => ({ ...ext(id, { items: { 'mdp.langs': 'langs' }, ...fields }), items: { 'mdp.langs': { dir: `/ext/${id}/langs`, within: `/ext/${id}`, items: [] } } })
  const rust = items('rust', { wants: { mdp: '1.0' } })
  const off = resolved([rust, ext('mdp', { collections: { 'mdp.langs': { label: 'Languages', description: 'Grammars' } } })], { extensions: { rust: { path: '/ext/rust' }, mdp: { path: '/ext/mdp', off: true } } })
  assert.deepEqual(off.accepted.get('rust')!.problems.map((p) => [p.level, p.path]), [['info', 'wants.mdp'], ['info', 'items.mdp.langs']])
  const bare = resolved([rust, ext('mdp')])
  assert.deepEqual(bare.accepted.get('rust')!.problems.map((p) => [p.level, p.code, p.path]), [['warn', 'invalid', 'items.mdp.langs']])
})

test("a stream another implementation wrote to folds as the reader's own facts alone: the rest read past and counted, the log untouched, an added field still read", () => {
  const task = (properties: object) => ({ schema: { type: 'object', required: ['key', 'title'], properties: { key: { type: 'string' }, title: { type: 'string' }, ...properties } } })
  const reader = resolved([ext('tasks-a', { provides: 'tasks', streams: { log: { scope: 'system', facts: { a: task({ priority: { type: 'string' } }) } } } })]).accepted.get('tasks-a')!
  const dir = mkdtempSync(path.join(tmpdir(), 'read-past-'))
  const at = Date.parse('2026-12-01T00:00:00Z')
  const own: Required<StreamFact>[] = [
    [at + 1000, 'a', { key: 'a1', title: 'one' }, 'tasks-a@1.0'],
    [at + 4000, 'a', { key: 'a2', title: 'two', priority: 'high' }, 'tasks-a@1.0'],
    [at + 6000, 'a', { key: 'a3', title: 'three', due: '2027-01-01' }, 'tasks-a@1.0'],
  ]
  const theirs: Required<StreamFact>[] = [
    [at + 2000, 'a', { key: 'p2', title: 'four', priority: 3 }, 'tasks-prio@2.1'],
    [at + 3000, 'a', { key: 'p3', title: 'five', priority: 4 }, 'tasks-prio@2.1'],
    [at + 5000, 't', { id: 'b1', name: 'six' }, 'tasks-prio@2.1'],
  ]
  const write = (facts: Required<StreamFact>[], into: string) => {
    for (const [when, code, fact, writer] of [...facts].sort((x, y) => x[0] - y[0])) appendFact(into, 'tasks.log', when, code, fact, writer)
    const [file] = readdirSync(into)
    return path.join(into, file)
  }
  try {
    const mixed = write([...own, ...theirs], path.join(dir, 'mixed'))
    const alone = write(own, path.join(dir, 'alone'))
    const bytes = readFileSync(mixed)
    const fold: StreamFold = { stream: 'tasks.log', scope: 'system', init: [], step: (keys, [, , fact]) => [...(keys as string[]), (fact as { key: string }).key], readsPast: offOwnSchema(reader, 'log'), label: 'tasks-a' }
    const folded = foldOn(fold, streamFacts(readFileSync(mixed, 'utf8')).facts, undefined)
    assert.deepEqual(folded.state, foldOn(fold, streamFacts(readFileSync(alone, 'utf8')).facts, undefined).state)
    assert.deepEqual(folded.state, ['a1', 'a2', 'a3'])
    assert.equal(folded.count, 6)
    const problems = [...folded.past].map(([code, tally]) => readPastProblem('log', undefined, code, tally))
    assert.deepEqual(
      problems.map((p) => [p.level, p.code, p.path]),
      [
        ['warn', 'read-past', 'streams.log.facts.a'],
        ['info', 'read-past', 'streams.log'],
      ],
    )
    assert.match(problems[0].message, /^2 facts of code a read past, off its schema \(the first at priority: .*; the first stamped written by tasks-prio@2\.1\)$/)
    assert.match(problems[1].message, /^1 fact of code t read past: its manifest declares no such code \(the first stamped written by tasks-prio@2\.1\)$/)
    assert.deepEqual(readFileSync(mixed), bytes)
    const header = JSON.stringify({ stream: 'tasks.log', startedAt: at, version: 1 })
    const unstamped = streamFacts(`${header}\n[2,"a",{"key":"p2","title":"four","priority":3}]\n`).facts
    assert.deepEqual(unstamped, [[at + 2000, 'a', { key: 'p2', title: 'four', priority: 3 }]])
    const [[, before]] = foldOn(fold, unstamped, undefined).past
    assert.match(readPastProblem('log', undefined, 'a', before).message, /; each written unstamped, its writer unknown\)$/)
    const thenStamped = streamFacts(`${header}\n[2,"a",{"key":"p2","title":"four","priority":3}]\n[3,"a",{"key":"p3","title":"five","priority":4},"tasks-prio@2.1"]\n`).facts
    const [[, after]] = foldOn(fold, thenStamped, undefined).past
    assert.match(readPastProblem('log', undefined, 'a', after).message, /^2 facts .*\(the first at priority: .*; the first stamped written by tasks-prio@2\.1\)$/)
  } finally {
    rmSync(dir, { recursive: true })
  }
  const closed = (tower: string) => [ext('closed', { requires: { tower }, streams: { log: { scope: 'system', facts: { a: { schema: { type: 'object', properties: { at: { anyOf: [{ type: 'object', additionalProperties: false }, { type: 'string' }] } } } } } } } })]
  const refusedAt = (tower: string) => resolve(closed(tower), config({ extensions: added(closed(tower)) }), tower).refused.get('closed')!.problems.map((p) => [p.level, p.code, p.path])
  const nextMajor = `${Number(API_VERSION.split('.')[0]) + 1}.0`
  for (const tower of [API_VERSION, nextMajor]) assert.deepEqual(refusedAt(tower), [['error', 'invalid', 'streams.log.facts.a.schema.properties.at.anyOf.0']])
  const warned = resolved(closed(TOWER)).accepted.get('closed')!.problems
  assert.deepEqual(warned.map((p) => [p.level, p.code, p.path]), [['warn', 'invalid', 'streams.log.facts.a.schema.properties.at.anyOf.0']])
})

test("a session fact's and a spawn field's schema are open as a stream fact's: closed, warned below the tower that opened them and refused from it, a plain value never", () => {
  const closedObject = { type: 'object', properties: { who: { type: 'string' } }, additionalProperties: false }
  const closed = (tower: string) => [
    ext('closed', { requires: { tower }, facts: { pick: { schema: closedObject }, count: { schema: { type: 'integer' } } }, spawn: { fields: { role: { schema: { type: 'array', items: closedObject }, words: { label: 'Role' } } } } }),
  ]
  const at = [['invalid', 'facts.pick.schema'], ['invalid', 'spawn.fields.role.schema.items']]
  const refused = resolve(closed(API_VERSION), config({ extensions: added(closed(API_VERSION)) }), API_VERSION).refused.get('closed')!.problems
  assert.deepEqual(refused.map((p) => [p.level, p.code, p.path]), at.map((a) => ['error', ...a]))
  assert.match(refused[1].message, /^a spawn field's schema is open/)
  const warned = resolved(closed(TOWER)).accepted.get('closed')!.problems
  assert.deepEqual(warned.map((p) => [p.level, p.code, p.path]), at.map((a) => ['warn', ...a]))
})

test("a message block's shape is open as a fact's: closed at the root or a place, warned below the tower of the message rule and refused from it", () => {
  const closedObject = { type: 'object', properties: { verdict: { type: 'string' } }, additionalProperties: false }
  const verb = { scope: 'system', input: { type: 'object' }, reply: { type: 'object' }, message: { type: 'object', properties: { by: closedObject } } }
  const closed = (tower: string) => [ext('closed', { requires: { tower }, message: closedObject, verbs: { verdict: verb } })]
  const at = [['invalid', 'message'], ['invalid', 'verbs.verdict.message.properties.by']]
  const refused = resolve(closed(API_VERSION), config({ extensions: added(closed(API_VERSION)) }), API_VERSION).refused.get('closed')!.problems
  assert.deepEqual(refused.map((p) => [p.level, p.code, p.path]), at.map((a) => ['error', ...a]))
  assert.match(refused[0].message, /^a message block's shape is open/)
  const warned = resolved(closed(TOWER)).accepted.get('closed')!.problems
  assert.deepEqual(warned.map((p) => [p.level, p.code, p.path]), at.map((a) => ['warn', ...a]))
})
