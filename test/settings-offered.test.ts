import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { checkedSetting, offeredSettings, settingUnset, settingWrite, type OfferedSetting } from '../src/shared/settings-offered.ts'
import type { Config } from '../src/shared/model.ts'
import { edited, type ConfigEdit } from '../src/config-edit.ts'
import { parseSettings } from '../src/bridge/extensions.ts'
import { zodOf } from '../src/shared/json-schema.ts'

const CONFIG = { runtimes: { claude: { argv: ['claude'] } }, projects: {} } as unknown as Config

const ROOT = path.join(import.meta.dirname, '..')
const manifest = (dir: string) => JSON.parse(readFileSync(path.join(ROOT, dir, 'extension.json'), 'utf8'))

const offered = (schema: Record<string, unknown>, key: string): OfferedSetting => {
  const setting = offeredSettings(schema).offered.find((s) => s.key === key)
  assert.ok(setting, `${key} should be offered`)
  return setting
}

const marked = (property: Record<string, unknown>, required: string[] = []) => offered({ type: 'object', properties: { k: { ...property, 'x-settings': 'extensions' } }, required }, 'k')

test("a field's text is checked by its property's whole schema, as the config's parse checks it", async () => {
  assert.equal((await checkedSetting(marked({ type: 'string', minLength: 3 }), 'ab')).t, 'refused')
  assert.equal((await checkedSetting(marked({ type: 'number', exclusiveMinimum: 0 }), '0')).t, 'refused')
  assert.deepEqual(await checkedSetting(marked({ type: 'integer', minimum: 1 }), '3'), { t: 'set', value: 3 })
  assert.deepEqual(await checkedSetting(marked({ type: 'number' }), 'many'), { t: 'refused', why: 'k takes a number' })
})

test("a property's $ref reaches the root's $defs, as in the config's parse", async () => {
  const setting = offered({ type: 'object', $defs: { d: { type: 'string', minLength: 2 } }, properties: { r: { type: 'string', $ref: '#/$defs/d', 'x-settings': 'extensions' } } }, 'r')
  assert.deepEqual(await checkedSetting(setting, 'abc'), { t: 'set', value: 'abc' })
  assert.equal((await checkedSetting(setting, 'a')).t, 'refused')
})

test('an empty field unsets a key its schema does not require, and is refused for one it does', async () => {
  assert.deepEqual(await checkedSetting(marked({ type: 'string', pattern: '^/' }), ''), { t: 'unset' })
  assert.deepEqual(await checkedSetting(marked({ type: 'string' }, ['k']), ' '), { t: 'refused', why: 'k needs a value' })
})

test("roles' hireDefault set from the dialog, then cleared, leaves the config without the key", async () => {
  const hireDefault = offered(manifest('examples/extensions/roles').settings, 'hireDefault')
  const applied = (config: Config, write: ReturnType<typeof settingWrite> | ReturnType<typeof settingUnset>): Config => {
    assert.ok(write, 'a write')
    const edit = { ...write.body, t: write.verb.slice('config/'.length) } as ConfigEdit
    const next = edited(config, edit)
    assert.ok('config' in next, JSON.stringify(next))
    return next.config
  }
  const roles = (config: Config) => config.extensions?.roles?.settings as Record<string, unknown> | undefined

  const set = await checkedSetting(hireDefault, 'reviewer')
  assert.equal(set.t, 'set')
  const withRole = applied(CONFIG, settingWrite(CONFIG, 'roles', 'hireDefault', set.t === 'set' && set.value))
  assert.equal(roles(withRole)?.hireDefault, 'reviewer')

  assert.deepEqual(await checkedSetting(hireDefault, ''), { t: 'unset' })
  const cleared = applied(withRole, settingUnset(withRole, 'roles', 'hireDefault'))
  assert.ok(!('hireDefault' in (roles(cleared) ?? {})), 'hireDefault should be gone')
  assert.equal(settingUnset(cleared, 'roles', 'hireDefault'), undefined, 'a key already absent writes nothing')
})

test("grid's described flash refuses a value it doesn't take by naming the values it takes, as an enum does", () => {
  const schema = zodOf(manifest('examples/extensions/grid').settings)
  assert.ok(typeof schema !== 'string', String(schema))
  const parsed = parseSettings(schema, { flash: 'blinky' }, 'extensions.grid.settings')
  assert.equal(parsed.ok, false)
  assert.deepEqual(!parsed.ok && parsed.problems, [{ path: 'extensions.grid.settings.flash', message: 'Invalid option: expected one of "off"|"steady"|"blink"' }])
  assert.deepEqual(parseSettings(schema, {}, 'extensions.grid.settings'), { ok: true, value: { flash: 'off' } })
})

test('a marked property giving both an enum and a oneOf, or a const of no scalar, is a mark problem', () => {
  const problems = (property: Record<string, unknown>) => offeredSettings({ type: 'object', properties: { k: { ...property, 'x-settings': 'alerts' } } }).problems.map((p) => p.key)
  assert.deepEqual(problems({ type: 'string', enum: ['a'], oneOf: [{ const: 'a', title: 'A' }] }), ['settings.properties.k.oneOf'])
  assert.deepEqual(problems({ oneOf: [{ const: null, title: 'None' }] }), ['settings.properties.k.oneOf'])
  assert.deepEqual(problems({ oneOf: [{ const: { a: 1 }, title: 'An object' }] }), ['settings.properties.k.oneOf'])
  assert.deepEqual(offered({ type: 'object', properties: { k: { type: 'string', 'x-settings': 'alerts', oneOf: [{ const: 'a', title: 'A', description: 'Does a.' }] } } }, 'k').choices, [{ value: 'a', label: 'A', tip: 'Does a.' }])
})

test('a default that looks like a oneOf of consts stays as written', () => {
  const schema = zodOf({ type: 'object', properties: { n: { type: 'object', default: { oneOf: [{ const: 'x' }] } } } })
  assert.ok(typeof schema !== 'string', String(schema))
  assert.deepEqual(parseSettings(schema, {}, 'at'), { ok: true, value: { n: { oneOf: [{ const: 'x' }] } } })
})
