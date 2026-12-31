/**
 * The tower's directory, the workers' verbs of the `tower` command (`src/cli.ts`): who this session is and who else
 * is on duty, read from the running tower's board, and the floor's collections. An agent reaches another through
 * Claude Code's own messaging, by the `peer` name listed here. The tower mod puts the command on every session's PATH
 * (`src/mod/bin/tower`). The verbs are the workers' of the command's table (`src/cli-verbs.ts`), each run by its
 * handler in `WORKER_RUNS`.
 *
 * `show`, `open`, `keep` and `home` naming oneself are facts about this session: they go through the tower's `fact`
 * verb, the host logs them (`tower.show`, `tower.keep`, `tower.leave`), and every renderer draws them from the board.
 * `hire` and `review` spawn with `hire`: the tower weighs the hire against the limits and logs `tower.hire` in this
 * session's log. An item is called by its tag, as every renderer shows it.
 * Agents edit kept items in their files, and delete them only when the user said to, for each one. Review threads are
 * written only through the reviews extension's words, which append.
 */
import { existsSync, fstatSync, readFileSync, realpathSync } from 'node:fs'
import path from 'node:path'
import type { Board, Card, Floor, FloorCollection, FloorItem, KeptBy } from './bridge/board.ts'
import { ORIGIN_WORDS, type Brief, type Turn } from './bridge/turns.ts'
import type { Shown } from './bridge/facts.ts'
import { callerHeaders, type Replies } from './shared/api.ts'
import type { Flow, OpenStage, Stage } from './shared/flows.ts'
import { fieldColumn } from './shared/fields.ts'
import { nextSlot, ruleWords, slotWords } from './shared/slots.ts'
import { capabilityOf, FACT_DOOR, type Deprecated, type ExtensionView } from './shared/extensions.ts'
import { addressed, MESSAGING_WORDS, namesBare, type OnDuty, printed, requestOf, wordHelp, wordsHelp } from './messaging/words.ts'
import { helpLines, jsonArgument, jsonRefusal, missingLine, parseWord, printedOf, readUrl, stdinConflict, unknownWordLines, usageOf, wordNamed, type Word } from './shared/cli-words.ts'
import { renderersOf } from './renderers.ts'
import { contributedIn } from './extensions.ts'
import { layoutOf } from './shared/views.ts'
import type { BoardMsg, Reads } from './shared/shelf-page.ts'
import type { WorkerContext, WorkerDirectory } from './bridge/workers.ts'
import { callOf, can } from './shared/offered.ts'
import { CLI_REGIONS, landing, landingLine } from './shared/regions.ts'
import { shelfSource } from './shared/shelf-words.ts'
import { hireBlocked, modelNote, runtimeRefusal, spawnCall, spawnForm, type SpawnForm } from './shared/spawn-form.ts'
import { GIST_MARK, gistLine, statusName, UNRESUMABLE_TITLE } from './shared/status-words.ts'
import { gistRepeatsHead, type Head } from './shared/head.ts'
import { itemKey } from './shared/subjects.ts'
import { hirerName } from './shared/worker-details.ts'
import { stateName, extensionLine, onDiskLine, problemLine, problemsLeftLine } from './shared/extension-words.ts'
import { RUNTIMES, TOWER_WIDE, towerUrl, type Renderer, type Runtime, type ShelfEntry } from './shared/model.ts'
import { tagOf } from './shared/tags.ts'
import { titled, titleIn } from './shared/titles.ts'
import { briefParts, sessionLabel, type BriefPart } from './shared/brief.ts'
import { configPath } from './shared/paths.ts'
import { readConfig } from './system.ts'
import { mediaTypeOf } from './shared/media.ts'
import { contributedRefusal } from './bridge/stores.ts'
import { isMidTurn } from './bridge/status.ts'
import { CliError, isSandboxed, sandboxRefused } from './cli-error.ts'
import { checkFolder, freezeFolder, replayFolders, repliesOfFolders, type Replay, type ReplyComparison } from './extension-check.ts'
import { plural, when, ago, sizeOf, base, modelName, sliceWhole } from './shared/format.ts'
import type { LaunchPart, LaunchText } from './shared/launch.ts'
import type { Ask, Replied } from './bridge/replay.ts'
import type { MachineRead } from './shared/api.ts'
import { jobsLeftWords } from './shared/duty.ts'
import { workerKeyOf, exemptionWords, findCard, hiresOf, sentHome, holdersOf, workerAt } from './shared/crews.ts'
import type { MessagingReads } from './messaging/reads.ts'
import { usageLine, type Run, type VerbOf, type WordOwner } from './cli-verbs.ts'
import { SHELF_KINDS } from './shelf.ts'
import { recentJobs, type Job } from './bridge/jobs.ts'
import { messages } from './sse.ts'
import { look } from './look.ts'

/** The running tower's URL, from the config's `port`. */
const towerAt = (): string => towerUrl(readConfig(configPath()))

const me = process.env.TOWER_SESSION_ID
const now = Date.now()

/**
 * Whether stdin carries text: a pipe or a file (a heredoc, `|`, `<`). A terminal, a character device or a socket gives
 * none, since a socket may never end: Claude Code's Bash tool holds one open as stdin when the command contains `<<`.
 */
export const textOnStdin = (): boolean => {
  const stdin = fstatSync(0)
  return stdin.isFIFO() || stdin.isFile()
}

/** Stdin read as a stream to its end: a pipe whose writer hasn't written yet is waited on. */
export const readStdin = async (): Promise<string> => {
  const chunks: Buffer[] = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  return Buffer.concat(chunks).toString('utf8')
}

/** A fetch no tower took: nothing listens at its address. */
const isRefused = (err: { cause?: { code?: string } }) => err.cause?.code === 'ECONNREFUSED'

const noTower = (err: { cause?: { code?: string }; message: string }) => new CliError(`No tower answers at ${towerAt()} (${err.cause?.code ?? err.message})`, 'the user starts it with `tower up`')

/** Why no tower took a request: a sandbox's refusal, or nothing there to answer. */
const unreachable = (err: { cause?: { code?: string }; message: string }) => (isSandboxed(err) ? sandboxRefused(towerAt()) : noTower(err))

/** A GET of the tower's `route` as this worker; a request `signal` ended is its own error, not a tower that isn't there. */
const towerFetch = (route: string, signal: AbortSignal | undefined): Promise<Response> =>
  fetch(`${towerAt()}${route}`, { headers: callerHeaders(me), signal }).catch((err) => {
    throw signal?.aborted ? err : unreachable(err)
  })

const towerGet = (route: string): Promise<Response> => towerFetch(route, undefined)

/** Every extension and its words, as `tower x` reads them; none when no tower listens, or one too old to read them. */
export const wordOwners = async (): Promise<WordOwner[] | undefined> => {
  const res = await fetch(`${towerAt()}/extensions`, { headers: callerHeaders(me) }).catch((err) => {
    if (isRefused(err)) return undefined
    throw unreachable(err)
  })
  return res?.ok ? ((await res.json()) as Reads['extensions']).extensions : undefined
}

/**
 * The first board on `/board` that `holds`: the stream's first event is the board the tower published last, each later
 * one the board after a change, debounced.
 */
const boardWhere = async (holds: (board: Board) => boolean, signal: AbortSignal | undefined): Promise<Board> => {
  const res = await towerFetch('/board', signal)
  for await (const msg of messages<BoardMsg>(res)) {
    if ('error' in msg) throw new CliError(`The tower can't build the board: ${msg.error.message}`)
    if (holds(msg.board)) return msg.board
  }
  throw new CliError('The tower closed the board stream before sending a board')
}

/** The board the tower published last. */
const readBoard = (): Promise<Board> => boardWhere(() => true, undefined)

/** Whom a bare name in `tower m send` or `reply` can address, read from the board. */
const onDutyOf = (board: Board): OnDuty => ({ callsigns: new Set(board.floors.flatMap((f) => f.cards).filter((c) => c.onDuty).map((c) => c.callsign)), user: board.user.name })

const NO_ONE: OnDuty = { callsigns: new Set(), user: '' }

/** How long `tower hire` waits for a board that shows its new worker: the tower publishes one within its debounce of tracking the session. */
const HIRED_CARD_WAIT_MS = 10_000

type CrewFloor = WorkerDirectory['floors'][number]
type Member = CrewFloor['rows'][number]['card']
type Contact = Pick<Card, 'id' | 'callsign' | 'peer' | 'runtime' | 'live' | 'enteredAt' | 'context' | 'model'>
type CollectionInfo = WorkerContext['collections'][number]

const floorTitle = (floor: Pick<Floor, 'name' | 'id'>) => `${floor.name} (floor "${floor.id}")`

/** How another worker reaches this one now: its SendMessage name, or, on a runtime with none, the tower's mail or a prompt. */
const reachWords = (runtimes: Board['runtimes'], card: Contact): string => {
  if (card.peer) return `message as "${card.peer}"`
  const runtime = runtimes[card.runtime]
  if (!card.live) return `not reachable: its ${runtime.label} is not running`
  return runtime.absent.includes('peers')
    ? `no SendMessage on ${runtime.label}: \`tower m send @${card.callsign} <text>\` mails it, \`tower submit ${card.id} <text>\` types a prompt to it`
    : `not reachable yet: its ${runtime.label} is not up`
}

/** A card's share of its model's context window, as last measured; nothing before the first reading. */
const contextWords = (card: Contact) => (card.context === undefined ? '' : `context ${card.context}%`)

/** What a worker's line in `tower agents` and `tower agent` says of it, after its callsign. */
const cardFacts = (card: Contact, status: string, runtimes: Board['runtimes'], now: number): string[] =>
  [status, `for ${ago(now - card.enteredAt)}`, reachWords(runtimes, card), modelName(card.model), contextWords(card)].filter(Boolean)

const cardLines = (card: Member, runtimes: Board['runtimes'], me: string | undefined, now: number, depth = 0): string[] => {
  const indent = '    '.repeat(depth)
  const facts = cardFacts(card, statusName(card), runtimes, now)
  const gist = gistRepeatsHead(card, card.head) ? '' : gistLine(card).replace(/\s+/g, ' ')
  return [
    `${indent}  ${depth ? '└ ' : ''}${card.callsign}${titleAfter(card.head)}${card.id === me ? ' (you)' : ''}  ·  ${facts.join('  ·  ')}${depth || hiredOff(card) ? `  ·  ${reportLine(card)}` : ''}`,
    `${indent}    in ${card.cwd}`,
    ...(gist ? [`${indent}    ${gist}`] : []),
  ]
}

/** A worker's title after its callsign, whole and quoted; nothing without one. */
const titleAfter = (head: Head | undefined) => (head ? ` "${head.title}"` : '')

const reportLine = (card: Member) =>
  card.crew ? `in ${card.crew.callsign}'s crew, by ${card.crew.by}` : `hired by ${hirerName(card.hiredBy!, card.project)}`

/** A worker hired from another floor: it heads a crew on its own, and is linked under its hirer's there. */
const hiredOff = (card: Pick<Card, 'hiredBy' | 'project'>) => card.hiredBy !== undefined && card.hiredBy.project !== card.project

/** A hire on another floor under its hirer's crew: one line pointing to its card there. */
const awayLine = (card: Member, depth: number) => `${'    '.repeat(depth)}  └ ${card.callsign}  ·  ${statusName(card)}  ·  on ${card.project}`

const floorLines = (floor: CrewFloor, runtimes: Board['runtimes'], me: string | undefined, now: number): string[] => [
  `${floorTitle(floor)}: ${floor.onDuty} on duty`,
  ...floor.rows.flatMap(({ card, depth, away }) => (away ? [awayLine(card, depth)] : cardLines(card, runtimes, me, now, depth))),
]

const ownSession = (me: string | undefined) => {
  if (!me) throw new CliError('TOWER_SESSION_ID is not set: this Claude was not started by the tower, so it has no place in it')
  return me
}

const readContext = async (session: string): Promise<WorkerContext> => {
  const reply: Reads['board/workers/<id>'] | Failure = await (await towerGet(`/board/workers/${encodeURIComponent(session)}`)).json()
  if (isFailure(reply)) throw new CliError(reply.message)
  return reply
}

const ownCard = (board: Board, me: string | undefined): Card => {
  ownSession(me)
  const card = board.floors.flatMap((f) => f.cards).find((c) => c.id === me)
  if (!card) throw new CliError(`The tower has no session "${me}"`)
  return card
}

/** How other workers reach this worker, as its runtime allows. */
const peerLine = (runtime: Board['runtimes'][string], card: WorkerContext['card']): string => {
  if (card.peer) return `Other Claude sessions message you as "${card.peer}".`
  return runtime.absent.includes('peers')
    ? `${runtime.label} has no SendMessage: others mail you with \`tower m send @${card.callsign} <text>\`, or type a prompt to you with \`tower submit ${card.id} <text>\`.`
    : `Your ${runtime.label} session name is not known to the tower yet.`
}

const whoami = (board: WorkerContext): string[] => {
  const { card, floor } = board
  return [
    `You are ${card.callsign}${titleAfter(card.head)}, session ${card.id}, a worker on ${floorTitle(floor)}.`,
    peerLine(board.runtime, card),
    ...(card.context === undefined ? [] : [`You've used ${card.context}% of your context window, as last measured, which may trail your latest steps.`]),
    ...(card.hiredBy ? [`${hirerWords(card)} hired you: \`tower agent ${card.hiredBy.callsign}\` says how to reach it.`] : []),
    ...(card.crew ? [crewLine(card.crew, card.hiredBy)] : []),
    ...(card.exempt ?? []).map((e) => `You are ${exemptionWords(e)}.`),
    ...board.lines,
    ...(card.worktree ? worktreeLines(board.paths, card.worktree) : [`You work in ${card.cwd}.`]),
    `The floor's hub is ${floor.hub}${floor.repos?.length ? `, with repos ${floor.repos.map(base).join(', ')}` : ''}.`,
    `The tower answers at ${towerAt()}: the user's page, and the API (\`tower api\` lists it).`,
    shelfLine(floor),
    ...collectionsLines(floor),
    ...towerCollectionsLines(board),
    ...guidanceLines(board.guidance),
    `The tower's config is ${board.config}: \`tower config get|add|append|set|remove\` reads and edits it through the tower, and \`tower config check\` checks it.`,
  ]
}

/** A worker's crew, its lead said as whom it reports to (`withReports`) when that lead isn't its hirer. */
const crewLine = (crew: NonNullable<Card['crew']>, hiredBy: Card['hiredBy']): string => {
  const reach = `\`tower agent ${crew.callsign}\` says how to reach it.`
  return crew.callsign === hiredBy?.callsign
    ? `You are in ${crew.callsign}'s crew, by ${crew.by}: ${reach}`
    : `You report to ${crew.callsign}${hiredBy ? ' now' : ''}: you are in its crew, by ${crew.by}. ${reach}`
}

/** A worker's hirer, with its floor when it hired from another: `PEDRINHO-33 (floor tower)`. */
const hirerWords = (card: WorkerContext['card']) => `${card.hiredBy!.callsign}${hiredOff(card) ? ` (floor ${card.hiredBy!.project})` : ''}`

const shelfEntryName = (entry: ShelfEntry): string => `"${entry.label}" (${SHELF_KINDS.find((kind) => kind in entry)} ${shelfSource(entry)})`

const shelfLine = (floor: WorkerContext['floor']): string =>
  floor.shelf?.length
    ? `The floor's shelf, the pages the user reads beside its sessions: ${floor.shelf.map(shelfEntryName).join(', ')}.`
    : `The floor's shelf is empty: pages the user reads beside its sessions go under projects.${floor.id}.shelf in the config.`

const collectionsLines = (floor: Pick<WorkerContext['floor'], 'collections'>): string[] =>
  floor.collections.length
    ? ["The floor's collections, files kept for later (`tower kept` counts them and shows the latest of each):", ...floor.collections.map(collectionLine)]
    : ['The floor keeps no collections.']

const towerCollectionsLines = (board: Pick<WorkerContext, 'collections'>): string[] =>
  board.collections.length ? ['The tower-wide collections, kept for every floor alike (`tower keep`, `kept`, `read` and `unkeep` reach them too):', ...board.collections.map(collectionLine)] : []

/** A collection a worker keeps in, with where its items are: `project` is its floor's id, or `_tower` for a tower-wide one. */
type KeptIn = FloorCollection & { project: string }

/** The collections a worker on `floor` keeps in: the floor's, then the tower-wide ones. */
const keptIn = (board: Board, floor: Floor): KeptIn[] => [
  ...floor.collections.map((c) => ({ ...c, project: floor.id })),
  ...board.collections.map((c) => ({ ...c, project: TOWER_WIDE })),
]

/** The brief of each running extension on the floor that guides the workers, one line each. */
const guidanceLines = (guiding: WorkerContext['guidance']): string[] => {
  return guiding.length ? ['Extensions you can use (`tower x <name>` says when and how):', ...guiding.map((e) => `  ${e.provides}  ·  ${e.brief}`)] : []
}

const worktreeLines = (paths: string[], { name, branch, from }: NonNullable<Card['worktree']>): string[] => {
  return [
    `Worktree ${name} (${branch ?? 'detached HEAD'}): ${paths.join(', ')}.`,
    ...(from ? [`It is a fork of checkout ${from}: it started as a snapshot of that checkout, uncommitted work included.`] : []),
  ]
}

const readArchive = async (project: string): Promise<Card[]> => {
  const res = await towerGet(`/archive/${project}`)
  if (!res.ok) throw new CliError(`The tower answered ${res.status} for ${project}'s archive: ${await res.text()}`)
  return res.json()
}

/** Every worker of every floor, those the board leaves out read from the floors' archives. */
const everyCard = async (board: Board): Promise<Card[]> => [
  ...board.floors.flatMap((f) => f.cards),
  ...(await Promise.all(board.floors.filter((f) => f.archived).map((f) => readArchive(f.id)))).flat(),
]

/**
 * A worker by its session's id, or by callsign: a callsign can come back, so a worker on duty wins over past ones, and
 * past ones by the latest start, archived or not. A session id names one worker for good.
 */
const cardAt = async (board: Board, key: string): Promise<Card> => {
  const onBoard = workerAt(board.floors.flatMap((f) => f.cards), key)
  const card = onBoard && (onBoard.id === key || onBoard.onDuty) ? onBoard : workerAt(await everyCard(board), key)
  if (!card) throw new CliError(`No worker is called "${key}", nor runs as a session of that id. \`tower agents --all\` lists who is on duty, \`tower callsign <CALLSIGN>\` every worker that carried a callsign.`)
  return card
}

const readThreads = async (id: string): Promise<Brief[]> => {
  const res = await towerGet(`/conversations/${id}`)
  if (!res.ok) throw new CliError(`The tower answered ${res.status} for ${id}'s conversations: ${await res.text()}`)
  return res.json()
}

const conversationLine = (thread: Brief): string =>
  `Conversation ${thread.id}${thread.resumedBy ? ` (continued by ${thread.resumedBy.callsign}, session ${thread.resumedBy.id})` : ''}`

/** The question dialogs a turn's worker put to the user, each with what was chosen: the turn's prompt and answer leave them out. */
const dialogLines = (turn: Turn): string[] =>
  turn.steps.flatMap((s) => (s.t === 'tool' && s.tool === 'AskUserQuestion' ? [`  asked: ${s.line}`] : []))

/** A provider's error can hold a whole page: past this it is cut, and the Brief holds the rest. */
const ERROR_CHARS = 1000
const clippedError = (error: string) => {
  if (error.length <= ERROR_CHARS) return error
  const kept = sliceWhole(error, ERROR_CHARS)
  return `${kept}… ${error.length - kept.length} more characters in its Brief`
}

/**
 * A turn's answer, or what stands in for it: the worker still on it, when `working` (its latest turn, the worker mid-turn,
 * working or waiting on a dialog), else none given, as a turn that ended without a reply. What it failed with follows.
 */
const answerOf = (turn: Turn, working: boolean) =>
  turn.error === undefined ? turn.answer ?? (working ? '(working on it)' : '(no answer)') : [turn.answer ?? '(no answer)', `(failed: ${clippedError(turn.error)})`].join('\n')

/** A turn's prompt as written; the tower's notice, the same fixed text each time, is said by its header alone. */
const promptLines = (turn: Turn) => (turn.origin === 'notice' ? [] : [turn.prompt])

/** `working`: the worker is mid-turn now, and on this conversation's latest turn. */
const threadLines = (thread: Brief, promptBy: string | undefined, working: boolean): string[] => [
  conversationLine(thread),
  ...(thread.turns.length
    ? thread.turns.toReversed().flatMap((turn, i, turns) => [
        `${GIST_MARK.prompt} ${i === 0 ? 'Latest prompt' : 'Earlier prompt'} from ${turn.from ? `${turn.from.callsign}, another worker` : turn.origin ? ORIGIN_WORDS[turn.origin] : promptBy && turn === turns.find((t) => !t.from && !t.origin) ? `${promptBy}, which hired it` : 'the user'}:`,
        ...promptLines(turn),
        ...dialogLines(turn),
        `${GIST_MARK.answer} ${i === 0 ? 'Latest answer' : 'Answer'}:`,
        answerOf(turn, working && i === 0),
      ])
    : ['(no prompt yet)']),
]

/**
 * Every turn of a conversation, oldest first, so the prompt that set its goal comes first. `hirer`: who gave that
 * prompt, when a hire did; `working`, as for `threadLines`.
 */
const wholeLines = (thread: Brief, hirer: string | undefined, working: boolean): string[] => [
  conversationLine(thread),
  ...thread.turns.flatMap((turn, i) => [
    `${GIST_MARK.prompt} ${i === 0 ? 'First prompt' : 'Prompt'} from ${turn.from ? `${turn.from.callsign}, another worker` : turn.origin ? ORIGIN_WORDS[turn.origin] : i === 0 && hirer ? `${hirer}, which hired it` : 'the user'}:`,
    ...promptLines(turn),
    ...dialogLines(turn),
    `${GIST_MARK.answer} Answer:`,
    answerOf(turn, working && i === thread.turns.length - 1),
  ]),
]

/**
 * What `tower agent` left out of a conversation: the exact command that reads all of it. `session`: the worker's, which
 * keeps naming it once its callsign names a later worker.
 */
const leftOutLine = (session: string, thread: Brief): string =>
  `Earlier turns of this conversation are left out, and they may hold its goal: \`tower agent ${session} ${thread.id}\` prints every turn.`

/** An earlier session of the worker: `tower agent` shows none of its turns, so each conversation names the command that reads it. */
const earlierLines = (p: BriefPart): string[] => [
  `  ${sessionLabel(p.n, p.of, p.session.startedAt)}, session ${p.session.id}:`,
  ...p.threads.map((t) => `    \`tower agent ${p.session.id} ${t.id}\``),
]

/** Every turn of one of a worker's conversations, read from the session that holds it. `briefs`: the worker's, as `readThreads` gives them. */
const wholeThread = async (card: Card, briefs: Brief[], conversation: string): Promise<Brief> => {
  const held = briefs.find((t) => t.id === conversation)
  if (!held) throw new CliError(`${card.callsign} has no conversation "${conversation}"`, `\`tower agent ${card.id}\` names its conversations`)
  const res = await towerGet(`/conversations/${held.session.id}/${conversation}`)
  if (!res.ok) throw new CliError(`The tower answered ${res.status} for conversation ${conversation}: ${await res.text()}`)
  return res.json()
}

/** `cards`: the cards its hires are found among, every floor's, and its floor's archive's too for a worker the board leaves out. */
const agent = (board: Board, card: Card, cards: Card[], briefs: Brief[], now: number): string[] => {
  const floor = board.floors.find((f) => f.id === card.project)!
  const hires = hiresOf(cards, card)
  const [current, ...earlier] = briefParts(briefs)
  return [
    `${card.callsign}, session ${card.id}, on ${floorTitle(floor)}`,
    `  ${cardFacts(card, statusName(card), board.runtimes, now).join('  ·  ')}`,
    `  in ${card.cwd}`,
    ...(card.unresumable ? [`  ${UNRESUMABLE_TITLE[card.unresumable]}`] : []),
    ...(card.continuedBy ? [`  carried on by session ${card.continuedBy.id}: \`tower agent ${card.continuedBy.id}\``] : []),
    ...(card.hiredBy ? [`  hired by ${hirerName(card.hiredBy, card.project)}`] : []),
    ...(card.crew ? [`  in ${card.crew.callsign}'s crew, by ${card.crew.by}`] : []),
    ...(card.exempt ?? []).map((e) => `  ${exemptionWords(e)}`),
    ...(hires.length ? [`  under it: ${hires.map((h) => `${h.callsign} (${[statusName(h), ...(h.project === card.project ? [] : [`on ${h.project}`])].join(', ')})`).join(', ')}`] : []),
    ...(current
      ? current.threads.flatMap((t) => ['', ...threadLines(t, card.conversations.find((conv) => conv.id === t.id)?.promptBy, isMidTurn(card.status) && t === current.threads.at(-1)), ...(t.earlier ? ['', leftOutLine(card.id, t)] : [])])
      : ['', 'No saved conversation yet.']),
    ...(earlier.length ? ['', `Earlier sessions of ${card.callsign}, each conversation's command printing every turn:`, ...earlier.flatMap(earlierLines)] : []),
  ]
}

/** The prompt a worker first ran on: the opening turn of its first session's first conversation. */
const firstPrompt = async (card: Card): Promise<string | undefined> => {
  const briefs = await readThreads(card.id)
  const opening = briefParts(briefs).at(-1)?.threads[0]
  if (!opening) return undefined
  const thread = opening.earlier ? await wholeThread(card, briefs, opening.id) : opening
  return thread.turns[0]?.prompt
}

const FIRST_PROMPT_CHARS = 200

const cutTo = (text: string, chars: number) => (text.length > chars ? `${sliceWhole(text, chars - 1)}…` : text)

/** A worker that carried a callsign: its session, floor and span on one line, its first prompt cut to one line under it. */
const holderLines = (board: Board, card: Card, prompt: string | undefined): string[] => {
  const floor = board.floors.find((f) => f.id === card.project)
  const sessions = card.lineage.length
  return [
    `  session ${card.id}  ·  ${[
      floor ? floorTitle(floor) : `floor ${card.project}`,
      `${when(card.lineage[0]!.startedAt)} to ${card.onDuty ? 'now' : when(card.enteredAt)}`,
      statusName(card),
      ...(sessions > 1 ? [`${sessions} sessions`] : []),
    ].join('  ·  ')}`,
    `    ${GIST_MARK.prompt} ${prompt ? cutTo(prompt.replace(/\s+/g, ' ').trim(), FIRST_PROMPT_CHARS) : '(no prompt saved)'}`,
  ]
}

/** An extension: its line, where it is off, whom it exempted, and each problem at its path. */
const extensionCliLines = (e: Reads['extensions']['extensions'][number]): string[] => [
  `${e.id}  ${extensionLine(e)}${e.provides === e.id ? '' : ` · provides ${e.provides}`}${e.bundled ? ' · bundled' : ''}`,
  ...(e.off?.length ? [`  off on ${e.off.join(', ')}`] : []),
  ...(e.changedOnDisk ? [`  note   ${onDiskLine(e.id)}`] : []),
  ...e.slots.map((s) => {
    const next = nextSlot(s.when, now)
    return `  slot ${s.name}  ${ruleWords(s.when)}${s.scope === 'project' ? ', on each floor' : ''}${next === undefined ? '' : ` · next ${slotWords(next, 'cron' in s.when ? s.when.tz : undefined, now)}`}`
  }),
  ...(e.exempted.length ? [`  exempted ${e.exempted.map((x) => `${x.callsign} from ${x.from}`).join(', ')}`] : []),
  ...e.problems.map((p) => `  ${{ error: 'error', warn: 'warn ', info: 'note ' }[p.level]}  ${problemLine(p)}`),
  ...(e.problemsLeft ? [`         ${problemsLeftLine(e.problemsLeft)}`] : []),
]

const deprecatedWords = (deprecated: Deprecated | undefined) => (deprecated ? ` · deprecated since ${deprecated.since}${deprecated.use ? `: use ${deprecated.use}` : ''}` : '')

const FLOOR_FILLED = " (your floor's unless --project names one)"

/** An extension's doors, verbs and reads, each as `tower x` calls it, in its words. */
const extensionCallLines = (e: ExtensionView): string[] => [
  `${e.provides}  ${extensionLine(e)}`,
  ...doorsOf(e).map((f) => `  tower x ${e.provides} ${FACT_DOOR}${f.name}  ${f.description ?? `writes its fact ${f.name}`} (written by ${f.writable!.join(', ')})`),
  ...e.verbs.map((v) => {
    const words = v.words ? `${v.words.label}${v.words.hint ? `: ${v.words.hint}` : ''}` : (v.description ?? '')
    return `  tower x ${v.name.replace('/', ' ')}  ${words}${v.scope === 'project' ? FLOOR_FILLED : ''}${deprecatedWords(v.deprecated)}`
  }),
  ...e.reads.map((r) => `  tower x ${e.provides} ${r.path}  ${r.description ?? 'a read'}${r.scope !== 'project' ? '' : r.path.includes('<project>') ? ' (it names the project)' : FLOOR_FILLED}${deprecatedWords(r.deprecated)}`),
]

/** A capability in `tower x`'s listing: what it says of itself in one line. */
const capabilityLine = (e: ExtensionView): string => `  ${e.provides}  ·  ${e.guidance?.brief ?? e.title}`

/** An extension's words, one line of usage each. */
const wordLines = (e: ExtensionView & { words: Word[] }): string[] => {
  const typed = e.words.filter((w) => w.word !== undefined)
  return typed.length ? ['Words:', ...typed.map((w) => `  tower x ${e.provides} ${usageOf(w)}`), ''] : []
}

/** An extension's writable facts: each a door, `facts/<name>`. */
const doorsOf = (e: ExtensionView) => e.facts.filter((f) => f.writable)

const isUrl = (target: string) => /^https?:\/\//.test(target)

type Showing = (target: string | undefined, title: string | undefined) => Omit<Shown, 'at'>

const linkOf: Showing = (target, title) => {
  if (!target) throw new CliError(usageLine('open'))
  if (!isUrl(target)) throw new CliError(`"${target}" is no http(s) URL: \`tower show\` puts a file in front of the user`)
  return { kind: 'link', target, title }
}

const shownOf: Showing = (target, title) => {
  if (!target) throw new CliError(usageLine('show'))
  if (isUrl(target)) return { kind: 'url', target, title }
  const file = path.resolve(target)
  if (!existsSync(file)) throw new CliError(`No file at ${file}`)
  return { kind: 'file', target: realpathSync(file), title }
}

type Failure = { t: 'error'; code: string; message: string }

/** POSTs are taken only from the tower's own origin. */
const ask = async <T>(verb: string, body: unknown): Promise<T | Failure> => {
  const res = await fetch(`${towerAt()}/${verb}`, { method: 'POST', headers: { origin: towerAt(), 'content-type': 'application/json', ...callerHeaders(me) }, body: JSON.stringify(body) }).catch((err) => {
    throw isRefused(err) || isSandboxed(err) ? unreachable(err) : err
  })
  return (await res.json()) as T | Failure
}

/** Stdin as a word's `cli.stdin` field, verbatim, refusing when both an argument and stdin carry text. Blank stdin gives none. */
const withStdin = async (at: string, word: Word, input: Record<string, unknown>): Promise<Record<string, unknown>> => {
  if (!word.stdin || !textOnStdin()) return input
  const text = await readStdin()
  if (!text.trim()) return input
  if (input[word.stdin] !== undefined) {
    const { message, fix } = stdinConflict(at, word, input)
    throw new CliError(message, fix)
  }
  return { ...input, [word.stdin]: text }
}

/** The floor of the worker running the command. */
const callerFloor = async (): Promise<string> => {
  const session = ownSession(me)
  const summary: Reads['board/summary'] | Failure = await (await towerGet('/board/summary')).json()
  if (isFailure(summary)) throw new CliError(`The tower can't build the board: ${summary.message}`)
  const floor = summary.floors.find((f) => f.cards.some((c) => c.id === session))
  if (!floor) throw new CliError(`The tower has no session "${session}"`, '--floor <project> names the floor')
  return floor.id
}

/** `tower launch`'s arguments: `--runtime <runtime>`, `--floor <project>`, `--hire` and `--x <json>`, each at most once. */
const launchArgs = (args: string[]): { runtime?: Runtime; floor?: string; hire: boolean; x?: string } => {
  const read: { runtime?: Runtime; floor?: string; hire: boolean; x?: string } = { hire: false }
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--hire' && !read.hire) read.hire = true
    else if (arg === '--runtime' && read.runtime === undefined && (RUNTIMES as readonly string[]).includes(args[i + 1]!)) read.runtime = args[++i] as Runtime
    else if (arg === '--floor' && read.floor === undefined && args[i + 1]) read.floor = args[++i]
    else if (arg === '--x' && read.x === undefined && args[i + 1]) read.x = args[++i]
    else throw new CliError(usageLine('launch'))
  }
  return read
}

/** How each runtime's worker is named, and where it reads each place of its launch text. */
const LAUNCH_WORDS: Record<Runtime, { worker: string; places: Record<LaunchPart['in'], string> }> = {
  claude: {
    worker: 'Claude',
    places: { system: 'the appended system prompt', prompt: 'after the first prompt', skill: 'skill descriptions, listed in every request' },
  },
  codex: {
    worker: 'Codex',
    places: { system: 'the developer instructions, read in every request', prompt: 'after the first prompt', skill: "skill entries, in the instructions' skills part above" },
  },
  opencode: {
    worker: 'opencode',
    places: { system: "what the tower plugin adds to every request's system prompt", prompt: 'after the first prompt', skill: 'skill descriptions, listed by opencode in every request' },
  },
}

/** What `tower launch` prints: the total of each place, then each part in it, largest first, with who adds it. */
export const launchLines = (runtime: Runtime, floor: string, hire: boolean, x: string | undefined, { system, parts, dropped }: LaunchText): string[] => {
  const { worker, places } = LAUNCH_WORDS[runtime]
  const width = Math.max(...parts.map((p) => p.name.length))
  const place = (where: LaunchPart['in']) => {
    const these = parts.filter((p) => p.in === where).sort((a, b) => b.bytes - a.bytes)
    if (!these.length) return []
    const total = where === 'system' ? system.bytes : these.reduce((n, p) => n + p.bytes, 0)
    return [`${places[where]}: ${total} bytes`, ...these.map((p) => `  ${String(p.bytes).padStart(6)}  ${p.name.padEnd(width)}  ${p.by === 'tower' ? 'the tower' : `extension ${p.by}`}`)]
  }
  const read = `runtimes/${runtime}/launch`
  return [
    `A new ${worker} worker on ${floor}, ${hire ? 'hired' : 'spawned by the user'} in its main checkout with ${x === undefined ? 'no fields' : `the fields ${x}`}, is launched with this text (a worker in a worktree is also told its worktree):`,
    ...place('system'),
    ...place('prompt'),
    ...place('skill'),
    ...dropped.map((d) => `dropped: extension ${d.by}'s launch contributor ${d.message}`),
    `Each part's text: GET /${read}?project=${floor}${hire ? '&hire=true' : ''}${x === undefined ? '' : '&x=<the fields>'} (\`tower api ${read}\`).`,
  ]
}

/** Bytes as `2.1 GB`, a tenth under ten gigabytes, as `sizeOf` says them under one. */
const bytesWords = (bytes: number): string => (bytes < 1e9 ? sizeOf(bytes) : `${bytes < 1e10 ? (bytes / 1e9).toFixed(1) : Math.round(bytes / 1e9)} GB`)

const OWNER_WORDS: Record<Exclude<MachineRead['owners'][number]['t'], 'session'>, string> = { jobs: 'jobs', shells: 'shells', tower: 'the tower', rest: 'the rest of the machine' }

const ownerWords = (owner: MachineRead['owners'][number]): string =>
  owner.t !== 'session' ? OWNER_WORDS[owner.t] : (owner.callsign ?? `session ${owner.session}, which this tower doesn't hold`)

/** What `tower machine` prints: memory, each volume, then each owner heaviest first. */
const pressureWords = (pressure: MachineRead['pressure']): string =>
  pressure === null
    ? 'pressure: none, the machine has room'
    : `pressure: ${pressure.level}, ${pressure.why === 'disk' ? `${pressure.disk!.freeGb} GB free on the volume of ${pressure.disk!.dir}` : 'memory'}, since ${when(pressure.since)}`

export const machineLines = ({ memory, volumes, owners, processes, pressure }: MachineRead): string[] => [
  pressureWords(pressure),
  `memory: ${bytesWords(memory.used)} of ${bytesWords(memory.total)} in use, ${bytesWords(memory.swap)} of swap; the kernel's pressure: ${memory.level}`,
  ...volumes.map(({ dirs, free, size }) => `disk: ${bytesWords(free)} free of ${bytesWords(size)} on the volume of ${dirs[0]}${dirs.length > 1 ? ` and ${plural(dirs.length - 1, 'dir')}` : ''}`),
  `${processes} processes by owner, resident memory (a page shared by several counts in each, so the sum is no measure of memory in use) and CPU in cores:`,
  ...owners.map((o) => `  ${bytesWords(o.rss).padStart(7)}  ${(o.cpu / 100).toFixed(1).padStart(5)}  ${String(o.procs).padStart(4)}  ${ownerWords(o)}`),
]

/** `input` with the floor of the worker running the command as its `project`, where a project-scoped word takes one and nothing named it. */
const withCallerFloor = async (word: Word, input: unknown): Promise<unknown> => {
  const open = word.scope === 'project' && word.fields.some((f) => f.name === 'project') && me !== undefined && typeof input === 'object' && input !== null && !('project' in input)
  if (!open) return input
  const summary: Reads['board/summary'] | Failure = await (await towerGet('/board/summary')).json()
  if (isFailure(summary)) throw new CliError(`The tower can't build the board: ${summary.message}`)
  const floor = summary.floors.find((f) => f.cards.some((c) => c.id === me))
  if (!floor) throw new CliError(`The tower has no session "${me}"`, `--project <id> names the floor`)
  return { ...input, project: floor.id }
}

/** The string or lines a word's `cli.print` names, else its reply as JSON. */
const printReply = (word: Word, reply: unknown) => {
  if (!word.print) {
    console.log(JSON.stringify(reply, null, 2))
    return
  }
  const text = printedOf(reply, word.print)
  if (text !== undefined) console.log(text.replace(/\n$/, ''))
}

/** Calls a word with its input as the running worker, the one way a word reaches the tower, and prints what it answers. */
const runWord = async (cap: string, word: Word, input: unknown): Promise<void> => {
  if (word.kind !== 'read') {
    printReply(word, await command(`${cap}/${word.name}`, input))
    return
  }
  if (typeof input !== 'object' || input === null || Array.isArray(input)) throw new CliError(`A read's input is its query, an object: ${JSON.stringify(input)}`, `\`tower x ${cap} ${word.word ?? word.name} --help\` says what it takes`)
  const res = await towerGet(readUrl(cap, word, input as Record<string, unknown>))
  const type = res.headers.get('content-type') ?? ''
  if (!type.includes('json')) {
    if (!isText(type) && process.stdout.isTTY) throw new CliError(`${cap}/${word.name} answers ${type.split(';')[0]}, which a terminal can't show`, `redirect it to a file: \`tower x ${cap} ${word.word ?? word.name} … > <file>\``)
    process.stdout.write(Buffer.from(await res.arrayBuffer()))
    return
  }
  const reply: unknown = await res.json()
  if (isFailure(reply)) throw new CliError(refusedLine(`${cap}/${word.name}`, reply))
  printReply(word, reply)
}

/**
 * A message the tower may have written though its answer never came back: said so, never sent again on its own. A
 * tower that refused the connection wrote nothing.
 */
const sent = async (verb: string, body: unknown): Promise<unknown> => {
  let reply: unknown
  try {
    reply = await ask(verb, body)
  } catch (err) {
    if (err instanceof CliError) throw new CliError(`${err.message}, so nothing was sent`, err.fix)
    throw new CliError('Send unconfirmed. Check `tower m sent` before sending again. A second send may post twice.')
  }
  if (isFailure(reply)) throw new CliError(refusedLine(verb, reply))
  return reply
}

/** How many messages still wait for a card's worker, or why messaging can't say; its mail stays when it leaves. */
const pendingCount = async (card: Card): Promise<number | Failure> => {
  const reply = (await (await towerGet(`/messaging/pending?worker=${workerKeyOf(card)}`)).json()) as MessagingReads['messaging/pending'] | Failure
  return isFailure(reply) ? reply : reply.messages.length
}

/**
 * What a leaver still has pending, said once the home is done: nothing when it has none, and a refused read said as a
 * line, since the home stands whatever messaging answers.
 */
const leftPendingLine = (n: number | Failure, whose: string, line: (count: string, stays: string) => string): string | undefined => {
  if (typeof n !== 'number') return `${whose} pending messages can't be counted: ${n.message}`
  if (!n) return undefined
  return line(plural(n, 'pending message'), n === 1 ? 'it stays' : 'they stay')
}

const myPendingLine = (n: number | Failure) =>
  leftPendingLine(n, 'Your', (count, stays) => `You still have ${count} (\`tower m pending\`): ${stays} after you leave, so pass on before this turn ends what someone else should answer.`)

const workerPendingLine = (card: Card, n: number | Failure) =>
  leftPendingLine(n, `${card.callsign}'s`, (count, stays) => `${card.callsign} still has ${count}: ${stays}, and \`tower m pending --worker @${card.callsign}\` lists ${n === 1 ? 'it' : 'them'}.`)

/** A reply's body acking the message it answers, when that message waits in the caller's pending. */
const withReplyAck = async (body: Record<string, unknown>): Promise<Record<string, unknown>> => {
  const reply: unknown = await (await towerGet('/messaging/pending')).json()
  if (isFailure(reply)) throw new CliError(refusedLine('tower m reply', reply))
  const waiting = (reply as { messages: { n: number }[] }).messages.some((m) => m.n === body.re)
  const ack = (body.ack as number[] | undefined) ?? []
  return waiting && !ack.includes(body.re as number) ? { ...body, ack: [...ack, body.re] } : body
}

const isFailure = (reply: unknown): reply is Failure => (reply as Failure).t === 'error'

/** Whether a reply of this media type reads as text in a terminal. */
const isText = (type: string) => /^(text\/|application\/(json|x-ndjson|javascript|xml)|image\/svg\+xml)/.test(type)

const refusedLine = (verb: string, failure: Failure) => `The tower refused ${verb}: ${failure.message}`

const command = async <T>(verb: string, body: unknown): Promise<T> => {
  const reply = await ask<T>(verb, body)
  if (isFailure(reply)) throw new CliError(refusedLine(verb, reply))
  return reply
}

const ownFloor = (board: Board, me: string | undefined): Floor => board.floors.find((f) => f.id === ownCard(board, me).project)!

const collectionOf = (board: Board, floor: Floor, name: string): KeptIn => {
  const collection = keptIn(board, floor).find((c) => c.id === name)
  if (!collection)
    throw new CliError(
      [`${floorTitle(floor)} keeps no collection "${name}".`, ...collectionsLines(floor), ...towerCollectionsLines(board)].join('\n'),
      `a collection is declared under projects.${floor.id}.collections (this floor) or collections (every floor) in the tower's config, the file \`tower whoami\` names; \`tower config check\` checks the edit`,
    )
  return collection
}

const itemResponse = async ({ project, id: collection }: KeptIn, id: string): Promise<Response> => {
  const res = await towerGet(`/collection/${project}/${collection}/${encodeURIComponent(id)}`)
  if (!res.ok) throw new CliError(`The tower answered ${res.status} for ${collection}/${id}: ${await res.text()}`)
  return res
}

const readItem = async (collection: KeptIn, id: string): Promise<string> => (await itemResponse(collection, id)).text()

/** An item's bytes as the collection holds them: what `tower read` writes, whatever the item's type. */
const itemBytes = async (collection: KeptIn, id: string): Promise<Uint8Array> => new Uint8Array(await (await itemResponse(collection, id)).arrayBuffer())

/** The command that reads the conversation an item was kept in, by the keeper's session: its callsign may name a later worker. */
const keptInLine = ({ session, conversation }: KeptBy) => `    kept in \`tower agent ${session}${conversation ? ` ${conversation}` : ''}\``

/** An item's file: in the store, or in the folder of the extension that contributes it. */
const fileOf = (collection: FloorCollection, item: FloorItem): string => `${item.from ? collection.sources![item.from] : collection.dir}/${item.id}`

/** Whose an item is: its keeper's, or an extension's, read-only, and whether a user's copy shadows one. */
const keptWords = (item: FloorItem): string =>
  item.from
    ? `from ${item.from}, read-only: \`tower own ${item.tag}\` copies it to edit`
    : `kept by ${item.keptBy?.callsign ?? 'unknown'}${item.shadows ? ` (a copy of ${item.shadows}'s)` : ''}`

const itemLines = (collection: FloorCollection, item: FloorItem, title: string | undefined, now: number) => [
  `  ${item.tag}  ·  ${[title?.slice(0, 80) ?? '(untitled)', `edited ${ago(now - item.modifiedAt)} ago`, sizeOf(item.size), keptWords(item)].join('  ·  ')}`,
  `    ${fileOf(collection, item)}`,
  ...(item.keptBy ? [keptInLine(item.keptBy)] : []),
]

/** A collection in a list of them: its id, label and what it is for. */
const collectionLine = (collection: CollectionInfo): string =>
  `  ${[collection.id, collection.label, collection.description ?? '(no description)'].join('  ·  ')}`

const LATEST_KEPT = 5

/** A collection's heading and the lines of `items`, the ones of it to show. */
const collectionLines = async (collection: KeptIn, items: FloorItem[], now: number): Promise<string[]> => {
  const titles = await Promise.all(items.map(async (i) => (titled(i.id) ? titleIn(i.id, await readItem(collection, i.id)) : undefined)))
  return [
    `${collection.label} ("${collection.id}"${collection.project === TOWER_WIDE ? ', tower-wide' : ''}): ${collection.items.length} item${collection.items.length === 1 ? '' : 's'}`,
    ...(collection.description ? [`  ${collection.description}`] : []),
    ...items.flatMap((item, n) => itemLines(collection, item, titles[n], now)),
  ]
}

const latestFirst = (items: FloorItem[]): FloorItem[] => [...items].sort((a, b) => b.modifiedAt - a.modifiedAt)

/** Every collection with its count and its latest items, and how to list the rest of one. */
const overviewLines = async (kept: KeptIn[], now: number): Promise<string[]> => {
  const sections = await Promise.all(kept.map((c) => collectionLines(c, latestFirst(c.items).slice(0, LATEST_KEPT), now)))
  const more = kept.filter((c) => c.items.length > LATEST_KEPT)
  return [
    sections.map((lines) => lines.join('\n')).join('\n\n'),
    ...(more.length ? ['', `The latest ${LATEST_KEPT} of each. \`tower kept <collection>\` lists every item of one: ${more.map((c) => `${c.id} has ${c.items.length}`).join(', ')}.`] : []),
  ]
}

type NamedItem = { collection: KeptIn; item: FloorItem }

/** Every item whose tag or id is `name`, or its id after its collection's, `<collection>/<id>`, as a shared tag's refusal names it. */
const itemsCalled = (kept: KeptIn[], name: string): NamedItem[] =>
  kept.flatMap((collection) => collection.items.filter((i) => i.id === name || i.tag === name || `${collection.id}/${i.id}` === name).map((item) => ({ collection, item })))

/** Why `name` names no one item: none has it, or it is the tag two items share. */
const unnamedWhy = (floor: Floor, name: string, found: NamedItem[]): string | undefined =>
  !found.length
    ? `No item "${name}" on ${floorTitle(floor)}. \`tower kept\` lists them.`
    : found.length > 1
      ? `"${name}" is the tag of ${found.map((f) => `${f.collection.id}/${f.item.id}`).join(' and ')}: name one by its id`
      : undefined

/** An item by its tag or its id. A tag two items share names neither. */
const itemNamed = (floor: Floor, kept: KeptIn[], name: string): NamedItem => {
  const found = itemsCalled(kept, name)
  const why = unnamedWhy(floor, name, found)
  if (why) throw new CliError(why)
  return found[0]
}

/** Why the generic delete is refused in `collection`: its owner's delete door, the word to use or why there is none. */
const unkeepRefusal = ({ id, owner, doors }: FloorCollection): string | undefined => {
  if (!owner) return undefined
  const door = doors!.delete
  return `${owner} owns ${id}: ${typeof door === 'string' ? `use ${door}` : door.none}`
}

/** The items `names` call, each once, all of them deletable: any name that isn't refuses the whole call, saying each. */
const unkeepable = (floor: Floor, kept: KeptIn[], names: string[]): NamedItem[] => {
  const called = names.map((name) => ({ name, found: itemsCalled(kept, name) }))
  const named = [...new Map(called.flatMap(({ found }) => (found.length === 1 ? found : [])).map((f) => [`${f.collection.id}/${f.item.id}`, f])).values()]
  const refused = [
    ...called.flatMap(({ name, found }) => unnamedWhy(floor, name, found) ?? []),
    ...named.flatMap(({ collection, item }) => {
      const why = item.from ? contributedRefusal(item.from, collection.project) : unkeepRefusal(collection)
      return why ? [`${item.tag}: ${why}`] : []
    }),
  ]
  if (refused.length) throw new CliError(['Nothing was deleted:', ...refused.map((r) => `  ${r}`)].join('\n'))
  return named
}

const KEEP_USAGE = `${usageLine('keep')}, or the markdown on stdin`

/** `[file] [name <words>]`: the file to keep, stdin without one, and the words its id is named by. */
const keepArgs = (args: string[]): { file?: string; name?: string } => {
  const at = args.indexOf('name')
  const file = at === 0 ? undefined : args[0]
  if ((at === -1 && args.length > 1) || at > 1 || (at >= 0 && at === args.length - 1)) throw new CliError(KEEP_USAGE)
  return { file, name: at === -1 ? undefined : args.slice(at + 1).join(' ') }
}

/** UTF-8 that refuses an invalid sequence and keeps a byte order mark: a file it reads is text, byte for byte. */
const UTF8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })

/** A file's text, `undefined` when its bytes aren't UTF-8. */
const textOf = (bytes: Uint8Array): string | undefined => {
  try {
    return UTF8.decode(bytes)
  } catch {
    return undefined
  }
}

/**
 * What an item is made of, as `collection/create` takes it: a text file's or stdin's markdown as `content`, any other
 * file's bytes as `data`. `name`: a file's base name, or the markdown's title. `text`: what the item reads as, for its title.
 */
const keepContent = async (file: string | undefined): Promise<{ ext: string; held: { data: string } | { content: string }; text: string; name: string | undefined }> => {
  if (file) {
    const resolved = path.resolve(file)
    if (!existsSync(resolved)) throw new CliError(`No file at ${resolved}`)
    const ext = path.extname(resolved).slice(1)
    if (!ext) throw new CliError(`${resolved} has no extension: the item's type is its extension`)
    const bytes = readFileSync(resolved)
    const text = textOf(bytes)
    return { ext, held: text === undefined ? { data: bytes.toString('base64') } : { content: text }, text: text ?? bytes.toString('utf8'), name: path.basename(resolved, `.${ext}`) }
  }
  if (!textOnStdin()) throw new CliError(KEEP_USAGE)
  const content = await readStdin()
  if (!content.trim()) throw new CliError('Stdin was blank: there is nothing to keep', "give the markdown on stdin: tower keep <collection> <<'EOF' … EOF")
  return { ext: 'md', held: { content }, text: content, name: titleIn('stdin.md', content) }
}

const HIRE_USAGE = `${usageLine('hire')}, the prompt on stdin when no item names it`
const HIRE_FIELDS = ['runtime', 'model', 'effort', 'callsign', 'name', 'base'] as const

/** `fields`: the spawn form's entries a hire sets, named as the form names them, an extension's `x.<cap>.<field>` included. */
type HireArgs = { item?: string; floor?: string; fields: [string, string][] }

const hireArgs = (args: string[]): HireArgs => {
  const hire: HireArgs = { fields: [] }
  for (let i = 0; i < args.length; i++) {
    const field = HIRE_FIELDS.some((f) => f === args[i]) || args[i].startsWith('x.')
    if (field && args[i + 1]) hire.fields.push([args[i], args[++i]])
    else if (args[i] === 'floor' && args[i + 1]) hire.floor = args[++i]
    else if (!hire.item) hire.item = args[i]
    else throw new CliError(`"${args[i]}" is a second item. ${HIRE_USAGE}`)
  }
  return hire
}

/** The floor a hire works on: the one named, else the hirer's own. */
const hireFloor = (board: Board, own: Floor, id: string | undefined): Floor => {
  if (id === undefined) return own
  const floor = board.floors.find((f) => f.id === id)
  if (!floor) throw new CliError(`No floor is called "${id}". The floors: ${board.floors.map(floorTitle).join(', ')}.`)
  return floor
}

/** `board`: read once the hire is counted, so it holds the hire's card and the callsign it runs under. */
const hiredLines = (board: Board, floor: Floor, reply: Replies['spawn'], form: SpawnForm): string[] => {
  const who = findCard(board, reply.id)!.callsign
  const place = reply.cut
    ? `in worktree ${reply.cut.name}, on branch ${reply.cut.branch}, cut from ${[...new Set(reply.cut.bases.map((b) => b.base))].join(', ')}`
    : `in ${form.where === 'worktree' ? form.worktree : form.checkout}, beside whoever works there`
  return [
    `Hired ${who}, session ${reply.id}, on ${floorTitle(floor)}, ${place}.`,
    `\`tower agent ${who}\` follows its work, and \`tower m send @${who} <text>\` mails it on any runtime.`,
    board.runtimes[form.runtime].absent.includes('peers')
      ? `${board.runtimes[form.runtime].label} has no SendMessage: \`tower submit ${reply.id} <text>\` types a prompt to it.`
      : `Once its ${board.runtimes[form.runtime].label} is up, \`tower agents\` names its SendMessage name.`,
  ]
}

type JsonSchema = { description?: string }
type ApiSchema = { v: string; flows: Flow[]; verbs: Record<string, { input: JsonSchema; reply: JsonSchema }>; reads: Record<string, { path: string; kind: 'json' | 'stream' | 'page' | 'schema' | 'file' | 'bytes'; query?: JsonSchema }>; streams: Record<string, { description: string; read?: string; message?: object }> }

const apiLines = (schema: ApiSchema): string[] => {
  const width = Math.max(...[...Object.keys(schema.verbs), ...Object.keys(schema.reads), ...Object.keys(schema.streams)].map((name) => name.length))
  const line = (name: string, { description }: JsonSchema) => `  ${name.padEnd(width)}  ${description ?? ''}`.trimEnd()
  return [
    `The tower's API ${schema.v}, at ${towerAt()}. \`tower api <name>\` prints one verb's or read's JSON Schema.`,
    '',
    `Verbs: POST /<verb>, a JSON body, the header \`origin: ${towerAt()}\`.`,
    ...Object.entries(schema.verbs).map(([name, { input }]) => line(name, input)),
    '',
    'Reads: GET /<read>?<query>.',
    ...Object.entries(schema.reads).filter(([, { kind }]) => kind === 'json').map(([name, { path, query }]) => line(name, { description: [path, query?.description].filter(Boolean).join('  ') })),
    '',
    'Streams: GET, server-sent events. `tower api board` prints how to read the board and its message schema.',
    ...Object.entries(schema.streams).map(([name, { description }]) => line(name, { description })),
  ]
}

/** Who takes part where, as `GET /extensions` reads it, with the capabilities off on the floor asked about left out. */
type Takers = Pick<Reads['extensions'], 'chains' | 'answers' | 'launchers'> & { on: (cap: string) => boolean }

const takersOf = (read: Reads['extensions'], floor: string | undefined): Takers => {
  const off = new Set(read.extensions.filter((e) => floor !== undefined && e.off?.includes(floor)).map((e) => e.provides))
  return { chains: read.chains, answers: read.answers, launchers: read.launchers, on: (cap) => !off.has(cap) }
}

const ruleOf = (stage: OpenStage) => `${stage.combine}${stage.required ? ', required' : ''}`

/** Who answers an open stage: the core first when it answers there, then the extensions that do. */
const answerersOf = (stage: OpenStage, takers: Takers): string[] => {
  const extensions = stage.planned ? [] : stage.hook ? (takers.answers[stage.hook] ?? []) : takers.launchers
  return [...(stage.core ? [`tower (${stage.core})`] : []), ...extensions.filter(takers.on)]
}

/** A flow in one line: its verb, its words and its open stages. */
const flowLine = (flow: Flow, width: number): string => {
  const open = flow.stages.filter((s): s is OpenStage => s.kind === 'open').map((s) => `${s.name} ${ruleOf(s)}${s.planned ? ' (planned)' : ''}`)
  return `  ${flow.verb.padEnd(width)}  ${flow.words.label}${open.length ? ` · ${open.join(' · ')}` : ''}`
}

/** Every stage of a flow, as `tower flows <verb>` prints it: ⟳ wrapped, ◆ open, · sealed. */
const flowLines = (flow: Flow, takers: Takers): string[] => {
  const width = Math.max(...flow.stages.map((s) => s.name.length))
  const links = (takers.chains[`tower/${flow.verb}`] ?? []).filter(takers.on)
  const stageLine = (stage: Stage): string[] => {
    const name = stage.name.padEnd(width)
    if (stage.kind === 'sealed') return [`  · ${name}  sealed: ${stage.why}`]
    if (stage.kind === 'wrapped') return [`  ⟳ ${name}  ${links.length ? `${links.join(', ')}${stage.name === 'around' ? ' (outermost first)' : ''}` : 'no links'}`]
    const answerers = answerersOf(stage, takers)
    const who = answerers.length ? answerers.join(', ') : stage.absent ? `${stage.absent.label}${stage.absent.hint ? `: ${stage.absent.hint}` : ''}` : 'nobody answers'
    return [
      `  ◆ ${name}  ${ruleOf(stage)}${stage.planned ? ', planned: not raised yet' : ''} · ${who}`,
      ...(stage.hook ? [`    ${' '.repeat(width)}  ${stage.planned ? 'will be raised as' : 'answered as'} ${stage.hook}${stage.deadline ? ` within ${stage.deadline} s` : ''}${stage.field ? `, named in the reply's ${stage.field}` : ''}`] : []),
      ...(stage.how ? [`    ${' '.repeat(width)}  ${stage.how}`] : []),
    ]
  }
  return [
    `${flow.verb} · ${flow.words.label}`,
    ...flow.stages.flatMap(stageLine),
    ...(flow.composes ? [`  calls ${flow.composes.join(', ')} through the dispatch, each wrapped on its own`] : []),
  ]
}

/** `job start`'s flags, then `--` and the command. */
const jobStartOf = (args: string[]): { argv: string[]; cwd: string; label: string; env: Record<string, string> } => {
  const dash = args.indexOf('--')
  const argv = args.slice(dash + 1)
  if (dash === -1 || !argv.length) throw new CliError(usageLine('job'))
  const flags = args.slice(0, dash)
  let cwd = process.cwd()
  let label: string | undefined
  const env: Record<string, string> = {}
  for (let i = 0; i < flags.length; i += 2) {
    const [flag, value] = [flags[i], flags[i + 1]]
    if (value === undefined) throw new CliError(usageLine('job'))
    if (flag === '--cwd') cwd = path.resolve(value)
    else if (flag === '--label') label = value
    else if (flag === '--env' && value.includes('=')) env[value.slice(0, value.indexOf('='))] = value.slice(value.indexOf('=') + 1)
    else throw new CliError(usageLine('job'))
  }
  return { argv, cwd, label: label ?? argv.join(' '), env }
}

/** A job in one line: its id, state, label, owner, when it started, and how it ended. */
const jobLine = (j: Job): string => {
  const end = j.exit === undefined ? '' : j.signal ? `, ${j.signal}` : `, exit ${j.exit}`
  return `${j.id}  ${j.state}${end}  ${j.label}  · ${j.owner}, started ${ago(now - j.startedAt)} ago in ${j.cwd}`
}

const showFact =
  (parse: Showing, label: string): Run =>
  async ([target, ...title]) => {
    if (!me) throw new CliError('TOWER_SESSION_ID is not set: this Claude was not started by the tower')
    const shown = parse(target, title.join(' ') || undefined)
    await command('fact', { name: 'show', value: shown })
    console.log(`${label} ${shown.target}`)
  }

/** What `tower fields` prints: each subject's key, then each of its fields as its column names it, with who wrote it and when. */
export const fieldLines = (fields: Reads['fields']): string[] =>
  fields.length
    ? [...Map.groupBy(fields, (f) => f.subject)].flatMap(([subject, held]) => [
        subject,
        ...held.map((f) => `  ${fieldColumn(f)}: ${typeof f.value === 'string' ? f.value : JSON.stringify(f.value)}  (${f.writer === undefined ? 'writer unknown' : `${f.writer}${f.at === undefined ? '' : `, ${new Date(f.at).toISOString()}`}`})`),
      ])
    : ['No extension publishes fields on these subjects.']

export const WORKER_RUNS: Record<VerbOf<'worker'>, Run> = {
  fields: async (args) => {
    if (args.length > 1) throw new CliError(usageLine('fields'))
    const read: Reads['fields'] | Failure = await (await towerGet(`/fields${args[0] ? `?${new URLSearchParams({ subject: args[0] })}` : ''}`)).json()
    if (isFailure(read)) throw new CliError(read.message)
    console.log(fieldLines(read).join('\n'))
  },
  machine: async (args) => {
    if (args.length) throw new CliError(usageLine('machine'))
    const read: Reads['machine'] | Failure = await (await towerGet('/machine')).json()
    if (isFailure(read)) throw new CliError(read.message)
    console.log(machineLines(read).join('\n'))
  },
  api: async ([name]) => {
    const schema: ApiSchema = await (await towerGet('/schema')).json()
    if (!name) {
      console.log(apiLines(schema).join('\n'))
      return
    }
    const one = schema.verbs[name] ?? schema.streams[name] ?? schema.reads[name]
    if (!one) throw new CliError(`The API has no verb, read or stream "${name}"`, '`tower api` lists them')
    console.log(JSON.stringify(one, null, 2))
  },
  launch: async (args) => {
    const { runtime = 'claude', floor: named, x, hire } = launchArgs(args)
    const floor = named ?? (await callerFloor())
    const query = new URLSearchParams({ project: floor, ...(hire && { hire: 'true' }), ...(x !== undefined && { x }) })
    const text: Reads[`runtimes/${Runtime}/launch`] | Failure = await (await towerGet(`/runtimes/${runtime}/launch?${query}`)).json()
    if (isFailure(text)) throw new CliError(text.message)
    console.log(launchLines(runtime, floor, hire, x, text).join('\n'))
  },
  flows: async (args) => {
    const at = args.indexOf('--floor')
    const floor = at === -1 ? undefined : args[at + 1]
    const rest = at === -1 ? args : [...args.slice(0, at), ...args.slice(at + 2)]
    if ((at !== -1 && !floor) || rest.length > 1) throw new CliError(usageLine('flows'))
    if (floor && !Object.hasOwn(readConfig(configPath()).projects, floor)) throw new CliError(`No project "${floor}" in the config`)
    const [schema, read]: [ApiSchema, Reads['extensions']] = await Promise.all([
      towerGet('/schema').then((res) => res.json()),
      towerGet('/extensions').then((res) => res.json()),
    ])
    const takers = takersOf(read, floor)
    const [verb] = rest
    if (verb) {
      const flow = schema.flows.find((f) => f.verb === verb)
      if (!flow) throw new CliError(`The tower has no flow "${verb}"`, '`tower flows` lists them')
      console.log(flowLines(flow, takers).join('\n'))
      return
    }
    const width = Math.max(...schema.flows.map((f) => f.verb.length))
    console.log(
      [
        `Where extensions take part in each core verb${floor ? ` on ${floor}` : ''}: \`tower flows <verb>\` prints every stage and who takes part. Every verb is wrapped at both edges.`,
        ...schema.flows.map((f) => flowLine(f, width)),
      ].join('\n'),
    )
  },
  whoami: async () => {
    console.log(whoami(await readContext(ownSession(me))).join('\n'))
  },
  agents: async ([all]) => {
    const directory: Reads['board/workers'] | Failure = await (await towerGet('/board/workers')).json()
    if (isFailure(directory)) throw new CliError(`The tower can't build the board: ${directory.message}`)
    const session = all === '--all' ? undefined : ownSession(me)
    const floors = directory.floors.filter((f) => session === undefined ? f.onDuty : f.sessions.includes(session))
    if (session && !floors.length) throw new CliError(`The tower has no session "${session}"`)
    console.log(floors.map((f) => floorLines(f, directory.runtimes, me, now).join('\n')).join('\n\n'))
  },
  agent: async ([callsign, conversation]) => {
    if (!callsign) throw new CliError(usageLine('agent'))
    const board = await readBoard()
    const card = await cardAt(board, callsign)
    if (conversation) {
      const briefs = await readThreads(card.id)
      const whole = await wholeThread(card, briefs, conversation)
      const parts = briefParts(briefs)
      const opening = parts.at(-1)?.threads[0]
      const latest = parts[0]?.threads.at(-1)
      console.log(wholeLines(whole, opening?.id === conversation ? card.hiredBy?.callsign : undefined, isMidTurn(card.status) && latest?.id === conversation).join('\n'))
      return
    }
    const floor = board.floors.find((f) => f.id === card.project)!
    const onBoard = board.floors.flatMap((f) => f.cards)
    const cards = floor.cards.includes(card) ? onBoard : [...onBoard, ...(await readArchive(floor.id))]
    console.log(agent(board, card, cards, await readThreads(card.id), now).join('\n'))
  },
  callsign: async ([name]) => {
    if (!name) throw new CliError(usageLine('callsign'))
    const board = await readBoard()
    const holders = holdersOf(await everyCard(board), name)
    if (!holders.length) throw new CliError(`No worker ever carried "${name.toUpperCase()}"`, '`tower agents --all` lists who is on duty')
    const prompts = await Promise.all(holders.map(firstPrompt))
    console.log(
      [
        `${holders.length === 1 ? 'One worker' : `${holders.length} workers`} carried ${holders[0]!.callsign}, the first first; \`tower agent <session>\` reads one:`,
        ...holders.flatMap((c, n) => holderLines(board, c, prompts[n])),
      ].join('\n'),
    )
  },
  extensions: async ([sub, arg, ...rest]) => {
    if (!sub) {
      const read: Reads['extensions'] = await (await towerGet('/extensions')).json()
      console.log(read.extensions.length ? read.extensions.flatMap(extensionCliLines).join('\n') : 'The tower runs no extensions: the config adds them under extensions (docs/config.md).')
      return
    }
    if (sub === 'replay') {
      if (rest.length !== 2 || !arg) throw new CliError(usageLine('extensions'))
      const replay = replayFolders(path.resolve(arg), path.resolve(rest[0]), path.resolve(rest[1]))
      console.log(replayLines(replay).join('\n'))
      return
    }
    if (sub === 'replies') {
      if (rest.length !== 2 || !arg) throw new CliError(usageLine('extensions'))
      const replies = await repliesOfFolders(path.resolve(arg), path.resolve(rest[0]), path.resolve(rest[1]))
      console.log(repliesLines(replies).join('\n'))
      return
    }
    if (!['restart', 'check', 'freeze'].includes(sub) || !arg || rest.length) throw new CliError(usageLine('extensions'))
    if (sub === 'freeze') {
      const frozen = freezeFolder(path.resolve(arg))
      console.log(`Wrote ${frozen.file}: ${frozen.names} names of ${frozen.provides} at major ${frozen.major}, and the schemas of its ${frozen.shapes} stored shapes beside it.`)
      for (const narrowed of frozen.narrowed) console.log(`Kept as first frozen: ${narrowed}. The tower warns on it until it takes what it took before.`)
      return
    }
    if (sub === 'check') {
      const views = await fetch(`${towerAt()}/extensions`).then(
        async (res): Promise<Reads['extensions']['extensions']> => ((await res.json()) as Reads['extensions']).extensions,
        () => undefined,
      )
      const config = readConfig(configPath())
      const { id, problems, manifest } = await checkFolder(path.resolve(arg), config, views && { views, board: await readBoard() })
      for (const p of problems) console.log(`${{ error: 'error', warn: 'warn ', info: 'note ' }[p.level]}  ${problemLine(p)}`)
      if (manifest) {
        const why = (r: Renderer) => (r.problem ? `its ${r.problem}` : r.available ? undefined : "isn't built: build it for its renderer.json to be read")
        const drawers = [...renderersOf(config, contributedIn(config)).map((r) => ({ name: r.name, regions: r.regions, why: why(r), kit: r.kit, layout: layoutOf(r.layout ?? {}, r.configLayout, undefined) })), { name: 'cli', regions: CLI_REGIONS }]
        for (const l of landing(drawers, { ...manifest, cap: capabilityOf(manifest) })) console.log(`lands  ${landingLine(l)}`)
      }
      if (!views) console.log(`note   not resolved against a running tower: none answers at ${towerAt()}, so its folds weren't run`)
      const errors = problems.filter((p) => p.level === 'error').length
      if (errors) throw new CliError(`${id} would not work: ${plural(errors, 'error')}`)
      console.log(`${id} checks out.`)
      return
    }
    const { state } = await command<Replies['extension/restart']>('extension/restart', { id: arg })
    if (state === 'started') return void console.log(`${arg} restarted.`)
    const read: Reads['extensions'] = await (await towerGet('/extensions')).json()
    console.log(`${arg} is ${stateName(read.extensions.find((e) => e.id === arg) ?? { state })}: \`tower extensions\` says why.`)
  },
  x: async ([cap, name, ...args]) => {
    const read: Reads['extensions'] = await (await towerGet('/extensions')).json()
    const running = read.extensions.filter((e) => e.state === 'started')
    if (!cap || cap === '--help' || cap === '-h') {
      const calling = running.filter((e) => e.verbs.length || e.reads.length || doorsOf(e).length)
      console.log(calling.length ? [...calling.map(capabilityLine), '`tower x <capability>` says what it is for, and lists its words.'].join('\n') : 'No running extension has doors, verbs or reads: `tower extensions` lists every extension and its state.')
      return
    }
    const e = running.find((x) => x.provides === cap)
    if (!name || name === '--help' || name === '-h') {
      if (!e) throw new CliError(`No running extension provides ${cap}: \`tower x\` lists the ones that do`)
      console.log([...(e.guidance ? [e.guidance.full ?? e.guidance.brief, ''] : []), ...wordLines(e), ...extensionCallLines(e)].join('\n'))
      return
    }
    if (!e) {
      console.log(JSON.stringify(await command(`${cap}/${name}`, {}), null, 2))
      return
    }
    const word = wordNamed(e.words, name)
    if (!word) {
      const { message, fix } = unknownWordLines(cap, e.words, name)
      throw new CliError(message, fix)
    }
    const json = jsonArgument(word, args)
    if (json) {
      const { message, fix } = jsonRefusal(cap, word, json.body)
      throw new CliError(message, fix)
    }
    const parsed = parseWord(`tower x ${cap}`, word, args)
    if (parsed.t === 'bad') throw new CliError(parsed.message, parsed.fix)
    if (parsed.t === 'help') {
      console.log(helpLines(`tower x ${cap}`, word).join('\n'))
      return
    }
    const input = (await withCallerFloor(word, await withStdin(`tower x ${cap}`, word, parsed.input))) as Record<string, unknown>
    const missing = missingLine(`tower x ${cap}`, word, input)
    if (missing) throw new CliError(missing)
    await runWord(cap, word, input)
  },
  m: async ([name, ...args]) => {
    if (!name || name === '--help' || name === '-h') {
      console.log(wordsHelp(usageOf))
      return
    }
    const word = MESSAGING_WORDS.find((w) => w.word === name)
    if (!word) {
      const { fix } = unknownWordLines('m', MESSAGING_WORDS, name)
      throw new CliError(`tower m has no word "${name}"`, fix.replace('`tower x m`', '`tower m`'))
    }
    const given = addressed(word, args, namesBare(word, args) ? onDutyOf(await readBoard()) : NO_ONE)
    if (!Array.isArray(given)) throw new CliError(given.message, given.fix)
    const parsed = parseWord('tower m', word, given)
    if (parsed.t === 'bad') throw new CliError(parsed.message, parsed.fix)
    if (parsed.t === 'help') {
      console.log(wordHelp(helpLines('tower m', word)))
      return
    }
    const input = await withStdin('tower m', word, parsed.input)
    const missing = missingLine('tower m', word, input)
    if (missing) throw new CliError(missing)
    const request = requestOf(word, input, process.cwd())
    if (request.t === 'bad') throw new CliError(request.message, request.fix)
    if (request.t === 'read') {
      const reply: unknown = await (await towerGet(request.path)).json()
      if (isFailure(reply)) throw new CliError(refusedLine(`tower m ${name}`, reply))
      console.log(printed(word, reply, Date.now(), input))
      return
    }
    const body = word.name === 'reply' && !input.keep ? await withReplyAck(request.body) : request.body
    console.log(printed(word, await sent(request.verb, body), Date.now(), input))
  },
  look,
  show: showFact(shownOf, 'Shown to the user beside this session:'),
  'show-beside': async ([key, target, ...title]) => {
    if (!key || !target) throw new CliError(usageLine('show-beside'))
    const card = await cardAt(await readBoard(), key)
    const shown = shownOf(target, title.join(' ') || undefined)
    await command('show', { id: card.id, kind: shown.kind as 'file' | 'url', target: shown.target, ...(shown.title && { title: shown.title }), ...(me && { by: me }) })
    console.log(`Shown to the user beside ${card.callsign}: ${shown.target}`)
  },
  open: showFact(linkOf, 'The user is asked to open'),
  reveal: async ([target]) => {
    if (!target) throw new CliError(usageLine('reveal'))
    await command('reveal', { path: path.resolve(target) })
    console.log(`Revealed in Finder: ${path.resolve(target)}`)
  },
  edit: async ([target, lineWord]) => {
    if (!target) throw new CliError(usageLine('edit'))
    const line = lineWord === undefined ? undefined : Number(lineWord)
    if (line !== undefined && !(Number.isInteger(line) && line > 0)) throw new CliError(`"${lineWord}" is no line number. ${usageLine('edit')}`)
    await command('edit', { path: path.resolve(target), line })
    console.log(`Opened in the user's editor: ${path.resolve(target)}${line ? `:${line}` : ''}`)
  },
  keep: async ([collectionName, ...rest]) => {
    if (!me) throw new CliError('TOWER_SESSION_ID is not set: this Claude was not started by the tower')
    const board = await readBoard()
    const floor = ownFloor(board, me)
    if (!collectionName) {
      console.log([`${floorTitle(floor)} keeps ${floor.collections.length ? 'these collections:' : 'no collections.'}`, ...floor.collections.map(collectionLine), ...towerCollectionsLines(board), KEEP_USAGE].join('\n'))
      return
    }
    const collection = collectionOf(board, floor, collectionName)
    const args = keepArgs(rest)
    const { ext, held, text, name } = await keepContent(args.file)
    const { id } = await command<{ id: string }>('collection/create', { project: collection.project, collection: collection.id, name: args.name ?? name, ext, ...held })
    const announced = await ask('fact', { name: 'keep', value: { project: collection.project, collection: collection.id, id } })
    const title = titleIn(id, text)
    console.log(`Kept ${title ? `"${title}" ` : ''}in ${collection.label} ${collection.project === TOWER_WIDE ? '(tower-wide)' : `on ${floorTitle(floor)}`} as ${tagOf(id)}: ${collection.dir}/${id}`)
    if (isFailure(announced)) throw new CliError(`The item is kept, but its card won't name you as its keeper: ${refusedLine('fact', announced)}`, 'it needs no second keep: `tower kept` lists it')
  },
  job: async ([sub, ...rest]) => {
    if (sub === 'start') {
      const { id } = await command<{ id: string }>('job/start', jobStartOf(rest))
      return console.log(`Started ${id}: \`tower job list\` says how it stands, ${towerAt()}/job/${id}/screen streams its screen`)
    }
    if (sub === 'cancel' && rest.length === 1) return void (await command('job/cancel', { id: rest[0] }), console.log(`Asked ${rest[0]} to stop: its end follows`))
    if (sub !== 'list' || rest.some((a) => a !== '--all')) throw new CliError(usageLine('job'))
    const res = await towerGet('/jobs')
    if (!res.ok) throw new CliError(`The tower answered ${res.status} for its jobs: ${await res.text()}`)
    const all: Job[] = await res.json()
    const jobs = rest.length ? all : recentJobs(all, now)
    console.log(jobs.length ? jobs.map(jobLine).join('\n') : rest.length ? 'The jobs log holds no job.' : 'No job ran within the last day: --all lists every job the log holds.')
  },
  kept: async ([collectionName]) => {
    const board = await readBoard()
    const floor = ownFloor(board, me)
    const kept = keptIn(board, floor)
    if (!kept.length) throw new CliError(`${floorTitle(floor)} keeps no collections`)
    if (collectionName) {
      const collection = collectionOf(board, floor, collectionName)
      console.log((await collectionLines(collection, collection.items, now)).join('\n'))
    } else console.log((await overviewLines(kept, now)).join('\n'))
  },
  read: async ([tagOrId]) => {
    if (!tagOrId) throw new CliError(usageLine('read'))
    const board = await readBoard()
    const floor = ownFloor(board, me)
    const { collection, item } = itemNamed(floor, keptIn(board, floor), tagOrId)
    process.stdout.write(await itemBytes(collection, item.id))
  },
  own: async ([tagOrId]) => {
    if (!tagOrId) throw new CliError(usageLine('own'))
    const board = await readBoard()
    const floor = ownFloor(board, me)
    const { collection, item } = itemNamed(floor, keptIn(board, floor), tagOrId)
    if (!item.from) throw new CliError(`${item.tag} is the collection's own already: edit its file in place, ${fileOf(collection, item)}`)
    if (!/^text\/|^application\/json$/.test(mediaTypeOf(item.id))) throw new CliError(`${item.tag} is no text file: \`tower own\` copies text items only`)
    const content = await readItem(collection, item.id)
    await command('collection/write', { project: collection.project, collection: collection.id, id: item.id, content, modifiedAt: item.modifiedAt })
    const announced = await ask('fact', { name: 'keep', value: { project: collection.project, collection: collection.id, id: item.id } })
    if (isFailure(announced)) throw new CliError(`Your copy is made, but its card won't name you as its keeper: ${refusedLine('fact', announced)}`, `edit it in place: ${collection.dir}/${item.id}`)
    console.log(
      `Owned ${item.tag}: your copy is ${collection.dir}/${item.id}, edit it in place. It shadows ${item.from}'s from now on and doesn't get its updates; \`tower unkeep ${item.tag}\` deletes your copy and brings ${item.from}'s back.`,
    )
  },
  unkeep: async (names) => {
    if (!names.length) throw new CliError(usageLine('unkeep'))
    const board = await readBoard()
    const floor = ownFloor(board, me)
    const items = unkeepable(floor, keptIn(board, floor), names)
    const titles = await Promise.all(items.map(async ({ collection, item }) => (titled(item.id) ? titleIn(item.id, await readItem(collection, item.id)) : undefined)))
    const deleted: string[] = []
    for (const [n, { collection, item }] of items.entries()) {
      const reply = await ask('collection/delete', { project: collection.project, collection: collection.id, id: item.id })
      if (isFailure(reply)) {
        const left = items.slice(n + 1).map((i) => i.item.tag)
        throw new CliError(
          [...deleted, `${refusedLine('collection/delete', reply)}, so ${item.tag} is kept${left.length ? `, and ${left.join(', ')} not tried` : ''}`].join('\n'),
          '`tower kept` lists what the floor still keeps',
        )
      }
      deleted.push(`Deleted ${item.tag} ${titles[n] ? `"${titles[n]}" ` : ''}from ${collection.label}: ${collection.dir}/${item.id}${item.shadows ? `; ${item.shadows}'s item of that id shows again` : ''}`)
    }
    console.log([...deleted, 'Deleted for good: nothing keeps a copy.'].join('\n'))
  },
  hire: async (args) => {
    const hire = hireArgs(args)
    if (!hire.item && !textOnStdin()) throw new CliError(HIRE_USAGE)
    if (!me) throw new CliError('TOWER_SESSION_ID is not set: this Claude was not started by the tower')
    const board = await readBoard()
    const own = ownFloor(board, me)
    const floor = hireFloor(board, own, hire.floor)
    if (!can(floor, 'spawn')) throw new CliError('The tower offers no spawn: its host is down. The user starts it with `tower up`.')
    const blocked = hireBlocked(floor)
    if (blocked) throw new CliError(blocked)
    const named = hire.item ? itemNamed(own, keptIn(board, own), hire.item) : undefined
    const prompt = named ? await readItem(named.collection, named.item.id) : await readStdin()
    if (!prompt.trim()) throw new CliError(`The prompt is empty: a hired worker starts on one. ${HIRE_USAGE}`)
    const form = spawnForm(floor, [['prompt', prompt], ...hire.fields])
    const unrun = runtimeRefusal(board, form.runtime, RUNTIMES)
    if (unrun) throw new CliError(unrun)
    const [[verbName, body], given] = spawnCall(floor, form)
    const startedFrom = named && { subject: itemKey(named.collection.project, named.collection.id, named.item.id), modifiedAt: named.item.modifiedAt }
    const reply = await ask<Replies['spawn']>(verbName, { ...body, ...given, ...(startedFrom && { startedFrom }), by: me, hire: true })
    if (isFailure(reply) && reply.code === 'limited') throw new CliError(`${reply.message}. Tell the user what you would hire and why. A review, \`tower x reviews review\`, is never limited.`)
    if (isFailure(reply)) throw new CliError(refusedLine(verbName, reply))
    const cardIn = (board: Board) => findCard(board, reply.id)
    const hired = await boardWhere((b) => cardIn(b) !== undefined, AbortSignal.timeout(HIRED_CARD_WAIT_MS)).catch((err) => {
      if (err instanceof DOMException && err.name === 'TimeoutError') throw new CliError(`Hired session ${reply.id}, and the board has shown no card for it within ${HIRED_CARD_WAIT_MS / 1000} s`, '`tower agents` lists it once its log is read')
      throw err
    })
    const card = cardIn(hired)!
    if (card.startFailure) throw new CliError(`Hired ${card.callsign}, session ${reply.id}, and it never started: ${card.startFailure}`)
    const note = modelNote(board.runtimes[form.runtime], form.model)
    console.log([...hiredLines(hired, floor, reply, form), ...(note ? [`${form.model}: ${note}`] : [])].join('\n'))
  },
  home: async ([callsign]) => {
    if (!callsign) throw new CliError(usageLine('home'))
    const board = await readBoard()
    const card = await cardAt(board, callsign)
    if (card.id === me) {
      await command('fact', { name: 'leave' })
      const cards = board.floors.flatMap((f) => f.cards)
      const crew = sentHome(cards, card).filter((c) => c.id !== card.id)
      const moved = new Set((callOf(card, 'send-home') ?? []).flatMap(([verb, { id }]) => (verb === 'crew/move' ? [id] : [])))
      const staying = cards.filter((c) => moved.has(c.id))
      console.log(`You go home when this turn ends${crew.length ? `, with ${crew.map((c) => c.callsign).join(', ')} under you` : ''}${staying.length ? `; ${staying.map((c) => c.callsign).join(', ')} stay on duty, moving up a crew` : ''}; your last answer is kept, and you can be resumed. The user typing to you before then keeps you on duty.`)
      const line = myPendingLine(await pendingCount(card))
      if (line) console.log(line)
      const left = jobsLeftWords(board.jobs, [card, ...crew], now)
      if (left) console.log(left)
      return
    }
    const calls = callOf(card, 'send-home')
    if (!calls) throw new CliError(`${card.callsign} is ${statusName(card)}: only a worker whose session runs can be sent home. \`tower agents --all\` shows who is on duty.`)
    for (const [verbName, body] of calls) await command(verbName, { ...body, by: me })
    const cards = board.floors.flatMap((f) => f.cards)
    const sent = sentHome(cards, card)
    console.log(`Sent home ${sent.map((c) => c.callsign).join(', ')}: ${sent.length === 1 ? 'its session ended, and it can' : 'their sessions ended, and each can'} be resumed.`)
    for (const [verbName, { id, to }] of calls as [string, { id: string; to?: string }][])
      if (verbName === 'crew/move') console.log(`${cards.find((c) => c.id === id)?.callsign ?? id} stays on duty, now under ${cards.find((c) => c.id === to)?.callsign ?? to}.`)
    for (const c of sent) {
      const line = workerPendingLine(c, await pendingCount(c))
      if (line) console.log(line)
    }
    const left = jobsLeftWords(board.jobs, sent, now)
    if (left) console.log(left)
  },
  crew: async ([sub, callsign, leadCallsign, ...flags]) => {
    const stays = flags.includes('--stays')
    if (sub !== 'move' || !callsign || !leadCallsign || flags.some((f) => f !== '--stays')) throw new CliError(usageLine('crew'))
    const board = await readBoard()
    const worker = await cardAt(board, callsign)
    const lead = await cardAt(board, leadCallsign)
    await command('crew/move', { id: worker.id, to: lead.id, ...(stays && { stays: true }), by: me })
    console.log(`${worker.callsign} now reports to ${lead.callsign}${stays ? ", and moves up to its lead's lead if it is sent home" : ''}: \`tower agents --all\` shows the crew.`)
  },
  'let-go': async ([callsign]) => {
    if (!callsign) throw new CliError(usageLine('let-go'))
    const card = await cardAt(await readBoard(), callsign)
    const call = callOf(card, 'let-go')
    if (!call) throw new CliError(`${card.callsign} is ${statusName(card)}: only a stranded worker (stopped, killed or lost), on duty until it is resumed, is let go`)
    await command(...call)
    console.log(`Let ${card.callsign} go: it is off duty, and its conversation can still be resumed from the floor's archive.`)
  },
}

/** A replay in words: each way, what the reader no longer sees, by stream and code, counted, with who wrote it and when the first was. */
const replayLines = ({ a, b, aReading, bReading, elsewhere }: Replay): string[] => {
  const way = (reader: string, unseen: Replay['aReading']) => [
    unseen.length ? `${reader} no longer sees:` : `${reader} sees every fact and member of the log.`,
    ...unseen.map((u) => `  ${u.stream}${u.code ? ` ${u.code}` : ''}: ${u.count} fact${u.count === 1 ? '' : 's'}${u.writer ? ` written by ${u.writer}` : ', unstamped'}, ${reader} ${u.why} (the first at ${new Date(u.firstAt).toISOString()})`),
  ]
  return [...way(a, aReading), ...way(b, bReading), ...(elsewhere ? [`${elsewhere} stream${elsewhere === 1 ? '' : 's'} of other capabilities read past.`] : []), 'This compares the facts each manifest reads, not what each fold answers: a meaning changed under the same shape shows only in the answers you expect of it.']
}

/** An ask as it is typed: its read, then its params and query. */
const askWords = ({ read, params = {}, query = {} }: Ask): string => {
  const pairs = [...Object.entries(params), ...Object.entries(query)].map(([k, v]) => `${k}=${v}`)
  return pairs.length ? `${read} (${pairs.join(', ')})` : read
}

/** How an implementation answered, when it answered no reply to compare. */
const repliedWords = (r: Replied): string =>
  r.t === 'reply' ? 'a reply' : r.t === 'refused' ? `refused it (${r.code}: ${r.message})` : r.t === 'off' ? `replied off its schema (${r.why})` : r.t === 'threw' ? `threw (${r.why})` : r.t === 'unknown' ? 'declares no such read' : r.why

const valueWords = (v: unknown): string => (v === undefined ? 'nothing' : JSON.stringify(v))

/** Replies compared, in words: each ask that differs or couldn't be compared, each expectation missed, each fold that stopped, then what the comparison proves. */
const repliesLines = (replies: ReplyComparison): string[] => {
  const { a, b, elsewhere } = replies
  const limit = 'This compares what each answers to these asks over this log, no more: a reply that moves by itself (the time, an age) differs on every run, and belongs in replies.json with an expect on the members that matter.'
  const past = elsewhere ? [`${elsewhere} stream${elsewhere === 1 ? '' : 's'} of other capabilities read past.`] : []
  if ('none' in replies) return [`${replies.none.stamp} gave no replies: ${replies.none.why}`, ...past]
  const { compared, folds } = replies
  const at = (path: string) => ` at $${path && !path.startsWith('[') ? '.' : ''}${path}`
  const lines = compared.flatMap((c): string[] => {
    if (c.t === 'same') return []
    if (c.t === 'uncompared') return [`  ${askWords(c.ask)}: not compared, ${c.stamp}: ${c.why}`]
    if (c.t === 'failed') return [`  ${askWords(c.ask)}: neither answered: ${a} ${repliedWords(c.a)}, ${b} ${repliedWords(c.b)}`]
    if (c.parting) return [`  ${askWords(c.ask)}: differ${at(c.parting.path)}: ${a} ${valueWords(c.parting.a)}, ${b} ${valueWords(c.parting.b)}`]
    return [`  ${askWords(c.ask)}: differ: ${a} ${repliedWords(c.a)}, ${b} ${repliedWords(c.b)}`]
  })
  const missed = compared.flatMap((c) =>
    c.missed.map((m) => ('parting' in m ? `  ${askWords(c.ask)}: ${m.stamp} expected${at(m.parting.path)} ${valueWords(m.parting.a)}, got ${valueWords(m.parting.b)}` : `  ${askWords(c.ask)}: ${m.stamp} expected a reply, and ${repliedWords(m.replied)}`)),
  )
  const stopped = folds.flatMap(({ stamp, notes }) => notes.flatMap((n) => [...(n.threw ? [`  ${stamp} ${n.stream}: ${n.threw}`] : []), ...(n.readPast ? [`  ${stamp} ${n.stream}: ${plural(n.readPast, 'fact')} read past, off its schema or of a code it doesn't declare`] : [])]))
  const same = compared.filter((c) => c.t === 'same').length
  return [
    `${a} and ${b}, ${plural(compared.length, 'ask')}: ${same} the same, ${compared.filter((c) => c.t === 'differ').length} differ, ${compared.filter((c) => c.t === 'failed').length} neither answered, ${compared.filter((c) => c.t === 'uncompared').length} not compared.`,
    ...lines,
    ...(missed.length ? ['Expected in replies.json, and missed:', ...missed] : []),
    ...(stopped.length ? ['Their folds of the log:', ...stopped] : []),
    ...past,
    limit,
  ]
}

