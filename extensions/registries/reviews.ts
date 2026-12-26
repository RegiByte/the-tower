/**
 * Reviews of registry entries, folded from registries' `reviews` stream: `r` a review started on a review copy, before
 * its reviewer is hired, `h` the session hired for it, `f` its hire refused, `v` a
 * verdict on a content id (with a `base` content id when it judged an update from it), `l` the user lifting a block.
 * A verdict's scope is its `{content, base}`: one without `base` judged the whole folder, one with it judged a diff.
 * The effective verdict of a scope is its newest, except that a `block` the user hasn't lifted stays: a newer `pass`
 * can't wear it down. Who may give a verdict is here too. Pure.
 */
import type { StreamFact } from '/lib/extension.js'

export const REVIEWS = 'reviews'

export type Verdict = 'pass' | 'concerns' | 'block'

/**
 * A review started: what it reviews (`copy` the review copy's folder name), its runtime and who asked, then the session
 * hired for it, or why its hire failed. Neither yet: its hire is under way, or the tower stopped before it answered.
 */
export type Hired = { review: string; session?: string; failed?: string; runtime?: string; content: string; base?: string; url: string; commit: string; dir: string; copy: string; baseCopy?: string; by: string; at: number }

/**
 * A verdict given: by the review's reviewer, or by the user on a review of their own. `report` the item of `reports` it
 * rests on; `headline` its finding in one line, as the one who gave it stated it; `runtime` the runtime the reviewer
 * ran on, absent for the user's own.
 */
export type Given = { review: string; content: string; base?: string; url: string; commit: string; dir: string; verdict: Verdict; report: string; headline?: string; by: string; runtime?: string; at: number }

export type ReviewsState = {
  hired: Record<string, Hired>
  /** Every verdict, oldest first. */
  verdicts: Given[]
  /** When the user last lifted each review's block: it lifts the blocks that review gave before then. */
  lifted: Record<string, number>
}

export const NO_REVIEWS: ReviewsState = { hired: {}, verdicts: [], lifted: {} }

export const stepReviews = (state: ReviewsState, [at, code, fact]: StreamFact): ReviewsState => {
  switch (code) {
    case 'r': {
      const hired = { ...(fact as Omit<Hired, 'at'>), at }
      return { ...state, hired: { ...state.hired, [hired.review]: hired } }
    }
    case 'h':
    case 'f': {
      const { review, ...rest } = fact as { review: string; session?: string; message?: string }
      const hired = state.hired[review]
      if (!hired) return state
      const answered = code === 'h' ? { session: rest.session! } : { failed: rest.message! }
      return { ...state, hired: { ...state.hired, [review]: { ...hired, ...answered } } }
    }
    case 'v':
      return { ...state, verdicts: [...state.verdicts, { ...(fact as Omit<Given, 'at'>), at }] }
    case 'l': {
      const { review } = fact as { review: string }
      return { ...state, lifted: { ...state.lifted, [review]: at } }
    }
    default:
      throw new Error(`The reviews stream holds a fact "${code}", which registries never writes`)
  }
}

const inScope = (v: Given, content: string, base: string | undefined) => v.content === content && v.base === base

/** Whether the user lifted this block: a lift covers the blocks its review gave before it, never one given after. */
export const isLifted = (state: ReviewsState, v: Given): boolean => v.verdict === 'block' && state.lifted[v.review] !== undefined && v.at <= state.lifted[v.review]!

/**
 * The verdict that stands for one scope: a block the user hasn't lifted, else the newest verdict, else none. A lifted
 * block stands for nothing: the newest verdict given after it, or none, decides.
 */
export const effectiveVerdict = (state: ReviewsState, content: string, base?: string): Given | undefined => {
  const scoped = state.verdicts.filter((v) => inScope(v, content, base) && !isLifted(state, v))
  return scoped.findLast((v) => v.verdict === 'block') ?? scoped.at(-1)
}

/**
 * The verdict that covers putting `content` in place: for an install, the whole-folder verdict; for an update from
 * `base`, a block in either scope stands, else the newest of the update's own verdict and the whole-folder one.
 */
export const coveringVerdict = (state: ReviewsState, content: string, base?: string): Given | undefined => {
  const whole = effectiveVerdict(state, content)
  if (base === undefined) return whole
  const update = effectiveVerdict(state, content, base)
  const both = [whole, update].filter((v): v is Given => v !== undefined)
  return both.find((v) => v.verdict === 'block') ?? both.sort((a, b) => a.at - b.at).at(-1)
}

/** A verdict as the catalog and a summary show it among a folder's history: `lifted` when the user lifted that block. */
export type PastVerdict = Pick<Given, 'review' | 'verdict' | 'content' | 'commit' | 'by' | 'report' | 'at'> & { base?: string; headline?: string; runtime?: string; lifted?: true; unreviewed?: true }

/**
 * Every verdict given on a folder of a source, whatever its content, newest first: a block is keyed to the content it
 * judged and never carries to new content, so the next reviewer and the user see that the folder was blocked before.
 */
export const folderVerdicts = (state: ReviewsState, url: string, dir: string): PastVerdict[] =>
  state.verdicts
    .filter((v) => v.url === url && v.dir === dir)
    .map(({ review, verdict, content, commit, by, report, at, base, headline, runtime }, i, all): PastVerdict => ({
      review, verdict, content, commit, by, report, at,
      ...(base && { base }),
      ...(headline && { headline }),
      ...(runtime && { runtime }),
      ...(!Object.hasOwn(state.hired, review) && { unreviewed: true }),
      ...(isLifted(state, all[i]!) && { lifted: true as const }),
    }))
    .reverse()

/** Whether a review's reviewer has given a verdict on it yet. */
export const answered = (state: ReviewsState, review: string): boolean => state.verdicts.some((v) => v.review === review)

/** A worker as its card carries it: `id` the session it runs as now, `live` whether that session runs. */
export type Worker = { id: string; callsign: string; live: boolean }

/**
 * The worker a hire's session runs as, while that session itself runs: only it may give the review's verdict, so a
 * review whose session exited, went home or was resumed as another can't be answered by its reviewer any more.
 */
export const reviewerRunning = (cards: readonly Worker[], session: string | undefined): Worker | undefined => (session === undefined ? undefined : cards.find((c) => c.id === session && c.live))

/**
 * Why a review stopped: its hire was `refused` (the tower's message, as the user would act on it), its hire went
 * `unanswered`, or its reviewer `ended` without a verdict. In the first two no reviewer ran.
 */
export type StopWhy = { t: 'refused'; message: string } | { t: 'unanswered' } | { t: 'ended' }

/** A review that stopped: its reviewer no longer runs and no verdict came of it, and why. */
export type Stopped = { review: string; url: string; dir: string; commit: string; content: string; base?: string; at: number; why: StopWhy }

const whyOf = (h: Hired): StopWhy => (h.failed !== undefined ? { t: 'refused', message: h.failed } : h.session === undefined ? { t: 'unanswered' } : { t: 'ended' })

/** How long a review's hire may go unanswered (no `h`, no `f`) before the review counts as stopped. */
export const HIRE_ANSWER_MS = 60_000

/**
 * The reviews that stopped without a verdict, as of `now`: of each content and base, the newest review, when its hire
 * failed, its reviewer no longer runs, or its hire went unanswered for `HIRE_ANSWER_MS` (the tower stopped or the
 * record of the hire failed), and no verdict on that scope came after it. A newer review, or a verdict the user gave,
 * settles an older one. One whose hire is still under way hasn't stopped; one whose `h` comes late is stopped no more.
 */
export const stoppedOf = (state: ReviewsState, cards: readonly Worker[], now: number): Stopped[] => {
  const newest = new Map<string, Hired>()
  for (const h of Object.values(state.hired)) {
    const scope = `${h.content} ${h.base ?? ''}`
    if ((newest.get(scope)?.at ?? -Infinity) <= h.at) newest.set(scope, h)
  }
  return [...newest.values()]
    .filter((h) => !state.verdicts.some((v) => v.content === h.content && v.base === h.base && v.at >= h.at) && (h.failed !== undefined || (h.session === undefined ? now - h.at >= HIRE_ANSWER_MS : !reviewerRunning(cards, h.session))))
    .map((h) => ({ review: h.review, url: h.url, dir: h.dir, commit: h.commit, content: h.content, ...(h.base && { base: h.base }), at: h.at, why: whyOf(h) }))
}

/** A review of the same scope that hasn't been answered and whose reviewer's session runs: a second review of it waits on that one. */
export const liveReview = (state: ReviewsState, cards: readonly Worker[], content: string, base: string | undefined): { hired: Hired; worker: Worker } | undefined => {
  for (const hired of Object.values(state.hired)) {
    if (hired.content !== content || hired.base !== base || answered(state, hired.review)) continue
    const worker = reviewerRunning(cards, hired.session)
    if (worker) return { hired, worker }
  }
  return undefined
}

/** Who calls: the user, a worker by its session, or anything else (an extension, the tower). */
export type Who = { t: 'user' } | { t: 'worker'; session: string } | { t: 'other'; what: string }

/**
 * Why `who` may not give a verdict on `review`, or `undefined` when it may: the user may on any review; a worker only
 * when its session is the one the review hired. A resume or a fork is a session of its own, which may have started
 * without the reviewer's profile: it gives none. Never an extension or the tower.
 */
export const verdictRefusal = (who: Who, hired: Hired | undefined): string | undefined => {
  if (who.t === 'user') return undefined
  if (who.t === 'other') return `a verdict is the user's or its reviewer's, never ${who.what}'s`
  if (!hired || hired.session === undefined) return 'a worker gives a verdict only on the review it was hired for: this review has no reviewer'
  if (who.session !== hired.session) return `only the session hired for ${hired.review} (${hired.session}) gives its verdict: never another worker, nor a resume or fork of the reviewer, which may run without its profile`
  return undefined
}
