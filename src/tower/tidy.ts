import { existsSync } from 'node:fs'
import { archiveLog, archiveStream, monthPath, splitArchive, trimScreen } from '../archive.ts'
import type { TidyPlan } from '../bridge/board.ts'
import type { Prune } from '../bridge/prunable.ts'
import type { Occupant } from '../bridge/worktrees.ts'
import { serial } from '../queue.ts'
import { apiError, type ApiError, type Replies, type RouteInput } from '../shared/api.ts'
import { nestedIn, type Caller } from '../shared/extensions.ts'
import { callsignsOf, type Config, type Project } from '../shared/model.ts'
import { tidyable } from '../worktrees.ts'
import type { Answer } from './answers.ts'
import type { chainCalls } from './chains.ts'
import type { Handlers } from './dispatch.ts'
import type { PublisherResource } from './publisher.ts'
import type { ConfigResource, SystemResource } from './spine.ts'

type Deps = {
  paths: ConfigResource['paths']
  readConfig: ConfigResource['read']
  system: Pick<SystemResource, 'observe'>
  boardOf: PublisherResource['board']
  occupants: () => Occupant[]
  onWorktrees: (projectId: string, act: (project: Project, config: Config) => Promise<Answer>) => Answer | Promise<Answer>
  call: (name: string, input: unknown, caller: Caller) => Promise<Answer>
  chains: Pick<ReturnType<typeof chainCalls>, 'raiseTo'>
}

export const tidyHandler = ({ paths, readConfig, system, boardOf, occupants, onWorktrees, call, chains }: Deps): Handlers['tidy'] => {
  const pruneKey = (p: Prune) => (p.t === 'reap' ? `reap ${p.id} ${p.pid}` : `kill ${p.id}`)

  /** What of the listed plan the floor's Tidy no longer lists: the processes, workers, logs and stream months, as read now. `callsign`: a session id's. */
  const movedOn = (plan: TidyPlan, now: TidyPlan, callsign: (id: string) => string): string[] => {
    const prunes = new Set(now.prune.map(pruneKey))
    return [
      ...plan.prune.filter((p) => !prunes.has(pruneKey(p))).map((p) => (p.t === 'reap' ? `process ${p.pid}` : `worker ${callsign(p.id)}`)),
      ...plan.logs.filter((l) => !now.logs.some((n) => n.id === l.id)).map((l) => `log ${l.id}`),
      ...plan.streams.filter((m) => !now.streams.some((n) => n.file === m.file)).map((m) => `stream ${m.file}`),
      ...plan.splits.filter((l) => !now.splits.some((n) => n.id === l.id)).map((l) => `archive ${l.id}`),
      ...plan.screens.filter((l) => !now.screens.some((n) => n.id === l.id)).map((l) => `screen recording ${l.id}`),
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
  const streamArchiving = serial()
  const archiveMonth = (file: string): Promise<boolean> =>
    streamArchiving(async () => {
      if (!existsSync(monthPath(paths, file))) return false
      await archiveStream(paths, file)
      return true
    })

  /**
   * Tidy as listed, or nothing when the list moved on: git's part checked after its fetch, then each entry applied, in
   * order: worktrees removed and kept branches deleted, the leftover processes ended, the idle workers killed, the old logs archived, the archives split, the old screen recordings trimmed and the stream months archived; then each extension's entries in `plan.x`, applied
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
        type Step = 'worktree/remove' | 'branch/delete' | 'reap/process' | 'kill'
        const step = <V extends Step>(verb: V, input: RouteInput[V]) => call(`tower/${verb}`, input, within) as Promise<Replies[V] | ApiError>
        const skipped: string[] = []
        /** Each entry whose verb answered, its branches kept named in `skipped`; each refused, named with why. */
        const applied = async <T, V extends Step>(entries: T[], verb: V, input: (entry: T) => RouteInput[V], what: (entry: T) => string): Promise<T[]> => {
          const done: T[] = []
          for (const entry of entries) {
            const answer = await step(verb, input(entry))
            if (answer.t === 'error') skipped.push(`${what(entry)}: ${answer.message}`)
            else done.push(entry)
            if ('kept' in answer) skipped.push(...(answer.kept ?? []).map((why) => `branch ${why}`))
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
          if (movedOn({ ...plan, prune: [p], logs: [], streams: [], splits: [], screens: [] }, boardOf().floors.find((f) => f.id === projectId)!.tidy, callsign).length) {
            skipped.push(`worker ${callsign(p.id)}: no longer done with its purpose`)
            continue
          }
          killed.push(...(await applied([p.id], 'kill', (id) => ({ id }), (id) => `worker ${callsign(id)}`)))
        }
        for (const { id } of plan.logs) {
          const { whole } = await archiveLog(paths, id)
          if (whole) skipped.push(`log ${id}: archived whole, not split: ${whole}`)
        }
        const split: string[] = []
        for (const { id } of plan.splits) {
          const { whole } = await splitArchive(paths, id)
          if (whole) skipped.push(`archive ${id}: left whole, not split: ${whole}`)
          else split.push(id)
        }
        const trimmed: string[] = []
        const at = new Date()
        for (const { id } of plan.screens) {
          const { kept } = await trimScreen(paths, id, at)
          if (kept) skipped.push(`screen recording ${id}: kept whole: ${kept}`)
          else trimmed.push(id)
        }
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
        return { t: 'tidied', removed, deleted, reaped: reaped.map((r) => r.pid), killed, skipped, archived: plan.logs.map((l) => l.id), streams, split, trimmed, ...(plan.x && { x }) }
      } finally {
        release()
      }
    })

  return ({ project, plan }, caller) => tidyProject(project, plan, caller)
}
