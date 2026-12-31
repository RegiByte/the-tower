import type { Clock } from './clock.ts'
import { apiError, isApiError, type ApiError, type CallCtx } from '/lib/extension.js'
import type { history } from './history.ts'
import { isBadKey, placeWords, subjectKey } from '/lib/board.js'

type Party = { name: string; w: string }
type Ref = { t: 'link'; href: string } | { t: 'message'; m: number; quote?: string } | { t: 'subject'; id: string; where?: string; quote?: string }
type View = {
  n: number; root: number; threadSize: number; re?: number; home: string; at: string; author: Party; text: string
  addressed?: Party[]; reached: Party[]; refs?: Ref[]
  reactions?: { emoji: string; by: Party[] }[]
  labels?: { word: string; by: Party; at: string; ref?: Ref }[]
  documents?: { home: string; word: string }[]
  subjects?: { key: string; kind: string; name: string; where?: string; gone?: string; link?: string; badges?: { label: string; hint?: string }[] }[]
}
type Page = { messages: View[]; names: Record<string, string> }
type History = ReturnType<typeof history>
export type Letter = { home: string; notice?: string; author: string; n: number; root: number; threadSize: number; direct: boolean; at: number; heading: string; text: string; notes: string[]; documents: { home: string; word?: string }[] }
export type Mail = { title?: string; lines: Letter[]; threads: Map<number, Letter[]> }

const reference = (r: Ref) => r.t === 'link' ? r.href :
  (r.t === 'message' ? 'm' + r.m : [r.id, r.where].filter(Boolean).join(' ')) + (r.quote ? ' “' + r.quote + '”' : '')

/** A source as the CLI says it: what it names, its place and where it is, whether it is gone, the words it quotes, then its key. */
const source = (r: Ref, subjects: View['subjects'] = []) => {
  if (r.t === 'link') return r.href
  const key = r.t === 'message' ? 'message:' + r.m : r.id
  const read = subjectKey(key)
  const view = isBadKey(read) ? undefined : subjects.find((s) => s.key === read.subject)
  const place = (!isBadKey(read) && placeWords(read)) || (r.t === 'subject' ? r.where : undefined)
  const name = view ? [view.name, place, view.where].filter(Boolean).join(', ') + (view.gone ? ' (gone: ' + view.gone + ')' : '') : key
  return [name + (r.quote ? ' “' + r.quote.replace(/\s*\n\s*/g, ' / ') + '”' : ''), key].join(' · ')
}
/** A link an extension claimed, as the CLI says it: its kind, its name and its first badge's words, that badge's hint's first line after. */
const claimed = (s: NonNullable<View['subjects']>[number]) => {
  const badge = s.badges?.[0]
  const hint = badge?.hint?.split('\n')[0]
  return s.kind.slice(s.kind.indexOf('.') + 1) + ': ' + [s.name, badge?.label].filter(Boolean).join(' ') + (hint ? ' · ' + hint : '')
}
const names = (people: Party[]) => people.map((p) => p.name).join(', ')

/** The words each message's review field says, by its number, as the reviews extension gives them; none while it doesn't run. */
type Fields = Record<string, string[]>

const fieldsOf = async (ctx: CallCtx, messages: View[]): Promise<Fields | ApiError> => {
  const read = ctx.deps.reviews?.read.fields
  if (!read || !messages.length) return {}
  const got = await read({}, { ids: messages.map((m) => m.n).join(',') }) as { fields: Fields } | ApiError
  return isApiError(got) ? got : got.fields
}

const letter = (m: View, home: string, clock: Clock, fields: Fields): Letter => ({
  author: m.author.name, n: m.n, threadSize: m.threadSize, direct: m.home.startsWith('inbox:'), root: m.root, at: Date.parse(m.at), text: m.text,
  home,
  heading: [m.author.name, m.home.startsWith('inbox:') && m.home !== 'inbox:' + m.author.w ? 'To ' + home : 'In ' + home, 'm' + m.n, m.re && 'reply to m' + m.re + ' in m' + m.root].filter(Boolean).join(' · '),
  notes: [
    ...(m.addressed ? ['To ' + names(m.addressed)] : []),
    ...(m.reached.length ? ['Reached ' + names(m.reached)] : []),
    ...(fields[m.n] ?? []),
    ...(m.refs ?? []).map((r) => 'Source: ' + source(r, m.subjects)),
    ...(m.subjects ?? []).filter((s) => s.link !== undefined).map(claimed),
    ...(m.reactions ?? []).map((r) => r.emoji + ' ' + names(r.by)),
    ...(m.labels ?? []).map((l) => [l.word, l.by.name, clock.day(Date.parse(l.at)), l.ref && reference(l.ref)].filter(Boolean).join(' · ')),
  ],
  documents: [...(m.home.startsWith('doc:') ? [{ home: m.home }] : []), ...(m.documents ?? []).map(({ home, word }) => ({ home, word }))],
})

const activity = async (ctx: CallCtx, clock: Clock, query: Record<string, string>) => {
  const lines: Letter[] = []
  let after = 0
  for (;;) {
    const page = await ctx.read('messaging/activity', {}, { ...query, after: String(after), limit: '500' }) as Page | ApiError
    if (isApiError(page)) return page
    const fields = await fieldsOf(ctx, page.messages)
    if (isApiError(fields)) return fields
    for (const m of page.messages) lines.push(letter(m, page.names[m.home], clock, fields))
    if (page.messages.length < 500) return lines
    after = page.messages.at(-1)!.n
  }
}

export const threadTitle = (root: Letter) => 'Thread m' + root.root + ' in ' + root.home

export const conversation = async (ctx: CallCtx, target: string, clock: Clock) => {
  const [worker, peer, extra] = target.split(',')
  const thread = /^m[1-9]\d*$/.test(target)
  if (!thread && (!/^@[^,\s]+$/.test(worker) || !peer || !/^@[^,\s]+$/.test(peer) || extra !== undefined))
    return apiError('invalid', 'Choose a thread by message number or two participants, e.g. @user,@REEF-24.')
  const lines = await activity(ctx, clock, thread ? { thread: target } : { worker, with: peer })
  if (isApiError(lines)) return thread && lines.code === 'not_found' ? apiError('not_found', 'No message ' + target) : lines
  if (!lines.length) return thread ? apiError('not_found', 'No message ' + target) : apiError('invalid', 'These participants have no direct messages together.')
  const root = lines[0]
  if (thread && target !== 'm' + root.root) return apiError('invalid', target + ' is a reply in m' + root.root)
  const topic = root.text.split(/[\n/`\[!]/, 1)[0].trim().split(/\s+/).slice(0, 5).join(' ').slice(0, 48)
  if (thread) for (const m of lines) m.heading = m.author
  const title = thread ? [threadTitle(root), topic].filter(Boolean).join(' · ') : worker + ' · ' + peer
  const callsign = (thread ? 'Thread ' + topic : title).match(/[\p{L}\p{N}_-]+/gu)!.join('-')
  return { title, callsign, lines, threads: new Map<number, Letter[]>() }
}

export const sessionMail = async (ctx: CallCtx, worker: string, selected: History, all: History, include: Set<string>, clock: Clock) => {
  const mail: Mail = { lines: [], threads: new Map() }
  if (!include.has('messages')) return mail
  const first = selected[0].n
  const next = all[selected.at(-1)!.n]
  const activityOf = await activity(ctx, clock, {
    worker,
    ...(first > 1 && { since: String(selected[0].turn.startedAt) }),
    ...(next && { until: String(next.turn.startedAt) }),
  })
  if (isApiError(activityOf)) return activityOf
  const chosen = new Set(selected.map((e) => e.n))
  const roots = new Set<number>()
  for (const m of activityOf.sort((a, b) => a.at - b.at)) {
    const turn = all.findLast((e) => e.turn.startedAt <= m.at) ?? all[0]
    if (!chosen.has(turn.n) || (!include.has('dms') && m.direct)) continue
    mail.lines.push(m)
    if (m.threadSize > 1) roots.add(m.root)
  }
  // Keep the first appearance order in both the document and its seal.
  const ordered = [...roots]
  const concurrency = 8
  for (let i = 0; i < ordered.length; i += concurrency) {
    const batch = ordered.slice(i, i + concurrency)
    const contexts = await Promise.all(batch.map((root) => activity(ctx, clock, { thread: 'm' + root })))
    for (const [j, context] of contexts.entries()) {
      if (isApiError(context)) return context
      mail.threads.set(batch[j], context)
    }
  }
  return mail
}

export const timeline = (mail: Mail, selected: History, i: number) => {
  const { turn } = selected[i]
  const start = i === 0 ? -Infinity : turn.startedAt
  const end = selected[i + 1]?.turn.startedAt ?? Infinity
  const lines = mail.lines.filter((m) => m.at >= start && m.at < end)
  const answer = turn.answeredAt ?? Infinity
  return {
    before: lines.filter((m) => m.at < turn.startedAt),
    steps: !lines.length ? turn.steps : [...turn.steps, ...lines.filter((m) => m.at >= turn.startedAt && m.at <= answer)].sort((a, b) => a.at - b.at),
    after: lines.filter((m) => m.at > answer),
  }
}
