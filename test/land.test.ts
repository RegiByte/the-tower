import assert from 'node:assert/strict'
import { test } from 'node:test'
import { printThread, type Message } from '../extensions/reviews/client/reviews.ts'
import { checkoutOf, reviewProblems, type Pull } from '../scripts/land.ts'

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

test('landing: a callsign checkout reads its one thread for each of its branches', () => {
  const pull = (headRefName: string): Pull => ({
    state: 'OPEN', isDraft: false, isCrossRepository: false, baseRefName: 'main', headRefName, headRefOid: head, url: 'pr',
  })
  assert.equal(checkoutOf(pull('tower/odin-42')), 'odin-42')
  assert.equal(checkoutOf(pull('tower/odin-42-topic')), 'odin-42')
  assert.equal(checkoutOf(pull('tower/odin-42-two-words')), 'odin-42')
  assert.equal(checkoutOf(pull('tower/plucky-tulip')), 'plucky-tulip')
  assert.equal(checkoutOf(pull('tower/odin-42x')), 'odin-42x')
  assert.throws(() => checkoutOf(pull('feature/odin-42')), /expected an open, ready/)
})
