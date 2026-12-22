import { statSync, realpathSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Card } from '../bridge/board.ts'
import { realPath } from '../shared/real-path.ts'
import { WORKTREES_DIR } from '../shared/repos.ts'
import { absolutePath, documentHome, type Checkout } from './documents.ts'
import type { State } from './fold.ts'
import type { DocumentInfo } from './reads.ts'

export const homeOfFile = (file: string, roots: Checkout[]) =>
  documentHome(file, path.join(realPath(path.dirname(file)), path.basename(file)), realPath(file), roots)

/** A path on its own in prose, or a code span for a path containing spaces. Leave URLs and attachment destinations alone. */
export function* pathsIn(text: string) {
  const paths = /(?:^|[\s"'[(])(?:`((?:~|\.\.?)?\/[^\n`]+)`|((?:~|\.\.?)?\/[^\s`"'<>()[\]]+))/gu
  for (const match of text.matchAll(paths)) {
    if (match[0].startsWith('(') && text[match.index - 1] === ']') continue
    const word = match[1] ?? match[2].replace(/[.,:;!?]+$/, '')
    if (!word.endsWith('/') && !word.startsWith('//') && !word.includes('\0')) yield word
  }
}

type Copy = { file: string; location: DocumentInfo['location'] }

/** Only regular files that stay inside the configured repo after following links can be opened. */
const copyAt = (root: string, file: string, location: Copy['location']): Copy | undefined => {
  if (!statSync(file, { throwIfNoEntry: false })?.isFile()) return
  const real = realpathSync(file)
  const parts = path.relative(root, real).split(path.sep)
  if (parts[0] === '..' || parts.includes('.git')) return
  return { file: real, location }
}

export const documentCopy = (home: string, roots: Checkout[], cards: Card[]): Copy | undefined => {
  const [floor, repo, ...parts] = home.slice(4).split('/')
  const at = roots.find((c) => c.floor === floor && c.repo === repo)
  if (!at || !parts.length || parts[0] === WORKTREES_DIR || parts.some((p) => !p || p === '.' || p === '..' || p === '.git' || p.includes('\0'))) return
  const main = copyAt(at.root, path.join(at.root, ...parts), { t: 'hub' })
  if (main) return main
  for (const card of cards) {
    if (card.project !== floor || !card.worktree || card.worktree.gone || card.continuedBy) continue
    const file = path.join(at.root, WORKTREES_DIR, card.worktree.name, ...parts)
    const copy = copyAt(at.root, file, { t: 'worktree', owner: card.callsign })
    if (copy) return copy
  }
}

/** One page shares the checkout list and probes each distinct home once, even when named through different checkouts. */
export const documentReader = (state: State, checkouts: () => Checkout[], cards: () => Card[]) => {
  let roots: Checkout[] | undefined
  const names = new Map<string, string>()
  const docs = new Map<string, DocumentInfo>()
  return (name: string): DocumentInfo | undefined => {
    if (name.includes('\0') || !/^(?:doc:|~?\/)/.test(name)) return
    roots ??= checkouts()
    const home = names.get(name) ?? (name.startsWith('doc:') ? name : homeOfFile(absolutePath(name, os.homedir()), roots))
    names.set(name, home)
    if (!home.startsWith('doc:')) return
    const known = docs.get(home)
    if (known) return known
    const count = (state.homes.get(home) ?? []).reduce((n, root) => n + state.threads.get(root)!.length, 0)
    const info: DocumentInfo = { home, count, location: documentCopy(home, roots, cards())?.location ?? { t: 'gone' } }
    docs.set(home, info)
    return info
  }
}
