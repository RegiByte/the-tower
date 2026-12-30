import { defineResource, type StartedResource } from 'braided'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { monitorEventLoopDelay } from 'node:perf_hooks'
import type { ServerTimings, StreamOpens } from '../shared/api.ts'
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

type StreamOpen = StreamOpens['opens'][number]

/** Enough for a day of one user's pages reconnecting every few minutes, at about 60 KB. */
const OPENS_KEPT = 512

/**
 * Every board stream's open, first event and close, kept always and in memory only: a day of use can't be measured
 * from a window that starts when someone reads it. Each open costs one entry, written in place as its stream moves.
 */
const streamOpens = () => {
  const since = Date.now()
  const opens = ring<StreamOpen>(OPENS_KEPT)
  return {
    opened(req: IncomingMessage, res: ServerResponse, stream: StreamOpen['stream'], viewer: { viewer: string; renderer?: string } | undefined) {
      const start = performance.now()
      const open: StreamOpen = { at: Date.now(), stream, viewer: viewer?.viewer ?? null, renderer: viewer?.renderer ?? null, firstMs: null, firstBytes: null, resumed: null, closed: null }
      opens.add(open)
      req.once('close', () => {
        const error = req.socket.errored as NodeJS.ErrnoException | null
        open.closed = res.writableEnded ? { at: Date.now(), by: 'tower' } : error ? { at: Date.now(), by: 'error', code: error.code ?? error.name } : { at: Date.now(), by: 'client' }
      })
      return (text: string, resumed: boolean | null) => {
        open.firstMs ??= performance.now() - start
        open.firstBytes ??= Buffer.byteLength(text)
        open.resumed = resumed
      }
    },
    read: (): StreamOpens => ({ since, kept: OPENS_KEPT, opens: opens.values().map((open) => ({ ...open })) }),
  }
}

export const perf = defineResource({
  dependencies: [],
  start: () => Object.assign(serverTimings(), { streams: streamOpens() }),
  halt: ({ stop }) => stop(),
})
export type PerfResource = StartedResource<typeof perf>
