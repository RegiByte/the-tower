import type { Board, Card, CardShown, Floor, KeptBy, SessionRef, Wait } from '/lib/board.js'
import type { Brief } from '/lib/brief.js'
import type { ShelfSelf, StreamMsg, Tower } from '/lib/client.js'

export type { Board, Card, Floor, KeptBy, SessionRef, ShelfSelf, Brief, Wait, StreamMsg, Tower }

/** A showing in a floor's gallery (`galleryOf`): what was shown, under the worker that carries it now. */
export type GalleryShowing = { worker: SessionRef; shown: CardShown }

export type Shell = Board['shells'][number]
export type Today = Board['today']

declare global {
  interface Window {
    tower: Tower
  }
}

/** `get` over a path its typed templates can't name: a shelf's file list (JSON). */
const read = (tower: Tower, path: string) => (tower.get as (path: string) => Promise<unknown>)(path)
export const shelfFiles = (tower: Tower, project: string, n: number) => read(tower, `shelf/${project}/${n}`) as Promise<string[]>
