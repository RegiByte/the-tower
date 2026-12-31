import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { movedLine, type WordOwner } from '../src/cli-verbs.ts'
import { addressed, MESSAGING_WORDS, namesBare } from '../src/messaging/words.ts'
import { helpLines, jsonArgument, jsonRefusal, missingLine, nearest, parseWord, printedOf, readUrl, stdinConflict, typedLine, unknownWordLines, usageOf, wordNamed, wordsOf, type Word } from '../src/shared/cli-words.ts'
import { Manifest } from '../src/shared/extensions.ts'
import { readStamps } from '../src/shared/versions.ts'

const manifest = Manifest.parse(JSON.parse(readFileSync(path.join(import.meta.dirname, 'fixtures', 'extensions', 'typed', 'extension.json'), 'utf8')))
const WORDS = wordsOf(manifest)
const REFUSED = 'tower x takes flags, not a JSON argument'
const word = (name: string): Word => wordNamed(WORDS, name)!
const input = (name: string, ...args: string[]) => {
  const parsed = parseWord('tower x typed', word(name), args)
  assert.equal(parsed.t, 'input', JSON.stringify(parsed))
  return (parsed as Extract<typeof parsed, { t: 'input' }>).input
}
const bad = (name: string, ...args: string[]) => {
  const parsed = parseWord('tower x typed', word(name), args)
  assert.equal(parsed.t, 'bad', JSON.stringify(parsed))
  const { message, fix } = parsed as Extract<typeof parsed, { t: 'bad' }>
  return [message, fix]
}

test('a string is taken as typed, by either form of its flag, even when it looks like a flag', () => {
  assert.deepEqual(input('echo', '--text', 'hello there'), { text: 'hello there' })
  assert.deepEqual(input('echo', '--text=a=b'), { text: 'a=b' })
  assert.deepEqual(input('echo', '--text', '--not-a-flag'), { text: '--not-a-flag' })
})

test('a number is converted, or refused with its field and the type it wants', () => {
  assert.deepEqual(input('count', '--times', '3', '--ratio=1.5'), { times: 3, ratio: 1.5 })
  assert.deepEqual(input('count', '--times', '-2'), { times: -2 })
  assert.deepEqual(bad('count', '--times', '1.5'), ['--times wants an integer, not "1.5"', '`tower x typed count --help` says what it takes'])
  assert.deepEqual(bad('count', '--times', '1', '--ratio', 'lots'), ['--ratio wants a number, not "lots"', '`tower x typed count --help` says what it takes'])
})

test('a boolean is a bare flag, or converted from its value', () => {
  assert.deepEqual(input('flag', '--loud'), { loud: true })
  assert.deepEqual(input('flag', '--loud=false'), { loud: false })
  assert.deepEqual(bad('flag', '--loud=maybe')[0], '--loud wants true or false, not "maybe"')
})

test('an array takes its flag repeated, each value by its items; a single value twice is refused', () => {
  assert.deepEqual(input('tags', '--tag', 'a', '--tag', 'b', '--n', '1', '--n=2'), { tag: ['a', 'b'], n: [1, 2] })
  assert.deepEqual(bad('tags', '--n', 'x')[0], '--n wants an integer, not "x"')
  assert.deepEqual(bad('echo', '--text', 'a', '--text', 'b')[0], '--text was given twice: it takes one value')
})

test('objects and arrays of objects take JSON as the value of their flag, and nowhere else', () => {
  assert.deepEqual(input('shape', '--box', '{"w": 1}'), { box: { w: 1 } })
  assert.deepEqual(input('shape', '--marks', '{"a": 1}', '--marks', '[{"b": 2}, {"c": 3}]'), { marks: [{ a: 1 }, { b: 2 }, { c: 3 }] })
  assert.deepEqual(bad('shape', '--box', '{nope')[0], '--box wants JSON, not "{nope"')
})

test('positional fields are taken in order, an array the rest; a word by another name and its verb are one', () => {
  assert.deepEqual(input('send', 'HOLMES-42'), { to: 'HOLMES-42' })
  assert.deepEqual(input('send', '--to', 'HOLMES-42'), { to: 'HOLMES-42' })
  assert.deepEqual(input('resolve', '3', '4'), { notes: [3, 4] })
  assert.deepEqual(input('review', 'ODIN-7', '--tell'), { of: 'ODIN-7', tell: true })
  assert.equal(word('hire'), word('review'))
  assert.deepEqual(input('hire', '--of', 'ODIN-7'), { of: 'ODIN-7' })
  assert.deepEqual(input('send', '--', '--dashed'), { to: '--dashed' })
  assert.deepEqual(bad('send', 'a', 'b')[0], 'send takes no argument "b"')
  assert.deepEqual(bad('resolve', 'n3')[0], '<notes> wants an integer, not "n3"')
})

test('a read is typed by its params and query, and reached by its path with the path settling its params', () => {
  const thread = word('thread')
  assert.deepEqual(input('thread', 'odin-1', '--project', 'lab'), { checkout: 'odin-1', project: 'lab' })
  assert.equal(readUrl('typed', thread, { checkout: 'odin 1', project: 'lab' }), '/typed/said/lab?checkout=odin+1')
  const path = wordNamed(WORDS, 'plain/42')!
  assert.deepEqual(parseWord('tower x typed', path, ['--limit', '3']), { t: 'input', input: { limit: '3' } })
  assert.equal(readUrl('typed', path, { limit: '3' }), '/typed/plain/42?limit=3')
  assert.equal(path.word, undefined)
  assert.equal(wordNamed(WORDS, 'plain'), undefined)
})

test('a missing flag or input names it, with an example that keeps what was typed', () => {
  assert.equal(missingLine('tower x typed', word('note'), { project: 'lab', re: 3 }), "note needs its body on stdin: tower x typed note --re 3 <<'EOF' … EOF")
  assert.equal(missingLine('tower x typed', word('note'), { body: 'b\n' }), "note needs --project: tower x typed note --project <project> <<'EOF' … EOF")
  assert.equal(missingLine('tower x typed', word('count'), {}), 'count needs --times: tower x typed count --times <times>')
  assert.equal(missingLine('tower x typed', word('send'), {}), 'send needs <to>: tower x typed send <to>')
  assert.equal(missingLine('tower x typed', word('note'), { project: 'lab', body: 'b' }), undefined)
})

test('an unknown word suggests the nearest of its words and the listing command; an unknown flag the nearest flag', () => {
  assert.deepEqual(unknownWordLines('typed', WORDS, 'nite'), { message: 'typed has no word "nite"', fix: 'Did you mean note? `tower x typed` lists its words' })
  assert.deepEqual(unknownWordLines('typed', WORDS, 'zzzzzzzzzz'), { message: 'typed has no word "zzzzzzzzzz"', fix: '`tower x typed` lists its words' })
  assert.deepEqual(bad('note', '--ree', '3'), ['note has no --ree', 'Did you mean --re? `tower x typed note --help` says what it takes'])
  assert.deepEqual(bad('count', '--times'), ['--times needs a value', '`tower x typed count --help` says what it takes'])
  assert.equal(nearest('resolv', ['send', 'resolve']), 'resolve')
})

test("usage comes from cli.usage, else from the fields; help lists each flag", () => {
  assert.equal(usageOf(word('note')), 'note [--re <n>] [--at <repo>:<path>:<from>[-<to>] …]')
  assert.equal(usageOf(word('count')), 'count --times <times> [--ratio <ratio>]')
  assert.equal(usageOf(word('resolve')), "resolve <notes> … [<<'EOF' … EOF]")
  assert.equal(usageOf(word('review')), 'review <of> [--tell]')
  assert.equal(usageOf(word('thread')), 'thread [<checkout>] [--project <project>]')
  assert.deepEqual(helpLines('tower x typed', word('echo')), ['tower x typed echo --text <text>', 'Says the text back.', '  --text  a string, required: What to say back.'])
  assert.deepEqual(parseWord('tower x typed', word('echo'), ['--help']), { t: 'help' })
  assert.deepEqual(helpLines('tower x typed', word('note')).slice(1, 3), ["  --project  a string, your floor's when left out", '  --body  a string, or text on stdin, required'])
})

test('a JSON argument is refused, naming what to type instead', () => {
  assert.deepEqual(jsonArgument(word('count'), ['{"times": 3}']), { body: { times: 3 } })
  assert.deepEqual(jsonArgument(word('send'), ['{"to": "X"}']), { body: { to: 'X' } })
  assert.equal(jsonArgument(word('send'), ['HOLMES-42']), undefined)
  assert.equal(jsonArgument(word('count'), ['--times', '3']), undefined)
  assert.deepEqual(jsonArgument(wordNamed(WORDS, 'plain/42')!, ['{"limit": "3"}']), { body: { limit: '3' } })
  assert.deepEqual(jsonRefusal('typed', word('count'), { times: 3 }), { message: REFUSED, fix: 'type tower x typed count --times 3' })
  assert.deepEqual(jsonRefusal('typed', word('note'), { body: 'b', at: ['a:b:1', 'a:c d:2'], re: 3 }), { message: REFUSED, fix: "type tower x typed note --re 3 --at a:b:1 --at 'a:c d:2' <<'EOF' … EOF" })
  assert.equal(typedLine('tower x typed', word('review'), { of: 'ODIN-7', tell: true }), 'tower x typed review ODIN-7 --tell')
  assert.equal(typedLine('tower x typed', word('shape'), { box: { w: 1 } }), `tower x typed shape --box '{"w":1}'`)
  const help = (name: string) => ({ message: REFUSED, fix: `\`tower x typed ${name} --help\` lists its flags` })
  assert.deepEqual(jsonRefusal('typed', word('count'), [1]), help('count'))
  assert.deepEqual(jsonRefusal('typed', word('tags'), { tag: 'x' }), help('tags'))
  assert.deepEqual(jsonRefusal('typed', word('tags'), { tag: null }), help('tags'))
  assert.deepEqual(jsonRefusal('typed', word('tags'), { n: ['x'] }), help('tags'))
  assert.deepEqual(jsonRefusal('typed', word('resolve'), { notes: 3 }), help('resolve'))
  assert.deepEqual(jsonRefusal('typed', word('count'), { times: 3, other: 1 }), help('count'))
  assert.deepEqual(jsonRefusal('typed', word('echo'), { text: null }), help('echo'))
  assert.deepEqual(jsonRefusal('typed', word('echo'), { text: 3 }), help('echo'))
})

test('a door needs --value, a blank reaches it as an empty string, and a null is typed only on a string door', () => {
  const tabline = Manifest.parse(JSON.parse(readFileSync(path.join(import.meta.dirname, '..', 'examples', 'extensions', 'tabline', 'extension.json'), 'utf8')))
  const door = wordNamed(wordsOf(tabline), 'facts/line')!
  assert.equal(missingLine('tower x tabline', door, {}), 'facts/line needs --value: tower x tabline facts/line --value <value>')
  assert.deepEqual(parseWord('tower x tabline', door, ['--value', '']), { t: 'input', input: { value: '' } })
  assert.deepEqual(parseWord('tower x tabline', door, ['--value=']), { t: 'input', input: { value: '' } })
  assert.equal(missingLine('tower x tabline', door, { value: '' }), undefined)
  assert.deepEqual(parseWord('tower x tabline', door, ['--value', 'null']), { t: 'input', input: { value: 'null' } })
  assert.deepEqual(jsonArgument(door, ['{"value": null}']), { body: { value: null } })
  assert.equal(usageOf(door), 'facts/line --value <value> [--session <session>]')
  assert.deepEqual(jsonRefusal('tabline', door, { value: null }), { message: REFUSED, fix: 'type tower x tabline facts/line --value ""' })
  assert.deepEqual(jsonRefusal('tabline', door, { value: 'on it' }), { message: REFUSED, fix: "type tower x tabline facts/line --value 'on it'" })
  const counter: Word = { ...door, fields: [{ ...door.fields[0], takes: 'integer' }, door.fields[1]] }
  assert.deepEqual(jsonRefusal('tabline', counter, { value: null }), { message: `${REFUSED}, and a null has no typed form on facts/line`, fix: 'a door that needs one should offer a verb' })
  const shaped: Word = { ...door, fields: [{ ...door.fields[0], takes: 'json' }, door.fields[1]] }
  assert.deepEqual(jsonRefusal('tabline', shaped, { value: null }), { message: REFUSED, fix: 'type tower x tabline facts/line --value null' })
  assert.deepEqual(parseWord('tower x tabline', shaped, ['--value', 'null']), { t: 'input', input: { value: null } })
})

test('printing names a string or lines, and a field the reply left out prints nothing', () => {
  assert.equal(printedOf({ said: 'hi' }, 'said'), 'hi')
  assert.equal(printedOf({ lines: ['a', 'b'] }, 'lines'), 'a\nb')
  assert.equal(printedOf({}, 'said'), undefined)
})

test('a capability or its word typed at the top names its form under tower x, a stopped owner with its state', () => {
  const owner = (provides: string, words: string[], state: WordOwner['state'] = 'started'): WordOwner => ({ provides, state, words: words.map((w) => ({ ...word('echo'), name: w, word: w })) })
  const owners = [owner('quota', [], 'off'), owner('quota', ['limits', 'status']), owner('pr-status', ['status']), owner('reviews', ['thread', 'note']), owner('narrate', ['say'], 'failed')]
  assert.deepEqual(movedLine('limits', owners), { message: '"limits" is under tower x: tower x quota limits', fix: '`tower x quota limits --help` says what it takes' })
  assert.deepEqual(movedLine('status', owners), { message: '"status" is under tower x: tower x quota status, or tower x pr-status status', fix: '`tower x quota` and `tower x pr-status` list their words' })
  assert.deepEqual(movedLine('reviews', owners), { message: '"reviews" is under tower x: tower x reviews', fix: '`tower x reviews` lists its words' })
  assert.deepEqual(movedLine('quota', owners), { message: '"quota" is under tower x: tower x quota', fix: '`tower x quota` lists its words' })
  assert.deepEqual(movedLine('quota', [owner('quota', [], 'off')]), { message: '"quota" is under tower x: tower x quota (quota: off)', fix: '`tower extensions` lists each extension and its state' })
  assert.deepEqual(movedLine('say', owners), { message: '"say" is under tower x: tower x narrate say (narrate: failed to start)', fix: '`tower extensions` lists each extension and its state' })
  assert.equal(movedLine('x-typo', owners), undefined)
})

test('the names right after a send\'s home or a reply\'s message are its recipients, bare ones read from who is on duty', () => {
  const send = wordNamed(MESSAGING_WORDS, 'send')!
  const reply = wordNamed(MESSAGING_WORDS, 'reply')!
  const onDuty = { callsigns: new Set(['ARYA-50', 'JEEVES-79']), user: 'Ada' }
  assert.deepEqual(addressed(send, ['@ARYA-50', '@JEEVES-79'], onDuty), ['@ARYA-50', '--to', '@JEEVES-79'])
  assert.deepEqual(addressed(send, ['ARYA-50', 'JEEVES-79', 'ada', 'the text', 'ARYA-50'], onDuty), ['@ARYA-50', '--to', '@JEEVES-79', '--to', '@user', 'the text', 'ARYA-50'])
  assert.deepEqual(addressed(send, ['--dry-run', '#releases', '--ref', 'm3', 'ARYA-50'], onDuty), ['--dry-run', '#releases', '--ref', 'm3', '--to', '@ARYA-50'])
  assert.deepEqual(addressed(send, ['@ARYA-50', '--', 'JEEVES-79'], onDuty), ['@ARYA-50', '--', 'JEEVES-79'])
  assert.deepEqual(addressed(reply, ['m12', 'JEEVES-79', '@user'], onDuty), ['m12', '--to', '@JEEVES-79', '--to', '@user'])
  assert.deepEqual(addressed(send, ['@ARYA-50', 'BOB-12'], onDuty), {
    t: 'bad',
    message: 'No worker on duty is named BOB-12',
    fix: '`@BOB-12` addresses a worker off duty too; `tower agents --all` lists those on duty; to send "BOB-12" as the text, put `--` before it',
  })
  assert.deepEqual(addressed(send, ['@ARYA-50', '#releases'], onDuty), { t: 'bad', message: 'A thread opens at one home, and #releases came after @ARYA-50', fix: "name the channel first and the workers after it: tower m send '#releases' @CALLSIGN …" })
  assert.equal(namesBare(send, ['@ARYA-50', '@JEEVES-79']), false)
  assert.equal(namesBare(send, ['#releases', 'the text here']), false)
  assert.equal(namesBare(reply, ['m12', 'JEEVES-79']), true)
  assert.equal(namesBare(send, ['-h']), false)
  assert.deepEqual(addressed(send, ['BOB-12', '--help'], onDuty), ['BOB-12', '--help'])
  assert.deepEqual(parseWord('tower m', send, addressed(send, ['@ARYA-50', '@JEEVES-79', 'hi'], onDuty) as string[]), { t: 'input', input: { home: '@ARYA-50', to: ['@JEEVES-79'], text: 'hi' } })
})

test('a bare `-` as a stdin field is refused, naming the heredoc', () => {
  const reply = wordNamed(MESSAGING_WORDS, 'reply')!
  assert.deepEqual(parseWord('tower m', reply, ['m12', '-']), {
    t: 'bad',
    message: '`-` is not read as stdin: reply would take it as its text',
    fix: "give the text on stdin alone: tower m reply m12 <<'EOF' … EOF",
  })
  assert.deepEqual(parseWord('tower x typed', word('note'), ['--re', '3', '--body', '-']), {
    t: 'bad',
    message: '`-` is not read as stdin: note would take it as its body',
    fix: "give the body on stdin alone: tower x typed note --re 3 <<'EOF' … EOF",
  })
})

test('a stdin field given both as an argument and on stdin is refused with a copyable example', () => {
  const send = wordNamed(MESSAGING_WORDS, 'send')!
  const reply = wordNamed(MESSAGING_WORDS, 'reply')!
  assert.deepEqual(stdinConflict('tower m', send, { home: '#releases', text: 'hi' }), {
    message: 'send was given text both as an argument and on stdin',
    fix: "give the text as an argument or on stdin, not both: tower m send '#releases' <<'EOF' … EOF",
  })
  assert.deepEqual(stdinConflict('tower m', reply, { m: 'm12', text: 'hi' }), {
    message: 'reply was given text both as an argument and on stdin',
    fix: "give the text as an argument or on stdin, not both: tower m reply m12 <<'EOF' … EOF",
  })
  assert.deepEqual(stdinConflict('tower x typed', word('note'), { re: 3, body: 'hi' }), {
    message: 'note was given body both as an argument and on stdin',
    fix: "give the body as an argument or on stdin, not both: tower x typed note --re 3 <<'EOF' … EOF",
  })
  assert.deepEqual(stdinConflict('tower x typed', word('resolve'), { notes: [3, 4], body: 'hi' }), {
    message: 'resolve was given body both as an argument and on stdin',
    fix: "give the body as an argument or on stdin, not both: tower x typed resolve 3 4 <<'EOF' … EOF",
  })
  assert.equal(missingLine('tower m', reply, { m: 'm12' }), "reply needs its text on stdin: tower m reply m12 <<'EOF' … EOF")
  assert.equal(usageOf(reply), "reply <m> [<text>] [--to <to> …] [--ref <ref> …] [--quote <quote> …] [--ack <ack> …] [--keep] [<<'EOF' … EOF]")

  const registries = Manifest.parse(JSON.parse(readStamps(readFileSync(path.join(import.meta.dirname, '..', 'extensions', 'registries', 'extension.json'), 'utf8'))))
  const verdict = wordNamed(wordsOf(registries), 'verdict')!
  const userArgs = ['--verdict', 'pass', '--url', 'https://example.org/r', '--dir', 'ext', '--commit', 'abc123', '--report', 'arg']
  const parsed = parseWord('tower x registries', verdict, userArgs)
  assert.equal(parsed.t, 'input')
  const conflict = stdinConflict('tower x registries', verdict, parsed.input)
  assert.deepEqual(conflict, {
    message: 'verdict was given report both as an argument and on stdin',
    fix: "give the report as an argument or on stdin, not both: tower x registries verdict --url https://example.org/r --dir ext --commit abc123 --verdict pass <<'EOF' … EOF",
  })
  const suggested = conflict.fix.split(': ')[1]!.replace(" <<'EOF' … EOF", '').split(' ').slice(4)
  const reparsed = parseWord('tower x registries', verdict, suggested)
  const { report: _, ...expected } = parsed.input
  assert.deepEqual(reparsed, { t: 'input', input: expected })
  assert.equal(
    stdinConflict('tower x registries', verdict, { review: 'r1', verdict: 'pass', report: 'arg' }).fix,
    "give the report as an argument or on stdin, not both: tower x registries verdict r1 pass <<'EOF' … EOF",
  )
})
