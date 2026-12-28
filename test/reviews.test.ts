import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { DiffFile, RepoChanges } from '../src/shared/repo-changes.ts'
import { anchorState, appended, bodyProblem, givesVerdict, landingProblems, landingProblemText, nextNumber, parseThread, printThread, THE_USER, unseenBy, type Anchor, type Carries, type Message } from '../extensions/reviews/client/reviews.ts'

/** Written by `review/append` on the sandbox: an anchored note, a reply, a diff quote beside a plain one, a bare anchor. */
const text = readFileSync(new URL('./fixtures/review-thread.md', import.meta.url), 'utf8')
const thread = parseThread(text)

test('review thread: each message with its author, time, number and the one it answers', () => {
  assert.equal(thread.checkout, 'main')
  assert.deepEqual(
    thread.messages.map(({ author, at, n, re }) => ({ author, at, n, re })),
    [
      { author: 'user', at: '2026-10-06 15:32', n: 1, re: undefined },
      { author: 'ODIN-42', at: '2026-10-06 15:32', n: 2, re: 1 },
      { author: 'MORIARTY-91', at: '2026-10-06 15:32', n: 3, re: undefined },
      { author: 'user', at: '2026-10-06 15:32', n: 4, re: 3 },
    ],
  )
})

test('review thread: anchors keep their lines as quoted, a longer fence holding backticks', () => {
  assert.deepEqual(thread.messages[0].anchors, [
    {
      repo: 'lab-api',
      path: 'src/routes/ticket.ts',
      from: 31,
      to: 34,
      quote: { lang: 'ts', lines: ['  for (const file of untracked.slice(0, 300)) {', '    const diff = await untrackedDiff(dir, file)', '    outs.push(diff)', '  }'] },
    },
  ])
  assert.deepEqual(thread.messages[2].anchors, [
    { repo: 'lab', path: 'README.md', from: 3, to: 4, quote: { lang: 'diff', lines: ['-Run it with `npm start`.', '+Run it with ``npm run dev``, or:', '+```sh'] } },
    { repo: 'lab-api', path: 'config.ts', from: 2, to: 2, quote: { lang: 'ts', lines: ['export const host = "127.0.0.1"'] } },
  ])
  assert.deepEqual(thread.messages[3].anchors, [{ repo: 'lab-api', path: 'config.ts', from: 1, to: 1, quote: undefined }])
})

test('review thread: a body keeps its paragraphs, and a heading inside its code fence', () => {
  assert.equal(thread.messages[1].body, 'git diff never shows untracked files; 300 caps a fresh node_modules. Added a comment.')
  assert.equal(
    thread.messages[2].body,
    "The README lost its start command, and the host is hard-coded.\n\nA heading in a fence stays body:\n\n```md\n## user · 2026-10-06 14:32 · n9\n```\n\nThat's all.",
  )
  assert.equal(thread.messages[3].body, '')
})

test('review thread: printing what was parsed gives the file back, and a note appends after it', () => {
  assert.equal(printThread(thread), text)
  const note = { author: 'ODIN-42', at: '2026-10-06 16:00', n: nextNumber(thread), re: 4, anchors: [], body: 'Moved to the env.' }
  assert.equal(nextNumber(thread), 5)
  assert.equal(appended(text, 'main', note), `${text}\n## ODIN-42 · 2026-10-06 16:00 · n5 · re n4\nMoved to the env.\n`)
  assert.equal(appended(undefined, 'odin-42', { ...note, n: 1, re: undefined }), '# odin-42\n\n## ODIN-42 · 2026-10-06 16:00 · n1\nMoved to the env.\n')
})

test('review thread: a worker has seen everything up to its own last note, and nothing before it wrote', () => {
  assert.deepEqual(unseenBy(thread, 'ODIN-42').map((m) => m.n), [3, 4])
  assert.deepEqual(unseenBy(thread, 'user').map((m) => m.n), [])
  assert.deepEqual(unseenBy(thread, 'CAESAR-60').map((m) => m.n), [1, 2, 3, 4])
})

test('review thread: a body leaving a fence open is refused, a closed one and a longer fence are not', () => {
  assert.match(bodyProblem('Look at:\n```ts\nconst a = 1')!, /fence opened on line 2 .* never closed/)
  assert.match(bodyProblem('````md\n```\nstill open\n```')!, /line 1 .* never closed/)
  assert.equal(bodyProblem('Look at:\n```ts\nconst a = 1\n```\nDone.'), undefined)
  assert.equal(bodyProblem('````md\n```\ninner\n```\n````'), undefined)
})

test('review thread: a refused open fence keeps the thread numbering intact', () => {
  const note = { author: 'ODIN-42', at: '2026-10-06 16:00', n: 5, re: undefined, anchors: [], body: 'ok' }
  const next = appended(text, 'main', note)
  assert.deepEqual(parseThread(next).messages.map((m) => m.n), [1, 2, 3, 4, 5])
  const broken = appended(text, 'main', { ...note, body: '```ts\nconst a = 1' })
  assert.notDeepEqual(parseThread(appended(broken, 'main', { ...note, n: 6 })).messages.map((m) => m.n), [1, 2, 3, 4, 5, 6])
})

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
  const [, , third] = thread.messages
  const [readme, host] = third.anchors
  assert.equal(anchorState(readme, repos), 'same')
  assert.equal(anchorState(host, repos), 'changed')
  assert.equal(anchorState(thread.messages[0].anchors[0], repos), 'gone')
  const port: Anchor = { repo: 'lab-api', path: 'config.ts', from: 1, to: 1, quote: { lang: 'ts', lines: ['export const port = 4000'] } }
  assert.equal(anchorState(port, repos), 'same')
  const { quote: _, ...unquoted } = port
  assert.equal(anchorState(unquoted, repos), 'same')
  assert.equal(anchorState({ ...unquoted, path: 'server.ts' }, repos), 'gone')
})

const [head, rebased, other, gone] = ['a', 'b', 'c', 'd'].map((x) => x.repeat(40))
const AUTHOR = 'ODIN-42'
const REVIEWER = 'OWL-03'
const say = (author: string, body: string, re?: number): Omit<Message, 'n'> => ({ author, body, re, at: '2026-12-28 09:00', anchors: [] })
const shipOf = (sha: string, by = REVIEWER) => say(by, `**ship** ${sha}\nChecked the diff.`)
/** `head` and `rebased` hold one change, `other` a sibling PR's, `gone` is a commit the repository lost. */
const carries: Carries = (sha) => (sha === head || sha === rebased ? 'same' : sha === gone ? 'missing' : 'changed')
const landing = (notes: Omit<Message, 'n'>[], at = head, checkout = 'odin-42') =>
  landingProblems({ checkout, messages: notes.map((m, i) => ({ ...m, n: i + 1 })) }, at, carries)
const kinds = (notes: Omit<Message, 'n'>[], at = head) => landing(notes, at).map((p) => (p.t === 'no-ship' || p.t === 'held' ? p.t : `${p.t} n${p.n}`))

test('landing rule: the latest verdict on the change is a ship by another worker, and nits, remarks and replies never hold it', () => {
  const goal = say(AUTHOR, 'Goal: one landing rule.')
  assert.deepEqual(kinds([goal, say(REVIEWER, '**nit** · naming'), shipOf(head)]), [])
  assert.deepEqual(kinds([goal, say(REVIEWER, '**nit** · naming'), shipOf(head), say(AUTHOR, 'Renamed in abc.', 2)]), [])
  assert.deepEqual(kinds([say('PATHFINDER-03', 'Goal, from the coordinator.'), shipOf(head), say(REVIEWER, '**Retracted:** n1 was fine.'), say(REVIEWER, 'Resolved.')]), [])
  for (const invalid of [
    shipOf(head, AUTHOR),
    shipOf(head, THE_USER),
    { ...shipOf(head), anchors: [{ repo: 'hub', path: 'file', from: 1, to: 1 }] },
    say(REVIEWER, `**ship** ${head.slice(0, 9)}`),
    say(REVIEWER, '**ship**'),
    say(REVIEWER, `Mentioning **ship** ${head}`),
  ]) assert.deepEqual(kinds([say(REVIEWER, 'Read it.'), invalid]), ['no-ship'], invalid.body)
})

test('landing rule: a bug or risk someone else wrote needs the author\'s own reply, before or after the ship, or a resolution', () => {
  const risk = say(REVIEWER, '**risk** · correctness\nA race.')
  assert.deepEqual(kinds([risk, shipOf(head)]), ['unanswered n1'])
  assert.deepEqual(kinds([risk, shipOf(head), say(AUTHOR, 'Guarded in abc.', 1)]), [])
  assert.deepEqual(kinds([risk, say(AUTHOR, 'Guarded in abc.', 1), shipOf(head)]), [])
  assert.deepEqual(kinds([risk, shipOf(head), say('PATHFINDER-03', 'It is fine.', 1)]), ['unanswered n1'])
  assert.deepEqual(kinds([risk, shipOf(head), say('PATHFINDER-03', '**Resolved:** n1')]), [])
  assert.deepEqual(kinds([say(THE_USER, '**Bug**: wrong file'), shipOf(head)]), ['unanswered n1'])
  assert.deepEqual(kinds([say(AUTHOR, '**risk** left for later'), shipOf(head)]), [])
  assert.equal(landingProblemText(landing([risk, shipOf(head)])[0], 'odin-42'), 'n1 **risk** by OWL-03 has no answer from ODIN-42: `tower x reviews note --on odin-42 --re 1`, or resolve it.')
})

test('landing rule: every verdict carries to a head with the same patches, and only to one', () => {
  assert.deepEqual(kinds([shipOf(head)], rebased), [])
  assert.deepEqual(kinds([shipOf(other)]), ['no-ship'])
  assert.deepEqual(kinds([shipOf(head), say(REVIEWER, `**fix first** ${rebased}`)]), ['held'])
  assert.deepEqual(kinds([shipOf(head), say(REVIEWER, `**fix first** ${rebased}`), shipOf(rebased, 'OWL-04')]), [])
  assert.deepEqual(kinds([shipOf(head), say('OWL-04', `**fix first** ${other}`)]), [], 'a sibling PR\'s fix-first holds only its own change')
  assert.deepEqual(kinds([shipOf(head), say('OWL-04', '**rethink**')]), ['held'], 'a verdict naming no head holds every head')
  assert.deepEqual(kinds([shipOf(head), say('OWL-04', '**fix first**'), say('PATHFINDER-03', '**Resolved:** n2')]), [], 'a verdict another worker resolved counts for nothing')
  assert.deepEqual(kinds([shipOf(head), say('OWL-04', '**fix first**'), say(AUTHOR, '**Resolved:** n2')]), ['held'], 'the author cannot resolve a verdict away')
  const [missing] = landing([shipOf(other), shipOf(gone)])
  assert.deepEqual(missing, { t: 'no-ship', head, by: AUTHOR, last: { n: 2, author: REVIEWER, head: gone }, missing: [{ n: 2, head: gone }] })
  assert.match(landingProblemText(missing, 'odin-42'), new RegExp(`n2 names ${gone}, which this repository does not hold`))
  assert.match(landingProblemText(missing, 'odin-42'), /OWL-03 is still on duty, `tower x reviews send OWL-03` has it re-check the commits since; otherwise hire a fresh review/)
  assert.match(landingProblemText(landing([say(REVIEWER, `**fix first** ${head}`)])[0], 'odin-42'), /`tower x reviews send OWL-03` has OWL-03 re-check them if it is still on duty; otherwise hire a fresh review/)
})

test('landing rule: each pull request of one checkout lands on its own latest verdict, whatever the others got since', () => {
  const [v1, v2] = ['e', 'f'].map((x) => x.repeat(40))
  const own: Carries = (sha) => (sha === v1 || sha === v2 ? 'changed' : 'missing')
  const thread = (notes: Omit<Message, 'n'>[]) => ({ checkout: 'odin-42', messages: notes.map((m, i) => ({ ...m, n: i + 1 })) })
  const stacked = thread([shipOf(v1), say('OWL-04', `**fix first** ${v2}`), shipOf(v2, 'OWL-04'), say(REVIEWER, `**fix first** ${v1}`), shipOf(v1)])
  assert.deepEqual(landingProblems(stacked, v1, own), [])
  assert.deepEqual(landingProblems(stacked, v2, own), [])
  const heldOne = thread([shipOf(v1), shipOf(v2, 'OWL-04'), say(REVIEWER, `**fix first** ${v1}`)])
  assert.deepEqual(landingProblems(heldOne, v1, own).map((p) => p.t), ['held'])
  assert.deepEqual(landingProblems(heldOne, v2, own), [])
})

test('landing rule: once anyone but the author has written, only a ship by someone else lands the work', () => {
  const finding = say(REVIEWER, '**bug** · correctness\nWrong file.')
  const fixFirst = say(REVIEWER, `**fix first** ${head}`)
  assert.deepEqual(kinds([say(AUTHOR, 'Goal'), finding, fixFirst, say(AUTHOR, 'Fixed in abc.', 2), say(AUTHOR, '**Resolved:** n1, n2, n3')]), ['held'])
  assert.deepEqual(kinds([say(THE_USER, 'Why one by one?'), say(AUTHOR, '**Resolved:** n1')]), ['no-ship'])
  assert.deepEqual(kinds([say(THE_USER, 'Why one by one?'), shipOf(head, 'PATHFINDER-03')]), [])
  assert.equal(landingProblemText(landing([finding])[0], 'odin-42').split(':')[1].trim().startsWith('it needs one by someone other than ODIN-42'), true)
})

test('landing rule: a thread only its author wrote, or one on a checkout naming no author, lands once every note is resolved', () => {
  assert.deepEqual(kinds([say(AUTHOR, 'Goal')]).map(String), ['open n1'])
  assert.deepEqual(kinds([say(AUTHOR, 'Goal'), say(AUTHOR, '**Resolved:** n1')]), [])
  const finding = say(THE_USER, 'Why one by one?')
  assert.deepEqual(landing([finding, say('ODIN-42', 'Batched now.', 1), say(THE_USER, '**Resolved:** n1')], head, 'plucky-tulip'), [])
  assert.deepEqual(landing([finding, say(THE_USER, '**Resolved:** n1'), say('ODIN-42', 'Batched now.', 1)], head, 'plucky-tulip').map((p) => p.t), ['open'])
  assert.deepEqual(landing([finding, shipOf(head)], head, 'plucky-tulip').map((p) => p.t), ['open', 'open'])
  assert.throws(() => landing([say(AUTHOR, '**Resolved:** n2'), finding]), /Invalid review sequence at n1/)
  assert.throws(() => landing([say(AUTHOR, 'Answer', 2), finding]), /Invalid review sequence at n1/)
})

test('review mail: a send closes a round only when the notes it points to hold the sender\'s own verdict', () => {
  const thread = { checkout: 'odin-42', messages: [say(REVIEWER, '**nit** · naming'), shipOf(head), say('OWL-04', `**fix first** ${head}`), say(REVIEWER, `Mentioning **ship** ${head}`)].map((m, i) => ({ ...m, n: i + 1 })) }
  assert.equal(givesVerdict(thread, [1, 2], REVIEWER), true)
  assert.equal(givesVerdict(thread, [1], REVIEWER), false, 'notes without a verdict copy no hirer')
  assert.equal(givesVerdict(thread, [3], REVIEWER), false, 'another worker\'s verdict is not the sender\'s')
  assert.equal(givesVerdict(thread, [4], REVIEWER), false, 'a verdict mentioned in prose is none')
})
