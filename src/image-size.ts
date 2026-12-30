/**
 * An image's size as a browser lays it out before its bytes arrive: read from the head of its file, never stored. PNG,
 * GIF, WebP and JPEG, a JPEG's EXIF orientation applied, since a browser draws it turned; any other file has none.
 */
import { closeSync, openSync, readSync, statSync } from 'node:fs'

export type ImageSize = { w: number; h: number }

/** How much of a file is read for its size: a JPEG's frame header can sit behind a large EXIF block. */
const HEAD_BYTES = 64 * 1024

const ascii = (b: Uint8Array, at: number, text: string) => [...text].every((c, i) => b[at + i] === c.charCodeAt(0))

const sized = (w: number, h: number): ImageSize | undefined => (w > 0 && h > 0 ? { w, h } : undefined)

const pngSize = (b: Uint8Array, v: DataView) => (ascii(b, 12, 'IHDR') ? sized(v.getUint32(16), v.getUint32(20)) : undefined)

const gifSize = (v: DataView) => sized(v.getUint16(6, true), v.getUint16(8, true))

const webpSize = (b: Uint8Array, v: DataView) => {
  if (ascii(b, 12, 'VP8 ')) return sized(v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff)
  if (ascii(b, 12, 'VP8L')) {
    const bits = v.getUint32(21, true)
    return sized((bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1)
  }
  if (ascii(b, 12, 'VP8X')) return sized((v.getUint32(24, true) & 0xffffff) + 1, (v.getUint32(27, true) & 0xffffff) + 1)
  return undefined
}

/** The EXIF orientation in an APP1 segment starting at `at` (after its length), 1 when it names none. */
const exifOrientation = (b: Uint8Array, v: DataView, at: number, end: number) => {
  if (!ascii(b, at, 'Exif\0\0')) return 1
  const tiff = at + 6
  const little = ascii(b, tiff, 'II')
  const ifd = tiff + v.getUint32(tiff + 4, little)
  if (ifd + 2 > end) return 1
  const entries = v.getUint16(ifd, little)
  for (let i = 0; i < entries; i++) {
    const entry = ifd + 2 + i * 12
    if (entry + 12 > end) return 1
    if (v.getUint16(entry, little) === 0x0112) return v.getUint16(entry + 8, little)
  }
  return 1
}

/** Start-of-frame markers: every SOFn but DHT (C4), JPG (C8) and DAC (CC). */
const isFrame = (marker: number) => marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc

const jpegSize = (b: Uint8Array, v: DataView) => {
  let orientation = 1
  let at = 2
  while (at + 9 < b.length) {
    if (b[at] !== 0xff) return undefined
    const marker = b[at + 1]!
    if (marker === 0xff) {
      at++
      continue
    }
    const length = v.getUint16(at + 2)
    if (marker === 0xe1) orientation = exifOrientation(b, v, at + 4, Math.min(at + 2 + length, b.length))
    if (isFrame(marker)) {
      const h = v.getUint16(at + 5)
      const w = v.getUint16(at + 7)
      return orientation >= 5 && orientation <= 8 ? sized(h, w) : sized(w, h)
    }
    at += 2 + length
  }
  return undefined
}

/** The size of the image whose file starts with `head`, or `undefined` for a format this doesn't read or a head cut short. */
export const imageSizeOf = (head: Uint8Array): ImageSize | undefined => {
  const v = new DataView(head.buffer, head.byteOffset, head.byteLength)
  try {
    if (head.length >= 24 && ascii(head, 0, '\x89PNG\r\n\x1a\n')) return pngSize(head, v)
    if (head.length >= 10 && (ascii(head, 0, 'GIF87a') || ascii(head, 0, 'GIF89a'))) return gifSize(v)
    if (head.length >= 30 && ascii(head, 0, 'RIFF') && ascii(head, 8, 'WEBP')) return webpSize(head, v)
    if (head.length >= 4 && head[0] === 0xff && head[1] === 0xd8) return jpegSize(head, v)
  } catch (err) {
    if (err instanceof RangeError) return undefined
    throw err
  }
  return undefined
}

/** Why a path a message names can't be read, as a message's words may name any path. */
const UNREADABLE = new Set(['EACCES', 'EPERM', 'ENOTDIR', 'ENAMETOOLONG', 'ELOOP'])

/** The size of the image in the regular file at `file`, or `undefined` when it isn't one, isn't there or isn't an image this reads. */
export const imageSizeAt = (file: string): ImageSize | undefined => {
  let fd: number
  let stat
  try {
    stat = statSync(file, { throwIfNoEntry: false })
    if (!stat?.isFile()) return undefined
    fd = openSync(file, 'r')
  } catch (err) {
    if (UNREADABLE.has((err as NodeJS.ErrnoException).code!)) return undefined
    throw err
  }
  try {
    const head = new Uint8Array(Math.min(HEAD_BYTES, stat.size))
    const read = readSync(fd, head, 0, head.length, 0)
    return imageSizeOf(head.subarray(0, read))
  } finally {
    closeSync(fd)
  }
}
