/** Where a document's discussion is: one home for every checkout of a floor's repo (decision `messaging-log`). */
import path from 'node:path'
import { MAIN_CHECKOUT, WORKTREES_DIR } from '../shared/repos.ts'

/** A floor's repo by its main checkout: its worktrees are inside it, at `.worktrees/<name>`. */
export type Checkout = { floor: string; repo: string; root: string }

/** `file` as an absolute path: a leading `~` expanded to `home`, links left as they are. */
export const absolutePath = (file: string, home: string): string =>
  file === '~' || file.startsWith('~/') ? path.join(home, file.slice(1)) : path.resolve(file)

/** `doc:<floor>/<repo>/<path>` when `candidate` lies inside a checkout's main tree or worktree; `undefined` otherwise. */
const docIn = (candidate: string, checkouts: Checkout[]) => {
  const inside = checkouts
    .map((c) => ({ c, rel: path.relative(c.root, candidate).split(path.sep) }))
    .filter(({ rel }) => rel[0] !== '' && rel[0] !== '..' && !path.isAbsolute(rel.join('/')))
    .map(({ c, rel }) => rel[0] === WORKTREES_DIR && rel.length > 2
      ? { c, checkout: rel[1], rel: rel.slice(2) }
      : { c, checkout: MAIN_CHECKOUT, rel })
    .filter(({ rel }) => rel[0] !== WORKTREES_DIR)
    .sort((a, b) => a.rel.length - b.rel.length)[0]
  return inside && { checkout: inside.checkout, home: `doc:${inside.c.floor}/${inside.c.repo}/${inside.rel.join('/')}` }
}

export const documentAt = (file: string, inDir: string, target: string, checkouts: Checkout[]) =>
  docIn(inDir, checkouts) ?? docIn(target, checkouts) ?? { home: `path:${file}` }

/**
 * A document's home: `doc:<floor>/<repo>/<path in the repo>` for a file inside any checkout of a floor's repo, its main
 * checkout's or a worktree's, so every copy shares one discussion; otherwise `path:<absolute path>`, links left as they
 * are. Matches `inDir` (the file's folder resolved, its basename kept) first so a tracked symlink inside a checkout
 * stays a document of that checkout across worktrees, then `target` (the file itself resolved) so a symlink outside
 * pointing into a checkout reaches its `doc:` home; each checkout's `root` is a real path. `file` is the unresolved
 * absolute path kept when no checkout holds either.
 */
export const documentHome = (file: string, inDir: string, target: string, checkouts: Checkout[]): string =>
  documentAt(file, inDir, target, checkouts).home
