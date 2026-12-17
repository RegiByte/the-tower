import { Marked } from 'marked'
import type { history } from './history.ts'

type History = ReturnType<typeof history>
type Step = History[number]['turn']['steps'][number]

const speaker = (name: string) => /^[\p{L}\p{N}_-]+$/u.test(name) ? name : 'Worker'
const stamp = (at: number) => new Date(at).toISOString()

const fenced = (text: string, language: string) => {
  let size = 3
  for (const run of text.matchAll(/`+/g)) size = Math.max(size, run[0].length + 1)
  const fence = '`'.repeat(size)
  return fence + language + '\n' + text + '\n' + fence
}

const verbatim = (text: string) => fenced(text, '')
const parser = new Marked()
const prose = (raw: string) => raw.replaceAll('<', '&lt;').replace(/!(?=\[)/g, '&#33;')

/** Close even a partial code block before the next speaker. Prose must not introduce HTML or load images. */
const message = (text: string) => parser.lexer(text).map((token) => {
  if (token.type === 'code') {
    const language = token.lang?.match(/^[a-zA-Z0-9_+#.-]+/)?.[0] ?? ''
    return '\n\n' + fenced(token.text, language) + '\n\n'
  }
  if (token.type === 'paragraph' && token.tokens?.map((t) => t.raw).join('') === token.raw) {
    return token.tokens.map((t) => t.type === 'codespan' ? t.raw : prose(t.raw)).join('')
  }
  return prose(token.raw)
}).join('').trimEnd()

const activity = (step: Step, include: ReadonlySet<string>): string[] => {
  const timing = include.has('timing')
  const when = timing ? ' · ' + stamp(step.at) : ''
  switch (step.t) {
    case 'text':
      return include.has('words') ? ['### Intermediate words' + when, message(step.text)] : []
    case 'sent':
      return include.has('peers') ? ['### Message to ' + speaker(step.to.callsign) + when, message(step.text)] : []
    case 'tool': {
      if (!include.has('tools')) return []
      const duration = timing && step.ms !== undefined ? ' · ' + step.ms + ' ms' : ''
      return ['### Tool · ' + step.outcome + when + duration, verbatim([step.tool, step.line].filter(Boolean).join(' '))]
    }
    case 'shown': {
      if (!include.has('shown')) return []
      const title = step.title && !/[\\/]/.test(step.title) ? [verbatim(step.title)] : []
      return ['### Shown ' + step.kind + when, ...title]
    }
  }
}

export const markdown = (callsign: string, selected: History, include: ReadonlySet<string>): string => {
  const worker = speaker(callsign)
  const blocks = ['# ' + worker + ' · Tower session']
  const timing = include.has('timing')
  for (const [i, { n, turn, from }] of selected.entries()) {
    if (i && selected[i - 1].n + 1 !== n) blocks.push('*Intervening turns omitted.*')
    blocks.push('## Turn ' + n + (timing ? ' · ' + stamp(turn.startedAt) : ''))
    const heading = blocks.length
    if (include.has('prompts')) blocks.push('### ' + (from ? speaker(from) : 'User'), message(turn.prompt))
    for (const step of turn.steps) blocks.push(...activity(step, include))
    if (include.has('answers')) {
      const when = timing && turn.answeredAt !== undefined ? ' · ' + stamp(turn.answeredAt) : ''
      blocks.push('### ' + worker + when)
      if (turn.answer !== undefined) blocks.push(message(turn.answer))
      if (turn.error !== undefined) blocks.push('**Turn failed**', verbatim(turn.error))
      else if (turn.answer === undefined) blocks.push('*No answer recorded.*')
    }
    if (blocks.length === heading) blocks.push('*No activity in the selected categories.*')
  }
  return blocks.join('\n\n') + '\n'
}
