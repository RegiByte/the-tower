/**
 * The words every reader of reviews shares: a checkout's review home, the collection that keeps the thread files from
 * before review rounds as plain markdown, and where a quoted anchor stands among a worker's changes. A checkout is a
 * tower worktree across every repo of its project, by name, or `main` for the main checkouts. The reviews extension's
 * client, served at `/x/reviews/reviews.js`.
 */
import type { Card } from '/lib/board.js'
import type { RepoChanges } from '/lib/changes.js'
import { repoName } from '/lib/files.js'

export { langOf, repoName } from '/lib/files.js'

/** The collection that keeps the thread files written before review rounds, as plain markdown. */
export const REVIEWS = 'reviews'

/** The lines quoted under an anchor. A quote holding removed lines is a `diff`, each line keeping git's mark. */
export type Quote = { lang: string; lines: string[] }

/** `repo` is named as the Changes pane names it: the main checkout's folder. `from`–`to` count the file's lines from 1. */
export type Anchor = { repo: string; path: string; from: number; to: number; quote?: Quote }

/** What `reviews/append` takes: who writes on which checkout's thread, the message it answers, the lines it is about and its words. */
export type AppendInput = { project: string; checkout: string; author: string; re?: number; anchors: Anchor[]; body: string }

/** What `reviews/append` answers: the thread's item and the message's number. */
export type Appended = { t: 'appended'; id: string; n: number; modifiedAt: number }

/** The messaging home of a checkout's review: its subject's key, `reviews.thread:floor:<project>/<project>/<checkout>`. @since 3.%NEXT:reviews% */
export const reviewHome = (project: string, checkout: string) => `reviews.thread:floor:${project}/${project}/${checkout}`

/** The checkout a review home is about, its key's last segment. @since 3.%NEXT:reviews% */
export const checkoutOfHome = (key: string): string => key.slice(key.lastIndexOf('/') + 1)

/** How every reader names a review home: its checkout, then what it is. @since 3.%NEXT:reviews% */
export const reviewHomeName = (key: string) => `${checkoutOfHome(key)} · review`

/** The file name of a checkout's thread from before review rounds, in the collection. */
export const threadId = (checkout: string) => `${checkout}.md`

/** A local time as the review words write it, `YYYY-MM-DD HH:MM`. */
export const stamp = (date: Date): string => {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}:${two(date.getMinutes())}`
}

/** The callsign whose work a worker reviews, as the reviews extension's part of its card says (`x.reviews.of`). @since 1.97 */
export const reviewerOf = (c: Pick<Card, 'x'>): string | undefined => (c.x?.reviews as { of?: string } | undefined)?.of

/** The checkout whose review thread is about a worker's work: a reviewer writes on its author's, any other worker on its own. @since 1.97 */
export const threadCheckoutOf = (c: Pick<Card, 'x' | 'worktree' | 'checkout'>) =>
  (c.x?.reviews as { thread?: string } | undefined)?.thread ?? ((reviewerOf(c) && c.worktree?.from) || c.checkout)

/** Who a renderer's Send names to the worker: the person running the tower, whose notes are signed with `board.user.name`. */
export const THE_USER = 'the user'

/** What a verdict says to do with the work. */
export type Verdict = 'ship' | 'fix first' | 'rethink'

/**
 * Whether a commit a verdict names carries the same change as the head being landed, as the caller's git says: `same`
 * when both hold the same ordered patches of their own (since their merge-base with the branch they land on, leaving out
 * those that branch already holds), `missing` when the repository holds no such commit. @since 2.4
 */
export type Carries = (sha: string) => 'same' | 'changed' | 'missing'

/**
 * Whether an anchor's quote can still be read in the diff: `same` where its lines appear in the file's changes as they
 * were (moved or not), `changed` where the file changed and they don't, `gone` where the file has no changes left
 * (reverted, or landed upstream). A `diff` quote is looked for with its marks, any other in the file as it is now. An
 * anchor without a quote has nothing to go stale: `same` while its file has changes.
 */
export type AnchorState = 'same' | 'changed' | 'gone'

const holds = (lines: string[], quote: string[]) =>
  quote.length > 0 && lines.some((_, i) => quote.every((q, k) => lines[i + k] === q))

export const anchorState = (anchor: Anchor, repos: RepoChanges[]): AnchorState => {
  const file = repos.filter((r) => repoName(r.dir) === anchor.repo).flatMap((r) => r.files).find((f) => f.path === anchor.path)
  if (!file) return 'gone'
  if (!anchor.quote) return 'same'
  if (!file.hunks) return 'changed'
  const marked = file.hunks.flatMap((h) => h.lines)
  const now = marked.filter((l) => l[0] === ' ' || l[0] === '+').map((l) => l.slice(1))
  return holds(anchor.quote.lang === 'diff' ? marked : now, anchor.quote.lines) ? 'same' : 'changed'
}

/** Each anchor's state among a worker's changes, by `<n>|<i>`: its note's number and its place among the note's anchors. @since 1.116 */
export type AnchorStates = Record<string, AnchorState>
