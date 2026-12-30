import type { ViewCtx } from '/lib/view.js'

const UNSENT = 'view.quote/composer.unsent'

/** The quote mark a document's unsent notes are drawn with, here as in the document's own foot. */
export const QUOTE = '<svg aria-hidden="true" width="1em" height="1em" viewBox="0 0 16 16" fill="currentColor"><path d="M2.5 8.2C2.5 5.6 3.9 3.8 6.3 3.3l.4 1.1C5.4 4.9 4.8 5.8 4.7 7H7v5.5H2.5zM9 8.2c0-2.6 1.4-4.4 3.8-4.9l.4 1.1c-1.3.5-1.9 1.4-2 2.6h2.3v5.5H9z"/></svg>'

/** Unsent notes in words: `1 note`, `2 notes`. */
export const notesWords = (count: number) => `${count} note${count === 1 ? '' : 's'}`

/** Quote owns the notes. Messages only reads its per-document counts. */
export const watchNotes = (tower: ViewCtx['tower'], draw: (notes: Record<string, number>) => void) => {
  const read = async () => draw((await tower.store.get(UNSENT) as Record<string, number> | undefined) ?? {})
  void read()
  return tower.store.on((key) => {
    if (key === UNSENT) void read()
  })
}
