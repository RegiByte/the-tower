import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { BoardAskCall } from '../src/bridge/asks.ts'
import type { Card, Wait } from '../src/bridge/board.ts'
import { answerHandlers, type AnswerEvent, type Answering } from '../src/shared/answer-form.ts'
import { loop } from '../src/shared/loop.ts'

const CARD = { id: 'a', callsign: 'ODIN-07', status: 'needs_input', cwd: '/work/garden' } as Card
const waitOf = (call: string, asked: BoardAskCall): Wait => ({ id: 'a', key: `a@${call}`, reason: 'asks', since: 1, ask: asked.t, call, asked }) as Wait
const bash = (call: string) => waitOf(call, { t: 'permission', tool: 'Bash', touches: { t: 'command', value: `rm ${call}` } })
const questions = (call: string, n: number) =>
  waitOf(call, { t: 'question', questions: Array.from({ length: n }, (_, i) => ({ header: `Q${i}`, text: `Question ${i}?`, many: false, typed: true, options: [{ label: 'A' }, { label: 'B' }] })) })

const run = (events: AnswerEvent[]) => {
  const sent: unknown[] = []
  const nothing = () => {}
  const form = loop({
    state: { t: 'none' } as Answering,
    handlers: answerHandlers('its terminal'),
    execute: { draw: nothing, read: nothing, focus: nothing, ask: nothing, trust: nothing, answer: ({ call, answer }) => void sent.push({ call, answer }) },
  })
  for (const event of events) form.dispatch(event)
  return { sent, state: form.state() }
}
const follow = (wait: Wait | undefined, at: number): AnswerEvent => ({ type: 'follow', card: CARD, wait, at })

test('a press as another ask comes after a moment of work sends nothing', () => {
  const { sent } = run([follow(bash('1'), 0), follow(undefined, 5000), follow(bash('2'), 5100), { type: 'press', press: 'allow', at: 5110 }])
  assert.deepEqual(sent, [])
})

test('a pick as another ask takes the form over picks nothing there', () => {
  const { state } = run([follow(questions('1', 1), 0), follow(questions('2', 2), 5000), { type: 'pick', q: 0, label: 'A', at: 5010 }])
  assert.deepEqual(state.t === 'asking' && state.picks, [[], []])
})

test('a field opened again answers with the words it was closed on, which the form draws back into it', () => {
  const { sent } = run([
    follow(questions('1', 1), 0),
    { type: 'own', q: 0, at: 1000 },
    { type: 'type', field: 'other-0', text: 'old words' },
    { type: 'pick', q: 0, label: 'A', at: 2000 },
    { type: 'own', q: 0, at: 3000 },
    { type: 'press', press: 'answer', at: 4000 },
  ])
  assert.deepEqual(sent, [{ call: '1', answer: { t: 'pick', answers: [{ labels: [], other: 'old words' }] } }])
})

test('what is typed while an answer is on its way is what the next press sends', () => {
  const { sent } = run([
    follow(bash('1'), 0),
    { type: 'type', field: 'reason', text: 'not' },
    { type: 'press', press: 'deny', at: 1000 },
    { type: 'type', field: 'reason', text: 'not this folder' },
    { type: 'refused', key: 'a@1#1', code: 'not_shown', message: 'too small' },
    { type: 'press', press: 'deny', at: 2000 },
  ])
  assert.deepEqual(sent.at(-1), { call: '1', answer: { t: 'deny', reason: 'not this folder' } })
})
