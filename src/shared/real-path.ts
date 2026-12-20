import { existsSync, realpathSync } from 'node:fs'
import path from 'node:path'

/** A path with its links followed, so `/tmp/x` and `/private/tmp/x` are one: a missing path's nearest existing folder's. */
export const realPath = (p: string): string =>
  existsSync(p) || p === path.dirname(p) ? realpathSync(p) : path.join(realPath(path.dirname(p)), path.basename(p))
