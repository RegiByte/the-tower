import { existsSync, statSync, realpathSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Card } from '../bridge/board.ts'
import { documentReference } from '../shared/document-key.ts'
import { realPath } from '../shared/real-path.ts'
import { MAIN_CHECKOUT, WORKTREES_DIR, worktreePath } from '../shared/repos.ts'
import { absolutePath, documentAt, type Checkout } from './documents.ts'
import type { State } from './fold.ts'
import type { DocumentInfo } from './reads.ts'

const fileAt = (file: string, roots: Checkout[]) =>
  documentAt(file, path.join(realPath(path.dirname(file)), path.basename(file)), realPath(file), roots)

export const homeOfFile = (file: string, roots: Checkout[]) => fileAt(file, roots).home

/** A path on its own in prose, or a code span for a path containing spaces. Leave URLs and attachment destinations alone. */
export function* pathsIn(text: string) {
  const paths = /(?:^|[\s"'[(])(?:`((?:~|\.\.?|\.[\w-][\w.-]*)?\/[^\n`]+)`|((?:~|\.\.?|\.[\w-][\w.-]*)?\/[^\s`"'<>()[\]]+))/gu
  for (const match of text.matchAll(paths)) {
    if (match[0].startsWith('(') && text[match.index - 1] === ']') continue
    const word = match[1] ?? match[2].replace(/[.,:;!?]+$/, '')
    if (!word.endsWith('/') && !word.startsWith('//') && !word.includes('\0')) yield word
  }
}

export const pathInMessage = (word: string, cwd: string | undefined) => {
  const file = word.split('#', 1)[0].replace(/:\d+(?::\d+)?$/, '')
  return cwd && file.startsWith('.') ? path.resolve(cwd, file) : file
}

type Copy = { file: string; location: DocumentInfo['location'] }

/** Only regular files that stay inside the checkout after following links can be opened. */
const copyAt = (root: string, file: string, location: Copy['location']): Copy | undefined => {
  const stat = statSync(file, { throwIfNoEntry: false })
  if (!stat?.isFile() || stat.size > 50 * 1024 * 1024) return
  const real = realpathSync(file)
  const parts = path.relative(root, real).split(path.sep)
  if (parts[0] === '..' || parts[0] === WORKTREES_DIR || parts.includes('.git')) return
  return { file: real, location }
}

/** A worktree needs a current holder. Only a bare home searches across worktrees. */
export const documentHolders = (cards: Card[]) => {
  const current = cards.filter((c) => c.worktree && !c.worktree.gone && !c.continuedBy)
    .sort((a, b) => a.startedAt - b.startedAt || a.id.localeCompare(b.id))
  const trees = new Map<string, Map<string, Card>>()
  for (const card of current) {
    const floor = trees.get(card.project) ?? new Map<string, Card>()
    if (!floor.has(card.checkout)) floor.set(card.checkout, card)
    trees.set(card.project, floor)
  }
  return trees
}

type Reference = { home: string; checkout?: string }

export const documentCopy = ({ home, checkout }: Reference, roots: Checkout[], holders: ReturnType<typeof documentHolders>): Copy | undefined => {
  const [floor, repo, ...parts] = home.slice(4).split('/')
  const at = roots.find((c) => c.floor === floor && c.repo === repo)
  if (!at || !parts.length || parts[0] === WORKTREES_DIR || parts.some((p) => !p || p === '.' || p === '..' || p === '.git' || p.includes('\0'))) return
  const main = copyAt(at.root, path.join(at.root, ...parts), { t: 'hub' })
  if (main) return main
  const trees = holders.get(floor)
  if (!trees || checkout === MAIN_CHECKOUT) return
  for (const card of checkout === undefined ? trees.values() : [trees.get(checkout)]) {
    if (!card) return
    const root = worktreePath(at.root, card.checkout)
    const copy = copyAt(root, path.join(root, ...parts), { t: 'worktree', owner: card.callsign, checkout: card.checkout })
    if (copy) return copy
  }
}

/** A successful send must stay confirmed even if a file disappears or becomes unreadable during the check. */
export const worktreeOnly = (words: Set<string>, author: Card, roots: Checkout[]) => {
  const holders = documentHolders([author])
  const files = new Map<string, string>()
  for (const word of words) {
    const file = absolutePath(pathInMessage(word, author.cwd), os.homedir())
    if (!existsSync(file)) continue
    try {
      const ref = fileAt(file, roots)
      if (!('checkout' in ref) || ref.checkout !== author.checkout || !ref.home.startsWith(`doc:${author.project}/`)) continue
      if (!files.has(ref.home) && documentCopy(ref, roots, holders)?.location.t === 'worktree') files.set(ref.home, file)
    } catch (err) {
      if (!(err instanceof Error && 'syscall' in err)) throw err
      console.warn(`Cannot check ${file} after sending: ${err.message}`)
    }
  }
  return [...files.values()]
}

/** Copies depend on the named checkout, discussion counts only on the shared home. */
export const documentReader = (state: State, checkouts: () => Checkout[], cards: () => Card[]) => {
  let roots: Checkout[] | undefined
  let holders: ReturnType<typeof documentHolders> | undefined
  const counts = new Map<string, number>()
  const docs = new Map<string, DocumentInfo | undefined>()
  return (name: string): DocumentInfo | undefined => {
    if (docs.has(name)) return docs.get(name)
    const key = documentReference(name)
    if (name.includes('\0') || (!key && !/^~?\//.test(name))) return
    roots ??= checkouts()
    const ref = key ?? fileAt(absolutePath(name, os.homedir()), roots)
    if (!ref.home.startsWith('doc:')) {
      docs.set(name, undefined)
      return
    }
    const { home } = ref
    const count = counts.get(home) ?? (state.homes.get(home) ?? []).reduce((n, root) => n + state.threads.get(root)!.length, 0)
    counts.set(home, count)
    const copy = documentCopy(ref, roots, holders ??= documentHolders(cards()))
    const info: DocumentInfo = { home, count, location: copy?.location ?? { t: 'gone' } }
    docs.set(name, info)
    return info
  }
}
