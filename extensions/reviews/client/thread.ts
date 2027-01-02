import '/lib-ui/composer.js'
import '/lib-ui/menu.js'
import '/lib-ui/worker-card.js'
import type { WorkerActDetail } from '/lib-ui/worker-card.js'
import { type Board, type Card, type Floor, type Subject, cardSubject, subjectAt, threadSubject, workerCardOf, workerKeyOf } from '/lib/board.js'
import { clientOf } from '/lib/client.js'
import { morph } from '/lib/morph.js'
import { type Mount, type RefLinks, type Tab, componentsLayer, panelsCss, pressing, viewLayer } from '/lib/view.js'
import { esc, plural } from '/lib/words.js'
import { cardReviews, threadCheckout } from './panel.ts'
import { checkoutOfHome, repoName, reviewHome, stamp } from './reviews.ts'
import { type Finding, type RoundMessage, type GlanceProblem, type Head, type Ruled, countedVerdicts, fieldOf, keptHoldWhy, RESOLVED, resolvedBy, USER, VERDICT_VERB, verdictLine } from './rounds.ts'
import type { RoundRead, Review as ReviewRead } from '../round-reads.ts'
import type { Verdict } from './reviews.ts'

/** A settled message's one line: why it is settled, and the marks beside it. */
type Fold = { settled: string; marks?: string }

/** What a round is drawn with from Messages' thread drawing, `/x/comms/thread.js`. */
type Drawing = {
  MESSAGE_CSS: string
  touchMenuId(picker: string): string
  messageHtml(board: Board, picker: string, who: string, m: RoundMessage, refLinks: RefLinks, top: boolean, parts: { marks?: string; actions?: { html: string; pane: 'thread' } }): string
  repliesHtml(root: number, replies: readonly RoundMessage[], draw: { one: (m: RoundMessage, top: boolean) => string; sameRun: (before: RoundMessage, m: RoundMessage) => boolean; foldOf: (m: RoundMessage) => Fold | undefined; keeps: (m: RoundMessage) => boolean; opened: ReadonlySet<number> }): { m: RoundMessage; html: string }[]
  resolvedFold(m: RoundMessage): Fold | undefined
}

/** How Messages draws messages: a round has no drawing while Messages is off. */
const drawing = await clientOf<Partial<Drawing>>('/x/comms/thread.js', {})

/**
 * `reviews/thread`: the review of a worker's checkout in its tabs, the card's frame around it; `reviews/checkout-thread`:
 * a checkout's review where no worker's view is. Each draws the checkout's current round as Messages draws a thread
 * (`/x/comms/thread.js`): its glance at the top (who wrote and who reviews it, and whether it can land, as the landing
 * rule says on the server), findings and verdicts as marks beside their writers, settled ones folded, then each earlier
 * round as one line, and a composer whose Finding and Verdict suggestions write through `reviews/note` and
 * `reviews/verdict`, the only writers of those fields. `reviews/glance`: the same glance alone, where a view asks for a
 * glance of a review home (Messages, at its top). Each is read again as messaging's log moves at the home.
 */

/** The landing rule's answer for each repo's head of the current round, as `reviews/landing/<project>` judged it with git: no problems is ready. */
type Landing = { checkout: string; root?: number; repos: { repo: string; head: string; problems: GlanceProblem[] }[] }

/** A review as its views draw it: the round, and the landing rule's answer, or why it couldn't be read. */
type Review = { round: RoundView; landing: Landing | Error }

/** A checkout's review as `reviews/round/<project>` gives it. */
export type RoundView = Omit<ReviewRead, 'current'> & {
  current?: Omit<NonNullable<RoundRead['current']>, 'messages'> & { messages: RoundMessage[] }
}

/** Where a review is: its floor and checkout. */
type Place = { project: string; checkout: string }

/** Where the review at a home is, read from its key, `reviews.thread:floor:<project>/<project>/<checkout>`. */
const homePlace = (key: string): Place => ({ project: key.slice('reviews.thread:floor:'.length, key.indexOf('/')), checkout: checkoutOfHome(key) })

const VERDICTS: Verdict[] = ['ship', 'fix first', 'rethink']

/**
 * The verdicts the picker offers: those the landing rule counts when the user gives them on `heads`, so a suggestion
 * never writes what releases or holds nothing (the user's ship).
 */
const userVerdicts = (heads: Head[]) =>
  VERDICTS.filter((verdict) => countedVerdicts({ root: 0, messages: [probe(verdict, heads)] }, new Set()).length)

/** A verdict as the user would give it through its verb, to ask the landing rule whether it counts. */
const probe = (verdict: Verdict, heads: Head[]) =>
  ({ n: 0, root: 0, at: new Date(0).toISOString(), w: USER, by: USER, author: { w: USER, name: USER }, text: '', x: { reviews: { verdict, heads } }, via: [VERDICT_VERB] }) as unknown as RoundMessage
const FINDINGS: Finding[] = ['bug', 'risk', 'nit']

const reviewOf = async (tower: { get(path: never): Promise<unknown> }, { project, checkout }: Place): Promise<Review> => {
  const q = `${project}?checkout=${encodeURIComponent(checkout)}`
  const [round, landing] = await Promise.all([
    tower.get(`reviews/round/${q}` as never) as Promise<RoundView>,
    (tower.get(`reviews/landing/${q}` as never) as Promise<Landing>).catch((err: Error) => err),
  ])
  return { round, landing }
}

const short = (sha: string) => sha.slice(0, 7)
const when = (at: string) => stamp(new Date(at))
/** How a glance names a message: a button that goes to it in the review view, plain words where the glance is inert. */
type MessageName = (n: number) => string

const toMessage: MessageName = (n) => `<button type="button" class="mref" data-to-message="${n}">m${n}</button>`

/** The worker keys on the author's side of the current round. */
const sideOf = (round: RoundView) => new Set(round.current?.side.map((s) => s.w) ?? [])

/** Why a verdict never counts, when it doesn't, as the landing rule (`countedVerdicts`) reads it. */
const uncounted = (m: RoundMessage, side: Set<string>, verdict: Verdict, heads: unknown[]) =>
  side.has(m.w) ? "written from the author's side, so it doesn't count"
  : m.w.startsWith('x:') ? "an extension's verdict doesn't count"
  : m.w === USER && verdict === 'ship' ? "the user's ship releases nothing: only a reviewer's ship does"
  : verdict === 'ship' && !heads.length ? "a ship naming no head doesn't count" : undefined

/** Why a resolution on a hold the landing still counts lifts nothing, in the gate's own words. */
const unlifting = (m: RoundMessage, ruled: Ruled) => `${ruled.ignored} marked it resolved, but ${keptHoldWhy(m.w === USER)}`

/**
 * A mark beside a message's writer: `why`, when the landing rule ignores what it marks, said in its words, in its
 * accessible name and on a press, so a touch or a key reaches it as a hover does.
 */
type Chip = (word: string, tip: string, why?: string) => string

/** A mark that only reads: inside a folded line, which is a button already. */
const quietChip: Chip = (word, tip, why) =>
  `<span class="badge quiet review-mark${why ? ' uncounted' : ''}" data-tip="${esc(why ? `${tip}: ${why}` : tip)}"><span class="word">${esc(word)}</span></span>`

/** A mark that says, on a press, why the landing ignores what it marks. */
const reasonChip: Chip = (word, tip, why) =>
  why ? `<button type="button" class="badge quiet review-mark uncounted" data-why="${esc(why)}" data-tip="${esc(`${tip}: ${why}`)}" aria-label="${esc(`${word}: ${why}`)}"><span class="word">${esc(word)}</span></button>` : quietChip(word, tip)

const NOT_COUNTED = ' · doesn’t count'

/**
 * A finding's or a verdict's mark beside its writer, drawn as Messages draws a label: a verdict names the head it read (a count of several, each in its tip)
 * and says when it doesn't count; a hold the landing still counts though resolved says the resolution doesn't count.
 */
const markOf = (m: RoundMessage, side: Set<string>, counted: Ruled[], chip: Chip): string => {
  const field = fieldOf(m)
  if (!field) return ''
  if ('finding' in field) return chip(field.finding, `A ${field.finding} found by ${m.author.name}`)
  const heads = field.heads.length > 1 ? `${field.heads.length} heads` : field.heads.map((h) => short(h.sha)).join('')
  const why = uncounted(m, side, field.verdict, field.heads)
  const tip = `${field.verdict}${field.heads.length ? ` on ${field.heads.map((h) => `${h.repo} ${short(h.sha)}`).join(', ')}` : ', on every head'}`
  const mark = chip(`${field.verdict}${heads ? ` ${heads}` : ''}${why ? NOT_COUNTED : ''}`, tip, why)
  const ruled = counted.find((v) => v.m.n === m.n)
  return ruled?.ignored ? `${mark}${chip(`resolved${NOT_COUNTED}`, 'resolved', unlifting(m, ruled))}` : mark
}

/**
 * Why a message of the round is settled, to draw it folded: a counted verdict but the user's hold, which only the user's
 * own resolve or new commits lift and which no later verdict replaces, that a later counted one replaces in every
 * repo it applies to (`repos`, the heads the landing judges, for a hold naming none), a hold its resolution withdrew,
 * a resolved finding; a verdict the landing still counts stays open, even resolved. Which verdicts count is the landing
 * rule's (`countedVerdicts`).
 */
const foldOf = (side: Set<string>, counted: Ruled[], repos: string[]) => {
  const applies = (later: Ruled, repo: string) => (later.heads.length ? later.heads.some((h) => h.repo === repo) : later.verdict !== 'ship')
  return (m: RoundMessage) => {
    const marks = markOf(m, side, counted, quietChip)
    const ruled = counted.find((v) => v.m.n === m.n)
    if (ruled) {
      if (ruled.m.w === USER && ruled.verdict !== 'ship') return undefined
      const over = ruled.heads.length ? ruled.heads.map((h) => h.repo) : repos
      const later = counted.filter((o) => o.m.n > m.n)
      const by = over.length ? over.map((repo) => later.find((o) => applies(o, repo))) : [later.find((o) => !o.heads.length)]
      if (by.every(Boolean)) return { settled: `superseded by m${Math.max(...by.map((o) => o!.m.n))}`, marks }
      return undefined
    }
    const resolved = drawing.resolvedFold?.(m)
    return resolved && { ...resolved, marks }
  }
}

/** A hold the landing still counts with its `resolved` label taken off, since its marks say the resolution lifts nothing. */
const withoutUnlifting = (counted: Ruled[]) => <M extends RoundMessage>(m: M): M =>
  counted.some((v) => v.m.n === m.n && v.ignored) ? { ...m, labels: m.labels?.filter((l) => l.word !== RESOLVED) } : m

/** A message with the line its verdict's verb wrote taken off its text, since its mark already says it. */
const withoutVerdictLine = <M extends RoundMessage>(m: M): M => {
  const field = fieldOf(m)
  if (!field || !('verdict' in field)) return m
  const [first, ...rest] = m.text.split('\n')
  return first === verdictLine(field) ? { ...m, text: rest.join('\n').trim() } : m
}

/** The landing line: one lamp and one word, then what decides it. */
const landingHtml = (round: RoundView, landing: Landing | Error, toMessage: MessageName, lift: string): string => {
  const current = round.current!
  const byUser = (n: number) => current.messages.some((m) => m.n === n && m.w === USER)
  const line = (lamp: string, word: string, rest: string) => `<p class="landing"><span class="dot ${lamp}" aria-hidden="true"></span><b>${word}</b>${rest ? `<span class="why">${rest}</span>` : ''}${lift}</p>`
  if (landing instanceof Error) return line('quiet', 'Unknown', `whether it lands couldn't be read: ${esc(landing.message)}`)
  const problems = landing.repos.flatMap((l) => l.problems.map((p) => ({ ...p, repo: l.repo, head: l.head })))
  if (!landing.repos.length) return line('quiet', 'Nothing to land', `${esc(round.checkout)} has no head of its own`)
  if (!problems.length) {
    const counted = countedVerdicts(current, sideOf(round))
    const ships = landing.repos.map((l) => {
      const ship = counted.findLast((v) => v.verdict === 'ship' && v.heads.some((h) => h.repo === l.repo && h.sha === l.head))
      return ship ? `ship ${toMessage(ship.m.n)} by ${esc(ship.m.author.name)} on <code>${short(l.head)}</code>` : `<code>${short(l.head)}</code>`
    })
    return line('ready', 'Ready to land', ships.join(' · '))
  }
  const said = problems.map((p) => {
    switch (p.t) {
      case 'held': return `${esc(p.verdict)} ${toMessage(p.m)} by ${p.user ? 'you' : esc(p.by)}`
      case 'unanswered': return `${p.severity} ${toMessage(p.m)} not answered`
      case 'open': return `${toMessage(p.m)} unresolved`
      case 'no-ship': return `no ship on <code>${short(p.head)}</code>${landing.repos.length > 1 ? ` in ${esc(p.repo)}` : ''}`
      case 'undecided': return `${esc(p.verdict)} ${toMessage(p.m)} by ${byUser(p.m) ? 'you' : esc(p.by)} names another head, <code>${short(p.sha)}</code>`
    }
  })
  const held = problems.some((p) => p.t === 'held')
  return line(held ? 'held' : 'waiting', held ? 'Held' : 'Not ready', [...new Set(said)].join(' · '))
}

/** Who is on each side of the round, said once: the author's side wrote it, the others review it. */
const sidesHtml = (round: RoundView): string => {
  const current = round.current!
  const side = sideOf(round)
  const reviewers = [...new Map(current.messages.filter((m) => !side.has(m.w) && !m.w.startsWith('x:')).map((m) => [m.w, m.w === USER ? 'you' : m.author.name])).values()]
  const authors = current.side.map((s) => s.name).join(', ')
  return `<p class="sides">${authors ? `${esc(authors)} wrote it` : 'Nobody worked in it yet'}${reviewers.length ? ` · ${esc(reviewers.join(', '))} ${reviewers.length === 1 && reviewers[0] !== 'you' ? 'reviews' : 'review'} it` : ''}</p>`
}

/** How many findings the round holds, and how many are settled. */
const countsHtml = (round: RoundView): string => {
  const findings = round.current!.messages.filter((m) => {
    const f = fieldOf(m)
    return f && 'finding' in f
  })
  if (!findings.length) return ''
  const settled = findings.filter((m) => resolvedBy(m)).length
  return `<p class="counts">${plural(findings.length, 'finding')}${settled ? ` · ${settled} resolved` : ''}</p>`
}

/** The checkout's heads, one per repo holding a commit of its own, as the floor's worktrees read them: its repo and commit. */
const headsOf = (floor: Floor | undefined, checkout: string): { repo: string; branch?: string; sha: string }[] =>
  (floor?.worktrees.find((w) => w.name === checkout)?.repos ?? []).flatMap((r) => ('head' in r && r.head && !('own' in r && r.own === 0) ? [{ repo: repoName(r.dir), branch: r.branch, sha: r.head }] : []))

/** The checkout's branch, said once, and its heads. */
const headsHtml = (floor: Floor | undefined, checkout: string): string => {
  const heads = headsOf(floor, checkout)
  const branches = [...new Set(heads.flatMap((h) => (h.branch ? [h.branch] : [])))]
  return [...(branches.length === 1 ? [`<code>${esc(branches[0])}</code>`] : []), ...heads.map((h) => `${esc(h.repo)} <code>${short(h.sha)}</code>`)].join(' · ')
}

/** The glance of a checkout's current round: its name and heads, who is on each side, whether it can land, and its findings. */
const glanceHtml = ({ round, landing }: Review, floor: Floor | undefined, toMessage: MessageName, lift: string): string => {
  const heads = headsHtml(floor, round.checkout)
  const top = `<p class="name"><b>${esc(round.checkout)}</b>${heads ? ` <span class="heads">${heads}</span>` : ''}</p>`
  if (!round.current) return `<div class="glance-body">${top}<p class="sides">${round.file ? 'Its review is still its thread file.' : 'No review yet.'}</p></div>`
  return `<div class="glance-body">${top}${sidesHtml(round)}${landingHtml(round, landing, toMessage, lift)}${countsHtml(round)}</div>`
}

/** How an earlier round ended, as one line: who opened it, when, how it ended and how much it holds. */
const earlierHtml = (round: RoundView): string => {
  const earlier = round.roots.filter((r) => round.current === undefined || r.m < round.current.root)
  if (!earlier.length) return ''
  return `<div class="earlier"><span>Earlier on this checkout</span>${earlier
    .toReversed()
    .map((r) => `<button type="button" class="act" data-open-round="${r.m}">${esc(r.by)} · ${esc(when(r.at))} · ${r.ended === 'discarded' ? 'work discarded' : 'ended'} · ${r.replies} ${r.replies === 1 ? 'reply' : 'replies'}</button>`)
    .join('')}</div>`
}

const GLANCE_CSS = `
  & .glance-body { display: grid; gap: var(--sp-2xs); padding: var(--sp-m) var(--sp-xl); font: var(--fs-m)/1.4 var(--ui); color: var(--muted); }
  & .glance-body p { margin: 0; min-width: 0; overflow-wrap: anywhere; }
  & .glance-body .name { color: var(--ink); }
  & .glance-body code { font: var(--fs-s)/1.4 var(--mono); }
  & .glance-body .landing { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: var(--sp-s); color: var(--ink); }
  & .glance-body .landing .why { color: var(--muted); }
  & .glance-body .dot { align-self: center; width: 8px; height: 8px; border-radius: 50%; flex: none; background: var(--quiet); }
  & .glance-body .dot.ready { background: var(--ready); }
  & .glance-body .dot.waiting { background: var(--working); }
  & .glance-body .dot.held { background: var(--broken); }
  & .mref { padding: 0; border: 0; background: none; color: var(--accent); font: inherit; cursor: pointer; }
  & .mref:hover { text-decoration: underline; }
  & .mref:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; border-radius: var(--radius-control); }
`

const CSS = `:where([data-view="reviews/thread"], [data-view="reviews/checkout-thread"]) {
  position: absolute; inset: 0; display: flex; flex-direction: column; background: var(--panel); color: var(--ink); font: var(--fs-l)/1.5 var(--ui);
  & .round { flex: 1; min-height: 0; overflow: auto; container-type: inline-size; }
  ${GLANCE_CSS}
  & .glance-body { border-block-end: 1px solid var(--line); }
  & .msgs { padding: var(--sp-s) 0 var(--sp-l); }
  & .review-mark.uncounted { opacity: .6; }
  & button.review-mark { cursor: pointer; }
  & .earlier { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-2xs) var(--sp-s); padding: var(--sp-s) var(--sp-xl) var(--sp-l); border-block-start: 1px solid var(--line); color: var(--faint); font-size: var(--fs-s); }
  & .earlier .act { min-height: 28px; font-size: var(--fs-s); color: var(--accent); }
  & .none { margin: var(--sp-2xl) var(--sp-xl); color: var(--muted); text-align: center; }
  & .none code { font: var(--fs-s)/1.4 var(--mono); }
  & .composer { flex: none; margin: 0 var(--sp-xl) var(--sp-l); }
  & .pickers { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-2xs) var(--sp-l); }
  & .pick { display: flex; align-items: center; gap: var(--sp-2xs); }
  & .pick > span { color: var(--faint); font-size: var(--fs-s); margin-inline-end: var(--sp-2xs); }
  & .pick button, & .answering button { min-height: 26px; padding: 0 var(--sp-s); border: 0; border-radius: var(--radius-control); background: none; color: var(--muted); font: var(--fs-s)/1 var(--ui); cursor: pointer; }
  & .pick button:hover, & .answering button:hover { background: var(--hover); color: var(--ink); }
  & .pick button[aria-pressed="true"] { background: var(--selected-fill); color: var(--ink); font-weight: 700; }
  & .pick button:focus-visible, & .answering button:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
  & .answering { display: flex; align-items: center; gap: var(--sp-xs); color: var(--muted); font-size: var(--fs-s); }
  @media (pointer: coarse) { & :is(.pick, .answering) button, & .landing .lift, & .earlier .act { min-height: 44px; } }
  @container (max-width: 559px) { & .glance-body, & .earlier { padding-inline: var(--sp-m); } & .composer { margin-inline: var(--sp-m); } }
}`

const GLANCE_VIEW_CSS = `:where([data-view="reviews/glance"]) { display: block; height: 100%; overflow: hidden; background: var(--panel); ${GLANCE_CSS} }`

/** The words the composer's send says: what it writes. */
const sendWords = (verdict: Verdict | undefined, finding: Finding | undefined, re: number | undefined) =>
  verdict ? `Send ${verdict}` : finding ? `Note a ${finding}` : re ? 'Reply' : 'Note'

/** The user's holds the landing counts now, all of them: lifting only the one that stands would bring an earlier one back. */
const userHolds = (counted: Ruled[]) => counted.filter((v) => v.m.w === USER && v.verdict !== 'ship').map((v) => v.m.n)

/** Whether the landing line names a hold of the user's as what stands, or as undecided on a rebased head: only then is there one to lift. */
const heldByUser = (landing: Landing | Error, byUser: (m: number) => boolean) =>
  !(landing instanceof Error) && landing.repos.some((l) => l.problems.some((p) => (p.t === 'held' && p.user) || (p.t === 'undecided' && byUser(p.m))))

/** The way to take back the user's holds, beside the landing line that names them. */
const liftHtml = (holds: number[]) =>
  holds.length ? `<button type="button" class="act lift" data-lift="${holds.join(' ')}" data-tip="${esc(`Resolves ${holds.map((n) => `m${n}`).join(', ')}: ${keptHoldWhy(true)}`)}">Lift my hold</button>` : ''

/** The composer's suggestions: a finding or a verdict for what it sends, one pressed at a time, and what it answers. */
const pickersHtml = (finding: Finding | undefined, verdict: Verdict | undefined, re: number | undefined, verdicts: Verdict[]) => `
  ${re ? `<span class="answering">Answering m${re}<button type="button" data-unanswer aria-label="Stop answering m${re}">✕</button></span>` : ''}
  <span class="pick" role="group" aria-label="Finding"><span>Finding</span>${FINDINGS.map((f) => `<button type="button" data-finding="${f}" aria-pressed="${finding === f}">${f}</button>`).join('')}</span>
  <span class="pick" role="group" aria-label="Verdict"><span>Verdict</span>${verdicts.map((v) => `<button type="button" data-verdict="${v}" aria-pressed="${verdict === v}">${v}</button>`).join('')}</span>`

/** A Reviews tab on a worker where reviews is on, its tally the worker's messages waiting at its review home. */
export const tab: Tab = (board, subject) => {
  const c = subject.value as Card
  if (!cardReviews(c)) return undefined
  const checkout = threadCheckout(c)
  const waiting = board.pending?.[workerKeyOf(c)]?.[reviewHome(c.project, checkout)] ?? 0
  const hint = `the review of checkout ${checkout}: its rounds, with notes from you, its workers and reviewers`
  return waiting ? { text: `${waiting} new`, tip: `${plural(waiting, 'message')} of its review waiting on ${c.callsign}`, tone: 'unseen', hint } : { hint }
}

type Ctx = Parameters<Mount>[1]

/** Reads a checkout's review again as messaging's log moves at its home, calling `got` with each read; the returned function stops it. */
const watchRound = (tower: Ctx['tower'], place: () => Place, got: (review: Review | Error) => void) => {
  let closed = false
  let reading: Promise<void> | undefined
  let again = false
  let settle: ReturnType<typeof setTimeout> | undefined
  const read = (): Promise<void> | undefined => {
    if (reading) return void (again = true)
    reading = reviewOf(tower as never, place())
      .then(
        (r) => void (closed || got(r)),
        (err: Error) => void (closed || got(err)),
      )
      .finally(() => {
        reading = undefined
        if (again) (again = false), read()
      })
    return reading
  }
  let unsubscribe = () => {}
  void tower.get('messaging/facts?after=0&limit=1' as 'messaging/facts').then(({ last }) => {
    if (closed) return
    read()
    unsubscribe = tower.messaging(last, (msg) => {
      const at = reviewHome(place().project, place().checkout)
      if (msg.t !== 'fact' || msg.fact.home !== at) return
      clearTimeout(settle)
      settle = setTimeout(read, 120)
    })
  })
  return {
    read,
    stop() {
      closed = true
      clearTimeout(settle)
      unsubscribe()
    },
  }
}

let mounts = 0

/** A review's view on the subject it is mounted on, its place read from the board and the subject as they are now. */
const roundMount = (placeOf: (board: Board, subject: Subject) => Place): Mount => (host, { tower, board: first, subject: firstSubject, kit }) => {
  let board = first
  let subject = firstSubject
  const place = () => placeOf(board, subject)
  const floor = () => board.floors.find((f) => f.id === place().project)
  const n = ++mounts
  const picker = `reviews-acts-${n}`
  const who = `reviews-who-${n}`
  let got: Review | Error | undefined
  const unfolded = new Set<number>()
  let finding: Finding | undefined
  let verdict: Verdict | undefined
  let re: number | undefined

  host.innerHTML = `<style>${componentsLayer(panelsCss)}${viewLayer(CSS)}${drawing.MESSAGE_CSS ? viewLayer(`:where([data-view="reviews/thread"], [data-view="reviews/checkout-thread"]) { ${drawing.MESSAGE_CSS} }`) : ''}</style>
    <div class="round" data-round></div>
    <tower-composer class="composer" data-owned="children" chars="@" placeholder="Write a note on this review" label="Note"><div slot="head" class="pickers" data-pickers></div></tower-composer>
    <tower-menu id="${drawing.touchMenuId?.(picker) ?? `${picker}-acts`}" presentation="auto" data-owned="children"></tower-menu>
    <tower-worker-card id="${who}" acts="open message" data-owned="children"></tower-worker-card>`
  const el = host.querySelector<HTMLElement>('[data-round]')!
  const composer = host.querySelector<HTMLElementTagNameMap['tower-composer']>('tower-composer')!
  const pickers = host.querySelector<HTMLElement>('[data-pickers]')!

  const drawPickers = () => {
    const heads = headsOf(floor(), place().checkout)
    morph(pickers, pickersHtml(finding, verdict, re, userVerdicts(heads.map((h) => ({ repo: h.repo, sha: h.sha })))))
    composer.setAttribute('label', sendWords(verdict, finding, re))
    composer.toggleAttribute('allow-empty', verdict !== undefined)
    if (verdict === 'ship' && !heads.length) composer.setAttribute('held', `${place().checkout} has no head of its own to ship`)
    else composer.removeAttribute('held')
  }

  const roundHtml = (review: Review): string => {
    const { round } = review
    const current = round.current
    if (!current) {
      const why = round.file
        ? `The review of ${esc(round.checkout)} is still its thread file. A note here opens its first round.`
        : `No review of ${esc(round.checkout)} yet. A note here opens its first round, or hire a reviewer: <code>tower x reviews review &lt;CALLSIGN&gt; --tell</code>.`
      return `${glanceHtml(review, floor(), toMessage, '')}<p class="none">${why}</p>${earlierHtml(round)}`
    }
    if (!drawing.messageHtml || !drawing.repliesHtml) return `${glanceHtml(review, floor(), toMessage, '')}<p class="none">Messages is off, so the round's messages aren't drawn: <code>tower x reviews thread ${esc(round.checkout)}</code> reads them.</p>`
    const side = sideOf(round)
    const shown = new Set(current.messages.map((m) => m.n))
    const refLinks = { channel: () => undefined, message: (m: number) => (shown.has(m) ? `href="#m${m}" data-to-message="${m}"` : undefined) }
    const counted = countedVerdicts(current, side)
    const [root, ...replies] = current.messages.map(withoutVerdictLine).map(withoutUnlifting(counted))
    const acts = (m: RoundMessage) =>
      `<button type="button" class="act" data-reply-to="${m.n}">Reply</button>${resolvedBy(m) ? '' : `<button type="button" class="act" data-resolve="${m.n}">Resolve</button>`}`
    const one = (m: RoundMessage, top: boolean) =>
      drawing.messageHtml!(board, picker, who, m, refLinks, top, { marks: markOf(m, side, counted, reasonChip), actions: { html: acts(m), pane: 'thread' } })
    const sameRun = (a: RoundMessage, b: RoundMessage) => a.author.w === b.author.w && stamp(new Date(a.at)).slice(0, 10) === stamp(new Date(b.at)).slice(0, 10)
    const settled = foldOf(side, counted, review.landing instanceof Error ? [] : review.landing.repos.map((l) => l.repo))
    const keeps = (m: RoundMessage) => fieldOf(m) !== undefined && settled(m) === undefined
    const rows = drawing.repliesHtml(root.n, replies, { one, sameRun, foldOf: settled, keeps, opened: unfolded })
    return `${glanceHtml(review, floor(), toMessage, liftHtml(heldByUser(review.landing, (n) => current.messages.some((m) => m.n === n && m.w === USER)) ? userHolds(counted) : []))}<div class="msgs">${one(root, true)}${rows.map((r) => r.html).join('')}</div>${earlierHtml(round)}`
  }

  const draw = () => {
    if (got === undefined) return morph(el, '')
    if (got instanceof Error) return morph(el, `<p class="none">The review of ${esc(place().checkout)} couldn't be read: ${esc(got.message)}</p>`)
    morph(el, roundHtml(got))
    drawPickers()
  }

  const watch = watchRound(tower, place, (r) => ((got = r), draw()))
  const call = (verb: string, body: unknown) => (tower.call as (v: string, b: unknown) => Promise<{ n: number; said: string }>)(verb, body)
  const failed = (err: Error) => kit.toast(err.message)

  composer.addEventListener('send', async (e) => {
    const { text } = (e as CustomEvent<{ text: string }>).detail
    const { project, checkout } = place()
    const answer = re === undefined ? {} : { re: `m${re}` }
    const body = text.trim()
    composer.toggleAttribute('disabled', true)
    try {
      const done = verdict
        ? await call('reviews/verdict', { project, on: checkout, verdict, ...(verdict === 'ship' && { heads: headsOf(floor(), checkout).map((h) => `${h.repo}:${h.sha}`) }), ...answer, ...(body && { body }) })
        : await call('reviews/note', { project, on: checkout, ...answer, ...(finding && { finding }), body })
      kit.toast(`${verdict ? `Gave ${verdict}` : finding ? `Noted a ${finding}` : 'Noted'} as m${done.n}`)
      composer.box.value = ''
      composer.box.dispatchEvent(new Event('input', { bubbles: true }))
      finding = verdict = re = undefined
      drawPickers()
      watch.read()
    } catch (err) {
      failed(err as Error)
    } finally {
      composer.removeAttribute('disabled')
    }
  })

  const touchMenu = host.querySelector<HTMLElementTagNameMap['tower-menu']>('tower-menu')!
  let touched: HTMLElement[] = []
  touchMenu.addEventListener('payloadchange', (e) => {
    const at = (e as CustomEvent<{ value: string }>).detail.value.split(':')[1]
    touched = [...el.querySelectorAll<HTMLElement>(`.msg[data-row="${at}"] .msg-acts .act:not(.num)`)]
    touchMenu.items = [...touched.map((b, i) => ({ value: String(i), label: b.textContent!.trim() })), { value: 'copy', label: `Copy m${at}` }]
  })
  touchMenu.addEventListener('action', (e) => {
    const value = (e as CustomEvent<{ value: string }>).detail.value
    if (value === 'copy') return void navigator.clipboard.writeText(`m${touched[0]?.closest<HTMLElement>('.msg')?.dataset.row}`).then(() => kit.toast('Copied'), failed)
    requestAnimationFrame(() => touched[Number(value)]?.click())
  })

  host.addEventListener('act', (e) => {
    const { act, worker, card } = (e as CustomEvent<WorkerActDetail>).detail
    if (act === 'open') return kit.display(cardSubject(card))
    const live = workerCardOf(board, worker)
    if (live) kit.display(cardSubject(live))
  })

  host.addEventListener('click', (e) => {
    const at = (e.target as Element).closest<HTMLElement>('[data-finding],[data-verdict],[data-unanswer],[data-reply-to],[data-resolve],[data-why],[data-lift],[data-unfold],[data-to-message],[data-open-round],[data-subject-ref],[data-label-subject],[data-label-m],[data-copy-id]')
    if (!at) return
    const d = at.dataset
    if (d.finding) return ((finding = finding === d.finding ? undefined : (d.finding as Finding)), (verdict = undefined), drawPickers())
    if (d.verdict) return ((verdict = verdict === d.verdict ? undefined : (d.verdict as Verdict)), (finding = undefined), drawPickers())
    if (d.unanswer !== undefined) return ((re = undefined), drawPickers(), composer.box.focus())
    if (d.replyTo) return ((re = Number(d.replyTo)), drawPickers(), composer.box.focus())
    if (d.why) return kit.toast(d.why)
    if (d.lift) {
      const { project, checkout } = place()
      const holds = d.lift.split(' ').map((n) => `m${n}`)
      return void pressing(at, () => call('reviews/resolve', { project, on: checkout, resolves: holds })).then(() => (kit.toast(`Lifted your hold (${holds.join(', ')})`), watch.read()), failed)
    }
    if (d.resolve) {
      const { project, checkout } = place()
      return void pressing(at, () => call('reviews/resolve', { project, on: checkout, resolves: [`m${d.resolve}`] })).then(() => (kit.toast(`m${d.resolve} is resolved`), watch.read()), failed)
    }
    if (d.unfold) return (unfolded.add(Number(d.unfold)), draw(), el.querySelector<HTMLElement>(`.msg[data-row="${d.unfold}"]`)?.focus())
    if (d.toMessage) {
      e.preventDefault()
      const row = el.querySelector<HTMLElement>(`[data-row="${d.toMessage}"]`)
      if (row?.matches('.folded')) (unfolded.add(Number(d.toMessage)), draw())
      const target = el.querySelector<HTMLElement>(`.msg[data-row="${d.toMessage}"]`)
      return target ? (target.scrollIntoView({ block: 'center' }), target.focus()) : void kit.display(threadSubject(Number(d.toMessage)))
    }
    if (d.openRound) return kit.display(threadSubject(Number(d.openRound)))
    const key = d.subjectRef ?? d.labelSubject
    if (key) {
      if (at.getAttribute('aria-disabled') === 'true') return kit.toast(at.dataset.tip ?? `${key} is gone`)
      const found = subjectAt(board, key)
      return found ? kit.display(found) : kit.toast(at.dataset.tip ?? `${key} is not on the board now`)
    }
    if (d.labelM) return kit.display(threadSubject(Number(d.labelM)))
    if (d.copyId) return void navigator.clipboard.writeText(d.copyId).then(() => kit.toast(`Copied ${d.copyId}`), failed)
  })

  drawPickers()
  draw()
  return {
    update(next, now) {
      const before = `${place().project}/${place().checkout}`
      board = next
      subject = now
      if (`${place().project}/${place().checkout}` !== before) (got = undefined), unfolded.clear(), watch.read()
      drawPickers()
      draw()
    },
    close() {
      watch.stop()
    },
  }
}

export const mount: Mount = roundMount((_, subject) => {
  const c = subject.value as Card
  return { project: c.project, checkout: threadCheckout(c) }
})

/** `reviews/checkout-thread`, on a `reviews.thread` subject: a checkout's review where no worker's view is. */
export const mountThread: Mount = roundMount((_, subject) => homePlace(subject.key))

/** `reviews/glance`, on a `reviews.thread` subject: the glance of its current round, with nothing to press. */
export const glance: Mount = (host, { tower, board: first, subject }) => {
  let board = first
  const place = homePlace(subject.key)
  let got: Review | Error | undefined
  host.inert = true
  host.innerHTML = `<style>${viewLayer(GLANCE_VIEW_CSS)}</style><div data-glance-body></div>`
  const el = host.querySelector<HTMLElement>('[data-glance-body]')!
  const draw = () => morph(el, got === undefined ? '' : got instanceof Error ? `<p>${esc(got.message)}</p>` : glanceHtml(got, board.floors.find((f) => f.id === place.project), (n) => `m${n}`, ''))
  const watch = watchRound(tower, () => place, (r: Review | Error) => ((got = r), draw()))
  return {
    update(next) {
      board = next
      draw()
    },
    close() {
      watch.stop()
    },
  }
}
