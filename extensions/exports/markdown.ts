import type { Clock } from './clock.ts'
import { createHash } from 'node:crypto'
import { Marked, type Token, type Tokens } from 'marked'
import { langOf } from '/lib/files.js'
import { handleOf, keptAs, pathless, type Document } from './files.ts'
import { label, type Section } from './sections.ts'
import type { history } from './history.ts'

import { timeline, type Letter } from './messages.ts'
type History = ReturnType<typeof history>
type Step = History[number]['turn']['steps'][number]
type Chosen = { document: Document; text?: string }[]
type Entry = Chosen[number]
/** What a chosen document's section of the appendix holds below its heading and facts. */
export type Body = (entry: Entry) => string[]

export const speaker = (name: string) => /^[\p{L}\p{N}_-]+$/u.test(name) ? name : 'Worker'

const fenced = (text: string, language: string) => {
  let size = 3
  for (const run of text.matchAll(/`+/g)) size = Math.max(size, run[0].length + 1)
  const fence = '`'.repeat(size)
  return fence + language + '\n' + text + '\n' + fence
}

const verbatim = (text: string) => fenced(text, '')
const parser = new Marked()

/** The offsets `\0<offset>\0` tags name inside code, in lexed text tagged so. */
const codeIn = (tokens: Token[]) => {
  const code = new Set<string>()
  parser.walkTokens(tokens, (token) => {
    if (token.type === 'code' || token.type === 'codespan') {
      for (const match of token.raw.matchAll(/\0(\d+)\0/g)) code.add(match[1])
    }
  })
  return code
}

/** Whether the character at `at` is escaped: an odd run of backslashes before it. */
const escaped = (text: string, at: number) => {
  let k = at
  while (k > 0 && text[k - 1] === '\\') k--
  return (at - k) % 2 === 1
}

/** A link label as marked matches it to a definition. */
const labelOf = (written: string) => written.replace(/\s+/g, ' ').trim().toLowerCase().toUpperCase().toLowerCase()

/**
 * Text whose link reference definitions resolve only within it: each defined label, outside code, prefixed by a hash
 * of the text, where it is defined and where it is used, so texts set in one document can't take each other's. A
 * shortcut or collapsed reference is written in full to carry the prefixed label. A footnote (`[^1]`) is left as written.
 */
const isolated = (text: string) => {
  const defined = new Set(Object.keys(parser.lexer(text).links))
  if (!defined.size) return text
  const prefix = 'r' + createHash('sha256').update(text).digest('hex').slice(0, 6) + '-'
  const tokens = parser.lexer(text.replace(/\[/g, (ch, at) => ch + '\0' + at + '\0'))
  const code = codeIn(tokens)
  const definitions = new Set<string>()
  parser.walkTokens(tokens, (token) => {
    const at = token.type === 'def' && /^\s*\[\0(\d+)\0/.exec(token.raw)
    if (at) definitions.add(at[1])
  })
  return text.replace(/\\[\s\S]|\[((?:\\[\s\S]|[^[\]\\])*)\](\[\])?/g, (whole, inner: string | undefined, collapsed: string | undefined, at: number) => {
    if (inner === undefined || code.has(String(at))) return whole
    const label = labelOf(inner)
    if (!defined.has(label) || label.startsWith('^')) return whole
    const prefixed = '[' + prefix + inner + ']'
    if (definitions.has(String(at))) return prefixed
    if (collapsed) return '[' + inner + ']' + prefixed
    if (text[at - 1] === ']' && !escaped(text, at - 1)) return prefixed
    const next = text[at + whole.length]
    if (next === '[' || next === '(') return whole
    return '[' + inner + ']' + prefixed
  })
}

/**
 * Words as an export writes them: raw HTML and images escaped, so nothing loads or runs, code left as written. A `<`
 * that opens a link's `<…>` destination stays, so the link is read as written and checked as any other.
 *
 * Nested code loses list indentation and quote prefixes during lexing. Tag each escaped character by its source offset
 * so it can be restored inside code without matching a second copy in the prose.
 */
export const message = (text: string) => {
  const tagged = text.replaceAll('\0', '\uFFFD').replace(/((?<=\]\([ \t]*|\]:[ \t]*)<)|<|!(?=\[)/g,
    (ch, opens: string | undefined, at: number) => (opens ? '<' : ch === '<' ? '&lt;' : '&#33;') + '\0' + at + '\0')
  const tokens = parser.lexer(tagged)
  const code = codeIn(tokens)
  const destinations = new Set<string>()
  parser.walkTokens(tokens, (token) => {
    const at = (token.type === 'link' || token.type === 'image' || token.type === 'def') && /^\0(\d+)\0/.exec(token.href)
    if (at) destinations.add(at[1])
  })
  const body = tokens.map((token) => {
    if (token.type !== 'code') return token.raw
    // Close even a partial code block before the next speaker.
    const language = token.lang?.match(/^[a-zA-Z0-9_+#.-]+/)?.[0] ?? ''
    return '\n\n' + fenced(token.text, language) + '\n\n'
  }).join('').trimEnd()
  return isolated(body.replace(/(&lt;|&#33;|<)\0(\d+)\0/g, (_, entity, at) =>
    code.has(at) || destinations.has(at) ? text[Number(at)] : entity === '<' ? '&lt;' : entity))
}

const anchorOf = (handle: string) => 'doc-' + handle

/** A link's text, kept from closing the link or opening markup. */
export const plain = (text: string) => text.replace(/[\\[\]<>`*_&]/g, '\\$&')

const bold = (text: string) => '**' + plain(text) + '**'

const activity = (step: Step, include: ReadonlySet<string>, chosen: ReadonlySet<string>, clock: Clock): string[] => {
  const timing = include.has('timing')
  const when = timing ? ' · ' + clock.exact(step.at) : ''
  switch (step.t) {
    case 'text':
      return include.has('words') ? ['*Intermediate words*' + when, message(step.text)] : []
    case 'sent':
      return include.has('peers') ? ['*Message to ' + plain(speaker(step.to.callsign)) + '*' + when, message(step.text)] : []
    case 'tool': {
      if (!include.has('tools')) return []
      const duration = timing && step.ms !== undefined ? ' · ' + step.ms + ' ms' : ''
      return ['*Tool · ' + step.outcome + '*' + when + duration, verbatim([step.tool, step.line].filter(Boolean).join(' '))]
    }
    case 'shown': {
      const handle = step.kind === 'file' ? handleOf(step.target) : undefined
      const label = '*Shown ' + step.kind + '*' + when
      if (handle !== undefined && chosen.has(handle)) return [label, '[' + plain(step.target.slice(step.target.lastIndexOf('/') + 1)) + '](#' + anchorOf(handle) + ')']
      if (!include.has('shown')) return []
      const title = step.title && pathless(step.title) ? [verbatim(step.title)] : []
      return [label, ...title]
    }
  }
}

const holdsHeading = (token: Token) => {
  let found = false
  parser.walkTokens([token], (t) => void (found ||= t.type === 'heading'))
  return found
}

const trailing = (raw: string) => /\n*$/.exec(raw)![0]

/** A list item's marker as written, its task box included, and the columns its continuation lines are indented by. */
const markerOf = (item: Tokens.ListItem) => {
  const [, marker, box = ''] = /^( *(?:[-*+]|\d{1,9}[.)])[ \t]+)(\[[ xX]\][ \t]+)?/.exec(item.raw)!
  return { lead: marker + (item.task ? box : ''), indent: ' '.repeat(columns(marker)) }
}

/** How many columns text takes, a tab reaching the next multiple of four as Markdown reads it. */
const columns = (text: string) => [...text].reduce((col, ch) => (ch === '\t' ? col + 4 - (col % 4) : col + 1), 0)

/**
 * A markdown report's headings set below the level of the section that holds it, none deeper than six, those in a quote
 * or a list item too. Code is left alone, and a quote or list that holds no heading keeps its text as written.
 */
const demoted = (text: string, by: number): string =>
  parser.lexer(text).map((token) => {
    if (token.type === 'heading') return '#'.repeat(Math.min(6, token.depth + by)) + ' ' + token.text.replace(/\n/g, ' ') + trailing(token.raw)
    if (!holdsHeading(token)) return token.raw
    if (token.type === 'blockquote') return demoted(token.text, by).split('\n').map((line) => (line ? '> ' + line : '>')).join('\n') + trailing(token.raw)
    if (token.type === 'list') {
      const items = (token as Tokens.List).items
      const written = items.map((item) => {
        const { lead, indent } = markerOf(item)
        const [first, ...rest] = demoted(item.text, by).split('\n')
        return lead + first + rest.map((line) => '\n' + (line ? indent + line : '')).join('') + trailing(item.raw)
      })
      return written.join('') + token.raw.slice(items.map((item) => item.raw).join('').length)
    }
    return token.raw
  }).join('')

const plural = (n: number, one: string) => n + ' ' + one + (n === 1 ? '' : 's')

/** A chosen document's section as it opens: its anchor, where it is, what it is, and the titles it was shown with. */
const sectionHead = (d: Document): string[] => {
  const turns = [...new Set(d.showings.map((s) => s.n))]
  const facts = [d.kind, d.kept ? plain(keptAs(d.kept)) : 'shown ' + plural(d.showings.length, 'time') + ' in turn' + (turns.length === 1 ? ' ' : 's ') + turns.join(', '),
    ...(d.size === undefined ? [] : [d.size + ' bytes']),
    ...(d.state === 'changed' ? ['modified after it was shown: this is the file as it is now'] : [])]
  const blocks = ['<a id="' + anchorOf(d.handle) + '"></a>', '### ' + plain(d.where), '*' + facts.join(' · ') + '*']
  const titles = d.titles.filter(pathless)
  if (titles.length) blocks.push((d.kept ? 'Titled ' : 'Shown as ') + titles.map((t) => '“' + plain(t.replace(/\s+/g, ' ')) + '”').join(', '))
  return blocks
}

/** A report's text, already escaped, set below its section's heading, after the relative images it uses that are `left` out. */
export const reportBlocks = (left: string[], escaped: string): string[] => [
  ...(left.length ? ['Relative images this report uses, not included:', left.map((dep) => '- ' + verbatim1(dep)).join('\n')] : []),
  demoted(escaped, 3),
]

/** A document as Markdown carries it: a report's text, a text file fenced, an image or any other file named only. */
export const textBody: Body = ({ document: d, text }) =>
  d.kind === 'markdown' ? reportBlocks(d.dependencies ?? [], message(text!))
    : d.kind === 'text' ? [fenced(text!.replace(/\n$/, ''), langOf(d.name))]
      : d.kind === 'image' ? ['*Image not embedded: Markdown carries text only.*']
        : d.kind === 'html' ? ['*A page: Markdown carries text only. A ZIP export carries the page, with the files it loads.*']
        : ['*Not embedded: the tower reads a file\'s text for an export only for the text types it knows by extension, and ' + plain(d.name) + ' is not one of them.*']

/** Inline code holding any text, its fence longer than any backtick run inside. */
const verbatim1 = (text: string) => {
  let size = 1
  for (const run of text.matchAll(/`+/g)) size = Math.max(size, run[0].length + 1)
  const fence = '`'.repeat(size)
  return fence + ' ' + text.replace(/\n/g, ' ') + ' ' + fence
}

/** The export written with `body` for each chosen document: its title, `lead`'s blocks under it, then the turns and the documents. */
export const writtenWith = (body: Body, letterBody: (m: Letter) => string) => (sections: Section[], title: string, user: string, chosen: Chosen, lead: string[], clock: Clock): string => {
  const handles = new Set(chosen.map((c) => c.document.handle))
  const blocks = ['# ' + plain(title), ...lead]
  if (sections.length > 1) blocks.push('## Contents', sections.map((section, i) => (i + 1) + '. ' + plain(label(section))).join('\n'))
  for (const [index, section] of sections.entries()) {
    const { callsign, mail, selected, include } = section
    const worker = speaker(callsign)
    if (sections.length > 1) blocks.push('## ' + (index + 1) + '. ' + plain(label(section)))
    const post = (m: Letter) => m.notice ? [m.heading + ' · ' + m.notice] : [bold(m.heading) + ' · ' + clock.day(m.at), letterBody(m), ...m.notes.map(plain)]
    if (!selected.length) blocks.push(...mail.lines.flatMap(post))
    const timing = include.has('timing')
    for (const [i, { n, turn, from }] of selected.entries()) {
      if (i && selected[i - 1].n + 1 !== n) blocks.push('*Intervening turns omitted.*')
      const line = timeline(mail, selected, i)
      blocks.push(...line.before.flatMap(post))
      blocks.push('Turn ' + n + (timing ? ' · ' + clock.day(turn.startedAt) : ''))
      const heading = blocks.length
      if (include.has('prompts')) blocks.push(bold(from ? speaker(from) : user), ...(turn.origin === 'notice' ? [] : [message(turn.prompt)]))
      for (const step of line.steps) blocks.push(...('t' in step ? activity(step, include, handles, clock) : post(step)))
      if (include.has('answers')) {
        const when = timing && turn.answeredAt !== undefined ? ' · ' + clock.after(turn.startedAt, turn.answeredAt) : ''
        blocks.push(bold(worker) + when)
        if (turn.answer !== undefined) blocks.push(message(turn.answer))
        if (turn.error !== undefined) blocks.push('**Turn failed**', verbatim(turn.error))
        else if (turn.answer === undefined) blocks.push('*No answer recorded.*')
      }
      blocks.push(...line.after.flatMap(post))
      if (blocks.length === heading) blocks.push('*No activity in the selected categories.*')
    }
    for (const [root, thread] of mail.threads) {
      if (thread.length) blocks.push('<details><summary>Thread m' + root + '</summary>', ...thread.flatMap(post), '</details>')
    }
  }
  if (chosen.length) blocks.push('## Documents', ...chosen.flatMap((entry) => [...sectionHead(entry.document), ...body(entry)]))
  return blocks.join('\n\n') + '\n'
}

/** The Markdown export: text only. */
export const markdown = writtenWith(textBody, (m) => message(m.text))
