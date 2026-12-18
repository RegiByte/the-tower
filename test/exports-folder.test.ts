import assert from 'node:assert/strict'
import { test } from 'node:test'
import { embedPage, moduleEntries } from '../extensions/exports/embed.ts'
import { bundleModules } from '../extensions/exports/modules.ts'

const JS = 'text/javascript'
const FOLDER = '/Users/someone/secret-proj/site'

test('an exported page says nothing of its folder on disk, whatever its modules fail on', async () => {
  const files: Record<string, string> = {
    'lib/a.js': 'import { nope } from "./b.js"; window.a = nope',
    'lib/b.js': 'export const yes = 1',
    'lib/broken.js': 'let x = ;',
    'lib/ok.js': 'import { yes } from "./b.js"; window.ok = yes',
  }
  const carried = new Map(Object.entries(files).map(([f, text]) => [f, { type: JS, bytes: new TextEncoder().encode(text) }]))
  const text = '<body><script type="module" src="lib/a.js"></script><script type="module" src="lib/broken.js"></script>'
    + '<script type="module" src="lib/ok.js"></script><script type="module">import x from "../../../../etc/x.js"</script></body>'
  const target = `${FOLDER}/index.html`
  const modules = await bundleModules(moduleEntries(text), { target, carried, imports: {} })
  const { html } = embedPage({ target, text, files: [], loads: [], carried, tower: new Map(), modules })
  assert.ok(!html.includes('/Users/someone'), 'no part of the page\'s folder on disk')
  assert.match(html, /No matching export in &quot;carried:lib\/b\.js&quot;/)
  assert.match(html, /\/\/ carried:lib\/ok\.js/)
})
