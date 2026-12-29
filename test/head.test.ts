import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gistRepeatsHead, headName, headOf, headTip, openingLine } from '../src/shared/head.ts'

test("a worker's opening line is its first prompt's first non-empty line, heading marks and markdown removed; a heading further down is never used", () => {
  const cases: [string | undefined, string | undefined][] = [
    ['# Auth refactor: move token refresh into the session store\n\nThe brief goes on.', 'Auth refactor: move token refresh into the session store'],
    ['Review FORGER-50 on its auth branch and leave notes on its thread.', 'Review FORGER-50 on its auth branch and leave notes on its thread.'],
    ['Fix the flaky login test.\n## Context\nIt fails one run in ten.', 'Fix the flaky login test.'],
    ['You are the lander for this floor.\n# Land reviewed pull requests', 'You are the lander for this floor.'],
    ['**Urgent:** the deploy is broken', 'Urgent: the deploy is broken'],
    ['\n\n# A kept draft\n\nIts text.', 'A kept draft'],
    ['/reviews:review LUCY-35', 'reviews:review LUCY-35'],
    [undefined, undefined],
  ]
  for (const [prompt, title] of cases) assert.equal(openingLine(prompt), title, JSON.stringify(prompt))
  assert.equal(openingLine('   \n\n  '), undefined, 'a prompt of blank lines has none')
  assert.equal(openingLine('Read `src/a.ts` and [the docs](https://example.com), _carefully_'), 'Read src/a.ts and the docs, carefully')
  assert.equal(openingLine('- a bullet first'), 'a bullet first')
  assert.equal(openingLine('snake_case_name stays'), 'snake_case_name stays', 'an underscore inside a word is no emphasis')
})

test('an opening line past 200 characters is cut on a whole word with an ellipsis', () => {
  const long = openingLine(`${'word '.repeat(60)}end`)!
  assert.ok(long.length <= 200, String(long.length))
  assert.ok(long.endsWith('word…'), long.slice(-10))
})

test("a head is the title an extension set, else the card's opening line; its tip says where it came from, its name leads with it", () => {
  const card = { id: 's1', opening: 'Fix the flaky login test.' }
  const nameOf = (session: string) => (session === 's0' ? 'RIGEL-68' : undefined)
  const set = headOf({ adds: { 'card:s1': { title: { text: 'PR lander', by: 's0', cap: 'titles' } } } }, card)
  assert.deepEqual(set, { title: 'PR lander', from: 'set', cap: 'titles', by: 's0' })
  assert.equal(headTip(set!, nameOf), 'PR lander\ntitle set by RIGEL-68')
  const derived = headOf({ adds: {} }, card)
  assert.deepEqual(derived, { title: 'Fix the flaky login test.', from: 'prompt' })
  assert.equal(headTip(derived!, nameOf), 'Fix the flaky login test.\nfrom its first prompt · Set title… in its menu')
  assert.equal(headOf({ adds: {} }, { id: 's1' }), undefined, 'a bare session has no head: its card is as before')
  assert.equal(headName(set, 'ROTOR-45'), 'PR lander, ROTOR-45')
  assert.equal(headName(undefined, 'ROTOR-45'), 'ROTOR-45')
})

test("a card leaves its gist out while the gist is the prompt its derived head came from", () => {
  const gistCard = (prompt: string) => ({ status: 'idle', conversations: [{ prompt }] }) as unknown as Parameters<typeof gistRepeatsHead>[0]
  const derived = { title: 'Fix the flaky login test.', from: 'prompt' as const }
  assert.equal(gistRepeatsHead(gistCard('Fix the flaky login test.\n## Context'), derived), true)
  assert.equal(gistRepeatsHead(gistCard('Now also fix the signup test.'), derived), false, 'a later prompt is news')
  assert.equal(gistRepeatsHead(gistCard('Fix the flaky login test.'), { title: 'Fix the flaky login test.', from: 'set', cap: 'titles' }), false, 'a set title never hides the gist')
})
