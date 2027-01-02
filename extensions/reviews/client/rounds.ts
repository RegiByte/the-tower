/**
 * Review rounds: a checkout's review as messaging threads at its subject's home,
 * `reviews.thread:floor:<project>/<project>/<checkout>` (`reviewHome`), one thread per generation of work on the
 * checkout. A round's root is its first note, a post addressed to the author's side with the author's card as its
 * source; every later note is a reply in it. A verdict and a finding are fields of a message, `x.reviews`, counted only
 * where the reviews code that writes them wrote them (`writtenAt`), so neither can be forged by a plain post, edited or
 * taken back. `resolved` is the round's one label: anyone may set it, and it withdraws only a hold. Nothing marks a
 * round done: the current one is the first root posted since the checkout's branch was created (`currentRound`).
 * Pure over what messaging's reads give. The reviews extension's client, served at `/x/reviews/rounds.js`.
 * @since 3.0
 */
import { langOf } from '/lib/files.js'
import type { Anchor, Carries, Verdict } from './reviews.ts'

export type { Carries } from './reviews.ts'

/** The verbs that write a round's fields: a field on a message no such verb wrote counts for nothing. */
export const NOTE_VERB = 'reviews/note'
export const VERDICT_VERB = 'reviews/verdict'

/** What writes a discard's recovery note: the reviews answer to the core's discard, its `via` last. */
export const DISCARD_ANSWER = 'tower/discard.record'

/** The verbs that open a round: a root at a review home that none of them wrote is ordinary talk there, never a round. */
export const ROUND_VERBS: readonly string[] = [NOTE_VERB, VERDICT_VERB, 'reviews/append', DISCARD_ANSWER, 'reviews/review', 'reviews/hire']

/** Whether a root at a review home opens a round: a reviews verb wrote it, as its `via` says, which no post by hand can. */
export const opensRound = (m: Pick<RoundMessage, 'via'>): boolean => ROUND_VERBS.includes(m.via?.at(-1) ?? '')

/** The one label of a round: a non-author's on a hold withdraws it, anyone's on a finding settles it. */
export const RESOLVED = 'resolved'

/** The user's worker key in messaging. */
export const USER = 'user'

/** A finding's severity: a `bug` or a `risk` waits for an answer from the author's side, a `nit` never holds. */
export type Finding = 'bug' | 'risk' | 'nit'

/** A commit a verdict read, by the repo it is in, named as the Changes pane names a repo: its main checkout's folder. */
export type Head = { repo: string; sha: string }

/**
 * What a reviews verb writes on a message, as `x.reviews`: a finding's severity and the heads it was written against
 * (`reviews/note`), or a verdict and every head it read, one per repo (`reviews/verdict`). A hold or a finding may name
 * no head: it then holds every head of the checkout.
 */
export type ReviewField = { finding: Finding; heads: Head[] } | { verdict: Verdict; heads: Head[] }

/**
 * Whether the head being landed holds the change a commit names, as the caller's git says: `holds` when every patch of
 * that commit's own (since its merge-base with the branch it lands on, leaving out those the branch holds) is among the
 * head's, `other` when the head lacks one, `missing` when the repository holds no such commit.
 */
export type Holds = (sha: string) => 'holds' | 'other' | 'missing'

/**
 * Whether the head being landed is within the change a commit names, as the caller's git says: `within` when every patch
 * of the head's own is among that commit's own, `beyond` when the head brings one it lacks (new work since), `missing`
 * when the repository holds no such commit.
 */
export type Within = (sha: string) => 'within' | 'beyond' | 'missing'

/**
 * What the rule asks git of the head being landed: whether a commit carries the same change, whether the head holds the
 * change a commit names, and whether the head is within it.
 */
export type Judge = { carries: Carries; holds: Holds; within: Within }

/** Who wrote or set something, as messaging's reads name a party. */
export type Party = { w: string; name: string }

/** A message of a round as messaging's reads give it, cut to what the rule reads. */
export type RoundMessage = {
  n: number
  re?: number
  w: string
  at: string
  text: string
  author: Party
  /** The worker keys it is addressed to. */
  to?: string[]
  x?: Record<string, unknown>
  via?: string[]
  /** Where the code that wrote it runs, for a message written since the tower checked blocks: the place of its manifest. */
  as?: { cap: string; at: string }
  /** The tower's ruling on each block of `x`, by capability. */
  blocks?: Record<string, BlockRuling>
  refs?: ({ t: 'subject'; id: string; quote?: string } | { t: 'message'; m: number } | { t: 'link'; href: string })[]
  labels?: { word: string; by: Party; at: string }[]
}

/** A round: its root's number and its messages, the root first. */
export type Round = { root: number; messages: RoundMessage[] }

/**
 * Why the tower's read set a message's `x.reviews` aside, as it serves the ruling in `blocks`: written by other code
 * (`elsewhere`), reviews doesn't run (`not-running`), the place that wrote it declares no shape (`undeclared`), or the
 * block is off it (`off-shape`). @since 3.%NEXT:reviews%
 */
export type IgnoredWhy = 'elsewhere' | 'not-running' | 'undeclared' | 'off-shape'

/** The tower's ruling on a message's block of one capability, as a read of messages serves it beside `x`. @since 3.%NEXT:reviews% */
export type BlockRuling = { t: 'checked' } | { t: 'unchecked' } | { t: 'ignored'; why: IgnoredWhy }

/** The place of reviews' manifest whose code writes a block, by the verb a message from before the tower checked blocks names last in its `via`. */
const PLACE_OF_VERB: Readonly<Record<string, string>> = {
  [NOTE_VERB]: 'verbs.note',
  [VERDICT_VERB]: 'verbs.verdict',
  'reviews/review': 'verbs.review',
  'reviews/hire': 'verbs.hire',
  [DISCARD_ANSWER]: 'answers.tower/discard.record',
}

/**
 * Where reviews' code wrote a message's `x.reviews`, and the block: the place the tower checked it against when its
 * ruling is `checked`; for a message from before the tower checked blocks (`unchecked`), the place of the verb its
 * `via` names last, none when no reviews verb wrote it. None for an `ignored` block, which counts for nothing. Every
 * read of a round's fields goes through it, so the landing rule and the round's views can't disagree. @since 3.%NEXT:reviews%
 */
export const writtenAt = (m: Pick<RoundMessage, 'x' | 'via' | 'as' | 'blocks'>): { at: string; block: Record<string, unknown> } | undefined => {
  const block = m.x?.reviews as Record<string, unknown> | undefined
  const ruling = m.blocks?.reviews
  if (block === undefined || ruling === undefined || ruling.t === 'ignored') return undefined
  const at = ruling.t === 'checked' ? m.as?.at : PLACE_OF_VERB[m.via?.at(-1) ?? '']
  return at === undefined ? undefined : { at, block }
}

/** Why the tower set a message's `x.reviews` aside, when it did. @since 3.%NEXT:reviews% */
export const ignoredOf = (m: Pick<RoundMessage, 'blocks'>): IgnoredWhy | undefined => {
  const ruling = m.blocks?.reviews
  return ruling?.t === 'ignored' ? ruling.why : undefined
}

/** What a round says of a block the tower set aside, by why. @since 3.%NEXT:reviews% */
export const IGNORED_WORDS: Readonly<Record<IgnoredWhy, string>> = {
  elsewhere: "written by code other than reviews'",
  'not-running': "reviews didn't run when it was read",
  undeclared: 'written from a place of reviews that declares no block',
  'off-shape': 'off the shape its place of reviews declares',
}

/** The field a message carries, when the reviews code that writes it wrote it (`writtenAt`). */
export const fieldOf = (m: Pick<RoundMessage, 'x' | 'via' | 'as' | 'blocks'>): ReviewField | undefined => {
  const written = writtenAt(m)
  const field = written?.block as Partial<{ finding: Finding; verdict: Verdict; heads: Head[] }> | undefined
  if (field?.verdict !== undefined && written?.at === 'verbs.verdict') return { verdict: field.verdict, heads: field.heads ?? [] }
  if (field?.finding !== undefined && written?.at === 'verbs.note') return { finding: field.finding, heads: field.heads ?? [] }
  return undefined
}

/** The verbs that hire a reviewer, which write its hire on a round its `on` names. @since 3.2 */
export const HIRE_VERBS: readonly string[] = ['reviews/review', 'reviews/hire']

/**
 * A reviewer hired `--on` a checkout, as its hire wrote it on that checkout's round: the reviewer and the worker whose
 * work it reviews, by worker key, and that worker's worktree. Only a hire verb writes it (`writtenAt`), so the worker it
 * names is on the round's author's side, as the worker that made the pull request is. @since 3.2
 */
export type Hired = { reviewer: string; of: string; worktree: string }

/** The hire a message records, when a hire verb wrote it. @since 3.2 */
export const hiredOf = (m: Pick<RoundMessage, 'x' | 'via' | 'as' | 'blocks'>): Hired | undefined => {
  const written = writtenAt(m)
  const hired = (written?.block as { hired?: Hired } | undefined)?.hired
  return hired && (written?.at === 'verbs.review' || written?.at === 'verbs.hire') ? hired : undefined
}

/** Whether a message is a discard's recovery note, as only the reviews answer to a discard writes it: its round ended with its checkout. */
export const isDiscardNote = (m: Pick<RoundMessage, 'x' | 'via' | 'as' | 'blocks'>): boolean => {
  const written = writtenAt(m)
  return written?.at === 'answers.tower/discard.record' && written.block.discarded === true
}

/**
 * The line a verdict's text opens with, so it reads as one wherever only text is shown: `**ship** lab <sha>, …`. A
 * view that draws the field itself drops a first line equal to it.
 */
export const verdictLine = ({ verdict, heads }: { verdict: Verdict; heads: Head[] }): string =>
  `**${verdict}**${heads.length ? ` ${heads.map((h) => `${h.repo} ${h.sha}`).join(', ')}` : ''}`

/** Who set `resolved` on a message last, when it has it. */
export const resolvedBy = (m: Pick<RoundMessage, 'labels'>): { by: Party; at: string } | undefined => m.labels?.find((l) => l.word === RESOLVED)

/** The worker a round is about: the first card its root names as a source. */
export const authorOf = (root: Pick<RoundMessage, 'refs'>): string | undefined => {
  const card = root.refs?.find((r) => r.t === 'subject' && r.id.startsWith('card:'))
  return card?.t === 'subject' ? card.id.slice('card:'.length) : undefined
}

/**
 * The key a round quotes lines by: the author's copy, named by the author's worker key (its first session), so it opens
 * the author's checkout after any resume.
 */
export const linesKey = (author: string, { repo, path, from, to }: Pick<Anchor, 'repo' | 'path' | 'from' | 'to'>) => `lines:${author}/${repo}/${path}#${from}-${to}`

/** The anchor a `lines:` source of a round names, its quote the words the source keeps; none for any other source. */
export const anchorOfRef = (ref: NonNullable<RoundMessage['refs']>[number]): Anchor | undefined => {
  if (ref.t !== 'subject') return undefined
  const [, repo, file, from, to] = /^lines:[^/]+\/([^/]+)\/(.+)#(\d+)-(\d+)$/.exec(ref.id) ?? []
  if (repo === undefined) return undefined
  return { repo, path: file, from: Number(from), to: Number(to), ...(ref.quote !== undefined && { quote: { lang: langOf(file), lines: ref.quote.split('\n') } }) }
}

/**
 * The current round among a home's roots: the first posted at or after `start`, when the checkout's current generation
 * of work began (its branch's creation, epoch ms); the first of all when that is unknown, as for `main` or a branch
 * whose creation git no longer holds. One generation has one round, so a later root posted at the home by hand opens
 * a thread the landing rule never reads, and can't move a hold out of its sight. None when every root is older: the
 * checkout's notes are an earlier generation's.
 */
export const currentRound = <R extends { n: number; at: string }>(roots: R[], start: number | undefined): R | undefined =>
  roots.find((r) => start === undefined || Date.parse(r.at) >= start)

/**
 * Who a note on a round is addressed to, as it is written: the author's side on duty, the writer left out; the
 * round's author when nobody on that side is on duty. None when the writer is on the author's side: its answers reach
 * each note's writer as replies.
 */
export const addressees = (writer: string, side: { w: string; onDuty: boolean }[], author: string | undefined): string[] => {
  if (side.some((s) => s.w === writer)) return []
  const onDuty = side.filter((s) => s.onDuty).map((s) => s.w)
  return onDuty.length ? onDuty : author === undefined ? [] : [author]
}

/** Why a head doesn't land yet, each naming what is missing and who can act. */
export type RoundProblem =
  | { t: 'no-ship'; repo: string; head: string; side: string[]; last?: { m: number; by: string; sha: string }; missing: { m: number; sha: string }[] }
  | { t: 'held'; m: number; by: string; verdict: Exclude<Verdict, 'ship'>; user?: true; ignored?: string }
  | { t: 'unanswered'; m: number; by: string; severity: 'bug' | 'risk' }
  | { t: 'open'; m: number; by: string; line: string }

/** A verdict as the rule reads it; `ignored`, who marked a hold `resolved` without withdrawing it. */
export type Ruled = { m: RoundMessage; verdict: Verdict; heads: Head[]; ignored?: string }

const firstLine = (m: RoundMessage) => m.text.split('\n', 1)[0]

/**
 * The verdicts that count, oldest first: those from outside the author's side and from no extension, a ship only from
 * a worker and naming a head, a hold until a `resolved` mark withdraws it. The user's hold is withdrawn only by the
 * user's own mark, since nobody else may take back the user's word; a worker's, by a mark from anyone outside the side.
 * A view folds a verdict only when a later one of these replaces it on every head it names.
 */
export const countedVerdicts = (round: Round, inside: Set<string>): Ruled[] =>
  round.messages.flatMap((m): Ruled[] => {
    const field = fieldOf(m)
    if (!field || !('verdict' in field) || inside.has(m.w) || m.w.startsWith('x:')) return []
    if (field.verdict === 'ship' && (m.w === USER || !field.heads.length)) return []
    const resolution = field.verdict === 'ship' ? undefined : resolvedBy(m)
    const withdraws = resolution && (m.w === USER ? resolution.by.w === USER : !inside.has(resolution.by.w))
    if (withdraws) return []
    return [{ m, verdict: field.verdict, heads: field.heads, ...(resolution && { ignored: resolution.by.name }) }]
  })

/**
 * Whether a counted verdict applies to a head. A view knows only exact heads. A lander can also recognize the
 * same change after a rebase. A hold without heads applies everywhere.
 * @since 3.%NEXT:reviews%
 */
export const verdictApplies = (v: Ruled, head: Head, carries: Carries) =>
  v.heads.length ? v.heads.some((h) => h.repo === head.repo && (h.sha === head.sha || carries(h.sha) === 'same')) : v.verdict !== 'ship'

/**
 * The message that completes the replacement of a counted verdict across all its heads, as a view can tell.
 * A hold on every head still applies to heads the checkout has yet to name. Only another such hold covers it.
 * @since 3.%NEXT:reviews%
 */
export const supersededBy = (ruled: Ruled, counted: Ruled[]): number | undefined => {
  if (ruled.m.w === USER) return undefined
  const later = counted.filter((v) => v.m.n > ruled.m.n)
  if (!ruled.heads.length) return later.find((v) => !v.heads.length)?.m.n
  const by = ruled.heads.map((head) => later.find((v) => verdictApplies(v, head, () => 'changed')))
  return by.every(Boolean) ? Math.max(...by.map((v) => v!.m.n)) : undefined
}

/**
 * The messages left open where only the author's side wrote: every one but those resolved, a reply to a resolved
 * message counting as settled when it came before the resolution.
 */
const unsettled = (round: Round): RoundProblem[] => {
  const byN = new Map(round.messages.map((m) => [m.n, m]))
  const settled = (m: RoundMessage) => {
    if (resolvedBy(m)) return true
    for (let parent = m.re === undefined ? undefined : byN.get(m.re); parent; parent = parent.re === undefined ? undefined : byN.get(parent.re)) {
      const resolution = resolvedBy(parent)
      if (resolution) return Date.parse(m.at) <= Date.parse(resolution.at)
    }
    return false
  }
  return round.messages.filter((m) => !settled(m)).map((m) => ({ t: 'open', m: m.n, by: m.author.name, line: firstLine(m) }))
}

/**
 * The reviews extension's landing rule for one repo's head on a round, `side` the worker keys of the author's side
 * (every worker that worked in the checkout during the round), which is a project's to adopt. Where only the author's
 * side wrote, every message must be resolved. Otherwise the latest verdict from outside that side that applies to the
 * head must be a ship: one naming this repo's head, or a head `carries` says holds the same change, or a hold that
 * names no head. A worker's verdict counts either way; the user's counts only as a hold, never as a ship; an
 * extension's never. A hold stops counting once someone outside the author's side marks it `resolved`; a ship is
 * withdrawn only by a later verdict. The user's hold is lifted only by the user's own mark, or by new work: it holds
 * every head `within` the heads it names (no new commit since it), whatever ship comes after, and leaves behind a head
 * that brings one; a user's hold naming no head, or none for this repo, holds every head. Every `bug` or `risk` written from outside the side against a head this one holds
 * (or against no head) needs a reply from inside it or a `resolved` mark from anyone. Nits never hold.
 */
export const landingProblems = (round: Round, side: string[], head: Head, { carries, holds, within }: Judge): RoundProblem[] => {
  const inside = new Set(side)
  if (round.messages.every((m) => inside.has(m.w))) return unsettled(round)
  const known = new Map<string, ReturnType<Carries>>([[head.sha, 'same']])
  const carried = (sha: string) => known.get(sha) ?? known.set(sha, carries(sha)).get(sha)!
  const outside = (m: RoundMessage) => !inside.has(m.w) && !m.w.startsWith('x:')
  const verdicts = countedVerdicts(round, inside)
  const named = (v: Ruled) => v.heads.find((h) => h.repo === head.repo)
  const holdsUser = (v: Ruled) => !v.heads.length || named(v) === undefined || within(named(v)!.sha) !== 'beyond'
  const userHold = verdicts.findLast((v) => v.m.w === USER && v.verdict !== 'ship' && holdsUser(v))
  const latest = userHold ?? verdicts.findLast((v) => verdictApplies(v, head, carried))
  const answered = new Set(round.messages.filter((m) => inside.has(m.w) && m.re !== undefined).map((m) => m.re))
  const findings = round.messages.flatMap((m): RoundProblem[] => {
    const field = fieldOf(m)
    if (!field || !('finding' in field) || field.finding === 'nit' || !outside(m) || resolvedBy(m) || answered.has(m.n)) return []
    const against = field.heads.find((h) => h.repo === head.repo)
    if (field.heads.length && (against === undefined || (against.sha !== head.sha && holds(against.sha) === 'other'))) return []
    return [{ t: 'unanswered', m: m.n, by: m.author.name, severity: field.finding }]
  })
  if (latest?.verdict === 'ship') return findings
  if (latest) {
    const held: RoundProblem = { t: 'held', m: latest.m.n, by: latest.m.author.name, verdict: latest.verdict as Exclude<Verdict, 'ship'>, ...(latest.m.w === USER && { user: true as const }), ...(latest.ignored && { ignored: latest.ignored }) }
    return [held, ...findings]
  }
  const ships = verdicts.filter((v) => v.verdict === 'ship' && named(v))
  const last = ships.at(-1)
  return [
    {
      t: 'no-ship',
      repo: head.repo,
      head: head.sha,
      side: [...new Set(round.messages.filter((m) => inside.has(m.w)).map((m) => m.author.name))],
      ...(last && { last: { m: last.m.n, by: last.m.author.name, sha: named(last)!.sha } }),
      missing: ships.filter((v) => carried(named(v)!.sha) === 'missing').map((v) => ({ m: v.m.n, sha: named(v)!.sha })),
    },
    ...findings,
  ]
}

/** Why a `resolved` mark leaves a hold standing, in the words a refusal and a view both use: the user's hold, or a reviewer's. */
export const keptHoldWhy = (user: boolean): string => (user ? "only the user takes back the user's hold" : "the author's side can't clear a reviewer's hold")

/** What a refusal says of one problem: what is missing, and who can act. */
export const landingProblemText = (p: RoundProblem): string => {
  switch (p.t) {
    case 'no-ship':
      return [
        `No ship on ${p.repo} ${p.head}, or on a head with the same patches${p.last ? ` (the round's latest ship for ${p.repo}, m${p.last.m} by ${p.last.by}, names ${p.last.sha}: another pull request of this checkout, or an earlier head of this one)` : ''}: it needs one from a reviewer outside the author's side${p.side.length ? ` (${p.side.join(', ')})` : ''}, who checks that commit and writes \`tower x reviews verdict ship ${p.head}\`.${p.last ? ` If m${p.last.m} read an earlier head of this change and ${p.last.by} is still on duty, answering its verdict (\`tower x reviews note --re m${p.last.m}\`) has it re-check the commits since; otherwise hire a fresh review.` : ''}`,
        ...p.missing.map((m) => `m${m.m} names ${m.sha} in ${p.repo}, which this clone does not hold: fetch it, or ask for a ship of ${p.head}.`),
      ].join('\n')
    case 'held':
      return `${p.user ? `Held by the user's ${p.verdict} m${p.m}: the head is unchanged since; the user resolves it, or new commits get a ship.` : `Held by ${p.verdict} m${p.m} (${p.by}) on this change: a later ship from a reviewer, or its \`resolved\` mark by someone outside the author's side, clears it.`}${p.ignored ? ` Its \`resolved\` mark by ${p.ignored} doesn't withdraw it: ${keptHoldWhy(p.user === true)}.` : ''} Once the fixes are in, answering it (\`tower x reviews note --re m${p.m}\`) reaches its writer for a re-check; a reviewer no longer on duty needs a fresh review.`
    case 'unanswered':
      return `m${p.m} ${p.severity} by ${p.by} has no answer from the author's side: \`tower x reviews note --re m${p.m}\`, or mark it resolved (\`tower x reviews resolve m${p.m}\`).`
    case 'open':
      return `m${p.m} by ${p.by} is unresolved: ${p.line}`
  }
}

/**
 * What a glance asks of git that needs no notion of one change: whether the repository holds a commit, and whether a
 * commit is a strict ancestor of the head being judged with only plain commits between them, neither a merge nor empty
 * (`git merge-base --is-ancestor`, `git rev-list`), so a landing can tell them apart patch by patch.
 */
export type GlanceGit = { present: (sha: string) => boolean; behind: (sha: string) => boolean }

/** Why a glance can't call a head ready, a landing's reasons and the verdicts it can't judge without the project's git. */
export type GlanceProblem = RoundProblem | { t: 'undecided'; m: number; by: string; verdict: Verdict; sha: string }

/**
 * The landing rule as a view can judge it with no notion of one change: a ship counts only on the exact head, and a
 * finding on any head the repository holds holds, and the user's hold holds the head it names and lets go of one that
 * descends from it (new commits on top), as a landing does; on a rebased or diverged head, which only patches tell
 * apart, it is `undecided`. While an exact ship stands, only a hold on another head could change a landing to a refusal.
 * Without an exact ship the lander must also judge whether another head's ship carries.
 * `present` says whether the repository holds a commit.
 */
export const glanceProblems = (round: Round, side: string[], head: Head, { present, behind }: GlanceGit): GlanceProblem[] => {
  const judge: Judge = {
    carries: (sha) => (sha === head.sha ? 'same' : present(sha) ? 'changed' : 'missing'),
    holds: (sha) => (present(sha) ? 'holds' : 'missing'),
    within: (sha) => (!present(sha) ? 'missing' : sha !== head.sha && behind(sha) ? 'beyond' : 'within'),
  }
  const verdicts = countedVerdicts(round, new Set(side))
  const heldOn = (p: RoundProblem) => (p.t === 'held' && p.user ? verdicts.find((v) => v.m.n === p.m)?.heads.find((h) => h.repo === head.repo) : undefined)
  const problems = landingProblems(round, side, head, judge).map((p): GlanceProblem => {
    const held = heldOn(p)
    return held && held.sha !== head.sha && present(held.sha) && !behind(held.sha) && p.t === 'held' ? { t: 'undecided', m: p.m, by: p.by, verdict: p.verdict, sha: held.sha } : p
  })
  const shipped = verdicts.findLastIndex((v) => v.verdict === 'ship' && verdictApplies(v, head, () => 'changed'))
  const standingShip = shipped >= 0 && !problems.some((p) => p.t === 'held')
  const undecided = verdicts.slice(shipped + 1).flatMap((v): GlanceProblem[] => {
    if (standingShip && v.verdict === 'ship') return []
    const named = v.heads.find((h) => h.repo === head.repo)
    return named && named.sha !== head.sha ? [{ t: 'undecided', m: v.m.n, by: v.m.author.name, verdict: v.verdict, sha: named.sha }] : []
  })
  return [...problems, ...undecided]
}

/** What a glance says of one problem. */
export const glanceProblemText = (p: GlanceProblem): string =>
  p.t === 'undecided' ? `${p.verdict} m${p.m} by ${p.by} names ${p.sha}, another head of this repo: whether it carries to this one, tool:land decides by comparing patches.` : landingProblemText(p)
