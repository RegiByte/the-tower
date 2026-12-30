import { existsSync } from 'node:fs'
import path from 'node:path'
import { occupantsOf } from '../bridge/board.ts'
import type { Occupant } from '../bridge/worktrees.ts'
import { carriesOn, chainsOf, continues, heldBy, heldCallsigns, lineage, resumeName, runsAs } from '../bridge/chains.ts'
import { HIRED, type Session } from '../bridge/facts.ts'
import { towerFact } from '../bridge/events.ts'
import { hireSettled } from './hires.ts'
import { askedFact, coreFacts, fieldFacts, forkFacts, resumesFact, mergeParts, restrictedFacts, unrestricted, parsedFields, placeable, promptedFacts, startedFromFacts, takenEnv, takenFlags, withFields, LAUNCH_TEXTS, type Contribution, type Merged } from '../bridge/launch.ts'
import { sessionFacts } from '../bridge/stores.ts'
import { queue, serial } from '../queue.ts'
import { thrownWords } from '../shared/thrown.ts'
import { apiError, refusal, type ApiError, type Replies, type SpawnGate } from '../shared/api.ts'
import { callsignRefused, freshId, nameIn, typedCallsign } from '../shared/callsign.ts'
import { hireRefusal, workerNamed } from '../shared/crews.ts'
import { viaAppServer } from '../shared/launch-codex.ts'
import { LAUNCHER } from '../bridge/resources.ts'
import { hostSpawn, newSessionId, restoredPrompt, TOWER_URL, worktreeBrief, type HostStart, type Launch, type LaunchText, type Place, type SpawnLaunch } from '../shared/launch.ts'
import { resumeRequest, skillLinks, skillPrompt, spawnRequest } from '../shared/launches.ts'
import { skillId, type Skill, type SkillCall } from '../shared/skills.ts'
import { codexModelsFact } from '../codex.ts'
import { linkedSkills, skillsIn } from '../skills.ts'
import { opencodeStateDir, sweepOpencodeStates } from '../opencode-state.ts'
import { withoutParentSession } from '../shared/env.ts'
import { nestedIn, type Answered, type Caller, type LaunchRequest, type SessionFact } from '../shared/extensions.ts'
import {
  callsignsOf,
  hiringConfig,
  commandNames,
  configuredUser,
  isRuntime,
  configuredRuntimes,
  outsideProject,
  projectDirs,
  runtimePlugins,
  runtimeOf,
  projectPreferredCommand,
  resolveCommand,
  RUNTIMES,
  sessionCommand,
  sessionDirs,
  towerUrl,
  worktreeName,
  worktreePath,
  worktreesConfig,
  type Config,
  type ModEvent,
  type SessionCommand,
  type Project,
  type Runtime,
} from '../shared/model.ts'
import { codexSocketPath, keptPaths, sessionLogPath } from '../shared/paths.ts'
import { realPath } from '../shared/real-path.ts'
import { briefFor, cut, restoreWorktree, fork, linkedSources, nameIsFree, rollback, WorktreeError } from '../worktrees.ts'
import type { Answer } from './answers.ts'
import type { chainCalls } from './chains.ts'
import { UnsettledError, type ExtensionsResource } from './extensions.ts'
import type { PublisherResource } from './publisher.ts'
import type { ConfigResource, SystemResource } from './spine.ts'
import type { Handlers, SessionInput } from './dispatch.ts'

/** The tower mod (`src/mod`), loaded by every session the tower starts: it posts Claude's events to the host. */
const MOD_DIR = path.join(import.meta.dirname, '..', 'mod')

/** This checkout's `tower` command, which a Codex session behind its own app-server runs under (`viaAppServer`). */
const TOWER_BIN = path.join(MOD_DIR, 'bin', 'tower')

/** The tower's own skills, which every worker is given: one it can't read is the tower's bug, so it doesn't start. */
const modSkills = (): Skill[] => {
  const { skills, lacks } = skillsIn(path.join(MOD_DIR, 'skills'))
  if (lacks.length) throw new Error(`the tower mod's skills: ${lacks.join('; ')}`)
  return skills.map((s) => ({ cap: 'tower', ...s }))
}

const MOD_SKILLS = modSkills()

/** The `Launch` a spawn verb's input carries into `newLaunch`: every launch field the API lets a spawn set. */
export const spawnLaunchOf = ({ model, effort, prompt, command }: { model?: string; effort?: string; prompt?: string; command?: string }): Launch => ({ model, effort, prompt, command })

/** The `argv` command a spawn of `runtime` runs under: the one it names, else the project's preferred one. */
const spawnCommand = (config: Config, projectId: string, runtime: Runtime, launch: Launch): string | undefined => launch.command ?? projectPreferredCommand(config, projectId, runtime)

/** A spawn's launch, Claude's defaults filled in for what it left blank, and the project's preferred command when it named none. */
export const launchWithDefaults = (config: Config, projectId: string, runtime: Runtime, launch: Launch, defaults: { model?: string; effort?: string }): Launch => ({
  ...launch,
  model: launch.model ?? defaults.model,
  effort: launch.effort ?? defaults.effort,
  command: spawnCommand(config, projectId, runtime, launch),
})

/** Why `name` can't be the command a launch of `runtime` names: its `argv`'s names, when it has more than one, else that none can be given. */
const commandRefused = (config: Config, runtime: Runtime, name: string | undefined): ApiError | undefined => {
  if (name === undefined) return undefined
  const names = commandNames(config, runtime)
  if (names === undefined) return apiError('invalid', `command: runtimes.${runtime}.argv names only one command, so none can be given`)
  return names.includes(name) ? undefined : apiError('invalid', `command: names no command of runtimes.${runtime}.argv: they are ${names.join(', ')}`)
}

/** A capability's spawn fields as the facts its launch contributor reads over the new session's lineage, at `at`. */
const fieldFactsOf = (fields: Map<string, Record<string, unknown>>, at: number, session: string) => (cap: string): SessionFact[] =>
  Object.entries(fields.get(cap) ?? {}).map(([name, value]) => ({ name, value, at, session }))

/** A launch contributor that failed: its extension's id and capability, and how. */
type Failed = { id: string; cap: string; failure: { code: 'threw' | 'shape'; message: string } }

/**
 * A spawn's extension fields by capability, and `facts`, what they and its `startedFrom` are logged as; who asked for it, whether it is their hire
 * and its prompt, as its gate weighs it; and `within`, the caller its hooks are raised for.
 */
type Spawn = { runtime: Runtime; fields: Map<string, Record<string, unknown>>; facts: ModEvent[]; by?: string; hire: boolean; prompt?: string; within: Caller }

type Deps = Pick<SessionInput, 'host' | 'hostRefused' | 'withSession' | 'fromWorker' | 'TRACK_TIMEOUT_MS'> & {
  paths: ConfigResource['paths']
  readConfig: ConfigResource['read']
  system: SystemResource
  holder: ExtensionsResource
  chains: Pick<ReturnType<typeof chainCalls>, 'raise'>
  boardOf: PublisherResource['board']
  everyCard: PublisherResource['everyCard']
  withProject: (projectId: string, act: (project: Project, config: Config) => Answer | Promise<Answer>) => Answer | Promise<Answer>
  worktreeVerb: <A extends Answer>(act: () => Promise<A>) => Promise<A | ApiError>
}

export const spawnHandlers = ({
  paths, readConfig, system, holder, chains, boardOf, everyCard, host, hostRefused, withSession, fromWorker, withProject, worktreeVerb, TRACK_TIMEOUT_MS,
}: Deps) => {
  /**
   * A session started on the running host, its protocol read just before, so a host restarted since the last poll is
   * asked in its own. With no host running, the spawn fails as any request does.
   */
  async function start(s: HostStart): Promise<Answer> {
    await system.refreshLive()
    const refused = hostRefused('start a session')
    if (refused) return refused
    if (s.runtime === 'opencode') await sweepOpencodeStates(paths)
    const config = readConfig()
    const command = sessionCommand(config, s.runtime, s.command)
    const facts = s.runtime === 'codex' ? [...s.facts, ...(await codexModels(command))] : s.facts
    const spawn = hostSpawn({ ...s, facts, env: { ...s.env, [TOWER_URL]: towerUrl(config) } }, command)
    return host(
      s.runtime === 'codex' && config.runtimes.codex?.appServer === true
        ? { ...spawn, argv: viaAppServer(spawn.argv, command.argv, TOWER_BIN, codexSocketPath(paths, s.id)), env: { ...spawn.env, [LAUNCHER]: '1' } }
        : spawn,
    )
  }

  /**
   * The models a Codex can run, as the fact its session logs. When it can't say, the session starts anyway, with no
   * models, and the tower's log says why: a Codex that can't run says so on its card as it exits, and one whose
   * `debug models` changed shape is a surface to read again (`CODEX_SURFACES`).
   */
  const codexModels = (command: SessionCommand): Promise<ModEvent[]> =>
    codexModelsFact(command, withoutParentSession({ ...process.env, ...readConfig().env })).then(
      (fact) => [fact],
      (err: Error) => {
        console.error(`codex debug models failed, so this Codex session starts with no model list: ${err.message}`)
        return []
      },
    )

  /** The skills the tower gives a project's workers: its own, then those of the extensions on its floor. */
  const skillsOn = (projectId: string): Skill[] => [...MOD_SKILLS, ...holder.skills(projectId)]

  /** Where a session finds the tower mod, its own state dir and its skills, read and linked now; its folder may not be cut yet. */
  const placeOf = ({ id, cwd, project, runtime }: Pick<SpawnLaunch, 'id' | 'cwd' | 'project' | 'runtime'>): Place => {
    const skills = skillsOn(project)
    return { mod: MOD_DIR, state: opencodeStateDir(paths, id), skills, links: linkedSkills(paths, skillLinks(runtime, skills)), real: realPath(cwd) }
  }

  /** The first prompt of a worker of `runtime` that starts on the skill `call` names, refused when the project's workers aren't given it. */
  const startingOn = (projectId: string, runtime: Runtime, call: SkillCall): { prompt: string } | ApiError => {
    const names = skillsOn(projectId).map(skillId)
    return names.includes(call.name) ? { prompt: skillPrompt(runtime, call) } : apiError('invalid', `skill.name: the tower gives ${projectId}'s workers no skill ${call.name}: they have ${names.join(', ')}`)
  }

  /** Why the config can't start a session of `runtime`, when it leaves the runtime out. */
  const unconfigured = (config: Config, runtime: Runtime): ApiError | undefined =>
    configuredRuntimes(config).includes(runtime) ? undefined : apiError('config', `the config names no command for ${runtime} sessions: add runtimes.${runtime}, such as {"argv": ["${runtime}"]}`)

  /**
   * A worker's hires are taken one at a time, by its callsign (the name its hires are counted under, across resumes), each
   * until the system counts it, so the next one is weighed against it.
   */
  const inTurn = queue()

  const HIRE_FACT = 'log a hire'

  /**
   * A session `by` hires, in its hirer's turn, weighed by its gate (`gate`), then logged in the hirer's log. A hire that
   * can't be logged is killed, so every hire that runs is counted. The turn passes once the hire has settled
   * (`hireSettled`).
   */
  const hired = (projectId: string, by: string, spawning: () => Answer | Promise<Answer>) =>
    fromWorker(by, () =>
      withProject(projectId, () => {
        const hirer = everyCard(Date.now()).find((c) => c.id === by)!
        return inTurn(hirer.callsign, async () => {
          const refused = hostRefused(HIRE_FACT)
          if (refused) return refused
          const answer = await spawning()
          if (answer.t !== 'spawned') return answer
          const { id } = answer as Replies['spawn']
          const logged = await host({ t: 'fact', id: by, fact: towerFact(HIRED, { id }) })
          if (logged.t === 'error') {
            await host({ t: 'kill', id })
            return { ...(logged as ApiError), message: `Session ${id} started but its hire couldn't be logged, so it was killed (it can be resumed): ${(logged as ApiError).message}` }
          }
          await system.refreshLive()
          await system.until(() => hireSettled(id, system.session(id)?.facts, system.session(by)?.facts.hired ?? [], system.live()?.ids ?? new Set()), TRACK_TIMEOUT_MS)
          return answer
        })
      }),
    )

  /**
   * A new worker as `tower/spawn.gate` weighs it, just before it starts: the core answers first, refusing a hire past its
   * floor's `hiring` limits unless a launch contributor exempted it, then each answerer in fold order, the first refusal
   * refusing it in its words and naming its gate. A failed answer is a `hook` problem on its answerer, and the worker
   * starts: one that threw or answered off the schema got its problem as it was delivered (`internal`).
   */
  const gate = async (payload: SpawnGate, within: Caller): Promise<ApiError | undefined> => {
    await system.refreshLive()
    if (payload.hire && !payload.exempt.some((e) => e.from === 'hiring')) {
      const cards = everyCard(Date.now())
      const config = readConfig()
      const floor = { name: config.projects[payload.project].name, hiring: hiringConfig(config, payload.project) }
      const limit = hireRefusal(cards, floor, cards.find((c) => c.id === payload.by)!)
      if (limit) return apiError('limited', `${limit} (the limits are \`hiring\` in the tower's config)`)
    }
    const answers = await chains.raise('tower/spawn.gate', payload, within)
    for (const a of answers) {
      if (a.ok || a.code === 'internal') continue
      const id = holder.registry().extensions.find((e) => e.provides === a.cap)!.id
      holder.problem(id, { lane: 'hook', level: 'error', code: 'hook', message: `on a ${payload.kind} on ${payload.project}, ${a.message}: the worker started`, at: Date.now(), path: 'answers.tower/spawn.gate' })
    }
    const refusal = answers.find((a): a is Answered & { ok: true; answer: { code: 'limited' | 'refused'; message: string } } => a.ok && 'code' in (a.answer as object))
    return refusal && apiError(refusal.answer.code, `${refusal.answer.message} (${refusal.cap}'s gate)`)
  }

  /** A worktree with a folder gone, in any repo, can't be worked in until it is recut. */
  const lostWorktree = (project: Project, cwd: string): ApiError | undefined => {
    const name = worktreeName(project, cwd)
    const gone = name === undefined ? undefined : sessionDirs(project, cwd).find((dir) => !existsSync(dir))
    return gone ? apiError('lost', `The worktree ${gone} is gone: recut "${name}" from its floor, then try again`) : undefined
  }

  /**
   * A resume continues one of the conversations Claude saved in the source session, in the directory it ran in, unless a
   * running session is already in it. Resumes run one at a time, each until the system holds the session it started, so
   * the next one reads it.
   */
  const resuming = serial()
  const resume = (id: string, conversation: string, prompt: string | undefined, within: Caller): Promise<Answer> =>
    resuming(() => resumeOnce(id, conversation, prompt, within))

  /**
   * The resume running now holds the directory it resumes in from before its worktree is restored until its session is
   * on duty, as an occupant (`occupants`): Tidy, which skips an occupied worktree, never removes one a resume just
   * restored before the resumed worker shows on the board. The host's answer already waited for the system to hold the
   * session, so the card is there at once; the hold ends after `TRACK_TIMEOUT_MS` only when the system never held it.
   */
  let resumingIn: Occupant | undefined

  /**
   * A resume whose worktree is gone restores it first, under its old name (`restoreWorktree`), once the launch is weighed,
   * so a refused resume restores nothing; the session is told how in its prompt (`restoredPrompt`), and so is the caller. A session that
   * then fails to start leaves the worktree restored, for the next resume.
   */
  const resumeOnce = (id: string, conversation: string, prompt: string | undefined, within: Caller) =>
    withSession(id, async () => {
      const source = system.session(id)!
      const held = source.facts.conversations.find((c) => c.id === conversation)
      if (!held) return apiError('not_found', `Session "${id}" holds no conversation "${conversation}"`)
      if (!held.saved) return apiError('refused', `Claude hasn't saved conversation "${conversation}" yet`)
      await system.refreshLive()
      const inIt = heldBy(conversation, system.sessions(), system.live()?.ids ?? new Set())
      if (inIt) return apiError('refused', `${runsAs(inIt)} (session ${inIt.header.id}) is already in conversation "${conversation}": go to it`)
      const config = readConfig()
      const project = config.projects[source.header.project]
      if (!project) return apiError('not_found', `No project "${source.header.project}" in the config`)
      const runtime = runtimeOf(source.header)
      if (!isRuntime(runtime)) return apiError('refused', `${source.header.id} ran runtime "${runtime}", which this tower doesn't run: it runs ${RUNTIMES.join(', ')}`)
      const lacking = unconfigured(config, runtime)
      if (lacking) return lacking
      const badCommand = commandRefused(config, runtime, source.header.command)
      if (badCommand) return apiError('config', `${source.header.id} ran under command "${source.header.command}": ${badCommand.message}, change config.json's runtimes.${runtime}.argv to bring it back`)
      const { project: projectId, cwd } = source.header
      const name = worktreeName(project, cwd)
      const gone = name !== undefined && sessionDirs(project, cwd).some((dir) => !existsSync(dir))
      const kind = carriesOn(source, conversation) ? 'resume' : 'fork'
      const heir = kind === 'resume' ? unusedSessionId() : (await workerIds(config))()
      const chains = chainsOf(system.sessions())
      const worker = lineage(source, (s) => continues(s, chains))
      const merged = await contribute(kind, runtime, { hire: false, project: projectId, cwd }, new Map(), (cap) => sessionFacts(cap, worker), resolveCommand(config, runtime, source.header.command))
      if (merged.t === 'error') return merged
      const loose = unrestricted(worker, merged)
      if (loose.length) return apiError('refused', restrictionWords(source, kind, projectId, loose))
      const gated = await gate({ project: projectId, kind, runtime, hire: false, exempt: merged.exempt, fields: {} }, within)
      if (gated) return gated
      const { branchPrefix, links } = worktreesConfig(config, projectId)
      resumingIn = { id: heir, cwd }
      try {
        const restoring = gone ? await worktreeVerb(async () => ({ t: 'restored', restored: await restoreWorktree(project, projectId, links, name!, `${branchPrefix}${name}`, occupants()) })) : undefined
        if (restoring && 'code' in restoring) return restoring
        const restored = restoring?.restored
        const answer = await start(
          resumeRequest({
            kind,
            runtime,
            id: heir,
            name: resumeName(source, conversation, heir, system.sessions(), callsignsOf(config)),
            project: projectId,
            cwd,
            dirs: sessionDirs(project, cwd),
            user: configuredUser(config),
            worktree: await briefFor(project, links, cwd),
            kept: keptPaths(paths, projectId),
            plugins: [...runtimePlugins(config, projectId, runtime), ...holder.plugins(projectId, runtime)],
            contributed: merged.contributed,
            facts: [...(kind === 'fork' ? forkFacts(worker) : []), resumesFact(conversation), ...restrictedFacts(merged)],
            conversation,
            prompt: restored ? restoredPrompt(restored, prompt) : prompt,
            command: source.header.command,
            ran: { model: source.facts.model, effort: source.facts.effort },
          }, placeOf({ id: heir, cwd, project: projectId, runtime })),
        )
        if (answer.t !== 'spawned' || !restored) return answer
        await system.refreshLive()
        await system.until(() => cardsNow().some((c) => c.id === heir && (c.onDuty || !system.live()?.ids.has(heir))), TRACK_TIMEOUT_MS)
        return { ...answer, restored }
      } finally {
        resumingIn = undefined
      }
    })

  /** Who is in a worktree right now: a running session or shell, or the resume running now, keeps it from removal. */
  const occupants = () => [...occupantsOf(cardsNow(), system.shells()), ...(resumingIn ? [resumingIn] : [])]
  const cardsNow = () => boardOf().floors.flatMap((f) => f.cards)

  /**
   * A new session id no session's log holds: ids drawn in the same second share all but two random bytes, and the host
   * refuses an id whose log exists.
   */
  const unusedSessionId = (): string => {
    let id = newSessionId()
    while (existsSync(sessionLogPath(paths, id))) id = newSessionId()
    return id
  }

  /** The callsigns of the workers on duty, or just spawned and not on the board yet. */
  const heldNow = async (config: Config): Promise<string[]> => {
    await system.refreshLive()
    const onDuty = cardsNow().flatMap((c) => (c.onDuty ? [c.id] : []))
    return heldCallsigns(system.sessions(), new Set([...onDuty, ...(system.live()?.ids ?? [])]), callsignsOf(config))
  }

  /** Draws new workers' session ids, each callsign's name held by no worker on duty (`freshId`, `heldNow`). */
  const workerIds = async (config: Config): Promise<() => string> => {
    const held = new Set((await heldNow(config)).map(nameIn))
    return () => freshId(unusedSessionId, callsignsOf(config), held)
  }

  /** A new worker's session id and callsign: the callsign typed, if it can be had (`callsignRefused`), else its id's, drawn. */
  const newWorker = async (config: Config, typed: string | undefined): Promise<{ id: string; callsign: string } | ApiError> => {
    if (typed === undefined) {
      const id = (await workerIds(config))()
      return { id, callsign: callsignsOf(config)(id) }
    }
    const refused = callsignRefused(typed, await heldNow(config))
    if (refused) return apiError('refused', refused)
    const id = unusedSessionId()
    return { id, callsign: typedCallsign(typed, id) }
  }

  /** Why `cap` gave a launch on `project` no restriction: not provided, not running, off there, or its contributor's doing. */
  const unrestrictedWhy = (cap: string, project: string): string => {
    const live = holder.live(cap)
    if (live.t === 'none') return `no extension provides ${cap}`
    if (live.t !== 'up') return `${cap} is ${live.why}`
    if (live.a.off.includes(project)) return `${cap} is off on ${project}`
    return `${cap}'s launch contributor failed or gave no restriction`
  }

  /** A resume or fork refused for the capabilities that restricted its lineage and don't restrict it, with the fix. */
  const restrictionWords = (source: Session, kind: 'resume' | 'fork', project: string, caps: string[]): string =>
    `${runsAs(source) ?? source.header.id} was started restricted by ${caps.join(' and ')}, so its ${kind} must be restricted too: ${caps.map((cap) => unrestrictedWhy(cap, project)).join('; ')}. Bring ${caps.length > 1 ? 'them' : 'it'} back (\`tower extensions\` says what is wrong), or start a new session`

  /**
   * What each launch contributor of the floor's running extensions gives a launch of `kind`, in resolved order, and each
   * that failed: one that throws or returns what the runtime can't place refuses the launch when `fields` holds its
   * capability's (the user asked for what failed). `factsOf`: a capability's facts over the worker's lineage.
   */
  const contributionsOf = async (
    kind: LaunchRequest['kind'],
    runtime: Runtime,
    at: Pick<LaunchRequest, 'hire' | 'by' | 'project' | 'cwd' | 'model' | 'effort'>,
    fields: Map<string, Record<string, unknown>>,
    factsOf: (cap: string) => SessionFact[],
  ): Promise<{ launchers: ReturnType<typeof holder.launchers>; contributions: Contribution[]; failed: Failed[] } | ApiError> => {
    const launchers = holder.launchers(at.project)
    const contributions: Contribution[] = []
    const failed: Failed[] = []
    for (const { id, cap, fields: declared, launch } of launchers) {
      let failure: Failed['failure']
      try {
        const placed = withFields(kind, cap, declared, fields.get(cap), placeable(await launch({ kind, runtime, ...at, ...(fields.has(cap) && { fields: fields.get(cap) }), facts: factsOf(cap) })))
        if (placed.ok) {
          contributions.push({ cap, parts: placed.parts })
          continue
        }
        failure = { code: 'shape', message: `returned a part ${runtime} can't place: ${placed.why}` }
      } catch (err) {
        failure = { code: 'threw', message: err instanceof UnsettledError ? `didn't settle within ${err.ms / 1000} s` : `threw: ${thrownWords(err)}` }
      }
      if (fields.has(cap)) return apiError('internal', `${cap}'s launch contributor ${failure.message}`)
      failed.push({ id, cap, failure })
    }
    return { launchers, contributions, failed }
  }

  /**
   * The launch contributors' parts merged for a launch of `kind` (`contributionsOf`). One that failed has its parts
   * dropped and gets a `launch` problem. A conflict refuses the launch, and is a problem of every extension it names.
   * `command`: the config's `argv` the session runs, whose flags no contributor may pass.
   */
  const contribute = async (
    kind: LaunchRequest['kind'],
    runtime: Runtime,
    at: Pick<LaunchRequest, 'hire' | 'by' | 'project' | 'cwd' | 'model' | 'effort'>,
    fields: Map<string, Record<string, unknown>>,
    factsOf: (cap: string) => SessionFact[],
    command: string[],
  ): Promise<Merged | ApiError> => {
    const asked = await contributionsOf(kind, runtime, at, fields, factsOf)
    if ('t' in asked) return asked
    const { launchers, contributions, failed } = asked
    for (const { id, failure } of failed) holder.problem(id, { lane: 'launch', level: 'error', ...failure, message: `on a ${kind} on ${at.project}, ${failure.message}: its parts were dropped`, at: Date.now() })
    const merged = mergeParts(kind, runtime, contributions, { flags: takenFlags(runtime, command), env: takenEnv(readConfig().env) })
    if (merged.t === 'merged') return merged
    for (const cap of merged.caps) holder.problem(launchers.find((l) => l.cap === cap)!.id, { lane: 'launch', level: 'error', code: 'conflict', message: merged.message, at: Date.now() })
    return apiError('refused', merged.message)
  }

  /**
   * The text a worker of `runtime` spawned now on the floor would be launched with, by part (`LaunchText`): a spawn in the
   * floor's main checkout with no prompt, the user's or a `hire`, with the spawn fields `x` gives, parsed as a spawn's
   * are. Its launch contributors are asked as for that spawn, under the session id it would draw, and nothing is started
   * or logged. A contributor that fails is named in `dropped`, unless the read gave its fields, and a conflict refuses as
   * the spawn would.
   */
  const launchText = async (runtime: Runtime, projectId: string, hire: boolean, x: Record<string, Record<string, unknown>>): Promise<LaunchText | ApiError> => {
    const config = readConfig()
    const project = config.projects[projectId]
    if (!project) return apiError('not_found', `No project "${projectId}"`)
    const lacking = unconfigured(config, runtime)
    if (lacking) return lacking
    const given = spawnFields(projectId, x, undefined)
    if ('t' in given) return given
    const factsOf = fieldFactsOf(given.fields, Date.now(), unusedSessionId())
    const asked = await contributionsOf('spawn', runtime, { hire, project: projectId, cwd: project.hub }, given.fields, factsOf)
    if ('t' in asked) return asked
    const command = resolveCommand(config, runtime, spawnCommand(config, projectId, runtime, {}))
    const merged = mergeParts('spawn', runtime, asked.contributions, { flags: takenFlags(runtime, command), env: takenEnv(config.env) })
    if (merged.t === 'conflict') return apiError('refused', merged.message)
    const dropped = asked.failed.map(({ cap, failure }) => ({ by: cap, message: failure.message }))
    return LAUNCH_TEXTS[runtime](configuredUser(config), undefined, asked.contributions, skillsOn(projectId), dropped)
  }

  /**
   * A new worker's launch on the project's floor: where it starts and what its spawn asked for, with what the floor's
   * launch contributors add (a model or effort only where the spawn left it out). Refused as a contributor or `gate`
   * refuses it, or when its crew edge names no worker; its facts are its fields' and the core's.
   */
  const newLaunch = async (config: Config, projectId: string, at: Pick<SpawnLaunch, 'id' | 'name' | 'cwd' | 'dirs' | 'worktree'>, launch: Launch, spawn: Spawn): Promise<SpawnLaunch | ApiError> => {
    const { runtime } = spawn
    const lacking = unconfigured(config, runtime)
    if (lacking) return lacking
    const badCommand = commandRefused(config, runtime, launch.command)
    if (badCommand) return badCommand
    const factsOf = fieldFactsOf(spawn.fields, Date.now(), at.id)
    const merged = await contribute('spawn', runtime, { hire: spawn.hire, ...(spawn.by && { by: spawn.by }), project: projectId, cwd: at.cwd, model: launch.model, effort: launch.effort }, spawn.fields, factsOf, resolveCommand(config, runtime, spawnCommand(config, projectId, runtime, launch)))
    if (merged.t === 'error') return merged
    const fields = Object.fromEntries([...new Set([...spawn.fields.keys(), ...merged.fields.keys()])].map((cap) => [cap, { ...merged.fields.get(cap), ...spawn.fields.get(cap) }]))
    const gated = await gate({ project: projectId, kind: 'spawn', runtime, ...(spawn.by && { by: spawn.by }), hire: spawn.hire, exempt: merged.exempt, fields }, spawn.within)
    if (gated) return gated
    const lead = merged.reportsTo && workerNamed(cardsNow().filter((c) => !c.continuedBy), merged.reportsTo.callsign)
    if (merged.reportsTo && !lead) return apiError('not_found', `${merged.reportsTo.by} has the worker report to ${merged.reportsTo.callsign}, and no worker is called that`)
    const launched = launchWithDefaults(config, projectId, runtime, launch, merged.defaults)
    if (runtime === 'opencode' && launched.effort !== undefined && launched.model === undefined)
      return apiError('invalid', 'effort: opencode takes an effort as a variant of a model (provider/model#effort): give the model too')
    return {
      kind: 'spawn',
      runtime,
      project: projectId,
      ...at,
      user: configuredUser(config),
      kept: keptPaths(paths, projectId),
      plugins: [...runtimePlugins(config, projectId, runtime), ...holder.plugins(projectId, runtime)],
      contributed: merged.contributed,
      facts: [...spawn.facts, ...fieldFacts(Object.fromEntries(merged.fields), undefined), ...coreFacts(merged, lead?.id), ...restrictedFacts(merged), ...promptedFacts(spawn.prompt, spawn.by), askedFact(launched)],
      launch: launched,
    }
  }

  /**
   * A spawn's extension fields, each value parsed by its field's schema, and the facts they are logged as, `by` who gave
   * them (`user`, or the session spawning): refused as `invalid` for a capability no extension provides, one off on the
   * floor, or a field it doesn't declare.
   */
  const spawnFields = (project: string, x: Record<string, Record<string, unknown>>, by: string | undefined): Pick<Spawn, 'fields' | 'facts'> | ApiError => {
    const fields = new Map<string, Record<string, unknown>>()
    for (const [cap, values] of Object.entries(x)) {
      const live = holder.live(cap)
      if (live.t === 'none') return apiError('invalid', `x.${cap}: no extension provides ${cap}`)
      if (live.t !== 'up') return apiError('unavailable', `x.${cap}: ${cap} is ${live.why}, so its fields can't be logged`)
      if (live.a.off.includes(project)) return apiError('invalid', `x.${cap}: ${cap} is off on ${project}`)
      const parsed = parsedFields(cap, live.a.fields, values)
      if (!parsed.ok) return apiError('invalid', parsed.why)
      fields.set(cap, parsed.values)
    }
    return { fields, facts: fieldFacts(Object.fromEntries(fields), by) }
  }

  /** A session in `cwd`, or in the hub's main checkout when none is given. */
  const spawnIn = (projectId: string, given: string | undefined, typed: string | undefined, launch: Launch, spawn: Spawn) =>
    withProject(projectId, async (project, config) => {
      const cwd = given ?? project.hub
      const outside = outsideProject(project, cwd)
      if (outside) return apiError('refused', outside)
      const lost = lostWorktree(project, cwd)
      if (lost) return lost
      const worker = await newWorker(config, typed)
      if ('t' in worker) return worker
      const started = await newLaunch(config, projectId, { id: worker.id, name: worker.callsign, cwd, dirs: sessionDirs(project, cwd), worktree: await briefFor(project, worktreesConfig(config, projectId).links, cwd) }, launch, spawn)
      return 't' in started ? started : start(spawnRequest(started, placeOf(started)))
    })

  /** Callsigns until one names a worktree, default branch and recorded name the floor doesn't have: of a hundred per name, few are taken. */
  const MAX_NAME_TRIES = 50

  /** A new worker's session id, from `draw` (`workerIds`), whose callsign, lowercased, is a free worktree name. */
  async function freeName(project: Project, branchPrefix: string, draw: () => string, callsign: (id: string) => string): Promise<{ id: string; name: string }> {
    for (let i = 0; i < MAX_NAME_TRIES; i++) {
      const id = draw()
      const name = callsign(id).toLowerCase()
      if (await nameIsFree(projectDirs(project), name, `${branchPrefix}${name}`)) return { id, name }
    }
    throw new WorktreeError('exists', `No free worktree name after ${MAX_NAME_TRIES} callsigns: name it`)
  }

  /** A drawn worker's session id and its worktree's name: `named`, or its callsign's if free (`freeName`). */
  const drawnName = async (project: Project, branchPrefix: string, named: string | undefined, config: Config) => {
    const draw = await workerIds(config)
    return named ? { id: draw(), name: named } : freeName(project, branchPrefix, draw, callsignsOf(config))
  }

  /**
   * A new worktree in every dir of the project, cut from a base on origin or forked from a checkout, then a session in the
   * hub's. The worktree is named for the worker unless it was named: for a callsign typed (`typed`), its own, lowercased;
   * else a session id is drawn until its callsign is a free name, and its name one no worker on duty holds. Its launch
   * is composed, and a hire weighed, in the worktree's path before the cut, so a refused spawn cuts nothing; a spawn
   * the host fails rolls the cut back.
   */
  const spawnCut = (projectId: string, request: { name?: string; branch?: string; base?: string; from?: string }, typed: string | undefined, launch: Launch, spawn: Spawn) =>
    withProject(projectId, (project, config) =>
      worktreeVerb(async () => {
        const { branchPrefix, links } = worktreesConfig(config, projectId)
        const chosen = typed === undefined ? undefined : await newWorker(config, typed)
        if (chosen && 't' in chosen) return chosen
        const { id, name } = chosen
          ? { id: chosen.id, name: request.name ?? chosen.callsign.toLowerCase() }
          : await drawnName(project, branchPrefix, request.name, config)
        const callsign = chosen?.callsign ?? callsignsOf(config)(id)
        const branch = request.branch ?? `${branchPrefix}${name}`
        const cwd = worktreePath(project.hub, name)
        const started = await newLaunch(config, projectId, { id, name: callsign, cwd, dirs: sessionDirs(project, cwd), worktree: worktreeBrief(project, cwd, branch, linkedSources(project, links)) }, launch, spawn)
        if ('t' in started) return started
        const place = placeOf(started)
        const made = await (request.from !== undefined ? fork(project, links, { name, branch, from: request.from }) : cut(project, links, { name, branch, base: request.base }))
        const answer = await start(spawnRequest(started, place))
        if (answer.t === 'error') {
          await rollback(made.made)
          return apiError('worktree_failed', `The session didn't start in ${cwd}, so the cut was rolled back: ${(answer as ApiError).message}`)
        }
        return { ...answer, cut: { name: made.name, branch: made.branch, bases: made.bases } }
      }),
    )

  const verbs: Pick<Handlers, 'spawn' | 'spawn/unsent' | 'resume'> = {
    spawn: ({ project, cwd, cut, callsign, runtime = 'claude', model, effort, prompt: typed, skill, command, x, startedFrom, by, hire }, caller) => {
      const fields = spawnFields(project, x ?? {}, by ?? (caller.t === 'user' ? 'user' : caller.t === 'worker' ? caller.id : undefined))
      if ('t' in fields) return fields
      const starting = skill ? startingOn(project, runtime, skill) : { prompt: typed }
      if ('t' in starting) return starting
      const { prompt } = starting
      const launch = spawnLaunchOf({ model, effort, prompt, command })
      const spawn: Spawn = { fields: fields.fields, facts: [...fields.facts, ...startedFromFacts(startedFrom)], runtime, by, hire: hire ?? false, prompt, within: nestedIn(caller, 'tower/spawn') }
      const spawning = () => fromWorker(by, () => (cut ? spawnCut(project, cut, callsign, launch, spawn) : spawnIn(project, cwd, callsign, launch, spawn)))
      return hire ? hired(project, by!, spawning) : spawning()
    },
    'spawn/unsent': (words, caller) =>
      withProject(words.project, async () => {
        const answers = await chains.raise('tower/spawn.unsent', words, nestedIn(caller, 'tower/spawn/unsent'))
        type Kept = Replies['spawn/unsent']['x'][string]
        return { t: 'unsent', x: Object.fromEntries(answers.map((a) => [a.cap, a.ok ? (a.answer as Kept) : { code: a.code, message: a.message }])) }
      }),
    resume: ({ id, conversation, prompt }, caller) => resume(id, conversation, prompt, nestedIn(caller, 'tower/resume')),
  }

  return { verbs, occupants, launchText }
}
