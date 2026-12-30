import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after } from 'node:test'

/**
 * A folder of the test file's own in the system's temp folder, removed with everything in it once the file's tests
 * end. Folders a run leaves behind pile up between runs, and a temp folder holding many slows every tool that lists
 * it: esbuild lists each folder above a module it builds.
 */
export const scratchDir = (prefix: string): string => {
  const dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), prefix)))
  after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}
