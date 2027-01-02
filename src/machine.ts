/** The machine outside the logs: the host's live sessions, the terms daemon's shells, the jobs daemon's jobs, processes, git remotes, and the editor. */
import { execFile, execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { closeSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, renameSync, rmSync, statfsSync, statSync, type Stats, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { CliError } from './cli-error.ts'
import type { DaemonCheckout } from './checkouts.ts'
import { servedCode } from './served-code.ts'
import { run as runGit } from './git.ts'
import { footprints, type Daemons, type Footprint } from './bridge/footprints.ts'
import type { Memory } from './bridge/memory.ts'
import { parseListening, parseProcesses, registrationFile, resources, sessionClaudes, type Peer, type Process, type Resource } from './bridge/resources.ts'
import { connectHost, connectJobs, connectTerms } from './shared/client.ts'
import { withoutParentSession } from './shared/env.ts'
import { platform } from './platform.ts'
import type { SystemPaths } from './shared/model.ts'
import type { BoardMsg } from './shared/shelf-page.ts'
import { systemPaths } from './shared/paths.ts'
import { readStamps } from './shared/versions.ts'
import { answers } from './shared/socket.ts'
import { promptPastes, SUBMIT_KEY, type FromHost, type HostLive, type ToHost } from './shared/protocol.ts'
import type { FromJobs, HeldJob, ToJobs } from './shared/jobs.ts'
import type { FromTerms, Shell, ToTerms } from './shared/terms.ts'
import { messages } from './sse.ts'

export const hostRequest = async (paths: SystemPaths, msg: ToHost): Promise<FromHost> => {
  const host = await connectHost(paths.control)
  const reply = await host.request(msg)
  host.close()
  return reply
}

/** Writes each chunk to a session's PTY in order, each once the host has written the one before. */
const writeAll = async (paths: SystemPaths, id: string, chunks: string[]): Promise<FromHost> => {
  const host = await connectHost(paths.control)
  try {
    for (const data of chunks) {
      const reply = await host.request({ t: 'write', id, data })
      if (reply.t === 'error') return reply
    }
    return { t: 'ok' }
  } finally {
    host.close()
  }
}

/** Types `text` into a session's composer as the user would, in pastes small enough to land as typed text (`promptPastes`). */
export const typeText = (paths: SystemPaths, id: string, text: string): Promise<FromHost> => writeAll(paths, id, promptPastes(text))

/** Submits what the session's composer holds. */
export const pressSubmit = (paths: SystemPaths, id: string): Promise<FromHost> => writeAll(paths, id, [SUBMIT_KEY])

/** What a request to a socket nobody listens on, or whose server went away mid-request, fails with. */
const NO_HOST = new Set(['ENOENT', 'ECONNREFUSED', 'ECONNRESET', 'EPIPE'])

/** Whether a request failed because nothing listens on the daemon's socket. */
export const isNoHost = (err: unknown): boolean => NO_HOST.has(((err as Error).cause as NodeJS.ErrnoException | undefined)?.code ?? '')

/** `undefined` when no host is running. */
export const hostLive = async (paths: SystemPaths): Promise<HostLive | undefined> => {
  try {
    const reply = await hostRequest(paths, { t: 'live' })
    if (reply.t !== 'live') throw new Error(`Unexpected reply to live: ${JSON.stringify(reply)}`)
    return { ids: new Set(reply.ids), protocol: reply.protocol }
  } catch (err) {
    if (isNoHost(err)) return undefined
    throw err
  }
}

export const termsRequest = async (paths: SystemPaths, msg: ToTerms): Promise<FromTerms> => {
  const terms = await connectTerms(paths.terms)
  const reply = await terms.request(msg)
  terms.close()
  return reply
}

/** `undefined` when no terms daemon is running. */
export const termsShells = async (paths: SystemPaths): Promise<Shell[] | undefined> => {
  try {
    const reply = await termsRequest(paths, { t: 'list' })
    if (reply.t !== 'shells') throw new Error(`Unexpected reply to list: ${JSON.stringify(reply)}`)
    return reply.shells
  } catch (err) {
    if (isNoHost(err)) return undefined
    throw err
  }
}

export const jobsRequest = async (paths: SystemPaths, msg: ToJobs): Promise<FromJobs> => {
  const jobs = await connectJobs(paths.jobsSocket)
  const reply = await jobs.request(msg)
  jobs.close()
  return reply
}

/** The jobs the jobs daemon holds; `undefined` when none is running. */
export const heldJobs = async (paths: SystemPaths): Promise<HeldJob[] | undefined> => {
  try {
    const reply = await jobsRequest(paths, { t: 'list' })
    if (reply.t !== 'jobs') throw new Error(`Unexpected reply to list: ${JSON.stringify(reply)}`)
    return reply.jobs
  } catch (err) {
    if (isNoHost(err)) return undefined
    throw err
  }
}

/** With no host running, nothing is live. */
export const liveIds = async (paths: SystemPaths): Promise<Set<string>> => (await hostLive(paths))?.ids ?? new Set()

/** The full environment of every process runs to hundreds of KB. */
const run = async (file: string, args: string[]): Promise<string> =>
  (await promisify(execFile)(file, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })).stdout

/** lsof exits 1 when nothing is listening. */
const listeningSockets = async (): Promise<string> => {
  try {
    return await run('lsof', ['-nP', '-iTCP', '-sTCP:LISTEN', '-F', 'pn'])
  } catch (err) {
    if ((err as { code?: unknown }).code === 1) return ''
    throw err
  }
}

const HOST_SCRIPT = 'src/host/main.ts'

/** A detached host from another checkout also owns a process tree. Its dated log import identifies the tower. */
const runsHost = ({ command }: Process) =>
  command.endsWith(`/${HOST_SCRIPT}`) && (command.endsWith(path.join(REPO, HOST_SCRIPT)) || / --import file:\/\/\S+\/src\/dated-log\.ts \//.test(command))

export type ProcessScan = { procs: Process[]; hosts: Set<number> }

export const scanProcesses = async (): Promise<ProcessScan> => {
  const procs = parseProcesses(...(await Promise.all([run('ps', ['-A', '-ww', '-o', 'pid=,ppid=,rss=,%cpu=,command=']), run('ps', ['-A', '-ww', platform().psEnvironment, '-o', 'pid=,command='])])))
  return { procs, hosts: new Set(procs.filter(runsHost).map((proc) => proc.pid)) }
}

export const resourcesIn = async ({ procs, hosts }: ProcessScan): Promise<Resource[]> => resources(procs, parseListening(await listeningSockets()), hosts)

export const resourcesOf = async (): Promise<Resource[]> => resourcesIn(await scanProcesses())

/** No file, no dir or no access: the config dir is the user's, not the tower's to fail on. */
const UNREGISTERED = new Set(['ENOENT', 'ENOTDIR', 'EACCES'])

/**
 * A Claude registers once it is up and takes its file with it when it exits, so a missing file is a Claude not
 * named yet. A broken file, or a relative config dir (Claude's own cwd is unknown here), names no one.
 */
export const registeredName = (file: string): string | undefined => {
  if (!path.isAbsolute(file)) return undefined
  try {
    return JSON.parse(readFileSync(file, 'utf8')).name
  } catch (err) {
    if (err instanceof SyntaxError || UNREGISTERED.has((err as NodeJS.ErrnoException).code ?? '')) return undefined
    throw err
  }
}

export const peersIn = ({ procs, hosts }: ProcessScan): Peer[] =>
  sessionClaudes(procs, hosts).flatMap((claude) => {
    const name = registeredName(registrationFile(claude, os.homedir()))
    return name === undefined ? [] : [{ session: claude.session, name }]
  })

/**
 * This system's daemons among the processes, by the pid `tower up` wrote for each, while that pid still runs the
 * daemon's script: pids are reused.
 */
const daemonsIn = (paths: SystemPaths, procs: Process[]): Daemons => {
  const byPid = new Map(procs.map((proc) => [proc.pid, proc]))
  const scripts = [['host', paths.hostPid, HOST_SCRIPT], ['terms', paths.termsPid, TERMS_SCRIPT], ['jobs', paths.jobsPid, JOBS_SCRIPT], ['tower', paths.towerPid, TOWER_SCRIPT]] as const
  return new Map(
    scripts.flatMap(([name, file, script]) => {
      if (!existsSync(file)) return []
      const pid = Number(readFileSync(file, 'utf8'))
      return byPid.get(pid)?.command.includes(script) ? [[pid, name] as const] : []
    }),
  )
}

/** A volume by the dirs on it, in bytes: what is free to the user and its size. */
export type Volume = { dirs: string[]; free: number; size: number }

/** The volumes the dirs are on, each once, in the order of the first dir on each; a dir that is gone is left out. */
export const volumesOf = (dirs: string[]): Volume[] => {
  const on = Map.groupBy(
    dirs.filter((dir) => existsSync(dir)),
    (dir) => statSync(dir).dev,
  )
  return [...on.values()].map((group) => {
    const { bavail, blocks, bsize } = statfsSync(group[0]!)
    return { dirs: group, free: bavail * bsize, size: blocks * bsize }
  })
}

/** The machine as one read finds it: its memory, the volumes of `dirs`, and whose its processes' memory and CPU are. */
export type MachineReading = { memory: Memory; volumes: Volume[]; footprints: Footprint[]; processes: number }

/** Whose the scanned processes' memory and CPU are, this system's daemons found by their pid files. */
export const footprintsIn = (paths: SystemPaths, { procs }: ProcessScan): Footprint[] => footprints(procs, daemonsIn(paths, procs))

export const readMachine = async (paths: SystemPaths, dirs: string[]): Promise<MachineReading> => {
  const [scan, memory] = await Promise.all([scanProcesses(), platform().memory()])
  return { memory, volumes: volumesOf(dirs), footprints: footprintsIn(paths, scan), processes: scan.procs.length }
}

/** Sends each process SIGTERM and returns the ones signalled: a process that exited since it was listed is skipped. */
export const reap = (doomed: Resource[]): Resource[] =>
  doomed.filter((r) => {
    try {
      process.kill(r.pid, 'SIGTERM')
      return true
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ESRCH') return false
      throw err
    }
  })

/**
 * `git@github.com:org/repo.git` and `https://user:token@github.com/org/repo.git` → `https://github.com/org/repo`; a
 * remote on this machine, a path or `file://`, has no web page.
 */
const webUrl = (remote: string): string | undefined => {
  const scp = /^[\w.-]+@([^:/]+):(.+)$/.exec(remote)
  if (!scp && !URL.canParse(remote)) return undefined
  const url = new URL(scp ? `https://${scp[1]}/${scp[2]}` : remote)
  return url.protocol === 'file:' ? undefined : `https://${url.hostname}${url.pathname.replace(/\.git$/, '')}`
}

/** `git config --get` exits 1 when the key is unset, inside a repository or not. */
const NO_REMOTE = 1

/** The web page of the repository's `origin` remote; `undefined` when it has none or the dir is no repository. */
export const originUrl = async (dir: string): Promise<string | undefined> => {
  const r = await runGit(dir, ['config', '--get', 'remote.origin.url'])
  if (r.code === NO_REMOTE) return undefined
  if (r.code !== 0) throw new Error(`git config --get remote.origin.url in ${dir}: ${r.stderr.trim()}`)
  return webUrl(r.stdout.trim())
}

/** Reveals `target` in the desktop's file manager, opening its containing folder on plain Linux. */
export const reveal = (target: string): Promise<void> => platform().reveal(target)

/**
 * Where files handed to a browser page land (`upload`): the user's own folder in the machine's temp folder, which the
 * machine clears, not the tower. On Linux the temp folder is every account's `/tmp`, so the folder is the user's alone:
 * one another account made first, or a link, is refused, never written into.
 */
const uploadsPath = (): string => path.join(os.tmpdir(), `tower-uploads-${process.getuid!()}`)

/** Whether `file` is one a browser page handed the tower (`writeUpload`). */
export const isUpload = (file: string): boolean => path.dirname(file) === uploadsPath()

const checkUploadsDir = (dir: string, at: Stats): void => {
  if (!at.isDirectory() || at.uid !== process.getuid!() || (at.mode & 0o077) !== 0)
    throw new Error(`${dir} is not a folder only this user can reach: remove it, and the tower makes it again`)
}

/** Only a completed upload in this user's private folder, never a link or a write in progress. */
export const uploadedFile = (name: string): string | undefined => {
  if (!/^[a-f0-9]{16}(?:\.[a-z0-9]+)?$/.test(name)) return
  const dir = uploadsPath()
  const at = lstatSync(dir, { throwIfNoEntry: false })
  if (!at) return
  checkUploadsDir(dir, at)
  const file = path.join(dir, name)
  if (lstatSync(file, { throwIfNoEntry: false })?.isFile()) return file
}

/** Writes `bytes` to the uploads folder, named by their hash and `ext`, and answers the file's path. Written aside and renamed in, so a reader never sees half a file. */
export const writeUpload = (bytes: Buffer, ext: string): string => {
  const dir = uploadsPath()
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  checkUploadsDir(dir, lstatSync(dir))
  const file = path.join(dir, `${createHash('sha256').update(bytes).digest('hex').slice(0, 16)}${ext && `.${ext}`}`)
  const aside = `${file}.${process.pid}.${Date.now()}`
  writeFileSync(aside, bytes, { mode: 0o600, flag: 'wx' })
  renameSync(aside, file)
  return file
}

/** Runs one of the user's editor commands, an argv, to its end. */
export const runEditor = async ([command, ...args]: string[]): Promise<void> => {
  await promisify(execFile)(command, args)
}

/** The checkout this code runs from: the daemons start from it, and `tower update` moves it. */
export const REPO = path.join(import.meta.dirname, '..')

/** This checkout as a process's working directory reads: with its symlinks resolved and its true case. */
export const checkoutHere = (): string => realpathSync.native(REPO)

const UP_TIMEOUT_MS = 15000
const UP_POLL_MS = 200
/**
 * How long a daemon starts before `tower up` says it is still starting. The tower answers only once it has read every
 * session log, and the first start after an update that changes the fold's code folds every log again, which on a long
 * history takes longer than this.
 */
const UP_SLOW_MS = 15000
/**
 * How long `tower up` waits on a daemon that runs without answering before it fails: far above a fold of every log
 * after an update, so only a daemon that is stuck reaches it, and `tower update` and setup, which run it unattended,
 * fail rather than wait forever.
 */
const UP_GIVE_UP_MS = 180_000

/** What holds the place a daemon serves at: nothing, this system's daemon, or something else, described. */
export type Holder = { t: 'nothing' } | { t: 'ours' } | { t: 'other'; what: string }

/**
 * `where`: the socket or URL it serves at; `script`, relative to the repo.
 * `config`: the config of the system it belongs to, which every daemon reads from its environment.
 */
export type Daemon = { name: string; script: string; config: string; log: string; pid: string; where: string; holder: () => Promise<Holder> }

const socketHolder = (socket: string) => async (): Promise<Holder> => ((await answers(socket)) ? { t: 'ours' } : { t: 'nothing' })

const TOWER_SCRIPT = 'src/tower/server.ts'
export const JOBS_SCRIPT = 'src/jobs/main.ts'
const TERMS_SCRIPT = 'src/terms/main.ts'

/** The pid listening on a loopback TCP port; lsof exits 1 when none does. */
const listenerOn = async (port: number): Promise<number | undefined> => {
  try {
    return Number((await run('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t'])).split('\n')[0])
  } catch (err) {
    if ((err as { code?: unknown }).code === 1) return undefined
    throw err
  }
}

/**
 * Whether a daemon process serves `config`, read from its environment the way `configPath` reads it. `ps -E` runs a
 * command into its environment with nothing between values, so the environment is searched for this config's own
 * entries, spaces in paths included.
 */
const servesConfig = async (pid: number, config: string): Promise<boolean> => {
  const env = `${await run('ps', [platform().psEnvironment, '-ww', '-o', 'command=', '-p', String(pid)])} `.replace(/\n/g, ' ')
  if (env.includes(' TOWER_CONFIG=')) return env.includes(` TOWER_CONFIG=${config} `)
  const home = path.dirname(path.dirname(config))
  return config === path.join(home, '.tower', 'config.json') && env.includes(` HOME=${home} `)
}

/** The tower's port is ours while a tower serving this system's config listens on it. */
const towerHolder = (paths: SystemPaths, port: number) => async (): Promise<Holder> => {
  const pid = await listenerOn(port)
  if (pid === undefined) return { t: 'nothing' }
  const command = commandOf(pid) ?? ''
  if (!command.includes(TOWER_SCRIPT)) return { t: 'other', what: `pid ${pid}, ${command}` }
  return (await servesConfig(pid, paths.config)) ? { t: 'ours' } : { t: 'other', what: `the tower of another system (pid ${pid})` }
}

/** The processes that outlive every renderer, then the tower on `port` (`towerPort`): in the order they come up. */
export const daemons = (paths: SystemPaths, port: number): Daemon[] => [
  { name: 'host', script: HOST_SCRIPT, config: paths.config, log: paths.hostLog, pid: paths.hostPid, where: paths.control, holder: socketHolder(paths.control) },
  { name: 'terms', script: TERMS_SCRIPT, config: paths.config, log: paths.termsLog, pid: paths.termsPid, where: paths.terms, holder: socketHolder(paths.terms) },
  { name: 'jobs', script: JOBS_SCRIPT, config: paths.config, log: paths.jobsLog, pid: paths.jobsPid, where: paths.jobsSocket, holder: socketHolder(paths.jobsSocket) },
  { name: 'tower', script: TOWER_SCRIPT, config: paths.config, log: paths.towerLog, pid: paths.towerPid, where: `http://127.0.0.1:${port}`, holder: towerHolder(paths, port) },
]

/** The daemons `names` picks, every one when it picks none: an unknown name is an error. */
export const daemonsNamed = (paths: SystemPaths, port: number, names: string[]): Daemon[] => {
  const all = daemons(paths, port)
  const unknown = names.find((name) => !all.some((d) => d.name === name))
  if (unknown !== undefined) throw new CliError(`No daemon "${unknown}": ${all.map((d) => d.name).join(', ')}`)
  return names.length ? all.filter((d) => names.includes(d.name)) : all
}

/** A URL, since `--import` reads a specifier: a `#` or `%` in a path would be taken for URL syntax. */
const DATED_LOG = pathToFileURL(path.join(import.meta.dirname, 'dated-log.ts')).href

/** Runs `script` in a session of its own, so it outlives the caller and its terminal, its log dated. Returns its pid. */
export const startDetached = (script: string, log: string): number => {
  const out = openSync(log, 'a')
  const child = spawn(process.execPath, ['--import', 'tsx', '--import', DATED_LOG, script], { cwd: REPO, detached: true, stdio: ['ignore', out, out], env: withoutParentSession(process.env) })
  child.unref()
  closeSync(out)
  return child.pid!
}

const heldBy = (daemon: Daemon, holder: Holder & { t: 'other' }): Error =>
  new CliError(`${daemon.name}: ${daemon.where} is held by ${holder.what}: stop it where it runs${daemon.name === 'tower' ? `, or serve this system on another port: set port in ${daemon.config}` : ''}`)

const strayAt = (daemon: Daemon, id: number): Error =>
  new CliError(`${daemon.name} runs as pid ${id} (${daemon.pid}) but does not answer at ${daemon.where}${daemon.name === 'tower' ? ": the config's port changed since it started" : ''}: tower down ${daemon.name}, then tower up`)

/** Where the daemon serves, unless something else holds it or this system's runs without answering there. */
const placeFor = async (daemon: Daemon): Promise<Holder> => {
  const holder = await daemon.holder()
  if (holder.t === 'other') throw heldBy(daemon, holder)
  const stray = holder.t === 'nothing' ? await startedPid(daemon) : undefined
  if (stray !== undefined) throw strayAt(daemon, stray)
  return holder
}

/** Brings each daemon up in order, once none of them is held by something else: a refusal starts nothing. */
export const bringAllUp = async (picked: Daemon[]): Promise<Array<[Daemon, 'started' | 'already up']>> => {
  for (const daemon of picked) await placeFor(daemon)
  const results: Array<[Daemon, 'started' | 'already up']> = []
  for (const daemon of picked) results.push([daemon, await bringUp(daemon)])
  return results
}

/**
 * Starts the daemon unless this system's already answers where it serves, and waits until it does while its process
 * runs, up to `UP_GIVE_UP_MS`: one that exits before it answers, or still runs without answering then, fails, naming its
 * log.
 */
export const bringUp = async (daemon: Daemon): Promise<'started' | 'already up'> => {
  if ((await placeFor(daemon)).t === 'ours') return 'already up'
  const beforeSpawn = Date.now()
  const id = startDetached(path.join(REPO, daemon.script), daemon.log)
  writeFileSync(daemon.pid, String(id))
  const startedAt = Date.now()
  const slowAt = startedAt + UP_SLOW_MS
  let said = false
  while ((await daemon.holder()).t !== 'ours') {
    if (!runs(id)) throw new CliError(`${daemon.name} exited before it answered at ${daemon.where}: see ${daemon.log}`)
    if (Date.now() - startedAt > UP_GIVE_UP_MS) throw new CliError(`${daemon.name} runs as pid ${id} but has not answered at ${daemon.where} within ${UP_GIVE_UP_MS / 1000}s: see ${daemon.log}, then tower down ${daemon.name} and tower up ${daemon.name}`)
    if (!said && Date.now() > slowAt) {
      said = true
      console.error(`${daemon.name}: still starting after ${UP_SLOW_MS / 1000}s (pid ${id}), waiting up to ${UP_GIVE_UP_MS / 1000}s while it runs${daemon.name === 'tower' ? ': it answers once it has read every session log, all of them again after an update' : ''}. See ${daemon.log}`)
    }
    await new Promise((resolve) => setTimeout(resolve, UP_POLL_MS))
  }
  if (daemon.name !== 'tower') {
    try {
      await cacheStampChanges(daemon, beforeSpawn)
    } catch (error) {
      console.warn(`${daemon.name}: could not cache release stamps, a release may report it stale:`, error)
    }
  }
  return 'started'
}

/** Whether a process this one started still runs: Node reaps an exited child, so its pid stops answering at once. */
const runs = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ESRCH') return false
    throw err
  }
}

/** The command line of a running process; `undefined` when no process has that pid. */
const commandOf = (pid: number): string | undefined => {
  try {
    return execFileSync('ps', ['-p', String(pid), '-o', 'command='], { encoding: 'utf8' }).trim()
  } catch {
    return undefined
  }
}

/**
 * The pid `tower up` wrote for the daemon, while its process still runs the daemon's script on this system's config:
 * pids are reused, and other systems run the same scripts. It may serve elsewhere than the daemon's `where` now: a
 * tower started before the config's port changed.
 */
export const startedPid = async ({ script, config, pid }: Daemon): Promise<number | undefined> => {
  if (!existsSync(pid)) return undefined
  const id = Number(readFileSync(pid, 'utf8'))
  return commandOf(id)?.includes(script) && (await servesConfig(id, config)) ? id : undefined
}

/** The daemon's checkout while it runs: `startDetached` starts it there. */
const checkoutOf = async (daemon: Daemon): Promise<DaemonCheckout[]> => {
  const { name, where } = daemon
  const pid = await startedPid(daemon)
  if (pid === undefined) return (await daemon.holder()).t === 'ours' ? [{ t: 'unowned', name, where }] : []
  return platform().cwdOf(pid).then(
    (checkout) => [{ t: existsSync(checkout) ? 'read' : 'gone', name, checkout }],
    (err: Error) => [{ t: 'unreadable', name, why: err.message.trim() }],
  )
}

/** The checkout of each of `picked` that runs. */
export const runningCheckouts = async (picked: Daemon[]): Promise<DaemonCheckout[]> => (await Promise.all(picked.map(checkoutOf))).flat()

/** The code id the running tower serves, from the first `/board` message, which carries it beside a board and an error alike. */
const servedBy = async (tower: Daemon): Promise<string> => {
  const res = await fetch(`${tower.where}/board`)
  for await (const msg of messages<Pick<BoardMsg, 'served'>>(res)) return msg.served.id
  throw new CliError(`the tower at ${tower.where} closed /board before its first message: see ${tower.log}`)
}

/** Every file a daemon's code is built from, relative to `checkout`, with the files of its own it imports, read from the imports of its `script`. */
export const importsOf = async (script: string, checkout: string): Promise<Record<string, string[]>> => {
  const { build } = await import('esbuild')
  const { metafile } = await build({
    entryPoints: [script],
    absWorkingDir: checkout,
    bundle: true,
    platform: 'node',
    format: 'esm',
    packages: 'external',
    write: false,
    metafile: true,
    logLevel: 'silent',
  })
  return Object.fromEntries(Object.entries(metafile.inputs).map(([file, input]) => [file, input.imports.filter((i) => !i.external).map((i) => i.path)]))
}

/** Every file a daemon's code is built from, relative to `checkout`. */
const sourcesOf = async (script: string, checkout: string): Promise<string[]> => Object.keys(await importsOf(script, checkout))

const stampCache = (daemon: Daemon): string => path.join(systemPaths(daemon.config).cache, 'stamps', daemon.name)

const stampHash = (socket: Stats, file: string, text: string): string =>
  createHash('sha256').update(JSON.stringify([1, socket.ino, socket.mtimeMs, file, text])).digest('hex')

/** Only a pending stamp gives a file a second spelling that means the same thing at this daemon's start. */
const stampPrediction = (socket: Stats, file: string, source: string): string[] => {
  const released = readStamps(source)
  return released === source ? [] : [stampHash(socket, file, released)]
}

const stampOnly = (predictions: Set<string>, socket: Stats, file: string, text: string): boolean =>
  predictions.has(stampHash(socket, file, text))

const cacheStampChanges = async (daemon: Daemon, beforeSpawn: number): Promise<void> => {
  const socket = statSync(daemon.where)
  const predictions = (await sourcesOf(daemon.script, REPO)).flatMap((file) => {
    const source = path.join(REPO, file)
    const text = readFileSync(source, 'utf8')
    // A write during startup may already differ from what the daemon loaded.
    return statSync(source).mtimeMs < beforeSpawn ? stampPrediction(socket, file, text) : []
  })
  const cache = stampCache(daemon)
  if (!predictions.length) return rmSync(cache, { force: true })
  mkdirSync(path.dirname(cache), { recursive: true })
  writeFileSync(cache, predictions.join('\n'))
}

const stampPredictions = (daemon: Daemon): Set<string> => {
  try {
    return new Set(readFileSync(stampCache(daemon), 'utf8').split('\n'))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.warn(`${daemon.name}: could not read cached release stamps:`, error)
    return new Set()
  }
}

/**
 * The files a socket daemon's code is built from in `checkout` that changed after it started, when it made its socket.
 * The socket's modification time dates that: bind sets it and traffic on the socket never moves it, on every platform,
 * where a birth time reads as 0 on filesystems that keep none.
 */
export const changedSince = async (daemon: Daemon, checkout: string): Promise<string[]> => {
  const socket = statSync(daemon.where)
  const changed = (await sourcesOf(daemon.script, checkout)).filter((file) => statSync(path.join(checkout, file)).mtimeMs > socket.mtimeMs)
  if (!changed.length) return []
  const predictions = stampPredictions(daemon)
  if (!predictions.size) return changed
  return changed.filter((file) => !stampOnly(predictions, socket, file, readFileSync(path.join(checkout, file), 'utf8')))
}

/**
 * How a running daemon's code differs from the code `checkout` holds now: a daemon reads its code once, as it starts,
 * so a commit, a rebase, an update or an edit after that leaves it running the code before. The tower is compared by
 * the id of the code it serves (`served.id`); the host, terms and jobs, which have none, by the files their code is
 * built from that changed after they started.
 */
export type Stale = { t: 'served'; served: string; checkout: string } | { t: 'changed'; files: string[] }

/** How `daemon`, running, differs from the code `checkout` holds now; undefined while it runs that code. */
export const staleCode = async (daemon: Daemon, checkout: string): Promise<Stale | undefined> => {
  if (daemon.name === 'tower') {
    const served = await servedBy(daemon)
    const now = servedCode(checkout)
    return served === now ? undefined : { t: 'served', served, checkout: now }
  }
  const files = await changedSince(daemon, checkout)
  return files.length ? { t: 'changed', files } : undefined
}

/** What restarting a daemon ends. */
export const RESTART_ENDS: Record<string, string> = { host: 'every session', terms: 'every shell', jobs: 'every running job', tower: 'no session' }

/** A stale daemon's difference, in words: the two ids, or the first few changed files. */
export const staleWords = (stale: Stale): string => {
  if (stale.t === 'served') return `served ${stale.served}, checkout ${stale.checkout}`
  const shown = stale.files.slice(0, 3).join(', ')
  return stale.files.length > 3 ? `${shown} and ${stale.files.length - 3} more changed since it started` : `${shown} changed since it started`
}

/** Stops the daemon `tower up` started, found by the pid it wrote (`startedPid`). */
export const bringDown = async (daemon: Daemon): Promise<'stopped' | 'not running'> => {
  const { name, where, pid, holder } = daemon
  const up = (await holder()).t === 'ours'
  const id = await startedPid(daemon)
  if (id === undefined) {
    rmSync(pid, { force: true })
    if (up) throw new Error(`${name} answers at ${where} but was not started by tower up from this system: stop it where it runs`)
    return 'not running'
  }
  process.kill(id, 'SIGTERM')
  const deadline = Date.now() + UP_TIMEOUT_MS
  while (commandOf(id)) {
    if (Date.now() > deadline) throw new Error(`${name} (pid ${id}) did not stop within ${UP_TIMEOUT_MS / 1000}s`)
    await new Promise((resolve) => setTimeout(resolve, UP_POLL_MS))
  }
  rmSync(pid)
  return 'stopped'
}

/** Stops each daemon in reverse order of coming up; one refused is reported as its error, and the rest still stop. */
export const bringAllDown = async (picked: Daemon[]): Promise<Array<[Daemon, 'stopped' | 'not running' | Error]>> => {
  const results: Array<[Daemon, 'stopped' | 'not running' | Error]> = []
  for (const daemon of [...picked].reverse()) results.push([daemon, await bringDown(daemon).catch((err: Error) => err)])
  return results
}
