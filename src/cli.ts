/**
 * `tower`, the one command for the user and the workers. Its verbs are a table (`src/cli-verbs.ts`); the user's,
 * read from the system root and sent to the daemons, run here, the workers' in `src/directory.ts`.
 */
import { existsSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { openApp } from './app.ts'
import { attach } from './attach.ts'
import { codexSession } from './codex-session.ts'
import { CliError, isSandboxed, reported, sandboxRefused } from './cli-error.ts'
import { CLI_VERBS, helpLines, movedLine, unknownLine, usageLine, verbNamed, type CliVerb, type Run, type VerbName, type VerbOf } from './cli-verbs.ts'
import { readStdin, textOnStdin, WORKER_RUNS, wordOwners } from './directory.ts'
import { checkConfigFile, CONFIG_DOCS, problemLines } from './config-check.ts'
import { configErrorFix, configReplyLine, parseConfigArgs, resolveConfigValue, type ConfigReply } from './config-cli.ts'
import { configValueAt } from './config-edit.ts'
import { doctor, verdictLines } from './doctor.ts'
import { init } from './init.ts'
import { writeTypes } from './types.ts'
import { update } from './update.ts'
import { foldLog } from './checkpoints.ts'
import { notHere, notHereLine } from './checkouts.ts'
import { bringAllDown, bringAllUp, checkoutHere, daemons, daemonsNamed, isNoHost, liveIds, hostRequest, reap, resourcesOf, runningCheckouts, RESTART_ENDS, staleCode, staleWords } from './machine.ts'
import { runningNamed } from './bridge/chains.ts'
import { conversationsOf, latestSaved } from './bridge/conversation.ts'
import { KILLED_BY, type Session } from './bridge/facts.ts'
import { towerFact } from './bridge/events.ts'
import type { Resource } from './bridge/resources.ts'
import { frameRows, lastFrame, screenAt } from './bridge/screen.ts'
import { withLiveness } from './bridge/status.ts'
import { callsignsOf, towerPort, towerUrl, type Config, type SessionLog } from './shared/model.ts'
import { callerHeaders, isApiError, type ApiError } from './shared/api.ts'
import { readConfig } from './system.ts'
import { span } from './shared/format.ts'
import { CARRY_ON } from './shared/launch.ts'
import { configPath, systemPaths } from './shared/paths.ts'
import { pairedHeadOf, readScreen } from './split.ts'
import { openingLine } from './shared/head.ts'
import { launchOf } from './shared/launch.ts'
import { everyEvent, isArchived, logFileOf, logFilesIn, readLog } from './tail.ts'
import type { FromHost, ToHost } from './shared/protocol.ts'

const paths = systemPaths(configPath())

/** A request to the host, which can only fail to arrive by the host not running. */
const fromHost = <T>(request: Promise<T>): Promise<T> =>
  request.catch((err) => {
    if (isNoHost(err)) throw new CliError(`No host answers at ${paths.control}`, 'tower up')
    throw err
  })

const request = (msg: ToHost) => fromHost(hostRequest(paths, msg))

/** The log of a session the user named: a name no session has is a usage slip. */
const sessionLogFile = (verb: VerbName, id: string | undefined): string => {
  if (!id) throw new CliError(`Usage: tower ${verb} <id>`, '`tower ls` lists every session by its id')
  const file = logFileOf(paths, id)
  if (!existsSync(file)) throw new CliError(`No session "${id}" in ${paths.sessions}`, '`tower ls` lists every session by its id')
  return file
}

/**
 * Why a past moment of a session whose screen recording Tidy trimmed can't be replayed (`screen_trimmed`), led by
 * what the worker is for as its log says it: its launch prompt's opening line, else its first prompt's.
 */
const screenTrimmed = (file: string, trimmed: string): CliError => {
  const { header, facts } = foldLog(paths.cache, file)!.session
  const title = openingLine(launchOf(header.argv).prompt) ?? facts.conversations.find((c) => c.opening)?.opening ?? header.id
  return new CliError(
    `The screen recording of ${title} was trimmed by Tidy on ${trimmed.slice(0, 10)} (retention.screenDays); only its last screen is kept (screen_trimmed)`,
    `\`tower screen ${header.id}\` prints that last screen`,
  )
}

const readSessionLog = (verb: VerbName, id: string | undefined): SessionLog => readLog(sessionLogFile(verb, id), everyEvent).log

const counted = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** What a config check found nothing wrong with, so a pass says what it covered. */
const checkedSummary = (config: Config): string => {
  const projects = Object.values(config.projects)
  return `${counted(projects.length, 'project', 'projects')} and ${counted(projects.reduce((n, p) => n + (p.shelf?.length ?? 0), 0), 'shelf entry', 'shelf entries')} checked, each directory and html page found`
}

const readSessions = (): Session[] =>
  logFilesIn(readdirSync(paths.sessions))
    .sort()
    .flatMap((file) => foldLog(paths.cache, path.join(paths.sessions, file))?.session ?? [])

const summary = (running: Resource[]): string => {
  if (!running.length) return ''
  const orphans = running.filter((r) => r.orphan).length
  const ports = running.flatMap((r) => r.ports.map((port) => `:${port}`))
  return [`${running.length} running`, orphans ? `(${orphans} orphaned)` : '', ...ports].filter(Boolean).join(' ')
}

const print = (reply: FromHost) => {
  if (reply.t === 'error') throw new CliError(reply.message)
  if (reply.t === 'spawned') console.log(reply.id)
  if (reply.t === 'live') console.log(reply.ids.join('\n'))
}

/** A request to the running tower, refused with `tower up` when nothing listens, and named when a sandbox stops it. */
const towerFetch = async (route: string, init?: RequestInit): Promise<Response> => {
  const tower = towerUrl(readConfig(paths.config))
  return fetch(`${tower}${route}`, {
    ...init,
    headers: { ...(init?.method === 'POST' ? { origin: tower, 'content-type': 'application/json' } : {}), ...callerHeaders(process.env.TOWER_SESSION_ID), ...init?.headers },
  }).catch((err) => {
    if (err.cause?.code === 'ECONNREFUSED') throw new CliError(`The tower is not running: no tower answers at ${tower}`, 'tower up')
    if (isSandboxed(err)) throw sandboxRefused(tower)
    throw err
  })
}

/** The running session `id` names: itself, or the running worker of that callsign; else `id` as given, for the verb to refuse. */
const runningTarget = (live: Set<string>, id: string) => (live.has(id) ? id : (runningNamed(readSessions(), live, id, callsignsOf(readConfig(paths.config)))?.header.id ?? id))

/** A verb asked of the tower, which builds every session's launch and holds its callsigns and conversations. */
const towerCommand = async (verb: 'spawn' | 'resume' | 'submit' | 'submit/follow-up' | 'interrupt', body: unknown): Promise<FromHost> => (await towerFetch(`/${verb}`, { method: 'POST', body: JSON.stringify(body) })).json()

/** Parses a tower HTTP response as JSON, turning a non-JSON reply (such as another service on `port`) into a CliError. */
const readTowerJson = async (res: Response, what: string): Promise<unknown> => {
  const text = await res.text()
  try {
    return JSON.parse(text)
  } catch {
    throw new CliError(`The tower answered non-JSON (HTTP ${res.status}) for ${what}`, 'check `port` in config.json and run `tower doctor`')
  }
}

/** Reads the config from the running tower (`GET /config`). */
const readTowerConfig = async (): Promise<Config> => {
  if (!existsSync(paths.config)) throw new CliError(`No config at ${paths.config}`, 'tower init [hub] [repos...]: a first project from a directory')
  const res = await towerFetch('/config')
  const body = await readTowerJson(res, 'GET /config')
  if (!res.ok || isApiError(body))
    throw new CliError(`The tower couldn't read the config: ${isApiError(body) ? body.message : `HTTP ${res.status}`}`, '`tower config check` lists every problem in the config')
  return body as Config
}

/** Sends one checked config edit to the running tower. */
const postTowerConfig = async (verb: 'config/add' | 'config/append' | 'config/set' | 'config/remove', body: unknown): Promise<ConfigReply | ApiError> => {
  if (!existsSync(paths.config)) throw new CliError(`No config at ${paths.config}`, 'tower init [hub] [repos...]: a first project from a directory')
  const res = await towerFetch(`/${verb}`, { method: 'POST', body: JSON.stringify(body) })
  const reply = await readTowerJson(res, `POST /${verb}`)
  if (!res.ok && !isApiError(reply)) throw new CliError(`The tower answered HTTP ${res.status} for ${verb}`, '`tower doctor` checks the running tower')
  return reply as ConfigReply | ApiError
}


const FORCE = '--force'

/** Bare `tower down` ends every session: while one is mid-turn it says who, and takes `--force` to go on. */
const refuseCuttingOff = async () => {
  const live = await liveIds(paths)
  if (!live.size) return
  const midTurn = [...live].flatMap((id) => foldLog(paths.cache, logFileOf(paths, id))?.session ?? []).filter(({ facts }) => facts.turnStartedAt !== undefined)
  if (!midTurn.length) return
  const callsignOf = callsignsOf(readConfig(paths.config))
  throw new CliError(
    `tower down would end every session, cutting off ${midTurn.map((s) => callsignOf(s.header.id)).join(', ')} mid-turn`,
    `\`tower down tower && tower up tower\` restarts the tower alone and ends no session; \`tower down ${FORCE}\` stops everything now`,
  )
}

const USER_RUNS: Record<VerbOf<'user'>, Run> = {
  init: async (args) => {
    const [hub = process.cwd(), ...repos] = args
    const config = await init(paths.config, hub, repos)
    console.log(`Wrote ${paths.config}:\n${JSON.stringify(config, null, 2)}\n\nNext: tower doctor, then tower up. docs/config.md documents the rest of the config.\nThen ask any worker: "give me a tour of the tower".`)
  },
  doctor: async ([all]) => {
    if (all !== undefined && all !== '--all') throw new CliError(usageLine('doctor'))
    const verdicts = await doctor(paths, all === '--all')
    console.log(verdictLines(verdicts).join('\n'))
    if (verdicts.some((v) => v.level === 'fail')) process.exitCode = 1
  },
  up: async (args) => {
    const port = towerPort(readConfig(paths.config))
    const brought = await bringAllUp(daemonsNamed(paths, port, args))
    for (const [daemon, answer] of brought) console.log(`${daemon.name}: ${answer} · ${daemon.where} · log ${daemon.log}`)
    const all = daemons(paths, port)
    const running = await runningCheckouts(all)
    const here = checkoutHere()
    const elsewhere = notHere(running, here)
    if (elsewhere.length) console.error(`tower: ${notHereLine(elsewhere, here)}`)
    const startedHere = new Set(brought.flatMap(([daemon, answer]) => (answer === 'started' ? [daemon.name] : [])))
    for (const r of running) {
      if (r.t !== 'read' || startedHere.has(r.name)) continue
      const stale = await staleCode(all.find((d) => d.name === r.name)!, r.checkout)
      if (stale) console.error(`${r.name}: runs other code than ${r.checkout} holds now (${staleWords(stale)}): \`tower down ${r.name} && tower up ${r.name}\` restarts it, which ends ${RESTART_ENDS[r.name]}`)
    }
  },
  down: async (args) => {
    const forced = args.length === 1 && args[0] === FORCE
    if (!args.length) await refuseCuttingOff()
    for (const [daemon, result] of await bringAllDown(daemonsNamed(paths, towerPort(readConfig(paths.config)), forced ? [] : args))) {
      if (result instanceof Error) {
        console.error(result.message)
        process.exitCode = 1
      } else console.log(`${daemon.name}: ${result}`)
    }
  },
  update: () => update(paths),
  spawn: async ([project, ...rest]) => {
    const { values, positionals } = parseArgs({
      args: rest,
      allowPositionals: true,
      options: { cwd: { type: 'string' }, callsign: { type: 'string' }, model: { type: 'string' }, effort: { type: 'string' } },
    })
    if (!project) throw new CliError(usageLine('spawn'))
    const prompt = positionals.join(' ') || undefined
    print(await towerCommand('spawn', { project, ...values, prompt }))
  },
  resume: async ([id, ...rest]) => {
    const { values } = parseArgs({ args: rest, options: { 'carry-on': { type: 'boolean' } } })
    const prompt = values['carry-on'] ? CARRY_ON : undefined
    const log = readSessionLog('resume', id)
    const conversation = latestSaved(conversationsOf(log))
    if (!conversation) throw new CliError(`Session "${id}" never started a conversation: nothing to resume`)
    print(await towerCommand('resume', { id: log.header.id, conversation: conversation.id, prompt }))
  },
  submit: async ([id, ...rest]) => {
    if (!id || !rest.length) throw new CliError(usageLine('submit'))
    print(await towerCommand('submit', { id, text: rest.join(' '), by: process.env.TOWER_SESSION_ID }))
  },
  'follow-up': async ([id, ...rest]) => {
    if (!id || !rest.length) throw new CliError(usageLine('follow-up'))
    print(await towerCommand('submit/follow-up', { id: runningTarget(await liveIds(paths), id), text: rest.join(' '), by: process.env.TOWER_SESSION_ID }))
  },
  interrupt: async ([id]) => {
    if (!id) throw new CliError(usageLine('interrupt'))
    print(await towerCommand('interrupt', { id: runningTarget(await liveIds(paths), id), by: process.env.TOWER_SESSION_ID }))
  },
  kill: async ([id]) => {
    if (!id) throw new CliError(usageLine('kill'))
    const by = process.env.TOWER_SESSION_ID
    const live = await liveIds(paths)
    const target = runningTarget(live, id)
    if (live.has(target)) print(await request({ t: 'fact', id: target, fact: towerFact(KILLED_BY, by ? { by } : {}) }))
    print(await request({ t: 'kill', id: target }))
  },
  live: async () => print(await request({ t: 'live' })),
  ls: async () => {
    const live = await liveIds(paths)
    const running = await resourcesOf()
    for (const { header, facts } of readSessions()) {
      const { status, since } = withLiveness(facts.state, header.id, live)
      const entered = header.startedAt + since * 1000
      const own = running.filter((r) => r.session === header.id)
      const word = facts.broken ? 'broken' : status
      const why = facts.broken && `its log breaks at ${facts.broken.at}s: ${facts.broken.message}`
      console.log([header.id, header.project.padEnd(8), word.padEnd(11), `for ${span(Date.now() - entered)}`.padEnd(11), summary(own), why].filter(Boolean).join('  ').trimEnd())
    }
  },
  ps: async () => {
    for (const r of await resourcesOf()) {
      const ports = r.ports.map((port) => `:${port}`).join(' ')
      console.log([r.session, String(r.pid).padStart(6), (r.orphan ? 'orphan' : '').padEnd(6), ports.padEnd(12), r.command].join('  '))
    }
  },
  reap: async ([id]) => {
    if (id !== undefined) sessionLogFile('reap', id)
    const live = await liveIds(paths)
    // The machine's processes carry the sessions of every system root on it: only this root's are its to end.
    const ours = (r: Resource) => existsSync(logFileOf(paths, r.session))
    const doomed = (await resourcesOf()).filter((r) => (id === undefined ? ours(r) && !live.has(r.session) : r.session === id))
    for (const r of reap(doomed)) console.log([r.session, String(r.pid).padStart(6), r.command].join('  '))
  },
  attach: async ([id]) => {
    sessionLogFile('attach', id)
    await fromHost(attach(paths, id))
  },
  screen: async ([id, seconds]) => {
    const file = sessionLogFile('screen', id)
    const head = isArchived(file) ? pairedHeadOf(file) : undefined
    if (head?.frame) {
      if (seconds !== undefined) throw screenTrimmed(file, head.trimmed!)
      console.log((await frameRows(head.frame)).join('\n'))
      return
    }
    const { log } = readScreen(file)
    const rows = seconds === undefined ? await screenAt(lastFrame(log)) : await screenAt(log, Number(seconds))
    console.log(rows.join('\n'))
  },
  app: async () => console.log(await openApp(paths)),
  codex: (args) => codexSession(args),
  types: async ([dir]) => {
    if (!dir) throw new CliError(usageLine('types'))
    if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) throw new CliError(`No folder at ${dir}`, 'name an extension\'s folder: `tower types .` from inside it')
    console.log(writeTypes(paths.cache, path.resolve(dir)).join('\n'))
  },
  config: async (args) => {
    const parsed = parseConfigArgs(args)
    if (parsed.t === 'help') {
      console.log(parsed.usage)
      return
    }
    if (parsed.t === 'bad') throw new CliError(parsed.message, parsed.fix)
    if (parsed.t === 'check') {
      if (!existsSync(paths.config)) throw new CliError(`No config at ${paths.config}`, 'tower init [hub] [repos...]: a first project from a directory')
      const problems = checkConfigFile(paths.config)
      const fails = problems.filter((p) => p.level === 'fail').length
      console.log([`${paths.config}: ${fails ? `${fails} problem${fails === 1 ? '' : 's'} the tower can't take` : `the tower takes it, ${checkedSummary(readConfig(paths.config))}`}${problems.length > fails ? `, ${problems.length - fails} key${problems.length - fails === 1 ? '' : 's'} it ignores` : ''}.`, ...problemLines(problems), `Every key is documented in ${CONFIG_DOCS}. The tower reads the file again on every change, so an edit needs no restart, but for port.`].join('\n'))
      if (fails) process.exitCode = 1
      return
    }
    if (parsed.t === 'get') {
      const config = await readTowerConfig()
      if (!parsed.target) {
        console.log(JSON.stringify(config, null, 2))
        return
      }
      const found = configValueAt(config, parsed.target.key)
      if (isApiError(found)) throw new CliError(found.message, configErrorFix(found.code, parsed.target, CONFIG_DOCS))
      console.log(JSON.stringify(found.value, null, 2))
      return
    }
    const verb = `config/${parsed.t}` as const
    let payload: unknown
    if (parsed.t === 'remove') {
      payload = { key: parsed.target.key, was: parsed.was }
    } else {
      const raw = parsed.rawValue ?? (textOnStdin() ? await readStdin() : undefined)
      const resolved = resolveConfigValue(raw, parsed.t)
      if (!resolved.ok) throw new CliError(resolved.message, resolved.fix)
      payload = parsed.t === 'set' ? { key: parsed.target.key, value: resolved.value, was: parsed.was } : { key: parsed.target.key, value: resolved.value }
    }
    const reply = await postTowerConfig(verb, payload)
    if (isApiError(reply)) throw new CliError(`The tower refused ${verb}: ${reply.message}`, configErrorFix(reply.code, parsed.target, CONFIG_DOCS))
    console.log(configReplyLine(reply, parsed.target.key))
  },
}

const RUNS: Record<VerbName, Run> = { ...USER_RUNS, ...WORKER_RUNS }

const isHelp = (word: string | undefined) => word === '--help' || word === '-h'

const main = async ([name, ...args]: string[]): Promise<void> => {
  if (name === undefined || isHelp(name)) {
    console.log(helpLines().join('\n'))
    return
  }
  const verb = verbNamed(name)
  if (!verb) {
    const owners = await wordOwners()
    const moved = owners && movedLine(name, owners)
    if (moved) throw new CliError(moved.message, moved.fix)
    throw new CliError(unknownLine(name), '`tower --help` says what each takes and does; the tower:handbook skill says what each is for')
  }
  if (isHelp(args[0]) && !(CLI_VERBS[verb] as CliVerb).ownHelp) {
    console.log(usageLine(verb))
    return
  }
  await RUNS[verb](args)
}

/** A reader that closed its end early (`tower read <tag> | head -1`) has all it asked for. */
process.stdout.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code !== 'EPIPE') throw err
  process.exit(0)
})

await main(process.argv.slice(2)).catch(reported)
