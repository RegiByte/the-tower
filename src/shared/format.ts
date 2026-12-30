/** Words and numbers as every renderer prints them: escaped html, plain markdown, counts, sizes, spans and moments. */

/** A command line with its program by name alone: `/opt/x/bin/node server.js` → `node server.js`. */
export const commandName = (command: string) => command.replace(/^\S*\//, '')

/** A word for a count of `n` of it, plural but for one: `note`, `notes`. */
export const noun = (n: number, word: string) => (n === 1 ? word : `${word}s`)

/** A count with its word: `1 note`, `3 notes`. */
export const plural = (n: number, word: string) => `${n} ${noun(n, word)}`

/** A size in bytes as `340 MB`, a tenth under ten, kilobytes under one. */
export const sizeOf = (bytes: number) => {
  if (bytes < 1_000_000) return `${Math.ceil(bytes / 1000)} kB`
  const mb = bytes / 1_000_000
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`
}

/**
 * The first `end` UTF-16 units of `text`, one fewer where the cut would fall inside a surrogate pair: a lone half of a
 * character is no Unicode, and a strict JSON parser refuses a whole reply that holds one.
 */
export const sliceWhole = (text: string, end: number) => {
  const last = text.charCodeAt(end - 1)
  return text.slice(0, last >= 0xd800 && last <= 0xdbff ? end - 1 : end)
}

/** `text` on one line of at most `chars`: its whitespace runs one space each, cut with `…`. */
export const clipped = (text: string, chars: number) => {
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length > chars ? `${sliceWhole(line, chars - 1).trimEnd()}…` : line
}

/** Markdown on one line: emphasis and code marks only get in the way. */
export const plain = (text: string) => text.replace(/\*\*|`/g, '')
/** `claude-haiku-4-5-20251001` → `haiku 4.5` */
export const modelName = (m?: string) => m?.replace(/^claude-([a-z]+)-(\d+)-(\d+).*$/, '$1 $2.$3') ?? ''
/** A path's last part. */
export const base = (p: string) => p.split('/').filter(Boolean).pop() ?? p
/**
 * Each of `paths`, in order, named by its last part, or, while another of them has the same last part, by as many of
 * its last parts as tell the two apart: `index.html` and `notes.md` stay as they are, two `index.html` become
 * `hazy-river/index.html` and `curly-wren/index.html`. The same path given twice gets the same name. @since 2.%NEXT:tower%
 */
export const distinctNames = (paths: readonly string[]): string[] => {
  const parts = paths.map((p) => p.split('/').filter(Boolean))
  const tail = (ps: readonly string[], n: number) => ps.slice(-n).join('/')
  const byName = Map.groupBy(new Set(parts.map((ps) => ps.join('/'))), (p) => base(p))
  return parts.map((ps) => {
    const rivals = (byName.get(ps.at(-1) ?? '') ?? []).filter((p) => p !== ps.join('/')).map((p) => p.split('/'))
    let n = 1
    while (n < ps.length && rivals.some((r) => tail(r, n) === tail(ps, n))) n++
    return tail(ps, n)
  })
}
/** Text escaped for html, in an element or a quoted attribute. */
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** A time gone by: `42s`, `4m 05s`, `3h 07m`, `2d`. The second unit is padded, so a ticking count keeps its width. */
export const ago = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  const two = (n: number) => String(n).padStart(2, '0')
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${two(s % 60)}s`
  if (s < 86400) return `${Math.floor(s / 3600)}h ${two(Math.floor((s % 3600) / 60))}m`
  return `${Math.floor(s / 86400)}d`
}

/** A moment in the viewer's locale: `Oct 6, 21:40`. */
export const when = (ms: number) => new Date(ms).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

/** A count of tokens: `33.6 k`. */
export const tokenCount = (v: number) => (v >= 1e9 ? `${(v / 1e9).toFixed(2)} B` : v >= 1e6 ? `${(v / 1e6).toFixed(1)} M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)} k` : String(v))

const MINUTE = 60_000

/** A span to the minute: `<1m`, `40m`, `1h 12m`, `3d`. */
export const span = (ms: number) => {
  const m = Math.floor(Math.max(0, ms) / MINUTE)
  if (m < 1) return '<1m'
  if (m < 60) return `${m}m`
  if (m < 24 * 60) return `${Math.floor(m / 60)}h ${m % 60}m`
  return `${Math.floor(m / (24 * 60))}d`
}

const DAY_MS = 86_400_000

/** A moment's local day as a key: two moments of one day share it. @since 2.188 */
export const dayKey = (at: number) => new Date(at).toDateString()

/** A moment's day as a heading says it: `Today`, `Yesterday`, else its weekday and date. @since 2.188 */
export const dayHeading = (at: number, now: number) =>
  dayKey(at) === dayKey(now) ? 'Today' : dayKey(at) === dayKey(now - DAY_MS) ? 'Yesterday' : new Date(at).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })

const CLOCK = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' })

/** A moment's time of day in the viewer's locale: `5:48 PM`. @since 2.188 */
export const timeOfDay = (at: number) => CLOCK.format(at)

/** A moment on the wall clock: `22:00` today, `Sun 22:00` another day. */
export const clockAt = (at: number, now: number) => {
  const time = new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  return new Date(at).toDateString() === new Date(now).toDateString() ? time : `${new Date(at).toLocaleDateString([], { weekday: 'short' })} ${time}`
}

/** `text` as one shell word: as it is when the shell reads it so, else single-quoted. */
export const shellWord = (text: string) => (/^[\w@%+=:,./-]+$/.test(text) ? text : `'${text.replaceAll("'", `'\\''`)}'`)
