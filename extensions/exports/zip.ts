import { crc32, deflateRawSync } from 'node:zlib'

/** A file in an archive: its path inside it, its bytes, and whether they are deflated or stored as they are. */
export type ZipEntry = { name: string; bytes: Uint8Array; deflate: boolean }

/** Whether an archive can date its entries at this moment: an MS-DOS date holds the years 1980 to 2107. */
export const datable = (at: Date) => at.getFullYear() >= 1980 && at.getFullYear() <= 2107

/** A moment as an archive's entries carry it: MS-DOS time and date, in the zone of the system writing it, to two seconds. */
const dosTime = (at: Date) => (at.getHours() << 11) | (at.getMinutes() << 5) | (at.getSeconds() >> 1)
const dosDate = (at: Date) => ((at.getFullYear() - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate()

/** The flag that says an entry's name is UTF-8. */
const UTF8 = 0x0800
/** A regular file readable by all, as a Unix extractor sets it. */
const FILE_MODE = 0o100644 << 16

/**
 * A ZIP archive of the entries in order, every one dated `at`: the same entries and moment give the same bytes. Plain
 * PKZIP 2.0, no ZIP64, which every extractor reads: under 4 GB and 65,535 entries, which an export never nears.
 */
export const zip = (entries: ZipEntry[], at: Date): Uint8Array => {
  const parts: Uint8Array[] = []
  const directory: Uint8Array[] = []
  let offset = 0
  for (const { name, bytes, deflate } of entries) {
    const path = Buffer.from(name, 'utf8')
    const data = deflate ? deflateRawSync(bytes) : bytes
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(UTF8, 6)
    local.writeUInt16LE(deflate ? 8 : 0, 8)
    local.writeUInt16LE(dosTime(at), 10)
    local.writeUInt16LE(dosDate(at), 12)
    local.writeUInt32LE(crc32(bytes), 14)
    local.writeUInt32LE(data.byteLength, 18)
    local.writeUInt32LE(bytes.byteLength, 22)
    local.writeUInt16LE(path.length, 26)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE((3 << 8) | 20, 4)
    central.writeUInt16LE(20, 6)
    local.copy(central, 8, 6, 30)
    central.writeUInt32LE(FILE_MODE >>> 0, 38)
    central.writeUInt32LE(offset, 42)
    parts.push(local, path, data)
    directory.push(central, path)
    offset += local.length + path.length + data.byteLength
  }
  const size = directory.reduce((sum, part) => sum + part.byteLength, 0)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(size, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...parts, ...directory, end])
}
