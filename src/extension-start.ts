/**
 * `tower extensions check`'s throwaway process: an extension's server module imported and its `start` called with a ctx
 * that reaches nothing, to say whether what it returns matches its manifest, and what its folds return on the running
 * tower's board. Run as `extension-start.ts <dir> <settings>`, with that tower's `Running` on stdin, or nothing there when
 * none runs. Each line on stdout is JSON: `{folding}` as a fold first runs, `{folded}` once all have, and last the verdict, `{mismatch?, folds}`,
 * `{unloadable}` or `{threw}`. What the extension logs goes to stderr.
 */
import { mkdtempSync, readFileSync, rmSync, writeSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import './lent-modules.ts'
import { compileFolds, mismatchOf } from './bridge/extensions.ts'
import type { Folded, Folding, Running, StartVerdict } from './extension-check.ts'
import { MANIFEST_FILE } from './extensions.ts'
import { foldProblems } from './fold-check.ts'
import { API_VERSION, apiError } from './shared/api.ts'
import { capabilityOf, Manifest, type StartCtx, type Started } from './shared/extensions.ts'
import { thrownWords } from './shared/thrown.ts'

const START_MS = 10_000
const NO_TOWER = 'tower extensions check starts it with no tower: its ctx reaches nothing'

console.log = console.error
const [dir, settingsJson] = process.argv.slice(2)
const manifest = Manifest.parse(JSON.parse(readFileSync(path.join(dir, MANIFEST_FILE), 'utf8')))
const settings: unknown = JSON.parse(settingsJson)
const input = readFileSync(0, 'utf8')
const running: Running | undefined = input ? JSON.parse(input) : undefined
const controller = new AbortController()
/** A root of its own for the check, so that what start writes to its cache or the installations reaches no real system. */
const scratch = mkdtempSync(path.join(os.tmpdir(), 'tower-extension-check-'))
process.on('exit', () => rmSync(scratch, { recursive: true, force: true }))
const refuse = async (): Promise<never> => {
  throw new Error(NO_TOWER)
}

const ctx: StartCtx = {
  id: manifest.id,
  provides: capabilityOf(manifest),
  version: manifest.version,
  dir,
  installationsDir: path.join(scratch, 'installations'),
  cacheDir: path.join(scratch, 'cache', 'x', capabilityOf(manifest)),
  tower: { version: API_VERSION },
  settings,
  settingsOf: () => settings,
  on: () => true,
  every: () => {},
  log: (message) => console.error(message),
  signal: controller.signal,
  board: () => {
    throw new Error(NO_TOWER)
  },
  runtime: () => {
    throw new Error(NO_TOWER)
  },
  commands: () => {
    throw new Error(NO_TOWER)
  },
  jobs: { start: refuse, cancel: refuse },
  call: async () => apiError('unavailable', NO_TOWER),
  read: async () => apiError('unavailable', NO_TOWER),
  raise: async () => [],
  deps: Object.fromEntries([...Object.keys(manifest.requires), ...Object.keys(manifest.wants ?? {})].filter((cap) => cap !== 'tower').map((cap) => [cap, undefined])),
  streams: {
    append: refuse,
    read: () => ({
      [Symbol.asyncIterator]: () => ({ next: refuse }),
    }),
  },
  facts: { append: refuse },
  collections: { list: () => [], read: refuse, create: refuse, write: refuse, put: refuse, rename: refuse, delete: refuse },
  own: { streams: () => undefined, collections: () => [], facts: () => [] },
  run: refuse,
}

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
  let module: { default?: unknown }
  try {
    module = await import(pathToFileURL(path.join(dir, manifest.server)).href)
  } catch (err) {
    return { unloadable: thrownWords(err) }
  }
  if (typeof module.default !== 'function') return { mismatch: `${manifest.server} has no default export: its start`, folds: [] }
  let timer: NodeJS.Timeout | undefined
  const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error(`start didn't settle within ${START_MS / 1000} s`)), START_MS)))
  let started: unknown
  try {
    started = await Promise.race([Promise.resolve().then(() => (module.default as (ctx: unknown) => unknown)(ctx)), late])
  } catch (err) {
    return { threw: thrownWords(err) }
  } finally {
    clearTimeout(timer)
  }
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
