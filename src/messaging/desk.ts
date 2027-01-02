import { imagePathsIn, pathsIn } from '../shared/document-paths.ts'
import { imageSizeAt } from '../image-size.ts'
/**
 * Messaging as the tower serves it: the one writer, opened once the tower holds its port, and the verbs and reads over
 * it, each caller resolved to the worker it is when it acts (decision `messaging-log`).
 */
import os from 'node:os'
import path from 'node:path'
import { chainsOf, continuations } from '../bridge/chains.ts'
import { carriedOn, MAIL_PREVIEW, type Board, type Card, type PendingMail } from '../bridge/board.ts'
import type { Session } from '../bridge/facts.ts'
import { apiError, type ApiError, type RouteInput } from '../shared/api.ts'
import { nearest } from '../shared/cli-words.ts'
import { holdersOf, workerKeyOf } from '../shared/crews.ts'
import type { Caller } from '../shared/extensions.ts'
import { launchOf } from '../shared/launch.ts'
import { mentionsIn } from '../shared/mentions.ts'
import { configuredUser, userName, type Config, type SystemPaths } from '../shared/model.ts'
import { documentReference } from '../shared/document-key.ts'
import { realPath } from '../shared/real-path.ts'
import { REF_SCHEME } from '../shared/subject-keys.ts'
import { threadKinds } from '../shared/homes.ts'
import { projectDirs, repoName } from '../shared/repos.ts'
import { check, notWorker, type World } from './check.ts'
import type { Draft, Fact, FollowFact, Message, PostFact, UnfollowFact } from './facts.ts'
import { channelNamed, channelsOf, clearedAt, countsByHome, enriched, atHome, followers, followsOf, history, isWorkerInbox, paged, pairOf, peersOf, placeIn, pending, reach, reachOf as recipientsOf, recentThreads, sent, thread, type Page, type State } from './fold.ts'
import { documentCopy, documentParticipants, documentReader, documentHolders, homeOfFile, pathInMessage, worktreeOnly } from './document-reads.ts'
import { subjectsNamed, subjectViews, type SubjectReads } from './subjects.ts'
import { absolutePath, type Checkout } from './documents.ts'
import { channelHome, extensionActor, inboxHome, messageLabel, messageNumber, placeOf, threadKey, USER } from './keys.ts'
import { factsAfter, LogBroken, messageReader, messagesHolding, messagesIn, monthBytes, type MonthBytes } from './log.ts'
import type { DocumentInfo, MessageView, MessagingMsg, Names, Party, RefRow, RefWay } from './reads.ts'
import { askedOf, needlesOf, pointersOf, waysAt, type Asked, type PointerReads } from './refs.ts'
import { endingsOf, endsDue, retireOf } from './retire.ts'
import { cooldownOf, heldOf, lastPending, noticeOf, wakeableOf } from './wakes.ts'
import { openWriter, type Writer } from './writer.ts'
import { blockViews, schemasOf, type Provider } from './blocks.ts'

/** How long a worker's call waits for its session to settle before it is refused as `unsettled`. */
const SETTLE_MS = 5000

/** How long the system's changes gather before the ends they show are retired: a busy system changes on every hook event. */
const RETIRE_GATHER_MS = 150

/** A session id, which is also a worker key when it is its lineage's first. */
const SESSION_ID = /^\d{8}-\d{6}-[0-9a-f]{4}$/

type DeskDeps = {
  /** What running extensions claim of the links in messages, and say of what they claim. */
  claims: SubjectReads['claims']
  views: SubjectReads['views']
  paths: SystemPaths
  readConfig: () => Config
  sessions: () => Session[]
  session: (id: string) => Session | undefined
  until: (holds: () => boolean, ms: number) => Promise<void>
  cards: () => Card[]
  /** The board now, read only for a message that names a kept item, a floor or an extension's subject. */
  board: () => Board
  /** The cards of the sessions live now, built without every card. */
  liveCards: () => Card[]
  /** Reads of single sessions' cards now, sharing what they build. */
  cardReads: () => { card: (session: string) => Card | undefined }
  now: () => Date
  /** Calls `listener` after anything the system holds changes, until the returned function is called. */
  onChange: (listener: () => void) => () => void
  /** Why a message's extension data written by `caller` is refused (`messaging/blocks.ts`), or `undefined` when it may be written. */
  blocks: (x: Record<string, unknown>, caller: Caller) => ApiError | undefined
  /** The extension providing a capability now, whose manifest a message's block is read by. */
  providerOf: (cap: string) => Provider | undefined
}

type Answer<T> = T | ApiError

type Opened = { t: 'closed' } | { t: 'broken'; why: string } | { t: 'open'; writer: Writer }

const isError = (value: unknown): value is ApiError => (value as ApiError)?.t === 'error'

/** The extension verbs a message's call was made inside, outermost first: a handler speaks for its caller, through them. */
const viaOf = ({ within }: Caller): { via?: string[] } => (within.length ? { via: within } : {})

/** Where the extension code that writes a message runs, when it is an extension's. */
const asOf = ({ as }: Caller) => (as ? { as } : {})

/** The page a read asks for: before or after a cursor, else the latest. */
const pageOf = ({ before, after, limit }: { before?: number; after?: number; limit: number }): Page =>
  after !== undefined ? { after, limit } : { before: before ?? Number.MAX_SAFE_INTEGER, limit }

/**
 * Whether a session has settled into its worker, so the worker it resolves to is the one it is: it entered a
 * conversation, or it is Claude's and its launch resumes none. Only Claude's resume is read from its argv; a session of
 * another runtime settles once its first conversation is entered, since a resume it hasn't reported yet would put its
 * first call under a new worker.
 */
export const isSettled = ({ header, facts }: Session): boolean =>
  facts.conversations.length > 0 || ((header.runtime ?? 'claude') === 'claude' && launchOf(header.argv).resume === undefined)

/**
 * The workers a message addresses, each once, `undefined` for none. Its author is never one: a message reaches no one
 * by naming its own author, so quoting one's own callsign, or `--to` one's self, addresses nobody.
 */
export const addresseesOf = (author: string, ws: string[]): string[] | undefined => {
  const to = [...new Set(ws)].filter((w) => w !== author)
  return to.length ? to : undefined
}

/**
 * The follow a message's author gets of its thread, at a channel, a document or a path, with `state` as it is once the
 * message is written: a worker follows a thread it opens, so every answer in it reaches it, not only one to its own
 * message; the user follows every thread they write in, opened or replied to, since answers matter to them where they
 * have to give a follow-up, while talk between agents can wait for a later look. A worker's ends with its assignment,
 * the user's only when they unfollow. None when it follows the thread already, for an extension (it catches up from its
 * cursor), or in an inbox, whose threads reach both sides.
 */
export const authorFollow = (state: State, m: Message): Draft<FollowFact> | undefined => {
  const { root, home } = placeIn(state, m)
  const kind = placeOf(home).t
  const on = threadKey(root)
  const writes = m.t === 'post' ? !m.w.startsWith('x:') : m.w === USER
  const follows = (kind === 'channel' || kind === 'doc' || kind === 'path') && writes && !state.follows.get(m.w)?.has(on)
  return follows ? { t: 'follow', by: m.by, w: m.w, on } : undefined
}

/**
 * The user's direct message to a worker, named as its home: a post in the user's own inbox addressed to it, since the
 * user doesn't post in a worker's inbox (they talk to a worker through its terminal and Brief). Its thread reaches both.
 */
const userDirect = (post: Draft<PostFact>): Draft<PostFact> => {
  const owner = (placeOf(post.home) as { owner: string }).owner
  return { ...post, home: inboxHome(USER), to: [...new Set([...(post.to ?? []), owner])] }
}

const holderOf = (holders: Card[]) => {
  const onDuty = holders.filter((c) => c.onDuty)
  if (onDuty.length === 1) return onDuty[0]
  if (!onDuty.length && new Set(holders.map(workerKeyOf)).size === 1) return holders[0]
}

export const suggestionNames = (cards: Card[]) => {
  const groups = Map.groupBy(cards.filter((c) => !c.continuedBy), (c) => c.callsign)
  const active: string[] = []
  const archived: string[] = []
  for (const [name, holders] of groups) {
    const holder = holderOf(holders)
    if (holder) (holder.onDuty ? active : archived).push(name)
  }
  return [...active, ...archived]
}

/** The archive holds authors too. Keep the first uncontinued card in session order for each worker. */
const directoryOf = (cards: Card[]) => {
  const byWorker = new Map<string, Card>()
  for (const card of cards) {
    const key = workerKeyOf(card)
    if (!card.continuedBy && !byWorker.has(key)) byWorker.set(key, card)
  }
  return { cards, byWorker }
}

export const messagingDesk = (deps: DeskDeps) => {
  let opened: Opened = { t: 'closed' }
  const dir = deps.paths.messaging
  const listeners = new Set<() => void>()
  const changed = () => {
    for (const listener of listeners) listener()
  }

  /** Each session's worker key: the first session of its lineage. `undefined` for an id no session has. */
  const workerOf = (key: string): string | undefined => {
    const sessions = deps.sessions()
    const byId = new Map(sessions.map((s) => [s.header.id, s]))
    const continued = continuations(sessions, chainsOf(sessions))
    let s = byId.get(key)
    if (!s) return undefined
    for (let before = continued.get(s); before; before = continued.get(s)) s = before
    return s.header.id
  }
  const world: World = { workerOf, threadKinds: () => threadKinds(deps.board()) }

  /** The writer, once open; why not otherwise, as the API answers it. */
  const writer = (): Answer<Writer> => {
    if (opened.t === 'open') return opened.writer
    if (opened.t === 'broken') return apiError('unavailable', `Messages unavailable. ${opened.why}. The log is the tower's alone to write: restore the month file it names, then restart the tower.`)
    return apiError('unsettled', 'Messaging is still opening: try again in a moment.')
  }

  /** Writes the retire of every evidenced end the log lacks one for, in the order the sessions ended. */
  const retireEnded = (w: Writer) => {
    const sessions = deps.sessions()
    const due = endsDue(w.state(), sessions)
    if (due.length) w.reconcile(endingsOf(due, continuations(sessions, chainsOf(sessions))), world)
  }

  /** What the system holds read as cards, each kept until the system changes: every card, the live ones, and single ones. */
  let directory: ReturnType<typeof directoryOf> | undefined
  let liveHeld: Card[] | undefined
  let lookups: ReturnType<DeskDeps['cardReads']> | undefined
  const workers = () => directory ??= directoryOf(deps.cards())
  const liveCards = () => liveHeld ??= deps.liveCards()
  const cardOf = (session: string) => (lookups ??= deps.cardReads()).card(session)
  /** The worker keyed `w` as it runs now, its latest card; none for a key no worker has. */
  const workerCard = (w: string) => {
    const first = cardOf(w)
    return first && workerKeyOf(first) === w ? carriedOn({ get: cardOf }, w) : undefined
  }
  const forget = () => {
    directory = undefined
    liveHeld = undefined
    lookups = undefined
  }

  let unsubscribe = () => {}
  let retireTimer: NodeJS.Timeout | undefined

  /**
   * Opens the log, once the tower holds its port: the port is the writer's lock. The system has tracked every log by
   * then, so each evidenced end the log lacks a retire for is written first, and from then on each as the system sees
   * it: a session's end, live or read at startup, gives the same retire.
   */
  const open = () => {
    try {
      const w = openWriter(dir, deps.now)
      retireEnded(w)
      opened = { t: 'open', writer: w }
      unsubscribe = deps.onChange(() => {
        forget()
        retireTimer ??= setTimeout(() => {
          retireTimer = undefined
          retireEnded(w)
        }, RETIRE_GATHER_MS)
      })
      w.onWrite(changed)
      changed()
    } catch (err) {
      if (!(err instanceof LogBroken)) throw err
      console.error(err.message)
      opened = { t: 'broken', why: err.message }
    }
  }

  const close = () => {
    unsubscribe()
    forget()
    clearTimeout(retireTimer)
    retireTimer = undefined
    if (opened.t === 'open') opened.writer.close()
    opened = { t: 'closed' }
  }

  const settled = (id: string): boolean => {
    const s = deps.session(id)
    return s !== undefined && isSettled(s)
  }

  /** Who acts: the session or actor that called (`by`), and the worker it is now (`w`). A worker waits to settle. */
  const actorOf = async (caller: Caller): Promise<Answer<{ by: string; w: string }>> => {
    if (caller.t === 'user') return { by: USER, w: USER }
    if (caller.t === 'extension' && caller.id) return { by: extensionActor(caller.id), w: extensionActor(caller.id) }
    if (caller.t === 'tower' && caller.of) return { by: extensionActor(caller.of), w: extensionActor(caller.of) }
    if (caller.t === 'tower') return apiError('refused', `A tower caller (${caller.id ?? 'no lane'}) carries no \`of\`, the extension it calls for: messaging can't say who wrote it. A slot or board trigger's call carries its extension's`)
    if (caller.t !== 'worker' || !caller.id) return apiError('refused', `A ${caller.t} caller names no worker, user or extension: messaging can't say who wrote it`)
    const id = caller.id
    if (!settled(id)) await deps.until(() => settled(id), SETTLE_MS)
    const w = settled(id) ? workerOf(id) : undefined
    if (w === undefined) return apiError('unsettled', `Your session ${id} hasn't settled into a worker yet (the tower doesn't know its conversation): try again in a moment.`)
    return { by: id, w }
  }

  /** A worker key, `user` or `x:<cap>` as a reader names it now; never stored. */
  const partyOf = (w: string): Party => {
    if (w === USER) return { w, name: userName(deps.readConfig()), onDuty: true, live: true }
    if (w.startsWith('x:')) return { w, name: w, onDuty: true, live: true }
    const card = workers().byWorker.get(w)
    return { w, name: card?.callsign ?? w, onDuty: card?.onDuty ?? false, live: card?.live ?? false }
  }

  /**
   * `@CALLSIGN`, `@user` or a worker key as the worker it names. A callsign names its one holder on duty, else the one
   * worker that ever held it, on duty or not.
   */
  const workerNamed = (word: string): Answer<string> => {
    const name = word.replace(/^@/, '')
    if (name === USER) return USER
    if (SESSION_ID.test(name)) return name
    const holders = holdersOf(workers().cards, name)
    const holder = holderOf(holders)
    if (holder) return workerKeyOf(holder)
    const user = configuredUser(deps.readConfig())
    if (!holders.length && name.toLowerCase() === user?.toLowerCase()) return apiError('invalid', `${user} is the user: address them as @user`)
    if (!holders.length) return apiError('not_found', `No worker has held ${name.toUpperCase()}: \`tower agents --all\` lists the workers on duty`)
    const listed = holders.map((c) => `@${workerKeyOf(c)} (${c.onDuty ? 'on duty' : 'off duty'}, ${c.status})`).join(', ')
    return apiError('refused', `${name.toUpperCase()} names several workers${holders.some((c) => c.onDuty) ? ' on duty' : ''}: ${listed}. Name the one you mean by its worker key, as listed, in place of the callsign`)
  }

  /** A home or follow target as a person names it (`Names`), read now: a subject home by its subject's name. */
  const nameOf = (state: State, key: string, subjectName: (key: string) => string): string => {
    const place = placeOf(key)
    switch (place.t) {
      case 'channel':
        return `#${channelsOf(state).find((c) => c.n === place.channel)!.name}`
      case 'inbox':
        return `@${partyOf(place.owner).name}`
      case 'thread':
        return `thread ${messageLabel(place.root)}`
      case 'doc':
        return `./${key.split('/').slice(2).join('/')}`
      case 'path':
        return key.slice('path:'.length)
      case 'subject':
        return subjectName(key)
    }
  }

  /** A subject's name as its view gives it, its key for a kind nothing running declares; the board read once if at all. */
  const subjectNamer = (state: State) => {
    let reads: SubjectReads | undefined
    return (key: string) => subjectsNamed([key], [], (reads ??= subjectReads(state)))[0]?.name ?? key
  }

  const namesOf = (state: State, keys: string[]): Names => {
    const subjectName = subjectNamer(state)
    return Object.fromEntries([...new Set(keys)].map((key) => [key, nameOf(state, key, subjectName)]))
  }

  /** The follow targets among a message's reasons for reaching someone: `follow <key>`. */
  const followedIn = (reasons: string[]) => reasons.filter((r) => r.startsWith('follow ')).map((r) => r.slice('follow '.length))

  /** The floors' repos by their main checkouts, real paths so a symlinked checkout or file matches. */
  const checkouts = (): Checkout[] =>
    Object.entries(deps.readConfig().projects).flatMap(([floor, project]) =>
      projectDirs(project).map((dir) => ({ floor, repo: repoName(dir), root: realPath(path.resolve(dir)) })),
    )

  /** A follow's target as a caller names it: a thread by a message number (`m412`, `thread:412`), or a home. */
  const targetNamed = (state: State, word: string): Answer<string> => {
    const m = messageNumber(word)
    return m !== undefined ? threadKey(m) : homeNamed(state, word)
  }

  /** A home as a caller names it: `#channel`, `@worker`, a worker key, an absolute path, or a home key as it is. */
  const homeNamed = (state: State, word: string): Answer<string> => {
    if (word.startsWith('#')) return channelNamed(state, word.slice(1)) ?? apiError('not_found', `No channel is named ${word}: \`tower m channels\` lists them`)
    if (word.startsWith('channel:')) {
      const place = placeOf(word)
      return place.t === 'channel' && state.channels.has(place.channel)
        ? word
        : apiError('not_found', `${word} is no channel: \`tower m channels\` lists them`)
    }
    if (word.startsWith('@') || SESSION_ID.test(word)) {
      const w = workerNamed(word)
      return isError(w) ? w : inboxHome(w)
    }
    if (word.startsWith('/') || word.startsWith('~')) {
      const file = absolutePath(word, os.homedir())
      return homeOfFile(file, checkouts())
    }
    return word
  }

  /** A post's home given as a worker's or the user's bare name, which names no home: the refusal names its inbox and `--to`. */
  const bareWorkerHome = (home: string): ApiError | undefined => {
    if (!/^[\w-]+$/.test(home) || SESSION_ID.test(home)) return undefined
    const user = configuredUser(deps.readConfig())
    const w = home.toLowerCase() === user?.toLowerCase() ? USER : workerNamed(home)
    if (isError(w)) return undefined
    const named = w === USER ? `@${USER}` : `@${home.toUpperCase()}`
    return apiError('refused', `${home} is no home: send to \`${named}\`, or post at another home with \`--to ${named}\``)
  }

  const refusalOf = (refusal: { code: string; message: string }): ApiError => apiError(refusal.code === 'unknown' ? 'not_found' : refusal.code === 'malformed' ? 'invalid' : 'refused', refusal.message)

  /**
   * Writes a draft as the caller, the writer's state read and changed with no wait between, then what `after` asks of
   * the fact written, in the same step: nothing can be written between the two.
   */
  const written = async (
    caller: Caller,
    draftOf: (state: State, actor: { by: string; w: string }) => Answer<Draft>,
    after: (fact: Fact, state: State) => Draft | undefined = () => undefined,
  ): Promise<Answer<{ fact: Fact; state: State; then?: Fact }>> => {
    const actor = await actorOf(caller)
    if (isError(actor)) return actor
    const w = writer()
    if (isError(w)) return w
    const draft = draftOf(w.state(), actor)
    if (isError(draft)) return draft
    const result = w.write(draft, world)
    if (result.t === 'refused') return refusalOf(result.refusal)
    const next = after(result.fact, w.state())
    const then = next && w.write(next, world)
    if (then?.t === 'refused') throw new Error(`The follow of ${messageLabel(result.fact.n)}'s thread by its author was refused: ${then.refusal.message}`)
    return { fact: result.fact, state: w.state(), ...(then && { then: then.fact }) }
  }

  /**
   * Why a mention refused the send, said for whoever typed it, in a terminal or a composer: a callsign no worker held is
   * most often a typo, and backticks write any mention as text.
   */
  const mentionRefused = (word: string, why: ApiError): ApiError => {
    const asText = `or put it in backticks to write it as text: \`@${word}\``
    return why.code === 'not_found'
      ? apiError('not_found', `@${word} names no worker. Check the callsign, ${asText}`)
      : apiError(why.code, `@${word} is a mention, and ${why.message}, ${asText}`)
  }

  const mentionNamed = (word: string) => {
    if (SESSION_ID.test(word)) {
      const refusal = notWorker(world, word)
      if (refusal) return refusalOf(refusal)
    }
    return workerNamed(word)
  }

  const resolveAddresses = (author: string, to: string[] | undefined, words: string[]) => {
    const ws: string[] = []
    for (const word of to ?? []) {
      const w = workerNamed(word)
      if (isError(w)) return w
      ws.push(w)
    }
    const mentions: { word: string; w: string }[] = []
    const unknown: { word: string; error: ApiError }[] = []
    for (const word of words) {
      const w = mentionNamed(word)
      if (isError(w)) unknown.push({ word, error: mentionRefused(word, w) })
      else {
        mentions.push({ word, w })
        ws.push(w)
      }
    }
    return { to: addresseesOf(author, ws), mentions, unknown }
  }

  const sendAddresses = (author: string, to: string[] | undefined, text: string): Answer<string[] | undefined> => {
    const result = resolveAddresses(author, to, mentionsIn(text))
    return isError(result) ? result : result.unknown[0]?.error ?? result.to
  }

  const postAt = (home: string, at: string, draft: Omit<Draft<PostFact>, 'home' | 't'>): Draft<PostFact> => {
    const file = at.startsWith('doc:') && (home.startsWith('/') || home.startsWith('~')) ? home : undefined
    const post: Draft<PostFact> = { t: 'post', ...draft, home: at, ...(file && { file }) }
    return draft.w === USER && isWorkerInbox(at) && !home.startsWith('inbox:') ? userDirect(post) : post
  }

  const temporaryFiles = (fact: Fact) => {
    if (fact.t !== 'post' && fact.t !== 'reply') return []
    const words = new Set(pathsIn(fact.text))
    if (fact.t === 'post' && fact.file) words.add(fact.file)
    if (!words.size) return []
    const author = workerCard(fact.w)
    return author?.worktree ? worktreeOnly(words, author, checkouts()) : []
  }

  const messageAnswer = (got: Answer<{ fact: Fact; state: State; then?: Fact }>) => {
    if (isError(got)) return got
    const files = temporaryFiles(got.fact)
    const followed = got.then?.t === 'follow' ? { followed: got.then.on } : {}
    return { t: 'written' as const, n: got.fact.n, reached: [...got.state.msgs.get(got.fact.n)!.reach.keys()].map(partyOf), ...followed, ...(files.length && { worktreeOnly: files }) }
  }
  const factAnswer = (got: Answer<{ fact: Fact; state: State }>) => (isError(got) ? got : { t: 'written' as const, n: got.fact.n })
  const followAnswer = (got: Answer<{ fact: Fact; state: State }>) => {
    if (isError(got)) return got
    const { n, on } = got.fact as FollowFact | UnfollowFact
    return { t: 'written' as const, n, on, name: namesOf(got.state, [on])[on]! }
  }

  const verbs = {
    'messaging/channel': async ({ name, about }: RouteInput['messaging/channel'], caller: Caller) =>
      factAnswer(await written(caller, (_, a) => ({ t: 'channel', ...a, name, about }))),
    'messaging/describe': async ({ channel, name, about }: RouteInput['messaging/describe'], caller: Caller) =>
      factAnswer(await written(caller, (_, a) => ({ t: 'describe', ...a, channel, name, about }))),
    'messaging/post': async ({ home, to, ...carried }: RouteInput['messaging/post'], caller: Caller) =>
      (carried.x && deps.blocks(carried.x, caller)) ||
      messageAnswer(
        await written(
          caller,
          (state, a) => {
            const bare = bareWorkerHome(home)
            if (bare) return bare
            const at = homeNamed(state, home)
            if (isError(at)) return at
            const ws = sendAddresses(a.w, to, carried.text)
            if (isError(ws)) return ws
            return postAt(home, at, { ...a, ...carried, ...(ws && { to: ws }), ...viaOf(caller), ...asOf(caller) })
          },
          (fact, state) => (fact.t === 'post' ? authorFollow(state, fact) : undefined),
        ),
      ),
    'messaging/reply': async ({ re, to, ...carried }: RouteInput['messaging/reply'], caller: Caller) =>
      (carried.x && deps.blocks(carried.x, caller)) ||
      messageAnswer(
        await written(
          caller,
          (_, a) => {
            const ws = sendAddresses(a.w, to, carried.text)
            return isError(ws) ? ws : { t: 'reply', ...a, re, ...carried, ...(ws && { to: ws }), ...viaOf(caller), ...asOf(caller) }
          },
          (fact, state) => (fact.t === 'reply' ? authorFollow(state, fact) : undefined),
        ),
      ),
    'messaging/ack': async ({ ids }: RouteInput['messaging/ack'], caller: Caller) => factAnswer(await written(caller, (_, a) => ({ t: 'ack', ...a, ids }))),
    'messaging/react': async ({ m, emoji }: RouteInput['messaging/react'], caller: Caller) => factAnswer(await written(caller, (_, a) => ({ t: 'react', ...a, m, emoji }))),
    'messaging/unreact': async ({ m, emoji }: RouteInput['messaging/unreact'], caller: Caller) => factAnswer(await written(caller, (_, a) => ({ t: 'unreact', ...a, m, emoji }))),
    'messaging/label': async ({ m, word, ref }: RouteInput['messaging/label'], caller: Caller) =>
      factAnswer(await written(caller, (_, a) => ({ t: 'label', ...a, m, word, ...(ref && { ref }) }))),
    'messaging/unlabel': async ({ m, word }: RouteInput['messaging/unlabel'], caller: Caller) => factAnswer(await written(caller, (_, a) => ({ t: 'unlabel', ...a, m, word }))),
    'messaging/set-cooldown': async ({ seconds }: RouteInput['messaging/set-cooldown'], caller: Caller) => {
      if (caller.t !== 'worker') return apiError('refused', 'Only a worker can set its own mail cooldown')
      return factAnswer(await written(caller, (_, a) => ({ t: 'cooldown', ...a, seconds })))
    },
    'messaging/follow': async ({ on }: RouteInput['messaging/follow'], caller: Caller) =>
      followAnswer(
        await written(caller, (state, a) => {
          const at = targetNamed(state, on)
          if (isError(at)) return at
          const file = at.startsWith('doc:') && (on.startsWith('/') || on.startsWith('~')) ? on : undefined
          return { t: 'follow', ...a, on: at, ...(file && { file }) }
        }),
      ),
    'messaging/unfollow': async ({ on }: RouteInput['messaging/unfollow'], caller: Caller) =>
      followAnswer(
        await written(caller, (state, a) => {
          const at = targetNamed(state, on)
          return isError(at) ? at : { t: 'unfollow', ...a, on: at }
        }),
      ),
    'messaging/retire': ({ worker }: RouteInput['messaging/retire']) => {
      const open = writer()
      if (isError(open)) return open
      const w = workerNamed(worker)
      if (isError(w)) return w
      const card = carriedOn({ get: cardOf }, w)
      if (!card) return apiError('not_found', `${worker} names no session the tower holds: \`tower agents --all\` lists the workers`)
      if (card.live)
        return apiError(
          'refused',
          `${card.callsign}'s session ${card.id} is live, and its assignment ends with it: send it home (\`tower home ${card.callsign}\`), or have it \`tower m unfollow\` what it no longer needs`,
        )
      const result = open.write(retireOf(open.state(), { session: card.id, w: workerKeyOf(card), upTo: card.lineage.map((s) => s.id), end: 'user' }), world)
      if (result.t === 'refused') return refusalOf(result.refusal)
      return { t: 'written' as const, n: result.fact.n, ends: result.fact.t === 'retire' ? (result.fact.ends ?? []) : [] }
    },
  }

  /** The state to read, and the worker a read is for: `worker` as named, else the caller's own. */
  const readingFor = async (caller: Caller, worker: string | undefined): Promise<Answer<{ state: State; w: string }>> => {
    const open = writer()
    if (isError(open)) return open
    const w = worker !== undefined ? workerNamed(worker) : await actorOf(caller).then((a) => (isError(a) ? a : a.w))
    return isError(w) ? w : { state: open.state(), w }
  }

  /** What the subjects messages name are read against, each lookup made once per read. */
  const subjectReads = (state: State): SubjectReads => {
    let roots: Checkout[] | undefined
    let holders: ReturnType<typeof documentHolders> | undefined
    let board: Board | undefined
    const doc = documents(state)
    return {
      party: partyOf,
      author: (n) => state.msgs.get(n)?.w,
      card: cardOf,
      root: (floor, repo) => (roots ??= checkouts()).find((c) => c.floor === floor && c.repo === repo)?.root,
      document: (key) => {
        const info = doc(key)
        if (!info || info.location.t === 'gone') return { gone: 'no checkout holds it now' }
        const ref = documentReference(key)!
        const copy = documentCopy(ref, (roots ??= checkouts()), (holders ??= documentHolders(workers().cards)))
        return { file: copy?.file, ...(info.location.t === 'worktree' && { where: `in ${info.location.owner}’s worktree` }) }
      },
      board: () => (board ??= deps.board()),
      claims: deps.claims,
      views: deps.views,
    }
  }

  const viewsOf = (state: State, ns: number[]): MessageView[] => {
    const read = messageReader(dir, state)
    const schemaAt = schemasOf(deps.providerOf)
    let reads: SubjectReads | undefined
    return ns.map((n) => {
      const { root, home, w } = state.msgs.get(n)!
      const fact = read(n)
      const reactions = [...(state.reactions.get(n) ?? [])].filter(([, ws]) => ws.size).map(([emoji, ws]) => ({ emoji, by: [...ws].map(partyOf) }))
      const labels = [...(state.labels.get(n) ?? [])].map(([word, l]) => ({ word, ...(l.ref && { ref: l.ref }), by: partyOf(l.w), at: l.at }))
      const subjects = fact.refs?.length || fact.text.includes(REF_SCHEME) || fact.text.includes('https://') ? subjectViews(fact, (reads ??= subjectReads(state))) : []
      const blocks = blockViews(fact, schemaAt)
      return { ...fact, ...(blocks && { blocks }), root, home, author: partyOf(w), ...(fact.to && { addressed: fact.to.map(partyOf) }), ...(reactions.length && { reactions }), ...(labels.length && { labels }), ...(subjects.length && { subjects }) }
    })
  }

  const documents = (state: State) => documentReader(state, checkouts, () => workers().cards)

  /** `views` with the images each one's words draw, sized from their files now. */
  const withImages = (views: MessageView[]) => {
    for (const view of views) {
      const images = [...new Set(imagePathsIn(view.text))].flatMap((src) => {
        const size = imageSizeAt(src)
        return size ? [{ src, ...size }] : []
      })
      if (images.length) view.images = images
    }
    return views
  }

  /** The documents a message's words name by path, each with its word, as a reader links them: `MessageView.documents`. */
  const documentsIn = (m: Pick<Message, 'text' | 'by'>, read: ReturnType<typeof documents>): (DocumentInfo & { word: string })[] =>
    [...new Set(pathsIn(m.text))].flatMap((word) => {
      const cwd = word.startsWith('.') ? deps.session(m.by)?.header.cwd : undefined
      const info = read(pathInMessage(word, cwd))
      // An implicit hidden folder can also be prose such as .js/.ts.
      if (!info || (/^\.[\w-]/.test(word) && info.location.t === 'gone' && !info.count)) return []
      return [{ word, ...info }]
    })

  const pageViews = (state: State, ns: number[]) => {
    const read = documents(state)
    const views = viewsOf(state, ns)
    for (const view of views) {
      const found = documentsIn(view, read)
      if (found.length) view.documents = found
    }
    return withImages(views)
  }

  /** What the messages of `state` point at is read against, each lookup made once per read. */
  const pointerReads = (state: State): PointerReads => {
    const read = documents(state)
    return {
      isMessage: (n) => state.msgs.has(n),
      channel: (name) => channelNamed(state, name),
      documents: (m) => documentsIn(m, read).map(({ word, home }) => ({ word, home })),
      claims: deps.claims(),
      floorOf: (session) => cardOf(session)?.project,
      party: partyOf,
    }
  }

  /**
   * What points at `asked`, newest first: the threads homed on it by their roots, and the messages a scan of the log's
   * lines leaves (`needlesOf`) or a current label names, each read whole for the ways it points there.
   */
  const refsAt = (state: State, asked: Asked, bytes: MonthBytes, reads: PointerReads) => {
    const read = messagesIn(bytes, state)
    const channelName = (home: string) => {
      const place = placeOf(home)
      return place.t === 'channel' ? state.channels.get(place.channel)?.name : undefined
    }
    const candidates = messagesHolding(bytes, state, needlesOf(asked, channelName, reads.claims))
    for (const [n, words] of state.labels) for (const label of words.values()) if (label.ref) candidates.add(n)
    const rows = new Map<number, RefWay[]>()
    for (const root of state.homes.get(asked.key) ?? []) rows.set(root, [{ how: 'home', key: asked.key }])
    for (const n of candidates) {
      const ways = waysAt(pointersOf(read(n), state.labels.get(n), reads), asked.key, reads.floorOf)
      if (ways.length) rows.set(n, [...(rows.get(n) ?? []), ...ways])
    }
    return [...rows].sort((a, b) => b[0] - a[0])
  }

  /** A message pointing at a key, as `messaging/refs` gives it: with every key it points at. */
  const refRow = (state: State, n: number, ways: RefWay[], read: (n: number) => Message, reads: PointerReads): RefRow => {
    const { root, home, w, at } = state.msgs.get(n)!
    const m = read(n)
    const keys = [...new Set(pointersOf(m, state.labels.get(n), reads).map((p) => p.key))]
    return { m: n, root, home, author: partyOf(w), at: new Date(at).toISOString(), ways, snippet: m.text.split('\n').find((l) => l.trim())?.trim().slice(0, 160) ?? '', keys }
  }

  const reachOf = (state: State, m: number) => {
    const { reached, pending: still } = reach(state, m)
    const pendingOf = (w: string) => {
      const held = heldOf(m, workers().byWorker.get(w), deps.session)
      return { ...partyOf(w), ...(held && { held }) }
    }
    return { reached: reached.map(partyOf), pending: still.map(pendingOf) }
  }

  const reads = {
    'messaging/refs': ({ keys, limit }: { keys: string; limit: number }) => {
      const open = writer()
      if (isError(open)) return open
      const state = open.state()
      const reads = pointerReads(state)
      const docs = documents(state)
      const pathHome = (file: string) => docs(file)?.home ?? (path.isAbsolute(file) ? `path:${file}` : undefined)
      const asked: Asked[] = []
      for (const word of [...new Set(keys.split('\n').filter(Boolean))]) {
        const read = askedOf(word, { channel: reads.channel, claims: reads.claims, pathHome })
        if ('error' in read) return apiError('invalid', read.error)
        asked.push(read)
      }
      const bytes = monthBytes(dir)
      const read = messagesIn(bytes, state)
      const subjects = subjectReads(state)
      const refs = asked.map((a) => {
        const rows = refsAt(state, a, bytes, reads)
        const subject = a.read && subjectsNamed([a.key], [], subjects)[0]
        return { key: a.key, ...(subject && { subject }), total: rows.length, rows: rows.slice(0, limit).map(([n, ways]) => refRow(state, n, ways, read, reads)) }
      })
      return { refs, names: namesOf(state, refs.flatMap((r) => r.rows.map((row) => row.home))) }
    },
    'messaging/reach': async ({ home, to, mentions: words }: { home: string; to?: string; mentions?: string }, caller: Caller) => {
      const actor = await actorOf(caller)
      if (isError(actor)) return actor
      const open = writer()
      if (isError(open)) return open
      const state = open.state()
      const bare = bareWorkerHome(home)
      if (bare) return bare
      const at = targetNamed(state, home)
      if (isError(at)) return at
      const resolved = resolveAddresses(actor.w, to?.split(','), [...new Set(words?.split(','))])
      if (isError(resolved)) return resolved
      const draft = { ...actor, text: '', ...(resolved.to && { to: resolved.to }) }
      const place = placeOf(at)
      const message: Message = {
        ...(place.t === 'thread' ? { t: 'reply' as const, re: place.root, ...draft } : postAt(home, at, draft)),
        n: state.last + 1, at: new Date().toISOString(),
      }
      const refusal = check(state, message, world)
      if (refusal) return refusalOf(refusal)
      const reached = [...recipientsOf(state, message)].map(([w, reasons]) => ({ ...partyOf(w), reasons }))
      const mentions = resolved.mentions.map(({ word, w }) => ({ word, worker: partyOf(w) }))
      const suggestions = resolved.unknown.length ? suggestionNames(workers().cards) : []
      const unknown = resolved.unknown.map(({ word, error }) => {
        const closest = error.code === 'not_found' ? nearest(word, suggestions) : undefined
        return { word, message: error.message, ...(closest && { closest }) }
      })
      return { reached, mentions, unknown, names: namesOf(state, reached.flatMap((p) => followedIn(p.reasons))) }
    },
    'messaging/pending': async ({ worker }: { worker?: string }, caller: Caller) => {
      const r = await readingFor(caller, worker)
      if (isError(r)) return r
      const items = pending(r.state, r.w)
      const views = withImages(viewsOf(r.state, items.map((i) => i.m)))
      return { worker: partyOf(r.w), messages: views.map((v, i) => ({ ...v, reasons: items[i].reasons })), names: namesOf(r.state, [...views.map((v) => v.home), ...items.flatMap((i) => followedIn(i.reasons))]) }
    },
    'messaging/activity': async (q: { worker?: string; with?: string; thread?: string; since?: number; until?: number; before?: number; after?: number; limit: number }, caller: Caller) => {
      const writerNow = writer()
      if (isError(writerNow)) return writerNow
      const state = writerNow.state()
      let ids: number[]
      if (q.thread !== undefined) {
        if (q.worker || q.with) return apiError('invalid', 'Choose a thread alone or a worker.')
        const msg = state.msgs.get(Number(q.thread.replace(/^m/, '')))
        if (!msg) return apiError('not_found', 'Choose an existing message number.')
        ids = state.threads.get(msg.root)!
      } else {
        const r = await readingFor(caller, q.worker)
        if (isError(r)) return r
        if (q.with) {
          const peer = workerNamed(q.with)
          if (isError(peer)) return peer
          if (peer === r.w) return apiError('invalid', 'Choose two different participants.')
          ids = pairOf(state, r.w, peer, { after: 0, limit: Infinity })
        } else {
          ids = state.involved.get(r.w) ?? []
        }
      }
      const within = ids.filter((n) => {
        const { at } = state.msgs.get(n)!
        return (q.since === undefined || at >= q.since) && (q.until === undefined || at < q.until)
      })
      const messages = pageViews(state, paged(within, pageOf(q))).map((m) => ({
        ...m, reached: [...state.msgs.get(m.n)!.reach].map(([w, reasons]) => {
          const at = clearedAt(state, m.n, w)
          return { ...partyOf(w), reasons, ...(at !== undefined && { clearedAt: at }) }
        }), threadSize: state.threads.get(m.root)!.length,
      }))
      return { messages, names: namesOf(state, messages.map((m) => m.home)) }
    },
    'messaging/sent': async ({ worker, ...page }: { worker?: string; before?: number; after?: number; limit: number }, caller: Caller) => {
      const r = await readingFor(caller, worker)
      if (isError(r)) return r
      const views = viewsOf(r.state, sent(r.state, r.w, pageOf(page)))
      return { worker: partyOf(r.w), messages: views.map((v) => ({ ...v, reach: reachOf(r.state, v.n) })), names: namesOf(r.state, views.map((v) => v.home)) }
    },
    'messaging/participants': ({ name }: { name: string }) => {
      const w = writer()
      if (isError(w)) return w
      return documentParticipants(name, w.state(), checkouts(), workers().byWorker, deps.session, partyOf)
        ?? apiError('invalid', 'Name a document by absolute path, doc: or path: home, or doc-copy: key.')
    },
    'messaging/documents': ({ names }: { names: string }) => {
      const w = writer()
      if (isError(w)) return w
      const read = documents(w.state())
      return { documents: Object.fromEntries([...new Set(names.split('\n'))].flatMap((name) => {
        const info = read(name)
        return info ? [[name, info]] : []
      })) }
    },
    'messaging/subjects': ({ keys, links }: { keys?: string; links?: string }) => {
      const w = writer()
      if (isError(w)) return w
      const lines = (text: string | undefined) => (text ? text.split('\n').filter(Boolean) : [])
      return { subjects: subjectsNamed(lines(keys), lines(links), subjectReads(w.state())) }
    },
    'messaging/locations': ({ ids }: { ids: string }) => {
      const w = writer()
      if (isError(w)) return w
      const { msgs } = w.state()
      const locations = ids.split(',').map(Number).flatMap((n) => {
        const msg = msgs.get(n)
        if (!msg) return []
        const root = msgs.get(msg.root)!
        const place = placeOf(root.home)
        const peers = place.t === 'inbox' ? peersOf(root, place.owner) : []
        return [{ n, root: msg.root, home: root.home, author: root.w, peers }]
      })
      return { locations }
    },
    'messaging/threads': (query: { q?: string; with?: string; home?: string; limit: number }) => {
      const w = writer()
      if (isError(w)) return w
      const state = w.state()
      const home = query.home && homeNamed(state, query.home)
      if (isError(home)) return home
      const participant = query.with && workerNamed(query.with)
      if (isError(participant)) return participant
      const q = query.q?.trim().toLowerCase() ?? ''
      const candidates = recentThreads(state, home, q)
      const read = messageReader(dir, state)
      const threads = []
      let total = 0
      for (const candidate of candidates) {
        const { root, home, ns, at } = candidate
        const messages = ns.map(read)
        if (q && !candidate.numbered && !messages.some((m) => m.text.toLowerCase().includes(q))) continue
        const participants = new Set<string>()
        for (const m of messages) {
          participants.add(m.w)
          for (const to of m.to ?? []) participants.add(to)
        }
        const place = placeOf(home)
        if (place.t === 'inbox') participants.add(place.owner)
        if (participant && !participants.has(participant)) continue
        total++
        if (threads.length < query.limit) {
          const firstLine = messages[0].text.split(/\r?\n/, 1)[0]
          threads.push({ root, home, firstLine, participants: [...participants].map(partyOf), size: ns.length, lastAt: new Date(at).toISOString() })
        }
        if (!q && !participant && threads.length === query.limit) {
          total = candidates.length
          break
        }
      }
      return { threads, total, names: namesOf(state, threads.map((t) => t.home)) }
    },
    'messaging/thread/<m>': async (m: string, page: { before?: number; after?: number; limit: number }, caller: Caller) => {
      const w = writer()
      if (isError(w)) return w
      const state = w.state()
      const n = Number(m.replace(/^m/, ''))
      const msg = state.msgs.get(n)
      if (!msg) return apiError('not_found', `${messageLabel(n)} is no message: \`tower m pending\` or \`tower m read #<channel>\` show message numbers`)
      const place = placeOf(msg.home)
      const peers = place.t === 'inbox' ? peersOf(state.msgs.get(msg.root)!, place.owner) : []
      const reader = caller.t === 'user' ? USER : caller.t === 'worker' && caller.id ? workerOf(caller.id) : undefined
      const rank = (w: string) => w === reader ? 0 : w === USER ? 1 : 2
      const direct = place.t === 'inbox' && peers.length === 1
        ? [partyOf(place.owner), partyOf(peers[0]!)].sort((a, b) => rank(a.w) - rank(b.w) || a.name.localeCompare(b.name))
          .map(({ w, name }) => w === reader ? 'you' : name).join(' and ')
        : undefined
      return { direct, m: n, root: msg.root, home: msg.home, reach: reachOf(state, n), messages: pageViews(state, thread(state, msg.root, pageOf(page))), names: namesOf(state, [msg.home]) }
    },
    'messaging/history': async ({ home, ...page }: { home: string; before?: number; after?: number; limit: number }, caller: Caller) => {
      if (home.startsWith('@')) {
        const r = await readingFor(caller, undefined)
        if (isError(r)) return r
        const other = workerNamed(home)
        if (isError(other)) return other
        if (other !== r.w) {
          const views = pageViews(r.state, pairOf(r.state, r.w, other, pageOf(page)))
          return { home, with: partyOf(other), messages: views, names: namesOf(r.state, views.map((v) => v.home)) }
        }
        const own = inboxHome(r.w)
        return { home: own, messages: pageViews(r.state, history(r.state, own, pageOf(page))), names: namesOf(r.state, [own]) }
      }
      const w = writer()
      if (isError(w)) return w
      const state = w.state()
      const at = homeNamed(state, home)
      if (isError(at)) return at
      return { home: at, messages: pageViews(state, history(state, at, pageOf(page))), names: namesOf(state, [at]) }
    },
    'messaging/facts': ({ after, limit, home }: { after: number; limit: number; home?: string }) => {
      const w = writer()
      if (isError(w)) return w
      const state = w.state()
      const facts = factsAfter(dir, state, after, limit)
      const through = facts.at(-1)?.n ?? after
      const lines = facts.map((f) => enriched(state, f))
      return { facts: home === undefined ? lines : lines.filter((f) => atHome(f, home)), through, last: state.last }
    },
    'messaging/cooldown': async (caller: Caller) => {
      if (caller.t !== 'worker') return apiError('refused', 'Call as a worker to read its mail cooldown')
      const r = await readingFor(caller, undefined)
      return isError(r) ? r : cooldownOf(r.state, r.w, deps.readConfig().messaging)
    },
    'messaging/follows': async ({ worker }: { worker?: string }, caller: Caller) => {
      const r = await readingFor(caller, worker)
      if (isError(r)) return r
      const follows = followsOf(r.state, r.w)
      return { worker: partyOf(r.w), follows, names: namesOf(r.state, follows.map((f) => f.on)) }
    },
    'messaging/followers': ({ on }: { on: string }) => {
      const w = writer()
      if (isError(w)) return w
      const state = w.state()
      const at = targetNamed(state, on)
      if (isError(at)) return at
      return { on: at, followers: followers(state, at).map(partyOf), names: namesOf(state, [at]) }
    },
    'messaging/channels': () => {
      const w = writer()
      return isError(w) ? w : { channels: channelsOf(w.state()).map((c) => ({ ...c, home: channelHome(c.n) })) }
    },
    'messaging/notice': (caller: Caller) => {
      if (caller.t !== 'worker' || !caller.id) return apiError('refused', 'A notice is for a worker\'s session: call as one, with its `tower-session` header')
      const s = deps.session(caller.id)
      if (!s) return apiError('not_found', `No session "${caller.id}"`)
      const held = state()
      if (!held) return {}
      const card = liveCards().find((c) => c.id === caller.id)
      const x = card && wakeableOf(card, deps.session)
      const notice = x && noticeOf(x, s.facts.outstanding, lastPending(held, x.w))
      return notice ? { notice } : {}
    },
  }

  /**
   * The live view: `send` gets the log's last `n` now, then each fact as it is written, a message or reaction with its
   * thread's root and home. What lies between a reader's cursor and that `n` is the facts read's to give.
   */
  const live = (send: (msg: MessagingMsg) => void): Answer<() => void> => {
    const w = writer()
    if (isError(w)) return w
    send({ t: 'messaging', last: w.state().last })
    return w.onWrite((fact, state) => send({ t: 'fact', fact: enriched(state, fact) }))
  }

  /** The folded state while the log is open. */
  const state = (): State | undefined => (opened.t === 'open' ? opened.writer.state() : undefined)

  /** The messages pending for the user, oldest first, each read from the log once per state it holds. */
  let userMailHeld: { state: State; mail: PendingMail[] } | undefined
  const userMail = (): PendingMail[] => {
    const now = state()
    if (!now) return []
    if (userMailHeld?.state !== now) {
      const read = messageReader(dir, now)
      const mail = pending(now, USER)
        .map(({ m }) => m)
        .sort((a, b) => a - b)
        .map((m): PendingMail => {
          const fact = read(m)
          const msg = now.msgs.get(m)!
          return { m, at: Date.parse(fact.at), w: msg.w, text: fact.text.split('\n', 1)[0].slice(0, MAIL_PREVIEW), home: msg.home }
        })
      userMailHeld = { state: now, mail }
    }
    return userMailHeld.mail
  }

  /** Each worker's pending messages counted by home, by worker key, counted once per state the log holds. */
  let pendingHeld: { state: State; counts: Map<string, Record<string, number>> } | undefined
  const pendingCounts = (): Map<string, Record<string, number>> => {
    const now = state()
    if (!now) return new Map()
    if (pendingHeld?.state !== now) pendingHeld = { state: now, counts: countsByHome(now) }
    return pendingHeld.counts
  }

  /** Calls `listener` once the log opens and after each fact its writer writes, by any path, until the returned function is called. */
  const onChange = (listener: () => void) => {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  }

  const documentFile = (home: string, checkout: string | undefined) => documentCopy({ home, checkout }, checkouts(), documentHolders(workers().cards))?.file
  /** Message `n` as a read of messages gives it, or why it can't be read. */
  const messageView = (n: number): MessageView | ApiError => {
    const w = writer()
    if (isError(w)) return w
    const state = w.state()
    return state.msgs.has(n) ? viewsOf(state, [n])[0]! : apiError('not_found', `${messageLabel(n)} is no message: \`tower m pending\` or \`tower m read #<channel>\` show message numbers`)
  }

  return { open, close, verbs, reads, live, state, userMail, pendingCounts, onChange, documentFile, messageView }
}
