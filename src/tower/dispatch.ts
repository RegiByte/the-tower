/**
 * The verbs: every command's handler, each composed over the config, the live system and the board, and the state
 * verbs keep while they run (hires and resumes taken in turn, workers departing). `mux/*` belong to the HTTP server.
 * Every verb is called through `call`, the one dispatch, by its qualified name (`tower/spawn`, `chime/ring`), with its
 * caller: the core's here, an extension's through `calls.ts`. A composite that does what another verb does calls it
 * through `call` too, with its own verb in the caller's `within`, so whatever guards a verb sees every act of it.
 */
import { defineResource, type StartedResource } from 'braided'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { archiveLog, archiveStream, monthPath } from '../archive.ts'
import { firstAskOf, occupantsOf, placedOn, type TidyPlan } from '../bridge/board.ts'
import type { Occupant } from '../bridge/worktrees.ts'
import { carriesOn, chainsOf, continues, heldBy, heldCallsigns, lineage, resumeName, runsAs } from '../bridge/chains.ts'
import { AT_COMPOSER, AT_PROMPT, COMPOSER_CLEARED, isPlain, promptRefusal, TYPED_ORIGINS } from '../bridge/composer.ts'
import { HIRED, KEYED_BY, KILLED_BY, leavesNow, LET_GO, PROMPTED_BY, type Facts, type Session } from '../bridge/facts.ts'
import { towerFact, type ComposerRead } from '../bridge/events.ts'
import { hireSettled } from './hires.ts'
import type { Status } from '../bridge/status.ts'
import { askedFact, coreFacts, fieldFacts, forkFacts, resumesFact, mergeParts, parsedFields, placeable, promptedFacts, startedFromFacts, takenEnv, takenFlags, withFields, type Contribution, type Merged } from '../bridge/launch.ts'
import type { Prune } from '../bridge/prunable.ts'
import type { Resource } from '../bridge/resources.ts'
import { collectionOn, contributedRefusal, contributedTo, ownedRefusal, sessionFacts, type FloorCollectionType } from '../bridge/stores.ts'
import { editConfig, keyName, type ConfigEdit } from '../config-edit.ts'
import { createItem, deleteItem, itemPath, itemVersion, putItem, restoreItem, writeItem } from '../collections.ts'
import { logged } from '../logged.ts'
import { thrownWords } from '../shared/thrown.ts'
import { hostRequest, isUpload, jobsRequest, pressSubmit, reap, reveal, runEditor, termsRequest, typeText, writeUpload } from '../machine.ts'
import { apiError, isApiError, ITEM_EXT, refusal, ROUTES, VERBS, type ApiError, type Replies, type Route, type RouteInput, type SpawnGate } from '../shared/api.ts'
import { callsignRefused, freshId, nameIn, typedCallsign } from '../shared/callsign.ts'
import { callOf, can, hireRefusal, workerNamed } from '../shared/cards.ts'
import { uploadRefusal } from '../shared/uploads.ts'
import { viaAppServer } from '../shared/launch-codex.ts'
import { LAUNCHER } from '../bridge/resources.ts'
import { hostSpawn, newSessionId, restoredPrompt, TOWER_URL, worktreeBrief, type HostStart, type Launch, type Place, type SpawnLaunch } from '../shared/launch.ts'
import { resumeRequest, skillLinks, skillPrompt, spawnRequest } from '../shared/launches.ts'
import { skillId, type Skill, type SkillCall } from '../shared/skills.ts'
import { codexModelsFact } from '../codex.ts'
import { linkedSkills, skillsIn } from '../skills.ts'
import { opencodeStateDir, sweepOpencodeStates } from '../opencode-state.ts'
import { withoutParentSession } from '../shared/env.ts'
import { FACT_DOOR, nestedIn, qualifiedOf, tooDeep, type Answered, type Caller, type LaunchRequest, type SessionFact } from '../shared/extensions.ts'
import {
  callsignsOf,
  hiringConfig,
  commandNames,
  ConfigError,
  configuredUser,
  editorArgv,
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
  type EditorAction,
  type ModEvent,
  type SessionCommand,
  type Project,
  type Runtime,
} from '../shared/model.ts'
import { codexSocketPath, keptPaths, sessionLogPath } from '../shared/paths.ts'
import { realPath } from '../shared/real-path.ts'
import { HOST_PROTOCOL, imagePaste, promptPastes, promptPieces, sessionKeys, type FromHost, type PromptPiece, type ToHost } from '../shared/protocol.ts'
import { STATUS_NAME } from '../shared/status-words.ts'
import { SHELL_SIZE, type FromTerms, type ToTerms } from '../shared/terms.ts'
import type { FromJobs, ToJobs } from '../shared/jobs.ts'
import { briefFor, cut, restoreWorktree, deleteBranch, discard, discardable, fork, linkedSources, nameIsFree, pruneWorktree, recutBranch, recutWorktree, removeWorktree, rollback, tidyable, WorktreeError } from '../worktrees.ts'
import { errorOf, OK, type Answer } from './answers.ts'
import { extensionCalls } from './calls.ts'
import { chainCalls, hookDeadline } from './chains.ts'
import { UnsettledError, type ExtensionsResource } from './extensions.ts'
import { PUBLISH_DEBOUNCE_MS, type PublisherResource } from './publisher.ts'
import type { ScreensResource } from './screens.ts'
import type { ConfigResource, MessagingResource, SystemResource } from './spine.ts'
import { moveOf, otherPermission, otherQuestion, pendingBeside, trustMove, type Answer as AskAnswer, type Dialog, type Move, type ScreenGrid } from '../bridge/asks.ts'
import { asksOf, composerOf } from '../bridge/normalize.ts'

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

/** How long a spawn waits for the host to write its session's header; the host opens the log as it answers. */
const TRACK_TIMEOUT_MS = 5000

/** How long a call from a user or a worker waits for the extensions' restarts under way before it is answered as things stand. */
const SETTLED_WAIT_MS = 15_000

/** The verbs a dispatch handles: all but the mux's, which hold HTTP connections. */
export type Verb = Exclude<Route, 'mux/watch' | 'mux/unwatch'>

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

type Deps = {
  'core:config': ConfigResource
  'core:system': SystemResource
  'core:publisher': PublisherResource
  'core:extensions': ExtensionsResource
  'core:screens': ScreensResource
  'core:messaging': MessagingResource
}

const isVerb = (name: string): name is Verb => Object.hasOwn(VERBS, name)

/** Acts run one after another per key, each once the one before it settled, whatever it answered. */
const queue = () => {
  const running = new Map<string, Promise<unknown>>()
  return <T>(key: string, act: () => Promise<T>): Promise<T> => {
    const run = (running.get(key) ?? Promise.resolve()).then(act)
    const settled = run.catch(() => undefined)
    running.set(key, settled)
    void settled.then(() => running.get(key) === settled && running.delete(key))
    return run
  }
}

/**
 * A spawn's extension fields by capability, and `facts`, what they and its `startedFrom` are logged as; who asked for it, whether it is their hire
 * and its prompt, as its gate weighs it; and `within`, the caller its hooks are raised for.
 */
type Spawn = { runtime: Runtime; fields: Map<string, Record<string, unknown>>; facts: ModEvent[]; by?: string; hire: boolean; prompt?: string; within: Caller }

export const dispatch = defineResource({
  dependencies: ['core:config', 'core:system', 'core:publisher', 'core:extensions', 'core:screens', 'core:messaging'],
  start: ({ 'core:config': { paths, read: readConfig }, 'core:system': system, 'core:publisher': { board: boardOf, everyCard, viewerActive, viewerSelected }, 'core:extensions': holder, 'core:screens': screens, 'core:messaging': messaging }: Deps) => {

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

    /** A worker's act on a session is named in the session's log before it lands: the user's acts are the rest. */
    const actedBy = (id: string, act: string, by: string) => host({ t: 'fact', id, fact: towerFact(act, { by }) })

    const PROMPT_FROM_WORKER = 'name the worker a prompt comes from'

    const fromWorker = (by: string | undefined, act: () => Answer | Promise<Answer>) =>
      by === undefined || system.session(by) ? act() : apiError('not_found', `No session "${by}"`)

    /** `act` runs once `fact` names `by` in the session's log, when `by` is given. */
    const namedFirst = (id: string, fact: string, by: string | undefined, doing: string, act: () => Answer | Promise<Answer>) =>
      fromWorker(by, async () => {
        const named = by ? (hostRefused(doing) ?? (await actedBy(id, fact, by))) : OK
        return named.t === 'error' ? named : act()
      })

    /** A worker by its callsign in what the tower says about it. */
    const nameOf = (id: string) => everyCard(Date.now()).find((c) => c.id === id)?.callsign ?? `Session "${id}"`

    /** What a worker that takes no prompt is doing, said with what to do instead. */
    const NOT_AT_PROMPT: Record<Exclude<Status, 'idle' | 'done' | 'failed' | 'watching'>, string> = {
      booting: 'is starting: send once it sits at its prompt',
      blocked: "waits on one of Claude's screens: answer it in its terminal",
      working: 'is working: it takes a prompt once its turn ends',
      needs_input: 'asks you something: answer it in its terminal',
      exited: "isn't running: resume it first",
      lost: "isn't running: resume it first",
    }

    const notAtPrompt = (id: string, status: Status) => apiError('not_at_prompt', `${nameOf(id)} ${NOT_AT_PROMPT[status as keyof typeof NOT_AT_PROMPT]}`)

    /** How long a runtime may take to read a pasted image before the prompt is left unsent. */
    const ATTACH_TIMEOUT_MS = 15_000
    const ATTACH_POLL_MS = 40

    const occurrences = (text: string, part: string) => text.split(part).length - 1

    const composerOn = async (id: string, read: ComposerRead) => {
      const grid = await screens.grid(id)
      return grid ? read(grid) : undefined
    }

    /** Why an image wasn't seen taken: its composer wasn't drawn before the paste, or the runtime didn't take it in time. */
    type Untaken = { t: 'undrawn' } | { t: 'untaken' }

    /**
     * Pastes an image's path alone, then waits until the session's composer shows an image numbered past any before it, or
     * the path once more as text, which the runtime keeps when it can't read the file as an image. Keys typed before
     * then would land ahead of the image, and Enter would submit the prompt without it. `typedAsText` counts the path
     * in the prompt's text typed before it, which the screen may not have drawn yet when the wait starts.
     */
    const attachImage = async (id: string, file: string, typedAsText: number, read: ComposerRead): Promise<Answer | Untaken> => {
      const before = await composerOn(id, read)
      if (!before) return { t: 'undrawn' }
      const asText = Math.max(occurrences(before.text, file), typedAsText)
      const pasted = await host({ t: 'write', id, data: imagePaste(file) })
      if (pasted.t === 'error') return pasted
      const until = Date.now() + ATTACH_TIMEOUT_MS
      for (;;) {
        const now = await composerOn(id, read)
        if (now && (now.image > before.image || occurrences(now.text, file) > asText)) return OK
        if (Date.now() > until) return { t: 'untaken' }
        await new Promise((resolve) => setTimeout(resolve, ATTACH_POLL_MS))
      }
    }

    /** Backspace deletes the character or attachment before the caret, and nothing in an empty composer. */
    const BACKSPACE = '\x7f'

    /** Delete deletes the character or attachment after the caret, and nothing at the end of the composer. */
    const DELETE = '\x1b[3~'

    /** How long a composer may take to be drawn empty once the Backspaces that clear it are typed. */
    const CLEAR_TIMEOUT_MS = 5_000

    /**
     * Backspaces enough to delete what `pieces` typed into a composer: a press per character, an image's path counted
     * whole, which the runtime may have kept as text or made one attachment.
     */
    const clearingPresses = (pieces: PromptPiece[]) => pieces.reduce((n, piece) => n + [...(piece.t === 'text' ? piece.text : piece.path)].length, 0)

    /** How clearing a composer ended: drawn empty, with a pasted file still being read or not; still holding text; not drawn. */
    type Cleared = { t: 'cleared'; pasting: boolean } | { t: 'held'; text: string } | { t: 'undrawn' }

    /**
     * Types `presses` Backspaces into a composer that held nothing before the tower typed into it, once its screen draws
     * it, then waits until the screen draws it empty. Nothing is pressed while the composer isn't drawn, where the keys
     * would reach whatever covers it. More presses than it holds land on an empty composer and do nothing. Backspace
     * neither interrupts a turn nor, as Ctrl+C does, arms the runtime's exit.
     */
    const clearComposer = async (id: string, read: ComposerRead, presses: number): Promise<Cleared | ApiError> => {
      if (!(await composerOn(id, read))) return { t: 'undrawn' }
      const pressed = await host({ t: 'write', id, data: BACKSPACE.repeat(presses) })
      if (isApiError(pressed)) return pressed
      const until = Date.now() + CLEAR_TIMEOUT_MS
      for (;;) {
        const now = await composerOn(id, read)
        if (now?.text === '') return { t: 'cleared', pasting: now.pasting }
        if (Date.now() > until) return now ? { t: 'held', text: now.text } : { t: 'undrawn' }
        await new Promise((resolve) => setTimeout(resolve, ATTACH_POLL_MS))
      }
    }

    /** The end of a composer's text, short enough for a message. */
    const tailOf = (text: string) => (text.length > 60 ? `…${text.slice(-60)}` : text)

    /**
     * Answers a prompt whose image wasn't seen taken, `why`, after clearing what the tower typed of it, `typed`. It
     * clears only a composer the fold read as empty when the prompt started (`heldSince`, on which `submit/at-prompt`
     * refuses), that nobody typed into since, and that still has focus; else, and when clearing fails, the message says
     * what waits there for the user to clear. Once the composer is drawn empty with no pasted file still being read, the
     * tower logs `tower.composer-cleared`, so the fold reads it empty again and a prompt sent next starts clean.
     */
    const unsentPrompt = async (id: string, read: ComposerRead, start: Facts, typed: PromptPiece[], why: string): Promise<Answer> => {
      const unsent = (what: string) => apiError('not_attached', `${why}: the prompt was not sent, and ${what}`)
      const byHand = 'clear it in its terminal with Ctrl+C'
      if (!typed.length) return unsent('nothing of it was typed')
      if (start.heldSince !== undefined) return unsent('what the tower typed of it waits in its composer, after the text the composer held already: delete it there')
      const writes = start.typed + writesOf(typed)
      await system.until(() => system.session(id)!.facts.typed >= writes, TRACK_TIMEOUT_MS)
      const now = system.session(id)!.facts
      if (now.typed > writes) return unsent(`someone typed into its terminal meanwhile, so the tower left what it typed in its composer: ${byHand}`)
      if (!AT_COMPOSER.has(now.state.status)) return unsent(`what the tower typed waits in its composer, which ${nameOf(id)}'s screen now covers: ${byHand} once it is back`)
      const cleared = await clearComposer(id, read, clearingPresses(typed))
      if (cleared.t === 'error') return cleared
      if (cleared.t === 'undrawn') return unsent(`its composer isn't on its screen, so the tower left what it typed there: ${byHand} once it is back`)
      if (cleared.t === 'held') return unsent(`the tower couldn't clear what it typed: its composer still reads "${tailOf(cleared.text)}": ${byHand}`)
      if (cleared.pasting)
        return unsent(
          `the tower cleared what it typed, but ${nameOf(id)} still reads a pasted image, which it may yet put in its composer: once it does, clear it first and send again, or clear it in its terminal with Ctrl+C (a second Ctrl+C on an empty composer exits)`,
        )
      const logged = await markCleared(id)
      return isApiError(logged) ? logged : unsent('the tower cleared what it typed of it from its composer')
    }

    /** A prompt cut into what is typed: text, and the image paths the runtime takes as attachments (`promptPieces`). */
    const piecesOf = (text: string) => promptPieces(text, isUpload)

    /** How many writes typing `pieces` takes, each one typed input the fold counts. */
    const writesOf = (pieces: PromptPiece[]) => pieces.reduce((n, piece) => n + (piece.t === 'text' ? promptPastes(piece.text).length : 1), 0)

    /**
     * Presses Enter on a prompt typed as `pieces`. One holding an image is submitted once its runtime has read the image
     * again, so the session's next prompt waits until the composer no longer holds it: drawn empty, or not drawn at
     * all (the turn opened on a dialog). Keys typed before then land in the prompt being submitted, or are lost. A
     * composer still holding text after the wait is left as it is.
     */
    const pressSubmitOf = async (id: string, pieces: PromptPiece[]): Promise<Answer> => {
      const pressed = await daemon(() => pressSubmit(paths, id))
      const read = composerOf(system.session(id)!.header)
      if (pressed.t === 'error' || !read || !pieces.some((piece) => piece.t === 'image')) return pressed
      const until = Date.now() + ATTACH_TIMEOUT_MS
      for (;;) {
        const grid = await screens.grid(id)
        const text = grid && read(grid)?.text
        if (!text || Date.now() > until) return pressed
        await new Promise((resolve) => setTimeout(resolve, ATTACH_POLL_MS))
      }
    }

    /** How long a runtime may take to log a submitted prompt: the slowest seen took 1.5 s, a Codex mid-turn. */
    const TAKE_TIMEOUT_MS = 10_000

    /**
     * The prompts a session's log records from its composer, typed by the user or by a worker through the tower: a
     * notice an app-server or plugin starts a turn with is not one.
     */
    const typedPrompts = (id: string) => system.session(id)!.facts.prompts.filter(([, origin]) => TYPED_ORIGINS.has(origin)).length

    /**
     * Presses Enter on a typed prompt and answers once the runtime logs it taken, into its conversation or its queue. A
     * terminal whose keyboard something else holds, such as Codex's file viewer, takes the keys and drops them.
     */
    const submitTaken = async (id: string, pieces: PromptPiece[]): Promise<Answer> => {
      const before = typedPrompts(id)
      const pressed = await pressSubmitOf(id, pieces)
      if (pressed.t === 'error') return pressed
      await system.until(() => typedPrompts(id) > before, TAKE_TIMEOUT_MS)
      if (typedPrompts(id) > before) return pressed
      return apiError(
        'not_taken',
        `${nameOf(id)} didn't take the prompt within ${TAKE_TIMEOUT_MS / 1000} s: something in its terminal holds the keyboard, such as Codex's file viewer (Esc closes it). Look at its terminal before you send again: what was typed may wait in its composer`,
      )
    }

    /**
     * Types a prompt's pieces in order, each image taken by the runtime before anything after it is typed. A prompt whose
     * image isn't seen taken is not finished, and what the tower typed of it is cleared where it can be (`unsentPrompt`).
     */
    const typePrompt = async (id: string, pieces: PromptPiece[]): Promise<Answer> => {
      const read = composerOf(system.session(id)!.header)
      const start = system.session(id)!.facts
      const images = pieces.filter((piece) => piece.t === 'image').length
      const typed: PromptPiece[] = []
      let n = 0
      let typedText = ''
      for (const piece of pieces) {
        if (piece.t === 'text') typedText += piece.text
        else n++
        const which = images === 1 ? 'the image' : `image ${n} of ${images}`
        const done =
          piece.t === 'text' ? await daemon(() => typeText(paths, id, piece.text))
          : read ? await attachImage(id, piece.path, occurrences(typedText, piece.path), read)
          : await host({ t: 'write', id, data: imagePaste(piece.path) })
        if (read && done.t === 'undrawn') return unsentPrompt(id, read, start, typed, `${nameOf(id)}'s composer isn't on its screen, so the tower can't see it take ${which}`)
        if (read && done.t === 'untaken') return unsentPrompt(id, read, start, [...typed, piece], `${nameOf(id)} did not take ${which} within ${ATTACH_TIMEOUT_MS / 1000} s`)
        if (done.t === 'error') return done
        typed.push(piece)
      }
      return OK
    }

    /**
     * A session's prompts are typed one at a time, each to its Enter: a prompt typed while another waits on an image
     * would land inside it.
     */
    const prompting = queue()

    /** Text typed while a worker asks something or waits on a screen would answer it. */
    const submit = (id: string, text: string, by: string | undefined) =>
      withSession(id, () =>
        prompting(id, async () => {
          const { status } = system.session(id)!.facts.state
          if (!AT_COMPOSER.has(status)) return notAtPrompt(id, status)
          return namedFirst(id, PROMPTED_BY, by, PROMPT_FROM_WORKER, async () => {
            const pieces = piecesOf(text)
            const typed = await typePrompt(id, pieces)
            return typed.t === 'error' ? typed : submitTaken(id, pieces)
          })
        }),
      )

    /**
     * What a composer the fold reads as holding text holds on its screen. The fold counts every key typed at it, also
     * one deleted again or one a screen sharing the composer takes (the session feedback survey's rating digit), so
     * where the runtime draws its composer the screen decides: `empty`, `holds` its text or a pasted file still being
     * read, or `unseen`, not drawn or not read on this runtime.
     */
    type OnScreen = { t: 'empty' } | { t: 'holds'; text: string; pasting: boolean } | { t: 'unseen'; read: boolean }

    const composerOnScreen = async (id: string): Promise<OnScreen> => {
      const read = composerOf(system.session(id)!.header)
      const now = read && (await composerOn(id, read))
      if (!now) return { t: 'unseen', read: !!read }
      return now.text === '' && !now.pasting ? { t: 'empty' } : { t: 'holds', text: now.text, pasting: now.pasting }
    }

    const holdsRefusal = (id: string, { text, pasting }: { text: string; pasting: boolean }) =>
      apiError(
        'composer_holds',
        pasting && !text
          ? `${nameOf(id)} is still reading a file pasted into its composer: send again once it shows there`
          : `${nameOf(id)}'s composer holds "${tailOf(text)}", typed in its terminal or a prompt Esc put back: submit it there, or clear it first`,
      )

    const unseenRefusal = (id: string, { read }: { read: boolean }) =>
      read
        ? apiError('composer_unseen', `${nameOf(id)}'s composer may hold text, and it isn't on its screen to check: look at its terminal`)
        : apiError('composer_holds', `${nameOf(id)}'s composer holds text, typed in its terminal or a prompt Esc put back: submit it there, or clear it with Ctrl+C`)

    /**
     * Logs `tower.composer-cleared` for a composer its screen draws empty, and waits for the fold to read it, so it reads
     * the composer empty again.
     */
    const markCleared = async (id: string): Promise<Answer> => {
      const logged = hostRefused('log that it cleared a composer') ?? (await host({ t: 'fact', id, fact: towerFact(COMPOSER_CLEARED) }))
      if (logged.t === 'error') return logged
      await system.until(() => system.session(id)!.facts.heldSince === undefined, TRACK_TIMEOUT_MS)
      return OK
    }

    /**
     * Where the worker stands for a prompt typed at its prompt: `ready`, with the facts it is typed against; `holds`, its
     * screen draws text in its composer; or why not. A composer the fold reads as holding text that its screen draws
     * empty is marked cleared first.
     */
    type Readiness = { t: 'ready'; facts: Facts } | { t: 'holds'; text: string; pasting: boolean } | ApiError

    const readiness = async (id: string): Promise<Readiness> => {
      const facts = system.session(id)!.facts
      const refusal = promptRefusal(facts.state.status, facts.heldSince)
      if (refusal === 'not_at_prompt') return notAtPrompt(id, facts.state.status)
      if (refusal === undefined) return { t: 'ready', facts }
      const screen = await composerOnScreen(id)
      if (screen.t === 'unseen') return unseenRefusal(id, screen)
      if (screen.t === 'holds') return screen
      const marked = await markCleared(id)
      if (isApiError(marked)) return marked
      return { t: 'ready', facts: system.session(id)!.facts }
    }

    const notPlain = (id: string, pieces: PromptPiece[]) => {
      const [first] = pieces
      return first?.t === 'text' && !isPlain(first.text)
        ? apiError('not_plain', `Claude reads a prompt starting with "${first.text.trimStart().charAt(0)}" as a command, not a prompt: run it in ${nameOf(id)}'s terminal`)
        : undefined
    }

    /** The composer once the screen draws its text other than `text`, or as it stands after `CLEAR_TIMEOUT_MS`. */
    const redrawn = async (id: string, read: ComposerRead, text: string) => {
      const until = Date.now() + CLEAR_TIMEOUT_MS
      for (;;) {
        const now = await composerOn(id, read)
        if (now?.text !== text || Date.now() > until) return now
        await new Promise((resolve) => setTimeout(resolve, ATTACH_POLL_MS))
      }
    }

    /**
     * Deletes what a composer its screen draws holding text holds, a round at a time until the screen draws it empty:
     * a Delete and a Backspace for each character of the text drawn, so what stands after the caret goes as well as what
     * stands before it, and lines scrolled out of view come into view as the rest is deleted. Both keys only edit text:
     * they neither interrupt a turn nor arm the runtime's exit, as Ctrl+C does whenever it clears a composer. A round
     * that leaves the drawn text as it was stops it; one that leaves it no shorter is progress, the rows above taking
     * the place of those deleted. Someone typing is told apart by the fold's count of typed input, which grows by one
     * write a round. A refusal partway leaves the rest of the text where it was.
     * Nothing is pressed while a pasted file is still being read, nor once the worker has left its prompt. The fold
     * doesn't read Backspaces as emptying a composer, so the composer drawn empty is marked cleared.
     */
    const clearHeld = async (id: string, held: { text: string; pasting: boolean }): Promise<Readiness> => {
      if (held.pasting) return holdsRefusal(id, held)
      const read = composerOf(system.session(id)!.header)!
      const { state: { since }, typed } = system.session(id)!.facts
      let text = held.text
      for (let rounds = 0; text !== ''; rounds++) {
        const facts = system.session(id)!.facts
        if (!AT_PROMPT.has(facts.state.status) || facts.state.since !== since) return readiness(id)
        if (facts.typed > typed + rounds) return apiError('composer_holds', `Someone typed into ${nameOf(id)}'s terminal while the tower cleared its composer, which now reads "${tailOf(text)}": clear it there`)
        const presses = [...text].length
        const pressed = await host({ t: 'write', id, data: DELETE.repeat(presses) + BACKSPACE.repeat(presses) })
        if (isApiError(pressed)) return pressed
        const now = await redrawn(id, read, text)
        if (!now) return unseenRefusal(id, { read: true })
        if (now.pasting) return holdsRefusal(id, now)
        if (now.text === text) return apiError('composer_holds', rounds === 0 ? `Delete and Backspace didn't clear ${nameOf(id)}'s composer: it still reads "${tailOf(text)}". Clear it in its terminal` : `The tower deleted part of what ${nameOf(id)}'s composer held, and the rest still reads "${tailOf(text)}": clear it in its terminal`)
        text = now.text
      }
      const marked = await markCleared(id)
      return isApiError(marked) ? marked : readiness(id)
    }

    /** Why the worker moved while the text was typed, by what the log says now against what it said before. */
    const movedWhileTyped = (id: string, before: Facts, after: Facts, typed: number) => {
      const name = nameOf(id)
      const where = 'the text waits unsent in its composer'
      if (after.state.status !== before.state.status || after.state.since !== before.state.since)
        return apiError('moved', `${name} went from ${STATUS_NAME[before.state.status]} to ${STATUS_NAME[after.state.status]} while the text was typed: ${where}`)
      if (after.typed > typed) return apiError('moved', `Someone typed into ${name}'s terminal while the text was typed: ${where}`)
      return apiError('moved', `The tower did not see the text reach ${name}'s log within ${TRACK_TIMEOUT_MS / 1000} s: ${where}`)
    }

    /**
     * Types a prompt into a composer that reads empty in `before`, then checks again once the fold has read every paste
     * back from the log: Enter is pressed only if nothing moved the worker and nobody else typed in between. A worker's
     * prompt is named just before Enter, so text left unsent names nobody.
     */
    const typeAtPrompt = async (id: string, pieces: PromptPiece[], by: string | undefined, before: Facts): Promise<Answer> => {
      const unnamed = by ? hostRefused(PROMPT_FROM_WORKER) : undefined
      if (unnamed) return unnamed
      const typing = await typePrompt(id, pieces)
      if (typing.t === 'error') return typing
      const typed = before.typed + writesOf(pieces)
      await system.until(() => system.session(id)!.facts.typed >= typed, TRACK_TIMEOUT_MS)
      const after = system.session(id)!.facts
      const still = after.state.status === before.state.status && after.state.since === before.state.since && after.typed === typed
      if (!still) return movedWhileTyped(id, before, after, typed)
      const named = by ? await actedBy(id, PROMPTED_BY, by) : OK
      return named.t === 'error' ? named : submitTaken(id, pieces)
    }

    /** Checked as the call arrives; a composer holding text on its screen is refused, quoted. */
    const submitAtPrompt = (id: string, text: string, by: string | undefined) =>
      withSession(id, () =>
        fromWorker(by, () => prompting(id, async () => {
          const pieces = piecesOf(text)
          const plain = notPlain(id, pieces)
          if (plain) return plain
          const ready = await readiness(id)
          if (ready.t === 'holds') return holdsRefusal(id, ready)
          return ready.t === 'error' ? ready : typeAtPrompt(id, pieces, by, ready.facts)
        })),
      )

    /** `submitAtPrompt`, with a composer holding text on its screen cleared first. */
    const submitAfterClear = (id: string, text: string, by: string | undefined) =>
      withSession(id, () =>
        fromWorker(by, () => prompting(id, async () => {
          const pieces = piecesOf(text)
          const plain = notPlain(id, pieces)
          if (plain) return plain
          const found = await readiness(id)
          const ready = found.t === 'holds' ? await clearHeld(id, found) : found
          if (ready.t === 'holds') return holdsRefusal(id, ready)
          return ready.t === 'error' ? ready : typeAtPrompt(id, pieces, by, ready.facts)
        })),
      )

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
            if (answer.t === 'error') console.error(`${c.callsign} asked to go home, and killing ${body.id} failed: ${(answer as ApiError).message}`)
          }
        })()
      }
    }

    /** A worker's keys are named once per burst: again when another worker typed last, or after a minute. */
    const KEYS_BURST_MS = 60_000

    const inBurst = ({ header, facts }: Session, by: string, now: number) =>
      facts.keyedBy !== undefined && facts.keyedBy[1] === by && now - (header.startedAt + facts.keyedBy[0] * 1000) < KEYS_BURST_MS

    /** The fact is folded before the keys are typed, so the next request of the burst reads it. */
    const keyedBy = async (id: string, by: string) => {
      const before = system.session(id)!.facts.keyedBy
      const named = await actedBy(id, KEYED_BY, by)
      if (named.t !== 'error') await system.until(() => system.session(id)!.facts.keyedBy !== before, TRACK_TIMEOUT_MS)
      return named
    }

    const keys = (id: string, data: string, by: string | undefined) =>
      withSession(id, () =>
        fromWorker(by, async () => {
          const typed = sessionKeys(data)
          if (!typed) return OK
          const named = by && !inBurst(system.session(id)!, by, Date.now()) ? (hostRefused('name the worker that types keys') ?? (await keyedBy(id, by))) : OK
          return named.t === 'error' ? named : host({ t: 'write', id, data: typed })
        }),
      )

    /**
     * How long a key's effect is waited for on the screen, how long the screen must then hold still (a runtime draws a
     * dialog in several writes), and how many keys one answer may take.
     */
    const KEY_SETTLE_MS = 2_000
    const STILL_MS = 120
    const ANSWER_KEYS = 80

    /** A screen as it is drawn, styles included: a highlight can move by colour alone (opencode's). */
    const textOf = (grid: ScreenGrid) => grid.rows.map((row) => `${row.text}\u0000${row.styles.join(' ')}`).join('\n')

    const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

    /** The session's screen once it reads other than `before` and holds still, or as it is when the wait runs out. */
    const settled = async (id: string, before: string | undefined) => {
      const until = Date.now() + KEY_SETTLE_MS
      let last = before
      let stillSince = Date.now()
      for (;;) {
        const grid = await screens.grid(id)
        const text = grid && textOf(grid)
        if (text !== last) stillSince = Date.now()
        last = text
        if (!grid || Date.now() > until || (text !== before && Date.now() - stillSince >= STILL_MS)) return grid
        await pause(40)
      }
    }

    /**
     * Keys towards an answer, each chosen from the dialog read off the screen again (`read`, `next`), while the worker
     * still waits on what is answered (`still`), checked again before the key that sends it. A refusal undoes, last
     * first, the keys sent since the last one nothing undoes (`Move`'s `undo`), never by Esc, which answers, then reads
     * the dialog again: one not as it was found then is said in the refusal.
     */
    const keyed = async (id: string, read: (grid: ScreenGrid | undefined) => Dialog | undefined, next: (dialog: Dialog | undefined) => Move, still: () => boolean): Promise<Answer> => {
      let undo: string[] = []
      let grid = await screens.grid(id)
      let found = read(grid)
      const refused = async (error: ApiError) => {
        if (!undo.length) return error
        for (const data of undo.reverse()) {
          const before = grid && textOf(grid)
          await host({ t: 'write', id, data })
          grid = await settled(id, before)
        }
        if (JSON.stringify(read(grid)) === JSON.stringify(found)) return error
        return apiError(error.code, `${error.message}; its dialog could not be put back as it was: check it in its terminal`)
      }
      for (let n = 0; n < ANSWER_KEYS; n++) {
        if (!still()) return refused(apiError('moved', `${nameOf(id)} no longer waits on that: it was answered elsewhere, or its turn moved on`))
        const move = next(read(grid))
        if (move.t === 'refuse') return refused(apiError(move.code, `${nameOf(id)}: ${move.message}`))
        const sent = await host({ t: 'write', id, data: move.data })
        if (sent.t === 'error' || move.final) return sent
        const before = grid && textOf(grid)
        grid = await settled(id, before)
        if (!grid || textOf(grid) === before) return refused(apiError('mismatch', `${nameOf(id)}'s screen did not change after a key: answer it in its terminal`))
        if (move.undo === null) {
          undo = []
          found = read(grid)
        } else undo.push(move.undo)
      }
      return refused(apiError('mismatch', `${nameOf(id)}'s screen did not come to show the answer within ${ANSWER_KEYS} keys: answer it in its terminal`))
    }

    /** A worker's keys into a dialog are named as any keys are, once, before the first. */
    const nameKeys = (id: string, by: string | undefined) =>
      by && !inBurst(system.session(id)!, by, Date.now()) ? (hostRefused('name the worker that types keys') ?? keyedBy(id, by)) : OK

    /** What the worker asks first, while it asks. */
    const askOf = (id: string) => {
      const { state } = system.session(id)!.facts
      return state.status === 'needs_input' ? state.asks?.[0] : undefined
    }

    /** A session's dialog is answered by one verb at a time: the next reads the screen the one before it left. */
    const answering = queue()

    const answerAsk = (id: string, call: string, answer: AskAnswer, by: string | undefined) =>
      withSession(id, () =>
        fromWorker(by, () => answering(id, async () => {
          const table = asksOf(system.session(id)!.header)
          if (!table) return apiError('refused', `${nameOf(id)}'s runtime has no dialogs the tower answers`)
          const ask = askOf(id)
          if (ask && ask.call === undefined) return apiError('moved', `${nameOf(id)}'s ask names no tool call its dialog can be tied to (calls alike in flight at once, or a form no tool raised): answer it in its terminal`)
          if (ask?.call !== call) return apiError('moved', `${nameOf(id)} doesn't wait on call "${call}" now${ask?.call ? `: it asks about "${ask.call}"` : ''}`)
          const asked = firstAskOf(system.session(id)!)?.asked
          const named = await nameKeys(id, by)
          if (named.t === 'error') return named
          return keyed(id, (grid) => grid && table.read(ask.kind, grid, asked), (dialog) => otherQuestion(dialog, asked) ?? otherPermission(dialog, asked) ?? pendingBeside(dialog, system.session(id)!.facts.state.reviews) ?? moveOf(ask.kind, answer, dialog, table), () => askOf(id)?.call === call)
        })),
      )

    const trust = (id: string, by: string | undefined) =>
      withSession(id, () =>
        fromWorker(by, () => answering(id, async () => {
          const screen = asksOf(system.session(id)!.header)?.trust
          if (!screen) return apiError('refused', `${nameOf(id)}'s runtime has no trust screen`)
          const blocked = () => system.session(id)!.facts.state.blocked === 'trust'
          if (!blocked()) return apiError('moved', `${nameOf(id)} isn't on its trust screen`)
          const named = await nameKeys(id, by)
          if (named.t === 'error') return named
          return keyed(id, (grid) => grid && screen.read(grid), (dialog) => trustMove(dialog, screen.labels, screen.keys), blocked)
        })),
      )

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
    let resuming: Promise<unknown> = Promise.resolve()
    const resume = (id: string, conversation: string, prompt: string | undefined, within: Caller): Promise<Answer> => {
      const run = resuming.then(() => resumeOnce(id, conversation, prompt, within))
      resuming = run.catch(() => undefined)
      return run
    }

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
              facts: [...(kind === 'fork' ? forkFacts(worker) : []), resumesFact(conversation)],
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

    /**
     * The launch contributors of the floor's running extensions, in resolved order, merged for a launch of `kind`. One that
     * throws or returns what the runtime can't place refuses the launch when `fields` holds its capability's (the user
     * asked for what failed); otherwise its parts are dropped and it gets a `launch` problem. A conflict refuses the
     * launch, and is a problem of every extension it names. `factsOf`: a capability's facts over the worker's lineage.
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
      const launchers = holder.launchers(at.project)
      const contributions: Contribution[] = []
      for (const { id, cap, fields: declared, launch } of launchers) {
        let failed: { code: 'threw' | 'shape'; message: string }
        try {
          const placed = withFields(kind, cap, declared, fields.get(cap), placeable(await launch({ kind, runtime, ...at, ...(fields.has(cap) && { fields: fields.get(cap) }), facts: factsOf(cap) })))
          if (placed.ok) {
            contributions.push({ cap, parts: placed.parts })
            continue
          }
          failed = { code: 'shape', message: `returned a part ${runtime} can't place: ${placed.why}` }
        } catch (err) {
          failed = { code: 'threw', message: err instanceof UnsettledError ? `didn't settle within ${err.ms / 1000} s` : `threw: ${thrownWords(err)}` }
        }
        if (fields.has(cap)) return apiError('internal', `${cap}'s launch contributor ${failed.message}`)
        holder.problem(id, { lane: 'launch', level: 'error', ...failed, message: `on a ${kind} on ${at.project}, ${failed.message}: its parts were dropped`, at: Date.now() })
      }
      const merged = mergeParts(kind, runtime, contributions, { flags: takenFlags(runtime, command), env: takenEnv(readConfig().env) })
      if (merged.t === 'merged') return merged
      for (const cap of merged.caps) holder.problem(launchers.find((l) => l.cap === cap)!.id, { lane: 'launch', level: 'error', code: 'conflict', message: merged.message, at: Date.now() })
      return apiError('refused', merged.message)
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
      const now = Date.now()
      const factsOf = (cap: string) => Object.entries(spawn.fields.get(cap) ?? {}).map(([name, value]) => ({ name, value, at: now, session: at.id }))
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
        facts: [...spawn.facts, ...fieldFacts(Object.fromEntries(merged.fields)), ...coreFacts(merged, lead?.id), ...promptedFacts(spawn.prompt, spawn.by), askedFact(launched)],
        launch: launched,
      }
    }

    /**
     * A spawn's extension fields, each value parsed by its field's schema, and the facts they are logged as: refused as
     * `invalid` for a capability no extension provides, one off on the floor, or a field it doesn't declare.
     */
    const spawnFields = (project: string, x: Record<string, Record<string, unknown>>): Pick<Spawn, 'fields' | 'facts'> | ApiError => {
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
      return { fields, facts: fieldFacts(Object.fromEntries(fields)) }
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

    /** Does `action` in the user's editor: a command the tower can't find is a config error. */
    async function inEditor(action: EditorAction, values: Record<string, string>): Promise<void> {
      const config = readConfig()
      const argv = editorArgv(config, action, values)
      try {
        await runEditor(argv)
      } catch (err) {
        const from = config.editor ? `editor.${action} in the config` : 'the default editor: set editor in the config'
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') throw new ConfigError(`"${argv[0]}" (${from}) is not on the tower's PATH`)
        throw err
      }
    }

    /** A file name's extension, lower case, when it is one an item could carry: none otherwise. */
    const extOf = (name: string): string => {
      const ext = path.extname(name).slice(1).toLowerCase()
      return ITEM_EXT.test(ext) ? ext : ''
    }

    /** A project's main checkout or one of its worktrees. */
    async function openDir(dir: string): Promise<Answer> {
      const projects = Object.values(readConfig().projects)
      if (!projects.some((p) => projectDirs(p).includes(dir) || worktreeName(p, dir) !== undefined)) return apiError('not_found', `"${dir}" is not a project directory or a worktree of one`)
      if (!existsSync(dir)) return apiError('lost', `"${dir}" is gone`)
      await inEditor('window', { dir })
      return OK
    }

    const isWithin = (dir: string, target: string): boolean => {
      const rel = path.relative(dir, target)
      return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel))
    }

    /** Why the system doesn't name `target`, if it doesn't: it names its projects' dirs, its root and the files workers showed. */
    const unnamed = (target: string): string | undefined => {
      const file = realPath(target)
      const named =
        Object.values(readConfig().projects).some((p) => projectDirs(p).some((dir) => isWithin(realPath(dir), file))) ||
        isWithin(realPath(path.dirname(paths.config)), file) ||
        system.sessions().some((s) => s.facts.shown.some((shown) => shown.kind === 'file' && realPath(shown.target) === file))
      return named ? undefined : `"${target}" is inside no project directory nor the system root, and no worker showed it`
    }

    /** A path the system names, as it is on disk: refused when the system doesn't name it, `lost` when it is gone. */
    async function onPath(target: string, act: (file: string) => Promise<void>): Promise<Answer> {
      const file = path.resolve(target)
      const refusal = unnamed(file)
      if (refusal) return apiError('not_found', refusal)
      if (!existsSync(file)) return apiError('lost', `"${file}" is gone`)
      await act(file)
      return OK
    }

    /** Acts only on a collection the floor keeps, declared by the config or by an extension on there. */
    const onFloor = (project: string, collection: string, act: (on: FloorCollectionType) => Answer) => {
      const on = collectionOn(readConfig(), project, collection, holder.registry().stores)
      return on ? act(on) : apiError('not_found', `"${project}" has no collection "${collection}"`)
    }

    /** A generic write: only to a collection no extension owns. */
    const inCollection = (project: string, collection: string, change: () => Answer) =>
      onFloor(project, collection, (on) => {
        const refused = ownedRefusal(collection, on)
        return refused ? apiError('refused', refused) : change()
      })

    /** The item an extension contributes to a collection under `id`, read in place from its folder. */
    const contributedItem = (project: string, collection: string, id: string) =>
      contributedTo(readConfig(), project, collection, holder.registry().stores).find((i) => i.id === id)

    /** A change to an item of the store's: one only an extension contributes is refused, saying how to drop it from view. */
    const toItem = (project: string, collection: string, id: string, change: (file: string) => Answer) =>
      inCollection(project, collection, () => {
        const file = itemPath(paths, project, collection, id)
        if (existsSync(file)) return change(file)
        const theirs = contributedItem(project, collection, id)
        return theirs
          ? apiError('refused', `${project}/${collection}/${id} is ${contributedRefusal(theirs.from!, project)}`)
          : apiError('not_found', `${project}/${collection} holds no item "${id}"`)
      })

    /**
     * A write to an item: the store's, or one an extension contributes, whose first write makes the store's own copy
     * under its id, which shadows it from then on. Either is refused once it moved on from `modifiedAt`.
     */
    const writeTo = (project: string, collection: string, id: string, content: string, modifiedAt: number) =>
      inCollection(project, collection, () => {
        const moved = () => apiError('refused', `${project}/${collection}/${id} changed since version ${modifiedAt}`)
        const file = itemPath(paths, project, collection, id)
        if (existsSync(file)) return itemVersion(file) === modifiedAt ? { t: 'written', modifiedAt: writeItem(paths, project, collection, id, content) } : moved()
        const theirs = contributedItem(project, collection, id)
        if (!theirs) return apiError('not_found', `${project}/${collection} holds no item "${id}"`)
        return theirs.modifiedAt === modifiedAt ? { t: 'written', modifiedAt: putItem(paths, project, collection, id, content) } : moved()
      })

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

    const pruneKey = (p: Prune) => (p.t === 'reap' ? `reap ${p.id} ${p.pid}` : `kill ${p.id}`)

    /** What of the listed plan the floor's Tidy no longer lists: the processes, workers, logs and stream months, as read now. `callsign`: a session id's. */
    const movedOn = (plan: TidyPlan, now: TidyPlan, callsign: (id: string) => string): string[] => {
      const prunes = new Set(now.prune.map(pruneKey))
      return [
        ...plan.prune.filter((p) => !prunes.has(pruneKey(p))).map((p) => (p.t === 'reap' ? `process ${p.pid}` : `worker ${callsign(p.id)}`)),
        ...plan.logs.filter((l) => !now.logs.some((n) => n.id === l.id)).map((l) => `log ${l.id}`),
        ...plan.streams.filter((m) => !now.streams.some((n) => n.file === m.file)).map((m) => `stream ${m.file}`),
      ]
    }

    /** Each extension's tidy entry in `x` that the floor's adds no longer list, as read now. */
    const addedMovedOn = (x: Record<string, string[]>, projectId: string): string[] => {
      const listed = boardOf().adds[`floor:${projectId}`]?.tidy ?? []
      return Object.entries(x).flatMap(([cap, keys]) => keys.filter((key) => !listed.some((e) => e.cap === cap && e.key === key)).map((key) => `${cap}'s ${key}`))
    }

    /**
     * Every floor's Tidy lists the system's stream months, so two can press for the same one: they are archived one at a
     * time, and a month another Tidy archived meanwhile is not there to archive. `false` for that month.
     */
    let streamArchiving: Promise<unknown> = Promise.resolve()
    const archiveMonth = (file: string): Promise<boolean> => {
      const archived = streamArchiving.then(async () => {
        if (!existsSync(monthPath(paths, file))) return false
        await archiveStream(paths, file)
        return true
      })
      streamArchiving = archived.catch(() => {})
      return archived
    }

    /**
     * Tidy as listed, or nothing when the list moved on: git's part checked after its fetch, then each entry applied, in
     * order: worktrees removed and kept branches deleted, the leftover processes ended, the idle workers killed and the old logs and stream months archived; then each extension's entries in `plan.x`, applied
     * by its answer to `tower/tidy.apply`, a failed one reported in the reply's `x`. What another verb does is done
     * through it, for the caller, so what wraps that verb sees it. A worker is checked again just before its kill, since
     * the fetch takes seconds; an entry no longer listed, or whose verb refuses, is skipped and named, and the rest goes on.
     */
    const tidyProject = (projectId: string, plan: RouteInput['tidy']['plan'], caller: Caller) =>
      onWorktrees(projectId, async (project) => {
        const release = await system.observe()
        try {
          const callsign = callsignsOf(readConfig())
          const gone = [...movedOn(plan, boardOf().floors.find((f) => f.id === projectId)!.tidy, callsign), ...addedMovedOn(plan.x ?? {}, projectId)]
          if (gone.length) return apiError('refused', `Tidy's list moved on: ${gone.join(', ')} no longer qualif${gone.length === 1 ? 'ies' : 'y'}`)
          if (plan.worktrees.length || plan.branches.length) await tidyable(project, projectId, occupants(), plan)
          const within = nestedIn(caller, 'tower/tidy')
          const step = (verb: string, input: object) => call(`tower/${verb}`, input, within)
          const skipped: string[] = []
          /** Each entry whose verb answered, its branches kept named in `skipped`; each refused, named with why. */
          const applied = async <T>(entries: T[], verb: string, input: (entry: T) => object, what: (entry: T) => string): Promise<T[]> => {
            const done: T[] = []
            for (const entry of entries) {
              const answer = await step(verb, input(entry))
              if (answer.t === 'error') skipped.push(`${what(entry)}: ${(answer as ApiError).message}`)
              else done.push(entry)
              skipped.push(...((answer as { kept?: string[] }).kept ?? []).map((why) => `branch ${why}`))
            }
            return done
          }
          const removed = await applied(plan.worktrees, 'worktree/remove', (name) => ({ project: projectId, name }), (name) => `worktree ${name}`)
          const deleted = await applied(plan.branches, 'branch/delete', (name) => ({ project: projectId, name }), (name) => `branch ${name}`)
          const reaps = plan.prune.flatMap((p) => (p.t === 'reap' ? [p] : []))
          const reaped = await applied(reaps, 'reap/process', ({ id, pid }) => ({ id, pid }), ({ pid }) => `process ${pid}`)
          const killed: string[] = []
          for (const p of plan.prune) {
            if (p.t !== 'kill') continue
            if (movedOn({ ...plan, prune: [p], logs: [], streams: [] }, boardOf().floors.find((f) => f.id === projectId)!.tidy, callsign).length) {
              skipped.push(`worker ${callsign(p.id)}: no longer done with its purpose`)
              continue
            }
            killed.push(...(await applied([p.id], 'kill', (id) => ({ id }), (id) => `worker ${callsign(id)}`)))
          }
          for (const { id } of plan.logs) await archiveLog(paths, id)
          const streams: string[] = []
          for (const { file } of plan.streams) {
            if (await archiveMonth(file)) streams.push(file)
            else skipped.push(`stream ${file}: archived by another floor's Tidy meanwhile`)
          }
          const x: Replies['tidy']['x'] = {}
          for (const [cap, keys] of Object.entries(plan.x ?? {})) {
            const [answer] = await chains.raiseTo('tower/tidy.apply', cap, { project: projectId, keys }, within)
            x[cap] = !answer
              ? { code: 'refused', message: `${cap} is off on ${projectId}` }
              : answer.ok
                ? (answer.answer as { done: string[]; skipped: string[] })
                : { code: answer.code, message: answer.cap === cap ? answer.message : `${answer.cap}'s link around tower/tidy.apply refused: ${answer.message}` }
          }
          return { t: 'tidied', removed, deleted, reaped: reaped.map((r) => r.pid), killed, skipped, archived: plan.logs.map((l) => l.id), streams, ...(plan.x && { x }) }
        } finally {
          release()
        }
      })

    const HANDLERS: { [R in Verb]: (input: RouteInput[R], caller: Caller) => Answer | Promise<Answer> } = {
      ...messaging.verbs,
      spawn: ({ project, cwd, cut, callsign, runtime = 'claude', model, effort, prompt: typed, skill, command, x, startedFrom, by, hire }, caller) => {
        const fields = spawnFields(project, x ?? {})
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
      keys: ({ id, data, by }) => keys(id, data, by),
      submit: ({ id, text, by }) => submit(id, text, by),
      'submit/at-prompt': ({ id, text, by }) => submitAtPrompt(id, text, by),
      'submit/after-clear': ({ id, text, by }) => submitAfterClear(id, text, by),
      'ask/answer': ({ id, call, answer, by }) => answerAsk(id, call, answer, by),
      'ask/trust': ({ id, by }) => trust(id, by),
      resize: ({ id, cols, rows }) => withSession(id, () => host({ t: 'resize', id, cols, rows })),
      kill: ({ id, by }) => kill(id, by),
      'let-go': ({ id }) => letGo(id),
      'viewer/active': ({ viewer }) => viewerActive(viewer),
      'viewer/selected': ({ viewer, id }) => viewerSelected(viewer, id),
      fact: logFact,
      'extension/restart': async ({ id }) => {
        const view = await holder.restart(id)
        return view ? { t: 'restarted', state: view.state } : apiError('not_found', `No extension "${id}": \`tower extensions\` lists them`)
      },
      reap: ({ id }) => reapSession(id),
      'reap/process': ({ id, pid }) => reapProcess(id, pid),
      open: ({ dir }) => openDir(dir),
      reveal: ({ path: target }) => onPath(target, reveal),
      edit: ({ path: target, line }) =>
        onPath(target, (file) => (line === undefined ? inEditor('open', { path: file }) : inEditor('goto', { path: file, line: String(line) }))),
      upload: ({ name, data }) => {
        const bytes = Buffer.from(data, 'base64')
        const refusal = uploadRefusal(name, bytes.length)
        return refusal ? apiError('invalid', refusal) : { t: 'uploaded', path: writeUpload(bytes, extOf(name)) }
      },
      'shell/spawn': ({ project, cwd }) => terms({ t: 'spawn', project, cwd, ...SHELL_SIZE }),
      'shell/keys': ({ id, data }) => terms({ t: 'write', id, data }),
      'shell/resize': ({ id, cols, rows }) => terms({ t: 'resize', id, cols, rows }),
      'shell/kill': ({ id }) => terms({ t: 'kill', id }),
      'job/start': ({ argv, cwd, env, label }, caller) => jobs({ t: 'start', argv, cwd, env, label, owner: ownerOf(caller) }),
      'job/cancel': ({ id }, caller) => jobs({ t: 'cancel', id, by: ownerOf(caller) }),
      'collection/create': (input) =>
        inCollection(input.project, input.collection, () => ({
          t: 'created',
          ...createItem(paths, input.project, input.collection, input.name, input.ext, 'data' in input ? Buffer.from(input.data, 'base64') : input.content),
        })),
      'collection/write': ({ project, collection, id, content, modifiedAt }) => writeTo(project, collection, id, content, modifiedAt),
      'collection/restore': ({ project, collection, id, content }) =>
        inCollection(project, collection, () => {
          const modifiedAt = restoreItem(paths, project, collection, id, content)
          return modifiedAt === undefined ? apiError('refused', `${project}/${collection} already holds an item "${id}"`) : { t: 'created', id, modifiedAt }
        }),
      'config/add': ({ key, value }) => configEdited({ t: 'add', key, value }),
      'config/append': ({ key, value }) => configEdited({ t: 'append', key, value }),
      'config/set': ({ key, value, was }) => configEdited({ t: 'set', key, value, was }),
      'config/remove': ({ key, was }) => configEdited({ t: 'remove', key, was }),
      'collection/delete': ({ project, collection, id }) => toItem(project, collection, id, () => (deleteItem(paths, project, collection, id), OK)),
      'worktree/recut': ({ project, name }) =>
        onWorktrees(project, async (p, config) => (await recutWorktree(p, project, worktreesConfig(config, project).links, name, occupants()), OK)),
      'worktree/prune': ({ project, name }) => onWorktrees(project, async (p) => ({ ...OK, ...keptOf(await pruneWorktree(p, project, name, occupants())) })),
      'worktree/remove': ({ project, name }) => onWorktrees(project, async (p) => ({ ...OK, ...keptOf(await removeWorktree(p, project, name, occupants())) })),
      'worktree/discard': discardWorktree,
      'branch/recut': ({ project, name }) =>
        onWorktrees(project, async (p, config) => (await recutBranch(p, project, worktreesConfig(config, project).links, name), OK)),
      'branch/delete': ({ project, name }) => onWorktrees(project, async (p) => ({ ...OK, ...keptOf(await deleteBranch(p, project, name)) })),
      tidy: ({ project, plan }, caller) => tidyProject(project, plan, caller),
    }

    /** A core verb: its input parsed by its schema, handled with its caller, and its reply checked against its schema. */
    const callCore = async (verb: string, input: unknown, caller: Caller): Promise<Answer> => {
      if (!isVerb(verb)) return apiError('not_found', `No verb "${verb}"`)
      const parsed = ROUTES[verb].input.safeParse(input)
      if (!parsed.success) return apiError('invalid', refusal(ROUTES[verb].input, parsed.error))
      const answer = await (HANDLERS[verb] as (input: unknown, caller: Caller) => Answer | Promise<Answer>)(parsed.data, caller)
      return answer.t === 'error' ? answer : ROUTES[verb].reply.parse(answer)
    }

    const extension = extensionCalls(holder, readConfig, (id) => {
      const session = system.session(id)
      return session && placedOn(readConfig())(session).header.project
    })
    const chains = chainCalls(holder, readConfig, hookDeadline)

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

    return { call, read, raise: chains.raise, readAt, deprecationOf: extension.deprecationOf, stop }
  },
  halt: ({ stop }) => stop(),
})
export type DispatchResource = StartedResource<typeof dispatch>