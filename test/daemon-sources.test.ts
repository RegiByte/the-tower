import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { API_FILE, RECORD } from '../scripts/stamps.ts'
import { daemons, importsOf } from '../src/machine.ts'
import { systemPaths } from '../src/shared/paths.ts'
import { PENDING } from '../src/shared/versions.ts'

/**
 * `tower update` reads the host, terms and jobs daemons as stale when a file their code is built from was written after
 * they started (`changedSince`), and restarting one ends every session, shell or running job. A file every release
 * rewrites (its record, the API's version, any file holding a pending stamp) in a daemon's import graph would read it
 * as stale after every release, so none may be there.
 */

const REPO = path.join(import.meta.dirname, '..')

const movedByRelease = (file: string): boolean => file === RECORD || file === API_FILE || new RegExp(PENDING.source).test(readFileSync(path.join(REPO, file), 'utf8'))

/** The imports that lead from `from` to `to`, the first found breadth first. */
const chainTo = (graph: Record<string, string[]>, from: string, to: string): string[] => {
  const before = new Map<string, string>()
  const queue = [from]
  for (const file of queue)
    for (const next of graph[file] ?? [])
      if (next !== from && !before.has(next)) {
        before.set(next, file)
        queue.push(next)
      }
  const chain = [to]
  while (before.has(chain[0])) chain.unshift(before.get(chain[0])!)
  return chain
}

for (const daemon of daemons(systemPaths(path.join(REPO, 'config.json')), 0).filter((d) => d.name !== 'tower')) {
  test(`the ${daemon.name} daemon's code holds no file a release rewrites`, async () => {
    const graph = await importsOf(daemon.script, REPO)
    const chains = Object.keys(graph)
      .filter(movedByRelease)
      .map((file) => chainTo(graph, daemon.script, file).join(' -> '))
    assert.deepEqual(chains, [], `every release would make the ${daemon.name} daemon read as stale, through ${chains.join('; ')}: cut an import of each chain, keeping version constants out of a daemon's code`)
  })
}
