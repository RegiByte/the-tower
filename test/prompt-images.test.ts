import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readClaudeComposer } from '../src/bridge/runtimes/claude-composer.ts'
import { gridAt } from '../src/bridge/screen.ts'
import { promptPieces } from '../src/shared/protocol.ts'
import { fixture } from './replay.ts'

const uploaded = (path: string) => path.startsWith('/up/')

test('an uploaded image is an attachment wherever it stands, punctuation after it kept as text', () => {
  assert.deepEqual(promptPieces('Compare /up/a.png with /up/b.jpg: two words.', uploaded), [
    { t: 'text', text: 'Compare ' },
    { t: 'image', path: '/up/a.png' },
    { t: 'text', text: ' with ' },
    { t: 'image', path: '/up/b.jpg' },
    { t: 'text', text: ': two words.' },
  ])
  assert.deepEqual(promptPieces('/up/a.png first', uploaded), [{ t: 'image', path: '/up/a.png' }, { t: 'text', text: ' first' }])
})

test('another image path is an attachment only on a line of image paths, as Claude reads a paste', () => {
  assert.deepEqual(promptPieces('Look:\n/tmp/a.png /tmp/b.gif\nsee /tmp/c.png there', uploaded), [
    { t: 'text', text: 'Look:\n' },
    { t: 'image', path: '/tmp/a.png' },
    { t: 'text', text: ' ' },
    { t: 'image', path: '/tmp/b.gif' },
    { t: 'text', text: '\nsee /tmp/c.png there' },
  ])
  assert.deepEqual(promptPieces('/tmp/notes.txt /tmp/a.png', uploaded), [{ t: 'text', text: '/tmp/notes.txt /tmp/a.png' }])
})

/**
 * A recorded Claude 2.1.349 session: a large image pasted alone, a file that is no image pasted after it, Ctrl+C, then
 * `submit/at-prompt` typing "Compare <green> with <blue>: reply with two words.", two uploads.
 */
test("Claude's composer read off its screen: an image being read is drawn nowhere while the line under it reads Pasting…, then as [Image #N]; a file it can't read stays its path", async () => {
  const log = fixture('prompt-images')
  const typed = log.events.filter((e) => e[1] === 'i').map((e) => e[0])
  const outputAfter = (t: number) => log.events.find((e) => e[1] === 'o' && e[0] > t)![0]
  const composerAt = async (t: number) => readClaudeComposer(await gridAt(log, t))

  assert.deepEqual(await composerAt(typed[0] - 0.001), { text: '', image: 0, pasting: false }, 'empty at its prompt')
  assert.deepEqual(await composerAt(outputAfter(typed[0])), { text: '', image: 0, pasting: true }, 'the large image, while Claude reads it')
  assert.deepEqual(await composerAt(typed[1] - 0.001), { text: '[Image #1]', image: 1, pasting: false }, 'the large image, read')
  const refused = (await composerAt(typed[2] - 0.001))!
  assert.equal(refused.image, 1)
  assert.match(refused.text, /^\[Image #1\] \/\S+\/d8d9616cbeb4e04b\.png$/, 'the file that is no image, its path joined across the rows it wraps on')
  assert.deepEqual(await composerAt(typed[3] - 0.001), { text: '', image: 0, pasting: false }, 'Ctrl+C emptied it')
  assert.deepEqual(await composerAt(typed.at(-2)! - 0.001), { text: 'Compare [Image #2] with [Image #3]', image: 3, pasting: false }, 'each image taken before the text after it was typed')
  assert.deepEqual(await composerAt(Infinity), undefined, 'the session exited: no composer drawn')
})

/** Rows as a screen draws them, unstyled. */
const gridOf = (lines: string[]) => ({ cols: 120, rows: lines.map((text) => ({ text, styles: [...text].map(() => '-/-/') })) })

test("Claude's composer taller than it lets it grow: its last rows, below a rule that says how many scrolled out (recorded on 2.1.349)", () => {
  const screen = gridOf([
    '✻ Churned for 1s · done 10:34 PM',
    '',
    `─── ↑ 46 more ${'─'.repeat(60)}`,
    '  Line 59 of a long note.',
    '  Line 60 of a long note.',
    '  And the image: [Image #34]',
    '─'.repeat(80),
    '  ⏵⏵ auto mode on (shift+tab to cycle)',
  ])
  assert.deepEqual(readClaudeComposer(screen), { text: 'Line 59 of a long note.Line 60 of a long note.And the image: [Image #34]', image: 34, pasting: false })
})
