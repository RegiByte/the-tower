/**
 * What a viewer keeps in `tower.store` that every renderer of theirs reads alike, as one record: the waits and offers
 * they dismissed, how often a wait rings, how the brief draws prompts and answers, how Changes draws a diff and whether
 * it shows its file tree, the gone-home crews they unfolded and the order they put crews in, the Stats panel's range, whether tips show and those
 * dismissed for good (`capabilities.ts`), the actions they have seen, and how a document drawn by sections is laid out
 * (its contents, gutter, column and width). `readViewer(tower.store.get)`
 * reads it whole, each field under its key in `VIEWER_KEYS` and `VIEWER_DEFAULT`'s where nothing of its kind is kept; a
 * renderer writes a field with `tower.store.set(VIEWER_KEYS[field], value)`. `tower.store.on(fn)` calls
 * `fn` with each key this page, a page it frames or (since 2.32) another window of the viewer's sets: read the record
 * again there, to pick up what another renderer of theirs chose.
 */
import type { Ring } from './rings.ts'

/** How a viewer reads prompts and answers: markdown rendered, or the text as written. */
export type BriefMarkdown = 'rendered' | 'raw'

/** How the Changes panel draws a file's diff: one column of lines, or the old side and the new side by side. */
export type DiffLayout = 'unified' | 'split'

/** The side of a document drawn by sections that its contents or its gutter sits on. @since 2.53 */
export type DocSide = 'left' | 'right'

/** Where a document's column sits within its frame. @since 2.53 */
export type DocColumn = 'left' | 'center' | 'right'

/** How wide a document reads: a column of a readable measure, placed by `DocColumn`, or the pane's full width. @since 2.73 */
export type DocWidth = 'column' | 'full'

/**
 * The tab a worker opens on where nothing names one: its terminal (its brief once it no longer runs, or where it has no
 * terminal to drive), its brief, or the tab the viewer last picked among a worker's own (`lastTab`). @since 2.%NEXT:tower%
 */
export type WorkerOpens = 'terminal' | 'brief' | 'last'

/** Each way a worker opens, in the order a setting lists them. @since 2.%NEXT:tower% */
export const WORKER_OPENS: readonly WorkerOpens[] = ['terminal', 'brief', 'last']

/** How far back the Stats panel reads: today by hour, or the last 7 or 30 local days by day. */
export type StatsRange = 'today' | 'week' | 'month'

/** What a viewer keeps, alike in every renderer: what they dismissed, how they read, what they have seen. */
export type Viewer = {
  /** The keys of the waits and offers this browser once dismissed: unread since 2.194, when dismissals became the user's marks (`board.dismissed`). */
  dismissed: string[]
  ring: Ring
  briefMarkdown: BriefMarkdown
  diffLayout: DiffLayout
  /** Whether Changes draws the changed files as a tree beside the diffs. */
  changesTree: boolean
  /** The hirers whose gone-home crew is unfolded, by card id. */
  crewsUnfolded: string[]
  /** The crews' heads in the order the viewer put them, by worker key (`workerKeyOf`): `crewTreeIn`. @since 1.143 */
  crewsOrder: string[]
  statsRange: StatsRange
  /** Whether tips show at all. */
  tips: boolean
  /** The tips dismissed for good, by `tipKey`. */
  tipsDismissed: string[]
  /**
   * The actions the viewer has seen, by `actionId`, across every head and renderer of theirs: one an extension offers
   * that isn't here is new to them (`isFresh`, decision `region-overflow`). `null` while nothing was ever kept: `seenOf`.
   * @since 1.138
   */
  seen: string[] | null
  /** The side a document's contents sit on, when they are a column beside it. @since 2.53 */
  docContentsSide: DocSide
  /** The side a document's gutter, its sections' actions, sits on. @since 2.53 */
  docGutterSide: DocSide
  /** Where a document's column sits within its frame. @since 2.53 */
  docColumn: DocColumn
  /** How wide a document reads where the pane is wider than a phone; under 560 px it is always full. @since 2.73 */
  docWidth: DocWidth
  /** Whether a document's contents show as a column beside it, where the pane leaves room for one. @since 2.53 */
  docContents: boolean
  /** The tab a worker opens on where nothing names one. @since 2.%NEXT:tower% */
  workerOpens: WorkerOpens
  /**
   * The view of the worker tab the viewer last picked, a showing's never, kept only while `workerOpens` is `last`;
   * empty while none is. @since 2.%NEXT:tower%
   */
  lastTab: string
}

/** Where `tower.store` keeps each field of a viewer's record. */
export const VIEWER_KEYS = {
  dismissed: 'waits.dismissed',
  ring: 'waits.ring',
  briefMarkdown: 'brief.markdown',
  diffLayout: 'changes.layout',
  changesTree: 'changes.tree',
  crewsUnfolded: 'crews.unfolded',
  crewsOrder: 'crews.order',
  statsRange: 'stats.range',
  tips: 'tips.on',
  tipsDismissed: 'tips.dismissed',
  seen: 'actions.seen',
  docContentsSide: 'documents.contents.side',
  docGutterSide: 'documents.gutter.side',
  docColumn: 'documents.column',
  docWidth: 'documents.width',
  docContents: 'documents.contents',
  workerOpens: 'workers.opens',
  lastTab: 'workers.last-tab',
} as const satisfies { [K in keyof Viewer]: string }

/** What a viewer's record says while they have kept nothing. */
export const VIEWER_DEFAULT: Viewer = { dismissed: [], ring: 'once', briefMarkdown: 'rendered', diffLayout: 'unified', changesTree: false, crewsUnfolded: [], crewsOrder: [], statsRange: 'week', tips: true, tipsDismissed: [], seen: null, docContentsSide: 'left', docGutterSide: 'right', docColumn: 'left', docWidth: 'column', docContents: true, workerOpens: 'terminal', lastTab: '' }

const isStrings = (kept: unknown) => Array.isArray(kept) && kept.every((x) => typeof x === 'string')

/**
 * Whether `kept` is of the kind of `like`, a field's default: a list of strings, a value of the same `typeof`, or for a
 * default of `null`, a list of strings or nothing kept.
 */
const sameKind = (kept: unknown, like: unknown) => (like === null ? kept === null || isStrings(kept) : Array.isArray(like) ? isStrings(kept) : typeof kept === typeof like)

/**
 * What the viewer has seen: `kept`, their record's `seen`, or everything `offered` (`offeredIds(board)`) while nothing
 * was ever kept, so a fresh tower, or a window whose store keeps nothing, shows nothing as new. A renderer writes this
 * once when nothing was kept. @since 1.138
 */
export const seenOf = (kept: string[] | null, offered: readonly string[]): string[] => kept ?? [...offered]

/** `seen` with `ids` added, or `undefined` when it holds them all already, so a renderer writes only on a change. @since 1.138 */
export const sawAll = (seen: readonly string[], ids: readonly string[]): string[] | undefined => {
  const added = ids.filter((id, n) => !seen.includes(id) && ids.indexOf(id) === n)
  return added.length ? [...seen, ...added] : undefined
}

/**
 * The viewer's record as `get` (`tower.store.get`) answers each key: `null` or `undefined` for one never kept. A framed
 * page can write the store, so a value not of its field's kind reads as the default.
 */
export async function readViewer(get: (key: string) => Promise<unknown>): Promise<Viewer> {
  const fields = Object.keys(VIEWER_KEYS) as (keyof Viewer)[]
  const kept = await Promise.all(fields.map((field) => get(VIEWER_KEYS[field])))
  return Object.fromEntries(fields.map((field, i) => [field, sameKind(kept[i], VIEWER_DEFAULT[field]) ? kept[i] : VIEWER_DEFAULT[field]])) as Viewer
}
