import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import { contributionsOf } from '../src/bridge/extensions.ts'
import { capabilityOf, Manifest } from '../src/shared/extensions.ts'
import { placements } from '../src/shared/regions.ts'

const page = { name: 'page', ...JSON.parse(readFileSync('renderers/page/renderer.json', 'utf8')) }

// Include a local tower-commons checkout with TOWER_COMMONS=/path/to/tower-commons.
for (const root of ['extensions', ...(process.env.TOWER_COMMONS ? [process.env.TOWER_COMMONS] : [])]) {
  for (const dir of readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.'))) {
    test(`page places the contributions of ${dir.name}`, () => {
      const m = Manifest.parse(JSON.parse(readFileSync(`${root}/${dir.name}/extension.json`, 'utf8')))
      const e = { ...contributionsOf(m), id: m.id, provides: capabilityOf(m), title: m.title, version: m.version, state: 'started' as const, bundled: true, problems: [] }
      const rows = placements(page, e)
      for (const v of e.views) assert.ok(rows.some((r) => r.views.includes(v)), v.id)
      for (const c of e.commands) assert.ok(rows.some((r) => r.commands.includes(c)), c.name)
      for (const a of Object.values(e.adds ?? {}).flat()) if (a !== 'slots') assert.ok(rows.some((r) => r.adds.includes(a)), a)
      for (const s of e.offeredSettings ?? []) assert.ok(rows.some((r) => r.settings.includes(s)), s.key)
      for (const f of e.spawn?.fields ?? []) assert.ok(rows.some((r) => r.fields.includes(f)), f.name)
      for (const name of e.renderers ?? []) assert.ok(rows.some((r) => r.renderers.includes(name)), name)
      for (const name of Object.keys(e.themes?.page ?? {})) assert.ok(rows.some((r) => r.themes.some(([id]) => id === name)), name)
    })
  }
}
