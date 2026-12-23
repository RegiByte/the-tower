import type { ViewCtx } from '/lib/view.js'

const UNSENT = 'view.quote/composer.unsent'

/** Quote owns the notes. Messages only reads its per-document counts. */
export const watchNotes = (tower: ViewCtx['tower'], draw: (notes: Record<string, number>) => void) => {
  const read = async () => draw((await tower.store.get(UNSENT) as Record<string, number> | undefined) ?? {})
  void read()
  return tower.store.on((key) => {
    if (key === UNSENT) void read()
  })
}
