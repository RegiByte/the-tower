import { apiError } from '/lib/extension.js'
import type { history } from './history.ts'
import type { Letter, Mail } from './messages.ts'

export type Section = { pin?: number; callsign: string; selected: ReturnType<typeof history>; include: ReadonlySet<string>; mail: Mail }
export const label = (s: Section) => s.mail.title ?? s.callsign
export const lettersOf = (mail: Mail) => [...mail.lines, ...[...mail.threads.values()].flat()].filter((m) => !m.notice)

export type Selection = {
  session: string; digest?: string; from?: number; through?: number; turns?: string; include?: string
  documents?: string; pin?: number; messages?: string
}

export const selectionOf = (spec: string) => {
  const [session, query] = spec.split(/\?(.*)/s)
  const options: Selection = { session }
  for (const [name, value] of new URLSearchParams(query)) {
    if (Object.hasOwn(options, name)) return apiError('invalid', 'Repeated source option ' + name)
    switch (name) {
      case 'pin': case 'from': case 'through':
        if (!/^[1-9]\d*$/.test(value)) return apiError('invalid', name + ' needs a positive number.')
        options[name] = Number(value)
        break
      case 'digest': case 'turns': case 'include': case 'messages': case 'documents':
        options[name] = value
        break
      default: return apiError('invalid', 'Unknown source option ' + name)
    }
  }
  return options
}

export const restrictions = (input: Selection, lines: Letter[]) => {
  const pin = input.pin ?? lines.at(-1)!.n
  const available = new Set(lines.filter((m) => m.n <= pin).map((m) => m.n))
  if (!available.has(pin)) return apiError('invalid', 'No message m' + pin + ' in ' + input.session)
  if (input.messages !== undefined && !/^[1-9]\d*(,[1-9]\d*)*$/.test(input.messages))
    return apiError('invalid', 'Choose message numbers separated by commas, e.g. messages=2,9.')
  const chosen = input.messages === undefined ? available : new Set(input.messages.split(',').map(Number))
  for (const n of chosen) if (!available.has(n)) return apiError('invalid', 'Choose messages in ' + input.session + ' through m' + pin)
  return { pin, chosen }
}

export type Limits = Map<number, { pin: number; chosen: Set<number> }>
export const omitted = 'Left out of this export.'

/** An explicit thread selection bounds the same thread in every worker timeline and its folded context. */
export const arrange = (sections: Section[], limits: Limits) => {
  const owners = new Map<number, number>()
  for (const [i, section] of sections.entries()) {
    const place = (lines: Letter[]) => lines.flatMap((m) => {
      const limit = limits.get(m.root)
      if (limit && m.n > limit.pin) return []
      const owner = owners.get(m.n)
      const notice = limit && !limit.chosen.has(m.n) ? omitted :
        owner === i + 1 ? 'Written above.' : owner ? 'Written in section ' + owner + '.' : undefined
      if (notice) return [{ ...m, heading: 'm' + m.n, notice, text: '', notes: [], documents: [] }]
      owners.set(m.n, i + 1)
      return [m]
    })
    const mail = section.mail
    mail.lines = place(mail.lines)
    for (const [root, thread] of mail.threads) {
      const context = place(thread)
      if (context.every((m) => m.notice)) mail.threads.delete(root)
      else mail.threads.set(root, context)
    }
  }
}

// Hints for the ledger only. A path-like word in prose can also be a route or code.
const localPath = /https?:\/\/\S+|(?<=^|[\s(<\['"`=:]|-[A-Za-z])(?:~\/|file:\/\/\/|\/(?:Users|home|private|var|tmp|opt|etc|usr|Volumes|Library|Applications|System|root|mnt|srv|nix|bin)\/)[^\s:<>"'`()\[\]]+/gu

export const pathHints = (value: string) => {
  const paths = new Set<string>()
  for (const match of value.matchAll(localPath)) {
    if (match[0].startsWith('http')) continue
    const before = value[match.index - 1]
    const end = before && '<`"\''.includes(before) ? value.indexOf(before === '<' ? '>' : before, match.index) : -1
    const quoted = end > 0 ? value.slice(match.index, end) : ''
    // Expand a quoted name with spaces only when it ends in a file extension on this line.
    paths.add(/^[^\r\n&|;]+\.[\w-]+$/u.test(quoted) ? quoted : match[0].replace(/[.,:;!?]+$/, ''))
  }
  return paths
}

export const writePaths = (names: Map<string, string>) => {
  const targets = [...names.keys()].sort((a, b) => b.length - a.length)
  return (section: Section) => {
    const shortenedPaths = new Set<string>()
    const paths = new Set<string>()
    const shorten = (value: string) => {
      let result = ''
      let start = 0
      for (let i = value.indexOf('/'); targets.length && i >= 0; i = value.indexOf('/', i + 1)) {
        if (i && !/[\s(<\['"`]/.test(value[i - 1])) continue
        const target = targets.find((path) => value.startsWith(path, i) &&
          /^(?:$|[\s)>\]'"`]|[.,:;!?]+(?:\s|$))/.test(value.slice(i + path.length)))
        if (!target) continue
        shortenedPaths.add(target)
        result += value.slice(start, i) + names.get(target)!
        start = i + target.length
        i = start - 1
      }
      return result + value.slice(start)
    }
    const write = (value: string) => {
      const result = shorten(value)
      for (const path of pathHints(result)) paths.add(path)
      return result
    }
    const { include, mail } = section
    if (mail.title) mail.title = write(mail.title)
    for (const m of lettersOf(mail)) {
      m.text = shorten(m.text)
      m.heading = write(m.heading)
      m.notes = m.notes.map(write)
      m.documents = m.documents.map((d) => ({ ...d, word: d.word && shorten(d.word) }))
    }
    for (const { turn } of section.selected) {
      if (include.has('prompts')) turn.prompt = write(turn.prompt)
      if (include.has('answers')) {
        if (turn.answer) turn.answer = write(turn.answer)
        if (turn.error) turn.error = write(turn.error)
      }
      for (const step of turn.steps) {
        if (step.t === 'tool' && include.has('tools') && step.line) step.line = write(step.line)
        if ((step.t === 'text' && include.has('words')) || (step.t === 'sent' && include.has('peers'))) step.text = write(step.text)
      }
    }
    return { paths, shortenedPaths }
  }
}
