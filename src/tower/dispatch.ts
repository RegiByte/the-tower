/**
 * The verbs: every command's handler, each composed over the config, the live system and the board, and the state
 * verbs keep while they run (hires and resumes taken in turn, workers departing). `mux/*` belong to the HTTP server.
 * Every verb is called through `call`, the one dispatch, by its qualified name (`tower/spawn`, `chime/ring`), with its
 * caller: the core's here, an extension's through `calls.ts`. A composite that does what another verb does calls it
 * through `call` too, with its own verb in the caller's `within`, so whatever guards a verb sees every act of it.
 */
import { existsSync, realpathSync } from 'node:fs'
import path from 'node:path'
import { defineResource, type StartedResource } from 'braided'
import { placedOn, type Card } from '../bridge/board.ts'
import { KILLED_BY, leavesNow, LET_GO, REPORTS_TO } from '../bridge/facts.ts'
import { towerFact } from '../bridge/events.ts'
import type { Resource } from '../bridge/resources.ts'
import { editConfig, keyName, type ConfigEdit } from '../config-edit.ts'
import { logged } from '../logged.ts'
import { hostRequest, jobsRequest, reap, termsRequest } from '../machine.ts'
import { apiError, isApiError, refusal, ROUTES, VERBS, type ApiError, type Replies, type Route, type RouteInput } from '../shared/api.ts'
import { attentionKeys } from '../shared/waits.ts'
import { callOf, can } from '../shared/offered.ts'
import { crewOf, findCard, workerKeyOf, workerNamed } from '../shared/crews.ts'
import { snoozeStands } from '../bridge/marks.ts'
import { FACT_DOOR, nestedIn, qualifiedOf, tooDeep, type Caller } from '../shared/extensions.ts'
import { worktreesConfig, type Config, type Project } from '../shared/model.ts'
import { HOST_PROTOCOL, type FromHost, type ToHost } from '../shared/protocol.ts'
import { SHELL_SIZE, type FromTerms, type ToTerms } from '../shared/terms.ts'
import type { FromJobs, ToJobs } from '../shared/jobs.ts'
import { deleteBranch, discard, discardable, pruneWorktree, recutBranch, recutWorktree, removeWorktree, WorktreeError } from '../worktrees.ts'
import { errorOf, OK, type Answer } from './answers.ts'
import { tidyHandler } from './tidy.ts'
import { fileHandlers } from './files.ts'
import { spawnHandlers } from './spawning.ts'
import { keyHandlers } from './keys.ts'
import { promptHandlers } from './prompting.ts'
import { extensionCalls, type SessionAt } from './calls.ts'
import { chainCalls, hookDeadline } from './chains.ts'
import type { ExtensionsResource } from './extensions.ts'
import { PUBLISH_DEBOUNCE_MS, type PublisherResource } from './publisher.ts'
import type { ScreensResource } from './screens.ts'
import type { ConfigResource, MessagingResource, SystemResource } from './spine.ts'

export { launchWithDefaults, spawnLaunchOf } from './spawning.ts'

/** How long a spawn waits for the host to write its session's header; the host opens the log as it answers. */
const TRACK_TIMEOUT_MS = 5000

/** How long a call from a user or a worker waits for the extensions' restarts under way before it is answered as things stand. */
const SETTLED_WAIT_MS = 15_000

/** The verbs a dispatch handles: all but the mux's, which hold HTTP connections. */
export type Verb = Exclude<Route, 'mux/watch' | 'mux/unwatch'>

export type Handlers = { [R in Verb]: (input: RouteInput[R], caller: Caller) => Answer | Promise<Answer> }

type Deps = {
  'core:config': ConfigResource
  'core:system': SystemResource
  'core:publisher': PublisherResource
  'core:extensions': ExtensionsResource
  'core:screens': ScreensResource
  'core:messaging': MessagingResource
}

type Act = () => Answer | Promise<Answer>

export type SessionInput = {
  system: Pick<SystemResource, 'session' | 'until'>
  screens: Pick<ScreensResource, 'grid'>
  host: (msg: ToHost) => Promise<Answer>
  hostRefused: (doing: string) => ApiError | undefined
  actedBy: (id: string, act: string, by: string) => Promise<Answer>
  withSession: (id: string, act: Act) => ReturnType<Act>
  fromWorker: (by: string | undefined, act: Act) => ReturnType<Act>
  nameOf: (id: string) => string
  TRACK_TIMEOUT_MS: number
}

const isVerb = (name: string): name is Verb => Object.hasOwn(VERBS, name)

export const dispatch = defineResource({
  dependencies: ['core:config', 'core:system', 'core:publisher', 'core:extensions', 'core:screens', 'core:messaging'],
  start: ({ 'core:config': { paths, read: readConfig }, 'core:system': system, 'core:publisher': { board: boardOf, everyCard, cardsAt, viewerActive, viewerSelected, dismiss, seenOf, see, snooze, snoozeOf, wake }, 'core:extensions': holder, 'core:screens': screens, 'core:messaging': messaging }: Deps) => {

    /** The branches a verb kept, each with why, when it kept any. */
    const keptOf = (kept: string[]) => (kept.length ? { kept } : {})

    /** A daemon that answers no refuses, or says what it doesn't know; one that doesn't answer is unavailable. */
    async function daemon(ask: () => Promise<FromHost | FromTerms | Exclude<FromJobs, { t: 'error' }>>): Promise<Answer> {
      try {
        const reply = await ask()
        return reply.t === 'error' ? apiError('code' in reply && reply.code ? reply.code : 'refused', reply.message) : reply
      } catch (err) {
        return apiError('unavailable', (err as Error).message)
      }
    }

    /** A spawn answers once the system tracks its session, so whoever it answers reads the session by its id. */
    async function host(msg: ToHost): Promise<Answer> {
      const answer = await daemon(() => hostRequest(paths, msg))
      void system.refreshLive()
      if (msg.t === 'spawn' && answer.t === 'spawned') await system.tracked(msg.id, TRACK_TIMEOUT_MS)
      return answer
    }

    async function terms(msg: ToTerms): Promise<Answer> {
      const answer = await daemon(() => termsRequest(paths, msg))
      void system.refreshShells()
      return answer
    }

    /** The jobs daemon's `ended` (a cancel or resize of a job that ended) is the API's `refused`. A job answers once the system holds it. */
    async function jobs(msg: ToJobs): Promise<Answer> {
      const answer = await daemon(async () => {
        const reply = await jobsRequest(paths, msg)
        return reply.t === 'error' ? { t: 'error', message: reply.message, ...(reply.code === 'not_found' && { code: reply.code }) } : reply
      })
      await system.refreshJobs()
      return answer
    }

    /** Who owns what a caller starts: a worker's session or an extension's capability by its id, else what it is (`user`). */
    const ownerOf = (caller: Caller): string => caller.id ?? caller.t

    const withSession = (id: string, act: () => Answer | Promise<Answer>) =>
      system.session(id) ? act() : apiError('not_found', `No session "${id}"`)

    /**
     * Why the running host, older than `HOST_PROTOCOL`, can't start a session or log a fact, so a verb that needs either
     * refuses before it does anything.
     */
    const hostRefused = (doing: string): ApiError | undefined => {
      const live = system.live()
      if (!live || live.protocol >= HOST_PROTOCOL) return undefined
      return apiError('unavailable', `The running host is too old to ${doing} (protocol ${live.protocol}, this tower needs ${HOST_PROTOCOL}): restart it with tower down host, then tower up (its running sessions stop, each resumable)`)
    }

    /** Only a card that offers `let-go` is let go: stranded, on duty, its latest conversation not yet resumed. */
    const letGo = (id: string) =>
      withSession(id, () => {
        const refused = hostRefused('let a worker go')
        if (refused) return refused
        return boardOf().floors.some((f) => f.cards.some((c) => c.id === id && can(c, 'let-go')))
          ? host({ t: 'fact', id, fact: towerFact(LET_GO) })
          : apiError('refused', `Session "${id}" is not stranded on duty: only a stranded worker (stopped, killed or lost), waiting to be resumed, is let go`)
      })

    /** A fact a running worker logs about its own session, as `tower.<name>`: what it put in front of the user, kept, or that it leaves. */
    const logFact = (fact: RouteInput['fact'], caller: Caller) => {
      const id = caller.t === 'worker' ? caller.id : undefined
      if (!id || system.live()?.ids.has(id) === false) return apiError('refused', 'A fact is about the caller\'s own session: only a running worker logs one')
      return hostRefused('log a fact') ?? host({ t: 'fact', id, fact: towerFact(`tower.${fact.name}`, 'value' in fact ? fact.value : {}) })
    }

    /**
     * A file or page put beside the running session `id` by another party, logged on it as its own `tower show` is, with
     * `placedBy`: the worker `by`, or the user when left out. A worker placing on its own session shows it as its own.
     */
    const showBeside = ({ id, kind, target, title, by }: RouteInput['show']) =>
      withSession(id, () =>
        fromWorker(by, () => {
          if (system.live()?.ids.has(id) === false) return apiError('refused', `${nameOf(id)} is not running: only a running session is shown beside`)
          if (kind === 'file' && (!path.isAbsolute(target) || !existsSync(target))) return apiError('invalid', `No file at ${target}: give the absolute path of a file that is there`)
          if (kind === 'url' && !/^https?:\/\//.test(target)) return apiError('invalid', `"${target}" is no http(s) URL`)
          const placed = by === id ? {} : { placedBy: by ? { session: by } : {} }
          return hostRefused('log a fact') ?? host({ t: 'fact', id, fact: towerFact('tower.show', { kind, target: kind === 'file' ? realpathSync(target) : target, ...(title && { title }), ...placed }) })
        }),
      )

    /** A worker's act on a session is named in the session's log before it lands: the user's acts are the rest. */
    const actedBy = (id: string, act: string, by: string) => host({ t: 'fact', id, fact: towerFact(act, { by }) })

    const fromWorker = (by: string | undefined, act: () => Answer | Promise<Answer>) =>
      by === undefined || system.session(by) ? act() : apiError('not_found', `No session "${by}"`)

    /** A worker by its callsign in what the tower says about it. */
    const nameOf = (id: string) => everyCard(Date.now()).find((c) => c.id === id)?.callsign ?? `Session "${id}"`

    const input = { system, screens, host, hostRefused, actedBy, withSession, fromWorker, nameOf, TRACK_TIMEOUT_MS }
    const { submit, submitAtPrompt, submitAfterClear, submitFollowUp, interrupt } = promptHandlers({ ...input, paths, daemon })
    const { keys, answerAsk, trust } = keyHandlers(input)

    /**
     * A running session's kill is logged first (`tower.kill`, naming `by` when given), so its end reads as the tower's
     * whatever exit code the runtime gives a signal; the host refuses the rest. A host older than the tower's protocol
     * takes no fact: a worker's kill, whose point is naming it, is refused, and the user's is killed unlogged, its end
     * read from the exit code as such a host's always were.
     */
    const kill = (id: string, by: string | undefined) =>
      withSession(id, () =>
        fromWorker(by, async () => {
          const tooOld = hostRefused('name the worker that kills a session')
          if (tooOld && by) return tooOld
          const logged = system.live()?.ids.has(id) && !tooOld ? await host({ t: 'fact', id, fact: towerFact(KILLED_BY, by ? { by } : {}) }) : OK
          return logged.t === 'error' ? logged : host({ t: 'kill', id })
        }),
      )

    /**
     * A running worker moved into another's crew: a new crew edge in its log, keeping the capability its last one named
     * (`tower` for a worker none placed), refused when the lead is the worker or anyone under it.
     */
    const moveToCrew = (id: string, to: string, stays: true | undefined, by: string | undefined) =>
      withSession(id, () =>
        fromWorker(by, () => {
          const refused = hostRefused('move a worker to a crew')
          if (refused) return refused
          if (!system.live()?.ids.has(id)) return apiError('refused', `${nameOf(id)} isn't running: only a running worker moves to a crew`)
          const cards = everyCard(Date.now())
          const worker = cards.find((c) => c.id === id)
          const lead = cards.find((c) => c.id === to)
          if (!worker || !lead) return apiError('not_found', `No worker on the board has session "${worker ? to : id}"`)
          if (lead.id === worker.id || crewOf(cards, worker).some((c) => c.id === lead.id)) return apiError('refused', `${lead.callsign} is ${worker.callsign} or under it: a crew is a tree, so move ${worker.callsign} under someone outside its own crew`)
          const edge = { callsign: lead.callsign, session: lead.id, by: worker.crew?.by ?? 'tower', ...(stays && { stays }), ...(by !== undefined && { movedBy: by }) }
          return host({ t: 'fact', id, fact: towerFact(REPORTS_TO, edge) })
        }),
      )

    /** The workers being sent home because they asked to, by session id: each is sent once while it is leaving. */
    const departing = new Set<string>()

    /**
     * A leaving worker whose turn has completed goes home through its card's `send-home`, each kill named as its own
     * act: everyone under it that runs, then itself.
     */
    const sendLeaversHome = () => {
      const live = system.live()?.ids
      if (!departing.size && !system.sessions().some((s) => live?.has(s.header.id) && leavesNow(s.facts))) return
      const cards = everyCard(Date.now())
      for (const id of departing) if (!cards.some((c) => c.id === id && c.leaving)) departing.delete(id)
      for (const c of cards.filter((c) => c.leaving && !departing.has(c.id) && leavesNow(system.session(c.id)!.facts))) {
        departing.add(c.id)
        const calls = callOf(c, 'send-home')
        if (!calls) {
          console.error(`${c.callsign} asked to go home, and its card offers no send-home`)
          continue
        }
        void (async () => {
          for (const [verb, body] of calls) {
            const answer = await call(`tower/${verb}`, { ...body, by: c.id }, { t: 'worker', id: c.id, via: 'loop', within: [] })
            if (answer.t === 'error') console.error(`${c.callsign} asked to go home, and ${verb} of ${body.id} failed: ${(answer as ApiError).message}`)
          }
        })()
      }
    }

    const withProject = (projectId: string, act: (project: Project, config: Config) => Answer | Promise<Answer>) => {
      const config = readConfig()
      const project = config.projects[projectId]
      return project ? act(project, config) : apiError('not_found', `No project "${projectId}"`)
    }

    /** A git refusal answers as its API error; the board reads git again after anything that may have changed it. */
    async function worktreeVerb<A extends Answer>(act: () => Promise<A>): Promise<A | ApiError> {
      try {
        return await act()
      } catch (err) {
        if (err instanceof WorktreeError) return apiError(err.code, err.message)
        throw err
      } finally {
        void system.refreshRepos()
      }
    }

    const chains = chainCalls(holder, readConfig, hookDeadline)
    const spawning = spawnHandlers({
      paths, readConfig, system, holder, chains, boardOf, everyCard, host, hostRefused, withSession, fromWorker, withProject, worktreeVerb, TRACK_TIMEOUT_MS,
    })
    const { occupants, launchText } = spawning

    const onWorktrees = (projectId: string, act: (project: Project, config: Config) => Promise<Answer>) =>
      withProject(projectId, (project, config) => worktreeVerb(() => act(project, config)))

    /** Ends what the session left running and `picks`, read from the machine as it is now. */
    const reapIn = (id: string, picks: (r: Resource) => boolean, nothing: string) =>
      withSession(id, async () => {
        const release = await system.observe()
        try {
          const doomed = system.running().filter((r) => r.session === id && picks(r))
          if (!doomed.length) return apiError('refused', nothing)
          reap(doomed)
          void system.refreshRunning()
          return OK
        } finally {
          release()
        }
      })

    const reapSession = (id: string) => reapIn(id, () => true, `Session "${id}" left nothing running`)

    const reapProcess = (id: string, pid: number) => reapIn(id, (r) => r.pid === pid, `Session "${id}" left no process ${pid} running`)

    /** One edit of the config file, then the config taken again at once: a link's target folder raises no watch event. */
    const configEdited = (edit: ConfigEdit) => {
      const done = editConfig(paths.config, edit)
      if (isApiError(done)) return done
      if (done !== 'unchanged') system.refreshConfig()
      return { t: done, key: keyName(edit.key) }
    }

    /**
     * A worktree whose work never landed, thrown away as the board showed it, in order: its tips read, the floor's recovery
     * record made by the answers to `tower/discard.record`, then each repo's worktree removed with force and its branch
     * deleted, then `tower/discard.done` raised. No answer to the record, or a failed one, stops it before anything is
     * removed; a failed answer to the done is reported.
     */
    const discardWorktree = ({ project, name, author, held }: RouteInput['worktree/discard'], caller: Caller) =>
      onWorktrees(project, async (p) => {
        const tips = await discardable(p, project, name, occupants(), held)
        const within = nestedIn(caller, 'tower/worktree/discard')
        const answers = await chains.raise('tower/discard.record', { project, name, author, tips }, within)
        if (!answers.length) return apiError('refused', `Nothing on "${project}" records what a discard throws away (tower/discard.record has no answer there), so "${name}" was kept`)
        const failed = answers.find((a) => !a.ok)
        if (failed && !failed.ok) return apiError('refused', `${failed.cap} couldn't record the discard of "${name}", so nothing was removed: ${failed.message}`)
        const kept = await discard(name, tips)
        type Recorded = NonNullable<Replies['worktree/discard']['x']>[string]
        const x = Object.fromEntries(answers.flatMap((a) => (a.ok ? [[a.cap, a.answer as Recorded]] : [])))
        const doneAnswers = await chains.raise('tower/discard.done', { project, name, author, tips, kept }, within)
        const done = Object.fromEntries(doneAnswers.map((a) => [a.cap, a.ok ? (a.answer as Recorded) : { code: a.code, message: a.message }]))
        return { t: 'discarded', tips: tips.map(({ dir, branch, tip }) => ({ dir, branch, tip })), ...keptOf(kept), x, ...(doneAnswers.length && { done }) }
      })

    /** The latest card of the worker that ran as `session`, the one no session carries on. */
    const latestCard = (session: string): Card | undefined => {
      const reads = cardsAt(Date.now())
      const latest = (c: Card | undefined): Card | undefined => (c?.continuedBy ? latest(reads.card(c.continuedBy.id)) : c)
      return latest(reads.card(session))
    }

    const HANDLERS: Handlers = {
      ...messaging.verbs,
      ...spawning.verbs,
      keys: ({ id, data, by }) => keys(id, data, by),
      submit: ({ id, text, by }) => submit(id, text, by),
      'submit/at-prompt': ({ id, text, by }) => submitAtPrompt(id, text, by),
      'submit/follow-up': ({ id, text, by }) => submitFollowUp(id, text, by),
      'submit/after-clear': ({ id, text, by }) => submitAfterClear(id, text, by),
      interrupt: ({ id, by }) => interrupt(id, by),
      'ask/answer': ({ id, call, answer, by }) => answerAsk(id, call, answer, by),
      'ask/trust': ({ id, by }) => trust(id, by),
      resize: ({ id, cols, rows }) => withSession(id, () => host({ t: 'resize', id, cols, rows })),
      kill: ({ id, by }) => kill(id, by),
      'crew/move': ({ id, to, stays, by }) => moveToCrew(id, to, stays, by),
      'let-go': ({ id }) => letGo(id),
      'marks/dismiss': ({ keys }) => {
        const board = boardOf()
        const standing = new Set(attentionKeys(board))
        const gone = keys.filter((k) => !standing.has(k))
        if (gone.length) return apiError('not_found', `Nothing waits on the user as ${gone.join(', ')} now: the board's waits, asks and stranded workers give the keys (\`tower x inbox list\`)`)
        dismiss(keys)
        for (const w of board.finished.filter((w) => keys.includes(w.key))) {
          const card = findCard(board, w.id)!
          see(workerKeyOf(card), card.turns)
        }
        return { t: 'ok' as const }
      },
      'marks/seen': ({ session, turns }) => {
        const card = latestCard(session)
        if (!card) return apiError('not_found', `No worker ran as the session ${session}: \`tower agents --all\` lists them`)
        if (turns > card.turns) return apiError('invalid', `${card.callsign} has run ${card.turns} turns, fewer than ${turns}: mark it seen up to the turns the board gave`)
        const key = workerKeyOf(card)
        if (turns > seenOf(key)) see(key, turns)
        return { t: 'ok' as const }
      },
      'marks/snooze': ({ session, until }) => {
        const card = latestCard(session)
        if (!card) return apiError('not_found', `No worker ran as the session ${session}: \`tower agents --all\` lists them`)
        if (until !== undefined && until <= Date.now()) return apiError('invalid', `${card.callsign} would wake at ${new Date(until).toISOString()}, which has passed: snooze it until a time to come`)
        snooze(workerKeyOf(card), until)
        return { t: 'ok' as const }
      },
      'marks/wake': ({ session }) => {
        const card = latestCard(session)
        if (!card) return apiError('not_found', `No worker ran as the session ${session}: \`tower agents --all\` lists them`)
        const standing = snoozeOf(workerKeyOf(card))
        if (!standing || !snoozeStands(standing, Date.now())) return apiError('not_found', `${card.callsign} isn't snoozed: the board's \`snoozed\` lists who is`)
        wake(workerKeyOf(card))
        return { t: 'ok' as const }
      },
      'viewer/active': ({ viewer }) => viewerActive(viewer),
      'viewer/selected': ({ viewer, id }) => viewerSelected(viewer, id),
      fact: logFact,
      show: showBeside,
      'extension/restart': async ({ id }) => {
        const view = await holder.restart(id)
        return view ? { t: 'restarted', state: view.state } : apiError('not_found', `No extension "${id}": \`tower extensions\` lists them`)
      },
      reap: ({ id }) => reapSession(id),
      'reap/process': ({ id, pid }) => reapProcess(id, pid),
      ...fileHandlers({ paths, readConfig, system, holder }),
      'shell/spawn': ({ project, cwd }) => terms({ t: 'spawn', project, cwd, ...SHELL_SIZE }),
      'shell/keys': ({ id, data }) => terms({ t: 'write', id, data }),
      'shell/resize': ({ id, cols, rows }) => terms({ t: 'resize', id, cols, rows }),
      'shell/kill': ({ id }) => terms({ t: 'kill', id }),
      'job/start': ({ argv, cwd, env, label }, caller) => jobs({ t: 'start', argv, cwd, env, label, owner: ownerOf(caller) }),
      'job/cancel': ({ id }, caller) => jobs({ t: 'cancel', id, by: ownerOf(caller) }),
      'config/add': ({ key, value }) => configEdited({ t: 'add', key, value }),
      'config/append': ({ key, value }) => configEdited({ t: 'append', key, value }),
      'config/set': ({ key, value, was }) => configEdited({ t: 'set', key, value, was }),
      'config/remove': ({ key, was }) => configEdited({ t: 'remove', key, was }),
      'worktree/recut': ({ project, name }) =>
        onWorktrees(project, async (p, config) => (await recutWorktree(p, project, worktreesConfig(config, project).links, name, occupants()), OK)),
      'worktree/prune': ({ project, name }) => onWorktrees(project, async (p) => ({ ...OK, ...keptOf(await pruneWorktree(p, project, name, occupants())) })),
      'worktree/remove': ({ project, name }) => onWorktrees(project, async (p) => ({ ...OK, ...keptOf(await removeWorktree(p, project, name, occupants())) })),
      'worktree/discard': discardWorktree,
      'branch/recut': ({ project, name }) =>
        onWorktrees(project, async (p, config) => (await recutBranch(p, project, worktreesConfig(config, project).links, name), OK)),
      'branch/delete': ({ project, name }) => onWorktrees(project, async (p) => ({ ...OK, ...keptOf(await deleteBranch(p, project, name)) })),
      tidy: tidyHandler({ paths, readConfig, system, boardOf, occupants, onWorktrees, call, chains }),
    }

    /** A core verb: its input parsed by its schema, handled with its caller, and its reply checked against its schema. */
    const callCore = async (verb: string, input: unknown, caller: Caller): Promise<Answer> => {
      if (!isVerb(verb)) return apiError('not_found', `No verb "${verb}"`)
      const parsed = ROUTES[verb].input.safeParse(input)
      if (!parsed.success) return apiError('invalid', refusal(ROUTES[verb].input, parsed.error))
      const answer = await (HANDLERS[verb] as (input: unknown, caller: Caller) => Answer | Promise<Answer>)(parsed.data, caller)
      return answer.t === 'error' ? answer : ROUTES[verb].reply.parse(answer)
    }

    /** A door's session by its id, else by its worker's callsign: a worker on duty wins over past ones (`workerNamed`). */
    const sessionAt: SessionAt = (key) => {
      const id = system.session(key) ? key : workerNamed(everyCard(Date.now()).filter((c) => !c.continuedBy), key)?.id
      const session = id === undefined ? undefined : system.session(id)
      return session && { session: id!, project: placedOn(readConfig())(session).header.project }
    }
    const extension = extensionCalls(holder, readConfig, sessionAt)

    /** A verb by its qualified name, through the chain around it: the core's, or a running extension's; a writable fact's door, which no link wraps. */
    const wrapped = async (name: string, q: { cap: string; name: string }, input: unknown, caller: Caller): Promise<Answer> => {
      if (q.cap === 'tower') {
        if (!isVerb(q.name)) return apiError('not_found', `No verb "${q.name}"`)
        return (await chains.wrap(name, ROUTES[q.name], input, caller, (value) => callCore(q.name, value, caller))).reply as Answer
      }
      if (q.name.startsWith(FACT_DOOR)) return (await extension.door(q.cap, q.name.slice(FACT_DOOR.length), input, caller)) as Answer
      const verb = extension.verbOf(q.cap, q.name)
      if ('t' in verb) return verb
      return (await chains.wrap(name, verb, input, caller, (value) => extension.verb(q.cap, q.name, value, caller))).reply as Answer
    }

    /**
     * Resolves once a call from a user or a worker finds the extensions running the config as it is now, `SETTLED_WAIT_MS`
     * at most: a settings write just made restarts its extension first, so the next call reaches the new instance and
     * never one halting under it. A call an extension makes doesn't wait, since the restart may be waiting for that
     * extension's own calls to end.
     */
    const settledFor = async (caller: Caller) => {
      if (caller.within.length || (caller.t !== 'user' && caller.t !== 'worker')) return
      let timer: NodeJS.Timeout | undefined
      await Promise.race([holder.settled(), new Promise((done) => (timer = setTimeout(done, SETTLED_WAIT_MS)))])
      clearTimeout(timer)
    }

    /**
     * The one dispatch: a verb by its qualified name, the core's as `tower/<verb>`, called for `caller` through the chain
     * around it, refused when it would be nested more than `MAX_DEPTH` deep. Every failure answers as an `ApiError`, a
     * throw as `internal`.
     */
    async function call(name: string, input: unknown, caller: Caller): Promise<Answer> {
      const q = qualifiedOf(name)
      if (!q) return apiError('not_found', `No verb "${name}": a verb is named <capability>/<verb>, the core's tower/<verb>`)
      const deep = tooDeep(caller, name)
      if (deep) return apiError('refused', deep)
      if (q.cap !== 'tower') await settledFor(caller)
      try {
        return await wrapped(name, q, input, caller)
      } catch (err) {
        console.error(`${name}:`, err)
        return errorOf(err)
      }
    }

    /** An extension's read by its qualified name, for `caller`, refused as a call is when nested too deep. */
    const read = async (cap: string, name: string, params: Record<string, string>, query: Record<string, string>, caller: Caller): Promise<unknown> => {
      const deep = tooDeep(caller, `${cap}/${name}`)
      if (deep) return apiError('refused', deep)
      await settledFor(caller)
      return extension.read(cap, name, params, query, caller)
    }

    /** The read a request's path below capability `cap` names, found once the extensions run the config as it is now. */
    const readAt = async (cap: string, path: string, caller: Caller) => {
      await settledFor(caller)
      return extension.readAt(cap, path)
    }

    let leaveTimer: NodeJS.Timeout | undefined
    const scheduleLeaves = () => {
      leaveTimer ??= setTimeout(
        logged('workers going home', () => {
          leaveTimer = undefined
          sendLeaversHome()
        }),
        PUBLISH_DEBOUNCE_MS,
      )
    }

    const unsubscribe = system.onChange(scheduleLeaves)
    scheduleLeaves()

    /** No more departures sent: the system's changes no longer heard. */
    const stop = () => {
      unsubscribe()
      clearTimeout(leaveTimer)
    }

    return { call, read, raise: chains.raise, readAt, deprecationOf: extension.deprecationOf, launchText, stop }
  },
  halt: ({ stop }) => stop(),
})
export type DispatchResource = StartedResource<typeof dispatch>