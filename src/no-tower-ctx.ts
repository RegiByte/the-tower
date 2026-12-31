/**
 * The ctx an extension is started with outside any tower, by `tower extensions check` and `replies`: every member that
 * would reach a tower refuses, and `scratch`, the throwaway process's own root, holds its cache and the installations,
 * so that what start writes there reaches no real system. `start` is run as the tower runs it, within its own 10 s.
 */
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { API_VERSION, apiError } from './shared/api.ts'
import { capabilityOf, type Manifest, type StartCtx } from './shared/extensions.ts'
import { thrownWords } from './shared/thrown.ts'

const START_MS = 10_000

export const NO_TOWER = 'it is started with no tower: its ctx reaches nothing'

const refuse = async (): Promise<never> => {
  throw new Error(NO_TOWER)
}

const unreachable = (): never => {
  throw new Error(NO_TOWER)
}

/** A ctx that reaches nothing, for `manifest`'s folder `dir`, with `settings` and its cache and installations under `scratch`. */
export const noTowerCtx = (manifest: Manifest, dir: string, settings: unknown, scratch: string, signal: AbortSignal): StartCtx => ({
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
  signal,
  board: unreachable,
  runtime: unreachable,
  commands: unreachable,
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
})

/** What importing the server module and calling its `start` gave: what it returned, or why there is nothing to hold to the manifest. */
export type StartOutcome = { started: unknown } | { unloadable: string } | { threw: string } | { noStart: string }

/** The folder's server module imported and its default export called with `ctx`, within its 10 s. */
export const startIn = async (manifest: Manifest & { server: string }, dir: string, ctx: StartCtx): Promise<StartOutcome> => {
  let module: { default?: unknown }
  try {
    module = await import(pathToFileURL(path.join(dir, manifest.server)).href)
  } catch (err) {
    return { unloadable: thrownWords(err) }
  }
  if (typeof module.default !== 'function') return { noStart: `${manifest.server} has no default export: its start` }
  let timer: NodeJS.Timeout | undefined
  const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error(`start didn't settle within ${START_MS / 1000} s`)), START_MS)))
  try {
    return { started: await Promise.race([Promise.resolve().then(() => (module.default as (ctx: unknown) => unknown)(ctx)), late]) }
  } catch (err) {
    return { threw: thrownWords(err) }
  } finally {
    clearTimeout(timer)
  }
}
