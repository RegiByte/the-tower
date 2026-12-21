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
  constructor(readonly escape: Escape, readonly root: string) {
    super(escapeWords(escape, root))
  }
}

/** An escape in words: what links where, and the fix. */
const escapeWords = ({ link, target }: Escape, root: string): string =>
  `${link} links to ${target}, outside ${root}: the tower reads no file from outside the folder that holds it. Copy the file into the folder, or point the link at one inside it`

/** Whether the real path `real` is `realRoot` or below it. */
const below = (realRoot: string, real: string): boolean => real === realRoot || real.startsWith(realRoot + path.sep)

/** The real path of `file`, or `undefined` when it, or what it links to, doesn't exist. */
const realOf = (file: string): string | undefined => {
  try {
    return realpathSync(file)
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw err
  }
}

/** Where `file` (absolute, lexically below `root`) leads when it leaves `root` by a link; `undefined` when it stays inside or doesn't exist. */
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

/**
 * Every way `target` (absolute, lexically below `root`) leaves `root`: itself, when its real path does, else each link
 * in it, at any depth, whose real path does, following the links to folders that stay inside. A link that leads
 * nowhere reads nothing and is no escape.
 */
export const escapesIn = (root: string, target: string): Escape[] => {
  const seen = new Set<string>()
  const walk = (at: string): Escape[] => {
    const escape = escapeOf(root, at)
    if (escape) return [escape]
    const real = realOf(at)
    if (real === undefined || seen.has(real) || !statSync(real).isDirectory()) return []
    seen.add(real)
    return readdirSync(at, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() || entry.isSymbolicLink() ? walk(path.join(at, entry.name)) : []))
  }
  return walk(target)
}
