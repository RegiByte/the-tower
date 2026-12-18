import { Marked } from 'marked'
import { langOf } from '/lib/files.js'
import { handleOf, type Document } from './files.ts'
import type { history } from './history.ts'

type History = ReturnType<typeof history>
type Step = History[number]['turn']['steps'][number]
type Chosen = { document: Document; text?: string }[]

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

/** Nested code loses list indentation and quote prefixes during lexing. Tag each escaped character by
 * its source offset so it can be restored inside code without matching a second copy in the prose. */
const message = (text: string) => {
  const tagged = text.replaceAll('\0', '\uFFFD').replace(/<|!(?=\[)/g, (ch, at) => (ch === '<' ? '&lt;' : '&#33;') + '\0' + at + '\0')
  const tokens = parser.lexer(tagged)
  const code = new Set<string>()
  parser.walkTokens(tokens, (token) => {
    if (token.type === 'code' || token.type === 'codespan') {
      for (const match of token.raw.matchAll(/\0(\d+)\0/g)) code.add(match[1])
    }
  })
  const body = tokens.map((token) => {
    if (token.type !== 'code') return token.raw
    // Close even a partial code block before the next speaker.
    const language = token.lang?.match(/^[a-zA-Z0-9_+#.-]+/)?.[0] ?? ''
    return '\n\n' + fenced(token.text, language) + '\n\n'
  }).join('').trimEnd()
  return body.replace(/(&lt;|&#33;)\0(\d+)\0/g, (_, entity, at) => code.has(at) ? text[Number(at)] : entity)
}

const anchorOf = (handle: string) => 'doc-' + handle

/** A showing's title that names no path: `tower show` titles a file by its path when given none of its own. */
const pathless = (title: string) => !/[\\/]/.test(title)

/** A link's text, kept from closing the link or opening markup. */
const plain = (text: string) => text.replace(/[\\[\]<>`*_&]/g, '\\$&')

const activity = (step: Step, include: ReadonlySet<string>, chosen: ReadonlySet<string>): string[] => {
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
      const handle = step.kind === 'file' ? handleOf(step.target) : undefined
      if (handle !== undefined && chosen.has(handle)) return ['### Shown ' + step.kind + when, '[' + plain(step.target.slice(step.target.lastIndexOf('/') + 1)) + '](#' + anchorOf(handle) + ')']
      if (!include.has('shown')) return []
      const title = step.title && pathless(step.title) ? [verbatim(step.title)] : []
      return ['### Shown ' + step.kind + when, ...title]
    }
  }
}

/** A markdown report's headings set below the level of the section that holds it, none deeper than six. Code is left alone. */
const demoted = (text: string, by: number) =>
  parser.lexer(text).map((token) => {
    if (token.type !== 'heading') return token.raw
    return '#'.repeat(Math.min(6, token.depth + by)) + ' ' + token.text.replace(/\n/g, ' ') + /\n*$/.exec(token.raw)![0]
  }).join('')

const plural = (n: number, one: string) => n + ' ' + one + (n === 1 ? '' : 's')

const appendix = ({ document: d, text }: Chosen[number]): string[] => {
  const turns = [...new Set(d.showings.map((s) => s.n))]
  const facts = [d.kind, 'shown ' + plural(d.showings.length, 'time') + ' in turn' + (turns.length === 1 ? ' ' : 's ') + turns.join(', '),
    ...(d.size === undefined ? [] : [d.size + ' bytes']),
    ...(d.state === 'changed' ? ['modified after it was shown: this is the file as it is now'] : [])]
  const blocks = ['<a id="' + anchorOf(d.handle) + '"></a>', '### ' + plain(d.where), '*' + facts.join(' · ') + '*']
  const titles = d.titles.filter(pathless)
  if (titles.length) blocks.push('Shown as ' + titles.map((t) => '“' + plain(t.replace(/\s+/g, ' ')) + '”').join(', '))
  if (d.kind === 'markdown') {
    if (d.dependencies?.length) blocks.push('Relative images this report uses, not included:', d.dependencies.map((dep) => '- ' + verbatim1(dep)).join('\n'))
    blocks.push(demoted(message(text!), 3))
  } else if (d.kind === 'text') blocks.push(fenced(text!.replace(/\n$/, ''), langOf(d.name)))
  else if (d.kind === 'image') blocks.push('*Image not embedded: Markdown carries text only.*')
  else blocks.push('*Not embedded: the tower reads a file\'s text for an export only for the text types it knows by extension, and ' + plain(d.name) + ' is not one of them.*')
  return blocks
}

/** Inline code holding any text, its fence longer than any backtick run inside. */
const verbatim1 = (text: string) => {
  let size = 1
  for (const run of text.matchAll(/`+/g)) size = Math.max(size, run[0].length + 1)
  const fence = '`'.repeat(size)
  return fence + ' ' + text.replace(/\n/g, ' ') + ' ' + fence
}

export const markdown = (callsign: string, selected: History, include: ReadonlySet<string>, chosen: Chosen): string => {
  const handles = new Set(chosen.map((c) => c.document.handle))
  const worker = speaker(callsign)
  const blocks = ['# ' + worker + ' · Tower session']
  const timing = include.has('timing')
  for (const [i, { n, turn, from }] of selected.entries()) {
    if (i && selected[i - 1].n + 1 !== n) blocks.push('*Intervening turns omitted.*')
    blocks.push('## Turn ' + n + (timing ? ' · ' + stamp(turn.startedAt) : ''))
    const heading = blocks.length
    if (include.has('prompts')) blocks.push('### ' + (from ? speaker(from) : 'User'), message(turn.prompt))
    for (const step of turn.steps) blocks.push(...activity(step, include, handles))
    if (include.has('answers')) {
      const when = timing && turn.answeredAt !== undefined ? ' · ' + stamp(turn.answeredAt) : ''
      blocks.push('### ' + worker + when)
      if (turn.answer !== undefined) blocks.push(message(turn.answer))
      if (turn.error !== undefined) blocks.push('**Turn failed**', verbatim(turn.error))
      else if (turn.answer === undefined) blocks.push('*No answer recorded.*')
    }
    if (blocks.length === heading) blocks.push('*No activity in the selected categories.*')
  }
  if (chosen.length) blocks.push('## Documents', ...chosen.flatMap(appendix))
  return blocks.join('\n\n') + '\n'
}
