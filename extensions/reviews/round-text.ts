/** A checkout's review round as `tower x reviews thread` prints it for a worker: who is on each side, then each message. */
import { stamp } from './client/reviews.ts'
import { anchorOfRef, fieldOf, hiredOf, IGNORED_WORDS, ignoredOf, RESOLVED, resolvedBy, USER } from './client/rounds.ts'
import { tagOf } from '/lib/words.js'
import { threadId } from './client/reviews.ts'
import type { HomeMessage, Review } from './round-reads.ts'

const VERDICT_WORDS = new Set(['ship', 'fix first', 'rethink'])

const when = (at: string | number) => stamp(new Date(at))

/**
 * What a message's review field says, as words: its finding (`finding risk`), or its verdict, the heads it read and why it doesn't count
 * when it doesn't, a reviewer's hire, or that a field the tower ignored or no reviews verb wrote counts for nothing; none for a message with no field. `side`:
 * the author's side of its round, by worker key.
 */
export const fieldWords = (m: Pick<HomeMessage, 'w' | 'x' | 'via' | 'as' | 'blocks'>, side: ReadonlySet<string>): string[] => {
  const field = fieldOf(m)
  if (field && 'finding' in field) return [`finding ${field.finding}`]
  if (field && 'verdict' in field) {
    const counts = side.has(m.w) ? ": from the author's side, it doesn't count" : m.w === USER && field.verdict === 'ship' ? ": the user's ship doesn't count, only a hold" : ''
    return [`verdict ${field.verdict}${field.heads.length ? ` on ${field.heads.map((h) => `${h.repo} ${h.sha}`).join(', ')}` : ', every head'}${counts}`]
  }
  if (hiredOf(m)) return ["a reviewer's hire: the worker it reviews is on the author's side"]
  const ignored = ignoredOf(m)
  if (ignored) return [`x.reviews ignored, ${IGNORED_WORDS[ignored]}: not counted`]
  return m.x?.reviews !== undefined ? ['x.reviews not written by a reviews verb: not counted'] : []
}

/** What a message is beside its words: what it answers, its field, and its marks. */
const headOf = (m: HomeMessage, side: Set<string>): string => {
  const parts = [`m${m.n}`, m.author.name, when(m.at)]
  if (m.re !== undefined && m.re !== m.root) parts.push(`re m${m.re}`)
  parts.push(...fieldWords(m, side))
  const resolved = resolvedBy(m)
  if (resolved) parts.push(`resolved by ${resolved.by.name}`)
  for (const l of m.labels ?? []) if (l.word !== RESOLVED) parts.push(`label ${l.word}${VERDICT_WORDS.has(l.word) ? ' (a label, not a verdict: `tower x reviews verdict` gives one)' : ''}`)
  return parts.join(' · ')
}

const indent = (text: string, by = '  ') => text.split('\n').map((l) => by + l).join('\n')

const messageText = (m: HomeMessage, side: Set<string>): string => {
  const quotes = (m.refs ?? []).flatMap((r) => {
    const a = anchorOfRef(r)
    return a ? [`  ${a.repo}/${a.path} ${a.from === a.to ? `line ${a.from}` : `lines ${a.from}-${a.to}`}:${a.quote ? `\n${indent(a.quote.lines.join('\n'), '    | ')}` : ''}`] : []
  })
  return [headOf(m, side), ...quotes, indent(m.text)].join('\n')
}

export const roundText = (round: Review): string => {
  const since = round.start === undefined ? '' : ` Its branch was created ${when(round.start)}.`
  const sinceCut = round.start === undefined ? '' : ` since its branch was created ${when(round.start)}`
  const current = round.current
  const earlier = round.roots.filter((r) => r.m !== current?.root)
  const talkLine = round.talk ? ` Other talk at its home, no round: ${round.talk} thread${round.talk === 1 ? '' : 's'} no reviews verb opened, which no landing reads.` : ''
  const earlierLine = earlier.length ? ` Other rounds at its home: ${earlier.map((r) => `m${r.m} (${r.by}, ${when(r.at)}, ${r.replies} ${r.replies === 1 ? 'reply' : 'replies'}${r.ended ? `, ended: work ${r.ended}` : ''})`).join(', ')}.` : ''
  if (!current)
    return `No review round on checkout ${round.checkout}${sinceCut}.${earlierLine}${talkLine}${round.file ? ` Its review before rounds is the kept file ${tagOf(threadId(round.checkout))} (\`tower read ${tagOf(threadId(round.checkout))}\`), which no landing reads; the round's first note sources it.` : ''} \`tower x reviews note\` opens one, at ${round.home}.`
  const side = new Set(current.side.map((s) => s.w))
  const ignored = current.messages.filter((m) => ignoredOf(m))
  return [
    `Review of checkout ${round.checkout}: round m${current.root}, at ${round.home}.${since}${earlierLine}${talkLine}`,
    `The author's side: ${current.side.map((s) => `${s.name}${s.onDuty ? '' : ' (off duty)'}`).join(', ') || 'nobody yet'}.`,
    ...(ignored.length ? [`Not counted: ${ignored.length} x.reviews block${ignored.length === 1 ? '' : 's'} the tower ignored (${ignored.map((m) => `m${m.n}`).join(', ')}).`] : []),
    '',
    ...current.messages.map((m) => messageText(m, side)),
    '',
    'Answer a note with `tower x reviews note --re m<n>`; mark one resolved with `tower x reviews resolve m<n>`; give a verdict with `tower x reviews verdict <ship|fix first|rethink> <full SHA> …`.',
  ].join('\n')
}
