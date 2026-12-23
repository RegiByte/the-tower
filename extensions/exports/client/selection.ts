import type { Handlers, StateEffect, TimerEffect } from '/lib/machine.js'

/**
 * The turns chosen, the one chosen last (`anchor`), where a range starts, and whether the next press ends a range from
 * it (`through`), the way a touch screen, which has no Shift, selects one.
 */
export type Selection = { picked: Set<number>; anchor?: number; through: boolean }
export type Gesture =
  | { type: 'change'; picked: Set<number> }
  | { type: 'through' }
  | { type: 'replace'; picked: Set<number> }
  | { type: 'remove'; first: number; last: number }
export type Effect = StateEffect<Selection> | { type: 'draw' }

/** A run of consecutive turns, both ends included. */
export type Run = { first: number; last: number }

const draw = (state: Selection): Effect[] => [{ type: 'state', state }, { type: 'draw' }]

/** The one turn whose choice differs between `a` and `b`, or none when more or fewer do. */
const toggled = (a: Set<number>, b: Set<number>) => {
  const changed = [...a].filter((n) => !b.has(n)).concat([...b].filter((n) => !a.has(n)))
  return changed.length === 1 ? changed[0] : undefined
}

export const gestures: Handlers<Selection, Gesture, Effect> = {
  through: (s) => draw({ ...s, through: !s.through }),
  replace: (_, { picked }) => draw({ picked, through: false }),
  remove: ({ picked, anchor }, { first, last }) => {
    const next = new Set([...picked].filter((n) => n < first || n > last))
    return draw({ picked: next, anchor: anchor !== undefined && next.has(anchor) ? anchor : undefined, through: false })
  },
  /** The listbox's own change: a press, a key or a Shift range. While a range waits for its end, a press ends it instead. */
  change: ({ picked, anchor, through }, change) => {
    const n = toggled(picked, change.picked)
    if (through && anchor !== undefined && n !== undefined) {
      const next = new Set(picked)
      for (let i = Math.min(n, anchor); i <= Math.max(n, anchor); i++) next.add(i)
      return draw({ picked: next, anchor, through: false })
    }
    return draw({ picked: change.picked, anchor: n ?? anchor, through: false })
  },
}

/** The chosen turns as runs of consecutive ones, in order. */
export const runsOf = (picked: ReadonlySet<number>): Run[] => {
  const runs: Run[] = []
  for (const n of [...picked].sort((a, b) => a - b)) {
    const last = runs.at(-1)
    if (last && last.last + 1 === n) last.last = n
    else runs.push({ first: n, last: n })
  }
  return runs
}

/** What may travel with the chosen turns, in the order the pills show them. */
export const PARTS = ['prompts', 'words', 'answers', 'peers', 'tools', 'timing', 'shown'] as const
export type Part = (typeof PARTS)[number]

/** What the picker reads of a turn: what its parts count. */
export type Turn = { n: number; words: unknown[]; answer?: string; failed: boolean; sent: number; tools: number; showings: unknown[] }
/**
 * An image a chosen Markdown report embeds, or a file a chosen page loads, as an export's reply lists it: only an
 * `available` one can go along. A report's image `refused` (too large, an svg, a link out of the report's folder, or
 * bytes that aren't the image named) is drawn as a placeholder; a page's file `remote` loads online when the page is
 * opened.
 */
export type Asset = { ref: string; state: 'available' | 'missing' | 'refused' | 'remote' | 'outside'; size?: number; reason?: string }
/** The images of each chosen report that embeds any, and the files of each chosen page that loads any, by its handle. */
export type Assets = Record<string, Asset[]>
/** What a chosen page's scripts load while running, which no export carries: by kind, file and line. */
export type Load = { kind: string; file: string; line: number }
/** The runtime loads of each chosen page whose scripts load any, by the page's handle. */
export type Loads = Record<string, Load[]>
/** The addresses elsewhere each chosen page loads when an HTML export is opened, by the page's handle: none in any other format. */
export type Online = Record<string, string[]>
/** Why a chosen page that the request names neither way goes without its files, by its handle: they don't fit beside what the export carries already, within `limit` bytes in all. */
export type Left = Record<string, { reason: 'too-large'; limit: number }>
/** Where a kept item lives, as `exports/documents` says it. */
export type KeptPlace = { project: string; collection: string; id: string }
/**
 * What the picker reads of a document: its kind, which turns showed it, whether it can travel, and on a kept item where
 * it is kept: a kept item belongs to no turn, so it can be chosen whatever turns are.
 */
export type Shown = { handle: string; kind: string; selectable: boolean; showings: { n: number }[]; kept?: KeptPlace }

/** A kept item by the name `--documents` takes for one anywhere: `<floor>/<collection>/<id>`. */
export const keptName = (k: KeptPlace) => `${k.project}/${k.collection}/${k.id}`

/** The formats an export is written in, each its own verb over the same selection; a ZIP's preview is `exports/bundle`. */
export const FORMATS = ['markdown', 'html', 'zip'] as const
export type Format = (typeof FORMATS)[number]

/**
 * How the sender sees the page, which an HTML export is written to look like: its scheme, the values of the design's
 * tokens as the page computes them, by name, and the zone and locale it reads times in.
 */
export type Look = { scheme: 'light' | 'dark'; tokens: Record<string, string>; zone: string; locale: string }

/** How many of each part the turns hold; timing has no count of its own, only whether there is a turn to time. */
export const tally = (turns: Turn[]): Record<Part, number> => ({
  prompts: turns.length,
  words: turns.reduce((sum, t) => sum + t.words.length, 0),
  answers: turns.filter((t) => t.answer !== undefined || t.failed).length,
  peers: turns.reduce((sum, t) => sum + t.sent, 0),
  tools: turns.reduce((sum, t) => sum + t.tools, 0),
  timing: turns.length,
  shown: turns.reduce((sum, t) => sum + t.showings.length, 0),
})

/**
 * The preview's life: nothing to write (`idle`); the request changed and waits a moment to settle (`stale`), the last
 * text still shown; asked of the tower (`fetching`); written, with the seal of the documents it read and the moment its
 * attribution line names, both sent back with a save so it writes the same text (`ready`); the
 * tower refused it (`refused`), until asked again; or the picker closed, and nothing is asked any more (`closed`). `key`
 * names the request a state is about; a `notice` says why a preview was fetched again, until the next one arrives.
 * `assets` are the chosen reports' images and pages' files the last preview listed, `loads` what the pages' scripts
 * load while running, `online` what an HTML export's pages load when it is opened, and `included` and `left` whose files
 * go along and why a page's don't, kept until the next one lists them anew.
 */
export type Preview =
  | { t: 'idle' }
  | { t: 'stale'; key: string; text?: string; assets?: Assets; loads?: Loads; online?: Online; included?: string[]; left?: Left; notice?: string }
  | { t: 'fetching'; key: string; text?: string; assets?: Assets; loads?: Loads; online?: Online; included?: string[]; left?: Left; notice?: string }
  | { t: 'ready'; key: string; text: string; assets: Assets; loads: Loads; online: Online; included: string[]; left: Left; seal?: string; at: number; bundle?: Bundle; notice?: string }
  | { t: 'refused'; key: string; text?: string; assets?: Assets; loads?: Loads; online?: Online; included?: string[]; left?: Left; message: string }
  | { t: 'closed' }

/** What a ZIP's preview says of the archive: its file's name, every file it holds with its size, and its own size. */
export type Bundle = { filename: string; files: { path: string; size: number }[]; size: number }

/**
 * A save on its way: the text previewed when Save was pressed and the request it was for, so its answer is checked
 * against what was pressed however the preview has moved on since; for a ZIP, the archive its preview described.
 */
export type Saving = { key: string; text: string; format: Format; bundle?: Bundle }

/**
 * A saved file the share sheet refused for want of a fresh press, its tap's moment having passed while the tower wrote
 * it: shared by the next press, while the preview is still the one of `key`.
 */
export type Held = { key: string; format: Format; filename: string; body: string | Blob }

/**
 * The picker: the selection, what travels with it, the documents offered and whose images go along, how much of them
 * shows, the format and the look it is written with, whether the HTML preview shows its source, and the preview.
 */
export type Picker<D extends Shown> = {
  selection: Selection
  target?: string
  mail?: Set<string>
  include: Set<Part>
  picks: Set<string>
  /** The chosen reports and pages whose files the user took along, whatever the tower would choose. */
  images: Set<string>
  /** The chosen pages whose files the user left out, which the tower would otherwise take along. */
  alone: Set<string>
  format: Format
  look?: Look
  /** Whether the export opens with the line saying it came from the tower. */
  attributed: boolean
  source: boolean
  documents: D[]
  documentsProblem?: string
  /** The kept items the user added beyond those the worker kept, each by `keptName`: `exports/documents` lists them too. */
  added: string[]
  browsing: boolean
  shelf: boolean
  runsOpen: boolean
  preview: Preview
  saving?: Saving
  /** What came of the last save, when it wasn't a file: a refusal, or a text that wasn't the one previewed. */
  saveProblem?: string
  held?: Held
}

/** What `exports/markdown` is asked for: the selection, the clock its attribution line is written in, and that line left out. */
export type MarkdownRequest = { session: string; digest?: string; turns?: string; include: string; documents?: string; zone: string; locale: string; attribution?: false }
/** What `exports/html` is asked for: the same, the reports and pages whose files go along or the pages whose don't, and the look to write it with. */
export type HtmlRequest = MarkdownRequest & { assets?: string; alone?: string; scheme: Look['scheme']; tokens: Record<string, string> }
/** What `exports/bundle` and the `exports/zip` read are asked for: the Markdown's request and the reports and pages whose files go along or don't. */
export type BundleRequest = MarkdownRequest & { assets?: string; alone?: string }
/** A request tagged by the format, so its verb follows: `exports/<format>`, a ZIP's `exports/bundle`. */
export type Request = { format: 'markdown'; input: MarkdownRequest } | { format: 'html'; input: HtmlRequest } | { format: 'zip'; input: BundleRequest }

export type PickerEvent<D extends Shown> =
  | Gesture
  | { type: 'part'; part: Part }
  | { type: 'target'; value: string }
  | { type: 'mail'; key: string }
  | { type: 'everything' }
  | { type: 'document'; handle: string }
  | { type: 'images'; handle: string }
  | { type: 'format'; format: Format }
  | { type: 'look'; look: Look }
  | { type: 'attribution' }
  | { type: 'source' }
  | { type: 'addTurn'; n: number }
  | { type: 'browse' }
  | { type: 'shelf' }
  | { type: 'runs' }
  | { type: 'runsFit'; fits: boolean }
  | { type: 'opened' }
  | { type: 'closed' }
  | { type: 'documents'; documents: D[] }
  | { type: 'addKept'; name: string }
  | { type: 'documentsFailed'; message: string }
  | { type: 'settled'; key: string }
  | { type: 'previewed'; key: string; text: string; assets: Assets; loads: Loads; online: Online; included: string[]; left: Left; seal?: string; at: number; bundle?: Bundle }
  | { type: 'previewFailed'; key: string; message: string }
  | { type: 'save' }
  | { type: 'retry' }
  | { type: 'saved'; key: string; text: string; filename: string }
  | { type: 'savedBundle'; key: string; bytes: Blob }
  | { type: 'saveFailed'; key: string; code?: string; message: string }
  | ({ type: 'held' } & Held)
  | { type: 'share' }
  | { type: 'shareFailed'; message: string }

export type PickerEffect<D extends Shown> =
  | StateEffect<Picker<D>>
  | { type: 'draw' }
  | TimerEffect<PickerEvent<D>>
  | { type: 'fetchPreview'; key: string; request: Request }
  | { type: 'fetchDocuments'; added: string[] }
  | { type: 'save'; key: string; request: Request; seal?: string; at: number }
  | { type: 'download'; key: string; format: Format; filename: string; body: string | Blob }
  | { type: 'remember'; format: Format }

/** How long the selection rests before the preview is asked for again. */
const SETTLE_MS = 200

/** The picker's steps over a worker's turns, numbered from 1, for `session` as `digest` named it. */
export function picker<D extends Shown>(context: { session: string; digest?: string; turns: Turn[] }) {
  type S = Picker<D>
  type E = PickerEvent<D>
  type F = PickerEffect<D>
  const chosenTurns = (s: S) => context.turns.filter((t) => s.selection.picked.has(t.n))
  /** Whether a document can be chosen with the chosen turns: a kept item always, a shown file when a chosen turn showed it. */
  const inTurns = (s: S, d: D) => d.kept !== undefined || d.showings.some((x) => s.selection.picked.has(x.n))
  /** The documents the cards offer: those shown in the chosen turns, or every one the worker showed while browsing. */
  const offered = (s: S) => (s.browsing ? s.documents : s.documents.filter((d) => inTurns(s, d)))
  /** The chosen documents that still travel: one shown only in turns no longer chosen leaves with them. */
  const travelling = (s: S) => offered(s).filter((d) => d.selectable && inTurns(s, d) && s.picks.has(d.handle))
  /** The chosen reports' images and pages' files as the last preview listed them. */
  const assetsOf = (s: S): Assets => (s.preview.t === 'idle' || s.preview.t === 'closed' ? {} : s.preview.assets ?? {})
  /** What the chosen pages' scripts load while running, as the last preview listed it. */
  const loadsOf = (s: S): Loads => (s.preview.t === 'idle' || s.preview.t === 'closed' ? {} : s.preview.loads ?? {})
  /** What the chosen pages load when an HTML export is opened, as the last preview listed it. */
  const onlineOf = (s: S): Online => (s.preview.t === 'idle' || s.preview.t === 'closed' ? {} : s.preview.online ?? {})
  /** Whether a report's images or a page's files can go along: one of them is available. */
  const imageable = (images: Asset[] = []) => images.some((a) => a.state === 'available')
  /** Whether the format takes a document's files along: HTML inlines a report's images and a page's files, a ZIP carries both. */
  const takesFiles = (format: Format, d: D) => format === 'zip' || (format === 'html' && (d.kind === 'markdown' || d.kind === 'html'))
  /** Whose files the last preview took along, and why a page's stayed behind. */
  const includedOf = (s: S) => new Set(s.preview.t === 'idle' || s.preview.t === 'closed' ? [] : s.preview.included ?? [])
  const leftOf = (s: S): Left => (s.preview.t === 'idle' || s.preview.t === 'closed' ? {} : s.preview.left ?? {})
  /** The travelling reports and pages whose files can go along in the format. */
  const carriable = (s: S) => travelling(s).filter((d) => takesFiles(s.format, d) && imageable(assetsOf(s)[d.handle]))
  /** Those the user took along, and the pages the user left out: what the request names. */
  const takenAlong = (s: S) => carriable(s).filter((d) => s.images.has(d.handle))
  const leftAlone = (s: S) => carriable(s).filter((d) => d.kind === 'html' && s.alone.has(d.handle))
  /** The travelling reports and pages whose files go along: those the user took along, and those the tower took that the user didn't leave. */
  const imaged = (s: S) => carriable(s).filter((d) => s.images.has(d.handle) || (!s.alone.has(d.handle) && includedOf(s).has(d.handle)))
  /** The parts chosen that the chosen turns hold: a part with nothing in them neither travels nor shows as chosen. */
  const parts = (s: S) => {
    const counts = tally(chosenTurns(s))
    return PARTS.filter((p) => s.include.has(p) && counts[p] > 0)
  }
  /** The request the state asks for, or none while no turn or no part is chosen, or before the page's look is read. */
  const requestOf = (s: S): Request | undefined => {
    const turns = runsOf(s.selection.picked).map(({ first, last }) => (first === last ? `${first}` : `${first}-${last}`)).join(',')
    if (s.target === 'm' || s.target?.endsWith(',@')) return undefined
    const messages = !!s.target || s.mail?.has('messages')
    const include = [
      ...(s.target ? [] : parts(s)),
      ...(messages ? ['messages'] : []),
      ...(messages && !s.target && s.mail?.has('dms') ? ['dms'] : []),
      ...(messages && s.mail?.has('attachments') ? ['attachments'] : []),
      ...(messages && s.format === 'zip' && s.mail?.has('artifacts') ? ['artifacts'] : []),
    ].join(',')
    if ((!turns && !s.target) || !include || !s.look) return undefined
    const input: MarkdownRequest = {
      ...(s.target ? { session: s.target } : { session: context.session, digest: context.digest, turns, documents: travelling(s).map((d) => d.handle).join(',') }),
      include,
      zone: s.look.zone, locale: s.look.locale, ...(!s.attributed && { attribution: false as const }),
    }
    if (s.format === 'markdown') return { format: 'markdown', input }
    const assets = takenAlong(s).map((d) => d.handle).join(',')
    const alone = leftAlone(s).map((d) => d.handle).join(',')
    const files = s.target ? {} : { ...(assets && { assets }), ...(alone && { alone }) }
    if (s.format === 'zip') return { format: 'zip', input: { ...input, ...files } }
    return { format: 'html', input: { ...input, ...files, scheme: s.look.scheme, tokens: s.look.tokens } }
  }
  const textOf = (p: Preview) => (p.t === 'idle' || p.t === 'closed' ? undefined : p.text)
  const keptAssets = (p: Preview) => (p.t === 'idle' || p.t === 'closed' ? undefined : p.assets)
  const keptLoads = (p: Preview) => (p.t === 'idle' || p.t === 'closed' ? undefined : p.loads)
  const keptOnline = (p: Preview) => (p.t === 'idle' || p.t === 'closed' ? undefined : p.online)
  const keptIncluded = (p: Preview) => (p.t === 'idle' || p.t === 'closed' ? undefined : p.included)
  const keptLeft = (p: Preview) => (p.t === 'idle' || p.t === 'closed' ? undefined : p.left)
  /** A notice still waiting for its preview: one already shown with a preview goes when the request changes. */
  const noticeOf = (p: Preview) => (p.t === 'stale' || p.t === 'fetching' ? p.notice : undefined)

  /** The preview made stale for the request as it is, to be asked for once it settles, or idle without one. */
  const restale = (s: S, notice?: string): F[] => {
    const request = requestOf(s)
    if (!request) return [{ type: 'state', state: { ...s, preview: { t: 'idle' } } }, { type: 'timer/cancel', id: 'preview' }, { type: 'draw' }]
    const key = JSON.stringify(request)
    const preview: Preview = { t: 'stale', key, text: textOf(s.preview), assets: keptAssets(s.preview), loads: keptLoads(s.preview), online: keptOnline(s.preview), included: keptIncluded(s.preview), left: keptLeft(s.preview), notice: notice ?? noticeOf(s.preview) }
    return [{ type: 'state', state: { ...s, preview, saveProblem: undefined } }, { type: 'timer/start', id: 'preview', ms: SETTLE_MS, fire: { type: 'settled', key } }, { type: 'draw' }]
  }
  /** The state with the preview following its request: stale again when the request changed. A closed picker asks nothing. */
  const settle = (s: S): F[] => {
    if (s.preview.t === 'closed') return []
    const request = requestOf(s)
    const was = s.preview
    if (request && was.t !== 'idle' && was.key === JSON.stringify(request)) return [{ type: 'state', state: s }, { type: 'draw' }]
    return restale(s)
  }
  /** A selection gesture, its next selection taken into the picker. */
  const select = (s: S, e: Gesture): F[] => {
    const handler = gestures[e.type] as (state: Selection, event: Gesture) => Effect[]
    const next = handler(s.selection, e).find((f): f is StateEffect<Selection> => f.type === 'state')
    const selection = next?.state ?? s.selection
    return settle({ ...s, selection, runsOpen: selection.picked.size > 0 && s.runsOpen })
  }
  const toggle = <T>(set: Set<T>, value: T) => {
    const next = new Set(set)
    if (!next.delete(value)) next.add(value)
    return next
  }
  /** The preview and the documents asked for again, with why. */
  const refetch = (s: S, why?: string): F[] => [
    ...restale(s, why && why + ' The preview now shows the export as it is: check it, then save again.'),
    { type: 'fetchDocuments', added: s.added },
  ]

  const handlers: Handlers<S, E, F> = {
    change: select,
    through: select,
    replace: select,
    remove: select,
    /** The picker opens: its preview follows the selection it opened with, and the worker's documents are read. */
    opened: (s) => [...settle(s), { type: 'fetchDocuments', added: s.added }],
    /** It closes: nothing is asked any more, and an answer still on its way lands on an idle preview. */
    closed: (s) => [{ type: 'state', state: { ...s, preview: { t: 'closed' }, saving: undefined } }, { type: 'timer/cancel', id: 'preview' }],
    part: (s, { part }) => settle({ ...s, include: toggle(s.include, part) }),
    target: (s, { value }) => settle({ ...s, target: value, preview: { t: 'idle' } }),
    mail: (s, { key }) => settle({ ...s, mail: toggle(s.mail ?? new Set(), key) }),
    everything: (s) => settle({ ...s, include: new Set(PARTS) }),
    /** A document is chosen or let go; one outside the chosen turns can't be, until a turn that showed it is added. */
    document: (s, { handle }) => {
      const d = s.documents.find((x) => x.handle === handle)
      return d && d.selectable && inTurns(s, d) ? settle({ ...s, picks: toggle(s.picks, handle) }) : []
    },
    /**
     * A report's images or a page's files go along, choosing the document with them, or stay; only a format that takes
     * them does. The user's choice holds over the tower's, however later previews would choose.
     */
    images: (s, { handle }) => {
      const d = s.documents.find((x) => x.handle === handle)
      if (!d || !takesFiles(s.format, d) || !d.selectable || !inTurns(s, d) || !imageable(assetsOf(s)[handle])) return []
      const without = (set: Set<string>) => new Set([...set].filter((h) => h !== handle))
      if (imaged(s).includes(d)) return settle({ ...s, images: without(s.images), alone: d.kind === 'html' ? new Set([...s.alone, handle]) : s.alone })
      return settle({ ...s, images: new Set([...s.images, handle]), alone: without(s.alone), picks: new Set([...s.picks, handle]) })
    },
    /**
     * The format changes: the other format's text is no preview of this one, so none shows until this one is written.
     * The picker opens in Markdown or HTML as last chosen, never in a ZIP, which is chosen each time.
     */
    format: (s, { format }) => {
      if (s.format === format || s.preview.t === 'closed') return []
      const next = settle({ ...s, format, preview: { t: 'idle' } })
      return format === 'zip' ? next : [...next, { type: 'remember', format }]
    },
    /** The page's look as it is now: kept, and an HTML preview written with another look is written again. */
    look: (s, { look }) => {
      const next = { ...s, look }
      return JSON.stringify(requestOf(next)) === JSON.stringify(requestOf(s)) ? [{ type: 'state', state: next }] : settle(next)
    },
    attribution: (s) => settle({ ...s, attributed: !s.attributed }),
    source: (s) => [{ type: 'state', state: { ...s, source: !s.source } }, { type: 'draw' }],
    /** A turn that showed a browsed document joins the selection, which makes the document choosable. */
    addTurn: (s, { n }) => settle({ ...s, selection: { ...s.selection, picked: new Set([...s.selection.picked, n]), through: false } }),
    browse: (s) => settle({ ...s, browsing: !s.browsing }),
    shelf: (s) => [{ type: 'state', state: { ...s, shelf: !s.shelf } }, { type: 'draw' }],
    runs: (s) => [{ type: 'state', state: { ...s, runsOpen: !s.runsOpen } }, { type: 'draw' }],
    /** Runs that all fit on one line have nothing to fold: an open row closes. */
    runsFit: (s, { fits }) => (fits && s.runsOpen ? [{ type: 'state', state: { ...s, runsOpen: false } }, { type: 'draw' }] : []),
    /** The documents as they are now: a kept item the user added comes chosen the first time it is listed. */
    documents: (s, { documents }) => {
      const arrived = documents.filter((d) => d.kept && s.added.includes(keptName(d.kept)) && !s.documents.some((x) => x.handle === d.handle))
      return settle({ ...s, documents, documentsProblem: undefined, picks: new Set([...s.picks, ...arrived.map((d) => d.handle)]) })
    },
    /** A kept item from anywhere in the tower joins the documents, read again to list it; one listed already is chosen. */
    addKept: (s, { name }) => {
      const listed = s.documents.find((d) => d.kept && keptName(d.kept) === name)
      if (listed) return settle({ ...s, picks: new Set([...s.picks, listed.handle]) })
      const next = { ...s, added: [...s.added, name] }
      return [{ type: 'state', state: next }, { type: 'fetchDocuments', added: next.added }]
    },
    documentsFailed: (s, { message }) => [{ type: 'state', state: { ...s, documentsProblem: message } }, { type: 'draw' }],
    settled: (s, { key }) => {
      const p = s.preview
      if (p.t !== 'stale' || p.key !== key) return []
      return [{ type: 'state', state: { ...s, preview: { ...p, t: 'fetching' } } }, { type: 'fetchPreview', key, request: requestOf(s)! }, { type: 'draw' }]
    },
    previewed: (s, { key, text, assets, loads, online, included, left, seal, at, bundle }) => {
      const p = s.preview
      if (p.t !== 'fetching' || p.key !== key) return []
      return [{ type: 'state', state: { ...s, preview: { t: 'ready', key, text, assets, loads, online, included, left, seal, at, ...(bundle && { bundle }), notice: p.notice } } }, { type: 'draw' }]
    },
    previewFailed: (s, { key, message }) => {
      const p = s.preview
      if (p.t !== 'fetching' || p.key !== key) return []
      return [{ type: 'state', state: { ...s, preview: { t: 'refused', key, text: p.text, assets: p.assets, loads: p.loads, online: p.online, included: p.included, left: p.left, message } } }, { type: 'fetchDocuments', added: s.added }, { type: 'draw' }]
    },
    /** A refused preview asked for again as it stands, with the documents, whose states may say why it was refused. */
    retry: (s) => (s.preview.t === 'refused' ? refetch(s) : []),
    save: (s) => {
      const p = s.preview
      if (p.t !== 'ready' || s.saving) return []
      return [
        { type: 'state', state: { ...s, saving: { key: p.key, text: p.text, format: s.format, ...(p.bundle && { bundle: p.bundle }) }, saveProblem: undefined, held: undefined } },
        { type: 'save', key: p.key, request: requestOf(s)!, seal: p.seal, at: p.at },
        { type: 'draw' },
      ]
    },
    /**
     * What the tower wrote is saved when it is the text previewed as Save was pressed, however the selection moved since.
     * One whose activity moved on is not saved: said, and previewed again while the preview is still for its request.
     */
    saved: (s, { key, text, filename }) => {
      if (s.preview.t === 'closed' || s.saving?.key !== key) return []
      const done = { ...s, saving: undefined }
      if (text === s.saving.text) {
        // The notice that asked for this save has been acted on.
        const preview: Preview = s.preview.t === 'ready' ? { ...s.preview, notice: undefined } : s.preview
        return [{ type: 'state', state: { ...done, preview } }, { type: 'download', key, format: s.saving.format, filename, body: text }, { type: 'draw' }]
      }
      const why = s.selection.picked.has(context.turns.length)
        ? 'The export changed since the preview: the worker’s latest turn, chosen here, may still be running.'
        : 'The export changed since the preview.'
      if (s.preview.t !== 'idle' && s.preview.key === key) return refetch(done, why)
      return [{ type: 'state', state: { ...done, saveProblem: 'The export changed since its preview, so nothing was saved: save again.' } }, { type: 'draw' }]
    },
    /**
     * A ZIP's bytes are saved as they come: the tower wrote them only because the preview's seal, which covers the text
     * and every file carried, still held. The name is the one the preview gave as Save was pressed.
     */
    savedBundle: (s, { key, bytes }) => {
      if (s.preview.t === 'closed' || s.saving?.key !== key) return []
      const preview: Preview = s.preview.t === 'ready' ? { ...s.preview, notice: undefined } : s.preview
      return [{ type: 'state', state: { ...s, saving: undefined, preview } }, { type: 'download', key, format: 'zip', filename: s.saving.bundle!.filename, body: bytes }, { type: 'draw' }]
    },
    /** A save refused because a chosen document changed since the preview previews again, with what changed. */
    saveFailed: (s, { key, code, message }) => {
      if (s.preview.t === 'closed' || s.saving?.key !== key) return []
      const done = { ...s, saving: undefined }
      if (code === 'moved' && s.preview.t !== 'idle' && s.preview.key === key) return refetch(done, message.replace(/ Preview again before saving\.$/, ''))
      return [{ type: 'state', state: { ...done, saveProblem: message } }, { type: 'draw' }]
    },
    /** A file the share sheet refused for want of a fresh press waits for one. */
    held: (s, { type: _, ...held }) => (s.preview.t === 'closed' ? [] : [{ type: 'state', state: { ...s, held } }, { type: 'draw' }]),
    /** The press a held file waited for shares it, while the preview is still the one it was saved from. */
    share: (s) => {
      const held = s.held
      if (!held || s.preview.t !== 'ready' || s.preview.key !== held.key) return []
      return [{ type: 'state', state: { ...s, held: undefined } }, { type: 'download', ...held }, { type: 'draw' }]
    },
    shareFailed: (s, { message }) => (s.preview.t === 'closed' ? [] : [{ type: 'state', state: { ...s, saveProblem: message } }, { type: 'draw' }]),
  }
  return { handlers, settle, offered, travelling, assetsOf, loadsOf, onlineOf, leftOf, imageable, takesFiles, imaged, inTurns, parts, chosenTurns }
}
