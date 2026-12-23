import { existsSync, statSync, realpathSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Card } from '../bridge/board.ts'
import { workerKeyOf } from '../shared/crews.ts'
import type { Session } from '../bridge/facts.ts'
import { documentReference } from '../shared/document-key.ts'
import { realPath } from '../shared/real-path.ts'
import { MAIN_CHECKOUT, WORKTREES_DIR, worktreePath } from '../shared/repos.ts'
import { absolutePath, documentAt, type Checkout } from './documents.ts'
import type { State } from './fold.ts'
import type { DocumentInfo, Participant, Party } from './reads.ts'

const fileAt = (file: string, roots: Checkout[]) =>
  documentAt(file, path.join(realPath(path.dirname(file)), path.basename(file)), realPath(file), roots)

export const homeOfFile = (file: string, roots: Checkout[]) => fileAt(file, roots).home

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

const referenceOf = (name: string, roots: Checkout[]): Reference | undefined => {
  if (name.includes('\0')) return
  if (name.startsWith('path:/')) return { home: name }
  if (/^~?\//.test(name)) return fileAt(absolutePath(name, os.homedir()), roots)
  const ref = documentReference(name)
  if (!ref) return
  const [floor, repo, ...parts] = ref.home.slice(4).split('/')
  if (!floor || !repo || !parts.length || parts.some((part) => !part)) return
  return ref
}

/** Copies depend on the named checkout, discussion counts only on the shared home. */
export const documentReader = (state: State, checkouts: () => Checkout[], cards: () => Card[]) => {
  let roots: Checkout[] | undefined
  let holders: ReturnType<typeof documentHolders> | undefined
  const counts = new Map<string, number>()
  const docs = new Map<string, DocumentInfo | undefined>()
  return (name: string): DocumentInfo | undefined => {
    if (docs.has(name)) return docs.get(name)
    const ref = referenceOf(name, roots ??= checkouts())
    // Existing callers use raw paths to discover previewable repo links in prose.
    if (!ref || (ref.home.startsWith('path:') && name !== ref.home)) return
    const { home } = ref
    const count = counts.get(home) ?? (state.homes.get(home) ?? []).reduce((n, root) => n + state.threads.get(root)!.length, 0)
    counts.set(home, count)
    const copy = home.startsWith('doc:') ? documentCopy(ref, roots, holders ??= documentHolders(cards())) : undefined
    const info: DocumentInfo = { home, count, location: copy?.location ?? { t: 'gone' } }
    docs.set(name, info)
    return info
  }
}

export const documentParticipants = (
  name: string, state: State, roots: Checkout[], workers: Map<string, Card>,
  session: (id: string) => Session | undefined, partyOf: (w: string) => Party,
) => {
  const ref = referenceOf(name, roots)
  if (!ref) return
  const { home } = ref
  const people = new Map<string, Participant>()
  const add = (w: string, reason: Participant['reasons'][number]) => {
    const card = workers.get(w)
    const person: Participant = people.get(w) ?? {
      ...partyOf(w), reasons: [],
      ...(card && !card.onDuty && { goneAt: card.letGoAt ?? card.enteredAt }),
    }
    if (!person.reasons.includes(reason)) person.reasons.push(reason)
    people.set(w, person)
  }

  if (home.startsWith('doc:')) {
    const holders = documentHolders([...workers.values()])
    const location = ref.checkout === undefined ? documentCopy(ref, roots, holders)?.location : undefined
    const checkout = ref.checkout ?? (location?.t === 'worktree' ? location.checkout : undefined)
    const holder = checkout && holders.get(home.slice(4).split('/', 1)[0])?.get(checkout)
    if (holder) add(workerKeyOf(holder), 'holder')
  }

  // Show targets are already real paths. Match even removed worktrees without probing the filesystem.
  const outside = home.startsWith('path:') ? realPath(home.slice(5)) : undefined
  const basename = path.basename(outside ?? home)
  const shows = new Map<string, number>()
  for (const [w, card] of workers) {
    for (const { id, startedAt } of card.lineage) {
      for (const { kind, target, firstAt } of session(id)!.facts.shown) {
        if (kind !== 'file' || path.basename(target) !== basename) continue
        if (outside ? target !== outside : documentAt(target, target, target, roots).home !== home) continue
        shows.set(w, Math.min(shows.get(w) ?? Infinity, startedAt + firstAt * 1000))
      }
    }
  }
  const ordered = [...shows].sort((a, b) => a[1] - b[1])
  if (ordered.length) add(ordered[0][0], 'first')
  for (const [w] of ordered) add(w, 'showed')
  for (const root of state.homes.get(home) ?? [])
    for (const n of state.threads.get(root)!) add(state.msgs.get(n)!.w, 'wrote')
  return { home, participants: [...people.values()] }
}
