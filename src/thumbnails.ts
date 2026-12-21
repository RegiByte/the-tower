/**
 * Thumbnails of the images workers show, for a grid or a list row to draw without reading each image whole. Each is
 * drawn once by the platform's thumbnailer (`Platform.drawThumbnail`: macOS's `sips`; Linux and WSL have none), its longer side at
 * most `THUMBNAIL_PX`, and kept under the system's cache by a key of
 * what made it (this module's version, the size, the file's path, length and modification time): a changed file draws
 * again, and the folder is safe to delete.
 */
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, renameSync, statSync } from 'node:fs'
import path from 'node:path'
import type { Platform } from './platform.ts'

/** Three across a phone's width at 3x, with room to spare. */
export const THUMBNAIL_PX = 480
const DRAWN_BY = 1

/** The draws under way, by key: a second request for a thumbnail being drawn waits on the same draw. */
const drawing = new Map<string, Promise<string>>()

/** The PNG thumbnail of the image at `file` in the cache folder `cache`, drawn if it isn't there yet; never larger than the image. */
export const thumbnailOf = async (draw: NonNullable<Platform['drawThumbnail']>, cache: string, file: string): Promise<string> => {
  const { size, mtimeMs } = statSync(file)
  const key = createHash('sha256').update(`${DRAWN_BY}\0${THUMBNAIL_PX}\0${file}\0${size}\0${mtimeMs}`).digest('hex')
  const dir = path.join(cache, 'thumbnails')
  const out = path.join(dir, `${key}.png`)
  if (existsSync(out)) return out
  const under = drawing.get(key)
  if (under) return under
  const drawingNow = drawn(draw, file, dir, key, out).finally(() => drawing.delete(key))
  drawing.set(key, drawingNow)
  return drawingNow
}

/** Draws the thumbnail of `file` to `out`, through a file of its own in `dir` renamed into place once whole. */
const drawn = async (draw: NonNullable<Platform['drawThumbnail']>, file: string, dir: string, key: string, out: string): Promise<string> => {
  mkdirSync(dir, { recursive: true })
  const partial = path.join(dir, `${key}.${randomUUID()}.drawing.png`)
  await draw(file, partial, THUMBNAIL_PX)
  renameSync(partial, out)
  return out
}
