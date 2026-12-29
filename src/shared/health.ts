import type { Board, BoardRuntime, Card } from '../bridge/board.ts'
import type { Attention } from '../bridge/life.ts'
import { esc } from './format.ts'

/** The tower's own state in words: the host, the daemons a verb needs, a board error and an untested runtime. */

/** Why the board says `hostOutdated`, and what ends it. */
export const HOST_OUTDATED = 'the running host is older than the tower: it updates when restarted (tower down, then tower up), which ends every session and shell'

/** The host as the board reads it: answering, answering with older code than the tower's, or not answering. */
/** `unknown` is a renderer's while the tower doesn't answer (a `disconnected` board error): no board says. */
export type HostState = 'up' | 'outdated' | 'down' | 'unknown'
/** How the host stands: up, up on older code, or down. */
export const hostState = (b: Pick<Board, 'hostUp' | 'hostOutdated'>): HostState => (!b.hostUp ? 'down' : b.hostOutdated ? 'outdated' : 'up')
/** How loudly the host's state asks for you, in the attention colours: an outdated host wants a restart some time, a host down now. */
export const HOST_ATTENTION: Record<HostState, Attention> = { up: 'quiet', outdated: 'working', down: 'broken', unknown: 'quiet' }
/** Each state of the host in two words. */
export const HOST_NAME: Record<HostState, string> = { up: 'host up', outdated: 'host outdated', down: 'host down', unknown: 'host unknown' }
/** What each state of the host means for the sessions, and what to do about it. */
export const HOST_MEANS: Record<HostState, string> = {
  up: "host up: the process that holds every session's terminal answers",
  outdated: `host outdated: ${HOST_OUTDATED}`,
  unknown: "host unknown: the tower isn't answering, so nothing reads the host's state until it is back",
  down: "host down: nothing holds the sessions' terminals. Running sessions read lost (each stays resumable), and nothing can start, resume or take keys until it runs again: tower up",
}

/** The daemons a verb needs running: the host holds every session's terminal, the terms daemon every shell. */
const NEEDS = { spawn: 'host', cut: 'host', resume: 'host', 'carry-on': 'host', 'let-go': 'host', shell: 'terms' } as const
/** A verb that needs a daemon running (`whyNot` says why it can't run now). */
export type DaemonVerb = keyof typeof NEEDS
const DOWN = { host: 'the host is down: tower up starts it', terms: 'the terms daemon is down: tower up starts it' } as const

/**
 * Why a verb can't run now because a daemon it needs is down, as a sentence: a renderer draws the verb disabled with
 * it in place of leaving it out. `undefined` while the daemon runs.
 */
export const whyNot = (b: Pick<Board, 'hostUp' | 'termsUp'>, verb: DaemonVerb): string | undefined =>
  (NEEDS[verb] === 'host' ? b.hostUp : b.termsUp) ? undefined : DOWN[NEEDS[verb]]

/** What a renderer heads a board error with: the tower lost, or the board it can't build. */
export const boardErrorTitle = (code: string) => (code === 'disconnected' ? 'Connection to the tower lost' : "The tower couldn't load your floors and workers")

/**
 * A board error as every renderer shows it over the last board it drew: its title, what it says and, while the tower is
 * lost, since when that board stands. Lost is reconnecting: `tower.js` reopens the stream until the tower answers.
 * @since 2.192
 */
export const boardErrorHtml = (error: { code: string; message: string }, lostAt: number | undefined) =>
  `<b>${esc(boardErrorTitle(error.code))}</b>${esc(error.message)}${
    lostAt === undefined ? '' : `<small>what you see is how it stood at ${new Date(lostAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small>`}`

/** Why a session of `runtime` is flagged untested, and what ends it. */
export const untestedTitle = ({ label, tested }: Pick<BoardRuntime, 'label' | 'tested'>) =>
  `the tower is tested on ${label} ${tested.lowest} to ${tested.highest}: another release may change what the tower reads, and the board can go quietly wrong (a worker stuck working, waits that never come)`

const untestedOf = (board: Pick<Board, 'runtimes'>) => Object.values(board.runtimes).filter((r) => r.untested.length)

const runtimeUntestedLine = (r: BoardRuntime) => `${r.label} ${r.untested.join(', ')} untested`

/** That line with its reason on hover, a span per runtime. It can run long (several releases, a build suffix): it takes a line of its own. */
export const untestedHtml = (board: Pick<Board, 'runtimes'>) =>
  untestedOf(board)
    .map((r) => `<span class="untested" data-tip="${esc(untestedTitle(r))}">${esc(runtimeUntestedLine(r))}</span>`)
    .join('') || undefined

/** A worker's own flag beside its stats: `undefined` while its runtime's release is tested or unknown. */
export const untestedFlagHtml = (c: Pick<Card, 'runtime' | 'runtimeRelease' | 'runtimeUntested'>, board: Pick<Board, 'runtimes'>) => {
  if (!c.runtimeUntested) return undefined
  const r = board.runtimes[c.runtime]
  return `<span class="untested" data-tip="${esc(untestedTitle(r))}">${esc(r.label)} ${esc(c.runtimeRelease!)} untested</span>`
}

/** A worker whose tower mod didn't load, in a few words: the likeliest cause is a runtime older than the tested range. @since 2.%NEXT:tower% */
export const pluginUnloadedLine = ({ label, tested }: Pick<BoardRuntime, 'label' | 'tested'>) => `tower mod didn't load (${label} older than ${tested.lowest}?)`

/** Why a worker is flagged for its tower mod, and where to look. @since 2.%NEXT:tower% */
export const pluginUnloadedTitle = ({ label, tested }: Pick<BoardRuntime, 'label' | 'tested'>) =>
  `the tower mod didn't load in this session: ${label} raised its own events but none of the mod's, so the worker's tool calls, turns and asks go unread and its card says little. ${label} refuses a mod it can't read: one older than ${tested.lowest} can't load it (tower doctor names the release); otherwise ${label}'s debug log says why`

/** A worker's own flag for a tower mod that didn't load: `undefined` while it loaded. @since 2.%NEXT:tower% */
export const pluginUnloadedFlagHtml = (c: Pick<Card, 'runtime' | 'pluginUnloaded'>, board: Pick<Board, 'runtimes'>) => {
  if (!c.pluginUnloaded) return undefined
  const r = board.runtimes[c.runtime]
  return `<span class="untested" data-tip="${esc(pluginUnloadedTitle(r))}">${esc(pluginUnloadedLine(r))}</span>`
}

/** The live workers whose tower mod didn't load, a line per runtime with the reason on hover. @since 2.%NEXT:tower% */
export const pluginUnloadedHtml = (board: Pick<Board, 'runtimes' | 'floors'>) =>
  Object.entries(board.runtimes)
    .map(([id, r]) => [r, board.floors.flatMap((f) => f.cards).filter((c) => c.live && c.runtime === id && c.pluginUnloaded).map((c) => c.callsign)] as const)
    .filter(([, callsigns]) => callsigns.length)
    .map(([r, callsigns]) => `<span class="untested" data-tip="${esc(pluginUnloadedTitle(r))}">${esc(`${callsigns.join(', ')}: ${pluginUnloadedLine(r)}`)}</span>`)
    .join('') || undefined

/** Why a lost connection or an unavailable daemon holds a verb back, or `undefined` when it can run. */
export const heldWhy = (board: Pick<Board, 'hostUp' | 'termsUp'>, lost: boolean, verb: DaemonVerb) => (lost ? HOST_MEANS.unknown : whyNot(board, verb))

/** An inert button whose tip explains why a daemon verb is unavailable. Pass trusted HTML for `inner`. */
export const heldButtonHtml = (why: string, cls: string, label: string, inner: string) =>
  `<button class="held ${cls}" aria-disabled="true" aria-label="${esc(label)}" data-tip="${esc(why)}">${inner}</button>`
