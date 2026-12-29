import type { Board, Card, CardResource, Floor, TidyPlan } from '../bridge/board.ts'
import type { Status } from '../bridge/status.ts'
import type { Call, Replies } from './api.ts'
import type { AddedTidy } from './extensions.ts'
import { commandName, esc, sizeOf, span } from './format.ts'
import { withIcons } from './icons.ts'
import { can } from './offered.ts'
import { STATUS_NAME } from './status-words.ts'
import { UNLISTED_VERBS, verbId } from './verb-words.ts'

/** What a floor's Tidy would do and did, row by row, and what workers left running. */

/** What a floor's workers left running, each process with its worker: the oldest worker first, then by pid. */
export const leftoversOf = (f: Floor) =>
  [...f.cards].sort((a, b) => a.startedAt - b.startedAt).flatMap((card) => [...card.resources].sort((a, b) => a.pid - b.pid).map((resource) => ({ card, resource })))

const counted = (n: number, one: string, many: string) => (n ? [`${n} ${n === 1 ? one : many}`] : [])

/** The tidy entries extensions contribute to a floor, in fold order: Tidy lists them after the core's, and Tidy all applies them. @since 1.88 */
export const addedTidyOf = (board: Board, f: Floor): AddedTidy[] => board.adds[`floor:${f.id}`]?.tidy ?? []

const EXTENSION_ENTRY = { one: 'extension entry', many: 'extension entries' }

/** The extensions' entries counted by what each is (`kind`), in the order each kind first comes. */
const countedKinds = (added: AddedTidy[]) => {
  const kinds = new Map<string, { kind: AddedTidy['kind'] & {}; n: number }>()
  for (const { kind = EXTENSION_ENTRY } of added) {
    const seen = kinds.get(kind.one)
    kinds.set(kind.one, { kind, n: (seen?.n ?? 0) + 1 })
  }
  return [...kinds.values()].flatMap(({ kind, n }) => counted(n, kind.one, kind.many))
}

/**
 * A floor's Tidy in a line, before the press: `Tidy: 4 leftovers, 2 finished hires, 1 landed thread`. `added`: the
 * extensions' entries (`addedTidyOf`), each counted by its `kind`.
 */
export const tidyLine = ({ worktrees, branches, prune, logs, streams, splits, screens }: TidyPlan, added: AddedTidy[] = []) => {
  const parts = [
    ...counted(prune.filter((p) => p.t === 'reap').length, 'leftover', 'leftovers'),
    ...counted(prune.filter((p) => p.t === 'kill').length, 'finished hire', 'finished hires'),
    ...counted(worktrees.length, 'worktree', 'worktrees'),
    ...counted(branches.length, 'merged branch', 'merged branches'),
    ...counted(logs.length, 'old log', 'old logs'),
    ...counted(streams.length, 'older history file', 'older history files'),
    ...counted(splits.length, 'archive to split', 'archives to split'),
    ...counted(screens.length, 'old screen recording', 'old screen recordings'),
    ...countedKinds(added),
  ]
  return parts.length ? `Tidy: ${parts.join(', ')}` : 'nothing to tidy'
}

/** What killing a worker costs, in words. */
export const KILL_COST = 'resumable, but its next turn reads the whole conversation again, uncached'

/**
 * Each thing a floor's Tidy would do, as a row: what it is, what happens to it, and the call that does only that, the
 * floor's plan cut down to this row (`POST /tidy` applies any part of the plan as listed).
 */
export type TidyRow = { what: string; does: string; title: string; call: Call<'tidy'> }

const NOTHING: TidyPlan = { worktrees: [], branches: [], prune: [], logs: [], streams: [], splits: [], screens: [] }

/** Each of the floor's Tidy rows: the core's, then each extension entry of `added` (`addedTidyOf`), applied by its extension. */
export const tidyRows = (f: Floor, now: number, added: AddedTidy[] = []): TidyRow[] => {
  const card = (id: string) => f.cards.find((c) => c.id === id)!
  const only = (part: Partial<TidyPlan & { x: Record<string, string[]> }>): Call<'tidy'> => ['tidy', { project: f.id, plan: { ...NOTHING, ...part } }]
  return [
    ...f.tidy.prune.map((p): TidyRow => {
      const c = card(p.id)
      const call = only({ prune: [p] })
      if (p.t === 'kill')
        return { what: c.callsign, does: `kill · landed, ${c.waiting || c.waitsOn ? 'answer unread, ' : ''}${STATUS_NAME[c.status]} ${span(now - p.since)}`, title: `${c.callsign}, hired by ${c.hiredBy!.callsign}: its work has landed and it has sat ${STATUS_NAME[c.status]} for ${span(now - p.since)}. Killed, ${KILL_COST}`, call }
      const r = c.resources.find((r) => r.pid === p.pid)!
      return { what: `${p.pid} ${commandName(r.command)}`, does: `reap · ${c.callsign}`, title: `${r.command}\nleft running by ${c.callsign}, ${STATUS_NAME[c.status]}${r.orphan ? '; orphaned' : ''}`, call }
    }),
    ...f.tidy.worktrees.map((name) => ({ what: `⎇ ${name}`, does: 'remove worktree', title: 'nothing would be lost: clean, and its branch is pushed or absorbed', call: only({ worktrees: [name] }) })),
    ...f.tidy.branches.map((name) => ({ what: `⎇ ${name}`, does: 'delete merged branch', title: 'absorbed into its base', call: only({ branches: [name] }) })),
    ...(f.tidy.logs.length ? [{ ...oldLogsRow(f.tidy.logs), call: only({ logs: f.tidy.logs }) }] : []),
    ...(f.tidy.streams.length ? [{ ...oldStreamsRow(f.tidy.streams), call: only({ streams: f.tidy.streams }) }] : []),
    ...(f.tidy.splits.length ? [{ ...splitsRow(f.tidy.splits), call: only({ splits: f.tidy.splits }) }] : []),
    ...(f.tidy.screens.length ? [{ ...screensRow(f.tidy.screens), call: only({ screens: f.tidy.screens }) }] : []),
    ...added.map(({ cap, key, label, hint, does }) => ({ what: label, does: does ?? `apply · ${cap}`, title: does ? (hint ?? label) : `${hint ?? label}: applied by ${cap}`, call: only({ x: { [cap]: [key] } }) })),
  ]
}

/** The system's stream months Tidy would archive, in one row: every floor's Tidy lists them. */
const oldStreamsRow = (streams: TidyPlan['streams']): Omit<TidyRow, 'call'> => {
  const n = `${streams.length} older history ${streams.length === 1 ? 'file' : 'files'}`
  return {
    what: `▤ ${n}`,
    does: `archive · ${sizeOf(streams.reduce((sum, m) => sum + m.bytes, 0))}`,
    title: `Compress ${n} (${streams.map((m) => m.file).join(', ')}). Usage, limits and extension history stay available.`,
  }
}

/** The logs Tidy would archive, in one row: a floor can hold hundreds. */
const oldLogsRow = (logs: TidyPlan['logs']): Omit<TidyRow, 'call'> => {
  const n = `${logs.length} old ${logs.length === 1 ? 'log' : 'logs'}`
  return {
    what: `▤ ${n}`,
    does: `archive · ${sizeOf(logs.reduce((sum, l) => sum + l.bytes, 0))}`,
    title: `${n} of workers that ended more than retention.days ago, gzipped in place: cards, briefs, screens and stats read the same`,
  }
}

/** The archives Tidy would split in two, in one row: a floor can hold hundreds. */
const splitsRow = (splits: TidyPlan['splits']): Omit<TidyRow, 'call'> => {
  const n = `${splits.length} ${splits.length === 1 ? 'archive' : 'archives'}`
  return {
    what: `▤ ${n}`,
    does: `split · ${sizeOf(splits.reduce((sum, l) => sum + l.bytes, 0))}`,
    title: `Split ${n}, each into its facts and its screen recording, checked byte for byte before it is replaced: cards, briefs, screens and stats read the same, and a cold start reads the facts alone`,
  }
}

/** The screen recordings Tidy would trim, in one row: a floor can hold hundreds. */
const screensRow = (screens: TidyPlan['screens']): Omit<TidyRow, 'call'> => {
  const n = `${screens.length} old screen ${screens.length === 1 ? 'recording' : 'recordings'}`
  return {
    what: `▤ ${n}`,
    does: `trim · ${sizeOf(screens.reduce((sum, l) => sum + l.bytes, 0))}`,
    title: `Trim ${n} of workers that ended more than retention.screenDays ago to the last screen of each. This can't be undone: an earlier moment can no longer be replayed. Cards, briefs, facts, stats and each last screen stay`,
  }
}

/**
 * The floor's archives kept whole, in a line beside Tidy's rows and not one to press: `text` counts them, `tip` names
 * each and why its split failed its check. `undefined` when there are none. @since 2.%NEXT:tower%
 */
export const keptWholeLine = (f: Pick<Floor, 'keptWhole'>): { text: string; tip: string } | undefined => {
  if (!f.keptWhole?.length) return undefined
  const n = f.keptWhole.length
  return {
    text: `${n} ${n === 1 ? 'archive' : 'archives'} kept whole`,
    tip: `The split rule doesn't read ${n === 1 ? 'it' : 'them'}, so nothing to do here: facts and screens read as before, and only a cold start reads ${n === 1 ? 'it' : 'them'} whole.\n${f.keptWhole.map((k) => `${k.id}: ${k.why}`).join('\n')}`,
  }
}

/** What Tidy did, in a line. */
export const tidiedLine = (r: Replies['tidy']) => {
  const done = [
    ...counted(r.reaped.length, 'process reaped', 'processes reaped'),
    ...counted(r.killed.length, 'hire killed', 'hires killed'),
    ...r.removed,
    ...r.deleted,
    ...counted(r.archived.length, 'log archived', 'logs archived'),
    ...counted(r.streams.length, 'stream month archived', 'stream months archived'),
    ...counted(r.split.length, 'archive split', 'archives split'),
    ...counted(r.trimmed.length, 'screen recording trimmed', 'screen recordings trimmed'),
    ...Object.entries(r.x ?? {}).flatMap(([cap, a]) => ('done' in a ? a.done.map((key) => `${cap}'s ${key}`) : [])),
  ]
  const skipped = [
    ...r.skipped,
    ...Object.entries(r.x ?? {}).flatMap(([cap, a]) => ('done' in a ? a.skipped.map((key) => `${cap}'s ${key}`) : [`${cap}'s entries: ${a.message}`])),
  ]
  const line = done.length ? `tidied: ${done.join(', ')}` : 'nothing to tidy'
  return skipped.length ? `${line}; skipped ${skipped.join('; ')}` : line
}

/** Where a worker's turn has ended and nothing it started will open another: what still runs is what it left. */
const STOPPED: ReadonlySet<Status> = new Set(['idle', 'done', 'failed', 'exited', 'lost'])

/**
 * Whether a menu or the palette offers ending what a worker runs. A worker's resources are every process under its
 * session but its own Claude, so in a turn they are its tool commands in flight, a running Bash beside a call held on a
 * screen (`needs_input`, `blocked`) included, and while it watches they are the background work that will wake it.
 */
export const offersReap = (c: Card) => can(c, 'reap') && STOPPED.has(c.status)

/** A card's verbs as a list of them offers them: none of `UNLISTED_VERBS`, and `reap` only while it offers one. */
export const listedCardActions = (c: Card) => c.actions.filter((a) => !UNLISTED_VERBS.has(verbId('card', a.verb)) && (a.verb !== 'reap' || offersReap(c)))

/**
 * A server a running worker listens on is framed at the machine's `localhost`, which reaches it on IPv4 or IPv6, and
 * only from a page served on that machine's loopback too: elsewhere (the phone through the network) `localhost` is the
 * viewing device, and an https page frames no http one. Its page is never served under the tower's origin, whose
 * requests the API takes as the user's. @since 2.192
 */
export const serverUrl = (port: number) => `http://localhost:${port}`

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]'])

/** Whether a page served at `hostname` (`location.hostname`) reaches a worker's servers (`serverUrl`). @since 2.192 */
export const reachesServers = (hostname: string) => LOOPBACK.has(hostname)

/** Why a page that doesn't reach a worker's servers offers none to open. @since 2.192 */
export const SERVERS_UNREACHED = 'this page reaches the tower over the network, where localhost is this device, not the tower’s machine: open it in a browser there'

/** A server's tab name: its program and first argument, each path by its last part. */
const programOf = (command: string) =>
  command
    .split(' ')
    .slice(0, 2)
    .map((part) => part.slice(part.lastIndexOf('/') + 1))
    .join(' ')

/** The call that puts a running worker's server, at `port`, beside it: the `show` verb, named by its program. @since 2.192 */
export const showServerCall = (c: Pick<Card, 'id'>, r: Pick<CardResource, 'command'>, port: number): Call<'show'> => [
  'show',
  { id: c.id, kind: 'url', target: serverUrl(port), title: `${programOf(r.command)} :${port}` },
]

/** The one line that ends them all, through `reapAsk`'s confirm: `End 3 processes…`. */
export const reapLine = (c: Card) => `End ${c.resources.length} ${c.resources.length === 1 ? 'process' : 'processes'}…`

/** What a renderer asks before ending everything a worker left running. */
export const reapAsk = (c: Card) => `End what ${c.callsign} left running?\n\n${c.resources.map((r) => `${r.pid}  ${r.command}`).join('\n')}`

/**
 * What a renderer asks before doing one of Tidy's rows, or all of them. The floor's `tidy` call applies every extension
 * entry too: a renderer offering it passes `added` (`addedTidyOf`), so the ask lists them.
 */
export const tidyRowAsk = (r: TidyRow) => `${r.what}: ${r.does}?\n\n${r.title}`
/** What is asked before a floor is tidied whole: every row, and what is done to it. */
export const tidyAllAsk = (f: Floor, now: number, added: AddedTidy[] = []) => `${tidyLine(f.tidy, added)}\n\n${tidyRows(f, now, added).map((r) => `${r.what}: ${r.does}`).join('\n')}\n\nDo all of it?`

/** A Tidy or edited landing row whose `.wt`, `.n` and `.st` classes the renderer styles. The renderer supplies trusted button HTML and handles its presses. */
export const tidyRowHtml = (r: Pick<TidyRow, 'what' | 'does' | 'title'>, button: string) =>
  `<div class="wt" data-tip="${esc(r.title)}"><span class="n"><b>${withIcons(esc(r.what))}</b></span><span class="st">${esc(r.does)}</span>${button}</div>`
