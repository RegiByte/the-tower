/**
 * Every emoji the picker offers past its fixed row, searched by name and keyword, laid out in rows a grid moves through
 * by the arrow keys, and the emoji the user reacted with lately, read from messaging's log.
 */

/** An emoji, its name, and the keywords its name doesn't already hold, space separated. */
export type Emoji = readonly [emoji: string, name: string, keywords: string]
/** A group's name and its emoji, as `emoji.json` holds them in Unicode's order. */
export type EmojiGroup = readonly [name: string, emoji: readonly Emoji[]]
/** A run of the grid under its heading, `undefined` for search results, which have none. */
export type Section = { heading: string | undefined; emoji: readonly Emoji[] }

/** How many emoji a row of the grid holds: the grid's columns, set in its CSS to the same number. */
export const COLUMNS = 9

const wordsOf = (s: string) => s.toLowerCase().split(/[\s:,.()'’-]+/).filter(Boolean)

/**
 * How well `e` matches the words of a search, lower is better: its name exactly, its name starting with them, a word
 * of its name starting with each, a keyword or a word of its name starting with each; `undefined` when it doesn't.
 */
const rankOf = (e: Emoji, query: string, words: readonly string[]): number | undefined => {
  const name = e[1].toLowerCase()
  if (name === query) return 0
  if (name.startsWith(query)) return 1
  const named = wordsOf(e[1])
  if (words.every((w) => named.some((n) => n.startsWith(w)))) return 2
  const all = [...named, ...e[2].split(' ')]
  return words.every((w) => all.some((n) => n.startsWith(w))) ? 3 : undefined
}

/** The emoji matching `query`, best first and in Unicode's order within a rank; every group whole when it is blank. */
export const sectionsOf = (groups: readonly EmojiGroup[], query: string): Section[] => {
  const q = query.trim().toLowerCase()
  if (!q) return groups.map(([heading, emoji]) => ({ heading, emoji }))
  const words = wordsOf(q)
  const ranked = groups
    .flatMap(([, emoji]) => emoji)
    .map((e, i) => ({ e, i, rank: rankOf(e, q, words) }))
    .filter((r): r is typeof r & { rank: number } => r.rank !== undefined)
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
  return ranked.length ? [{ heading: undefined, emoji: ranked.map((r) => r.e) }] : []
}

/** The grid's rows, each the indexes of its emoji counted across every section: a section starts a row of its own. */
export const rowsOf = (sections: readonly Section[]): number[][] => {
  const rows: number[][] = []
  let at = 0
  for (const { emoji } of sections) {
    for (let i = 0; i < emoji.length; i += COLUMNS) rows.push(Array.from({ length: Math.min(COLUMNS, emoji.length - i) }, (_, k) => at + i + k))
    at += emoji.length
  }
  return rows
}

/** The arrow keys, and Home and End, that move the grid's active emoji. */
export type Move = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Home' | 'End'

/**
 * The emoji active after `move` from `at`: left and right through every emoji in order, up and down to the same
 * column of the row above or below, or that row's last when it is shorter, Home and End to the first and last.
 */
export const movedTo = (rows: readonly (readonly number[])[], at: number, move: Move): number => {
  const last = rows.at(-1)?.at(-1)
  if (last === undefined) return at
  if (move === 'Home') return 0
  if (move === 'End') return last
  if (move === 'ArrowLeft') return Math.max(0, at - 1)
  if (move === 'ArrowRight') return Math.min(last, at + 1)
  const row = rows.findIndex((r) => r.includes(at))
  const column = rows[row]!.indexOf(at)
  const next = rows[row + (move === 'ArrowUp' ? -1 : 1)]
  return next ? next[Math.min(column, next.length - 1)]! : at
}

/** How many emoji the picker offers as the user's recent ones, ahead of its fixed row. */
export const RECENT = 4

/**
 * The emoji the user reacted with most recently, newest first, distinct, none of those in `fixed`, which the picker
 * offers anyway, and at most `RECENT`: from the emoji of the user's reactions, oldest first.
 */
export const recentOf = (given: readonly string[], fixed: ReadonlySet<string>): string[] => {
  const recent: string[] = []
  for (let i = given.length - 1; i >= 0 && recent.length < RECENT; i--) {
    const emoji = given[i]!
    if (!fixed.has(emoji) && !recent.includes(emoji)) recent.push(emoji)
  }
  return recent
}
