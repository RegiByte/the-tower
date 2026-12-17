import type { history } from './history.ts'

type History = ReturnType<typeof history>
type Step = History[number]['turn']['steps'][number]

const speaker = (name: string) => /^[\p{L}\p{N}_-]+$/u.test(name) ? name : 'Worker'
const stamp = (at: number) => new Date(at).toISOString()

/** A message may itself contain fenced code, raw HTML or remote images. */
const verbatim = (text: string) => {
  let size = 3
  for (const run of text.matchAll(/`+/g)) size = Math.max(size, run[0].length + 1)
  const fence = '`'.repeat(size)
  return fence + '\n' + text + '\n' + fence
}

const activity = (step: Step, include: ReadonlySet<string>): string[] => {
  const timing = include.has('timing')
  const when = timing ? ' · ' + stamp(step.at) : ''
  switch (step.t) {
    case 'text':
      return include.has('words') ? ['### Intermediate words' + when, verbatim(step.text)] : []
    case 'sent':
      return include.has('peers') ? ['### Message to ' + speaker(step.to.callsign) + when, verbatim(step.text)] : []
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
    if (include.has('prompts')) blocks.push('### ' + (from ? speaker(from) : 'User'), verbatim(turn.prompt))
    for (const step of turn.steps) blocks.push(...activity(step, include))
    if (include.has('answers')) {
      const when = timing && turn.answeredAt !== undefined ? ' · ' + stamp(turn.answeredAt) : ''
      blocks.push('### ' + worker + when, turn.answer === undefined ? '*No answer recorded.*' : verbatim(turn.answer))
    }
    if (blocks.length === heading) blocks.push('*No activity in the selected categories.*')
  }
  return blocks.join('\n\n') + '\n'
}
