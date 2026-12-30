import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { importFresh } from '../src/fresh-imports.ts'
import { scratchDir } from './scratch.ts'

const SCRATCH = scratchDir('tower-fresh-')

/** What the folder's server module says after each of two edits of the module it imports, `lazy` by a dynamic import. */
const twice = async (server: string, words: string, linked: boolean) => {
  const root = mkdtempSync(path.join(SCRATCH, 'fresh-'))
  // Linked as an installed package is: the folder the link names stands in a node_modules.
  const folder = linked ? path.join(root, 'node_modules', 'folder') : path.join(root, 'folder')
  mkdirSync(folder, { recursive: true })
  if (linked) symlinkSync(folder, path.join(root, 'link'))
  const dir = linked ? path.join(root, 'link') : folder
  const said: unknown[] = []
  for (const n of [1, 2]) {
    writeFileSync(path.join(folder, words), `export const n = ${n}\n`)
    writeFileSync(path.join(folder, server), `import { n } from './${words}'\nexport default async () => [${n}, n, (await import('./${words}')).n]\n`)
    const module = await importFresh(dir, server, `${path.basename(root)}-${n}`)
    said.push(await (module.default as () => Promise<number[]>)())
  }
  return said
}

test('a new version loads a folder again whatever its modules are written as, the ones they import included', async () => {
  for (const server of ['server.js', 'server.ts', 'server.mjs'])
    for (const words of ['words.js', 'words.ts', 'words.mjs'])
      for (const linked of [false, true]) assert.deepEqual(await twice(server, words, linked), [[1, 1, 1], [2, 2, 2]], `${server} importing ${words}${linked ? ', through a link' : ''}`)
})
