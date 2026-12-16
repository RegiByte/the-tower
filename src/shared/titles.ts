import type { FloorCollection } from '../bridge/board.ts'

/**
 * An item's title, derived from its own text wherever it is shown: nothing about an item is stored beside it. The
 * drafts client titles drafts with it; `tower kept`, the new-worker form and the renderers import it.
 */

/** What an item's title is derived from: its id names its type, its tag stands in, `modifiedAt` says when to read it again. */
export type Titled = Pick<FloorCollection['items'][number], 'id' | 'tag' | 'modifiedAt'>
type Floor = { id: string; collections: FloorCollection[] }

const TEXT_TITLE = /\.(md|markdown|txt)$/i
const HTML_TITLE = /\.html?$/i

/** Whether an item's type names itself in its text. */
export const titled = (id: string) => TEXT_TITLE.test(id) || HTML_TITLE.test(id)

/** The title of a markdown or plain text: its first line with words on it, a heading's marks left out. */
export const titleLine = (text: string): string | undefined => text.split('\n').map((l) => l.replace(/^#+\s*/, '').trim()).find(Boolean)

/** A markdown or text item's first line, an html item's `<title>`: what the user would call it. */
export const titleIn = (id: string, text: string): string | undefined =>
  TEXT_TITLE.test(id)
    ? titleLine(text)
    : HTML_TITLE.test(id)
      ? text.match(/<title>([^<]*)<\/title>/i)?.[1]?.trim()
      : undefined

/**
 * Each of a collection's items' titles as of its `modifiedAt`, its text read again when that changes: the board
 * carries no content. `…` until the text arrives; `onText` runs when one does. A text that could not be read is asked
 * for again the next time its title is. `prune` forgets the items a board no longer shows.
 */
export function itemTitles(collection: string, read: (project: string, id: string) => Promise<string>, titleOf: (item: Titled, text: string) => string, onText: () => void) {
  const texts = new Map<string, { modifiedAt: number; text?: string }>()
  const prune = (floors: Floor[]) => {
    const shown = new Set(floors.flatMap((f) => (f.collections.find((c) => c.id === collection)?.items ?? []).map((i) => `${f.id}/${i.id}`)))
    for (const key of texts.keys()) if (!shown.has(key)) texts.delete(key)
  }
  const title = (project: string, item: Titled) => {
    const key = `${project}/${item.id}`
    const known = texts.get(key)
    if (known?.modifiedAt !== item.modifiedAt) {
      const version = { modifiedAt: item.modifiedAt, text: known?.text }
      texts.set(key, version)
      read(project, item.id).then(
        (text) => texts.get(key) === version && ((version.text = text), onText()),
        () => texts.get(key) === version && texts.delete(key),
      )
    }
    const text = texts.get(key)!.text
    return text === undefined ? '…' : titleOf(item, text)
  }
  return { title, prune }
}

/** A line of markdown as the words it reads as: its heading, list or quote mark, emphasis, code ticks and link targets dropped. */
export const plainLine = (line: string) =>
  line
    .replace(/^\s*(?:#+|[-*+]|\d+[.)]|>)\s+/, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|__|[*`]/g, '')
    .trim()

/**
 * What a markdown or text item says first after its title (`titleIn`): its first line that is no heading and sits in
 * no fenced block, as plain words. Empty when it says nothing more, and for every other type.
 */
export const firstLineIn = (id: string, text: string): string => {
  if (!TEXT_TITLE.test(id)) return ''
  let fenced = false
  let titleSeen = false
  for (const line of text.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) {
      fenced = !fenced
      continue
    }
    if (fenced || !line.trim()) continue
    if (!titleSeen) {
      titleSeen = true
      continue
    }
    if (/^\s*#/.test(line)) continue
    const words = plainLine(line)
    if (words) return words
  }
  return ''
}

/**
 * A file of a collection or of a shelf entry as a list names it: `id` the item's id or the file relative to the hub,
 * `title` its text's (`titleIn`) else the name it is called by, `line` its first line after the title
 * (`firstLineIn`), `modifiedAt` when it last changed, in epoch ms.
 */
export type Headline = { id: string; title: string; line: string; modifiedAt: number }

/** A file's headline from its text, `name` standing in where its text names no title; `text` undefined for a type not read. */
export const headlineOf = (id: string, name: string, text: string | undefined, modifiedAt: number): Headline => ({
  id,
  title: (text !== undefined && titleIn(id, text)) || name,
  line: text === undefined ? '' : firstLineIn(id, text),
  modifiedAt,
})
