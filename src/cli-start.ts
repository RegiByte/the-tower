/**
 * Where `src/mod/bin/tower` starts the command: Node strips its types, and this turns on Node's compile cache before
 * the command's modules load, which `cli.ts` can't do itself since its static imports load before its body runs.
 *
 * The cache, `cache/compile/` in the system root, keeps V8's code for each module under a folder named by Node's
 * version, and each entry is checked against its module's source before use, so an edit or an upgrade compiles again
 * only what changed. Deleting it costs the next call its compile. It sets no environment, so nothing the command
 * starts inherits it. With no system root yet it stays off, so a call never makes the root `tower init` makes.
 */
import { existsSync } from 'node:fs'
import { enableCompileCache } from 'node:module'
import path from 'node:path'
import { configPath, systemPaths } from './shared/paths.ts'

const { config, cache } = systemPaths(configPath())
if (existsSync(path.dirname(config))) enableCompileCache(path.join(cache, 'compile'))
await import('./cli.ts')
