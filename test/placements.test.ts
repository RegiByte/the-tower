import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import { foundIn } from '../src/extensions.ts'
import { API_VERSION } from '../src/shared/api.ts'
import { contributionsOf, previewContributions } from '../src/bridge/contributions.ts'
import { registry, resolve } from '../src/bridge/extensions.ts'
import { capabilityOf, Manifest } from '../src/shared/extensions.ts'
import { placements } from '../src/shared/regions.ts'
import { readStamps } from '../src/shared/versions.ts'

const phone = JSON.parse(readFileSync('extensions/phone/renderer/renderer.json', 'utf8'))
const page = { name: 'page', renderers: [{ name: 'phone', ...phone }], ...JSON.parse(readFileSync('renderers/page/renderer.json', 'utf8')) }

// Include a local tower-commons checkout with TOWER_COMMONS=/path/to/tower-commons.
for (const root of ['extensions', ...(process.env.TOWER_COMMONS ? [process.env.TOWER_COMMONS] : [])]) {
  for (const dir of readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.'))) {
    test(`page places the contributions of ${dir.name}`, () => {
      const m = Manifest.parse(JSON.parse(readStamps(readFileSync(`${root}/${dir.name}/extension.json`, 'utf8'))))
      const e = { ...contributionsOf(m), id: m.id, provides: capabilityOf(m), title: m.title, version: m.version, state: 'started' as const, bundled: true, problems: [] }
      const rows = placements(page, e)
      const preview = previewContributions(m, [])
      assert.ok(preview)
      assert.deepEqual(placements(page, preview), rows)
      const where = (name: string) => rows.filter((r) => r.views.some((v) => v.id === name)).map((r) => r.region.id)
      if (dir.name === 'files') {
        assert.deepEqual(where('files/explorer'), ['card.panes'])
        assert.deepEqual(where('files/code'), ['file.open'])
      }
      if (dir.name === 'reviews') {
        assert.deepEqual(where('reviews/thread'), ['card.panes'])
        assert.deepEqual(where('reviews/checkout-thread'), ['board.main'])
      }
      // No bundled renderer declares a region on a thread, and the view opts out of board.main: a user's whiteboard holds it.
      const unplaced = dir.name === 'comms' ? ['comms/thread'] : []
      if (dir.name === 'comms') assert.deepEqual(where('comms/thread'), [])
      if (dir.name === 'tower3d') assert.deepEqual(rows.flatMap((r) => r.renderers), ['tower3d'])
      if (dir.name === 'phone') assert.deepEqual(rows.filter((r) => r.renderers.length).map((r) => r.region.id), ['board.screen'])
      if (dir.name === 'guides') assert.ok(!rows.some((r) => r.region.id === 'board.sign' && r.commands.some((c) => c.name === 'open')))
      for (const v of e.views.filter((v) => !unplaced.includes(v.id))) assert.ok(rows.some((r) => r.views.includes(v)), v.id)
      for (const c of e.commands) assert.ok(rows.some((r) => r.commands.includes(c)), c.name)
      for (const a of Object.values(e.adds ?? {}).flat()) if (a !== 'slots') assert.ok(rows.some((r) => r.adds.includes(a)), a)
      for (const s of e.offeredSettings ?? []) assert.ok(rows.some((r) => r.settings.includes(s)), s.key)
      for (const f of e.spawn?.fields ?? []) assert.ok(rows.some((r) => r.fields.includes(f)), f.name)
      for (const name of e.renderers ?? []) assert.ok(rows.some((r) => r.renderers.includes(name)), name)
      for (const name of Object.keys(e.themes?.page ?? {})) assert.ok(rows.some((r) => r.themes.some(([id]) => id === name)), name)
    })
  }
}

test('disabled extensions keep their declarations and skill names', () => {
  const found = ['reviews', 'roles'].map((id) => foundIn(id, true, id === 'reviews' ? 'extensions/reviews' : 'examples/extensions/roles'))
  const resolved = resolve(found, { runtimes: { claude: { argv: ['claude'] } }, projects: {}, extensions: { reviews: { off: true }, roles: { off: true } } }, API_VERSION)
  const [reviews, roles] = registry(resolved, new Map(), 0).extensions
  assert.equal(reviews!.state, 'off')
  assert.ok(reviews!.skills?.includes('review'))
  assert.equal(roles!.state, 'off')
  const rows = placements(page, roles!)
  assert.ok(rows.find((r) => r.region.id === 'board.hire')?.fields.some((f) => f.name === 'role'))
  assert.ok(rows.find((r) => r.region.id === 'settings.extensions')?.settings.some((s) => s.key === 'hireDefault'))
  const adds = placements(page, { ...roles!, adds: { board: ['asks'], floor: ['asks'] } })
  assert.deepEqual(adds.find((r) => r.region.id === 'floor.section')?.adds, ['asks'])
  const hidden = placements({ ...page, layout: { 'card.panes': { hidden: ['reviews/thread'] } } }, reviews!)
  assert.ok(!hidden.find((r) => r.region.id === 'card.panes')?.views.some((v) => v.id === 'reviews/thread'))
})
