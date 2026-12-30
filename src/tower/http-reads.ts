import { existsSync } from 'node:fs'
import path from 'node:path'
import type { z } from 'zod'
import { accountsOf } from '../bridge/rate-limits.ts'
import { bucketStart, outsideIn, stats, weeklyBudget, weeklyRead, type Stats, type WeeklyBudget } from '../bridge/stats.ts'
import { BOOTING } from '../bridge/status.ts'
import { boardSummary } from '../bridge/summary.ts'
import { timelineOf } from '../bridge/timeline.ts'
import { briefOf, toolCallOf, wholeConversation } from '../bridge/turns.ts'
import type { Session } from '../bridge/facts.ts'
import { placedOn } from '../bridge/board.ts'
import { changesIn, goneChangesIn } from '../changes.ts'
import { readLanded } from '../landed.ts'
import { originUrl, readMachine } from '../machine.ts'
import { stepPressure } from '../bridge/pressure.ts'
import type { QUERIES } from '../shared/api.ts'
import { pace } from '../shared/limits.ts'
import { briefConfig, callsignsOf, outsideProject, projectDirs, sessionDirs, worktreeName, type SessionLog } from '../shared/model.ts'
import type { Reads } from '../shared/shelf-page.ts'
import { factEvents, logFileOf, readLog, turnEvents } from '../tail.ts'
import { landingOf, WorktreeError } from '../worktrees.ts'
import type { ExtensionsResource } from './extensions.ts'
import { json, failed, type ReadReply } from './http-replies.ts'
import type { PublisherResource } from './publisher.ts'
import type { ConfigResource, SystemResource } from './spine.ts'

type Deps = {
  paths: ConfigResource['paths']
  readConfig: ConfigResource['read']
  servedNow: ConfigResource['served']
  system: SystemResource
  publisher: Pick<PublisherResource, 'currentBoard' | 'archivedCards'>
  extensions: ExtensionsResource
}

/** The reads that answer from the sessions, the config and git: a project's archive, a session's conversations, timeline and changes, the board's summary, stats, landing and the dirs' origins. */
export const sessionReads = ({ paths, readConfig, servedNow, system, publisher: { currentBoard, archivedCards }, extensions }: Deps) => {
  function archive(project: string): ReadReply {
    if (!Object.hasOwn(readConfig().projects, project)) return failed('not_found', `No project "${project}" in the config`)
    return json(archivedCards(project, Date.now()))
  }

  /** Each session's log as read for one request, read once: only the events a brief or a tool call reads. */
  const logsRead = () => {
    const logs = new Map<string, SessionLog>()
    return (sessionId: string) => logs.get(sessionId) ?? logs.set(sessionId, readLog(logFileOf(paths, sessionId), turnEvents(system.session(sessionId)!.header)).log).get(sessionId)!
  }

  function conversations(id: string): ReadReply {
    const session = system.session(id)
    if (!session) return failed('not_found', `No session "${id}"`)
    const config = readConfig()
    const { project } = placedOn(config)(session).header
    if (!Object.hasOwn(config.projects, project)) return failed('not_found', `No project "${project}" in the config`)
    const { pairs } = briefConfig(config, project)
    return json(briefOf(session, system.sessions(), logsRead(), pairs, callsignsOf(config)))
  }

  function conversation(id: string, conversationId: string): ReadReply {
    const session = system.session(id)
    if (!session) return failed('not_found', `No session "${id}"`)
    const whole = wholeConversation(session, system.sessions(), logsRead(), conversationId, callsignsOf(readConfig()))
    if (!whole) return failed('not_found', `Session "${id}" saved no conversation "${conversationId}"`)
    return json(whole satisfies Reads['conversations/<id>/<conversation>'])
  }

  function toolCall(id: string, call: string): ReadReply {
    if (!system.session(id)) return failed('not_found', `No session "${id}"`)
    const read = toolCallOf(logsRead()(id), call)
    if (!read) return failed('not_found', `Session "${id}" logged no tool call "${call}"`)
    return json(read satisfies Reads['conversations/<id>/tool/<call>'])
  }

  function timeline(id: string): ReadReply {
    const session = system.session(id)
    if (!session) return failed('not_found', `No session "${id}"`)
    const eventsOf = ({ header }: Session) => readLog(logFileOf(paths, header.id), factEvents(header, BOOTING, { escape: '' })).log.events
    return json(timelineOf(session, system.sessions(), eventsOf) satisfies Reads['timeline/<id>'])
  }

  async function changes(id: string, { scope }: z.output<(typeof QUERIES)['changes/<id>']>): Promise<ReadReply> {
    const session = system.session(id)
    if (!session) return failed('not_found', `No session "${id}"`)
    const config = readConfig()
    const { project, cwd } = placedOn(config)(session).header
    if (!Object.hasOwn(config.projects, project)) return failed('not_found', `No project "${project}" in the config`)
    const read = scope === 'all' || scope === 'uncommitted' ? scope : { commit: scope }
    const outside = outsideProject(config.projects[project], cwd)
    if (outside) return failed('not_found', outside)
    if (existsSync(cwd)) return json(await changesIn(sessionDirs(config.projects[project], cwd), read))
    const name = worktreeName(config.projects[project], cwd)
    if (name === undefined) return failed('not_found', `${cwd} is gone, and it is no worktree whose branch could be read instead`)
    return json(await goneChangesIn(projectDirs(config.projects[project]), name, read))
  }

  const DAY_MS = 86_400_000
  const BUCKET_MS = { hour: 3_600_000, day: DAY_MS }
  /** About three months of hours: a series longer than any chart draws. */
  const MAX_BUCKETS = 2400

  async function summaryRead({ project }: z.output<typeof QUERIES['board/summary']>): Promise<ReadReply> {
    const board = await currentBoard()
    if (project === undefined) return json(boardSummary(board, servedNow, board.floors) satisfies Reads['board/summary'])
    const floor = board.floors.find((f) => f.id === project)
    if (!floor) return failed('not_found', `No floor "${project}" on the board: GET /board/summary lists every floor`)
    return json(boardSummary(board, servedNow, [floor]) satisfies Reads['board/summary'])
  }

  /** What landing changed on a branch of a project, read from git now. */
  async function landingRead(query: z.output<typeof QUERIES.landing>): Promise<ReadReply> {
    const project = readConfig().projects[query.project]
    if (!project) return failed('not_found', `No project "${query.project}"`)
    try {
      return json(await landingOf(project, query.branch))
    } catch (err) {
      if (!(err instanceof WorktreeError)) throw err
      return failed(err.code, err.message)
    }
  }

  /** The weekly budget with its pace at `now`: a read is answered once, so it can carry what the board leaves to the renderer. */
  const budgetAt = (budget: WeeklyBudget | undefined, now: number) => budget && { ...budget, pace: pace(budget, budget.day, now) }

  /** By default, the day `to` falls in and the six whole local days before it. */
  async function statsRead(query: z.output<typeof QUERIES.stats>): Promise<ReadReply> {
    const now = Date.now()
    const { to = now, bucket, project } = query
    const from = query.from ?? bucketStart(bucketStart(to, 'day') - 6 * DAY_MS + DAY_MS / 2, 'day')
    if (from >= to) return failed('invalid', '`from` must come before `to`')
    if ((to - from) / BUCKET_MS[bucket] > MAX_BUCKETS) return failed('invalid', `At most ${MAX_BUCKETS} ${bucket}s: narrow the window or take days`)
    const sessions = system.sessions().map(placedOn(readConfig()))
    const scoped = sessions.filter((s) => project === undefined || s.header.project === project)
    const projects = Object.entries(readConfig().projects).filter(([id]) => project === undefined || id === project)
    const dirs = [...new Set(projects.flatMap(([, p]) => projectDirs(p)))]
    const reads = await Promise.all(dirs.map((dir) => readLanded(dir, from, to)))
    const read = new Map(dirs.map((dir, i) => [dir, reads[i]]))
    const landed = Object.fromEntries(projects.map(([id, p]) => [id, projectDirs(p).map((dir) => read.get(dir)!)]))
    const [account] = accountsOf(readConfig(), sessions, extensions.readings())
    return json({ ...stats(scoped, landed, { from, to, bucket }), budget: budgetAt(weeklyBudget(account.sessions, account.streams, now), now), weekly: weeklyRead(account.sessions, account.streams, { from, to }), outside: outsideIn(account.sessions, account.streams, { from, to }) } satisfies Stats)
  }

  async function origins(): Promise<ReadReply> {
    const dirs = Object.values(readConfig().projects).flatMap(projectDirs)
    const urls = await Promise.all(
      dirs.map(async (dir) => {
        try {
          return [dir, await originUrl(dir)]
        } catch (err) {
          console.error(`origin of ${dir}:`, (err as Error).message)
          return [dir, undefined]
        }
      }),
    )
    return json(Object.fromEntries(urls.filter(([, url]) => url)))
  }

  /** The machine read now, each session this tower holds named by its callsign. */
  async function machine(): Promise<ReadReply> {
    const config = readConfig()
    const { memory, volumes, footprints, processes } = await readMachine(paths, [path.dirname(paths.config), ...new Set(Object.values(config.projects).flatMap(projectDirs))])
    const callsign = callsignsOf(config)
    const owners = footprints.map((f) => (f.t === 'session' && system.session(f.session) ? { ...f, callsign: callsign(f.session) } : f))
    const reading = {
      memory: memory.level,
      volumes: volumes.map((v) => ({ dir: v.dirs[0]!, free: v.free })),
      sessions: owners.flatMap((o) => (o.t === 'session' && 'callsign' in o ? [{ session: o.session, rss: o.rss }] : [])),
    }
    const pressure = stepPressure(reading, system.pressure(), Date.now()).pressure ?? null
    return json({ memory, volumes, owners, processes, pressure } satisfies Reads['machine'])
  }

  return { archive, conversations, conversation, toolCall, timeline, changes, summaryRead, landingRead, statsRead, origins, machine }
}
