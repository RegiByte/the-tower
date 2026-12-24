import { isApiError, type ApiError, type ServerTimings, type Start } from '/lib/extension.js'

const rows = <T extends { ms: number }>(samples: T[], name: (sample: T) => string) =>
  [...Map.groupBy(samples, name)].map(([key, group]) => {
    const times = group.map((s) => s.ms).sort((a, b) => a - b)
    const percentile = (p: number) => times[Math.ceil(times.length * p) - 1].toFixed(2).padStart(9)
    return `${String(times.length).padStart(5)}${percentile(0.5)}${percentile(0.9)}${percentile(1)}  ${key}`
  })

const summary = ({ boards, folds, requests, lag, since, until }: ServerTimings) => {
  const last = boards.findLast((b) => b.bytes !== null)
  return [
    `Server timings since ${new Date(since).toISOString()} (ms, recent samples)`,
    `Read again before ${new Date(until).toISOString()} to keep observing.`,
    ...(last ? [`Last board message: ${last.bytes} bytes, ${last.cards} cards`] : []),
    ...(lag.length ? [`Event-loop lag: ${Math.max(...lag.map((s) => s.maxMs)).toFixed(2)} ms peak over ${lag.length} intervals`] : []),
    '    n      p50      p90      max',
    ...rows(boards, (b) => `build ${b.cause}`),
    ...rows(folds, (f) => `fold ${f.source} ${f.id}`),
    ...rows(requests, (r) => r.route),
  ].join('\n')
}

const start: Start = (ctx) => ({
  reads: {
    summary: async () => {
      const timings = await ctx.read('tower/perf') as ServerTimings | ApiError
      return isApiError(timings) ? timings : { text: summary(timings) }
    },
  },
})

export default start
