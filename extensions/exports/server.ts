import { createHash } from 'node:crypto'
import { workerNamed } from '/lib/board.js'
import type { Brief } from '/lib/brief.js'
import { apiError, isApiError, type ApiError, type CallCtx, type Start } from '/lib/extension.js'
import { documentOf, placesOf, readsText, sealOf, shownFiles, shownIn, unsealed, type Document, type Found, type Shown } from './files.ts'
import { history, rowsOf } from './history.ts'
import { markdown } from './markdown.ts'

type Selection = { session: string; digest?: string; from?: number; through?: number; turns?: string; include?: string }
type Chosen = Selection & { documents?: string; seal?: string }
type Headline = { id: string; modifiedAt: number }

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
    const files = row.showings.flatMap((s) => s.handle ? [`${s.handle} ${s.target.slice(s.target.lastIndexOf('/') + 1)}`] : [])
    if (files.length) lines.push(`   documents: ${[...new Set(files)].join(' · ')}`)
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

/** The worker's turns as the selection names them, the index held to its digest. */
const selection = async (input: Selection, ctx: CallCtx) => {
  const result = await snapshot(input.session, ctx)
  if (isApiError(result)) return result
  // New turns may arrive while the picker is open. Keep the original bounds even for a whole-worker export.
  const entries = input.digest === undefined ? result.entries : result.entries.slice(0, Number(input.digest.split(':', 1)[0]))
  if (input.digest !== undefined && input.digest !== digestOf(result.session, entries)) return apiError('moved', 'The turn index changed. Reopen Export or run tower x exports turns again.')
  const selected = selectedTurns(entries, input)
  if (isApiError(selected)) return selected
  return { ...result, selected }
}

/** Each shown file as it is now, read only through its session's showing: the core answers an extension a text file's text, and lists every shown file that still exists with its modification time. */
const found = async (shown: Shown[], ctx: CallCtx) => {
  const times = new Map<string, number>()
  for (const id of new Set(shown.map((s) => s.session))) {
    const titles = await ctx.read('tower/titles/shown/<id>', { id }) as Headline[] | ApiError
    if (isApiError(titles)) return titles
    for (const t of titles) times.set(id + '\0' + t.id, t.modifiedAt)
  }
  const found = new Map<string, Found>()
  for (const s of shown) {
    const modifiedAt = times.get(s.session + '\0' + s.target)
    if (modifiedAt === undefined || !readsText(s.kind)) {
      found.set(s.handle, { modifiedAt })
      continue
    }
    const text = await ctx.read('tower/shown/<id>/<path>', { id: s.session, path: s.target })
    if (isApiError(text) && text.code === 'not_found') found.set(s.handle, {})
    else if (isApiError(text)) return text
    else found.set(s.handle, { modifiedAt, text: text as string })
  }
  return found
}

const inventory = async (shown: Shown[], ctx: CallCtx) => {
  const now = await found(shown, ctx)
  if (isApiError(now)) return now
  return shown.map((s) => ({ document: documentOf(s, now.get(s.handle)!), text: now.get(s.handle)!.text }))
}

const size = (bytes: number) => bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`

const documentLine = (d: Document) =>
  [`${d.handle}  ${d.where}  ${d.kind}  ${d.state === 'changed' ? 'changed (modified after it was shown)' : d.state}${d.selectable ? '' : d.state === 'missing' ? '' : ' (not exportable yet)'}`,
    `   shown ${d.showings.length}× · turns ${[...new Set(d.showings.map((s) => s.n))].join(', ')}${d.size === undefined ? '' : ' · ' + size(d.size)}${d.titles.length ? ' · ' + d.titles.map(excerpt).join(' / ') : ''}`,
    ...(d.dependencies?.length ? [`   relative images, not included: ${d.dependencies.join(', ')}`] : [])]

const documents = async (input: Selection, ctx: CallCtx) => {
  const result = await selection(input, ctx)
  if (isApiError(result)) return result
  const read = await inventory(shownIn(result.selected, placesOf(shownFiles(result.entries))), ctx)
  if (isApiError(read)) return read
  const docs = read.map((r) => r.document)
  const head = `${result.callsign} · ${result.session} · ${docs.length} documents shown in ${result.selected.length} turns`
  return {
    session: result.session, callsign: result.callsign, documents: docs,
    text: [head, ...docs.flatMap(documentLine)].join('\n'),
  }
}

/** The documents a selection asks for, each refused by name when it can't be exported: unknown, gone, or of a kind not yet written. */
const chosenDocuments = (asked: string | undefined, read: { document: Document; text?: string }[]) => {
  const handles = asked === undefined || asked === '' ? [] : asked.split(',')
  const byHandle = new Map(read.map((r) => [r.document.handle, r]))
  for (const h of handles) {
    const r = byHandle.get(h)
    if (!r) return apiError('invalid', `No document ${h} was shown in the selected turns. Run tower x exports documents <session> --turns … to list them.`)
    if (r.document.state === 'missing') return apiError('invalid', `${h} (${r.document.where}) is gone: it can't be exported.`)
    if (!r.document.selectable) return apiError('invalid', `${h} (${r.document.where}) is ${r.document.kind}, which exports can't include yet.`)
  }
  return read.filter((r) => handles.includes(r.document.handle))
}

const exportMarkdown = async (input: Chosen, ctx: CallCtx) => {
  const include = new Set((input.include ?? 'prompts,words,answers').split(','))
  for (const part of include) if (!categories.has(part)) return apiError('invalid', `Choose --include from ${[...categories].join(',')}.`)
  const result = await selection(input, ctx)
  if (isApiError(result)) return result
  const read = await inventory(shownIn(result.selected, placesOf(shownFiles(result.entries))), ctx)
  if (isApiError(read)) return read
  const chosen = chosenDocuments(input.documents, read)
  if (isApiError(chosen)) return chosen
  const seal = sealOf(chosen.map((c) => c.document))
  if (input.seal !== undefined && input.seal !== seal) {
    const where = new Map(read.map((r) => [r.document.handle, r.document.where]))
    const names = unsealed(input.seal, seal).map((h) => where.has(h) ? `${h} (${where.get(h)})` : h)
    return apiError('moved', `${names.join(', ')} changed since the preview. Preview again before saving.`)
  }
  return { filename: `${result.callsign}-${result.session}.md`, seal, text: markdown(result.callsign, result.selected, include, chosen) }
}

const start: Start = () => ({ verbs: { turns, documents, markdown: exportMarkdown } })
export default start
