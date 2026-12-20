/** Where a document's discussion is: one home for every checkout of a floor's repo (decision `messaging-log`). */
import path from 'node:path'
import { WORKTREES_DIR } from '../shared/repos.ts'

/** A floor's repo by its main checkout: its worktrees are inside it, at `.worktrees/<name>`. */
export type Checkout = { floor: string; repo: string; root: string }

/** `file` as an absolute path: a leading `~` expanded to `home`, links left as they are. */
export const absolutePath = (file: string, home: string): string =>
  file === '~' || file.startsWith('~/') ? path.join(home, file.slice(1)) : path.resolve(file)

/**
 * A document's home: `doc:<floor>/<repo>/<path in the repo>` for a file inside any checkout of a floor's repo, its main
 * checkout's or a worktree's, so every copy shares one discussion; otherwise `path:<absolute path>`, links left as they
 * are. `real` and each checkout's `root` are real paths so a symlinked checkout or file (such as macOS's `/tmp` to
 * `/private/tmp`) matches; `file` is the unresolved absolute path kept when no checkout holds it.
 */
export const documentHome = (file: string, real: string, checkouts: Checkout[]): string => {
  const inside = checkouts
    .map((c) => ({ c, rel: path.relative(c.root, real).split(path.sep) }))
    .filter(({ rel }) => rel[0] !== '' && rel[0] !== '..' && !path.isAbsolute(rel.join('/')))
    .map(({ c, rel }) => ({ c, rel: rel[0] === WORKTREES_DIR && rel.length > 2 ? rel.slice(2) : rel }))
    .filter(({ rel }) => rel[0] !== WORKTREES_DIR)
    .sort((a, b) => a.rel.length - b.rel.length)[0]
  return inside ? `doc:${inside.c.floor}/${inside.c.repo}/${inside.rel.join('/')}` : `path:${file}`
}
