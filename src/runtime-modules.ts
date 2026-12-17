/**
 * The runtime modules of the extensions a process runs, imported into the registry (`src/shared/runtimes.ts`): the
 * tower's as each extension starts and halts (`src/tower/extensions.ts`), a CLI's once before it folds a log
 * (`loadRuntimes`). A module is imported afresh for each version of its extension, with every module it imports inside
 * its folder, and lends the library (`/lib/*.js`) as any server code of an extension's does.
 */
import path from 'node:path'
import './lent-modules.ts'
import { resolve } from './bridge/extensions.ts'
import { sourceHash } from './checkpoints.ts'
import { discover } from './extensions.ts'
import { importFresh } from './fresh-imports.ts'
import { API_VERSION } from './shared/api.ts'
import type { Manifest } from './shared/extensions.ts'
import type { Config } from './shared/model.ts'
import { contributeRuntime, type ContributedRuntime, type RuntimeModule } from './shared/runtimes.ts'

/** An extension as a runtime loads from it: its id, folder and manifest, one that declares `runtime`. */
type Declaring = { id: string; dir: string; manifest: Manifest }

const isFunction = (value: unknown): value is (...args: never[]) => unknown => typeof value === 'function'

/** What a module's default export lacks of a `RuntimeModule`, named as a path into it; none when it holds every part. */
const lackOf = (module: unknown): string | undefined => {
  const m = module as Partial<RuntimeModule> | undefined
  if (typeof m !== 'object' || m === null) return 'its default export, the runtime'
  if (typeof m.reader !== 'object' || m.reader === null) return 'reader'
  for (const part of ['normalizer', 'tools', 'askCall'] as const) if (!isFunction(m.reader[part])) return `reader.${part}`
  if (m.reader.asks !== undefined && (typeof m.reader.asks !== 'object' || !isFunction(m.reader.asks.read))) return 'reader.asks.read'
  for (const part of ['spawn', 'resume'] as const) if (!isFunction(m[part])) return part
  return undefined
}

/**
 * The runtime `a` contributes, its module imported as `version`, or a throw saying what its module lacks: the
 * extension doesn't start, and `tower extensions` says why.
 */
export const loadRuntime = async (a: Declaring, version: string): Promise<ContributedRuntime> => {
  const decl = a.manifest.runtime!
  const imported = await importFresh(a.dir, decl.module, version)
  const lack = lackOf(imported.default)
  if (lack) throw new Error(`${decl.module} lacks ${lack}: its default export is the runtime, { reader: { normalizer, tools, askCall, asks? }, spawn, resume } (RuntimeModule at /lib/runtime.js)`)
  return {
    id: a.id,
    declared: { label: decl.label, tested: decl.tested, statuses: decl.statuses, absent: decl.absent, ...(decl.models && { models: decl.models }) },
    module: imported.default as RuntimeModule,
    hash: sourceHash(path.join(a.dir, decl.module)),
  }
}

/**
 * Every runtime the extensions `config` accepts contribute, imported into this process's registry, for a CLI that folds
 * logs with no tower: one whose module can't load is said on stderr, and its sessions break where they are read, naming
 * the runtime. Read once per process: an extension's edits reach the next command.
 */
export const loadRuntimes = async (config: Config): Promise<void> => {
  const accepted = [...resolve(discover(config), config, API_VERSION).accepted.values()].filter((a) => a.manifest.runtime !== undefined)
  for (const a of accepted) {
    try {
      contributeRuntime(await loadRuntime(a, `cli-${process.pid}`))
    } catch (err) {
      console.error(`${a.id}: its runtime didn't load, so its sessions read as broken here: ${(err as Error).message}`)
    }
  }
}
