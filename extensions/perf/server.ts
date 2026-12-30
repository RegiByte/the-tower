import { isApiError, type ApiError, type ServerTimings, type Start, type StreamOpens } from '/lib/extension.js'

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

type Open = StreamOpens['opens'][number]

const HOUR_MS = 3_600_000

const median = (values: number[], p = 0.5) => {
  const sorted = values.toSorted((a, b) => a - b)
  return sorted.length ? sorted[Math.ceil(sorted.length * p) - 1] : undefined
}

const duration = (ms: number | undefined) => {
  if (ms === undefined) return '-'
  if (ms < 1000) return `${ms.toFixed(1)}ms`
  const s = Math.round(ms / 1000)
  if (s < 120) return `${s}s`
  const m = Math.round(s / 60)
  return m < 120 ? `${m}m` : `${(m / 60).toFixed(1)}h`
}

const bytes = (n: number) => (n < 1e6 ? `${(n / 1e3).toFixed(0)} KB` : `${(n / 1e6).toFixed(1)} MB`)

/** How the closed ones closed: by the client, the tower, or each socket error by code. */
const closings = (opens: Open[]) =>
  [...Map.groupBy(opens.flatMap((o) => (o.closed ? [o.closed.by === 'error' ? o.closed.code : o.closed.by] : [])), (by) => by)]
    .map(([by, all]) => `${by} ${all.length}`)
    .join(', ') || '-'

/** The columns of a group's line, each with its width: opens, per hour over the window once it spans an hour, distinct viewers, a viewer's opens after its first, the reopens that resumed of those that named a board, open now, lifetimes, first events. */
const COLUMNS = [['', -18], ['opens', 6], ['/hour', 7], ['viewers', 9], ['reconnects', 12], ['resumed', 9], ['open', 6], ['life p50', 10], ['life p90', 10], ['first p50', 11], ['first sum', 11], ['  closed by', 0]] as const

/** The opens that resumed, of those that named a board they held: `-` when none did. */
const resumes = (opens: Open[]) => {
  const named = opens.filter((o) => o.resumed !== null)
  return named.length ? `${named.filter((o) => o.resumed).length}/${named.length}` : '-'
}

const line = (cells: string[]) => cells.map((cell, i) => { const width = COLUMNS[i][1]; return width < 0 ? cell.padEnd(-width) : cell.padStart(width) }).join('')

const opensRow = (name: string, opens: Open[], hours: number, now: number) => {
  const viewers = new Set(opens.map((o) => o.viewer).filter((v) => v !== null))
  const named = opens.filter((o) => o.viewer !== null).length
  const lives = opens.map((o) => (o.closed?.at ?? now) - o.at)
  const firsts = opens.flatMap((o) => (o.firstMs === null ? [] : [o.firstMs]))
  return line([
    name,
    String(opens.length),
    hours < 1 ? '-' : (opens.length / hours).toFixed(1),
    String(viewers.size),
    String(named - viewers.size),
    resumes(opens),
    String(opens.filter((o) => !o.closed).length),
    duration(median(lives)),
    duration(median(lives, 0.9)),
    duration(median(firsts)),
    bytes(opens.reduce((n, o) => n + (o.firstBytes ?? 0), 0)),
    `  ${closings(opens)}`,
  ])
}

const opensSummary = ({ since, kept, opens }: StreamOpens, hours: number, now = Date.now()) => {
  const from = Math.max(since, now - hours * HOUR_MS, opens.length === kept ? opens[0].at : 0)
  const recent = opens.filter((o) => o.at >= from)
  const span = (now - from) / HOUR_MS
  const header = line(COLUMNS.map(([title]) => title))
  const byRenderer = [...Map.groupBy(recent, (o) => o.renderer ?? '(none)')].sort((a, b) => b[1].length - a[1].length)
  const reconnecting = [...Map.groupBy(recent.filter((o) => o.viewer !== null), (o) => o.viewer!)].filter(([, all]) => all.length > 1).sort((a, b) => b[1].length - a[1].length)
  return [
    `Board-stream opens since ${new Date(from).toISOString()} (${duration(now - from)}${from === since ? ', since the tower started' : ''}): ${recent.length} opens, the last ${kept} kept.`,
    'A page names a new viewer on every load, so the opens after a viewer\'s first are reconnects; resumed counts the reopens sent only the changes since the board they held, of those that named one; life is how long a stream stayed open.',
    ...(recent.length
      ? ['', 'By renderer', header, ...byRenderer.map(([name, all]) => opensRow(name, all, span, now))]
      : []),
    ...(reconnecting.length
      ? ['', 'Viewers that reconnected', header, ...reconnecting.map(([viewer, all]) => opensRow(`${viewer.slice(0, 8)} ${all[0].renderer ?? ''}`.trim(), all, span, now))]
      : []),
  ].join('\n')
}

const start: Start = (ctx) => ({
  reads: {
    summary: async () => {
      const timings = await ctx.read('tower/perf') as ServerTimings | ApiError
      return isApiError(timings) ? timings : { text: summary(timings) }
    },
    opens: async ({ query }: { query: { hours?: string } }) => {
      const opens = await ctx.read('tower/perf/streams') as StreamOpens | ApiError
      return isApiError(opens) ? opens : { text: opensSummary(opens, Number(query.hours ?? 24)) }
    },
  },
})

export default start
