import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { DiffFile, RepoChanges } from '../src/shared/repo-changes.ts'
import { anchorState, type Anchor } from '../extensions/reviews/client/reviews.ts'
import { countedVerdicts, hiredOf, ignoredOf, isDiscardNote, supersededBy, verdictApplies, currentRound, DISCARD_ANSWER, opensRound, glanceProblems, glanceProblemText, landingProblems as roundProblems, landingProblemText as roundProblemText, NOTE_VERB, RESOLVED, VERDICT_VERB, type Finding, type Head, type Judge, type Round, type RoundMessage } from '../extensions/reviews/client/rounds.ts'
import type { Verdict } from '../extensions/reviews/client/reviews.ts'

const file = (path: string, lines: string[]): DiffFile => ({
  path,
  change: 'modified',
  binary: false,
  added: lines.filter((l) => l[0] === '+').length,
  removed: lines.filter((l) => l[0] === '-').length,
  hash: path,
  hunks: [{ old: 1, new: 1, heading: '', lines }],
})

const repos: RepoChanges[] = [
  { dir: '/w/lab', against: 'origin/main', since: 'a', commits: [], shows: 'all', more: 0, files: [file('README.md', [' # lab', ' ', '-Run it with `npm start`.', '+Run it with ``npm run dev``, or:', '+```sh'])] },
  { dir: '/w/lab-api/.worktrees/odin-42', against: 'origin/main', since: 'b', commits: [], shows: 'all', more: 0, files: [file('config.ts', ['+export const port = 4000', '+export const host = process.env.HOST'])] },
]

test('anchors in the diff: the quoted lines as they were, changed since, or gone from it', () => {
  const readme: Anchor = { repo: 'lab', path: 'README.md', from: 3, to: 4, quote: { lang: 'diff', lines: ['-Run it with `npm start`.', '+Run it with ``npm run dev``, or:', '+```sh'] } }
  const host: Anchor = { repo: 'lab-api', path: 'config.ts', from: 2, to: 2, quote: { lang: 'ts', lines: ['export const host = "127.0.0.1"'] } }
  const ticket: Anchor = { repo: 'lab-api', path: 'src/routes/ticket.ts', from: 31, to: 34, quote: { lang: 'ts', lines: ['  for (const file of untracked.slice(0, 300)) {'] } }
  assert.equal(anchorState(readme, repos), 'same')
  assert.equal(anchorState(host, repos), 'changed')
  assert.equal(anchorState(ticket, repos), 'gone')
  const port: Anchor = { repo: 'lab-api', path: 'config.ts', from: 1, to: 1, quote: { lang: 'ts', lines: ['export const port = 4000'] } }
  assert.equal(anchorState(port, repos), 'same')
  const { quote: _, ...unquoted } = port
  assert.equal(anchorState(unquoted, repos), 'same')
  assert.equal(anchorState({ ...unquoted, path: 'server.ts' }, repos), 'gone')
})

const R = 'r-session'
const SHA = (c: string) => c.repeat(40)
const HEAD = { repo: 'lab', sha: SHA('a') }
const EARLIER = SHA('e')

/** A round's messages built in order, numbered from 1, each a minute after the last. */
const roundOf = (...made: Partial<RoundMessage>[]): Round => ({
  root: 1,
  messages: made.map((m, i) => ({ n: i + 1, w: R, at: new Date(Date.UTC(2026, 11, 31, 10, i)).toISOString(), text: `m${i + 1}`, ...m, author: m.author ?? { w: m.w ?? R, name: (m.w ?? R).toUpperCase() } })),
})
/** A block the tower checked, written by reviews' code at `at`. */
const checked = (at: string) => ({ as: { cap: 'reviews', at }, blocks: { reviews: { t: 'checked' as const } } })
const verdict = (verdict: Verdict, heads: Head[], more: Partial<RoundMessage> = {}): Partial<RoundMessage> => ({ x: { reviews: { verdict, heads } }, via: [VERDICT_VERB], ...checked('verbs.verdict'), ...more })
const finding = (finding: Finding, heads: Head[], more: Partial<RoundMessage> = {}): Partial<RoundMessage> => ({ x: { reviews: { finding, heads } }, via: [NOTE_VERB], ...checked('verbs.note'), ...more })
/** The same message written before the tower checked blocks: its block `unchecked`, trusted by its `via`. */
const before = (m: Partial<RoundMessage>): Partial<RoundMessage> => ({ ...m, as: undefined, blocks: { reviews: { t: 'unchecked' } } })
const resolved = (w: string, minute: number) => ({ labels: [{ word: RESOLVED, by: { w, name: w.toUpperCase() }, at: new Date(Date.UTC(2026, 11, 31, 11, minute)).toISOString() }] })
/** git as the landing sees it: every head named carries to `HEAD` unless `changed` names it, and holds its patches. */
const judge = (changed: string[] = []): Judge => ({ carries: (sha) => (sha === HEAD.sha || !changed.includes(sha) ? 'same' : 'changed'), holds: (sha) => (changed.includes(sha) ? 'other' : 'holds'), within: (sha) => (changed.includes(sha) ? 'beyond' : 'within') })
const ruled = (round: Round, side = ['a'], head = HEAD, git = judge()) => roundProblems(round, side, head, git).map((p) => p.t)

test('review round: a hold and an unanswered finding refuse, an answer and a later ship land (S-01)', () => {
  const held = roundOf({ text: 'Root.' }, finding('bug', [{ repo: 'lab', sha: EARLIER }], { re: 1 }), verdict('fix first', [{ repo: 'lab', sha: EARLIER }], { re: 1 }))
  assert.deepEqual(ruled(held, ['a'], HEAD, judge([EARLIER])), ['no-ship'], 'a finding on an earlier head whose patches the head no longer holds holds nothing')
  assert.deepEqual(ruled(held), ['held', 'unanswered'])
  const answered = roundOf(...held.messages, { w: 'a', re: 2, text: 'Fixed in the head.' }, verdict('ship', [HEAD]))
  assert.deepEqual(ruled(answered), [])
  assert.match(roundProblemText(roundProblems(held, ['a'], HEAD, judge())[1]), /^m2 bug by R-SESSION has no answer from the author's side: `tower x reviews note --re m2`/)
})

test("review round: the author's side never ships its own work, whoever on it writes the verdict (S-04, S-09)", () => {
  const own = roundOf({ text: 'Root.' }, verdict('ship', [HEAD], { w: 's' }))
  assert.deepEqual(ruled(own, ['a', 's']), ['no-ship'], "a successor's ship doesn't count")
  assert.deepEqual(ruled(roundOf(...own.messages, verdict('ship', [HEAD])), ['a', 's']), [])
  const two = roundOf(verdict('ship', [HEAD]), verdict('rethink', [HEAD], { w: 'b' }))
  assert.deepEqual(ruled(two), ['held'], 'the latest verdict from outside the side wins')
  const again = roundOf(...two.messages, verdict('ship', [HEAD]), verdict('ship', [HEAD], { w: 'a' }), verdict('fix first', [HEAD], { w: 'a' }))
  assert.deepEqual(ruled(again), [], "the author's verdicts never count")
})

test('review round: a verdict names a head per repo, and each repo lands on its own (S-05)', () => {
  const api = { repo: 'lab-api', sha: SHA('b') }
  const both = roundOf(verdict('ship', [HEAD, api]))
  assert.deepEqual([ruled(both), ruled(both, ['a'], api)], [[], []])
  const moved = { repo: 'lab-api', sha: SHA('c') }
  const refused = roundProblems(both, ['a'], moved, judge([api.sha]))
  assert.deepEqual(refused.map((p) => p.t), ['no-ship'])
  assert.doesNotMatch(roundProblemText(refused[0]), /fetch/, 'nothing asks to fetch another repo')
  assert.deepEqual(ruled(roundOf(verdict('ship', [{ repo: 'lab', sha: SHA('d') }])), ['a'], api), ['no-ship'], "a ship of one repo says nothing of another's head")
})

test("review round: only a mark from outside the author's side withdraws a hold, and nothing but a later verdict withdraws a ship (S-06, S-07)", () => {
  const hold = (marks: object = {}) => roundOf({ text: 'Root.' }, verdict('fix first', [HEAD], marks))
  assert.deepEqual(ruled(hold(resolved('a', 1))), ['held'], "the author can't clear a reviewer's hold")
  assert.deepEqual(ruled(hold(resolved('user', 1))), ['no-ship'], 'a resolution never stands in for a ship')
  assert.deepEqual(ruled(hold()), ['held'], 'taking the mark off brings the hold back')
  const shipped = roundOf(verdict('ship', [HEAD], resolved('user', 1)))
  assert.deepEqual(ruled(shipped), [], '`resolved` on a ship changes nothing')
  const second = roundOf(...shipped.messages, verdict('fix first', [HEAD]))
  assert.deepEqual(ruled(second), ['held'])
  assert.deepEqual(ruled(roundOf(...shipped.messages, verdict('fix first', [HEAD], resolved('user', 2)))), [], 'once the hold is withdrawn the earlier ship is the latest again')
})

test("review round: the user's verdict holds, the user's ship never counts, and a field no reviews verb wrote counts for nothing (S-08, S-16)", () => {
  const shipped = roundOf(verdict('ship', [HEAD]), verdict('fix first', [], { w: 'user' }))
  assert.deepEqual(ruled(shipped), ['held'], "a hold naming no head holds every head")
  assert.deepEqual(ruled(roundOf(...shipped.messages, verdict('ship', [HEAD], { w: 'user' }))), ['held'])
  assert.deepEqual(ruled(roundOf(...shipped.messages, verdict('ship', [HEAD]))), ['held'], "a user's hold naming no head, which only older rounds hold, fails closed: only the user lifts it")
  assert.deepEqual(ruled(roundOf(before(verdict('ship', [HEAD], { via: ['messaging/post'] })))), ['no-ship'], 'a ship posted by hand before the tower checked blocks')
  assert.deepEqual(ruled(roundOf(verdict('ship', [HEAD], { w: 'x:pulse' }))), ['no-ship'], "an extension's ship")
  assert.deepEqual(ruled(roundOf(verdict('ship', [HEAD]), before(finding('bug', [HEAD], { via: [VERDICT_VERB] })))), [], 'a finding the verdict verb wrote is none')
})

test("review round: a block counts where the tower checked reviews' code wrote it, by its via only from before the check, and an ignored one counts for nothing", () => {
  assert.deepEqual(ruled(roundOf(before(verdict('ship', [HEAD])))), [], 'a ship from before the check, its verb named by its via')
  assert.deepEqual(ruled(roundOf(verdict('ship', [HEAD], { via: undefined }))), [], 'a checked ship counts by its place, whatever its via')
  assert.deepEqual(ruled(roundOf(verdict('ship', [HEAD], checked('verbs.note')))), ['no-ship'], 'a verdict written from the note verb is none')
  assert.deepEqual(ruled(roundOf(verdict('ship', [HEAD]), finding('bug', [HEAD], checked('verbs.verdict')))), [], 'a finding written from the verdict verb is none')
  for (const why of ['elsewhere', 'not-running', 'undeclared', 'off-shape'] as const) {
    const ignored = { blocks: { reviews: { t: 'ignored' as const, why } } }
    assert.deepEqual(ruled(roundOf(verdict('ship', [HEAD], ignored))), ['no-ship'], `an ignored ship (${why})`)
    assert.deepEqual(ruled(roundOf(verdict('ship', [HEAD]), verdict('fix first', [HEAD], ignored))), [], `an ignored hold (${why})`)
    assert.equal(ignoredOf({ ...ignored }), why)
  }
  assert.deepEqual(ruled(roundOf(verdict('ship', [HEAD], { blocks: undefined }))), ['no-ship'], 'a block the read gave no ruling')
  const hire = { x: { reviews: { hired: { reviewer: 'r', of: 'a', worktree: 'w' } } }, via: ['reviews/review'] }
  assert.equal(hiredOf({ ...hire, ...checked('verbs.review') })?.of, 'a')
  assert.equal(hiredOf({ ...hire, blocks: { reviews: { t: 'unchecked' } } })?.of, 'a')
  assert.equal(hiredOf({ ...hire, ...checked('verbs.note') }), undefined)
  assert.equal(hiredOf({ ...hire, blocks: { reviews: { t: 'ignored', why: 'elsewhere' } } }), undefined)
  const discard = { x: { reviews: { discarded: true } }, via: [DISCARD_ANSWER] }
  assert.equal(isDiscardNote({ ...discard, ...checked('answers.tower/discard.record') }) && isDiscardNote({ ...discard, blocks: { reviews: { t: 'unchecked' } } }), true)
  assert.equal(isDiscardNote({ ...discard, ...checked('start') }), false)
})

test("review round: only the user's own mark withdraws the user's hold, and the refusal names a mark that didn't (D-L1-15)", () => {
  const sequence = [verdict('ship', [HEAD]), verdict('fix first', [HEAD], { w: 'user' }), verdict('ship', [HEAD], { w: 'user' })]
  const byReviewer = roundOf(sequence[0], { ...sequence[1], ...resolved(R, 1) }, sequence[2])
  const refused = roundProblems(byReviewer, ['a'], HEAD, judge())
  assert.deepEqual(refused.map((p) => p.t), ['held'], "a reviewer's mark on the user's hold leaves it standing")
  assert.match(roundProblemText(refused[0]), /Its `resolved` mark by R-SESSION doesn't withdraw it: only the user takes back the user's hold\./)
  assert.deepEqual(ruled(roundOf(sequence[0], { ...sequence[1], ...resolved('user', 1) }, sequence[2])), [], "the user's own mark withdraws it")
  assert.match(roundProblemText(roundProblems(roundOf({ text: 'Root.' }, verdict('fix first', [HEAD], resolved('a', 1))), ['a'], HEAD, judge())[0]), /the author's side can't clear a reviewer's hold/)
})

test("review round: a reviewer's re-ship of the head the user held leaves the hold, and a ship of new work lifts it (S-08 step 3)", () => {
  const next = { repo: 'lab', sha: SHA('n') }
  const held = roundOf(verdict('ship', [HEAD]), verdict('fix first', [HEAD], { w: 'user' }), verdict('ship', [HEAD]))
  const refused = roundProblems(held, ['a'], HEAD, judge())
  assert.deepEqual(refused.map((p) => p.t), ['held'], 'sent back, the reviewer re-ships the same head: still held')
  assert.match(roundProblemText(refused[0]), /^Held by the user's fix first m2: the head is unchanged since; the user resolves it, or new commits get a ship\./)
  const newWork: Judge = { carries: (sha) => (sha === next.sha ? 'same' : 'changed'), holds: () => 'holds', within: (sha) => (sha === next.sha ? 'within' : 'beyond') }
  assert.deepEqual(roundProblems(held, ['a'], next, newWork).map((p) => p.t), ['no-ship'], 'new commits leave the hold behind, and need a ship of their own')
  assert.deepEqual(roundProblems(roundOf(...held.messages, verdict('ship', [next])), ['a'], next, newWork), [], 'a ship of the new head lands')
  const ahead = SHA('c')
  const behind = roundOf(verdict('fix first', [{ repo: 'lab', sha: ahead }], { w: 'user' }), verdict('ship', [HEAD]))
  const atA: Judge = { carries: (sha) => (sha === HEAD.sha ? 'same' : 'changed'), holds: () => 'holds', within: () => 'within' }
  assert.deepEqual(roundProblems(behind, ['a'], HEAD, atA).map((p) => p.t), ['held'], "a hold stamped with the author's later head still holds the pull request behind it")
})

test('review round: a ship carries to a head with the same patches, a finding holds only a head holding the commit it read (S-19, m13889)', () => {
  const a = SHA('1')
  const b = { repo: 'lab', sha: SHA('2') }
  const round = roundOf(verdict('ship', [{ repo: 'lab', sha: a }]), finding('risk', [{ repo: 'lab', sha: a }]))
  assert.deepEqual(ruled(round), ['unanswered'], "a rebased head of the same PR carries the ship and holds the risk")
  assert.deepEqual(ruled(round, ['a'], b, { carries: () => 'changed', holds: () => 'other', within: () => 'beyond' }), ['no-ship'], "another PR of the checkout needs its own ship, and a's risk doesn't hold it")
  assert.deepEqual(roundProblems(round, ['a'], b, { carries: () => 'missing', holds: () => 'missing', within: () => 'missing' }).map((p) => p.t), ['no-ship', 'unanswered'], 'a commit the clone lacks holds, failing closed')
})

test("review round: a generation's round is its first root, so a root posted later by hand moves no hold out of sight (S-16)", () => {
  const at = (minute: number) => new Date(Date.UTC(2026, 11, 31, 10, minute)).toISOString()
  const roots = [{ n: 1, at: at(0) }, { n: 89, at: at(5) }, { n: 158, at: at(9) }]
  assert.equal(currentRound(roots, Date.parse(at(3)))?.n, 89, 'the first since the branch was created')
  assert.equal(currentRound(roots, undefined)?.n, 1, 'with no known start, the first of all')
  assert.equal(currentRound(roots, Date.parse(at(10))), undefined, 'none since: an earlier generation')
})

test('review round: a root no reviews verb opened is talk, so an author posting one and resolving it is still held (S-16)', () => {
  const at = (minute: number) => new Date(Date.UTC(2026, 11, 31, 10, minute)).toISOString()
  const threads = [
    { n: 89, at: at(1), via: [NOTE_VERB] },
    { n: 158, at: at(8), via: undefined },
  ]
  const round = currentRound(threads.filter(opensRound), Date.parse(at(0)))
  assert.equal(round?.n, 89, 'the stray root opens no round')
  const held = roundOf({ text: 'Root.' }, verdict('fix first', [HEAD]))
  assert.deepEqual(ruled(held), ['held'], 'the hold in round m89 still stands')
  assert.equal(opensRound({ via: ['reviews/note'] }) && opensRound({ via: [DISCARD_ANSWER] }) && !opensRound({ via: ['messaging/post'] }) && !opensRound({}), true)
})

test('review round: where only the author wrote, every message must be resolved', () => {
  const alone = roundOf({ w: 'a', text: 'A risk left for the next reader.' }, { w: 'a', re: 1, text: 'And another.' })
  assert.deepEqual(roundProblems(alone, ['a'], HEAD, judge()), [
    { t: 'open', m: 1, by: 'A', line: 'A risk left for the next reader.' },
    { t: 'open', m: 2, by: 'A', line: 'And another.' },
  ])
  assert.deepEqual(ruled(roundOf({ w: 'a', text: 'Note.', ...resolved('a', 5) }, { w: 'a', re: 1, text: 'Before the mark.' })), [], 'a reply settled with what it answers')
})

test('review round: a glance calls a head ready only on a ship of exactly it, leaving a verdict on another head to the lander', () => {
  const present = { present: () => true, behind: () => false }
  const on = (sha: string) => [{ repo: 'lab', sha }]
  assert.deepEqual(glanceProblems(roundOf(verdict('ship', [HEAD])), ['a'], HEAD, present), [])
  assert.deepEqual(glanceProblems(roundOf(verdict('ship', on(EARLIER))), ['a'], HEAD, present).map((p) => p.t), ['no-ship', 'undecided'])
  const later = glanceProblems(roundOf(verdict('ship', [HEAD]), verdict('fix first', on(EARLIER))), ['a'], HEAD, present)
  assert.deepEqual(later, [{ t: 'undecided', m: 2, by: 'R-SESSION', verdict: 'fix first', sha: EARLIER }], 'a later hold on another head may carry')
  assert.match(glanceProblemText(later[0]), /tool:land decides/)
  assert.deepEqual(glanceProblems(roundOf(verdict('ship', [HEAD]), finding('bug', on(EARLIER))), ['a'], HEAD, present).map((p) => p.t), ['unanswered'], 'a finding on any head the repository holds holds')
  const held = roundOf(verdict('fix first', on(EARLIER), { w: 'user' }), verdict('ship', [HEAD]))
  assert.deepEqual(glanceProblems(held, ['a'], HEAD, { present: () => true, behind: (sha) => sha === EARLIER }), [], "new commits on top of the head the user held leave the hold behind, and a ship of them is ready")
  assert.deepEqual(glanceProblems(held, ['a'], HEAD, present).map((p) => p.t), ['undecided'], 'on a rebased or diverged head, tool:land decides')
  assert.deepEqual(glanceProblems(roundOf(verdict('fix first', [HEAD], { w: 'user' }), verdict('ship', [HEAD])), ['a'], HEAD, present).map((p) => p.t), ['held'], 'the head the user held stays held')
})

test('review round: ships on separate heads stand together until replaced on their own head', () => {
  const other = { repo: HEAD.repo, sha: EARLIER }
  const git = judge([EARLIER])
  const view = { present: () => true, behind: () => false }
  const both = roundOf(verdict('ship', [HEAD]), verdict('ship', [other]))
  const ships = countedVerdicts(both, new Set())
  assert.equal(verdictApplies(ships[1], HEAD, git.carries), false)
  assert.equal(verdictApplies(ships[1], HEAD, judge().carries), true)
  assert.equal(supersededBy(ships[0], ships), undefined)
  assert.deepEqual(glanceProblems(both, ['a'], HEAD, view), [])
  assert.deepEqual(ruled(both, ['a'], HEAD, git), [])

  for (const heads of [[HEAD], []]) {
    const held = roundOf(verdict('ship', [HEAD]), verdict('fix first', heads), verdict('ship', [other]))
    const counted = countedVerdicts(held, new Set())
    assert.equal(supersededBy(counted[0], counted), 2)
    assert.equal(supersededBy(counted[1], counted), undefined)
    assert.deepEqual(ruled(held, ['a'], HEAD, git), ['held'])
    assert.deepEqual(ruled(held, ['a'], other, git), [])
    assert.deepEqual(glanceProblems(held, ['a'], HEAD, view).map((p) => p.t), ['held', 'undecided'])
  }
})
