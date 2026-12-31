import assert from 'node:assert/strict'
import os from 'node:os'
import { test } from 'node:test'
import { checkedEdit, configValueAt, edited, type ConfigEdit, type Edited } from '../src/config-edit.ts'
import { configErrorFix, configReplyLine, parseConfigArgs, resolveConfigValue } from '../src/config-cli.ts'
import type { ApiError, ErrorCode } from '../src/shared/api.ts'
import type { Config } from '../src/shared/model.ts'

const HUB = os.tmpdir()

const CONFIG: Config = {
  runtimes: { claude: { argv: ['claude'] } },
  env: {},
  projects: { lab: { name: 'Lab', hub: HUB, repos: ['/elsewhere/a', '/elsewhere/b'] } },
}

/** The config with a shelf entry on its floor: objects in an array. */
const SHELVED: Config = { ...CONFIG, projects: { lab: { ...CONFIG.projects.lab, shelf: [{ label: 'KB', html: 'kb.html' }] } } }

const ok = (done: Edited | ApiError): Edited => {
  assert.notEqual(done.t, 'error', JSON.stringify(done))
  return done as Edited
}

const refused = (done: Edited | ApiError, code: ErrorCode) => {
  assert.equal(done.t, 'error', JSON.stringify(done))
  assert.equal((done as ApiError).code, code, (done as ApiError).message)
}

const lab = (config: Config) => config.projects.lab

test('add puts a key the config lacks, making objects on the way, and never overwrites', () => {
  const added = ok(edited(CONFIG, { t: 'add', key: ['projects', 'new'], value: { name: 'New', hub: HUB, repos: [] } }))
  assert.equal(added.t, 'added')
  assert.deepEqual(added.config.projects.new, { name: 'New', hub: HUB, repos: [] })
  assert.equal(CONFIG.projects.new, undefined, 'the config edited is a new value')
  assert.deepEqual(ok(edited(CONFIG, { t: 'add', key: ['renderers', 'page', 'layout'], value: {} })).config.renderers, { page: { layout: {} } })
  refused(edited(CONFIG, { t: 'add', key: ['projects', 'lab'], value: {} }), 'exists')
  refused(edited(CONFIG, { t: 'add', key: ['runtimes', 'claude', 'argv', 'x'], value: 1 }), 'refused')
  refused(edited(CONFIG, { t: 'add', key: ['projects', 'lab', 'name', 'x'], value: 1 }), 'refused')
})

test('add never takes an index: an array on the way is refused, append adds to it', () => {
  refused(edited(CONFIG, { t: 'add', key: ['projects', 'lab', 'repos', '2'], value: '/c' }), 'refused')
  refused(edited(CONFIG, { t: 'add', key: ['projects', 'lab', 'repos', '0', 'x'], value: '/c' }), 'refused')
})

test('append pushes onto an existing array, answers unchanged for a value it holds, and refuses anything else', () => {
  const appended = ok(edited(CONFIG, { t: 'append', key: ['projects', 'lab', 'repos'], value: '/elsewhere/c' }))
  assert.equal(appended.t, 'appended')
  assert.deepEqual(lab(appended.config).repos, ['/elsewhere/a', '/elsewhere/b', '/elsewhere/c'])
  const again = ok(edited(CONFIG, { t: 'append', key: ['projects', 'lab', 'repos'], value: '/elsewhere/a' }))
  assert.equal(again.t, 'unchanged')
  assert.equal(again.config, CONFIG)
  refused(edited(CONFIG, { t: 'append', key: ['projects', 'nope', 'repos'], value: '/c' }), 'not_found')
  refused(edited(CONFIG, { t: 'append', key: ['projects', 'lab', 'name'], value: '/c' }), 'refused')
})

test('append compares objects deep, key order aside', () => {
  const shelf = ['projects', 'lab', 'shelf']
  assert.equal(ok(edited(SHELVED, { t: 'append', key: shelf, value: { html: 'kb.html', label: 'KB' } })).t, 'unchanged')
  assert.equal(ok(edited(SHELVED, { t: 'append', key: shelf, value: { label: 'KB', html: 'other.html' } })).t, 'appended')
})

test('set replaces an existing value while it is still was, deep-equal', () => {
  const set = ok(edited(CONFIG, { t: 'set', key: ['projects', 'lab', 'name'], value: 'Lab 2', was: 'Lab' }))
  assert.equal(set.t, 'set')
  assert.equal(lab(set.config).name, 'Lab 2')
  refused(edited(CONFIG, { t: 'set', key: ['projects', 'lab', 'name'], value: 'Lab 2', was: 'Old' }), 'changed')
  refused(edited(CONFIG, { t: 'set', key: ['projects', 'lab', 'missing'], value: 1, was: 1 }), 'not_found')
  const whole = ok(edited(CONFIG, { t: 'set', key: ['projects', 'lab'], value: { ...lab(CONFIG), name: 'X' }, was: { repos: ['/elsewhere/a', '/elsewhere/b'], hub: HUB, name: 'Lab' } }))
  assert.equal(lab(whole.config).name, 'X')
})

test('remove deletes a key while it is still was', () => {
  const config = { ...CONFIG, renderer: 'page' } as Config
  const removed = ok(edited(config, { t: 'remove', key: ['renderer'], was: 'page' }))
  assert.equal(removed.t, 'removed')
  assert.equal(Object.hasOwn(removed.config, 'renderer'), false)
  refused(edited(config, { t: 'remove', key: ['renderer'], was: 'tower3d' }), 'changed')
  refused(edited(config, { t: 'remove', key: ['nope'], was: null }), 'not_found')
})

test('through arrays: an index is digits below the length; set replaces the element, remove splices it out', () => {
  const repos = ['projects', 'lab', 'repos']
  assert.deepEqual(lab(ok(edited(CONFIG, { t: 'set', key: [...repos, '1'], value: '/elsewhere/z', was: '/elsewhere/b' })).config).repos, ['/elsewhere/a', '/elsewhere/z'])
  assert.deepEqual(lab(ok(edited(CONFIG, { t: 'remove', key: [...repos, '0'], was: '/elsewhere/a' })).config).repos, ['/elsewhere/b'])
  refused(edited(CONFIG, { t: 'remove', key: [...repos, '0'], was: '/elsewhere/b' }), 'changed')
  for (const index of ['2', '-1', '01x', 'length', '1.0']) {
    refused(edited(CONFIG, { t: 'set', key: [...repos, index], value: '/x', was: '/elsewhere/b' }), 'not_found')
    refused(edited(CONFIG, { t: 'remove', key: [...repos, index], was: '/elsewhere/b' }), 'not_found')
  }
  const label = ok(edited(SHELVED, { t: 'set', key: ['projects', 'lab', 'shelf', '0', 'label'], value: 'Docs', was: 'KB' }))
  assert.equal(lab(label.config).shelf?.[0]?.label, 'Docs')
})

test('a key through a prototype name is invalid, whatever the verb', () => {
  const edits: ConfigEdit[] = [
    { t: 'add', key: ['__proto__', 'x'], value: 1 },
    { t: 'append', key: ['projects', 'constructor'], value: 1 },
    { t: 'set', key: ['prototype'], value: 1, was: 1 },
    { t: 'remove', key: ['projects', '__proto__'], was: 1 },
  ]
  for (const edit of edits) refused(edited(CONFIG, edit), 'invalid')
})

test('an edit bringing a new problem is refused, a warning included; problems the config had already hold nothing back', () => {
  refused(checkedEdit(CONFIG, { t: 'add', key: ['extentions'], value: {} }), 'config')
  refused(checkedEdit(CONFIG, { t: 'add', key: ['projects', 'lab', 'colour'], value: 'red' }), 'config')
  refused(checkedEdit(CONFIG, { t: 'set', key: ['projects', 'lab', 'hub'], value: '/no/such/folder', was: HUB }), 'config')
  refused(checkedEdit(CONFIG, { t: 'add', key: ['extensions', 'ghost'], value: { path: '/no/such/ext' } }), 'config')
  const failing = { ...CONFIG, projects: { ...CONFIG.projects, broken: { name: 'Broken', hub: '/no/such/folder', repos: [] } } }
  const warned = { ...failing, colour: 'red' } as Config
  const done = ok(checkedEdit(warned, { t: 'add', key: ['projects', 'new'], value: { name: 'New', hub: HUB, repos: [] } }))
  assert.equal(done.t, 'added')
  assert.equal(ok(checkedEdit(warned, { t: 'append', key: ['projects', 'lab', 'repos'], value: '/elsewhere/a' })).t, 'unchanged')
})

test('removing a repo before one the user already had broken is not refused for the broken one moving up', () => {
  const removed = checkedEdit(CONFIG, { t: 'remove', key: ['projects', 'lab', 'repos', '0'], was: '/elsewhere/a' })
  assert.notEqual(removed.t, 'error', JSON.stringify(removed))
  const doubled = { ...CONFIG, projects: { lab: { ...CONFIG.projects.lab, repos: [HUB, '/elsewhere/b'] } } }
  refused(checkedEdit(doubled, { t: 'set', key: ['projects', 'lab', 'repos', '0'], value: '/elsewhere/b', was: HUB }), 'config')
})

test('configValueAt reads objects, array indices and falsy values, and refuses missing or prototype keys', () => {
  assert.deepEqual(configValueAt(CONFIG, ['projects', 'lab', 'name']), { value: 'Lab' })
  assert.deepEqual(configValueAt(CONFIG, ['projects', 'lab', 'repos', '1']), { value: '/elsewhere/b' })
  const withFalsy = { ...CONFIG, env: { EMPTY: '' }, retention: { days: 0 } } as Config
  assert.deepEqual(configValueAt(withFalsy, ['env', 'EMPTY']), { value: '' })
  assert.deepEqual(configValueAt(withFalsy, ['retention', 'days']), { value: 0 })
  for (const missing of [['nope'], ['projects', 'lab', 'repos', '2'], ['projects', 'lab', 'repos', 'length']]) {
    const res = configValueAt(CONFIG, missing)
    assert.equal('t' in res && res.t === 'error' && res.code, 'not_found')
  }
  for (const unsafe of [['__proto__'], ['projects', 'constructor'], ['prototype']]) {
    const res = configValueAt(CONFIG, unsafe)
    assert.equal('t' in res && res.t === 'error' && res.code, 'invalid')
  }
})

test('parseConfigArgs parses dotted keys, --key-json, --was in any position, negative numbers and --help', () => {
  assert.deepEqual(parseConfigArgs(['check']), { t: 'check' })
  assert.deepEqual(parseConfigArgs(['check', '--help']), { t: 'help', usage: 'Usage: tower config check' })
  assert.deepEqual(parseConfigArgs(['get']), { t: 'get' })
  assert.deepEqual(parseConfigArgs(['get', 'projects.lab.repos.0']), {
    t: 'get',
    target: { key: ['projects', 'lab', 'repos', '0'], raw: 'projects.lab.repos.0', keyJson: false },
  })
  assert.deepEqual(parseConfigArgs(['get', '--key-json', '["renderers","page","layout","card.head"]']), {
    t: 'get',
    target: { key: ['renderers', 'page', 'layout', 'card.head'], raw: '["renderers","page","layout","card.head"]', keyJson: true },
  })
  assert.deepEqual(parseConfigArgs(['add', 'projects.lab.color', '"#7fb069"']), {
    t: 'add',
    target: { key: ['projects', 'lab', 'color'], raw: 'projects.lab.color', keyJson: false },
    rawValue: '"#7fb069"',
  })
  assert.deepEqual(parseConfigArgs(['add', 'projects.lab.color']), {
    t: 'add',
    target: { key: ['projects', 'lab', 'color'], raw: 'projects.lab.color', keyJson: false },
    rawValue: undefined,
  })
  assert.deepEqual(parseConfigArgs(['append', 'projects.lab.repos', '"/c"']), {
    t: 'append',
    target: { key: ['projects', 'lab', 'repos'], raw: 'projects.lab.repos', keyJson: false },
    rawValue: '"/c"',
  })
  assert.deepEqual(parseConfigArgs(['set', 'projects.lab.name', '"Lab 2"', '--was', '"Lab"']), {
    t: 'set',
    target: { key: ['projects', 'lab', 'name'], raw: 'projects.lab.name', keyJson: false },
    rawValue: '"Lab 2"',
    was: 'Lab',
  })
  assert.deepEqual(parseConfigArgs(['set', '--was=null', 'projects.lab.x', '-1']), {
    t: 'set',
    target: { key: ['projects', 'lab', 'x'], raw: 'projects.lab.x', keyJson: false },
    rawValue: '-1',
    was: null,
  })
  assert.deepEqual(parseConfigArgs(['set', 'projects.lab.n', '0', '--was', 'false']), {
    t: 'set',
    target: { key: ['projects', 'lab', 'n'], raw: 'projects.lab.n', keyJson: false },
    rawValue: '0',
    was: false,
  })
  assert.deepEqual(parseConfigArgs(['remove', '--was', '"Lab"', 'projects.lab.name']), {
    t: 'remove',
    target: { key: ['projects', 'lab', 'name'], raw: 'projects.lab.name', keyJson: false },
    was: 'Lab',
  })
})

test('parseConfigArgs and resolveConfigValue reject bad keys, missing --was, duplicate flags and invalid JSON clearly', () => {
  const bad = (args: string[]) => {
    const res = parseConfigArgs(args)
    assert.equal(res.t, 'bad', JSON.stringify(res))
    return res as Extract<typeof res, { t: 'bad' }>
  }
  assert.match(bad([]).message, /Usage: tower config/)
  assert.match(bad(['nope']).message, /Unknown config subcommand/)
  assert.match(bad(['check', 'extra']).message, /takes no arguments/)
  assert.match(bad(['get', '--key-json']).message, /requires a key/)
  assert.match(bad(['get', '["projects","lab"]']).message, /pass --key-json/)
  assert.match(bad(['get', '--key-json', '[]']).message, /non-empty JSON array/)
  assert.match(bad(['get', '--key-json', '["a",""]']).message, /non-empty JSON array/)
  assert.match(bad(['get', 'a..b']).message, /no empty parts/)
  assert.match(bad(['add', 'projects.lab', '1', '--was', '0']).message, /only for set and remove/)
  assert.match(bad(['set', 'projects.lab.name', '"x"']).message, /requires --was/)
  assert.match(bad(['set', 'projects.lab.name', '"x"']).fix ?? '', /tower config get projects\.lab\.name/)
  assert.match(bad(['remove', 'projects.lab.name']).message, /requires --was/)
  assert.match(bad(['remove', 'projects.lab.name', '--was', 'Lab']).message, /quote strings/)
  assert.match(bad(['remove', 'projects.lab.name', '--was', '"a"', '--was', '"b"']).message, /given twice/)
  assert.match(bad(['remove', 'projects.lab.name', 'extra', '--was', '"a"']).message, /Unexpected argument/)
  assert.match(bad(['get', '--bogus']).message, /Unknown flag/)

  const unquoted = resolveConfigValue('page', 'add')
  assert.equal(unquoted.ok, false)
  assert.match((unquoted as Extract<typeof unquoted, { ok: false }>).message, /quote strings/)
  assert.deepEqual(resolveConfigValue('false', 'set'), { ok: true, value: false })
  assert.deepEqual(resolveConfigValue('0', 'set'), { ok: true, value: 0 })
  assert.equal(resolveConfigValue('   ', 'add').ok, false)
})

test('configReplyLine and configErrorFix format confirmations, port restart note and retry hints', () => {
  assert.equal(configReplyLine({ t: 'added', key: 'projects.lab.color' }, ['projects', 'lab', 'color']), 'Added projects.lab.color.')
  assert.equal(configReplyLine({ t: 'unchanged', key: 'projects.lab.repos' }, ['projects', 'lab', 'repos']), 'Unchanged: projects.lab.repos already holds that value.')
  assert.match(configReplyLine({ t: 'set', key: 'port' }, ['port']), /restart the tower/)
  assert.match(configErrorFix('changed', { key: ['renderers', 'page', 'layout', 'card.head'], raw: '["renderers","page","layout","card.head"]', keyJson: true }, '/docs/config.md') ?? '', /--key-json '\["renderers","page","layout","card\.head"\]'/)
  assert.match(configErrorFix('config', { key: ['projects', 'lab', 'colour'], raw: 'projects.lab.colour', keyJson: false }, '/docs/config.md') ?? '', /\/docs\/config\.md/)
})
