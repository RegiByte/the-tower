import assert from 'node:assert/strict'
import { test } from 'node:test'
import { embedPage, moduleEntries } from '../extensions/exports/embed.ts'
import { bundleModules } from '../extensions/exports/modules.ts'

const JS = 'text/javascript'
const carried = new Map([['t.js', { type: JS, bytes: new TextEncoder().encode('window.ran = "template"') }], ['b.js', { type: JS, bytes: new TextEncoder().encode('window.ran = "b"') }]])

test('an export leaves a module script inside a <template> out of its bundle, as the shown read does', async () => {
  const text = '<body><template><script type="module" src="t.js"></script></template><script type="module" src="b.js"></script></body>'
  const target = '/lab/site/index.html'
  const modules = await bundleModules(moduleEntries(text), { target, carried, imports: {} })
  const { html } = embedPage({ target, text, files: [], loads: [], carried, tower: new Map(), modules })
  const live = html.replace(/<template>[\s\S]*?<\/template>/g, '')
  assert.ok(!html.match(/<template>[\s\S]*?<\/template>/)?.[0].includes('window.ran = "b"'), 'b.js, a live script, is not moved inside the template')
  assert.ok(live.includes('window.ran = "b"'), 'b.js runs')
  assert.ok(!live.includes('window.ran = "template"'), 't.js, inert, does not run')
})
