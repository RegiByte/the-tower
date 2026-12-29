import { inlineRef, keyOf, type Passage } from '/lib/board.js'
import type { Found } from '/lib/view.js'

/**
 * Notes on passages of a document, kept in the viewer's browser until they are sent as one message in the document's
 * discussion (decision `messaging-log`). Each note is its own key in `tower.store`, so an edit of one never rewrites
 * another. The document's list of them and the unsent count Messages reads are read and written back on each add and
 * removal: two pages adding to one document in the same moment can each write a list without the other's note, which
 * is then kept but no longer listed. The count is recomputed from the listed notes as the document opens.
 */

/** A note: the passage as picked (its words, lines and place), the user's words about it, and when it was made. */
export type Note = { id: string; home: string; of: string; quote: string; from?: number; to?: number; file?: string; place?: string; comment: string; at: number }

/** The store the notes are kept in: `tower.store`. */
export type Store = { get(key: string): Promise<unknown>; set(key: string, value: unknown): void }

const PREFIX = 'view.quote/composer'
/** What Messages reads: the number of unsent notes by document home, a home absent with none. */
export const UNSENT = `${PREFIX}.unsent`
const noteKey = (home: string, id: string) => `${PREFIX}.note.${home}.${id}`
const idsKey = (home: string) => `${PREFIX}.notes.${home}`

/** Whether a stored key changes the notes of `home`. */
export const touches = (key: string, home: string) => key === idsKey(home) || key.startsWith(`${PREFIX}.note.${home}.`)

const idsOf = async (store: Store, home: string) => ((await store.get(idsKey(home))) as string[] | undefined) ?? []

const counted = async (store: Store, home: string, count: number) => {
  const unsent = { ...((await store.get(UNSENT)) as Record<string, number> | undefined) }
  if (count) unsent[home] = count
  else delete unsent[home]
  store.set(UNSENT, unsent)
}

/** The notes of `home`, oldest first: a listed id whose note is gone is dropped, and the unsent count set to what is left. */
export async function notesOf(store: Store, home: string): Promise<Note[]> {
  const ids = await idsOf(store, home)
  const notes = (await Promise.all(ids.map((id) => store.get(noteKey(home, id)) as Promise<Note | undefined>))).filter((n): n is Note => !!n)
  const unsent = ((await store.get(UNSENT)) as Record<string, number> | undefined)?.[home] ?? 0
  if (notes.length !== ids.length) store.set(idsKey(home), notes.map((n) => n.id))
  if (notes.length !== unsent) await counted(store, home, notes.length)
  return notes.sort((a, b) => a.at - b.at)
}

export async function addNote(store: Store, note: Note) {
  store.set(noteKey(note.home, note.id), note)
  const ids = [...(await idsOf(store, note.home)).filter((id) => id !== note.id), note.id]
  store.set(idsKey(note.home), ids)
  await counted(store, note.home, ids.length)
}

export const editNote = (store: Store, note: Note) => store.set(noteKey(note.home, note.id), note)

export async function removeNotes(store: Store, home: string, ids: string[]) {
  for (const id of ids) store.set(noteKey(home, id), null)
  const left = (await idsOf(store, home)).filter((id) => !ids.includes(id))
  store.set(idsKey(home), left)
  await counted(store, home, left.length)
}

/**
 * The note box and the foot are two views, each bundled on its own, so they speak through events on the page's
 * document: `quote:doc` asks the foot drawing a subject for its document's home and notes (`docOf`), answered in the
 * event as it is dispatched; `quote:send` asks the foot of a home to send its notes.
 */
export type Doc = { home: string; count: number }

/** The document a passage of `of` is noted on, as its foot answers: none where no foot draws it. */
export const docOf = (of: string): Doc | undefined => {
  const ask = new CustomEvent<{ of: string; doc?: Doc }>('quote:doc', { detail: { of } })
  document.dispatchEvent(ask)
  return ask.detail.doc
}

/** Asks the foot of `home` to send its notes. */
export const sendNotes = (home: string) => document.dispatchEvent(new CustomEvent('quote:send', { detail: { home } }))

/** The most characters a passage may have: past it, a note would bury what it is about. */
export const MAX_QUOTE = 4000

/** A run of words cut at `max` characters on a word, "…" after it. */
const cut = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max).replace(/\s+\S*$/, '')}…`)

/** A passage's words as one line to read: a table row said as its cells ("row busy: 41 ms → 9 ms"), white space squeezed. */
export const said = (quote: string) => {
  const cells = quote.trim().split(/\t+|\s*\|\s*/).filter(Boolean)
  return quote.includes('\t') || (cells.length > 2 && quote.includes('|')) ? `row ${cells[0]}: ${cells.slice(1).join(' → ')}` : quote.replace(/\s+/g, ' ').trim()
}

/** Where a passage is, in words: its place (the heading it is under), then its lines where it has them. */
export const whereOf = (n: Pick<Note, 'place' | 'from' | 'to'>) =>
  [n.place, n.from === undefined ? '' : n.from === n.to || n.to === undefined ? `line ${n.from}` : `lines ${n.from}–${n.to}`].filter(Boolean).join(', ')

/**
 * A reply about a passage of message `n`: an inline reference to the passage, naming the message and its lines where
 * they are known (`message:<n>#L3-5`), the passage quoted, then the user's words.
 */
export const aboutMessage = (n: number, p: Pick<Note, 'quote' | 'from' | 'to'>, words: string) => {
  const one = p.to === undefined || p.from === p.to
  const lines = p.from === undefined ? '' : one ? `, line ${p.from}` : `, lines ${p.from}–${p.to}`
  const place = p.from === undefined ? undefined : one ? `L${p.from}` : `L${p.from}-${p.to}`
  return `About ${inlineRef(`this passage of m${n}${lines}`, keyOf(`message:${n}`, place))}\n${quoted({ quote: p.quote })}\n\n${words.trim()}`
}

/** Files whose passages are prose, quoted as a blockquote: any other is code or data, quoted as written in a fence. */
const PROSE = /\.(md|markdown|txt|html?)$/i

const escaped = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** A passage quoted: prose as a blockquote with its markup escaped; code in a fence longer than any run of backticks in it, named by its file's extension. */
export const quoted = (n: Pick<Note, 'quote' | 'file'>) => {
  if (n.file === undefined || PROSE.test(n.file)) return n.quote.split('\n').map((line) => `> ${escaped(line)}`.trimEnd()).join('\n')
  const fence = '`'.repeat(Math.max(3, ...(n.quote.match(/`+/g) ?? []).map((run) => run.length + 1)))
  const lang = /\.([a-z0-9]+)$/i.exec(n.file)?.[1] ?? ''
  return `${fence}${lang}\n${n.quote}\n${fence}`
}

/** A note's summary, plain text: its number, its place and lines, and its first words. */
export const summaryOf = (n: Note, i: number) =>
  [String(i + 1), whereOf(n), `“${cut(said(n.quote), 40).replace(/[<>]/g, '')}”`].filter(Boolean).join(' · ')

/**
 * The message the notes make: the mentions and "N notes on <path>", then each note, its passage folded under its
 * summary and the user's words whole after it, then the user's message. Messages folds exactly this shape.
 */
export const messageOf = (notes: Note[], mentions: string[], path: string, message: string) =>
  [
    [...mentions.map((m) => `@${m}`), `${notes.length} ${notes.length === 1 ? 'note' : 'notes'} on ${path}`].join(' '),
    ...notes.map((n, i) => `<details><summary>${escaped(summaryOf(n, i))}</summary>\n\n${quoted(n)}\n\n</details>\n\n${n.comment.trim()}`),
    message.trim(),
  ]
    .filter(Boolean)
    .join('\n\n')

/** A note's state, said with a lamp and a word, where it changes what a send means; none while its passage is drawn once. */
export const stateOf = (found: Found | undefined, n: Pick<Note, 'from'>): { lamp: string; word: string; more: string } | undefined => {
  if (!found || found.times === 1) return undefined
  if (found.times === 0) return { lamp: 'broken', word: 'not in the file now', more: 'it is sent as you quoted it' }
  const lines = found.lines ?? []
  const lit = Math.max(0, n.from === undefined ? 0 : lines.indexOf(n.from))
  const at = lines.length ? ` · lines ${lines.slice(0, -1).join(', ')} and ${lines.at(-1)}, ${lit === 0 ? 'the first' : `line ${lines[lit]}`} is lit` : ', the first is lit'
  return { lamp: 'quiet', word: found.times === 2 ? 'found twice' : `found ${found.times} times`, more: at.replace(/^ · /, '') }
}

/** Names joined as a person says them: "A", "A and B", "A, B and C". */
export const joined = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`)

/** A note made of a passage and words: its home, the place a document view says it is under. */
export const noteOf = (p: Passage, home: string, comment: string, place: string | undefined): Note => ({
  id: crypto.randomUUID().slice(0, 8),
  home,
  of: p.of,
  quote: p.quote,
  ...(p.from !== undefined && { from: p.from }),
  ...(p.to !== undefined && { to: p.to }),
  ...(p.file !== undefined && { file: p.file }),
  ...(place && { place }),
  comment,
  at: Date.now(),
})
