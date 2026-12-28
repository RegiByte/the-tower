/**
 * The id of the code a checkout's tower runs and serves, computed the same way by the tower as it starts
 * (`servedNow`, published as the board's `served.id`) and by `tower up` over the checkout now, so a tower that runs
 * code its checkout no longer holds is found by comparing the two.
 */
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

/** The folders of a checkout whose files the tower runs or serves, and the lock that pins the packages it serves at `/vendor/`. */
const CODE = { dirs: ['src', 'renderers', 'extensions'], files: ['package-lock.json'] }

/**
 * A hash over every file of `CODE` in `checkout`, each by its path in the checkout and its bytes. It changes with any of
 * them and is the same on every read over the same files. A name starting with a dot is left out, file or folder: what
 * the system and editors drop there (`.DS_Store`, swap files) is no code, and git-ignored files are kept, since a built
 * renderer (`extensions/tower3d/renderer/out`) is served. A renderer or an extension the config roots outside the
 * checkout is not in it.
 */
export function servedCode(checkout: string): string {
  const files = [
    ...CODE.files,
    ...CODE.dirs.flatMap((dir) =>
      readdirSync(path.join(checkout, dir), { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile())
        .map((e) => path.relative(checkout, path.join(e.parentPath, e.name)))
        .filter((file) => !file.split(path.sep).some((name) => name.startsWith('.'))),
    ),
  ].sort()
  const hash = createHash('sha256')
  for (const file of files) hash.update(`${file}\0`).update(readFileSync(path.join(checkout, file))).update('\0')
  return hash.digest('hex').slice(0, 16)
}
