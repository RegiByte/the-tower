import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import { workerNamed } from '/lib/board.js'
import { mediaTypeOf } from '/lib/files.js'
import type { Brief } from '/lib/brief.js'
import { apiError, isApiError, READ_BYTES_LIMIT, type ApiError, type CallCtx, type ReadBytes, type Start } from '/lib/extension.js'
import { documentOf, lastShown, nameOf, placesOf, readsText, sealOf, shownIn, unsealed, type Document, type Found as Stated, type Shown } from './files.ts'
import { assetSeal, imageRefs, overTotal, placeOf, versionOf, type Asset } from './assets.ts'
import { history, rowsOf } from './history.ts'
import { html, safeToken, TOKEN_NAMES, type Scheme } from './html.ts'
import { markdown } from './markdown.ts'

type Selection = { session: string; digest?: string; from?: number; through?: number; turns?: string; include?: string }
type Chosen = Selection & { documents?: string; seal?: string }
type Headline = { id: string; modifiedAt: number; size: number } | { id: string; refused: string }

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
  return { ...result, entries, selected }
}

/**
 * When each shown file was last modified and its size, read only through its session's showing: the core lists every
 * shown file that still exists with both, or why the tower may not look at it. A session whose list fails marks only
 * its own files.
 */
const stated = async (shown: Shown[], ctx: CallCtx) => {
  const lists = new Map<string, Map<string, Headline> | ApiError>()
  for (const id of new Set(shown.map((s) => s.session))) {
    const titles = await ctx.read('tower/titles/shown/<id>', { id }) as Headline[] | ApiError
    lists.set(id, isApiError(titles) ? titles : new Map(titles.map((t) => [t.id, t])))
  }
  return new Map(shown.map((s): [string, Stated] => {
    const listed = lists.get(s.session)!
    if (isApiError(listed)) return [s.handle, { error: `the tower's list of the files ${s.session} showed failed: ${listed.message}` }]
    const file = listed.get(s.target)
    if (!file) return [s.handle, {}]
    return [s.handle, 'refused' in file ? { error: file.refused } : { modifiedAt: file.modifiedAt, size: file.size }]
  }))
}

/** The shown files as they are now, by modification time alone: what a list of them needs, no file read. */
const listed = async (shown: Shown[], ctx: CallCtx) => {
  const now = await stated(shown, ctx)
  return shown.map((s) => documentOf(s, now.get(s.handle)!))
}

/** The chosen files as they are now, each text file's text read through its session's showing: what an export writes. */
const read = async (shown: Shown[], ctx: CallCtx) => {
  const now = await stated(shown, ctx)
  const big = oversized(shown, now)
  if (big) return big
  const out: { document: Document; text?: string }[] = []
  for (const s of shown) {
    let found = now.get(s.handle)!
    if (found.modifiedAt !== undefined && found.error === undefined && readsText(s.kind)) {
      const text = await ctx.read('tower/shown/<id>/<path>', { id: s.session, path: s.target })
      found = isApiError(text) ? (text.code === 'not_found' ? {} : { ...found, error: text.message }) : { ...found, text: text as string }
    }
    out.push({ document: documentOf(s, found), ...(found.text !== undefined && { text: found.text }) })
  }
  return out
}

/** The files the worker showed in the given turns, named and stated over the turns its digest bounds. */
const shownOf = (result: { entries: ReturnType<typeof history> }, turns: ReturnType<typeof history>) => {
  const last = lastShown(result.entries)
  return shownIn(turns, placesOf([...last.keys()], homedir()), last)
}

const sizeOf = (bytes: number) => bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`

const documentLine = (d: Document) =>
  [`${d.handle}  ${d.where}  ${d.kind}  ${d.state === 'changed' ? 'changed (modified after it was shown)' : d.state}${d.selectable || d.state === 'missing' || d.state === 'unreadable' ? '' : ' (not exportable yet)'}`,
    `   shown ${d.showings.length}× · ${turnsWord([...new Set(d.showings.map((s) => s.n))].join(', '))}${d.size === undefined ? '' : ' · ' + sizeOf(d.size)}${d.titles.length ? ' · ' + d.titles.map(excerpt).join(' / ') : ''}`,
    ...(d.problem ? [`   ${d.problem}`] : [])]

const documents = async (input: Selection, ctx: CallCtx) => {
  const result = await selection(input, ctx)
  if (isApiError(result)) return result
  const docs = await listed(shownOf(result, result.selected), ctx)
  const head = `${result.callsign} · ${result.session} · ${docs.length} documents shown in ${result.selected.length} turns`
  return {
    session: result.session, callsign: result.callsign, documents: docs,
    text: [head, ...docs.flatMap(documentLine)].join('\n'),
  }
}

/** `turn 5` for one turn, `turns 3, 6` or `turns 1-4,7` for more. */
const turnsWord = (list: string) => (/^\d+$/.test(list) ? `turn ${list}` : `turns ${list}`)

const rangeOf = ({ turns, from, through }: Selection) =>
  turns !== undefined ? turnsWord(turns) : from !== undefined || through !== undefined ? `turns ${from ?? 1}–${through ?? 'the last'}` : 'any turn'

/**
 * The documents a selection asks for, before any is read: each refused by name when it wasn't shown there or is of a
 * kind not yet written. `worker` is every file the worker showed, which names one shown only outside the selection.
 */
const asked = (handles: string | undefined, shown: Shown[], worker: Shown[], range: string) => {
  const byHandle = new Map(shown.map((s) => [s.handle, s]))
  const chosen = new Set<string>()
  for (const h of new Set(handles ? handles.split(',') : [])) {
    const s = byHandle.get(h)
    const elsewhere = worker.find((w) => w.handle === h)
    if (!s && elsewhere) return apiError('invalid', `${nameOf(elsewhere)} was not shown in ${range}. Choose it with the turns that show it.`)
    if (!s) return apiError('invalid', `This worker showed no document ${h}. Run tower x exports documents <session> to list them.`)
    if (s.kind === 'html') return apiError('invalid', `${nameOf(s)} is html, which exports can't include yet.`)
    chosen.add(h)
  }
  return shown.filter((s) => chosen.has(s.handle))
}

/** The most a chosen file may hold: its text goes whole into an export and its preview. */
const MAX_BYTES = 20 * 1024 * 1024

/** A chosen text file too large to export, refused by name before it is read, by the size the tower lists it with. */
const oversized = (shown: Shown[], now: ReadonlyMap<string, Stated>) => {
  const big = shown.find((s) => readsText(s.kind) && (now.get(s.handle)!.size ?? 0) > MAX_BYTES)
  return big && apiError('invalid', `${nameOf(big)} holds ${(now.get(big.handle)!.size! / 1024 / 1024).toFixed(1)} MB, more than the 20 MB an export takes from one file.`)
}

type Read = { document: Document; text?: string }[]

const unreadable = (read: Read) => {
  const d = read.find((r) => r.document.state === 'unreadable')?.document
  return d && apiError('unavailable', `${nameOf(d)} can't be read: ${d.problem}`)
}
const gone = (read: Read) => read.find((r) => r.document.state === 'missing')?.document

/** The chosen documents as read, each refused by name when it can't be written: unreadable or gone. */
const exportable = (read: Read) => {
  const d = gone(read)
  return unreadable(read) ?? (d ? apiError('invalid', `${nameOf(d)} is gone: it can't be exported.`) : read)
}

/** The chosen documents as read for a save after a preview: a file gone since then moved, like a changed one. */
const unmoved = (read: Read) => {
  const d = gone(read)
  return unreadable(read) ?? (d ? apiError('moved', `${nameOf(d)} is gone since the preview. Preview again before saving.`) : read)
}

/** The selection and the documents chosen in it as read now: what every writer of an export draws from. */
const projection = async (input: Chosen, ctx: CallCtx) => {
  const include = new Set((input.include ?? 'prompts,words,answers').split(','))
  for (const part of include) if (!categories.has(part)) return apiError('invalid', `Choose --include from ${[...categories].join(',')}.`)
  const result = await selection(input, ctx)
  if (isApiError(result)) return result
  const wanted = asked(input.documents, shownOf(result, result.selected), shownOf(result, result.entries), rangeOf(input))
  if (isApiError(wanted)) return wanted
  const now = wanted.length ? await read(wanted, ctx) : []
  if (isApiError(now)) return now
  const chosen = input.seal === undefined ? exportable(now) : unmoved(now)
  if (isApiError(chosen)) return chosen
  return { ...result, include, chosen, wanted, markdownName: `${result.callsign}-${result.session}.md` }
}

type Projection = Exclude<Awaited<ReturnType<typeof projection>>, ApiError>
type Sealed = { handle: string; version?: string; state: string; ref?: string }

/**
 * The seal of what an export wrote, refused as moved when the preview's seal differs: each entry named as a refusal
 * names it, an image by its ref and its report.
 */
const sealed = (p: Projection, entries: Sealed[], given: string | undefined) => {
  const seal = sealOf(entries)
  if (given === undefined || given === seal) return seal
  const byHandle = new Map(p.wanted.map((s) => [s.handle, s]))
  const refs = new Map(entries.flatMap((e) => e.ref === undefined ? [] : [[e.handle, e.ref]]))
  const named = (h: string) => {
    const [report] = h.split('~', 1)
    const s = byHandle.get(report)
    const doc = s ? nameOf(s) : report
    return h === report ? doc : `${refs.get(h) ?? 'an image'} in ${doc}`
  }
  return apiError('moved', `${unsealed(given, seal).map(named).join(', ')} changed since the preview. Preview again before saving.`)
}

type Embedded = Asset & { type?: string; bytes?: Uint8Array }

/** One image a report embeds, read through the report's showing when the shown read's rule serves it. */
const assetOf = async (report: Shown, ref: string, ctx: CallCtx): Promise<Embedded> => {
  const place = placeOf(report.target, ref)
  if (place.t !== 'file') return { ref, state: place.t }
  const read = await ctx.read('tower/shown/<id>/<path>', { id: report.session, path: place.file })
  if (isApiError(read)) return read.code === 'not_found' ? { ref, state: 'missing' } : { ref, state: 'refused' }
  const bytes = typeof read === 'string' ? new TextEncoder().encode(read) : (read as ReadBytes).bytes
  return { ref, state: 'available', size: bytes.byteLength, type: mediaTypeOf(place.file), bytes }
}

/** Each chosen markdown report's images, by the report's handle; a report that embeds none has no entry. */
const assetsOf = async (p: Projection, ctx: CallCtx) => {
  const found = new Map<string, Embedded[]>()
  for (const { document: d, text } of p.chosen) {
    if (d.kind !== 'markdown') continue
    const refs = imageRefs(text!)
    const s = p.wanted.find((w) => w.handle === d.handle)!
    if (refs.length) found.set(d.handle, await Promise.all(refs.map((ref) => assetOf(s, ref, ctx))))
  }
  return found
}

/** The images as a reply lists them: what each is, never its bytes or path. */
const listedAssets = (found: ReadonlyMap<string, Embedded[]>) =>
  Object.fromEntries([...found].map(([h, list]) => [h, list.map(({ ref, state, size }): Asset => ({ ref, state, ...(size !== undefined && { size }) }))]))

const markdownOf = (p: Projection) => markdown(p.callsign, p.selected, p.include, p.chosen)

const exportMarkdown = async (input: Chosen, ctx: CallCtx) => {
  const p = await projection(input, ctx)
  if (isApiError(p)) return p
  const seal = sealed(p, p.chosen.map((c) => c.document), input.seal)
  if (isApiError(seal)) return seal
  const assets = await assetsOf(p, ctx)
  return { filename: p.markdownName, seal, assets: listedAssets(assets), text: markdownOf(p) }
}

/** The design tokens a sender draws with, each refused by name unless the export knows it and its value is safe to inline. */
const tokensOf = (tokens: Record<string, string> | undefined) => {
  for (const [name, value] of Object.entries(tokens ?? {})) {
    if (!TOKEN_NAMES.has(name)) return apiError('invalid', `--${name} is no design token an export draws with: send only ${[...TOKEN_NAMES].join(', ')}.`)
    if (!safeToken(value)) return apiError('invalid', `--${name}'s value is no plain colour, font list or length an export can inline.`)
  }
  return tokens ?? {}
}

const dataUri = (type: string, bytes: Uint8Array) => `data:${type};base64,${Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64')}`

/** A chosen image too large to inline, refused by name before any is read, by the size the tower lists it with. */
const unembeddable = (p: Projection) => {
  const big = p.chosen.find((c) => c.document.kind === 'image' && (c.document.size ?? 0) > READ_BYTES_LIMIT)?.document
  return big && apiError('invalid', `${nameOf(big)} holds ${(big.size! / 1024 / 1024).toFixed(1)} MB, more than the ${READ_BYTES_LIMIT / 1024 / 1024} MB an HTML export inlines from one image.`)
}

/**
 * Each chosen image as a data: URI, its bytes read through its session's showing once, and sealed by those bytes: the
 * file then holds what its seal vouches for. One the tower won't read refused by name.
 */
const imagesOf = async (p: Projection, ctx: CallCtx) => {
  const images = new Map<string, string>()
  const versions = new Map<string, string>()
  for (const { document: d } of p.chosen.filter((c) => c.document.kind === 'image')) {
    const s = p.wanted.find((w) => w.handle === d.handle)!
    const read = await ctx.read('tower/shown/<id>/<path>', { id: s.session, path: s.target })
    if (isApiError(read)) return read.code === 'not_found' ? apiError('moved', `${nameOf(d)} is gone since it was listed. Preview again.`) : apiError('unavailable', `${nameOf(d)} can't be read: the tower would not read it.`)
    const { type, bytes } = read as ReadBytes
    images.set(d.handle, dataUri(type, bytes))
    versions.set(d.handle, versionOf(bytes))
  }
  return { images, versions }
}

/**
 * The reports whose images an export inlines, each refused by name unless it is a chosen markdown report, and the
 * export refused when one of their images can't be read: inlined, by report, as data: URIs by ref, and sealed.
 */
const inlinedOf = (p: Projection, opted: string | undefined, found: ReadonlyMap<string, Embedded[]>) => {
  const inlined = new Map<string, Map<string, string>>()
  const sealedAssets: Sealed[] = []
  const embedded: { name: string; size: number }[] = []
  for (const h of new Set(opted ? opted.split(',') : [])) {
    const d = p.chosen.find((c) => c.document.handle === h)?.document
    if (!d || d.kind !== 'markdown') return apiError('invalid', `${d ? nameOf(d) : h} is no markdown report chosen in this export: --assets takes the handles of chosen reports.`)
    const uris = new Map<string, string>()
    for (const a of found.get(h) ?? []) {
      if (a.state === 'refused') return apiError('unavailable', `${a.ref} in ${nameOf(d)} can't be inlined: the tower would not read it, because it holds more than ${READ_BYTES_LIMIT / 1024 / 1024} MB or may not be read. Leave the report's images out, or remove that image from it.`)
      if (a.state !== 'available') continue
      uris.set(a.ref, dataUri(a.type!, a.bytes!))
      sealedAssets.push({ ...assetSeal(h, a.ref, a.bytes!), ref: a.ref })
      embedded.push({ name: `${a.ref} in ${nameOf(d)}`, size: a.size! })
    }
    inlined.set(h, uris)
  }
  return { inlined, sealedAssets, embedded }
}

const exportHtml = async (input: Chosen & { assets?: string; scheme?: Scheme; tokens?: Record<string, string> }, ctx: CallCtx) => {
  const tokens = tokensOf(input.tokens)
  if (isApiError(tokens)) return tokens
  const p = await projection(input, ctx)
  if (isApiError(p)) return p
  const found = await assetsOf(p, ctx)
  const opted = inlinedOf(p, input.assets, found)
  if (isApiError(opted)) return opted
  const big = unembeddable(p)
  if (big) return big
  const images = p.chosen.flatMap(({ document: d }) => d.kind === 'image' ? [{ name: nameOf(d), size: d.size ?? 0 }] : [])
  const tooMuch = overTotal([...images, ...opted.embedded])
  if (tooMuch) return apiError('invalid', tooMuch)
  const read = await imagesOf(p, ctx)
  if (isApiError(read)) return read
  const { images: uris, versions } = read
  const documents = p.chosen.map(({ document: d }) => ({ ...d, version: versions.get(d.handle) ?? d.version }))
  const seal = sealed(p, [...documents, ...opted.sealedAssets], input.seal)
  if (isApiError(seal)) return seal
  const assets = listedAssets(found)
  const text = html({
    callsign: p.callsign, selected: p.selected, include: p.include, chosen: p.chosen, images: uris, assets, inlined: opted.inlined,
    markdown: markdownOf(p), markdownName: p.markdownName, scheme: input.scheme ?? 'light', tokens,
  })
  return { filename: `${p.callsign}-${p.session}.html`, seal, assets, text }
}

const start: Start = () => ({ verbs: { turns, documents, markdown: exportMarkdown, html: exportHtml } })
export default start
