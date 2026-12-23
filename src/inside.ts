/**
 * Containment by real path: a file the core serves or reads from a folder stays inside that folder once every link
 * on its way is followed. A link that stays inside keeps working; one that leaves is said, naming the link and where
 * it leads, so an extension or renderer folder never reaches the user's other files.
 */
import { readdirSync, realpathSync, statSync } from 'node:fs'
import path from 'node:path'

/** A link below a folder whose real path leaves it: `link` as found, `target` the real path it leads to. */
export type Escape = { link: string; target: string }

/** A file asked of a folder that leads outside it: thrown where it is met, answered as `refused`. */
export class OutsideError extends Error {
  readonly escape: Escape
  readonly root: string

  constructor(escape: Escape, root: string) {
    super(escapeWords(escape, root))
    this.escape = escape
    this.root = root
  }
}

/** An escape from `root` in words: the link by its path below `root`, where it leads, and the fix. */
export const escapeWords = ({ link, target }: Escape, root: string): string =>
  `${path.relative(root, link)} links to ${target}, outside ${root}: the tower serves and reads no file from outside the folder that holds it. Copy the file into the folder, or point the link at one inside it`

/** Whether the real path `real` is `realRoot` or below it. */
const below = (realRoot: string, real: string): boolean => real === realRoot || real.startsWith(realRoot + path.sep)

/** What `realpathSync` says of a path that leads nowhere: gone, a loop of links, or a path through a file. */
const NOWHERE = new Set(['ENOENT', 'ELOOP', 'ENOTDIR'])

/** The real path of `file`, or `undefined` when it leads nowhere. */
const realOf = (file: string): string | undefined => {
  try {
    return realpathSync(file)
  } catch (err) {
    if (NOWHERE.has((err as NodeJS.ErrnoException).code!)) return undefined
    throw err
  }
}

/** Where `file` (absolute, lexically below `root` or `root` itself) leads when it leaves `root` by a link; `undefined` when it stays inside or leads nowhere. */
export const escapeOf = (root: string, file: string): Escape | undefined => {
  const real = realOf(file)
  return real === undefined || below(realpathSync(root), real) ? undefined : { link: file, target: real }
}

/** `file` (absolute, lexically below `root`), as long as it stays inside `root` by its real path: an `OutsideError` when a link takes it out. */
export const inside = (root: string, file: string): string => {
  const escape = escapeOf(root, file)
  if (escape) throw new OutsideError(escape, root)
  return file
}

/** The entries of the folder `dir`, none when it can't be read: the tower serves nothing from it either. */
const entriesOf = (dir: string) => {
  try {
    return readdirSync(dir, { withFileTypes: true })
  } catch (err) {
    if (['EACCES', 'EPERM'].includes((err as NodeJS.ErrnoException).code!)) return []
    throw err
  }
}

/**
 * Every way `target` (absolute, lexically below `root` or `root` itself) leaves `root`: itself, when its real path
 * does, else each link in it, at any depth, whose real path does, following the links to folders that stay inside. A
 * link that leads nowhere reads nothing and is no escape.
 */
export const escapesIn = (root: string, target: string): Escape[] => {
  const seen = new Set<string>()
  const walk = (at: string): Escape[] => {
    const escape = escapeOf(root, at)
    if (escape) return [escape]
    const real = realOf(at)
    if (real === undefined || seen.has(real) || !statSync(real).isDirectory()) return []
    seen.add(real)
    return entriesOf(at).flatMap((entry) => (entry.isDirectory() || entry.isSymbolicLink() ? walk(path.join(at, entry.name)) : []))
  }
  return walk(target)
}
