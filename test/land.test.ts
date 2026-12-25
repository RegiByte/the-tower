import assert from 'node:assert/strict'
import { test } from 'node:test'
import { printThread, type Message } from '../extensions/reviews/client/reviews.ts'
import { branchOf, checkoutOf, checkoutsOfBranch, reviewProblems, threadless, type Pull } from '../scripts/land.ts'

const head = 'a'.repeat(40)
const reviewer = 'OWL-03'
const author = 'ODIN-42'
const note = (author: string, body: string, re?: number) => ({ author, body, re, at: '2026-12-24 09:00', anchors: [] })
const finding = note(reviewer, 'A finding')
const answer = note(author, 'Fixed', 1)
const ship = note(reviewer, `**ship** ${head}\nChecked the diff.`)
const negative = note(reviewer, '**fix first**')
const problems = (...notes: Omit<Message, 'n'>[]) => reviewProblems('odin-42', head, printThread({
  checkout: 'odin-42', messages: notes.map((m, i) => ({ ...m, n: i + 1 })),
}))

test('landing: only a standalone reviewer verdict on the full current head clears answered findings', () => {
  assert.deepEqual(problems(finding, negative, answer, ship), [])
  for (const invalid of [
    { ...ship, author },
    { ...ship, anchors: [{ repo: 'hub', path: 'file', from: 1, to: 1 }] },
    note(reviewer, `**ship** ${head.slice(1)}b`),
    note(reviewer, `**ship** ${head.slice(0, 9)}`),
    note(reviewer, `Mentioning ${ship.body}`),
  ]) assert.ok(problems(finding, answer, invalid).length, invalid.body)
  assert.ok(problems(ship, negative).length)
})

test('landing: each finding needs its own author reply before ship, and later notes stay open', () => {
  for (const notes of [
    [finding, ship], [finding, answer, finding, ship], [finding, { ...answer, author: reviewer }, ship],
    [finding, answer, note(reviewer, 'Still broken', 2), ship], [finding, ship, answer], [ship, answer],
  ]) assert.ok(problems(...notes).length)
  assert.deepEqual(problems(ship, note(author, 'Thanks for the **ship**', 1), note(author, '**Resolved:** n2')), [])
  assert.throws(() => problems(note(author, '**Resolved:** n2'), finding, ship), /Invalid review sequence/)
})

test('landing: explicit resolution covers earlier replies in the discussion without a verdict', () => {
  const followUp = note(reviewer, 'Also see this', 1)
  const resolved = note(author, '**Resolved:** n1')
  assert.deepEqual(problems(finding, followUp, resolved), [])
  assert.ok(problems(finding, resolved, followUp).length)
})

test('landing: a branch reads the thread of the checkout that wrote it, and refuses one it cannot place', () => {
  const pull = (headRefName: string): Pull => ({
    state: 'OPEN', isDraft: false, isCrossRepository: false, baseRefName: 'main', headRefName, headRefOid: head, url: 'pr',
  })
  assert.equal(branchOf(pull('tower/odin-42-topic')), 'odin-42-topic')
  assert.throws(() => branchOf(pull('feature/odin-42')), /expected an open, ready/)
  assert.deepEqual(checkoutsOfBranch('odin-42-two-words'), ['odin-42-two-words', 'odin-42-two', 'odin-42', 'odin'])
  assert.equal(checkoutOf('odin-42', ['odin-42']), 'odin-42')
  assert.equal(checkoutOf('odin-42-topic', ['odin-42']), 'odin-42')
  assert.equal(checkoutOf('wave-2-cleanup', ['wave-2-cleanup', 'wave-2']), 'wave-2-cleanup')
  assert.equal(checkoutOf('plucky-tulip-topic', ['plucky-tulip']), 'plucky-tulip')
  assert.equal(checkoutOf('odin-42', []), 'odin-42')
  assert.equal(checkoutOf('plucky-tulip', []), 'plucky-tulip')
  assert.throws(() => checkoutOf('wave-2-cleanup', []), /no review thread under wave-2-cleanup or wave-2 or wave/)
  assert.throws(() => checkoutOf('odin-42-topic', ['odin-42', 'odin']), /could belong to the review threads of odin-42, odin/)
  assert.ok(threadless('odin-42', 'No notes on checkout odin-42 yet. `tower x reviews note` writes the first.'))
})

test('landing: each PR of a checkout lands on its own ship, the last ship covering the notes before it', () => {
  const [a, b, c] = ['a', 'b', 'c'].map(x => x.repeat(40))
  const shipOf = (reviewer: string, sha: string, re?: number) => note(reviewer, `**ship** ${sha}\nChecked the range.`, re)
  const thread = [
    note(author, 'Goal for the first PR'),
    note('OWL-03', 'A finding on the first PR'),
    shipOf('OWL-03', '0'.repeat(40)),
    note(author, 'Fixed', 2),
    shipOf('OWL-03', a, 4),
    note(author, 'Goal for the second PR'),
    note('OWL-04', 'A finding on the second PR'),
    note(author, 'Fixed', 7),
    shipOf('OWL-04', b),
    note(author, 'Goal for the third PR'),
    note('OWL-05', 'A finding on the third PR'),
    note('OWL-05', '**fix first**'),
    note(author, 'Fixed', 11),
    shipOf('OWL-05', c),
  ]
  const landing = (sha: string, messages: Omit<Message, 'n'>[]) =>
    reviewProblems('odin-42', sha, printThread({ checkout: 'odin-42', messages: messages.map((m, i) => ({ ...m, n: i + 1 })) }))
  for (const sha of [a, b, c]) assert.deepEqual(landing(sha, thread), [], sha)
  assert.ok(landing('d'.repeat(40), thread).length)
  assert.ok(landing(a, [...thread, note('OWL-03', 'A later finding')]).length)
  assert.ok(landing(a, thread.slice(0, -1)).length)
  const objected = [...thread, note('OWL-03', '**fix first**'), shipOf('OWL-04', b)]
  assert.ok(landing(a, objected).length)
  assert.deepEqual(landing(b, objected), [])
})
