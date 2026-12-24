import { defineResource, type StartedResource } from 'braided'
import type { ServerResponse } from 'node:http'
import { monitorEventLoopDelay } from 'node:perf_hooks'
import type { ServerTimings } from '../shared/api.ts'
import type { Board } from '../bridge/board.ts'

type Build = ServerTimings['boards'][number]
export type Cause = Build['cause']

const ring = <T>(capacity: number) => {
  const entries: T[] = []
  let next = 0
  return {
    add(value: T) {
      entries[next] = value
      next = (next + 1) % capacity
    },
    values: () => entries.slice(next).concat(entries.slice(0, next)),
  }
}

const observe = () => {
  const since = Date.now()
  const boards = ring<Build>(128)
  const folds = ring<ServerTimings['folds'][number]>(512)
  const requests = ring<ServerTimings['requests'][number]>(256)
  const lag = ring<ServerTimings['lag'][number]>(60)
  const resolution = 10
  const delay = monitorEventLoopDelay({ resolution })
  delay.enable()
  const sample = setInterval(() => {
    if (!delay.count) return
    // The histogram includes the timer interval itself.
    const excess = (ns: number) => Math.max(0, ns / 1e6 - resolution)
    lag.add({ at: Date.now(), count: delay.count, meanMs: excess(delay.mean), maxMs: excess(delay.max) })
    delay.reset()
  }, 1000).unref()

  const routes = new WeakMap<ServerResponse, string>()
  return {
    board(start: number, cause: Cause, board: Board, text: string | null) {
      boards.add({ at: Date.now(), ms: performance.now() - start, cause, bytes: text === null ? null : Buffer.byteLength(text), cards: board.floors.reduce((n, f) => n + f.cards.length, 0) })
    },
    folded(source: 'board' | 'archive', spent: Map<string, number>) {
      const at = Date.now()
      for (const [id, ms] of spent) folds.add({ at, source, id, ms })
    },
    route(res: ServerResponse, name: string) {
      routes.set(res, name)
    },
    request(res: ServerResponse) {
      const start = performance.now()
      return () => {
        const route = routes.get(res)
        if (route) requests.add({ at: Date.now(), ms: performance.now() - start, route })
      }
    },
    snapshot: (until: number): ServerTimings => ({ since, until, boards: boards.values(), folds: folds.values(), requests: requests.values(), lag: lag.values() }),
    stop() {
      clearInterval(sample)
      delay.disable()
    },
  }
}

const serverTimings = () => {
  let active: ReturnType<typeof observe> | undefined
  let expiry: NodeJS.Timeout | undefined
  const stop = () => {
    clearTimeout(expiry)
    active?.stop()
    active = undefined
  }
  return {
    get active() { return active },
    read() {
      active ??= observe()
      clearTimeout(expiry)
      expiry = setTimeout(stop, 60_000).unref()
      return active.snapshot(Date.now() + 60_000)
    },
    stop,
  }
}

export const perf = defineResource({
  dependencies: [],
  start: serverTimings,
  halt: ({ stop }) => stop(),
})
export type PerfResource = StartedResource<typeof perf>
