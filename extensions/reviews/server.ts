/**
 * The reviews extension (decision `review-rounds`): a checkout's review is a round, a messaging thread at its review
 * home, written through the verbs here so a finding or a verdict is a field reviews wrote (`x.reviews`, counted where
 * reviews' code wrote it, `writtenAt`). Each card's part and each floor's review homes are folded from the core's checkouts and the board's pending
 * counts; reads say a round as the CLI prints it, whether it lands, a message's field in words, and where a card's
 * anchors stand among its worker's changes. A discarded checkout's recovery note is left on its round before anything
 * goes (`tower/discard.record`). The thread files from before rounds stay in the `reviews` collection as plain
 * markdown, read by nothing here but the round that links to one. A reviewer is hired with `reviews/hire` (decision
 * `reviewer`) and starts on this extension's own skill: its `of` field is logged at its spawn, and its launch
 * contributor puts it in its author's crew and out of the floor's hiring limits, as the core's facts
 * `tower.reports-to` and `tower.exempt`.
 */
import { type Board, type Card, type CheckoutTip, type Floor, workerKeyOf, workerNamed } from '/lib/board.js'
import type { RepoChanges } from '/lib/changes.js'
import { type ApiError, type CallCtx, type FoldCtx, type LaunchParts, type LaunchRequest, type Part, type Start, type TriggerCall, apiError, isApiError } from '/lib/extension.js'
import { anchorState, REVIEWS, reviewerOf, reviewHome, reviewHomeName, THE_USER, threadCheckoutOf, threadId, type Anchor, type AppendInput, type Verdict } from './client/reviews.ts'
import { discardNote } from './discard.ts'
import { anchorLine, parseAnchor, quotedAnchor } from './quoting.ts'
import { checkoutDirs, MAIN_CHECKOUT, repoName } from '/lib/files.js'
import { fieldsOf } from './field-reads.ts'
import { cardPart, floorHomes, type CardPart, type FloorPart } from './threads.ts'
import { addressees, anchorOfRef, fieldOf, type Hired, verdictLine, glanceProblems, linesKey, RESOLVED, USER, type Finding, type Head } from './client/rounds.ts'
import { roundOf, sideOf, type RoundRead, type Review, type SideMember } from './round-reads.ts'
import { roundText } from './round-text.ts'

type Caller = CallCtx['caller']

type ResolveInput = { project: string; checkout?: string; on?: string; author?: string; notes?: number[]; resolves?: string[]; body?: string }

type NoteInput = { project: string; on?: string; re?: string; at?: string[]; finding?: Finding; body?: string }

type VerdictInput = { project: string; on?: string; re?: string; verdict: Verdict; heads?: string[]; body?: string }

type SendInput = { to: string; on?: string; cc?: string[] }

/** Who a message reached, as `messaging/post` answers. */
type Reached = { w: string; name: string; onDuty: boolean; live: boolean }

/** How a send's mail reached each party, for its answer: those off duty or not running read it once they are back. */
const reachedLine = (reached: Reached[]) => {
  const waiting = reached.filter((r) => !r.onDuty || !r.live)
  return waiting.length ? ` It waits for ${waiting.map((r) => `${r.name} (${r.onDuty ? 'not running' : 'off duty'})`).join(', ')}.` : ''
}

/** The capability, which names its spawn field's fact and the crew edges and exemptions it gives. */
const CAP = 'reviews'

/**
 * The callsign whose work a card's worker reviews, while its crew edge is this extension's: its `of` fact when the fold
 * has its facts, else the part a fold gave the card, else the callsign the edge named at its spawn. A fork carries the
 * `of` fact and no edge, and is a reviewer of nobody; the core gives a reviewer spawned before its fact was logged the
 * same edge. A reviewer moved up a crew (`crew/move`) keeps reviewing the worker its fact names.
 */
const ofCard = (card: Card, facts?: FoldCtx['own']['facts']): string | undefined => {
  if (card.crew?.by !== CAP) return undefined
  const fact = facts?.findLast((f) => f.name === 'of')?.value
  return typeof fact === 'string' ? fact : (reviewerOf(card) ?? card.crew.callsign)
}

/**
 * The current card of the worker a reviewer reviews, `of`: the session its crew edge named at its spawn, carried on
 * through every resume, while the edge still names `of`; else, once a move gave it another lead, `of`'s current card
 * on the reviewer's floor (`workerNamed`). The edge's session is read alone, so a reviewer whose worktree is gone costs
 * a board build one card, not every card the system holds.
 */
const authorOf = (card: Card, of: string, { card: cardOf, cards }: FoldCtx): Card | undefined => {
  if (card.crew?.callsign !== of) return workerNamed(cards().filter((c) => c.project === card.project && !c.continuedBy), of)
  let author = cardOf(card.crew.session)
  while (author?.continuedBy) author = cardOf(author.continuedBy.id)
  return author
}

/**
 * A reviewer moved before its verdict between two boards: a new crew edge, logged by `crew/move`, naming another worker
 * where it had one that stays. Read from the edge, never from `reportsTo`, which also changes when the lead is resumed;
 * a verdict that settles the edge on its resumed author names the same worker in a new session.
 */
const movedReviewers = (prev: Board, next: Board) => {
  const before = new Map(prev.floors.flatMap((f) => f.cards).map((c) => [c.id, c]))
  const cards = next.floors.flatMap((f) => f.cards)
  return cards.flatMap((c) => {
    if (!c.live || c.crew?.by !== CAP || c.crew.movedBy === undefined) return []
    const was = before.get(c.id)?.crew
    const of = reviewerOf(c)
    if (!of || !was?.stays || was.session === c.crew.session || was.callsign === c.crew.callsign) return []
    const lead = cards.find((l) => l.id === c.reportsTo)
    return lead ? [{ reviewer: c, of, lead }] : []
  })
}

/** The mail a reviewer moved up a crew gets, with its new lead: who left, whom it reports to now, and where the notes are. */
const movedMail = ({ reviewer, of, lead }: { reviewer: Card; of: string; lead: Card }) => {
  const thread = threadCheckoutOf(reviewer)
  return {
    verb: 'messaging/post',
    input: {
      home: workerKeyOf(lead),
      to: [workerKeyOf(reviewer)],
      text: `${reviewer.callsign} moved to ${lead.callsign}'s crew before its verdict on ${of}'s work in checkout ${thread} (its author went home, or someone moved it), so ${reviewer.callsign} now reports to ${lead.callsign}. ${reviewer.callsign}: finish the review, then send it with \`tower x reviews send ${of} --on ${thread} --cc ${lead.callsign}\`. The notes are on its thread: \`tower x reviews thread ${thread}\`.`,
      x: { [CAP]: { moved: reviewer.id, of, thread } },
    },
  }
}

const missingAuthor = (of: string) => `No checkout for ${of} on this floor. Name it with thread <checkout> or --on <checkout> for note and resolve.`

const defaultThread = (card: Card) => {
  const of = ofCard(card)
  return of && !card.x?.[CAP] ? apiError('not_found', missingAuthor(of)) : threadCheckoutOf(card)
}

/** Why a worker's work can't be reviewed now, as a sentence; `undefined` when it can. */
const unreviewable = (card: Card, floor: Floor, of: string | undefined): string | undefined =>
  !card.conversations.length
    ? 'it has no conversation yet'
    : of
      ? `it is a reviewer itself, of ${of}'s work`
      : card.checkoutState.is === 'landed'
        ? card.checkoutState.empty
          ? `its checkout ${card.checkout} had nothing to land`
          : `its work in ${card.checkout} landed${card.checkoutState.on ? ` on ${card.checkoutState.on}` : ''}`
        : card.worktree?.gone || card.checkoutState.is === 'gone'
          ? `its checkout ${card.checkout} is gone, so there is nothing to fork`
          : !floor.git
            ? "a dir of its floor isn't a git repo"
            : undefined

/** Where a landed worker's commits are to be read, for a refused review to say. */
const landedFix = ({ checkoutState: s }: Card): string => (s.is === 'landed' && !s.empty && s.on ? `. Its commits are on ${s.on}: \`git log ${s.on}\` in the floor's main checkout` : '')

/**
 * A reviewer's launch: in the crew of the worker it reviews, out of the hiring limits, and staying when that worker is
 * sent home before the verdict, so its review moves up to the author's lead. A resume or a fork is none of these.
 */
const launch = ({ kind, fields }: LaunchRequest): LaunchParts =>
  kind === 'spawn' && typeof fields?.of === 'string' ? { reportsTo: fields.of, stays: true, exempt: ['hiring'] } : {}

/**
 * What a reviewer's spawn takes as given, named and validated as `tower/spawn` names and validates a hire's: the
 * runtime, model, effort, callsign and `argv` command it starts under, and other extensions' spawn fields.
 */
type Launch = { runtime?: string; model?: string; effort?: string; callsign?: string; command?: string; x?: Record<string, Record<string, unknown>> }

/** The spawn's fields a review pins, each refused with why when given: what the reviewer is cut from and starts on. */
const PINNED = {
  cwd: "a reviewer starts in a worktree forked from its author's checkout, never in a directory named: leave `cwd` out",
  cut: "a reviewer's worktree is always forked from its author's checkout: leave `cut` out",
  prompt: "a reviewer starts on the reviews:review skill: leave `prompt` out, and put what it should know on the author's thread first (`tower x reviews note`)",
  project: "a reviewer works on its author's floor, found by callsign on every floor: leave `project` out",
} as const

type Pinned = Partial<Record<keyof typeof PINNED, unknown>>

type Hire = { project: string; of: string; by?: string; tell?: boolean; on?: string } & Launch & Omit<Pinned, 'project'>

/** Why a review can't take what it was given: a field it pins, or a spawn field of its own. */
const pinnedRefusal = (given: Pinned & Pick<Launch, 'x'>): ApiError | undefined => {
  const pinned = (Object.keys(PINNED) as (keyof typeof PINNED)[]).find((field) => given[field] !== undefined)
  if (pinned) return apiError('invalid', `${pinned}: ${PINNED[pinned]}`)
  if (given.x?.[CAP] !== undefined) return apiError('invalid', `x.${CAP}: a review sets x.${CAP}.of to its author itself: leave x.${CAP} out`)
  return undefined
}

type Spawned = { t: 'spawned'; id: string; cut: { name: string } }

/** A message's number as a worker types it, `14512` or `m14512`. */
const messageNumber = (typed: string) => Number(typed.replace(/^m/, ''))

/** What a message of a round was written as: posted or replied, with who it reached. */
type Written = { t: 'written'; n: number; reached: Reached[] }

/** A head as a verdict is given it: `<sha>`, or `<repo>:<sha>`, every SHA in full. */
const HEAD = /^(?:([^:\s]+):)?([0-9a-f]{40})$/

/** What a reviewer starts on: this extension's skill, on the callsign of the worker it reviews. With `tell`, it sends its notes to that worker when done. */
const reviewerSkill = (callsign: string, tell: boolean) => ({ name: `${CAP}:review`, args: `${callsign}${tell ? ' tell' : ''}` })

/** Whose anchors: the worker whose card's thread they are on, among whose changes they stand. */
type AnchorsQuery = { card: string }

/** `text`: the thread's file, none while nobody wrote on it. */

/**
 * Whether a worker writing on `checkout`'s review read it in its own fork: the checkout its fork was cut from, or, for
 * a reviewer hired `--on` another checkout, the one it writes on.
 */
const readsFork = (card: Card | undefined, checkout: string): card is Card & { worktree: { from: string } } =>
  card?.worktree?.from !== undefined && (card.worktree.from === checkout || threadCheckoutOf(card) === checkout)

const floorOf = (board: Board, project: string): Floor | undefined => board.floors.find((f) => f.id === project)

const start: Start = (ctx) => {
  /** Where each anchor of a card's round stands among its worker's changes against its default branch, by `<m>|<i>`. */
  const anchors = async (project: string, { card: id }: AnchorsQuery, c: CallCtx) => {
    const floor = floorOf(ctx.board(), project)
    const card = floor?.cards.find((c) => c.id === id)
    if (!floor || !card) return apiError('not_found', `${project} has no worker ${id} on the board`)
    const part = card.x?.[CAP] as CardPart | undefined
    if (!part) return apiError('not_found', `reviews is off on ${project}`)
    const round = await roundOf(c, floor, part.thread)
    if (isApiError(round)) return round
    const messages = round.current?.messages ?? []
    if (!messages.some((m) => m.refs?.some((r) => anchorOfRef(r)))) return { states: {} }
    const changes = (await ctx.read('tower/changes/<id>', { id })) as RepoChanges[]
    return { states: Object.fromEntries(messages.flatMap((m) => (m.refs ?? []).flatMap((r) => anchorOfRef(r) ?? []).map((a, i) => [`${m.n}|${i}`, anchorState(a, changes)]))) }
  }

  /** The worker a call is made as, on the board; `undefined` for a call no worker made. */
  const callerCard = ({ t, id }: Caller): Card | undefined => (t === 'worker' ? ctx.board().floors.flatMap((f) => f.cards).find((c) => c.id === id) : undefined)

  /** A worker by callsign: on `project` first, when one is given, then on every floor and among the cards the board leaves out. */
  const workerOf = (project: string | undefined, name: string, cards: Card[]): Card | undefined => {
    const onFloor = workerNamed((project === undefined ? undefined : floorOf(ctx.board(), project))?.cards.filter((c) => !c.continuedBy) ?? [], name)
    return onFloor?.onDuty ? onFloor : (workerNamed(cards.filter((c) => !c.continuedBy), name) ?? onFloor)
  }

  /**
   * Starts a reviewer of the worker called `of` in a fork of its checkout, on that worker's floor. `on` names another
   * checkout of that floor whose review the reviewer writes on: a successor's work under a pull request whose thread is
   * the checkout it came from.
   */
  const hireReviewer = async ({ project, of, by, tell, on, launch }: Pick<Hire, 'of' | 'by' | 'tell' | 'on'> & { project: string | undefined; launch: Launch }, call: CallCtx['call'], cards: Card[]): Promise<{ reply: Spawned; author: Card } | ApiError> => {
    const author = workerOf(project, of, cards)
    if (!author) return apiError('not_found', `No worker is called ${of.toUpperCase()}: \`tower agents --all\` lists who is on duty`)
    const floor = floorOf(ctx.board(), author.project)
    if (!floor?.x?.[CAP]) return apiError('refused', `reviews is off on ${author.project}`)
    const why = unreviewable(author, floor, ofCard(author))
    if (why) return apiError('refused', `${author.callsign}'s work can't be reviewed: ${why}${landedFix(author)}`)
    if (!floor.cards.some((c) => c.id === author.id)) return apiError('refused', `${author.callsign} is off the board, so a reviewer can't join its crew: resume it first (\`tower resume ${author.id}\`)`)
    const homes = floorHomes(floor).map((h) => h.checkout)
    if (on !== undefined && !homes.includes(on)) return apiError('not_found', `No checkout ${on} on ${author.project}: --on names one git knows there, its worktree's name like \`daniel-16\` or \`main\` (${homes.join(', ')})`)
    const reply = (await call('tower/spawn', {
      ...launch,
      project: author.project,
      cut: { from: author.checkout },
      skill: reviewerSkill(author.callsign, tell === true),
      x: { ...launch.x, [CAP]: { of: author.callsign, ...(tell && { tell: true }), ...(on !== undefined && on !== author.checkout && { on }) } },
      ...(by !== undefined && { by, hire: true }),
    })) as Spawned | ApiError
    return isApiError(reply) ? reply : { reply, author }
  }

  /**
   * What a hire says of the reviewers of `author` still on duty besides `hired`, each with the heads its last verdict on
   * its round read: one that read this work re-checks fix-ups when sent back, which a new hire doesn't. A checkout can
   * hold several pull requests, so which one read this work is the author's to tell by those heads.
   */
  const alsoReviewing = async (c: CallCtx, author: Card, hired: string): Promise<string> => {
    const others = (floorOf(ctx.board(), author.project)?.cards ?? []).filter((x) => x.onDuty && x.id !== hired && reviewerOf(x) === author.callsign)
    if (!others.length) return ''
    const named = []
    for (const other of others) {
      const got = await roundFor(c, author.project, threadCheckoutOf(other))
      const verdicts = isApiError(got) ? [] : (got.round.current?.messages ?? []).filter((m) => m.w === workerKeyOf(other)).flatMap((m) => fieldOf(m) ?? []).filter((f) => 'verdict' in f)
      const field = verdicts.at(-1)
      named.push(field && 'verdict' in field ? `${other.callsign} (${field.verdict} on ${field.heads.map((h) => h.sha.slice(0, 10)).join(', ') || 'every head'})` : `${other.callsign} (no verdict yet)`)
    }
    return ` On duty reviewing ${author.callsign}'s work already: ${named.join(', ')}. One that read this work re-checks commits made after its verdict when sent back, \`tower x reviews send <REVIEWER>\`; this hire reads it afresh.`
  }

  /**
   * A hire `--on` another checkout, written on that checkout's round as the hirer, addressed to nobody: the reviews field
   * that puts the worker reviewed on the round's author's side (`hiredOf`), read by every round read and landing.
   */
  const writeHire = async (c: CallCtx, author: Card, reviewerId: string, on: string | undefined): Promise<ApiError | undefined> => {
    if (on === undefined || on === author.checkout) return undefined
    const got = await roundFor(c, author.project, on)
    if (isApiError(got)) return got
    const reviewer = c.cards().find((x) => x.id === reviewerId)!
    const hired: Hired = { reviewer: workerKeyOf(reviewer), of: workerKeyOf(author), worktree: author.checkout }
    const text = `${reviewer.callsign} reviews ${author.callsign}'s work, done in worktree ${author.checkout}, on this round, so ${author.callsign} is on its author's side here.`
    const done = await writeRound(c, got.floor, got.round, callerCard(c.caller), { anchors: [], to: [], x: { [CAP]: { hired } }, text })
    return isApiError(done) ? done : undefined
  }

  /** Who writes, by worker key: the calling worker's, or the user's. */
  const writerOf = (card: Card | undefined) => (card ? workerKeyOf(card) : USER)

  /**
   * Who a message on a round goes to, as it is written: none from the author's side, whose answers reach each note's
   * writer as replies; from a reviewer hired without `tell`, whoever hired it (a worker, or the user), who passes the notes
   * on with `send`; from anyone else, the author's side on duty, else the round's author (`addressees`).
   */
  const audienceOf = (c: CallCtx, card: Card | undefined, writer: string, side: SideMember[], author: string | undefined): string[] => {
    if (side.some((s) => s.w === writer)) return []
    if (card && ofCard(card) && !(card.x?.[CAP] as CardPart | undefined)?.tell) {
      const hirer = card.hiredBy && c.card(card.hiredBy.session)
      return [hirer ? workerKeyOf(hirer) : USER]
    }
    return addressees(writer, side, author)
  }

  /**
   * A message on a checkout's round, written as the caller: a reply in its current round, to `re` or else to its root,
   * or the root of a new round, about the worker in the checkout (the writer when it is one, else the one on duty there),
   * whose card it names as its source. Addressed by `audienceOf`, or to `to` when given. A reply acknowledges what it
   * answers when that reached the writer (addressed to it, on the round's root `to` list, or a reply to its own message),
   * as `tower m reply` does. `anchors` are quoted from the author's copy by the author's worker key.
   */
  const writeRound = async (
    c: CallCtx,
    floor: Floor,
    round: Review,
    card: Card | undefined,
    note: { re?: number; anchors: Anchor[]; x?: Record<string, unknown>; refs?: { t: 'message'; m: number }[]; to?: string[]; also?: string[]; text: string },
  ): Promise<(Written & { root: number }) | ApiError> => {
    const writer = writerOf(card)
    const current = round.current
    if (!current && note.re !== undefined) return apiError('not_found', `Checkout ${round.checkout} has no review round yet, so m${note.re} is none of its notes: leave --re out to open one`)
    const side = current?.side ?? sideOf(c.cardsSince(round.start ?? 0), floor.id, round.checkout, [], () => undefined)
    const author = current ? current.author : (side.find((s) => s.w === writer) ?? side.find((s) => s.onDuty) ?? side[0])?.w
    if (note.anchors.length && author === undefined) return apiError('refused', `Nobody worked in checkout ${round.checkout}, so there is no author's copy to quote: leave --at out`)
    const refs = [
      ...note.anchors.map((a) => ({ t: 'subject' as const, id: linesKey(author!, a), ...(a.quote && { quote: a.quote.lines.join('\n') }) })),
      ...(note.refs ?? []),
    ]
    const to = [...new Set([...(note.to ?? audienceOf(c, card, writer, side, author)), ...(note.also ?? [])])].filter((w) => w !== writer)
    const carried = { text: note.text, ...(to.length && { to }), ...(note.x && { x: note.x }) }
    if (current) {
      const re = note.re ?? current.root
      if (!current.messages.some((m) => m.n === re)) return apiError('not_found', `m${re} is no message of the current review round of checkout ${round.checkout}, m${current.root}: \`tower x reviews thread ${round.checkout}\` lists its messages`)
      const answered = current.messages.find((m) => m.n === re)!
      const root = current.messages.find((m) => m.n === current.root)
      const parent = answered.re === undefined ? undefined : current.messages.find((m) => m.n === answered.re)
      const reachedWriter = answered.w !== writer && ((answered.to ?? []).includes(writer) || (answered.n !== current.root && (root?.to ?? []).includes(writer)) || parent?.w === writer)
      const reply = (await c.call('messaging/reply', { re, ...carried, ...(refs.length && { refs }), ...(reachedWriter && { ack: [re] }) })) as Written | ApiError
      return isApiError(reply) ? reply : { ...reply, root: current.root }
    }
    const sources = [...(author === undefined ? [] : [{ t: 'subject' as const, id: `card:${author}` }]), ...oldThread(floor.id, round), ...refs]
    const post = (await c.call('messaging/post', { home: round.home, ...carried, ...(sources.length && { refs: sources }) })) as Written | ApiError
    return isApiError(post) ? post : { ...post, root: post.n }
  }

  /**
   * The thread file a checkout's first round continues, as a source of its root: a review written before rounds stays
   * a kept file, read from the round that picks it up.
   */
  const oldThread = (project: string, round: Review) => (round.file ? [{ t: 'subject' as const, id: `item.${REVIEWS}:${project}/${threadId(round.checkout)}` }] : [])

  /**
   * The lead of the worker a reviewer hired with `tell` reviews, which its verdict also reaches: its notes go to the
   * author alone, so the lead learns the review is in even if the author stalls. None for any other writer: a hirer
   * forwarding notes with `send` copies the lead itself.
   */
  const tellLead = (c: CallCtx, card: Card | undefined): string[] => {
    if (!card || !ofCard(card) || !(card.x?.[CAP] as CardPart | undefined)?.tell || !card.reportsTo) return []
    const lead = c.card(card.reportsTo)?.reportsTo
    const leadCard = lead === undefined ? undefined : c.card(lead)
    return leadCard ? [workerKeyOf(leadCard)] : []
  }

  /** What a write on a round says: its message, the round, and who it reached. */
  const roundSaid = (what: string, checkout: string, done: Written & { root: number }) =>
    `${what} m${done.n} in the review round m${done.root} of checkout ${checkout}${done.reached.length ? `, reaching ${done.reached.map((r) => r.name).join(', ')}` : ''}.${reachedLine(done.reached)}`

  /** The commits a verdict names, each `<sha>` or `<repo>:<sha>`, by the floor's repo whose git holds it. */
  const headsOf = async (c: CallCtx, floor: Floor, typed: string[]): Promise<Head[] | ApiError> => {
    const dirs = checkoutDirs(floor, MAIN_CHECKOUT)
    const heads: Head[] = []
    for (const word of typed) {
      const [, repo, sha] = HEAD.exec(word) ?? []
      if (sha === undefined) return apiError('invalid', `"${word}" names no commit: give each head as its full SHA, or <repo>:<full SHA>`)
      const holds: string[] = []
      for (const dir of dirs.filter((d) => repo === undefined || repoName(d) === repo)) {
        if ((await c.run(['git', 'cat-file', '-e', `${sha}^{commit}`], { cwd: dir })).exit === 0) holds.push(repoName(dir))
      }
      if (holds.length !== 1)
        return apiError(holds.length ? 'invalid' : 'not_found', holds.length ? `${sha} is in ${holds.join(' and ')}: name it as <repo>:${sha}` : `No repo of ${floor.id}${repo ? ` named ${repo}` : ''} holds ${sha}: its repos are ${dirs.map(repoName).join(', ')}`)
      if (heads.some((h) => h.repo === holds[0])) return apiError('invalid', `A verdict names one head per repo: ${holds[0]} is named twice`)
      heads.push({ repo: holds[0], sha })
    }
    return heads
  }

  /** The commit each repo of a checkout is at now, the head a finding written on it is against. */
  const checkoutHeads = async (c: CallCtx, floor: Floor, checkout: string): Promise<(Head & { dir: string })[]> => {
    const heads: (Head & { dir: string })[] = []
    for (const dir of checkoutDirs(floor, checkout)) {
      const at = await c.run(['git', 'rev-parse', '--verify', '-q', 'HEAD^{commit}'], { cwd: dir }).catch(() => undefined)
      if (at?.exit === 0) heads.push({ repo: repoName(dir), sha: at.stdout.trim(), dir })
    }
    return heads
  }

  /**
   * The commits a finding on a checkout was written against, per repo: what the writer read. A reviewer working in a
   * fork of the checkout read what its fork started from, the commit its cut recorded (`branch.<branch>.towerFork`),
   * whatever it commits there since; when that is the fork's `Snapshot of …` commit, which only adds the author's
   * uncommitted work, the commit under it. Anyone else read the checkout as it is now.
   */
  const readHeads = async (c: CallCtx, floor: Floor, checkout: string, card: Card | undefined): Promise<Head[] | ApiError> => {
    if (!readsFork(card, checkout)) return (await checkoutHeads(c, floor, checkout)).map(({ repo, sha }) => ({ repo, sha }))
    const heads: Head[] = []
    for (const dir of checkoutDirs(floor, card.checkout)) {
      const key = `branch.${floor.branchPrefix}${card.checkout}.towerFork`
      const start = (await c.run(['git', 'config', '--get', key], { cwd: dir })).stdout.trim()
      if (!start) return apiError('refused', `Your fork records no start in ${repoName(dir)} (\`git config ${key}\` is unset), so a finding can't name the commit you read. Write it without --finding`)
      const tip = (await c.run(['git', 'log', '-1', '--format=%s%n%P', start], { cwd: dir })).stdout.trim().split('\n')
      heads.push({ repo: repoName(dir), sha: tip[0] === `Snapshot of ${card.worktree.from} for ${card.checkout}` && tip[1] ? tip[1] : start })
    }
    return heads
  }

  /**
   * A reviewer's verdict on its author's checkout settles the crew edge its hire gave it: it stayed to finish the review
   * when its author went home, and reports to its lead from now on.
   */
  const settleReviewer = async (card: Card, checkout: string, call: CallCtx['call']): Promise<ApiError | undefined> => {
    if (!card.crew?.stays || !ofCard(card) || checkout !== defaultThread(card) || !card.reportsTo) return undefined
    const settled = await call('tower/crew/move', { id: card.id, to: card.reportsTo, by: card.id })
    return isApiError(settled) ? settled : undefined
  }

  /**
   * Marks messages of a checkout's current round `resolved`, as the caller: each must be one of the round's. With
   * words, they are written first as a reply to the first, and each mark points at that reply.
   */
  const resolveOnRound = async (c: CallCtx, round: RoundRead, typed: string[], body: string | undefined) => {
    const current = round.current!
    const ms = typed.map(messageNumber)
    const stray = ms.find((m) => !current.messages.some((x) => x.n === m))
    if (stray !== undefined) return apiError('not_found', `m${stray} is no message of the current review round of checkout ${round.checkout}, m${current.root}: \`tower x reviews thread ${round.checkout}\` lists its messages`)
    let answer: number | undefined
    if (body?.trim()) {
      const said = (await c.call('messaging/reply', { re: ms[0], text: body.trim() })) as Written | ApiError
      if (isApiError(said)) return said
      answer = said.n
    }
    for (const m of ms) {
      const labelled = await c.call('messaging/label', { m, word: RESOLVED, ...(answer !== undefined && { ref: { t: 'message', m: answer } }) })
      if (isApiError(labelled)) return labelled
    }
    return { t: 'written', n: answer ?? ms.at(-1)!, root: current.root, reached: [], said: `Marked ${ms.map((m) => `m${m}`).join(', ')} resolved in the review round m${current.root} of checkout ${round.checkout}${answer === undefined ? '' : `, with m${answer} saying why`}.` }
  }

  /**
   * How the checkout's current round stands for landing each repo's head, as a view judges it (`glanceProblems`): no
   * repos when it has no round, and none for a worktree's repo holding no commit of its own, which has nothing to land.
   */
  const landingOf = async (c: CallCtx, floor: Floor, round: Review) => {
    const current = round.current
    if (!current) return { checkout: round.checkout, repos: [] }
    const side = current.side.map((s) => s.w)
    const heads = await checkoutHeads(c, floor, round.checkout)
    const named = current.messages.flatMap((m) => fieldOf(m)?.heads ?? [])
    const repos = []
    const trees = floor.worktrees.find((w) => w.name === round.checkout)?.repos ?? []
    const idle = new Set(trees.filter((r) => 'own' in r && r.own === 0).map((r) => r.path))
    const baseOf = (dir: string) => trees.flatMap((r) => (r.path === dir && 'base' in r && typeof r.base === 'string' ? [r.base] : []))[0]
    for (const { dir, ...head } of heads.filter((h) => !idle.has(h.dir))) {
      const present = new Map<string, boolean>()
      const behind = new Map<string, boolean>()
      const base = baseOf(dir)
      for (const { sha } of named.filter((h) => h.repo === head.repo && h.sha !== head.sha)) {
        if (present.has(sha)) continue
        present.set(sha, (await c.run(['git', 'cat-file', '-e', `${sha}^{commit}`], { cwd: dir })).exit === 0)
        behind.set(sha, present.get(sha)! && (await c.run(['git', 'merge-base', '--is-ancestor', sha, head.sha], { cwd: dir })).exit === 0 && base !== undefined && (await plainSince(c, dir, base, sha)) && (await plainSince(c, dir, sha, head.sha)))
      }
      const git = { present: (sha: string) => sha === head.sha || present.get(sha) === true, behind: (sha: string) => behind.get(sha) === true }
      repos.push({ repo: head.repo, head: head.sha, problems: glanceProblems({ root: current.root, messages: current.messages }, side, head, git) })
    }
    return { checkout: round.checkout, root: current.root, repos }
  }

  /**
   * Whether every commit from `from` to `to` is a plain one, neither a merge nor empty: a series a landing can compare
   * patch by patch. The landing read asks it of the held commit's series from the worktree's base and of the commits on
   * top of it, so it calls new work only what a landing would.
   */
  const plainSince = async (c: CallCtx, dir: string, from: string, to: string): Promise<boolean> => {
    const count = async (...args: string[]) => Number((await c.run(['git', 'rev-list', '--count', ...args], { cwd: dir })).stdout.trim())
    return (await count(`${from}..${to}`)) === (await count('--no-merges', `${from}..${to}`, '--', '.'))
  }

  /** A checkout's round as a worker reads it. */
  const roundWords = (round: Review, floor: Floor) => ({ said: [roundText(round), anchorLine(floor, round.checkout)].join('\n') })

  /** The checkout a call names, or the caller's own thread: a reviewer's is its author's. */
  const checkoutFor = (named: string | undefined, card: Card | undefined): string | ApiError =>
    named ?? (card ? defaultThread(card) : apiError('invalid', 'The user names the checkout: --on <checkout>'))

  /** The checkout's review as it stands, read for a verb that writes on it or a read that shows it. */
  const roundFor = async (c: CallCtx, project: string, checkout: string): Promise<{ floor: Floor; round: Review } | ApiError> => {
    const floor = floorOf(ctx.board(), project)
    if (!floor) return apiError('not_found', `No floor ${project}`)
    const round = await roundOf(c, floor, checkout)
    if (isApiError(round)) return round
    return { floor, round: { ...round, file: ctx.collections.list(project, REVIEWS).some((i) => i.id === threadId(checkout)) } }
  }

  return {
    views: { thread: (keys: string[]) => Object.fromEntries(keys.map((key) => [key, { name: reviewHomeName(key) }])) },
    folds: {
      card: (card: Card, ctx: FoldCtx): Part => {
        const { board, own } = ctx
        const of = ofCard(card, own.facts)
        const floor = floorOf(board, card.project)!
        let review
        if (of) {
          const on = own.facts?.findLast((f) => f.name === 'on')?.value
          const thread = typeof on === 'string' ? on : (card.worktree?.from ?? authorOf(card, of, ctx)?.checkout)
          if (thread === undefined) return { lines: [missingAuthor(of)] }
          review = { of, thread, tell: own.facts?.some((f) => f.name === 'tell' && f.value === true) === true }
        }
        const thread = review?.thread ?? card.checkout
        const x = cardPart(card, floor, review, board.pending?.[workerKeyOf(card)]?.[reviewHome(card.project, thread)] ?? 0)
        return {
          x,
          actions: unreviewable(card, floor, of) ? [] : [{ verb: `${CAP}/hire`, call: { project: card.project, of: card.callsign } }],
          ...(of && { badges: [{ label: `reviews ${of}`, tone: 'quiet', hint: `reviews the work of ${of}, on its review thread` }] }),
        }
      },
      floor: (floor: Floor): Part => ({ x: { homes: floorHomes(floor) } satisfies FloorPart }),
    },
    launch,
    board: (prev: Board, next: Board): TriggerCall[] => movedReviewers(prev, next).map(movedMail),
    verbs: {
      hire: async ({ project, of, by, tell, on, cwd, cut, prompt, ...launch }: Hire, c: CallCtx) => {
        const refused = pinnedRefusal({ cwd, cut, prompt, x: launch.x })
        if (refused) return refused
        const hired = await hireReviewer({ project, of, by, tell, on, launch }, c.call, c.cards())
        if (isApiError(hired)) return hired
        return (await writeHire(c, hired.author, hired.reply.id, on)) ?? hired.reply
      },
      review: async ({ of, tell, on, cwd, cut, prompt, project, ...launch }: Pick<Hire, 'of' | 'tell' | 'on'> & Launch & Pinned, c: CallCtx) => {
        const { call, caller, cards } = c
        const refused = pinnedRefusal({ cwd, cut, prompt, project, x: launch.x })
        if (refused) return refused
        const hired = await hireReviewer({ project: callerCard(caller)?.project, of, tell, on, by: caller.t === 'worker' ? caller.id : undefined, launch }, call, cards())
        if (isApiError(hired)) return hired
        const { reply, author } = hired
        const unwritten = await writeHire(c, author, reply.id, on)
        if (unwritten) return unwritten
        const reviewer = cards().find((x) => x.id === reply.id)!
        const elsewhere = on !== undefined && on !== author.checkout ? ` It writes on checkout ${on}'s review.` : ''
        return { ...reply, said: `${reviewer.callsign} reviews ${author.callsign}'s work in worktree ${reply.cut.name}, a fork of checkout ${author.checkout}.${elsewhere} ${tell ? `It mails its notes to ${author.callsign} when done.` : 'Its notes wait on the thread for the user.'}${await alsoReviewing(c, author, reply.id)}` }
      },
      append: async (input: AppendInput, c: CallCtx) => {
        if (!input.body.trim()) return apiError('invalid', 'A note on a review round needs words')
        const got = await roundFor(c, input.project, input.checkout)
        if (isApiError(got)) return got
        const done = await writeRound(c, got.floor, got.round, callerCard(c.caller), { anchors: input.anchors, ...(input.re !== undefined && { re: input.re }), text: input.body.trim() })
        return isApiError(done) ? done : { t: 'appended' as const, id: got.round.home, n: done.n, modifiedAt: Date.now() }
      },
      note: async ({ project, on, re: typed, at = [], finding, body = '' }: NoteInput, c: CallCtx) => {
        const card = callerCard(c.caller)
        if (!card && c.caller.t !== 'user') return apiError('refused', 'A note is signed by the worker or the user that writes it: this call comes from neither')
        if (!body.trim()) return apiError('invalid', 'A note needs its body on stdin or as --body "Your note"')
        const checkout = checkoutFor(on, card)
        if (isApiError(checkout)) return checkout
        const got = await roundFor(c, project, checkout)
        if (isApiError(got)) return got
        const anchors: Anchor[] = []
        for (const text of at) {
          const anchor = parseAnchor(text)
          if (!anchor) return apiError('invalid', `"${text}" is no anchor. ${anchorLine(got.floor, checkout)}`)
          const quoted = quotedAnchor(got.floor, readsFork(card, checkout) ? card.checkout : checkout, anchor)
          if (isApiError(quoted)) return quoted
          anchors.push(quoted)
        }
        const read = finding && (await readHeads(c, got.floor, checkout, card))
        if (read && isApiError(read)) return read
        const x = finding && read && { [CAP]: { finding, heads: read } }
        const done = await writeRound(c, got.floor, got.round, card, { re: typed === undefined ? undefined : messageNumber(typed), anchors, ...(x && { x }), text: body.trim() })
        if (isApiError(done)) return done
        return { t: 'written', n: done.n, root: done.root, reached: done.reached, said: roundSaid(finding ? `Noted a ${finding} as` : 'Noted as', checkout, done) }
      },
      verdict: async ({ project, on, re: typed, verdict, heads: typedHeads = [], body = '' }: VerdictInput, c: CallCtx) => {
        const card = callerCard(c.caller)
        if (!card && c.caller.t !== 'user') return apiError('refused', 'A verdict is signed by the worker or the user that gives it: this call comes from neither')
        const checkout = checkoutFor(on, card)
        if (isApiError(checkout)) return checkout
        const floor = floorOf(ctx.board(), project)!
        const named = await headsOf(c, floor, typedHeads)
        if (isApiError(named)) return named
        // The user's hold names what it held, so new commits leave it behind and a re-ship of the same head doesn't lift it.
        const heads = !card && verdict !== 'ship' && !named.length ? await checkoutHeads(c, floor, checkout).then((hs) => hs.map(({ repo, sha }) => ({ repo, sha }))) : named
        if (verdict === 'ship' && !heads.length) return apiError('invalid', `A ship names every commit it read, one per repo: \`tower x reviews verdict ship <full SHA> …\` (\`git rev-parse HEAD\` in each repo of the work)`)
        const got = await roundFor(c, project, checkout)
        if (isApiError(got)) return got
        const { round } = got
        const text = [verdictLine({ verdict, heads }), ...(body.trim() ? ['', body.trim()] : [])].join('\n')
        const done = await writeRound(c, floor, round, card, { re: typed === undefined ? undefined : messageNumber(typed), anchors: [], x: { [CAP]: { verdict, heads } }, also: tellLead(c, card), text })
        if (isApiError(done)) return done
        const said = roundSaid(`Gave ${verdict} as`, checkout, done)
        const settled = card && (await settleReviewer(card, checkout, c.call))
        if (settled && isApiError(settled)) return { ...settled, message: `${said} But your verdict didn't settle your crew edge: ${settled.message}` }
        return { t: 'written', n: done.n, root: done.root, reached: done.reached, said }
      },
      send: async ({ to, on, cc = [] }: SendInput, c: CallCtx) => {
        const sender = callerCard(c.caller)
        if (!sender && c.caller.t !== 'user') return apiError('refused', 'A send is signed by the worker or the user that sends it: this call comes from neither')
        const target = workerOf(sender?.project, to, c.cards())
        if (!target) return apiError('not_found', `No worker is called ${to.toUpperCase()}: \`tower agents --all\` lists who is on duty`)
        const floor = floorOf(ctx.board(), target.project)
        if (!floor?.x?.[CAP]) return apiError('refused', `reviews is off on ${target.project}`)
        const recipient = floor.cards.find((x) => x.id === target.id)
        const checkout = on ?? (recipient ? defaultThread(recipient) : apiError('not_found', `${target.callsign} is off the board: name the checkout with --on <checkout>`))
        if (isApiError(checkout)) return checkout
        const got = await roundFor(c, target.project, checkout)
        if (isApiError(got)) return got
        const { round } = got
        if (!round.current) return apiError('not_found', `Checkout ${checkout} has no review round to send`)
        const key = workerKeyOf(target)
        const notes = round.current.messages.filter((m) => m.w !== key && !(m.to ?? []).includes(key))
        if (!notes.length) return apiError('not_found', `Every note of checkout ${checkout}'s review round m${round.current.root} reached ${target.callsign} already`)
        const signer = sender?.callsign ?? THE_USER
        const lead = target.reportsTo === undefined ? undefined : c.cards().find((x) => x.id === target.reportsTo)
        const verdictIn = notes.some((m) => m.w === writerOf(sender) && 'verdict' in (fieldOf(m) ?? {}))
        const copied = cc.map((name) => workerOf(target.project, name, c.cards())).filter((x): x is Card => x !== undefined).map(workerKeyOf)
        if (lead && lead.callsign !== signer && verdictIn) {
          const { side, author } = round.current
          const w = workerKeyOf(lead)
          if (!side.some((s) => s.w === w) || addressees(writerOf(sender), side, author).includes(w)) copied.push(w)
        }
        const listed = notes.map((m) => `m${m.n}`).join(', ')
        const text = ofCard(target)
          ? `${signer} sends you back to checkout ${checkout}, pointing to ${listed}. Read them with \`tower x reviews thread ${checkout}\`, re-check the commits since your verdict, and give a verdict on the new head as a reply to this mail, so it reaches ${signer}: \`tower x reviews verdict <ship|fix first|rethink> <full SHA> --on ${checkout} --re m<this mail's number>\`.`
          : `Review notes from ${signer} on checkout ${checkout}: ${listed}. Read them with \`tower x reviews thread ${checkout}\`, act on them, and answer each with \`tower x reviews note --on ${checkout} --re m<n>\`.${lead ? ` Once you have answered them, report to ${lead.callsign}, your lead: what changed and whether the work is ready.` : ''}`
        const re = (notes.findLast((m) => m.w === writerOf(sender)) ?? notes.at(-1)!).n
        const done = await writeRound(c, floor, round, sender, { re, anchors: [], refs: notes.map((m) => ({ t: 'message', m: m.n })), to: [key, ...copied], text })
        if (isApiError(done)) return done
        return { n: done.n, reached: done.reached, said: roundSaid(`Sent ${target.callsign} ${notes.map((m) => `m${m.n}`).join(', ')} with`, checkout, done) }
      },
      resolve: async ({ project, checkout: named, on, resolves, notes, body }: ResolveInput, c: CallCtx) => {
        const typed = resolves ?? notes?.map(String)
        if (!typed) return apiError('invalid', 'resolve names the messages it resolves: tower x reviews resolve m14512 m14515')
        const checkout = checkoutFor(named ?? on, callerCard(c.caller))
        if (isApiError(checkout)) return checkout
        const got = await roundFor(c, project, checkout)
        if (isApiError(got)) return got
        if (!got.round.current) return apiError('not_found', `Checkout ${checkout} has no review round on ${project}`)
        return resolveOnRound(c, got.round, typed, body)
      },
    },
    answers: {
      'tower/discard.record': async ({ project, name, tips }: { project: string; name: string; tips: CheckoutTip[] }, c: CallCtx) => {
        const got = await roundFor(c, project, name)
        if (isApiError(got)) return { ...got, message: `the discard of "${name}" wasn't noted on its review: ${got.message}` }
        const done = await writeRound(c, got.floor, got.round, callerCard(c.caller), { anchors: [], x: { [CAP]: { discarded: true } }, text: discardNote(name, tips) })
        if (isApiError(done)) return { ...done, message: `the discard of "${name}" wasn't noted on its review round: ${done.message}` }
        return { note: `noted as m${done.n} in the review round m${done.root}` }
      },
    },
    reads: {
      'thread/<project>': async ({ params, query }: { params: Record<string, string>; query: { checkout?: string } }, c: CallCtx) => {
        const checkout = checkoutFor(query.checkout, callerCard(c.caller))
        if (isApiError(checkout)) return checkout
        const got = await roundFor(c, params.project, checkout)
        return isApiError(got) ? got : roundWords(got.round, got.floor)
      },
      fields: ({ query }: { query: { ids: string } }, c: CallCtx) => fieldsOf(c, query.ids),
      'anchors/<project>': ({ params, query }: { params: Record<string, string>; query: AnchorsQuery }, c: CallCtx) => anchors(params.project, query, c),
      'landing/<project>': async ({ params, query }: { params: Record<string, string>; query: { checkout?: string } }, c: CallCtx) => {
        const checkout = checkoutFor(query.checkout, callerCard(c.caller))
        if (isApiError(checkout)) return checkout
        const got = await roundFor(c, params.project, checkout)
        return isApiError(got) ? got : landingOf(c, got.floor, got.round)
      },
      'round/<project>': async ({ params, query }: { params: Record<string, string>; query: { checkout?: string } }, c: CallCtx) => {
        const checkout = checkoutFor(query.checkout, callerCard(c.caller))
        if (isApiError(checkout)) return checkout
        const got = await roundFor(c, params.project, checkout)
        return isApiError(got) ? got : got.round
      },
    },
  }
}

export default start
