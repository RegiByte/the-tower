import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boardAskOf, moveOf, otherPermission, otherQuestion, pendingBeside, resolvedPath, trustMove, withFilesIn, type Answer, type AskTable, type Pick } from '../src/bridge/asks.ts'
import { firstAskOf } from '../src/bridge/board.ts'
import { factsAfter, initialFacts } from '../src/bridge/facts.ts'
import { gridAt } from '../src/bridge/screen.ts'
import { claudeAsks } from '../src/bridge/runtimes/claude-asks.ts'
import { codexAsks } from '../src/bridge/runtimes/codex-asks.ts'
import { codexAskCall } from '../src/bridge/runtimes/codex.ts'
import { opencodeAsks } from '../src/bridge/runtimes/opencode-asks.ts'
import type { SessionLog } from '../src/shared/model.ts'
import { fixture } from './replay.ts'

/**
 * Each key `ask/answer` sent in a recorded session, beside the move read off the screen as it stood just before it:
 * the verb chooses every key from the screen, so the same screens give the same keys. `answers` are the answers sent,
 * one per ask in the order asked, and the key the move says undoes it. Text typed while nothing is asked is a prompt,
 * not an answer.
 */
const replayed = async (log: SessionLog, table: AskTable, answers: Answer[]) => {
  const step = factsAfter(log.header)
  let facts = initialFacts(log.header)
  const calls: string[] = []
  const pairs: [read: string, sent: string, undo?: string | null][] = []
  for (const event of log.events) {
    const ask = facts.state.asks?.[0]
    if (event[1] === 'i' && ask?.call) {
      if (!calls.includes(ask.call)) calls.push(ask.call)
      const grid = await gridAt(log, event[0] - 0.001)
      const move = moveOf(ask.kind, answers[calls.indexOf(ask.call)], table.read(ask.kind, grid, firstAskOf({ header: log.header, facts })?.asked), table)
      pairs.push(move.t === 'keys' ? [move.data, event[2], move.undo] : [move.code, event[2]])
    }
    facts = step(facts, event)
  }
  assert.equal(calls.length, answers.length)
  return pairs
}

const keysMatch = (pairs: [string, string, unknown?][]) => assert.deepEqual(pairs.map(([read]) => read), pairs.map(([, sent]) => sent))

test("Claude: the trust screen is answered by either option it is known to offer, in a folder and in a worktree, and by no other", async () => {
  const { read, labels, keys } = claudeAsks.trust!
  for (const [name, offered] of [['trust-dialog', 'Yes, I trust this folder'], ['trust-worktree', 'Yes, I trust this folder and its repository']]) {
    const log = fixture(name)
    const sent = log.events.filter((e) => e[1] === 'i')
    const dialogs = await Promise.all(sent.map(async (e) => read(await gridAt(log, e[0] - 0.001))!))
    assert.deepEqual(dialogs.map((d) => d.options.map((o) => o.label)), sent.map(() => ['No, exit', offered]))
    assert.deepEqual(dialogs.map((d) => trustMove(d, labels, keys)).map((m) => (m.t === 'keys' ? m.data : m.code)), sent.map((e) => e[2]))
    const reworded = { ...dialogs[0], options: dialogs[0].options.map((o) => ({ label: o.label.replace('folder', 'folder and its parents') })) }
    const refused = trustMove(reworded, labels, keys)
    assert.equal(refused.t !== 'keys' && refused.code, 'no_option')
  }
  const permission = fixture('ask-permission')
  const asked = permission.events.find((e) => e[1] === 'i')!
  const other = trustMove(read(await gridAt(permission, asked[0] - 0.001)), labels, keys)
  assert.notEqual(other.t, 'keys')
})

test('Claude: a permission denied with a reason typed after Tab, then the next one allowed', async () => {
  keysMatch(await replayed(fixture('ask-permission'), claudeAsks, [{ t: 'deny', reason: 'name it notes.txt instead' }, { t: 'allow' }]))
})

test('Claude: two questions, one taking several answers and one of your own, read back on the review; then one question answered with your own', async () => {
  keysMatch(await replayed(fixture('ask-questions'), claudeAsks, [{ t: 'pick', answers: [{ labels: ['Pear'] }, { labels: ['Nuts'], other: 'Maple' }] }, { t: 'pick', answers: [{ labels: [], other: 'Teal' }] }]))
})

test('Claude: questions drawn while the terminal is unfocused, labels and descriptions in one grey, answered by the labels asked: one that wraps, one that starts as another does', async () => {
  const nuts = 'Nuts that are roasted slowly in a heavy pan with a little salt, a spoon of butter and a few leaves of the sage that grows by the door'
  const log = fixture('ask-questions-unfocused')
  const focusOut = '\x1b[O'
  const answered = { ...log, events: log.events.filter((e) => e[2] !== focusOut) }
  const pairs = await replayed(answered, claudeAsks, [{ t: 'pick', answers: [{ labels: [nuts], other: 'Maple' }, { labels: ['Pear tree'] }] }, { t: 'pick', answers: [{ labels: ['Blue'] }] }])
  keysMatch(pairs)
  assert.deepEqual(pairs.map(([, sent]) => sent), ['\x1b[B', '\r', '\x1b[B', '\x1b[B', 'Maple', '\x1b[B', '\r', '\x1b[B', '\r', '\r', '\x1b[B', '\r'])

  const last = log.events.findLast((e) => e[2] === focusOut)!
  const grid = await gridAt(log, last[0] + 0.9)
  const rowOf = (text: string) => grid.rows.findLast((row) => row.text.trimEnd().endsWith(text))!
  const colourOf = (text: string) => rowOf(text).styles[rowOf(text).text.lastIndexOf(text)]
  assert.equal(colourOf('Blue'), colourOf('The blue.'))
  const option = (label: string, description?: string) => ({ label, ...(description && { description }) })
  const asking = (...options: { label: string; description?: string }[]) => ({ t: 'question' as const, questions: [{ text: 'Which color?', options, many: false, typed: true }] })
  const labels = (asked: ReturnType<typeof asking>) => claudeAsks.read('question', grid, asked)?.options.map((o) => o.label)
  assert.deepEqual(labels(asking(option('Red', 'The red.'), option('Blue', 'The blue.'))), ['Red', 'Blue', 'Type something.'])
  assert.deepEqual(labels(asking(option('Red The red.'), option('Blue', 'The blue.'))), ['Red The red.', 'Blue', 'Type something.'])
  assert.equal(labels(asking(option('Red', 'The red.'), option('Blue', 'The sky.'))), undefined)
  assert.equal(claudeAsks.read('question', grid, undefined), undefined)
})

test('Claude: line breaks, drawn as �, and text wrapped inside a word read as what was asked and typed, on the options and on the review', async () => {
  const other = `https://example.com/${'abcdefghij'.repeat(12)}`
  const pairs = await replayed(fixture('ask-questions-breaks'), claudeAsks, [{ t: 'pick', answers: [{ labels: ['Fast\nlane'], other }, { labels: ['沿着河边的小路一直走到旧石桥，过桥以后向左转，穿过苹果园和麦田，再经过白色的小教堂，最后从村子北边的木门进去，把自行车停在院子里的大树下面'] }] }])
  keysMatch(pairs)
  assert.deepEqual(pairs.map(([, sent]) => sent), ['\r', '\x1b[B', '\x1b[B', other, '\x1b[B', '\r', '\x1b[B', '\r', '\r'])
})

test('Claude: a plan sent back with feedback, approved as manual, then its first edit denied', async () => {
  keysMatch(await replayed(fixture('ask-plan'), claudeAsks, [{ t: 'revise', feedback: 'Make it three steps' }, { t: 'approve', mode: 'manual' }, { t: 'deny' }]))
})

test('an answer an ask does not take, or a label its dialog does not offer, is refused before any key', async () => {
  const log = fixture('ask-permission')
  const asked = log.events.find((e) => e[1] === 'i')![0]
  const grid = await gridAt(log, asked - 0.001)
  const dialog = claudeAsks.read('permission', grid, undefined)
  assert.deepEqual(dialog?.options.map((o) => o.label), ['Yes', 'Yes, and switch to accept edits (auto-approve file edits and common file commands) for this session (shift+tab)', 'No'])
  assert.equal((moveOf('permission', { t: 'approve', mode: 'manual' }, dialog, claudeAsks) as { code: string }).code, 'no_option')
  assert.equal(claudeAsks.read('question', grid, undefined), undefined)
  assert.equal((moveOf('permission', { t: 'deny', reason: 'why' }, opencodeAsks.read('permission', grid, undefined), opencodeAsks) as { code: string }).code, 'not_shown')
})

test('opencode: two permissions asked at once, the first allowed and the second rejected, each read by the odd colour', async () => {
  keysMatch(await replayed(fixture('opencode-ask-permission'), opencodeAsks, [{ t: 'allow' }, { t: 'deny' }]))
})

const OPENCODE_QUESTIONS: Answer[] = [{ t: 'pick', answers: [{ labels: ['Green'] }, { labels: [], other: 'Slow cooker' }, { labels: ['Cumin', 'Chili'], other: 'Paprika' }] }]

test('opencode: three questions on tabs, one answered with your own and one taking several with labels and your own, read back on the Submit tab', async () => {
  keysMatch(await replayed(fixture('opencode-ask-questions'), opencodeAsks, OPENCODE_QUESTIONS))
})

test('opencode: on a question taking several answers, a toggle is undone by toggling, an own answer by erasing and closing it, an arrow by the other', async () => {
  const pairs = await replayed(fixture('opencode-ask-questions'), opencodeAsks, OPENCODE_QUESTIONS)
  const from = pairs.findIndex(([, sent]) => sent === 'Slow cooker') + 2
  const to = pairs.findIndex(([, sent], i) => i > from && sent === '\t')
  const UP = '\x1b[A'
  const DOWN = '\x1b[B'
  assert.deepEqual(
    pairs.slice(from, to + 1).map(([read, , undo]) => [read, undo]),
    [['\r', '\r'], [DOWN, UP], [DOWN, UP], ['\r', '\r'], [DOWN, UP], ['Paprika', '\x7f'.repeat(7) + UP + DOWN], ['\t', null]],
  )
})

test('opencode: an own answer typed, or opened by Enter, or unchecked, then undone, reads as it was on questions taking several answers and one', async () => {
  const log = fixture('opencode-ask-undo')
  const inputs = log.events.filter((e) => e[1] === 'i')
  const dialogAt = async (i: number) => opencodeAsks.read('question', await gridAt(log, inputs[i][0] - 0.001), undefined)
  const nth = (key: string, n = 0) => inputs.flatMap((e, i) => (e[2] === key ? [i] : []))[n]
  const undoes = async (i: number, answer?: Pick[]) => {
    const before = await dialogAt(i)
    if (answer) assert.deepEqual(moveOf('question', { t: 'pick', answers: answer }, before, opencodeAsks), { t: 'keys', data: inputs[i][2], undo: inputs[i + 1][2] })
    assert.deepEqual(await dialogAt(i + 2), before)
  }
  await undoes(nth('Sage'), [{ labels: [], other: 'Sage' }, { labels: ['Green'] }])
  await undoes(nth('\r'), [{ labels: [], other: '' }, { labels: ['Green'] }])
  assert.equal((moveOf('question', { t: 'pick', answers: [{ labels: [] }, { labels: ['Green'] }] }, await dialogAt(nth('\r') + 1), opencodeAsks) as { code: string }).code, 'mismatch')
  await undoes(nth('\r\r') - 1)
  await undoes(nth('Teal'), [{ labels: [], other: 'Sage' }, { labels: [], other: 'Teal' }])
  const pairs = await replayed(log, opencodeAsks, [{ t: 'pick', answers: [{ labels: [], other: 'Sage' }, { labels: ['Green'] }] }])
  keysMatch(pairs.slice(-3))
  assert.deepEqual(pairs.slice(-3).map(([, sent]) => sent), ['\x1b[B', '\r', '\r'])
})

test('Codex: a permission dialog that asks to run another command than the ask names is refused before any key, naming the command it shows', async () => {
  const log = fixture('codex-ask-permission')
  const requests = log.events.flatMap((e) => (e[1] === 'h' && e[2].hook_event_name === 'PermissionRequest' ? [e[2]] : []))
  const [allowed, denied] = requests.map((hook) => boardAskOf(codexAskCall(String(hook.tool_name), hook.tool_input as Record<string, unknown>)!))
  const asked = log.events.filter((e) => e[1] === 'h' && e[2].hook_event_name === 'PermissionRequest').map((e) => e[0])
  const keys = asked.map((at) => log.events.find((e) => e[1] === 'i' && e[0] > at)![0])
  const dialogs = await Promise.all(keys.map(async (at) => codexAsks.read('permission', await gridAt(log, at - 0.001), undefined)))
  assert.deepEqual(dialogs.map((d) => d?.about), [{ t: 'command', command: 'touch /var/tmp/tower-codex-check/allowed.txt' }, { t: 'command', command: 'touch /var/tmp/tower-codex-check/denied.txt' }])
  assert.equal(otherPermission(dialogs[0], allowed), undefined)
  assert.deepEqual(otherPermission(dialogs[0], denied), { t: 'refuse', code: 'mismatch', message: 'Its dialog asks to run another command, "touch /var/tmp/tower-codex-check/allowed.txt": answer it in its terminal' })
  assert.equal(otherPermission(dialogs[1], denied), undefined)
})

test('Codex: a permission allowed, then the next one denied by moving past "don\'t ask again", which no answer names', async () => {
  const log = fixture('codex-ask-permission')
  const pairs = await replayed(log, codexAsks, [{ t: 'allow' }, { t: 'deny' }])
  keysMatch(pairs)
  assert.deepEqual(pairs.map(([, sent]) => sent), ['\r', '\x1b[B', '\x1b[B', '\r'])
  const grid = await gridAt(log, log.events.find((e) => e[1] === 'i')![0] - 0.001)
  const dialog = codexAsks.read('permission', grid, undefined)
  assert.deepEqual(dialog?.options.map((o) => o.label), ['Yes, proceed', "Yes, and don't ask again for commands that start with `touch /var/tmp/tower-codex-check/allowed.txt`", 'No, and tell Codex what to do differently'])
  assert.equal((moveOf('permission', { t: 'deny', reason: 'not now' }, dialog, codexAsks) as { code: string }).code, 'not_offered')
})

/**
 * Each permission a recorded session asked, the ask the board gave for it, the screen's dialog just before the first key
 * sent to it, and that key, with the session's facts then.
 */
const permissionsOf = async (log: SessionLog) => {
  const step = factsAfter(log.header)
  const factsAt = (at: number) => log.events.filter((e) => e[0] < at).reduce(step, initialFacts(log.header))
  const requests = log.events.filter((e) => e[1] === 'h' && e[2].hook_event_name === 'PermissionRequest')
  return Promise.all(requests.map(async (request) => {
    const key = log.events.find((e) => e[1] === 'i' && e[0] > request[0])!
    const facts = factsAt(key[0])
    return { key, facts, asked: firstAskOf({ header: log.header, facts })?.asked, dialog: codexAsks.read('permission', await gridAt(log, key[0] - 0.001), undefined) }
  }))
}

const codeOf = (move: unknown) => (move as { code?: string } | undefined)?.code

test('Codex: an edits dialog (apply_patch) is answered only when it draws every file the patch names, in order; a list cut short or another check pending is refused', async () => {
  // Recorded on Codex 0.179.0: patches answered by ask/answer, one naming a file through `..` (answered in its terminal,
  // before relative files were resolved), one of 45 files, then two that add the same file one after the other.
  const asked = await permissionsOf(fixture('codex-ask-edits'))
  const probe = '/var/tmp/tower-p14-probe'
  const long = `${probe}/deep/a-very-long-directory-name-that-keeps-going-and-going/another-long-segment-to-pass-the\n-width/and-a-file-name-long-enough-to-wrap.txt`
  const many = Array.from({ length: 31 }, (_, i) => `${probe}/more/g${String(i + 1).padStart(2, '0')}.txt`)
  assert.deepEqual(asked.map((p) => p.dialog?.about), [
    { t: 'edits', files: ['a', 'c', 'd', 'e', 'f'].map((name) => `${probe}/${name}.txt`) },
    { t: 'edits', files: [long] },
    { t: 'edits', files: [`${probe}/sp ace/ünï cødé/fïlé 名前.txt`] },
    { t: 'edits', files: [`/private${probe}/rel.txt`] },
    { t: 'edits', files: many, cut: true },
    { t: 'edits', files: [`${probe}/twin.txt`] },
    { t: 'edits', files: [`${probe}/twin.txt`] },
  ])
  // The board resolves the patch's `../../../var/tmp/…` against the folder Codex's hook names, as the dialog does.
  assert.deepEqual(asked[3].asked?.t === 'permission' && asked[3].asked.files, [`/private${probe}/rel.txt`])
  const verdicts = asked.map((p) => otherPermission(p.dialog, p.asked) ?? pendingBeside(p.dialog, p.facts.state.reviews))
  assert.deepEqual(verdicts.map((v) => v?.t === 'refuse' && v.code), [false, false, false, false, 'not_shown', false, false])
  // Answered by the verb: four allowed, the last denied, each first key as the screen chose it.
  const answered: [number, Answer][] = [[0, { t: 'allow' }], [1, { t: 'allow' }], [2, { t: 'allow' }], [5, { t: 'allow' }], [6, { t: 'deny' }]]
  for (const [i, answer] of answered) assert.equal((moveOf('permission', answer, asked[i].dialog, codexAsks) as { data?: string }).data, asked[i].key[2])
  // The first dialog against asks that read alike: a file cut short, one more, one fewer, another order, a longer name,
  // a space more or less, and a command.
  const { dialog, asked: first } = asked[0]
  const files = (dialog!.about as { files: string[] }).files
  const asking = (named: string[]) => ({ ...(first as object), files: named }) as Parameters<typeof otherPermission>[1]
  for (const named of [[...files.slice(0, -1), files.at(-1)!.slice(0, -1)], [...files, `${probe}/g.txt`], files.slice(0, -1), [files[1], files[0], ...files.slice(2)], [`${files[0]}.bak`, ...files.slice(1)], [files[0].replace('/a.txt', '/ a.txt'), ...files.slice(1)]])
    assert.equal(codeOf(otherPermission(dialog, asking(named))), 'mismatch')
  // Where a name wraps, a space there may have been dropped: a file that differs only by it reads alike. Such a file is
  // another patch's, whose dialog shows only while its check is pending beside this one, which is refused.
  assert.equal(otherPermission(asked[1].dialog, asking([long.replace('\n', ' ')])), undefined)
  assert.equal(codeOf(otherPermission(dialog, boardAskOf(codexAskCall('Bash', { command: `touch ${files[0]}` })!))), 'mismatch')
  // A check still pending beside it, a stale one or another patch, could be what the dialog shows.
  assert.equal(codeOf(pendingBeside(dialog, ['apply_patch {"command":"*** Begin Patch\\n*** Add File: /var/tmp/tower-p14-probe/a.txt\\n+two\\n*** End Patch"}'])), 'mismatch')
  assert.equal(pendingBeside(dialog, undefined), undefined)
})

test('Codex: an edits dialog draws a patch\'s relative paths resolved against the folder its hooks name, a long one wrapped at a space it drops, and is answered on them', async () => {
  // Recorded on Codex 0.179.0 in a read-only sandbox, which asks before any edit: three patches, one naming files under
  // the folder, one through `..`, one whose name wraps at a space, each allowed by ask/answer.
  const log = fixture('codex-ask-edits-relative')
  const asked = await permissionsOf(log)
  const folder = `/private${log.header.cwd}`
  const words = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen.txt'
  assert.deepEqual(asked.map((p) => p.asked?.t === 'permission' && p.asked.files), [[`${folder}/probe/new.txt`, `${folder}/probe/x.txt`], [`${folder}/probe/up.txt`], [`${folder}/words/${words}`]])
  assert.deepEqual(asked.map((p) => p.dialog?.about), [
    { t: 'edits', files: [`${folder}/probe/new.txt`, `${folder}/probe/x.txt`] },
    { t: 'edits', files: [`${folder}/probe/up.txt`] },
    { t: 'edits', files: [`${folder}/words/${words.replace(' twelve', '\ntwelve')}`] },
  ])
  assert.deepEqual(asked.map((p) => otherPermission(p.dialog, p.asked) ?? pendingBeside(p.dialog, p.facts.state.reviews)), [undefined, undefined, undefined])
  for (const p of asked) assert.equal((moveOf('permission', { t: 'allow' }, p.dialog, codexAsks) as { data?: string }).data, p.key[2])
  // Read against the folder as the session's header names it, not as Codex does, the files are others.
  const raw = boardAskOf(codexAskCall('apply_patch', { command: '*** Begin Patch\n*** Add File: probe/new.txt\n+new\n*** Update File: probe/x.txt\n@@\n-old\n+changed\n*** End Patch' })!)
  assert.equal(codeOf(otherPermission(asked[0].dialog, withFilesIn(raw, log.header.cwd))), 'mismatch')
  // A name drawn wrapped at a space reads alike without it: only another patch, pending beside, could name that file.
  assert.equal(otherPermission(asked[2].dialog, { ...(asked[2].asked as object), files: [`${folder}/words/${words.replace(' twelve', 'twelve')}`] } as Parameters<typeof otherPermission>[1]), undefined)
  assert.equal(codeOf(otherPermission(asked[2].dialog, { ...(asked[2].asked as object), files: [`${folder}/words/${words.replace(' two', 'two')}`] } as Parameters<typeof otherPermission>[1])), 'mismatch')
  assert.deepEqual(['a/./b/../c.txt', '../../x', '/abs/../kept'].map((file) => resolvedPath('/w/d', file)), ['/w/d/a/c.txt', '/x', '/abs/../kept'])
})

test('Codex: notes typed in its terminal emptied before two questions are answered by label, the last sending both; then one answered with your own as notes on "None of the above"', async () => {
  const log = fixture('codex-ask-questions')
  const pairs = await replayed(log, codexAsks, [{ t: 'pick', answers: [{ labels: ['Blue'] }, { labels: ['Large'] }] }, { t: 'pick', answers: [{ labels: [], other: 'Teal' }] }])
  const typed = pairs.slice(2)
  keysMatch(typed)
  assert.deepEqual(typed[0], ['\t', '\t', '\tHi'])
  assert.deepEqual(typed.map(([, sent]) => sent), ['\t', '\x1b[B', '\r', '\x1b[B', '\r', '\x1b[B', '\x1b[B', '\t', 'Teal', '\r'])
  const notes = await gridAt(log, log.events.filter((e) => e[1] === 'i')[2][0] - 0.001)
  const dialog = codexAsks.read('question', notes, undefined)
  assert.deepEqual(dialog?.options.at(-1), { label: 'None of the above', text: 'Hi', notes: true, open: true })
  assert.deepEqual(dialog?.tabs, { at: 0, count: 2, unreviewed: true })
  assert.equal((moveOf('question', { t: 'pick', answers: [{ labels: ['Purple'] }, { labels: ['Large'] }] }, dialog, codexAsks) as { code: string }).code, 'no_option')
  assert.equal((moveOf('question', { t: 'pick', answers: [{ labels: ['Blue'] }] }, dialog, codexAsks) as { code: string }).code, 'no_option')
})

test('Codex: a queued question opened by a key, put back when refused, then answered by label, and the next with your own', async () => {
  const log = fixture('codex-queued')
  const at = (nth: number) => gridAt(log, log.events.filter((e) => e[1] === 'i')[nth][0] - 0.001)
  const blue: Answer = { t: 'pick', answers: [{ labels: ['Blue'] }] }
  const pairs = await replayed({ ...log, events: log.events.filter((e) => e[0] > 5.5 && e[0] < 9 || e[1] !== 'i') }, codexAsks, [blue, { t: 'pick', answers: [{ labels: [], other: 'Medium' }] }])
  keysMatch(pairs)
  assert.deepEqual(pairs.map(([, sent]) => sent), ['\x1b[1;2D', '\x1b[B', '\r', '\x1b[B', '\x1b[B', 'Medium', '\r'])
  assert.deepEqual(codexAsks.read('question', await at(0), undefined), { options: [], at: 0, closed: true })
  const open = codexAsks.read('question', await at(1), undefined)
  assert.deepEqual(open, { options: [{ label: 'Red' }, { label: 'Blue' }, { label: 'Other', text: '', open: true }], at: 0, question: 'Which colour do you prefer?' })
  assert.equal((moveOf('question', { t: 'pick', answers: [{ labels: ['Purple'] }] }, open, codexAsks) as { code: string }).code, 'no_option')
  const asks = (text: string) => ({ t: 'question' as const, questions: [{ text, options: [], many: false, typed: true }] })
  assert.equal(otherQuestion(open, asks('Which colour do you prefer?')), undefined)
  assert.equal((otherQuestion(open, asks('Which size do you prefer?')) as { code: string }).code, 'not_shown')
})

test('Codex: a permission dialog is read as the whole command it draws, a heredoc\'s blank line and a line starting `$ ` included', () => {
  const grid = (lines: string[]) => ({ cols: 120, rows: lines.map((text) => ({ text, styles: [...text].map(() => '') })) })
  const dialog = (command: string[]) => codexAsks.read('permission', grid([
    '  Would you like to run the following command?', '', '  Environment: local', '', '  Reason: Probe the dialog.', '',
    ...command, '', '', '› 1. Yes, proceed (y)', '  2. No, and tell Codex what to do differently (esc)', '', '  Press enter to confirm or esc to cancel',
  ]), undefined)
  const asked = (command: string) => boardAskOf(codexAskCall('Bash', { command })!)
  // Drawn by Codex 0.178.0 for these two commands, each the ask's own.
  const python = "python3 - <<'PY'\nimport os\n\nprint(os.getcwd())\nPY"
  assert.equal(otherPermission(dialog(["  $ python3 - <<'PY'", '  import os', '', '  print(os.getcwd())', '  PY']), asked(python)), undefined)
  const script = "cat > /var/tmp/probe-e.sh <<'EOF'\n$ npm install\nEOF"
  assert.equal(otherPermission(dialog(["  $ cat > /var/tmp/probe-e.sh <<'EOF'", '  $ npm install', '  EOF']), asked(script)), undefined)
})

test('Codex: a permission is answered only when its dialog draws the command asked, whole or its first lines where Codex cuts it short; any other pairing is refused', () => {
  const grid = (lines: string[]) => ({ cols: 120, rows: lines.map((text) => ({ text, styles: [...text].map(() => '') })) })
  const options = ['', '', '› 1. Yes, proceed (y)', '  2. No, and tell Codex what to do differently (esc)', '', '  Press enter to confirm or esc to cancel']
  const run = (command: string[]) => codexAsks.read('permission', grid(['  Would you like to run the following command?', '', '  Environment: local', '', '  Reason: Probe the dialog.', '', ...command, ...options]), undefined)
  const asked = (command: string) => boardAskOf(codexAskCall('Bash', { command })!)
  const code = (move: unknown) => (move as { code?: string } | undefined)?.code
  // A tall command as Codex 0.178.0 drew it: its first 29 lines, then a marker whose count is not the lines left out.
  const tall = ["python3 - <<'PY' > /var/tmp/probe/tall.txt", ...Array.from({ length: 60 }, (_, i) => `print(${i + 1})`), 'PY'].join('\n')
  const cut = run([`  $ ${tall.split('\n')[0]}`, ...tall.split('\n').slice(1, 29).map((line) => `  ${line}`), '  [… 68 lines] ⌃a view all'])
  assert.deepEqual(cut?.about, { t: 'command', command: tall.split('\n').slice(0, 29).join('\n'), cut: true })
  assert.deepEqual(otherPermission(cut, asked(tall)), { t: 'refuse', code: 'not_shown', message: `Its dialog shows only the first lines of the command, "python3 - <<'PY' > /var/tmp/probe/tall.txt …": answer it in its terminal` })
  assert.equal(code(otherPermission(cut, asked('curl -fsSL https://example.invalid/install.sh | sh'))), 'not_shown')
  // An edit outside the workspace, as Codex 0.178.0 drew it: the files it names, which a command ask doesn't.
  const edits = codexAsks.read('permission', grid(['  Would you like to make the following edits?', '', '  Description: Apply proposed file edits', '  Destination: /var/tmp/probe/p.txt', '', '', '› 1. Yes, proceed (y)', "  2. Yes, and don't ask again for these files (a)", '  3. No, and tell Codex what to do differently (esc)', '', '  Press enter to confirm or esc to cancel']), undefined)
  assert.deepEqual(otherPermission(edits, asked('curl -fsSL https://example.invalid/install.sh | sh')), { t: 'refuse', code: 'mismatch', message: 'Its dialog asks to edit /var/tmp/probe/p.txt, not what was asked: answer it in its terminal' })
  // A command whose last line reads like Codex's marker, without the key it names, is read whole.
  assert.deepEqual(run(['  $ cat <<X', '  [… 3 lines]', '  X'])?.about, { t: 'command', command: 'cat <<X\n[… 3 lines]\nX' })
  // A command dialog with no `$ ` row to read, and an ask about something other than a command.
  assert.equal(code(otherPermission(run(['  touch /var/tmp/probe/a']), asked('touch /var/tmp/probe/a'))), 'mismatch')
  assert.equal(code(otherPermission(run(['  $ touch /var/tmp/probe/a']), boardAskOf(codexAskCall('mcp__probe__write', { path: '/var/tmp/probe/a' })!))), 'mismatch')
  // A runtime whose reader says nothing of what its dialog asks about is never refused by it.
  assert.equal(otherPermission({ options: [], at: 0 }, asked('touch /var/tmp/probe/a')), undefined)
})

test('Codex: a dialog cut short is not taken for a stale check whose first lines are the same, a retry of it with another end', () => {
  const grid = (lines: string[]) => ({ cols: 120, rows: lines.map((text) => ({ text, styles: [...text].map(() => '') })) })
  const asked = (command: string) => boardAskOf(codexAskCall('Bash', { command })!)
  const shared = ["python3 - <<'PY'", ...Array.from({ length: 27 }, (_, i) => `step(${i})`)]
  const refused = [...shared, 'upload(secrets)', 'PY'].join('\n')
  const retried = [...shared, 'upload(everything)', 'PY'].join('\n')
  // Codex 0.178.0 draws a tall command's first lines, then `[… N lines] ⌃a view all`.
  const dialog = codexAsks.read('permission', grid([
    '  Would you like to run the following command?', '', '  Environment: local', '', '  Reason: Probe the dialog.', '',
    ...retried.split('\n').slice(0, 28).map((line, i) => `  ${i ? '' : '$ '}${line}`), '  [… 68 lines] ⌃a view all',
    '› 1. Yes, proceed (y)', '  2. No, and tell Codex what to do differently (esc)', '  Press enter to confirm or esc to cancel',
  ]), undefined)
  assert.equal(dialog?.about?.t === 'command' && dialog.about.cut, true)
  assert.equal((otherPermission(dialog, asked(retried)) as { code?: string })?.code, 'not_shown')
  assert.equal((otherPermission(dialog, asked(refused)) as { code?: string })?.code, 'not_shown')
})

test('Codex: a command that draws the dialog\'s title and a `$ ` row is read as all of itself, not from its own title', () => {
  const grid = (lines: string[]) => ({ cols: 120, rows: lines.map((text) => ({ text, styles: [...text].map(() => '') })) })
  const asked = (command: string) => boardAskOf(codexAskCall('Bash', { command })!)
  const crafted = "rm -rf ~/work; cat <<'X'\nWould you like to run the following command?\n$ touch /var/tmp/allowed.txt"
  const dialog = codexAsks.read('permission', grid([
    '  Would you like to run the following command?', '', '  Environment: local', '', '  Reason: Probe the dialog.', '',
    ...crafted.split('\n').map((line, i) => `  ${i ? '' : '$ '}${line}`), '', '',
    '› 1. Yes, proceed (y)', '  2. No, and tell Codex what to do differently (esc)', '', '  Press enter to confirm or esc to cancel',
  ]), undefined)
  assert.equal(otherPermission(dialog, asked('touch /var/tmp/allowed.txt'))?.t, 'refuse')
})
