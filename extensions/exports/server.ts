import { createHash } from 'node:crypto'
import { workerNamed } from '/lib/board.js'
import type { Brief } from '/lib/brief.js'
import { apiError, isApiError, type ApiError, type CallCtx, type Start } from '/lib/extension.js'
import { history, rowsOf } from './history.ts'
import { markdown } from './markdown.ts'

type Selection = { session: string; digest?: string; from?: number; through?: number; turns?: string; include?: string }

const snapshot = async (key: string, ctx: CallCtx) => {
  const cards = ctx.cards()
  const card = cards.find((c) => c.id === key) ?? workerNamed(cards, key)
  if (!card) return apiError('not_found', `No worker named ${key}. Use tower callsign <CALLSIGN> to find a session ID.`)
  const { id: session, callsign } = card
  const briefs = await ctx.read('tower/conversations/<id>', { id: session }) as Brief[] | ApiError
  if (isApiError(briefs)) return briefs
  const whole = await Promise.all(briefs.map((b) => b.earlier
    ? ctx.read('tower/conversations/<id>/<conversation>', { id: b.session.id, conversation: b.id }) as Promise<Brief | ApiError>
    : b))
  const complete: Brief[] = []
  for (const b of whole) {
    if (isApiError(b)) return b
    complete.push(b)
  }
  return { session, callsign, entries: history(complete, card) }
}

const digestOf = (session: string, entries: ReturnType<typeof history>) => {
  // Tool activity continues while a worker chooses turns, including the calls that export its own Brief.
  const index = entries.map(({ session, conversation, turn }) => [session, conversation, turn.startedAt, turn.prompt])
  const digest = createHash('sha256').update(JSON.stringify([session, index])).digest('hex')
  return entries.length + ':' + digest
}

const excerpt = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 100)

const turns = async ({ session: key }: Selection, ctx: CallCtx) => {
  const result = await snapshot(key, ctx)
  if (isApiError(result)) return result
  const { session, callsign, entries } = result
  const digest = digestOf(session, entries)
  const rows = rowsOf(entries)
  const lines = [`${callsign} · ${session} · ${rows.length} turns`, `--digest ${digest}`]
  for (const [i, row] of rows.entries()) {
    const prev = rows[i - 1]
    if (prev?.session !== row.session || prev.conversation !== row.conversation) lines.push('', `${row.session} · ${row.conversation}`)
    lines.push(`${row.n}  ${new Date(row.startedAt).toISOString()}  ${row.from ?? 'User'}  ${excerpt(row.prompt)}`,
      `   ${row.tools} calls · ${row.shown} shown · ${row.failed ? '(failed)' : row.answer === undefined ? '(no answer)' : excerpt(row.answer)}`)
  }
  return { session, callsign, digest, rows, text: lines.join('\n') }
}

const categories = new Set(['prompts', 'words', 'answers', 'tools', 'peers', 'timing', 'shown'])

const selectedTurns = (entries: ReturnType<typeof history>, { turns, from, through }: Selection) => {
  if (!entries.length) return apiError('invalid', 'This worker has no saved turns. Choose a worker with a Brief.')
  if (turns !== undefined && (from !== undefined || through !== undefined)) return apiError('invalid', 'Choose either --turns or --from and --through.')
  const selected = new Set<number>()
  for (const range of (turns ?? `${from ?? 1}-${through ?? entries.length}`).split(',')) {
    const match = /^([1-9]\d*)(?:-([1-9]\d*))?$/.exec(range)
    const first = Number(match?.[1])
    const last = Number(match?.[2] ?? first)
    if (!match || last < first || last > entries.length) return apiError('invalid', `Choose turns from 1 to ${entries.length}, e.g. --turns 1 or --turns 1-3,5.`)
    for (let n = first; n <= last; n++) selected.add(n)
  }
  return entries.filter(({ n }) => selected.has(n))
}

const exportMarkdown = async (input: Selection, ctx: CallCtx) => {
  const include = new Set((input.include ?? 'prompts,words,answers').split(','))
  for (const part of include) if (!categories.has(part)) return apiError('invalid', `Choose --include from ${[...categories].join(',')}.`)
  const result = await snapshot(input.session, ctx)
  if (isApiError(result)) return result
  // New turns may arrive while the picker is open. Keep the original bounds even for a whole-worker export.
  const entries = input.digest === undefined ? result.entries : result.entries.slice(0, Number(input.digest.split(':', 1)[0]))
  if (input.digest !== undefined && input.digest !== digestOf(result.session, entries)) return apiError('moved', 'The turn index changed. Reopen Export or run tower x exports turns again.')
  const selected = selectedTurns(entries, input)
  if (isApiError(selected)) return selected
  return { filename: `${result.callsign}-${result.session}.md`, text: markdown(result.callsign, selected, include) }
}

const start: Start = () => ({ verbs: { turns, markdown: exportMarkdown } })
export default start
