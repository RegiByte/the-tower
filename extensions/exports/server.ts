import { createHash } from 'node:crypto'
import { constants, open } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import { workerNamed, type Board, type FloorCollection, type FloorItem } from '/lib/board.js'
import { designCss } from '/lib/design.js'
import { mediaTypeOf } from '/lib/files.js'
import type { Brief } from '/lib/brief.js'
import { apiError, isApiError, READ_BYTES_LIMIT, type ApiError, type CallCtx, type Config, type ReadBytes, type Start, type StartCtx } from '/lib/extension.js'
import { documentOf, keptAs, keptDocumentOf, keptHandleOf, kindOf, lastShown, nameOf, placesOf, readsText, sealOf, shownIn, unsealed, type Document, type Found as Stated, type Kept, type KeptPlace, type Kind, type Shown, type Wanted } from './files.ts'
import { assetSeal, drawnRefs, realInside, EMBED_TOTAL_LIMIT, overTotal, placeOf, sniffed, versionOf, type Asset } from './assets.ts'
import { conversation, sessionMail, threadTitle, type Mail } from './messages.ts'
import { history, rowsOf } from './history.ts'
import { clockOf, type Clock } from './clock.ts'
import { html, safeToken, TOKEN_NAMES, type Scheme } from './html.ts'
import { markdown, plain } from './markdown.ts'
import { belowReport, bundledLetter, bundleMarkdown, carriedPath } from './bundle.ts'
import { datable, zip } from './zip.ts'
import { bare, mapped, placeIn, scannable, scanOf, type Directive, type Load } from './pages.ts'
import { embedPage, moduleEntries, NO_MODULES, type Carried, type LeftBehind } from './embed.ts'
import { bundleModules } from './modules.ts'
import { creditHtml, creditMarkdown, webUrlOf, type Credit, type Origin } from './credit.ts'
import { arrange, label, lettersOf, omitted, type Limits, pathHints, restrictions, selectionOf, writePaths, type Section, type Selection } from './sections.ts'

type Chosen = Selection & { sources?: string[]; paths?: 'names' | 'full'; title?: string; seal?: string; zone?: string; locale?: string; at?: number; attribution?: boolean }
type Headline = { id: string; modifiedAt: number; size: number } | { id: string; refused: string }
/** An item of a collection as a list of them names it: its title, from its text or its tag. */
type ItemHeadline = { id: string; title: string }

const snapshot = async (key: string, ctx: CallCtx) => {
  const cards = ctx.cards()
  const card = cards.find((c) => c.id === key) ?? workerNamed(cards, key)
  if (!card) return apiError('not_found', `No worker named ${key}. Use tower callsign <CALLSIGN> to find a session ID.`)
  const { id: session, callsign, project } = card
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
  return { session, callsign, project, worker: card.lineage[0].id, entries: history(complete, card) }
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
  const user = await userOf(ctx)
  if (isApiError(user)) return user
  const digest = digestOf(session, entries)
  const rows = rowsOf(entries)
  const lines = [`${callsign} · ${session} · ${rows.length} turns`, `--digest ${digest}`]
  for (const [i, row] of rows.entries()) {
    const prev = rows[i - 1]
    if (prev?.session !== row.session || prev.conversation !== row.conversation) lines.push('', `${row.session} · ${row.conversation}`)
    lines.push(`${row.n}  ${new Date(row.startedAt).toISOString()}  ${row.from ?? user}  ${excerpt(row.prompt)}`,
      `   ${row.tools} calls · ${row.shown} shown · ${row.failed ? '(failed)' : row.answer === undefined ? '(no answer)' : excerpt(row.answer)}`)
    const files = row.showings.flatMap((s) => s.handle ? [`${s.handle} ${s.target.slice(s.target.lastIndexOf('/') + 1)}`] : [])
    if (files.length) lines.push(`   documents: ${[...new Set(files)].join(' · ')}`)
  }
  return { session, callsign, worker: result.worker, digest, rows, text: lines.join('\n') }
}

const categories = new Set(['prompts', 'words', 'answers', 'tools', 'peers', 'timing', 'shown', 'messages', 'dms', 'attachments', 'artifacts'])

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
  return { ...result, entries, selected, all: result.entries }
}

/**
 * When each shown file was last modified and its size, read only through its session's showing: the core lists every
 * shown file that still exists with both, or why the tower may not look at it. A session whose list fails marks only
 * its own files.
 */
const stated = async (wanted: Wanted[], ctx: CallCtx) => {
  const shown = wanted.filter((w): w is Shown => !('kept' in w))
  const lists = new Map<string, Map<string, Headline> | ApiError>()
  for (const id of new Set(shown.map((s) => s.session))) {
    const titles = await ctx.read('tower/titles/shown/<id>', { id }) as Headline[] | ApiError
    lists.set(id, isApiError(titles) ? titles : new Map(titles.map((t) => [t.id, t])))
  }
  const board = ctx.board()
  return new Map(wanted.map((s): [string, Stated] => {
    if ('kept' in s) {
      const item = itemNow(board, s.kept)
      return [s.handle, item ? { modifiedAt: item.modifiedAt, size: item.size } : {}]
    }
    const listed = lists.get(s.session)!
    if (isApiError(listed)) return [s.handle, { error: `the tower's list of the files ${s.session} showed failed: ${listed.message}` }]
    const file = listed.get(s.target)
    if (!file) return [s.handle, {}]
    return [s.handle, 'refused' in file ? { error: file.refused } : { modifiedAt: file.modifiedAt, size: file.size }]
  }))
}

/** A document as it is now: a shown file against its last showing, a kept item as kept. */
const documentFor = (w: Wanted, found: Stated) => ('kept' in w ? keptDocumentOf(w, found) : documentOf(w, found))

/** The documents as they are now, by modification time alone: what a list of them needs, no file read. */
const listed = async (wanted: Wanted[], ctx: CallCtx) => {
  const now = await stated(wanted, ctx)
  return wanted.map((s) => documentFor(s, now.get(s.handle)!))
}

/**
 * A file a document names, or the document itself, read through what serves it: a shown file's session's showing, or a
 * kept item's collection, which serves only the items beside it (`besideOf` says whether a file is one). The collection
 * serves an id from the store before an extension's folder, so beside a contributed item a sibling the user also keeps
 * under that id is read as the user's copy: the collection's item of that name, as every reader of it gets it.
 */
const readOf = (w: Wanted, file: string, ctx: CallCtx) =>
  'kept' in w
    ? ctx.read('tower/collection/<project>/<collection>/<item>', { project: w.kept.project, collection: w.kept.collection, item: path.basename(file) })
    : ctx.read('tower/shown/<id>/<path>', { id: w.session, path: file })

/**
 * Whether a file a document names may be read beside it: a shown file's when its real path is inside the document's
 * real folder (undefined when it isn't there), a kept item's when it is another item of its collection.
 */
const besideOf = async (w: Wanted, file: string) => ('kept' in w ? path.dirname(file) === path.dirname(w.target) : realInside(w.target, file))

/** The chosen documents as they are now, each text file's text read through what serves it: what an export writes. */
const read = async (wanted: Wanted[], ctx: CallCtx) => {
  const now = await stated(wanted, ctx)
  const big = oversized(wanted, now)
  if (big) return big
  const out: { document: Document; text?: string }[] = []
  for (const s of wanted) {
    let found = now.get(s.handle)!
    if (found.modifiedAt !== undefined && found.error === undefined && readsText(s.kind)) {
      const text = await readOf(s, s.target, ctx)
      found = isApiError(text) ? (text.code === 'not_found' ? {} : { ...found, error: text.message }) : { ...found, text: text as string }
    }
    out.push({ document: documentFor(s, found), ...(found.text !== undefined && { text: found.text }) })
  }
  return out
}

/** The files the worker showed in the given turns, named and stated over the turns its digest bounds. */
const shownOf = (result: { entries: ReturnType<typeof history> }, turns: ReturnType<typeof history>) => {
  const last = lastShown(result.entries)
  return shownIn(turns, placesOf([...last.keys()], homedir()), last)
}

/** The project the core's reads name a tower-wide collection by. */
const TOWER_WIDE = '_tower'

/** Every kept item the board lists, on every floor and tower-wide, with its collection. */
const itemsOn = (board: Board) => [
  ...board.floors.flatMap((f) => f.collections.flatMap((c) => c.items.map((item) => ({ project: f.id, collection: c, item })))),
  ...board.collections.flatMap((c) => c.items.map((item) => ({ project: TOWER_WIDE, collection: c, item }))),
]

type OnBoard = ReturnType<typeof itemsOn>[number]

const placeOfItem = ({ project, collection, item }: OnBoard): KeptPlace =>
  ({ project, collection: collection.id, id: item.id, tag: item.tag, ...(item.keptBy && { by: item.keptBy.callsign }) })

/** A kept item as the board lists it now, or none once it is no longer kept. */
const itemNow = (board: Board, k: KeptPlace): FloorItem | undefined =>
  itemsOn(board).find((x) => x.project === k.project && x.collection.id === k.collection && x.item.id === k.id)?.item

/** Its file: the store's, or the folder of the extension that contributes it. */
const fileOf = (c: FloorCollection, item: FloorItem) => `${item.from ? c.sources![item.from] : c.dir}/${item.id}`

/**
 * Whether a word names a kept item: its handle, its tag, `<collection>/<id>` on the worker's floor or tower-wide, or
 * `<floor>/<collection>/<id>` anywhere.
 */
const namesKept = (k: KeptPlace, word: string, project: string) =>
  word === keptHandleOf(k) || word === k.tag || word === `${k.project}/${k.collection}/${k.id}`
  || (word === `${k.collection}/${k.id}` && (k.project === project || k.project === TOWER_WIDE))

/** A kept item as an export offers it, titled as its collection's list titles it, named without its floor on the worker's floor and tower-wide. */
const keptOf = (x: OnBoard, project: string, title: string | undefined): Kept => {
  const k = placeOfItem(x)
  const mediaType = mediaTypeOf(x.item.id)
  return {
    kept: k, handle: keptHandleOf(k), kind: kindOf(mediaType), mediaType, target: fileOf(x.collection, x.item), name: x.item.id,
    where: k.project === project || k.project === TOWER_WIDE ? `${k.collection}/${k.id}` : `${k.project}/${k.collection}/${k.id}`, titles: title ? [title] : [], showings: [],
  }
}

/** The kept items given, each titled as its collection's list titles it, read once per collection. */
const keptAll = async (found: OnBoard[], project: string, ctx: CallCtx) => {
  const titles = new Map<string, Map<string, string>>()
  for (const key of new Set(found.map((x) => `${x.project}/${x.collection.id}`))) {
    const [p, c] = key.split('/')
    const list = await ctx.read('tower/titles/collection/<project>/<collection>', { project: p, collection: c }) as ItemHeadline[] | ApiError
    titles.set(key, new Map(isApiError(list) ? [] : list.map((h) => [h.id, h.title])))
  }
  return found.map((x) => keptOf(x, project, titles.get(`${x.project}/${x.collection.id}`)!.get(x.item.id)))
}

/** The items a worker kept, in any of its sessions, as the board's `keptBy` says. */
const keptByWorker = (board: Board, sessions: ReadonlySet<string>) => itemsOn(board).filter((x) => x.item.keptBy && sessions.has(x.item.keptBy.session))

/** The kept items a word names: one, or none once it is no longer kept, or several a tag shares. */
const keptHits = (board: Board, word: string, project: string) => itemsOn(board).filter((x) => namesKept(placeOfItem(x), word, project))

/** The kept item a word names, refused by name when it names none or several. */
const keptNamed = (board: Board, word: string, project: string) => {
  const hits = keptHits(board, word, project)
  if (hits.length === 1) return hits[0]
  if (!hits.length) return apiError('invalid', `No document or kept item is named ${word}. Run tower x exports documents <session> to list the documents, tower kept to list kept items.`)
  return apiError('invalid', `${word} names ${hits.length} kept items: ${hits.map((x) => `${x.project}/${x.collection.id}/${x.item.id}`).join(', ')}. Name one as <floor>/<collection>/<id>.`)
}

const sizeOf = (bytes: number) => bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`

const documentLine = (d: Document) =>
  [`${d.handle}  ${d.where}  ${d.kind}  ${d.state === 'changed' ? 'changed (modified after it was shown)' : d.state}${d.selectable || d.state === 'missing' || d.state === 'unreadable' ? '' : ' (not exportable yet)'}`,
    `   ${d.kept ? keptAs(d.kept) : `shown ${d.showings.length}× · ${turnsWord([...new Set(d.showings.map((s) => s.n))].join(', '))}`}${d.size === undefined ? '' : ' · ' + sizeOf(d.size)}${d.titles.length ? ' · ' + d.titles.map(excerpt).join(' / ') : ''}`,
    ...(d.problem ? [`   ${d.problem}`] : [])]

/** The sessions of the worker's turns, the one it runs now among them: where it kept what it kept. */
const sessionsOf = (result: { session: string; entries: ReturnType<typeof history> }) => new Set([result.session, ...result.entries.map((e) => e.session)])

const documents = async (input: Selection & { documents?: string }, ctx: CallCtx) => {
  const result = await selection(input, ctx)
  if (isApiError(result)) return result
  const shown = await listed(shownOf(result, result.selected), ctx)
  const board = ctx.board()
  const found = new Map(keptByWorker(board, sessionsOf(result)).map((x) => [keptHandleOf(placeOfItem(x)), x]))
  // A list names what is kept now: an item named once and no longer kept (a draft sent since) is left out, not refused.
  for (const word of new Set(input.documents ? input.documents.split(',') : [])) {
    if (!keptHits(board, word, result.project).length) continue
    const x = keptNamed(board, word, result.project)
    if (isApiError(x)) return x
    found.set(keptHandleOf(placeOfItem(x)), x)
  }
  const kept = await listed(await keptAll([...found.values()], result.project, ctx), ctx)
  const head = `${result.callsign} · ${result.session} · ${shown.length} documents shown in ${result.selected.length} turns · ${kept.length} kept items`
  return {
    session: result.session, callsign: result.callsign, documents: [...shown, ...kept],
    text: [head, ...shown.flatMap(documentLine), ...(kept.length ? ['', 'Kept items:', ...kept.flatMap(documentLine)] : [])].join('\n'),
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
const asked = async (handles: string | undefined, shown: Shown[], worker: Shown[], range: string, project: string, ctx: CallCtx) => {
  const byHandle = new Map(shown.map((s) => [s.handle, s]))
  const chosen = new Set<string>()
  const kept = new Map<string, OnBoard>()
  for (const h of new Set(handles ? handles.split(',') : [])) {
    const s = byHandle.get(h)
    const elsewhere = worker.find((w) => w.handle === h)
    if (!s && elsewhere) return apiError('invalid', `${nameOf(elsewhere)} was not shown in ${range}. Choose it with the turns that show it.`)
    if (!s && /^d[0-9a-f]{7}$/.test(h)) return apiError('invalid', `This worker showed no document ${h}. Run tower x exports documents <session> to list them.`)
    if (s) {
      chosen.add(h)
      continue
    }
    const x = keptNamed(ctx.board(), h, project)
    if (isApiError(x)) return x
    kept.set(keptHandleOf(placeOfItem(x)), x)
  }
  return [...shown.filter((s) => chosen.has(s.handle)), ...await keptAll([...kept.values()], project, ctx)]
}

/** The most a chosen file may hold: its text goes whole into an export and its preview. */
const MAX_BYTES = 20 * 1024 * 1024

/** A chosen text file too large to export, refused by name before it is read, by the size the tower lists it with. */
const oversized = (shown: Wanted[], now: ReadonlyMap<string, Stated>) => {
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

/** The user's name, as the config gives it: none when it names no one. */
const configuredName = async (ctx: CallCtx) => {
  const config = await ctx.read('tower/config') as Config | ApiError
  return isApiError(config) ? config : { name: config.user?.name }
}

/** Who wrote the prompts no peer sent, as the config names the user. */
const userOf = async (ctx: CallCtx) => {
  const user = await configuredName(ctx)
  return isApiError(user) ? user : user.name ?? 'User'
}

const source = async (input: Chosen, include: Set<string>, ctx: CallCtx, clock: Clock) => {
  if (/^m[0-9]+$|^@/.test(input.session)) {
    if (input.turns || input.from || input.through || input.digest) return apiError('invalid', 'Choose turns only on a worker.')
    const mail = await conversation(ctx, input.session, clock)
    if (isApiError(mail)) return mail
    return { callsign: mail.callsign, session: 'm' + mail.lines[0].n, selected: [], entries: [], project: TOWER_WIDE, mail }
  }
  const result = await selection(input, ctx)
  if (isApiError(result)) return result
  const mail = await sessionMail(ctx, result.worker, result.selected, result.all, include, clock)
  return isApiError(mail) ? mail : { ...result, mail }
}

/** Attachments are links to kept files in Messages. Only exact paths on the board can travel. */
const attachmentsOf = (mail: Mail, board: Board) => {
  const text = lettersOf(mail).map((m) => m.text).join('\n')
  return itemsOn(board).filter(({ collection, item }) => {
    if (collection.id !== 'comms.attachments') return false
    const file = fileOf(collection, item)
    return text.includes('](' + file + ')') || text.includes('](<' + file + '>)')
  })
}

/**
 * The selection and the documents chosen in it as read now, the moments written in the sender's clock, and where the
 * export came from unless the sender leaves that out: what every writer of an export draws from. `at`, the moment it
 * says it was made, is the preview's for a save after one, so the save writes the same text.
 */
const projection = async (input: Chosen, ctx: CallCtx, origin: Origin) => {
  const clock = clockFor(input.zone, input.locale)
  if (isApiError(clock)) return clock
  const specs = [input.session, ...(input.sources ?? [])]
  const sections: (Section & { project: string })[] = []
  const limits: Limits = new Map()
  const wanted: Wanted[] = []
  const origins = new Map<string, number[]>()
  const add = (file: Wanted, i: number) => {
    const seen = origins.get(file.handle)
    if (!seen) {
      wanted.push(file)
      origins.set(file.handle, [i])
    } else if (!seen.includes(i)) seen.push(i)
  }
  let first
  for (const [i, spec] of specs.entries()) {
    const options = selectionOf(spec)
    if (isApiError(options)) return options
    const pick = i ? options : { ...input, ...options }
    const include = new Set((pick.include ?? 'prompts,words,answers').split(','))
    for (const part of include) if (!categories.has(part)) return apiError('invalid', `Choose --include from ${[...categories].join(',')}.`)
    const result = await source(pick, include, ctx, clock.format)
    if (isApiError(result)) return result
    first ??= result
    let pin
    if (/^m\d+$/.test(pick.session)) {
      const root = result.mail.lines[0].root
      if (limits.has(root)) return apiError('invalid', 'Repeated thread m' + root)
      const limit = restrictions(pick, result.mail.lines)
      if (isApiError(limit)) return limit
      limits.set(root, limit)
      pin = limit.pin
      if (!limit.chosen.has(root)) {
        result.mail.title = threadTitle(result.mail.lines[0])
        result.callsign = 'Thread'
      }
    } else if (pick.pin !== undefined || pick.messages !== undefined) return apiError('invalid', 'Choose message numbers and pins only on a thread.')
    if ((include.has('attachments') || include.has('artifacts') || include.has('dms')) && result.selected.length && !include.has('messages'))
      return apiError('invalid', 'Add messages to --include to choose message options.')
    const files = await asked(pick.documents, shownOf(result, result.selected), shownOf(result, result.entries), rangeOf(pick), result.project, ctx)
    if (isApiError(files)) return files
    for (const file of files) add(file, i)
    sections.push({ project: result.project, pin, callsign: result.callsign, selected: structuredClone(result.selected), mail: result.mail, include })
  }
  arrange(sections, limits)
  for (const [i, section] of sections.entries()) {
    if (section.include.has('attachments')) {
      for (const x of attachmentsOf(section.mail, ctx.board())) add(keptOf(x, TOWER_WIDE, undefined), i)
    }
  }
  const now = wanted.length ? await read(wanted, ctx) : []
  if (isApiError(now)) return now
  const chosen = input.seal === undefined ? exportable(now) : unmoved(now)
  if (isApiError(chosen)) return chosen
  const named = await configuredName(ctx)
  if (isApiError(named)) return named
  const at = input.at ?? Date.now()
  const credit: Credit | undefined = input.attribution === false ? undefined : { ...origin, user: named.name, at }
  const { callsign, session } = first!
  const places = placesOf(chosen.flatMap(({ document: d }) => d.kept ? [] : [d.target]), homedir())
  for (const { document: d } of chosen) {
    if (!d.kept) d.where = input.paths === 'full' ? d.target : places.get(d.target)!
  }
  return { callsign, session, sections, origins, title: input.title, full: input.paths === 'full', chosen, wanted, user: named.name ?? 'User', clock, at, credit, markdownName: `${callsign}-${session}.md` }
}

type Projection = Exclude<Awaited<ReturnType<typeof projection>>, ApiError>
const forWriting = (p: Projection, files: string[]) => {
  const carried = new Set(files)
  const names = new Map<string, string>()
  for (const { document: d } of p.chosen) {
    if (d.kind === 'text' || d.kind === 'markdown') carried.add(d.handle)
    if (!p.full && carried.has(d.handle)) names.set(d.target, d.kept ? d.name : d.where)
  }
  const paths = p.sections.map(writePaths(names))
  for (const { document: d } of p.chosen) {
    if (d.kept) continue
    for (const i of p.origins.get(d.handle)!) (p.full ? paths[i].paths : paths[i].shortenedPaths).add(d.target)
  }
  const { sections } = p
  const title = p.title ?? (sections.length > 1 ? 'Tower export' : label(sections[0]) + (sections[0].selected.length ? ' · Tower session' : ' · Messages'))
  return { ...p, title, carried, paths }
}

const ledger = (p: ReturnType<typeof forWriting>, bytes: number, online: Record<string, string[]>) => ({
  bytes,
  title: p.title,
  paths: p.full ? 'full' : 'names',
  attribution: p.credit ? { ...p.credit, zone: p.clock.zone, line: creditMarkdown(p.credit, p.clock.locale, p.clock.zone) } : null,
  sources: p.sections.map((s, i) => {
    const letters = lettersOf(s.mail)
    const paths = new Set(p.paths[i].paths)
    for (const m of letters) for (const path of pathHints(m.text)) paths.add(path)
    return {
      label: label(s), pin: s.pin, turns: s.selected.length, messages: letters.length,
      tools: s.include.has('tools') ? s.selected.reduce((n, e) => n + e.turn.steps.filter((step) => step.t === 'tool').length, 0) : 0,
      messageBytes: letters.reduce((n, m) => n + Buffer.byteLength(m.text), 0),
      participants: [...new Set(letters.map((m) => m.author))],
      private: letters.filter((m) => m.direct).length,
      omitted: new Set([...s.mail.lines, ...[...s.mail.threads.values()].flat()].filter((m) => m.notice === omitted).map((m) => m.n)).size,
      paths: [...paths], shortenedPaths: [...p.paths[i].shortenedPaths],
      categories: s.selected.length ? [...s.include] : ['messages', ...['attachments', 'artifacts'].filter((key) => s.include.has(key))],
    }
  }),
  documents: p.chosen.map(({ document: d }) => ({
    handle: d.handle, name: d.name, kind: d.kind, bytes: d.size,
    sources: p.origins.get(d.handle)!, attachment: d.kept?.collection === 'comms.attachments',
    carried: p.carried.has(d.handle),
    sites: [...new Set((online[d.handle] ?? []).flatMap((ref) => {
      const site = URL.parse(ref.startsWith('//') ? 'https:' + ref : ref)?.hostname
      return site ? [site] : []
    }))],
  })),
})

type Sealed = { handle: string; version?: string; state: string; ref?: string }

/** An export's text as its seal names it, so a save after a preview is refused when the text it would carry differs. */
const TEXT_SEAL = 'text'

/**
 * The seal of what an export wrote, refused as moved when the preview's seal differs: each entry named as a refusal
 * names it, an image by its ref and its report.
 */
const sealed = (p: Projection, entries: Sealed[], given: string | undefined, text: string) => {
  const seal = sealOf([...entries, { handle: TEXT_SEAL, version: versionOf(Buffer.from(text)), state: 'written' }])
  if (given === undefined || given === seal) return seal
  const byHandle = new Map(p.wanted.map((s) => [s.handle, s]))
  const refs = new Map(entries.flatMap((e) => e.ref === undefined ? [] : [[e.handle, e.ref]]))
  const named = (h: string) => {
    if (h === TEXT_SEAL) return 'The text of the export (a chosen turn may still be running)'
    const [report] = h.split('~', 1)
    const s = byHandle.get(report)
    const doc = s ? nameOf(s) : report
    const ref = refs.get(h)
    return h === report ? doc : ref === undefined ? `images of ${doc}` : `${ref} in ${doc}`
  }
  return apiError('moved', `${[...new Set(unsealed(given, seal).map(named))].join(', ')} changed since the preview. Preview again before saving.`)
}

type Embedded = Asset & { type?: string; bytes?: Uint8Array; directive?: Directive; from?: string[] }

/** The bytes `sniffed` reads an image's type from. */
const HEAD_BYTES = 16

/**
 * A regular file's size and first bytes, read from disk: undefined when it isn't there, false when it is no regular
 * file or can't be read. It opens without blocking, so a named pipe is refused rather than waited on.
 */
const headOf = async (file: string) => {
  const handle = await open(file, constants.O_RDONLY | constants.O_NONBLOCK).catch((e: NodeJS.ErrnoException) => (e.code === 'ENOENT' || e.code === 'ENOTDIR' ? undefined : false as const))
  if (!handle) return handle
  try {
    const file = await handle.stat()
    if (!file.isFile()) return false
    const head = new Uint8Array(HEAD_BYTES)
    const { bytesRead } = await handle.read(head, 0, HEAD_BYTES, 0)
    return { size: file.size, head: head.subarray(0, bytesRead) }
  } finally {
    await handle.close()
  }
}

/**
 * One image a report embeds, when the shown read's rule serves it and it is a regular file in the report's folder. Its
 * bytes are read through the report's showing only when `read` asks for them, and kept only when they are the image
 * its name says; otherwise it is stated from disk by its size and the first bytes that say its type, so stating a
 * report's images reads none whole.
 */
const assetOf = async (report: Wanted, ref: string, ctx: CallCtx, read: boolean): Promise<Embedded> => {
  const place = placeOf(report.target, ref)
  if (place.t !== 'file') return { ref, state: place.t }
  const inside = await besideOf(report, place.file)
  if (inside === undefined) return { ref, state: 'missing' }
  if (!inside) return { ref, state: 'refused' }
  if ('kept' in report && !read) {
    // A collection serves only whole items: stating one reads it, and its bytes are let go.
    const { bytes: _, ...stated } = await assetOf(report, ref, ctx, true)
    return stated
  }
  if (!read) {
    const file = await headOf(place.file)
    if (file === undefined) return { ref, state: 'missing' }
    if (file === false || file.size > READ_BYTES_LIMIT || sniffed(file.head) !== mediaTypeOf(place.file)) return { ref, state: 'refused' }
    return { ref, state: 'available', size: file.size }
  }
  const got = await readOf(report, place.file, ctx)
  if (isApiError(got)) return got.code === 'not_found' ? { ref, state: 'missing' } : { ref, state: 'refused' }
  const bytes = typeof got === 'string' ? new TextEncoder().encode(got) : (got as ReadBytes).bytes
  const type = mediaTypeOf(place.file)
  if (sniffed(bytes) !== type) return { ref, state: 'refused' }
  return { ref, state: 'available', size: bytes.byteLength, type, bytes }
}

/**
 * Each chosen markdown report's images, by the report's handle, one at a time; a report that embeds none has no entry.
 * Bytes are read whole only for the reports in `keep`, and kept only while they fit what an export embeds in all: past it,
 * the sizes alone refuse the export. The others' images are stated by their size and first bytes.
 */
const assetsOf = async (p: Projection, ctx: CallCtx, keep: ReadonlySet<string>) => {
  const found = new Map<string, Embedded[]>()
  let kept = 0
  for (const { document: d, text } of p.chosen) {
    if (d.kind !== 'markdown') continue
    const refs = drawnRefs(text!)
    if (!refs.length) continue
    const s = p.wanted.find((w) => w.handle === d.handle)!
    const list: Embedded[] = []
    for (const ref of refs) {
      const { bytes, ...asset } = await assetOf(s, ref, ctx, keep.has(d.handle))
      const fits = bytes !== undefined && (kept += bytes.byteLength) <= EMBED_TOTAL_LIMIT
      list.push(fits ? { ...asset, bytes } : asset)
    }
    found.set(d.handle, list)
  }
  return found
}

/** Why a text file isn't carried when the tower's read of it replaced characters: its bytes would not be the file's. */
const NOT_UTF8 = 'not UTF-8: the tower reads it as text, so its bytes can\'t be carried exactly'

/** A page's files as a scan finds them, what its scripts load while running, and its import map's `imports`. */
type Page = { files: Embedded[]; loads: Load[]; imports: Readonly<Record<string, string>> }

/**
 * What a chosen page loads, read through its showing from its own text on: each file it names, and what those
 * stylesheets, scripts and frames name in turn, beside or below the page's folder, the shown read saying what it serves.
 * A file is listed by its path below the page, anything else as written; what can't be followed is listed with why,
 * never guessed at. Bytes are kept only when `keep` holds the page's handle and they fit what an export carries in all,
 * `budget` counting what earlier documents kept.
 */
const pageOf = async (page: Wanted, text: string, ctx: CallCtx, keep: boolean, budget: { kept: number }): Promise<Page> => {
  const files = new Map<string, Embedded>()
  const loads: Load[] = []
  const queue: { file: string; below: string; text: string }[] = [{ file: page.target, below: 'page', text }]
  let imports: Readonly<Record<string, string>> = {}
  while (queue.length) {
    const { file: from, below: at, text: body } = queue.shift()!
    const found = scanOf(from, body, at)
    if (from === page.target) imports = found.imports
    loads.push(...found.loads)
    for (const { ref: written, module: imported, directive } of found.refs) {
      const module = imported === true && bare(written)
      const ref = module ? mapped(written, imports) : written
      if (ref === undefined) {
        if (!files.has(written)) files.set(written, { ref: written, state: 'missing', reason: 'a bare module name that no import map entry resolves' })
        continue
      }
      const place = placeIn(page.target, module ? page.target : from, ref)
      if (place.t === 'none') continue
      const key = place.t === 'file' ? place.below : ref
      const known = files.get(key)
      if (known) {
        if (known.from && !known.from.includes(at)) known.from.push(at)
        continue
      }
      if (place.t === 'refused') {
        files.set(key, { ref, state: 'refused', reason: place.why })
        continue
      }
      if (place.t !== 'file') {
        files.set(key, { ref, state: place.t, ...(place.t === 'remote' && { from: [at], ...(directive && { directive }) }) })
        continue
      }
      const inside = await besideOf(page, place.file)
      if (inside !== true) {
        files.set(key, inside === undefined ? { ref: key, state: 'missing' } : { ref: key, state: 'refused', reason: 'kept' in page ? 'not an item of the page\'s collection' : 'a link out of the page\'s folder' })
        continue
      }
      const read = await readOf(page, place.file, ctx)
      if (isApiError(read)) {
        files.set(key, read.code === 'not_found' ? { ref: key, state: 'missing' } : { ref: key, state: 'refused', reason: 'the tower would not read it' })
        continue
      }
      if (typeof read === 'string' && read.includes('\uFFFD')) {
        files.set(key, { ref: key, state: 'refused', reason: NOT_UTF8 })
        continue
      }
      const bytes = typeof read === 'string' ? new TextEncoder().encode(read) : (read as ReadBytes).bytes
      const fits = keep && (budget.kept += bytes.byteLength) <= EMBED_TOTAL_LIMIT
      files.set(key, { ref: key, state: 'available', size: bytes.byteLength, type: mediaTypeOf(place.file), ...(fits && { bytes }) })
      if (typeof read === 'string' && scannable(place.file)) queue.push({ file: place.file, below: key, text: read })
    }
  }
  return { files: [...files.values()], loads, imports }
}

/**
 * Each chosen page's files and runtime loads, by the page's handle, read one page at a time; bytes kept only for the
 * pages in `keep`, within what an export carries in all.
 */
const pagesOf = async (p: Projection, ctx: CallCtx, keep: ReadonlySet<string>) => {
  const pages = new Map<string, Page>()
  const budget = { kept: 0 }
  for (const { document: d, text } of p.chosen) {
    if (d.kind !== 'html') continue
    pages.set(d.handle, await pageOf(p.wanted.find((w) => w.handle === d.handle)!, text!, ctx, keep.has(d.handle), budget))
  }
  return pages
}

/** What scripts load while running, as a reply lists them: by the page's handle, for each page whose scripts load any. */
const listedLoads = (pages: ReadonlyMap<string, Page>) =>
  Object.fromEntries([...pages].flatMap(([h, page]) => (page.loads.length ? [[h, page.loads]] : [])))

/** A report's images and a page's files together, by the document's handle: what a reply lists in `assets` and an export carries. */
const withPages = (found: ReadonlyMap<string, Embedded[]>, pages: ReadonlyMap<string, Page>) =>
  new Map([...found, ...[...pages].flatMap(([h, page]): [string, Embedded[]][] => (page.files.length ? [[h, page.files]] : []))])

/** The images as a reply lists them: what each is, never its bytes or path. */
const listedAssets = (found: ReadonlyMap<string, Embedded[]>) =>
  Object.fromEntries([...found].map(([h, list]) => [h, list.map(({ ref, state, size, reason }): Asset => ({ ref, state, ...(size !== undefined && { size }), ...(reason !== undefined && { reason }) }))]))

/** What the Markdown holds under its title: the attribution line, unless the sender leaves it out. */
const leadOf = (p: Projection) => (p.credit ? [creditMarkdown(p.credit, p.clock.locale, p.clock.zone)] : [])

const markdownOf = (p: ReturnType<typeof forWriting>) => markdown(p.sections, p.title, p.user, p.chosen, leadOf(p), p.clock.format)

const exportMarkdown = async (input: Chosen, ctx: CallCtx, origin: Origin) => {
  const p = await projection(input, ctx, origin)
  if (isApiError(p)) return p
  const ready = forWriting(p, [])
  const text = markdownOf(ready)
  const seal = sealed(p, p.chosen.map((c) => c.document), input.seal, text)
  if (isApiError(seal)) return seal
  const assets = await assetsOf(p, ctx, new Set())
  const pages = await pagesOf(p, ctx, new Set())
  return { filename: p.markdownName, seal, at: p.at, assets: listedAssets(withPages(assets, pages)), loads: listedLoads(pages), text, ledger: ledger(ready, Buffer.byteLength(text), {}) }
}

/** The design tokens a sender draws with, each refused by name unless the export knows it and its value is safe to inline. */
const tokensOf = (tokens: Record<string, string> | undefined) => {
  for (const [name, value] of Object.entries(tokens ?? {})) {
    if (!TOKEN_NAMES.has(name)) return apiError('invalid', `--${name} is no design token an export draws with: send only ${[...TOKEN_NAMES].join(', ')}.`)
    if (!safeToken(value)) return apiError('invalid', `--${name}'s value is no plain colour, font list or length an export can inline.`)
  }
  return tokens ?? {}
}

/**
 * The zone and locale an export writes its moments in: the sender's, each refused by name unless Intl knows it, else the
 * tower's own, as the system it runs on has them.
 */
const clockFor = (zone: string | undefined, locale: string | undefined) => {
  const own = Intl.DateTimeFormat().resolvedOptions()
  const clock = { zone: zone ?? own.timeZone, locale: locale ?? own.locale }
  try { Intl.getCanonicalLocales(clock.locale) } catch { return apiError('invalid', `--locale ${JSON.stringify(clock.locale)} is no BCP 47 language tag, such as en-US or pt-BR.`) }
  try { return { ...clock, format: clockOf(clock.locale, clock.zone) } } catch { return apiError('invalid', `--zone ${JSON.stringify(clock.zone)} is no IANA time zone, such as America/Sao_Paulo or UTC.`) }
}

const dataUri = (type: string, bytes: Uint8Array) => `data:${type};base64,${Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64')}`

/**
 * A chosen file of `kinds` too large for an export to take whole, refused by name before any is read, by the size the
 * tower lists it with; `takes` says what the export does with one, as the refusal words it.
 */
const tooLarge = (p: Projection, kinds: ReadonlySet<Kind>, takes: string) => {
  const big = p.chosen.find((c) => kinds.has(c.document.kind) && (c.document.size ?? 0) > READ_BYTES_LIMIT)?.document
  return big && apiError('invalid', `${nameOf(big)} holds ${(big.size! / 1024 / 1024).toFixed(1)} MB, more than the ${READ_BYTES_LIMIT / 1024 / 1024} MB ${takes}.`)
}

/**
 * Each chosen file of `kinds` as read through its session's showing once, and sealed by its bytes: the file then holds
 * what its seal vouches for. An image's bytes are kept only when they are the image its name says, so an svg, which the
 * tower reads as text, never is. One the tower won't read is refused by name.
 */
const binariesOf = async (p: Projection, ctx: CallCtx, kinds: ReadonlySet<Kind>) => {
  const files = new Map<string, Uint8Array>()
  const versions = new Map<string, string>()
  for (const { document: d } of p.chosen.filter((c) => kinds.has(c.document.kind))) {
    const s = p.wanted.find((w) => w.handle === d.handle)!
    const read = await readOf(s, s.target, ctx)
    if (isApiError(read)) return read.code === 'not_found' ? apiError('moved', `${nameOf(d)} is gone since it was listed. Preview again.`) : apiError('unavailable', `${nameOf(d)} can't be read: the tower would not read it.`)
    const bytes = typeof read === 'string' ? new TextEncoder().encode(read) : (read as ReadBytes).bytes
    if (d.kind !== 'image' || sniffed(bytes) === d.mediaType) files.set(d.handle, bytes)
    versions.set(d.handle, versionOf(bytes))
  }
  return { files, versions }
}

/** Each chosen image as a data: URI when its bytes are the image its name says, sealed by its bytes. */
const imagesOf = async (p: Projection, ctx: CallCtx) => {
  const read = await binariesOf(p, ctx, new Set(['image']))
  if (isApiError(read)) return read
  const types = new Map(p.chosen.map(({ document: d }) => [d.handle, d.mediaType]))
  return { images: new Map([...read.files].map(([h, bytes]) => [h, dataUri(types.get(h)!, bytes)])), versions: read.versions }
}

/**
 * The chosen documents whose files an export takes along: the reports whose images it inlines or carries, and for a
 * ZIP the pages whose files it carries. Each is refused by name unless it is a chosen document of a kind the export
 * takes files for.
 */
const optedOf = (p: Projection, opted: string | undefined, kinds: ReadonlySet<Kind>) => {
  const reports = new Set<string>()
  for (const word of new Set(opted ? opted.split(',') : [])) {
    const d = chosenNamed(p, word)
    if (isApiError(d)) return d
    const h = d?.handle ?? word
    if (!d || !kinds.has(d.kind)) return apiError('invalid', `${d ? nameOf(d) : h} is no ${[...kinds].join(' or ')} document chosen in this export: --assets takes the handles of chosen reports and pages.`)
    reports.add(h)
  }
  return reports
}

const REPORTS_AND_PAGES: ReadonlySet<Kind> = new Set(['markdown', 'html'])

/** The chosen document a word names: by its handle, or a kept item by any name `--documents` takes. */
const chosenNamed = (p: Projection, word: string) => {
  const hits = p.chosen.filter(({ document: d }) => d.handle === word || (d.kept &&
    p.origins.get(d.handle)!.some((i) => namesKept(d.kept!, word, p.sections[i].project))))
  if (hits.length > 1) return apiError('invalid', word + ' names several chosen documents. Use one handle: ' + hits.map((c) => c.document.handle).join(', '))
  return hits[0]?.document
}

/** The chosen pages whose files stay behind, each refused by name unless it is a chosen page that `--assets` doesn't also name. */
const aloneOf = (p: Projection, alone: string | undefined, opted: ReadonlySet<string>) => {
  const pages = new Set<string>()
  for (const word of new Set(alone ? alone.split(',') : [])) {
    const d = chosenNamed(p, word)
    if (isApiError(d)) return d
    const h = d?.handle ?? word
    if (!d || d.kind !== 'html') return apiError('invalid', `${d ? nameOf(d) : h} is no page chosen in this export: --alone takes the handles of chosen pages.`)
    if (opted.has(h)) return apiError('invalid', `${nameOf(d)} is named in both --assets and --alone: choose one.`)
    pages.add(h)
  }
  return pages
}


/**
 * The chosen reports and pages whose files go along: those `opted` names, and each page neither `opted` nor `alone`
 * names that has a file to carry, taken in the order the pages were shown while what the export would carry with them
 * still fits (`total` says what it would carry, given the documents whose files go). A file a page can't carry doesn't
 * hold the others back: it is lost either way, and named. `left` says why each other page with a file to carry stays alone.
 */
const includedOf = (p: Projection, opted: ReadonlySet<string>, alone: ReadonlySet<string>, pages: ReadonlyMap<string, Page>, total: (opted: ReadonlySet<string>) => { name: string; size: number }[]) => {
  const included = new Set(opted)
  const left: Record<string, LeftBehind> = {}
  for (const { document: d } of p.chosen) {
    const page = pages.get(d.handle)
    if (!page?.files.some((f) => f.state === 'available') || opted.has(d.handle) || alone.has(d.handle)) continue
    if (overTotal(total(new Set([...included, d.handle])))) left[d.handle] = { reason: 'too-large', limit: EMBED_TOTAL_LIMIT }
    else included.add(d.handle)
  }
  return { included, left }
}

/**
 * The chosen pages scanned, and the reports and pages whose files go along by `includedOf`: the pages' bytes kept for those
 * that go, read again only when the first scan, which kept them for every page that might, ran past what an export carries.
 */
const pagesWith = async (p: Projection, ctx: CallCtx, opted: ReadonlySet<string>, alone: ReadonlySet<string>, total: (opted: ReadonlySet<string>, pages: ReadonlyMap<string, Page>) => { name: string; size: number }[]) => {
  const might = new Set([...opted, ...p.chosen.flatMap(({ document: d }) => (d.kind === 'html' && !alone.has(d.handle) ? [d.handle] : []))])
  const scanned = await pagesOf(p, ctx, might)
  const { included, left } = includedOf(p, opted, alone, scanned, (o) => total(o, scanned))
  const whole = [...included].every((h) => (scanned.get(h)?.files ?? []).every((f) => f.state !== 'available' || f.bytes !== undefined))
  return { pages: whole ? scanned : await pagesOf(p, ctx, included), included, left }
}

/** The available images of the opted-in reports: by report, as data: URIs by ref, and sealed by their bytes. */
const inlinedOf = (opted: ReadonlySet<string>, found: ReadonlyMap<string, Embedded[]>) => {
  const inlined = new Map<string, Map<string, string>>()
  const sealedAssets: Sealed[] = []
  for (const h of opted) {
    const uris = new Map<string, string>()
    for (const a of found.get(h) ?? []) {
      if (a.bytes === undefined) continue
      uris.set(a.ref, dataUri(a.type!, a.bytes))
      sealedAssets.push({ ...assetSeal(h, a.ref, a.bytes), ref: a.ref })
    }
    inlined.set(h, uris)
  }
  return { inlined, sealedAssets }
}

/** What an export would embed, each named as a refusal names it: the chosen images and the opted-in reports' available ones. */
const embeddedOf = (p: Projection, opted: ReadonlySet<string>, found: ReadonlyMap<string, Embedded[]>) => [
  ...p.chosen.flatMap(({ document: d }) => d.kind === 'image' ? [{ name: nameOf(d), size: d.size ?? 0 }] : []),
  ...[...opted].flatMap((h) => {
    const d = p.chosen.find((c) => c.document.handle === h)!.document
    return (found.get(h) ?? []).flatMap((a) => a.state === 'available' ? [{ name: `${a.ref} in ${nameOf(d)}`, size: a.size! }] : [])
  }),
]

/** The tower's own files an embedded page may name by absolute path and get: `/design.css`, its tokens without the faces, whose fonts aren't carried. */
const towerFiles = () => new Map([['/design.css', designCss().replace(/^@font-face \{[^\n]*\}\n/gm, '')]])

/**
 * Each chosen page embedded as an HTML export holds it, by its handle: the opted-in ones with their available files,
 * each sealed by its bytes, and their module scripts bundled from those files; the others alone, every file they load
 * named beside them.
 */
const embeddedPages = async (p: Projection, opted: ReadonlySet<string>, pages: ReadonlyMap<string, Page>) => {
  const tower = towerFiles()
  const embedded = new Map<string, ReturnType<typeof embedPage>>()
  const sealedFiles: Sealed[] = []
  for (const { document: d, text } of p.chosen) {
    const page = pages.get(d.handle)
    if (!page) continue
    const carried: Carried = new Map(opted.has(d.handle) ? page.files.flatMap((a) => a.bytes === undefined ? [] : [[a.ref, { type: a.type!, bytes: a.bytes }]]) : [])
    for (const [ref, file] of carried) sealedFiles.push({ ...assetSeal(d.handle, ref, file.bytes), ref })
    const target = p.wanted.find((w) => w.handle === d.handle)!.target
    const modules = carried.size ? await bundleModules(moduleEntries(text!), { target, carried, imports: page.imports }) : NO_MODULES
    embedded.set(d.handle, embedPage({ target, text: text!, files: page.files, loads: page.loads, carried, tower, modules }))
  }
  return { embedded, sealedFiles }
}

const exportHtml = async (input: Chosen & { assets?: string; alone?: string; scheme?: Scheme; tokens?: Record<string, string> }, ctx: CallCtx, origin: Origin) => {
  const tokens = tokensOf(input.tokens)
  if (isApiError(tokens)) return tokens
  const p = await projection(input, ctx, origin)
  if (isApiError(p)) return p
  const opted = optedOf(p, input.assets, REPORTS_AND_PAGES)
  if (isApiError(opted)) return opted
  const big = tooLarge(p, new Set(['image']), 'an HTML export inlines from one image')
  if (big) return big
  const alone = aloneOf(p, input.alone, opted)
  if (isApiError(alone)) return alone
  const reports = new Set([...opted].filter((h) => p.chosen.find((c) => c.document.handle === h)!.document.kind === 'markdown'))
  const found = await assetsOf(p, ctx, reports)
  const embeds = (o: ReadonlySet<string>, pages: ReadonlyMap<string, Page>) => [
    ...embeddedOf(p, o, withPages(found, pages)),
    ...p.chosen.flatMap(({ document: d }) => d.kind === 'html' ? [{ name: nameOf(d), size: d.size ?? 0 }] : []),
  ]
  const { pages, included, left } = await pagesWith(p, ctx, opted, alone, embeds)
  const tooMuch = overTotal(embeds(included, pages))
  if (tooMuch) return apiError('invalid', tooMuch)
  const { inlined, sealedAssets } = inlinedOf(reports, found)
  const { embedded, sealedFiles } = await embeddedPages(p, included, pages)
  const read = await imagesOf(p, ctx)
  if (isApiError(read)) return read
  const { images, versions } = read
  const documents = p.chosen.map(({ document: d }) => ({ ...d, version: versions.get(d.handle) ?? d.version }))
  const assets = listedAssets(withPages(found, pages))
  const ready = forWriting(p, [...images.keys(), ...embedded.keys()])
  const text = html({
    origins: p.origins, sections: ready.sections, title: ready.title, full: p.full, chosen: p.chosen, images, assets, inlined, pages: embedded, left,
    markdown: markdownOf(ready), markdownName: p.markdownName, user: p.user, ...p.clock, scheme: input.scheme ?? 'light', tokens,
    lead: p.credit ? [creditHtml(p.credit, p.clock.locale, p.clock.zone)] : [],
  })
  const seal = sealed(p, [...documents, ...sealedAssets, ...sealedFiles], input.seal, text)
  if (isApiError(seal)) return seal
  const online = Object.fromEntries([...embedded].flatMap(([h, e]) => e.online.length ? [[h, e.online.map((o) => o.ref)]] : []))
  return { filename: `${p.callsign}-${p.session}.html`, seal, at: p.at, assets, loads: listedLoads(pages), online, ledger: ledger(ready, Buffer.byteLength(text), online), included: [...included], left, text }
}

/** What a bundle carries as files: chosen images, pages, and any other file Markdown can't hold as text. */
const BINARIES: ReadonlySet<Kind> = new Set(['image', 'html', 'other'])

/**
 * What a bundle would carry, each named as a refusal names it: the chosen images, pages and other files, and the
 * opted-in reports' and pages' available files.
 */
const carriedOf = (p: Projection, opted: ReadonlySet<string>, found: ReadonlyMap<string, Embedded[]>) => [
  ...p.chosen.flatMap(({ document: d }) => d.kind === 'other' || d.kind === 'html' ? [{ name: nameOf(d), size: d.size ?? 0 }] : []),
  ...embeddedOf(p, opted, found),
]

type Bundle = { ledger: ReturnType<typeof ledger>; filename: string; seal: string; at: number; assets: Record<string, Asset[]>; loads: Record<string, Load[]>; included: string[]; left: Record<string, LeftBehind>; files: { path: string; size: number }[]; size: number; text: string; bytes: Uint8Array }

/**
 * The selection as a ZIP: one folder named as the file, holding `session.md`, the Markdown export with what it carries
 * drawn or linked from `assets/`, and those files. Its seal covers the text and every carried file's bytes, and every
 * entry is dated by the moment the export says it was made, so an equal seal means the same bytes.
 */
const bundled = async (input: Chosen & { assets?: string; alone?: string }, ctx: CallCtx, origin: Origin): Promise<Bundle | ApiError> => {
  if (input.at !== undefined && !datable(new Date(input.at))) return apiError('invalid', `--at ${input.at} is outside 1980 to 2107, the years a ZIP can date its files in.`)
  const p = await projection(input, ctx, origin)
  if (isApiError(p)) return p
  const opted = optedOf(p, input.assets, REPORTS_AND_PAGES)
  if (isApiError(opted)) return opted
  const garbled = p.chosen.find((c) => c.document.kind === 'html' && c.text!.includes('\uFFFD'))?.document
  if (garbled) return apiError('invalid', `${nameOf(garbled)} is ${NOT_UTF8}. Leave it out of the ZIP, or save it as UTF-8 and show it again.`)
  const alone = aloneOf(p, input.alone, opted)
  if (isApiError(alone)) return alone
  const big = tooLarge(p, BINARIES, 'an export carries from one file')
  if (big) return big
  const reports = await assetsOf(p, ctx, opted)
  const { pages, included, left } = await pagesWith(p, ctx, opted, alone, (o, pages) => carriedOf(p, o, withPages(reports, pages)))
  const found = withPages(reports, pages)
  const tooMuch = overTotal(carriedOf(p, included, found))
  if (tooMuch) return apiError('invalid', tooMuch)
  const read = await binariesOf(p, ctx, BINARIES)
  if (isApiError(read)) return read
  const files = new Map<string, Uint8Array>()
  const images = new Map<string, Map<string, string>>()
  const sealedAssets: Sealed[] = []
  for (const h of included) {
    const document = p.wanted.find((w) => w.handle === h)!
    const paths = new Map<string, string>()
    for (const a of found.get(h) ?? []) {
      if (a.bytes === undefined) continue
      const at = carriedPath(h, document.kind === 'html' ? a.ref : belowReport(document.target, (placeOf(document.target, a.ref) as { t: 'file'; file: string }).file))
      paths.set(a.ref, at)
      files.set(at, a.bytes)
      sealedAssets.push({ ...assetSeal(h, a.ref, a.bytes), ref: a.ref })
    }
    images.set(h, paths)
  }
  const chosenFiles = new Map<string, string>()
  for (const { document: d } of p.chosen) {
    const bytes = read.files.get(d.handle)
    if (bytes === undefined) continue
    chosenFiles.set(d.handle, carriedPath(d.handle, d.name))
    files.set(carriedPath(d.handle, d.name), bytes)
  }
  const assets = listedAssets(found)
  const loads = listedLoads(pages)
  const lead = leadOf(p)
  for (const { document: d, text } of p.chosen) {
    if (d.kept?.collection !== 'comms.attachments' || text === undefined || chosenFiles.has(d.handle)) continue
    const at = carriedPath(d.handle, d.name)
    chosenFiles.set(d.handle, at)
    files.set(at, new TextEncoder().encode(text))
    lead.push('[Attachment · ' + plain(d.name) + '](<' + at + '>)')
  }
  const sizeProblem = () => overTotal([...files].map(([name, b]) => ({ name, size: b.length })))
  const total = sizeProblem()
  if (total) return apiError('invalid', total)
  const artifacts: ReturnType<typeof ledger>['documents'] = []
  const documentsByHome = new Map<string, string>()
  {
    const homes = new Map<string, number[]>()
    for (const [i, section] of p.sections.entries()) {
      if (!section.include.has('artifacts')) continue
      for (const home of new Set(lettersOf(section.mail).flatMap((m) => m.documents.map((d) => d.home)))) {
        homes.set(home, [...(homes.get(home) ?? []), i])
      }
    }
    for (const [home, sources] of homes) {
      const [project, repo, ...parts] = home.slice(4).split('/')
      if (!parts.length || home.includes('\\') || [project, repo, ...parts].some((part) => !part || part === '.' || part === '..'))
        return apiError('invalid', 'Unsafe archive path for ' + home)
      const file = await ctx.read('tower/document/<project>/<repo>/<path>', { project, repo, path: parts.join('/') }) as string | ReadBytes | ApiError
      if (isApiError(file)) {
        if (file.code !== 'not_found') return file
        lead.push('Unavailable document: ' + plain(home))
        continue
      }
      const bytes = typeof file === 'string' ? new TextEncoder().encode(file) : file.bytes
      if (bytes.length > MAX_BYTES) return apiError('invalid', home + ' exceeds the 20 MB file limit. Leave out artifacts.')
      if (typeof file === 'string' && file.includes('\uFFFD')) return apiError('invalid', home + ' is ' + NOT_UTF8)
      const at = carriedPath('documents', home.slice(4))
      documentsByHome.set(home, at)
      files.set(at, bytes)
      const tooMuch = sizeProblem()
      if (tooMuch) return apiError('invalid', tooMuch)
      lead.push('[Document · ' + plain(home.slice(4)) + '](<' + at.split('/').map(encodeURIComponent).join('/') + '>)')
      const handle = 'document-' + versionOf(new TextEncoder().encode(home))
      artifacts.push({ handle, name: home.slice(4), kind: kindOf(mediaTypeOf(home)), bytes: bytes.length, sources, attachment: false, carried: true, sites: [] })
      sealedAssets.push({ handle, version: versionOf(bytes), state: 'written' })
    }
  }
  const attachments = new Map<string, string>()
  for (const { document: d } of p.chosen) {
    const file = chosenFiles.get(d.handle)
    if (file && d.kept?.collection === 'comms.attachments') attachments.set(p.full ? d.target : d.name, file)
  }
  const ready = forWriting(p, [...chosenFiles.keys()])
  const renderLetter = bundledLetter(attachments, documentsByHome)
  for (const [i, section] of ready.sections.entries()) {
    for (const m of lettersOf(section.mail)) {
      const { body, shortenedPaths } = renderLetter(m)
      for (const path of shortenedPaths) ready.paths[i].shortenedPaths.add(path)
      m.text = body
    }
  }
  const text = bundleMarkdown({ images, files: chosenFiles, assets, loads })(ready.sections, ready.title, p.user, p.chosen, lead, p.clock.format)
  const written = new TextEncoder().encode(text)
  const documents = p.chosen.map(({ document: d }) => ({ ...d, version: read.versions.get(d.handle) ?? d.version }))
  const seal = sealed(p, [...documents, ...sealedAssets], input.seal, text)
  if (isApiError(seal)) return seal
  const root = `${p.callsign}-${p.session}`
  const bytes = zip([
    { name: `${root}/session.md`, bytes: written, deflate: true },
    ...[...files].map(([at, file]) => ({ name: `${root}/${at}`, bytes: file, deflate: false })),
  ], new Date(p.at))
  const preview = ledger(ready, bytes.byteLength, Object.fromEntries([...pages].map(([h, page]) => [h, page.files.filter((a) => a.state === 'remote').map((a) => a.ref)])))
  preview.documents.push(...artifacts)
  return {
    ledger: preview,
    filename: `${root}.zip`, seal, at: p.at, assets, loads, included: [...included], left, text, bytes, size: bytes.byteLength,
    files: [{ path: 'session.md', size: written.byteLength }, ...[...files].map(([at, file]) => ({ path: at, size: file.byteLength }))],
  }
}

/** A bundle as its preview reads it: everything but its bytes. */
const exportBundle = async (input: Parameters<typeof bundled>[0], ctx: CallCtx, origin: Origin) => {
  const b = await bundled(input, ctx, origin)
  if (isApiError(b)) return b
  const { bytes: _, ...listed } = b
  return listed
}

/** The query of `zip`, every value a string as a URL carries it. */
type ZipQuery = Record<'session', string> & { sources?: string; paths?: 'names' | 'full'; title?: string } & Partial<Record<'digest' | 'from' | 'through' | 'turns' | 'include' | 'documents' | 'assets' | 'alone' | 'seal' | 'zone' | 'locale' | 'at' | 'attribution', string>>

/** A bundle's bytes, asked for by URL: the same input as `bundle`, its numbers and its flag read from their strings. */
const exportZip = async ({ query }: { query: ZipQuery }, ctx: CallCtx, origin: Origin): Promise<ReadBytes | ApiError> => {
  const { from, through, at, attribution, sources, ...rest } = query
  const number = (s: string | undefined) => (s === undefined ? undefined : Number(s))
  const b = await bundled({ ...rest, sources: sources?.match(/\S+/g) ?? [], from: number(from), through: number(through), at: number(at), ...(attribution !== undefined && { attribution: attribution === 'true' }) }, ctx, origin)
  return isApiError(b) ? b : { t: 'bytes', type: 'application/zip', bytes: b.bytes }
}

/**
 * Where the tower comes from, as the checkout this extension runs from says it: its release as `git describe` names it,
 * and its `origin` remote's web address. Either is absent when git can't say it.
 */
const originOf = async (ctx: StartCtx): Promise<Origin> => {
  const git = async (...args: string[]) => {
    const ran = await ctx.run(['git', ...args], { cwd: ctx.dir })
    return ran.exit === 0 ? ran.stdout.trim() || undefined : undefined
  }
  const release = await git('describe', '--tags', '--always')
  const remote = await git('remote', 'get-url', 'origin')
  return { release, url: remote && webUrlOf(remote) }
}

const start: Start = (ctx) => {
  /** Read at the first export and kept while the extension runs: its code doesn't change until it restarts. */
  let origin: Promise<Origin> | undefined
  const originNow = () => (origin ??= originOf(ctx))
  return {
    verbs: {
      turns, documents,
      markdown: async (input: Chosen, call: CallCtx) => exportMarkdown(input, call, await originNow()),
      html: async (input: Parameters<typeof exportHtml>[0], call: CallCtx) => exportHtml(input, call, await originNow()),
      bundle: async (input: Parameters<typeof bundled>[0], call: CallCtx) => exportBundle(input, call, await originNow()),
    },
    reads: {
      zip: async (req: { query: ZipQuery }, call: CallCtx) => exportZip(req, call, await originNow()),
    },
  }
}
export default start
