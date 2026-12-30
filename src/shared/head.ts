/**
 * A worker's head (decision `worker-titles`): what it is for, drawn above its callsign on every surface. An extension's
 * title contribution when one is set, else the opening line of the worker's first prompt, which the core derives.
 */
import type { Board, Card } from '../bridge/board.ts'
import { floorSettingsOf } from './extensions.ts'
import { gistOf } from './status-words.ts'

/** The longest opening line the core derives, in characters: a title fact's ceiling. */
export const OPENING_CHARS = 200

/** The longest title a surface draws, in characters, on a floor where the titles extension's `length` says none. @since 2.%NEXT:tower% */
export const TITLE_CHARS = 60

/** Heading marks, a quote's mark, a list's bullet or a slash command's slash before a line's text. */
const LEADING_MARKS = /^(?:#{1,6}\s+|>\s*|[-*+]\s+|\/(?=[a-z]))/i
/** Markdown that only styles the text it wraps: emphasis, code and a link's target. */
const STYLING: [RegExp, string][] = [
  [/\[([^\]]*)\]\([^)]*\)/g, '$1'],
  [/(\*\*|__)(.+?)\1/g, '$2'],
  [/`([^`]*)`/g, '$1'],
  [/(^|\W)[*_]([^*_\s][^*_]*?)[*_](?=\W|$)/g, '$1$2'],
]

/** `text` cut to at most `max` characters on a whole word, ending in "…" when it was cut. @since 2.%NEXT:tower% */
export const cutWhole = (text: string, max: number): string => {
  if (text.length <= max) return text
  const cut = text.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`
}

/**
 * The opening line of a prompt: its first non-empty line with its heading marks and markdown removed, cut at
 * `OPENING_CHARS`. A heading further down is never used, so whoever writes the prompt picks the title by what they write
 * first. None for a prompt with no text.
 */
export const openingLine = (prompt: string | undefined): string | undefined => {
  const line = prompt?.split('\n').find((l) => l.trim())
  if (line === undefined) return undefined
  const text = STYLING.reduce((t, [pattern, kept]) => t.replace(pattern, kept), line.trim().replace(LEADING_MARKS, '')).replace(/\s+/g, ' ').trim()
  return text ? cutWhole(text, OPENING_CHARS) : undefined
}

/**
 * A worker's head: `title`, what it is for; `from`, an extension's title contribution (`set`, by the capability `cap`,
 * `by` who set it when known) or the opening line of its first prompt (`prompt`). @since 2.193
 */
export type Head = { title: string; from: 'set'; cap: string; by?: string } | { title: string; from: 'prompt' }

/** A worker's head, its title set or else from its first prompt; none for a worker with neither, whose card is as before. @since 2.193 */
export const headOf = (board: Pick<Board, 'adds'>, card: Pick<Card, 'id' | 'opening'>): Head | undefined => {
  const set = board.adds[`card:${card.id}`]?.title
  if (set) return { title: set.text, from: 'set', cap: set.cap, ...(set.by !== undefined && { by: set.by }) }
  return card.opening ? { title: card.opening, from: 'prompt' } : undefined
}

/**
 * Where a head's title came from, in words, for its tip after the title: who set it (`nameOf` a worker's session, its
 * callsign), or that it is its first prompt's. @since 2.193
 */
export const headSource = (head: Head, nameOf: (session: string) => string | undefined): string => {
  if (head.from === 'prompt') return 'from its first prompt'
  if (head.by === undefined) return 'its title'
  return head.by === 'user' ? 'title set by you' : `title set by ${nameOf(head.by) ?? 'a worker'}`
}

/**
 * The longest title a surface draws on `floor`, in characters: the titles extension's `length`, the same that Set
 * title… takes, else `TITLE_CHARS`. @since 2.%NEXT:tower%
 */
export const titleChars = (board: Pick<Board, 'extensions'>, floor: string): number =>
  (floorSettingsOf(board, 'titles', floor) as { length?: number } | undefined)?.length ?? TITLE_CHARS

/**
 * A head's title as every surface draws it: cut at `titleChars` on a whole word, ending in "…", whether it was set or
 * derived. The board keeps it whole, and so do its tip (`headTip`), its accessible name (`headName`) and the verbs.
 * @since 2.%NEXT:tower%
 */
export const drawnTitle = (board: Pick<Board, 'extensions'>, card: Pick<Card, 'project'>, head: Head): string => cutWhole(head.title, titleChars(board, card.project))

/** A head's tip: the whole title, then where it came from. @since 2.193 */
export const headTip = (head: Head, nameOf: (session: string) => string | undefined): string => `${head.title}\n${headSource(head, nameOf)}`

/** A worker's accessible name: its title then its callsign, or its callsign alone. @since 2.193 */
export const headName = (head: Head | undefined, callsign: string): string => (head ? `${head.title}, ${callsign}` : callsign)

/**
 * Whether a card's gist only repeats its head: the gist is its prompt, and the head that prompt's opening line, so the
 * card leaves the gist out. @since 2.193
 */
export const gistRepeatsHead = (card: Parameters<typeof gistOf>[0], head: Head | undefined): boolean =>
  head?.from === 'prompt' && gistOf(card)?.kind === 'prompt' && openingLine(card.conversations.at(-1)?.prompt) === head.title
