/**
 * Review threads: one append-only markdown file per checkout, `collections/<project>/reviews/<checkout>.md`, where
 * the user, the workers in the checkout and reviewers talk about its unlanded work. A checkout is a tower worktree
 * across every repo of its project, by name, or `main` for the main checkouts.
 *
 *   # odin-42
 *
 *   ## Ana · 2026-10-06 14:32 · n1
 *   `acme-api:src/routes/ticket.ts:31-34`
 *   ```ts
 *   for (const file of untracked.slice(0, 300)) {
 *   ```
 *   Why one by one?
 *
 *   ## ODIN-42 · 2026-10-06 14:40 · n2 · re n1
 *   git diff never shows untracked files.
 *
 * Each message is a heading (author, local time, number, the message it answers), then its anchors, each a
 * `repo:path:lines` followed by the lines as they were, then its body. Nothing else is stored: what a worker hasn't
 * seen is worked out from who wrote what. The reviews extension's client, served at `/x/reviews/reviews.js`.
 */
import type { Card } from '/lib/board.js'
import type { RepoChanges } from '/lib/changes.js'
import { repoName } from '/lib/files.js'

export { langOf, repoName } from '/lib/files.js'

/** The collection the threads are kept in: the reviews extension's, owned. */
export const REVIEWS = 'reviews'

/** The lines quoted under an anchor. A quote holding removed lines is a `diff`, each line keeping git's mark. */
export type Quote = { lang: string; lines: string[] }

/** `repo` is named as the Changes pane names it: the main checkout's folder. `from`–`to` count the file's lines from 1. */
export type Anchor = { repo: string; path: string; from: number; to: number; quote?: Quote }

/** What `reviews/append` takes: who writes on which checkout's thread, the message it answers, the lines it is about and its words. */
export type AppendInput = { project: string; checkout: string; author: string; re?: number; anchors: Anchor[]; body: string }

/** What `reviews/append` answers: the thread's item and the message's number. */
export type Appended = { t: 'appended'; id: string; n: number; modifiedAt: number }

/** `at`: local time as written, `YYYY-MM-DD HH:MM`. `re`: the number of the message it answers. */
export type Message = { author: string; at: string; n: number; re?: number; anchors: Anchor[]; body: string }

export type ReviewThread = { checkout: string; messages: Message[] }

/** The messaging home of a checkout's review: its subject's key, `reviews.thread:floor:<project>/<project>/<checkout>`. @since 2.%NEXT:reviews% */
export const reviewHome = (project: string, checkout: string) => `reviews.thread:floor:${project}/${project}/${checkout}`

/** The checkout a review home is about, its key's last segment. @since 2.%NEXT:reviews% */
export const checkoutOfHome = (key: string): string => key.slice(key.lastIndexOf('/') + 1)

/** How every reader names a review home: its checkout, then what it is. @since 2.%NEXT:reviews% */
export const reviewHomeName = (key: string) => `${checkoutOfHome(key)} · review`

/** A thread's file name in the collection. */
export const threadId = (checkout: string) => `${checkout}.md`

/** The checkout a live thread's file is about; a landed thread's file is none. */
export const checkoutOfId = (id: string): string | undefined => /^([^@]+)\.md$/.exec(id)?.[1]

/**
 * A landed thread's file: Tidy files a thread under its checkout and the local time it found the work landed
 * (`odin-42@2026-10-07-1530.md`), and the checkout's name is free for a thread about new work.
 */
export const landedThreadId = (checkout: string, date: Date): string => `${checkout}@${stamp(date).replace(' ', '-').replace(':', '')}.md`

/** The local time a message heading carries. */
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

/** A landed thread's checkout and when it was filed, as a message heading writes a time. */
export const landedOfId = (id: string): { checkout: string; landed: string } | undefined => {
  const [, checkout, day, hh, mm] = /^(.+)@(\d{4}-\d\d-\d\d)-(\d\d)(\d\d)\.md$/.exec(id) ?? []
  return checkout === undefined ? undefined : { checkout, landed: `${day} ${hh}:${mm}` }
}

/** The threads Tidy filed in a floor's `reviews` items, the one filed last first, each with its item's tag. */
export const landedThreads = (items: { id: string; tag: string }[]) =>
  items
    .flatMap((item) => {
      const filed = landedOfId(item.id)
      return filed ? [{ ...filed, id: item.id, tag: item.tag }] : []
    })
    .sort((a, b) => b.landed.localeCompare(a.landed))

/** A reviewer's closing note says what to do with the work in bold (the mod's `review` skill), `**ship**` or `**Verdict: ship**`. */
export type Verdict = 'ship' | 'fix first' | 'rethink'

export const verdictOf = (m: Message): Verdict | undefined =>
  m.anchors.length ? undefined : (/\*\*(?:verdict:\s*)?(ship|fix first|rethink)\b/i.exec(m.body)?.[1].toLowerCase() as Verdict | undefined)

const HEADING = /^## (.+?) · (\d{4}-\d\d-\d\d \d\d:\d\d) · n(\d+)(?: · re n(\d+))?\s*$/
const ANCHOR = /^`([^`:\s]+):([^`]+):(\d+)(?:-(\d+))?`\s*$/
const FENCE = /^(`{3,})(\S*)\s*$/

/** The closing line of a fence opened by `ticks`. */
const closes = (line: string, ticks: string) => /^`{3,}\s*$/.test(line) && line.trim().length >= ticks.length

/** Where the message headings are in `lines`: a heading-shaped line inside a code fence belongs to a body. */
const headingsOf = (lines: string[]): number[] => {
  const at: number[] = []
  let fence: string | undefined
  lines.forEach((line, i) => {
    if (fence) {
      if (closes(line, fence)) fence = undefined
      return
    }
    const opens = FENCE.exec(line)
    if (opens) fence = opens[1]
    else if (HEADING.test(line)) at.push(i)
  })
  return at
}

const parseMessage = (lines: string[]): Message => {
  const [, author, at, n, re] = HEADING.exec(lines[0])!
  const anchors: Anchor[] = []
  let i = 1
  for (;;) {
    const anchor = ANCHOR.exec(lines[i] ?? '')
    if (!anchor) break
    const [, repo, path, from, to] = anchor
    const fence = FENCE.exec(lines[i + 1] ?? '')
    i++
    let quote: Quote | undefined
    if (fence) {
      const end = lines.findIndex((line, j) => j > i && closes(line, fence[1]))
      const stop = end === -1 ? lines.length : end
      quote = { lang: fence[2], lines: lines.slice(i + 1, stop) }
      i = stop + 1
    }
    anchors.push({ repo, path, from: Number(from), to: Number(to ?? from), quote })
  }
  return { author, at, n: Number(n), re: re === undefined ? undefined : Number(re), anchors, body: lines.slice(i).join('\n').trim() }
}

/** Total: anything before the first message heading but the title is ignored, and a body takes whatever follows. */
export const parseThread = (text: string): ReviewThread => {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const title = lines.find((line) => line.startsWith('# '))
  const starts = headingsOf(lines)
  return {
    checkout: title ? title.slice(2).trim() : '',
    messages: starts.map((start, k) => parseMessage(lines.slice(start, starts[k + 1] ?? lines.length))),
  }
}

/** A fence longer than any run of backticks in what it holds. */
const fenceFor = (lines: string[]) => '`'.repeat(Math.max(3, ...lines.map((l) => Math.max(0, ...(l.match(/`+/g) ?? []).map((run) => run.length + 1)))))

const anchorLines = ({ repo, path, from, to, quote }: Anchor): string[] => {
  const head = `\`${repo}:${path}:${from === to ? from : `${from}-${to}`}\``
  if (!quote) return [head]
  const fence = fenceFor(quote.lines)
  return [head, `${fence}${quote.lang}`, ...quote.lines, fence]
}

export const printMessage = (m: Message): string =>
  [`## ${m.author} · ${m.at} · n${m.n}${m.re === undefined ? '' : ` · re n${m.re}`}`, ...m.anchors.flatMap(anchorLines), ...(m.body ? [m.body] : [])].join('\n') + '\n'

export const printThread = (thread: ReviewThread): string => [`# ${thread.checkout}\n`, ...thread.messages.map(printMessage)].join('\n')

/** `text` with `m` appended: a thread is only ever written by appending. */
export const appended = (text: string | undefined, checkout: string, m: Message): string =>
  `${text === undefined || !text.trim() ? `# ${checkout}\n` : text.endsWith('\n') ? text : `${text}\n`}\n${printMessage(m)}`

/** The line index where a code fence opens and is never closed, if one is. */
const openFenceAt = (lines: string[]): number | undefined => {
  let open: { ticks: string; at: number } | undefined
  lines.forEach((line, i) => {
    if (open) {
      if (closes(line, open.ticks)) open = undefined
      return
    }
    const opens = FENCE.exec(line)
    if (opens) open = { ticks: opens[1], at: i }
  })
  return open?.at
}

/**
 * What would break the thread if it were appended: a body line outside a fence that reads as a message heading, or a
 * code fence left open, which would turn every later message heading into fence content.
 */
export const bodyProblem = (body: string): string | undefined => {
  const lines = body.split('\n')
  const heading = headingsOf(lines)[0]
  if (heading !== undefined) return `line ${heading + 1} of the body reads as a message heading: "${lines[heading]}"`
  const fence = openFenceAt(lines)
  return fence === undefined ? undefined : `the code fence opened on line ${fence + 1} of the body is never closed: close it with a line of ${lines[fence].trim().match(/^`+/)![0]}`
}

/** A message's number is one past the last. */
export const nextNumber = (thread: ReviewThread): number => (thread.messages.at(-1)?.n ?? 0) + 1

const RESOLVED = /^\*\*Resolved:\*\* (n\d+(?:, n\d+)*)\s*$/

/**
 * The notes a message marks resolved: a resolution is a note like any other whose body opens with
 * `**Resolved:** n3, n4`, so a thread holding one reads as before wherever resolving is unknown.
 */
export const resolvesOf = (m: Message): number[] => {
  const marked = RESOLVED.exec(m.body.split('\n', 1)[0])
  return marked ? marked[1].split(', ').map((n) => Number(n.slice(1))) : []
}

/** A resolution's body: the mark, then what the resolver adds. */
export const resolutionBody = (notes: number[], body = ''): string =>
  [`**Resolved:** ${notes.map((n) => `n${n}`).join(', ')}`, ...(body.trim() ? ['', body.trim()] : [])].join('\n')

/** Each resolved note of the thread, by number, with the note that resolved it first. */
export const resolvedIn = (thread: ReviewThread): Map<number, number> => {
  const resolved = new Map<number, number>()
  for (const m of thread.messages) for (const n of resolvesOf(m)) if (!resolved.has(n)) resolved.set(n, m.n)
  return resolved
}

/**
 * A verdict as a landing reads one: an unanchored note whose first line is the verdict alone, naming the commit its
 * reviewer read (`**ship** <sha>`, `**fix first** <sha>`, `**rethink** <sha>`, each SHA in full). A ship always names
 * one; a negative verdict without a head holds every head of its checkout. @since 2.4
 */
export type Ruling = { verdict: Verdict; head?: string }

export const rulingOf = (m: Pick<Message, 'anchors' | 'body'>): Ruling | undefined => {
  const [, verdict, head] = /^\*\*(ship|fix first|rethink)\*\*(?: ([a-f0-9]{40}))?$/.exec(m.body.split('\n', 1)[0]) ?? []
  if (m.anchors.length || !verdict || (verdict === 'ship' && !head)) return undefined
  return { verdict: verdict as Verdict, head }
}

/**
 * Whether a commit a verdict names carries the same change as the head being landed, as the caller's git says: `same`
 * when both hold the same ordered patches of their own (since their merge-base with the branch they land on, leaving out
 * those that branch already holds), `missing` when the repository holds no such commit. @since 2.4
 */
export type Carries = (sha: string) => 'same' | 'changed' | 'missing'

/** Why a head doesn't land yet, each naming what is missing and who can act. @since 2.4 */
export type LandingProblem =
  | { t: 'no-ship'; head: string; by: string; last?: { n: number; author: string; head: string }; missing: { n: number; head: string }[] }
  | { t: 'held'; n: number; author: string; verdict: Exclude<Verdict, 'ship'> }
  | { t: 'unanswered'; n: number; author: string; severity: 'bug' | 'risk'; by: string }
  | { t: 'open'; n: number; author: string; line: string }

const CALLSIGN = /^[A-Z][A-Z0-9]*-\d+$/
const FINDING = /^\*\*(bug|risk)\b/i
const firstLine = (m: Message) => m.body.split('\n', 1)[0]

/** A thread numbered one by one, each answer and resolution naming a note before it: anything else is refused. */
const checkSequence = (thread: ReviewThread) => {
  thread.messages.forEach((m, i) => {
    const earlier = (k: number) => k >= 1 && k < m.n
    if (m.n !== i + 1 || (m.re !== undefined && !earlier(m.re)) || !resolvesOf(m).every(earlier))
      throw new Error(`Invalid review sequence at n${m.n} on ${thread.checkout}`)
  })
}

/** The notes left open once every resolution is read: a reply to a resolved note counts as settled if it came before the resolution. */
const unsettled = (thread: ReviewThread): LandingProblem[] => {
  const resolved = resolvedIn(thread)
  const open = thread.messages.filter((m) => {
    if (resolved.has(m.n) || resolvesOf(m).length) return false
    if (verdictOf(m)) return true
    for (let parent = m; parent.re !== undefined; ) {
      parent = thread.messages[parent.re - 1]
      const resolution = resolved.get(parent.n)
      if (resolution !== undefined) return m.n > resolution
    }
    return true
  })
  return open.map((m) => ({ t: 'open', n: m.n, author: m.author, line: firstLine(m) }))
}

/**
 * The verdict rule for a checkout named after its author's callsign. The latest verdict by another worker on a head
 * that carries the same change is a ship, and every `**bug**` or `**risk**` someone else wrote has the author's direct
 * reply (before or after the ship) or anyone's resolution. A verdict stops counting once someone other than the author
 * resolves it. Nits, remarks and the author's own notes never hold a landing.
 */
const verdictProblems = (thread: ReviewThread, author: string, head: string, carries: Carries): LandingProblem[] => {
  const resolved = resolvedIn(thread)
  const known = new Map<string, ReturnType<Carries>>([[head, 'same']])
  const carried = (sha: string) => known.get(sha) ?? known.set(sha, carries(sha)).get(sha)!
  const verdicts = thread.messages.flatMap((m) => {
    const withdrawn = thread.messages.some((r) => r.author !== author && resolvesOf(r).includes(m.n))
    const ruling = m.author !== author && CALLSIGN.test(m.author) && !withdrawn ? rulingOf(m) : undefined
    return ruling ? [{ ...ruling, n: m.n, author: m.author }] : []
  })
  const latest = verdicts.findLast((v) => v.head === undefined || carried(v.head) === 'same')
  const answered = new Set(thread.messages.filter((m) => m.author === author && m.re !== undefined && m.body && !resolvesOf(m).length).map((m) => m.re))
  const findings: LandingProblem[] = thread.messages.flatMap((m) => {
    const severity = FINDING.exec(firstLine(m))?.[1].toLowerCase() as 'bug' | 'risk' | undefined
    return severity && m.author !== author && !resolved.has(m.n) && !answered.has(m.n) ? [{ t: 'unanswered', n: m.n, author: m.author, severity, by: author }] : []
  })
  if (latest?.verdict === 'ship') return findings
  if (latest) return [{ t: 'held', n: latest.n, author: latest.author, verdict: latest.verdict as Exclude<Verdict, 'ship'> }, ...findings]
  const ships = verdicts.filter((v) => v.verdict === 'ship')
  const last = ships.at(-1)
  const missing = ships.filter((v) => carried(v.head!) === 'missing').map((v) => ({ n: v.n, head: v.head! }))
  return [{ t: 'no-ship', head, by: author, last: last && { n: last.n, author: last.author, head: last.head! }, missing }, ...findings]
}

/**
 * Why `head` doesn't land on `thread`'s word, if it doesn't: the reviews extension's landing rule, which blocks nothing
 * by itself and is a project's to adopt. On a checkout named after its author's callsign where anyone else has written,
 * the verdict rule, and no resolution stands in for a ship. Elsewhere, on a thread only its author wrote or on a
 * checkout whose author the thread can't name, every note must be resolved. `carries` says which commits the verdicts
 * name hold the same change. Refuses a thread whose numbering or references are broken. @since 2.4
 */
export const landingProblems = (thread: ReviewThread, head: string, carries: Carries): LandingProblem[] => {
  checkSequence(thread)
  const author = thread.checkout.toUpperCase()
  return CALLSIGN.test(author) && thread.messages.some((m) => m.author !== author) ? verdictProblems(thread, author, head, carries) : unsettled(thread)
}

/** What a refusal says of one problem: what is missing, and who can act. @since 2.4 */
export const landingProblemText = (p: LandingProblem, checkout: string): string => {
  switch (p.t) {
    case 'no-ship':
      return [
        `No **ship** on ${p.head} or on a head with the same patches${p.last ? ` (the thread's latest ship, n${p.last.n} by ${p.last.author}, names ${p.last.head}: another pull request of this checkout, or an earlier head of this one)` : ''}: it needs one by someone other than ${p.by}, who checks that commit and posts \`**ship** ${p.head}\` alone on the first line.${p.last ? ` If n${p.last.n} read an earlier head of this change and ${p.last.author} is still on duty, \`tower x reviews send ${p.last.author}\` has it re-check the commits since; otherwise hire a fresh review.` : ''}`,
        ...p.missing.map((m) => `n${m.n} names ${m.head}, which this repository does not hold: fetch it, or ask for a ship of ${p.head}.`),
      ].join('\n')
    case 'held':
      return `Held by **${p.verdict}** n${p.n} (${p.author}) on this change: a later **ship** on it, or its resolution by someone other than the author, clears it. Once the fixes are in, \`tower x reviews send ${p.author}\` has ${p.author} re-check them if it is still on duty; otherwise hire a fresh review.`
    case 'unanswered':
      return `n${p.n} **${p.severity}** by ${p.author} has no answer from ${p.by}: \`tower x reviews note --on ${checkout} --re ${p.n}\`, or resolve it.`
    case 'open':
      return `n${p.n} ${p.author} is unresolved: ${p.line}`
  }
}

/** Why `notes` can't be resolved on `thread`, if they can't: each must be a note of it, unresolved and no resolution. */
export const resolveProblem = (thread: ReviewThread, notes: number[]): string | undefined => {
  const resolved = resolvedIn(thread)
  for (const n of notes) {
    const m = thread.messages.find((m) => m.n === n)
    if (!m) return `The thread of ${thread.checkout} holds no n${n}`
    if (resolved.has(n)) return `n${n} is resolved already, by n${resolved.get(n)}`
    if (resolvesOf(m).length) return `n${n} is a resolution: it resolves nothing further`
  }
  return undefined
}

/**
 * The messages `author` hasn't seen: everything after its own last message that others wrote, but notes resolved
 * since and resolutions saying nothing more. A worker that never wrote has seen none.
 */
export const unseenBy = (thread: ReviewThread, author: string): Message[] => {
  const own = thread.messages.findLast((m) => m.author === author)?.n ?? 0
  const resolved = resolvedIn(thread)
  return thread.messages.filter((m) => m.n > own && m.author !== author && !resolved.has(m.n) && !(resolvesOf(m).length && !m.body.includes('\n')))
}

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

export const anchorStates = (thread: ReviewThread, repos: RepoChanges[]): AnchorStates =>
  Object.fromEntries(thread.messages.flatMap((m) => m.anchors.map((a, i) => [`${m.n}|${i}`, anchorState(a, repos)])))

/** Whether `notes` of `thread` hold a verdict `author` gave (`rulingOf`): a send carrying it closes a review round. @since 2.5 */
export const givesVerdict = (thread: ReviewThread, notes: number[], author: string): boolean =>
  thread.messages.some((m) => notes.includes(m.n) && m.author === author && rulingOf(m) !== undefined)

/**
 * The pointer that sends a worker to a thread, the text of the mail `reviews/send` posts: who sent it (a callsign, or `THE_USER`), which
 * notes are new to it, how to read and answer them, and, to a worker that reports to another, that it reports to its `lead` once it has (the
 * callsign of the card's `reportsTo`: its crew lead, otherwise its hirer).
 */
export const sendText = (sender: string, checkout: string, notes: number[], lead: string | undefined): string =>
  `Review notes from ${sender}${notes.length ? ` (${notes.map((n) => `n${n}`).join(', ')})` : ''} on checkout ${checkout}: read the thread with \`tower x reviews thread ${checkout}\`, act on them, and answer each with \`tower x reviews note --on ${checkout} --re <k>\` (the reply on stdin).` +
  (lead ? ` Once you have answered them, report to ${lead}, your lead: what changed and whether the work is ready.` : '')
