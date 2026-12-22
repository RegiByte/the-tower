import { statSync, realpathSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Card } from '../bridge/board.ts'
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
  const paths = /(?:^|[\s"'[(])(?:`((?:~|\.\.?)?\/[^\n`]+)`|((?:~|\.\.?)?\/[^\s`"'<>()[\]]+))/gu
  for (const match of text.matchAll(paths)) {
    if (match[0].startsWith('(') && text[match.index - 1] === ']') continue
    const word = match[1] ?? match[2].replace(/[.,:;!?]+$/, '')
    if (!word.endsWith('/') && !word.startsWith('//') && !word.includes('\0')) yield word
  }
}

type Copy = { file: string; location: DocumentInfo['location'] }

/** Only regular files that stay inside the checkout after following links can be opened. */
const copyAt = (root: string, file: string, location: Copy['location']): Copy | undefined => {
  const stat = statSync(file, { throwIfNoEntry: false })
  if (!stat?.isFile() || stat.size > 50 * 1024 * 1024) return
  const real = realpathSync(file)
  const parts = path.relative(root, real).split(path.sep)
  if (parts[0] === '..' || parts.includes('.git')) return
  return { file: real, location }
}

/** The Files raw read requires a card for the checkout. Only a bare home needs to search other holders. */
export const documentHolders = (cards: Card[]) => {
  const hubs = new Set(cards.filter((c) => c.checkout === MAIN_CHECKOUT).map((c) => c.project))
  const current = cards.filter((c) => c.worktree && !c.worktree.gone && !c.continuedBy)
    .sort((a, b) => a.startedAt - b.startedAt || a.id.localeCompare(b.id))
  const trees = new Map<string, Map<string, Card>>()
  for (const card of current) {
    const floor = trees.get(card.project) ?? new Map<string, Card>()
    if (!floor.has(card.checkout)) floor.set(card.checkout, card)
    trees.set(card.project, floor)
  }
  return { hubs, trees }
}

type Reference = { home: string; checkout?: string }

export const documentCopy = ({ home, checkout }: Reference, roots: Checkout[], holders: ReturnType<typeof documentHolders>): Copy | undefined => {
  const [floor, repo, ...parts] = home.slice(4).split('/')
  const at = roots.find((c) => c.floor === floor && c.repo === repo)
  if (!at || !parts.length || parts[0] === WORKTREES_DIR || parts.some((p) => !p || p === '.' || p === '..' || p === '.git' || p.includes('\0'))) return
  if (holders.hubs.has(floor)) {
    const main = copyAt(at.root, path.join(at.root, ...parts), { t: 'hub' })
    if (main) return main
  }
  const trees = holders.trees.get(floor)
  if (!trees || checkout === MAIN_CHECKOUT) return
  for (const card of checkout === undefined ? trees.values() : [trees.get(checkout)]) {
    if (!card) return
    const root = worktreePath(at.root, card.checkout)
    const copy = copyAt(root, path.join(root, ...parts), { t: 'worktree', owner: card.callsign })
    if (copy) return copy
  }
}

/** Copies depend on the named checkout, discussion counts only on the shared home. */
export const documentReader = (state: State, checkouts: () => Checkout[], cards: () => Card[]) => {
  let roots: Checkout[] | undefined
  let holders: ReturnType<typeof documentHolders> | undefined
  const counts = new Map<string, number>()
  const docs = new Map<string, DocumentInfo | undefined>()
  return (name: string): DocumentInfo | undefined => {
    if (name.includes('\0') || !/^(?:doc:|~?\/)/.test(name)) return
    if (docs.has(name)) return docs.get(name)
    roots ??= checkouts()
    const ref = name.startsWith('doc:') ? { home: name } : fileAt(absolutePath(name, os.homedir()), roots)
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
