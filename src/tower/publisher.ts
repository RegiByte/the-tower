/**
 * The board's publisher: the board derived from the config and the live system, and the clients of `GET /board`, each
 * sent the newest board whenever the system changes, once a minute, at the end of a grain a card was heard in
 * (`heardMovesAt`) and as a snooze ends (`snoozeEndsAt`), since time alone moves the board. The clients of
 * `GET /board/changes` are sent a whole board first, then each new board as a change from the one before it
 * (`board-patch.ts`), taken once for all of them, each event with the id of the board it brings. One reopened with the id
 * of a board it held (`since`) is sent the changes since it instead, while the publisher keeps them (`board-resume.ts`).
 * While anyone listens (`onBoard`: the extensions' board triggers), each
 * board that differs from the last is also handed to them, frozen.
 */
import { createHash, randomBytes } from 'node:crypto'
import type http from 'node:http'
import type { Writable } from 'node:stream'
import { defineResource, type StartedResource } from 'braided'
import type { PerfResource, Cause } from './perf.ts'
import { logged } from '../logged.ts'
import { allCards, archiveOf, boardOf as boardFrom, withDismissed, callsignLookup, cardReads, cardReadsOf, heardMovesAt, placedOn, snoozeEndsAt, presentBuild, presentCards, type Board, type Card, type CardReads, type PresentBuild, type PendingCounts, type PendingMail, type SystemView, type Viewers } from '../bridge/board.ts'
import { MARKS_STREAM, marksStep, NO_MARKS, seenTurns, type Marks, type Snooze, type Snoozing, type Waking } from '../bridge/marks.ts'
import { appendFact } from '../streams.ts'
import { systemStreamPath } from '../shared/paths.ts'
import { stepsEvery } from '../system.ts'
import { foldBoard, SLOW_MS } from '../bridge/folds.ts'
import { bucketStart } from '../bridge/stats.ts'
import { API_VERSION, apiError, type ApiError } from '../shared/api.ts'
import type { KeysChange } from '../shared/board-patch.ts'
import { advanced, changesSince, restarted, versionIn } from './board-resume.ts'
import type { BoardMsg, ChangeMsg } from '../shared/shelf-page.ts'
import type { Config } from '../shared/model.ts'
import { renderersOf, themesOf, themeUrls } from '../renderers.ts'
import { contributedRenderers, offeredThemes } from '../bridge/extensions.ts'
import { frozen } from '../shared/frozen.ts'
import { errorOf } from './answers.ts'
import { eventStream } from './encoding.ts'
import type { ExtensionsResource } from './extensions.ts'
import type { ConfigResource, SystemResource } from './spine.ts'

export const PUBLISH_DEBOUNCE_MS = 150
/** Time alone moves the board: a worker goes quiet long enough to look stuck. */
const CLOCK_PUBLISH_MS = 60_000

type Deps = { 'core:perf': PerfResource; 'core:config': ConfigResource; 'core:system': SystemResource; 'core:extensions': ExtensionsResource }

/** How long a first board waits for the machine's read: a repo that hangs holds that read for a minute or more. */
const FIRST_BOARD_WAIT_MS = 3000

/** How long archive reads share one build of the system: a renderer reads every floor's archive at once. */
const ARCHIVE_SHARE_MS = 1000

/**
 * What an archive read's core depends on beside the instant it is built: `changes`, every change the system and the
 * extensions report, the facts `viewOf` reads from memory; `config`, the config's text, read from its file by every
 * read, before its watcher reports an edit; `viewers`, the publisher's own memory, which reports no change; `day`, where
 * the archive's day cut falls.
 */
type ArchiveKey = { changes: number; config: string; viewers: string; day: number }

const sameKey = (a: ArchiveKey, b: ArchiveKey) => a.changes === b.changes && a.config === b.config && a.viewers === b.viewers && a.day === b.day

export const publisher = defineResource({
  dependencies: ['core:perf', 'core:config', 'core:system', 'core:extensions'],
  start: ({ 'core:perf': perf, 'core:config': { paths, read: readConfig, served }, 'core:system': system, 'core:extensions': extensions }: Deps) => {
    const boardClients = new Map<http.ServerResponse, Writable>()
    const changeClients = new Map<http.ServerResponse, Writable>()
    const refreshListeners = new Set<(board: Board) => void>()
    const boardListeners = new Set<(board: Board) => void>()
    /** The board every client and listener holds. */
    let published = ''
    /** The board `published` carries, which the next change is taken from: none while the tower can't build one. */
    let publishedBoard: Board | undefined
    /** This run's name and the version of `published`: a change stream's event id, `<run>.<version>`, names the board it brings. */
    const run = randomBytes(4).toString('hex')
    let version = 0
    /** The changes the change streams were sent, kept for a reopened one to resume from. */
    let resume = restarted(version, undefined)
    const changeText = (change: KeysChange) => JSON.stringify({ v: API_VERSION, served, change } satisfies ChangeMsg)
    const event = (text: string, at = version) => `id: ${run}.${at}\ndata: ${text}\n\n`
    /** Takes the gap between the ring's tip and `published` as one change, so the ring reaches the board a change stream is sent. */
    const caughtUp = () => {
      if (publishedBoard) resume = advanced(resume, version, publishedBoard, changeText, published.length).ring
    }
    /**
     * A change stream's first events: the changes from the board at `since` when the ring holds them (one empty change
     * when that is the board now), else the whole board; and whether it resumed, null when it named no board.
     */
    const firstEvents = (since: string | null): { text: string; resumed: boolean | null } => {
      caughtUp()
      const at = since === null || !publishedBoard ? undefined : versionIn(since, run)
      const changes = at === undefined ? undefined : changesSince(resume, at, published.length)
      if (!changes) return { text: event(published), resumed: since === null ? null : false }
      return { text: changes.length ? changes.map((c) => event(c.text, c.to)).join('') : event(changeText({ keys: {} })), resumed: true }
    }
    /** When `published` was built, forgotten if a publish was skipped for lack of readers. */
    let builtAt: number | undefined
    /** Board clients waiting for the next publish to be sent their first board, with the clients they join then and what notes it sent. */
    const starting = new Map<http.ServerResponse, { out: Writable; stream: 'board' | 'changes'; first: (text: string, resumed: boolean | null) => void; since: string | null }>()
    let waiting: PromiseWithResolvers<Board> | undefined
    const hasReaders = () => waiting !== undefined || boardClients.size > 0 || changeClients.size > 0 || starting.size > 0 || boardListeners.size > 0 || refreshListeners.size > 0

    /** The board as a message, and the board when the tower could build it; a failure of the tower's own also goes to its log. */
    const built = (cause: Cause): { text: string; board: Board } | { text: string; board?: undefined; error: unknown } => {
      try {
        const start = perf.active && performance.now()
        const board = derive()
        const text = JSON.stringify({ v: API_VERSION, served, board } satisfies BoardMsg)
        if (start !== undefined) perf.active?.board(start, cause, board, text)
        return { text, board }
      } catch (err) {
        const { code, message } = errorOf(err)
        if (code === 'internal') console.error('board:', err)
        return { error: err, text: JSON.stringify({ v: API_VERSION, served, error: { code, message } } satisfies BoardMsg) }
      }
    }

    /**
     * The chords the renderers keep, read again only when the config's renderers or the extensions' change: their files
     * are the checkout's, the extensions' and the config's roots'.
     */
    let kept: { renderers: string; keeps: string[] } | undefined
    const keepsOf = (config: Config): string[] => {
      const contributed = contributedRenderers(extensions.accepted())
      const renderers = JSON.stringify([config.renderers ?? {}, contributed])
      if (kept?.renderers !== renderers) kept = { renderers, keeps: renderersOf(config, contributed).flatMap((r) => r.keeps ?? []) }
      return kept.keeps
    }

    /** What `GET /renderers` answers from, as a short stamp: the config's default and renderers, and what the accepted extensions contribute. */
    const renderersAtOf = (config: Config): string =>
      createHash('sha1')
        .update(JSON.stringify([config.renderer ?? null, config.renderers ?? {}, extensions.accepted().map((a) => [a.manifest.id, a.manifest.version]), contributedRenderers(extensions.accepted())]))
        .digest('hex')
        .slice(0, 12)

    /** The viewer each open board stream belongs to, and the renderer it is a page of, when it named them. */
    const streamsOf = new Map<http.ServerResponse, { viewer: string; renderer?: string }>()
    /** When the user last acted on each viewer whose board stream is open (`viewer/active`): the tower's memory alone. */
    const actedAt = new Map<string, number>()
    /** The worker each viewer whose board stream is open has selected, by viewer, as it last said (`viewer/selected`). */
    const selectedBy = new Map<string, string>()

    /** The viewers as the board says them: the one the user acted on last, each renderer's, and what each has selected. */
    const viewersNow = (): Viewers => {
      const rendererOf = new Map([...streamsOf.values()].map((s) => [s.viewer, s.renderer]))
      const latest = [...actedAt].sort((a, b) => b[1] - a[1]).map(([viewer]) => viewer)
      const last: Record<string, string> = {}
      for (const viewer of latest) {
        const renderer = rendererOf.get(viewer)
        if (renderer !== undefined && !(renderer in last)) last[renderer] = viewer
      }
      return { ...(latest.length && { active: latest[0] }), ...(Object.keys(last).length && { last }), ...(selectedBy.size && { selected: Object.fromEntries(selectedBy) }) }
    }

    /** Runs `change` on the viewers, publishing the board when what it says of them moved. */
    const changingViewers = (change: () => void) => {
      const was = JSON.stringify(viewersNow())
      change()
      if (JSON.stringify(viewersNow()) !== was) schedulePublish('change')
    }

    /** Whether a board stream open now belongs to `viewer`: the viewer verbs take only those. */
    const streaming = (viewer: string) => [...streamsOf.values()].some((s) => s.viewer === viewer)
    const notStreaming = (viewer: string) => apiError('not_found', `No open board stream belongs to viewer ${viewer}: open GET /board?viewer=${viewer} first`)

    /** The user acted on `viewer`: it is active from now until another acts after it or its last stream closes. */
    const viewerActive = (viewer: string): { t: 'ok' } | ApiError => {
      if (!streaming(viewer)) return notStreaming(viewer)
      changingViewers(() => actedAt.set(viewer, Date.now()))
      return { t: 'ok' }
    }

    /** `viewer` has selected the worker `id`, or none: so until it says otherwise or its last stream closes. */
    const viewerSelected = (viewer: string, id: string | null): { t: 'ok' } | ApiError => {
      if (!streaming(viewer)) return notStreaming(viewer)
      changingViewers(() => (id === null ? selectedBy.delete(viewer) : selectedBy.set(viewer, id)))
      return { t: 'ok' }
    }

    /** A board stream closed: its viewer is forgotten once no open stream belongs to it. */
    const viewerGone = (res: http.ServerResponse) => {
      const viewer = streamsOf.get(res)?.viewer
      streamsOf.delete(res)
      if (viewer === undefined || streaming(viewer)) return
      changingViewers(() => (actedAt.delete(viewer), selectedBy.delete(viewer)))
    }

    /** The user's marks, folded from the tower's own stream as its facts arrive. */
    const marks = system.foldStream({ stream: MARKS_STREAM, scope: 'system', init: NO_MARKS, step: (state, fact) => marksStep(state as Marks, fact), readsPast: stepsEvery, label: 'tower/marks' })
    /** Writes that the user dismissed `keys`: the stream's fold moves, and the board with it. */
    const dismiss = (keys: string[]) => appendFact(systemStreamPath(paths, MARKS_STREAM), MARKS_STREAM, Date.now(), 'd', { keys })
    /** The turns the user saw of the worker keyed `workerKey`, as the marks stand. */
    const seenOf = (workerKey: string) => seenTurns(marks.state() as Marks, workerKey)
    /** Writes that the user saw the worker keyed `workerKey` up to `turns`. */
    const see = (workerKey: string, turns: number) => appendFact(systemStreamPath(paths, MARKS_STREAM), MARKS_STREAM, Date.now(), 's', { workers: { [workerKey]: turns } })
    /** Writes that the user snoozed the worker keyed `workerKey` until `until`, or until it needs them with none. */
    const snooze = (workerKey: string, until: number | undefined) =>
      appendFact(systemStreamPath(paths, MARKS_STREAM), MARKS_STREAM, Date.now(), 'z', { worker: workerKey, ...(until !== undefined && { until }) } satisfies Snoozing)
    /** The snooze of the worker keyed `workerKey` that no wake followed, standing or past, as the marks stand. */
    const snoozeOf = (workerKey: string): Snooze | undefined => (marks.state() as Marks).snoozed[workerKey]
    /** Writes that the user woke the worker keyed `workerKey`. */
    const wake = (workerKey: string) => appendFact(systemStreamPath(paths, MARKS_STREAM), MARKS_STREAM, Date.now(), 'w', { worker: workerKey } satisfies Waking)
    /**
     * What the messages pending for the user are read from, and the change their reads follow: messaging's desk, which
     * starts after the publisher, names them (`mailFrom`).
     */
    let mailOf: () => PendingMail[] = () => []
    let pendingOf: () => PendingCounts = () => new Map()
    let unmailed = () => {}
    const mailFrom = (reads: { userMail: () => PendingMail[]; pendingCounts: () => PendingCounts }, onChange: (listener: () => void) => () => void) => {
      mailOf = reads.userMail
      pendingOf = reads.pendingCounts
      unmailed = onChange(changed)
      changed()
    }

    const viewOf = (): SystemView => viewAt(readConfig())
    const viewAt = (config: Config): SystemView => {
      const offered = offeredThemes(extensions.accepted())
      return {
        config,
        sessions: system.sessions().map(placedOn(config)),
        host: system.live(),
        processes: system.running(),
        peers: system.peers(),
        shells: system.shells(),
        jobs: system.jobs(),
        heldJobs: system.heldJobs(),
        items: system.items(),
        repos: system.repos(),
        firstReads: system.firstReads(),
        logFiles: system.logs(),
        readings: extensions.readings(),
        streams: system.streamMonths(),
        extensions: extensions.registry().extensions,
        stores: extensions.registry().stores,
        paths,
        keeps: keepsOf(config),
        themes: themeUrls(themesOf(config, offered)),
        offeredThemes: Object.fromEntries(Object.entries(offered).map(([name, themes]) => [name, themes.map(({ id, title, extension }) => ({ id, title, extension, ...(config.renderers?.[name]?.theme === id && { picked: true as const }) }))])),
        renderersAt: renderersAtOf(config),
        viewers: viewersNow(),
        marks: marks.state() as Marks,
        mail: mailOf(),
        pending: pendingOf(),
        pressure: system.pressure().pressure,
        now: Date.now(),
      }
    }

    /** Reads of some cards of `view` over its present build (`cardReadsOf`), frozen, as a fold's `ctx.card` and `ctx.cardsSince` give them. */
    const frozenReads = (view: SystemView, built: PresentBuild): CardReads => {
      const reads = cardReadsOf(view, built)
      return { card: (session: string) => frozen(reads.card(session)), cardsSince: (at: number) => frozen(reads.cardsSince(at)) }
    }

    /** Set while extensions fold: a fold reads the board it is handed, never builds one. */
    let folding = false

    /**
     * The core's board, then every running extension's folds on it (`foldBoard`), and the extensions with what they
     * found.
     */
    const derive = (): Board => {
      if (folding) throw new Error('ctx.board() was called inside a fold: a fold reads the board as its ctx.board')
      const view = viewOf()
      const { core, cards, reads, callsignOf } = coreBuilt(view, keyOf(view))
      folding = true
      try {
        const folded = foldBoard({ board: core, cards, ...reads, callsignOf, folders: extensions.folders(), subjects: extensions.subjects(), now: view.now, clock: () => performance.now() })
        perf.active?.folded('board', folded.spent)
        return { ...withDismissed(folded.board, view.marks), extensions: extensions.folded(folded.problems, view.now) }
      } finally {
        folding = false
      }
    }

    const boardOf = (): Board => {
      if (!perf.active) return derive()
      const start = performance.now()
      const board = derive()
      perf.active.board(start, 'direct', board, null)
      return board
    }

    /** Every change the system and the extensions have reported. */
    let changes = 0
    const changed = () => {
      changes++
      schedulePublish('change')
    }

    /**
     * The last build of the system, by a board or an archive read: the core's board, and every card once something reads
     * them (`cards`, the ones the board leaves out included, built on the first call). Archive reads at most
     * `ARCHIVE_SHARE_MS` after it fold on it while its key holds, each then served as a read at the instant it was built.
     * A cache, dropped once that time is over.
     */
    let shared: { key: ArchiveKey; view: SystemView; cards: () => Card[]; core: Board; reads: CardReads; callsignOf: (id: string) => string | undefined } | undefined
    let sharedUntil: NodeJS.Timeout | undefined
    const keyOf = (view: SystemView): ArchiveKey => ({ changes, config: JSON.stringify(view.config), viewers: JSON.stringify(view.viewers), day: bucketStart(view.now, 'day') })

    /**
     * The core's board of `view`, from the cards it can hold (`presentBuild`), every card on demand, and the folds' reads
     * of some cards over the same present build (`frozenReads`), kept as the last build.
     */
    const coreBuilt = (view: SystemView, key: ArchiveKey) => {
      let every: Card[] | undefined
      const built = presentBuild(view)
      shared = { key, view, cards: () => (every ??= frozen(allCards(view))), core: boardFrom(view, built.indices, frozen(built.cards)), reads: frozenReads(view, built), callsignOf: callsignLookup(view, built.indices) }
      clearTimeout(sharedUntil)
      sharedUntil = setTimeout(() => (shared = undefined), ARCHIVE_SHARE_MS).unref()
      return shared
    }

    /** The build an archive read at `now` folds on: the last one while it holds for this read, else a new one. */
    const archiveCore = (now: number) => {
      const view = { ...viewOf(), now }
      const key = keyOf(view)
      if (shared && sameKey(shared.key, key) && now - shared.view.now < ARCHIVE_SHARE_MS) return shared
      return coreBuilt(view, key)
    }

    /** Every session's card, the ones the board leaves out included. */
    const everyCard = (now: number) => allCards({ ...viewOf(), now })
    /** The cards of the sessions live at `now`, each the card `everyCard` makes of it: the board can hold every one (`presentCards`). */
    const liveCards = (now: number) => presentCards({ ...viewOf(), now }).filter((c) => c.live)
    /** Reads of some cards of the system at `now` (`cardReads`): what they build is shared by their calls. */
    const cardsAt = (now: number) => cardReads({ ...viewOf(), now })

    /**
     * A floor's archived cards (`archiveOf`) as the board's own cards are: each running extension's card folds on them
     * and each moved part copied back to its old field. They are folded beside their floor's cards on the core's board,
     * every floor kept, by the card folds alone: what a fold contributes beside its part (badges, actions, lines) stays
     * the board's, and a fold's problem on an archived card goes to the tower's log, the board's problems being the board's,
     * an extension whose card folds take over `SLOW_MS` of the read logged as slowing the read. Reads arriving together
     * share one build of the system (`archiveCore`), each folding its own floor. The read has built every card to find the
     * archived ones, so a fold's `ctx.card` is looked up among them rather than built alone.
     */
    const archivedCards = (project: string, at: number): Card[] => {
      if (folding) throw new Error('an archive was read inside a fold: a fold reads the board as its ctx.board')
      const { view, cards, core, reads, callsignOf } = archiveCore(at)
      const { now } = view
      const every = cards()
      const archived = archiveOf(every, project, now, core.finished)
      const floors = core.floors.map((f) => (f.id === project ? { ...f, cards: [...f.cards, ...archived] } : f))
      const folders = extensions.folders().map((f) => ({ ...f, folds: Object.fromEntries(Object.entries(f.folds).filter(([kind]) => kind === 'card')) }))
      const byId = new Map(every.map((c) => [c.id, c]))
      folding = true
      try {
        const folded = foldBoard({ board: { ...core, floors }, cards, ...reads, card: (session) => byId.get(session), callsignOf, folders, subjects: extensions.subjects(), now, clock: () => performance.now() })
        perf.active?.folded('archive', folded.spent)
        for (const { id, problem } of folded.problems.filter((p) => p.problem.code !== 'slow')) console.error(`${id}: ${problem.message} (${problem.path}${problem.subject ? `, ${problem.subject}` : ''}), folding ${project}'s archive`)
        for (const [id, ms] of folded.spent) if (ms > SLOW_MS) console.error(`${id}: its card folds took ${Math.round(ms)} ms of one read of ${project}'s archive, over ${SLOW_MS} ms: the read waits on them`)
        const ids = new Set(archived.map((c) => c.id))
        return folded.board.floors.find((f) => f.id === project)!.cards.filter((c) => ids.has(c.id))
      } finally {
        folding = false
      }
    }

    /**
     * `next` becomes the board every client and listener holds, unless it is the one they hold: the change streams get it
     * as a change from the last, pushed on the ring, or whole when there is none to take (the last board or this one
     * failed), which starts the ring again.
     */
    const take = (next: { text: string; board?: Board }) => {
      if (next.text === published) return
      const chained = publishedBoard !== undefined && next.board !== undefined
      if (chained && changeClients.size) caughtUp()
      version++
      const moved = chained && changeClients.size ? advanced(resume, version, next.board!, changeText, next.text.length) : undefined
      if (!chained) resume = restarted(version, next.board)
      else if (moved) resume = moved.ring
      published = next.text
      publishedBoard = next.board
      for (const out of boardClients.values()) toBoard(out, published)
      for (const out of changeClients.values()) toChanges(out, moved?.text ?? published)
      if (!next.board) return
      const board = frozen(next.board)
      for (const listener of boardListeners) logged('board listener', listener)(board)
    }

    /**
     * The one publish waiting for the board to move on time alone: the end of the grain a card was last heard in
     * (`heardMovesAt`), when its `heardAt` moves so, or the end of the first snooze with a time (`snoozeEndsAt`),
     * whichever comes first. Each publish replaces it, or clears it when nothing moves; `stop` clears it. A board built
     * across either arms it at a time already past, so it publishes again at once. It writes nothing: the snooze ends
     * because the board is built after its time.
     */
    let heardTimer: NodeJS.Timeout | undefined
    const earliest = (...times: (number | undefined)[]) => {
      const set = times.filter((t) => t !== undefined)
      return set.length ? Math.min(...set) : undefined
    }
    const armHeard = (board: Board | undefined, startedAt: number) => {
      clearTimeout(heardTimer)
      const moves = board && earliest(heardMovesAt(board, startedAt), snoozeEndsAt(board))
      heardTimer = moves === undefined ? undefined : setTimeout(() => schedulePublish('clock'), moves - Date.now()).unref()
    }

    const publish = (cause: Cause) => {
      if (!hasReaders()) {
        builtAt = undefined
        return
      }
      const startedAt = Date.now()
      const next = built(cause)
      builtAt = Date.now()
      if (next.board) waiting?.resolve(next.board)
      else waiting?.reject(next.error)
      waiting = undefined
      take(next)
      armHeard(next.board, startedAt)
      for (const [res, { out, stream, first, since }] of starting) joined(res, out, stream, first, since)
      starting.clear()
      if (publishedBoard) for (const listener of refreshListeners) logged('refresh listener', listener)(publishedBoard)
    }

    /** Clients still reading an event sent earlier: each is sent the newest whole board once it has, the ones between skipped. */
    const behind = new Set<Writable>()

    /** Sends a board stream `text` as `framed` makes it its event, unless it is still reading an earlier one. */
    const sender = (framed: (text: string) => string) => {
      const send = (out: Writable, text: string) => {
        if (out.destroyed || behind.has(out)) return
        if (!out.writableNeedDrain) return void out.write(framed(text))
        behind.add(out)
        out.once('drain', () => {
          behind.delete(out)
          send(out, published)
        })
      }
      return send
    }
    const toBoard = sender((text) => `data: ${text}\n\n`)
    /** A change stream's events carry the id of the board they bring: the one published as they are sent. */
    const toChanges = sender((text) => event(text))

    /** A board stream opened is sent its first events and joins the clients sent every board after them. */
    const joined = (res: http.ServerResponse, out: Writable, stream: 'board' | 'changes', first: (text: string, resumed: boolean | null) => void, since: string | null) => {
      const { text, resumed } = stream === 'changes' ? firstEvents(since) : { text: `data: ${published}\n\n`, resumed: null }
      if (!out.destroyed) out.write(text)
      first(text, resumed)
      ;(stream === 'changes' ? changeClients : boardClients).set(res, out)
    }

    let publishTimer: NodeJS.Timeout | undefined
    const schedulePublish = (cause: Cause) => {
      publishTimer ??= setTimeout(() => {
        publishTimer = undefined
        publish(cause)
      }, PUBLISH_DEBOUNCE_MS)
    }

    const unsubscribe = system.onChange(changed)
    const unheard = extensions.onChange(changed)
    const clock = setInterval(() => schedulePublish('clock'), CLOCK_PUBLISH_MS)

    type Viewer = { viewer: string; renderer?: string } | undefined

    /** A `/board` client: the whole board on every change. */
    const streamBoard = (req: http.IncomingMessage, res: http.ServerResponse, viewer: Viewer) => openBoardStream(req, res, viewer, 'board', null)

    /** A `/board/changes` client: the whole board, or the changes since the board it held (`since`), then each change. */
    const streamChanges = (req: http.IncomingMessage, res: http.ServerResponse, viewer: Viewer, since: string | null) => openBoardStream(req, res, viewer, 'changes', since)

    /** Even a reader that accepts the pending debounce must not see a board left behind while nobody watched. */
    const available = () => builtAt !== undefined && Date.now() - builtAt < CLOCK_PUBLISH_MS

    /** The exemptions on GET /extensions can trail a change until the scheduled publish. */
    const latestBoard = () => publishedBoard && available() ? publishedBoard : boardOf()

    /**
     * Whether the published board is the board now: built since the last change the system, the extensions or a viewer
     * reported, and within the clock, which moves the board on its own. With no reader, changes publish nothing, so it
     * goes stale until a client asks.
     */
    const current = () => available() && publishTimer === undefined

    /** One-shot reads share the streams' next publish when the last one is missing, stale or failed. */
    const currentBoard = (): Promise<Board> => {
      if (current() && publishedBoard) return Promise.resolve(publishedBoard)
      waiting ??= Promise.withResolvers<Board>()
      schedulePublish('client')
      return waiting.promise
    }

    async function firstRead(read: Promise<unknown>) {
      let waited: NodeJS.Timeout | undefined
      try {
        await Promise.race([read, new Promise((resolve) => (waited = setTimeout(resolve, FIRST_BOARD_WAIT_MS)))])
      } finally {
        clearTimeout(waited)
      }
    }

    /** Peer names and checkout paths need the same machine observation as a stream's first event. */
    async function observedBoard(): Promise<Board> {
      const { release, read } = system.watchMachine()
      try {
        await firstRead(read)
        return await currentBoard()
      } finally {
        release()
      }
    }

    /**
     * A board client observes the machine while it holds the board, so its first board already says what runs, unless a
     * read hangs: what it hasn't read yet comes on later boards (a read that finds the machine moved reports a change).
     * It is sent the published board while that is current, else the next publish's, within the debounce: clients that
     * connect together share one build, and none is a broadcast of its own.
     */
    async function openBoardStream(req: http.IncomingMessage, res: http.ServerResponse, viewer: Viewer, stream: 'board' | 'changes', since: string | null) {
      let gone = false
      const first = perf.streams.opened(req, res, stream, viewer)
      const { release, read } = system.watchMachine()
      if (viewer !== undefined) changingViewers(() => streamsOf.set(res, viewer))
      req.on('close', () => {
        gone = true
        const clients = stream === 'changes' ? changeClients : boardClients
        const out = clients.get(res) ?? starting.get(res)?.out
        clients.delete(res)
        starting.delete(res)
        if (out) behind.delete(out)
        viewerGone(res)
        release()
      })
      try {
        await firstRead(read)
      } catch (err) {
        release()
        throw err
      }
      if (gone) return
      const out = eventStream(req, res)
      if (!current()) {
        starting.set(res, { out, stream, first, since })
        return schedulePublish('client')
      }
      joined(res, out, stream, first, since)
    }

    /** No more boards: the clock and the debounce cleared, and every client's stream ended. */
    const stop = () => {
      unsubscribe()
      unheard()
      marks.stop()
      unmailed()
      clearInterval(clock)
      clearTimeout(publishTimer)
      clearTimeout(heardTimer)
      waiting?.reject(new Error('The board publisher stopped'))
      waiting = undefined
      clearTimeout(sharedUntil)
      shared = undefined
      for (const out of [...boardClients.values(), ...changeClients.values(), ...[...starting.values()].map((s) => s.out)]) out.end()
      boardClients.clear()
      starting.clear()
      changeClients.clear()
      boardListeners.clear()
      refreshListeners.clear()
      streamsOf.clear()
      actedAt.clear()
    }

    const subscribe = (listeners: Set<(board: Board) => void>) => (listener: (board: Board) => void) => {
      const board = current() && publishedBoard ? publishedBoard : built('listener').board
      if (board) listener(frozen(board))
      listeners.add(listener)
      return () => void listeners.delete(listener)
    }

    /** The board now and whenever its content changes. */
    const onBoard = subscribe(boardListeners)
    /** The board now and after every debounced refresh, even when only facts outside the board changed. */
    const onRefresh = subscribe(refreshListeners)
    /** Publishes the board again after the debounce, so the refresh listeners hear the system as it is then. */
    const refresh = () => schedulePublish('clock')

    return { board: boardOf, currentBoard, observedBoard, latestBoard, everyCard, liveCards, cardsAt, archivedCards, streamBoard, streamChanges, onBoard, onRefresh, refresh, viewerActive, viewerSelected, dismiss, seenOf, see, snooze, snoozeOf, wake, mailFrom, stop }
  },
  halt: ({ stop }) => stop(),
})
export type PublisherResource = StartedResource<typeof publisher>
