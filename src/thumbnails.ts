/**
 * Thumbnails of the images workers show, for a grid or a list row to draw without reading each image whole. Each is
 * drawn once by macOS's `sips`, its longer side at most `THUMBNAIL_PX`, and kept under the system's cache by a key of
 * what made it (this module's version, the size, the file's path, length and modification time): a changed file draws
 * again, and the folder is safe to delete.
 */
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, renameSync, statSync } from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)

/** Three across a phone's width at 3x, with room to spare. */
export const THUMBNAIL_PX = 480
const DRAWN_BY = 1

/** The media types `sips` reads: a thumbnail is drawn only of these. */
export const THUMBNAIL_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/heic', 'image/tiff', 'image/bmp'])

/** The longer side of the image at `file`, in pixels. */
const longerSide = async (file: string): Promise<number> => {
  const { stdout } = await run('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', file])
  const sides = [...stdout.matchAll(/pixel(?:Width|Height): (\d+)/g)].map((m) => Number(m[1]))
  if (sides.length !== 2) throw new Error(`sips read no size of ${file}: ${stdout.trim()}`)
  return Math.max(...sides)
}

/** The PNG thumbnail of the image at `file` in the cache folder `cache`, drawn if it isn't there yet; never larger than the image. */
export const thumbnailOf = async (cache: string, file: string): Promise<string> => {
  const { size, mtimeMs } = statSync(file)
  const key = createHash('sha256').update(`${DRAWN_BY}\0${THUMBNAIL_PX}\0${file}\0${size}\0${mtimeMs}`).digest('hex')
  const dir = path.join(cache, 'thumbnails')
  const out = path.join(dir, `${key}.png`)
  if (existsSync(out)) return out
  mkdirSync(dir, { recursive: true })
  const drawing = path.join(dir, `${key}.${process.pid}.drawing.png`)
  const scale = (await longerSide(file)) > THUMBNAIL_PX ? ['-Z', String(THUMBNAIL_PX)] : []
  await run('sips', [...scale, '-s', 'format', 'png', file, '--out', drawing])
  renameSync(drawing, out)
  return out
}
