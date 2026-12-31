/**
 * `tower extensions check`'s throwaway process: an extension's server module imported and its `start` called with a ctx
 * that reaches nothing, to say whether what it returns matches its manifest, and what its folds return on the running
 * tower's board. Run as `extension-start.ts <dir> <settings> <scratch>`, with that tower's `Running` on stdin, or nothing
 * there when none runs; `scratch` is the check's own root for its cache and the installations, so that what start writes
 * there reaches no real system. Each line on stdout is JSON: `{folding}` as a fold first runs, `{folded}` once all have, and last the verdict, `{mismatch?, folds}`,
 * `{unloadable}` or `{threw}`. What the extension logs goes to stderr.
 */
import { readFileSync, writeSync } from 'node:fs'
import path from 'node:path'
import './lent-modules.ts'
import { compileFolds, mismatchOf } from './bridge/extensions.ts'
import type { Folded, Folding, Running, StartVerdict } from './extension-check.ts'
import { MANIFEST_FILE } from './extensions.ts'
import { readStamps } from './shared/versions.ts'
import { foldProblems } from './fold-check.ts'
import { noTowerCtx, startIn } from './no-tower-ctx.ts'
import { capabilityOf, Manifest, type Started } from './shared/extensions.ts'

console.log = console.error
const [dir, settingsJson, scratch] = process.argv.slice(2)
const manifest = Manifest.parse(JSON.parse(readStamps(readFileSync(path.join(dir, MANIFEST_FILE), 'utf8'))))
const settings: unknown = JSON.parse(settingsJson)
const input = readFileSync(0, 'utf8')
const running: Running | undefined = input ? JSON.parse(input) : undefined
const controller = new AbortController()
const ctx = noTowerCtx(manifest, dir, settings, scratch, controller.signal)

/** Says where the folds stand, at once: one that never returns lets nothing be written after it. */
const say = (line: Folding | Folded) => void writeSync(1, `${JSON.stringify(line)}\n`)
const folding = (kind: string) => say({ folding: kind })

/** What the folds it returned make of the running tower's board. */
const foldsOf = (started: Started) => {
  if (!running) return []
  const problems = foldProblems({ manifest, specs: compileFolds(manifest, capabilityOf(manifest)).folds, started, settings }, running, folding)
  say({ folded: true })
  return problems
}

/** What `start` returned, held to the manifest, and its folds run; the verdict once its halt ran. */
const verdict = async (): Promise<StartVerdict> => {
  if (!manifest.server) return { folds: [] }
  const outcome = await startIn({ ...manifest, server: manifest.server }, dir, ctx)
  if ('unloadable' in outcome) return { unloadable: outcome.unloadable }
  if ('threw' in outcome) return { threw: outcome.threw }
  if ('noStart' in outcome) return { mismatch: outcome.noStart, folds: [] }
  const { started } = outcome
  const mismatch = mismatchOf(started, manifest)
  const folds = mismatch ? [] : foldsOf((started ?? {}) as Started)
  try {
    const halt = (started as { halt?: unknown } | undefined)?.halt
    if (typeof halt === 'function') await halt()
  } finally {
    controller.abort()
  }
  return { ...(mismatch && { mismatch }), folds }
}

const said = await verdict()
process.stdout.write(`${JSON.stringify(said)}\n`, () => process.exit(0))
