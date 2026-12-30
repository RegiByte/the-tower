/**
 * Whether the machine is short of memory or disk, worth a person's look: the kernel's own memory level, and the free
 * space of the volumes the tower writes to. CPU is never pressure: a busy machine is doing its work.
 */
import type { MemoryLevel } from './memory.ts'

export type PressureLevel = 'tight' | 'severe'

/** A volume as the pressure reads it: its first dir names it, `free` in bytes. */
export type VolumeFree = { dir: string; free: number }

/** A session's resident memory in bytes. */
export type SessionMemory = { session: string; rss: number }

/**
 * The machine while it is under pressure, absent while it isn't. `since`: when this episode began, kept while the level
 * stays above normal, so a notice dismissed for it stays dismissed until the next. `heaviest`: the sessions using the
 * most memory, their megabytes rounded to 100 so the board doesn't move with each scan's small change.
 */
export type Pressure = {
  level: PressureLevel
  why: 'memory' | 'disk'
  /** The volume that is short, when `why` is disk. */
  disk?: { dir: string; freeGb: number }
  since: number
  heaviest: { session: string; mb: number }[]
}

/**
 * What the next reading is judged against: the memory level held, and since when the kernel has said less (`lower`);
 * each short volume's level, by its first dir; and the pressure they made.
 */
export type PressureState = { memory?: { level: PressureLevel; lower?: number }; disks: Record<string, PressureLevel>; pressure?: Pressure }

export const NO_PRESSURE: PressureState = { disks: {} }

const GB = 1e9

/**
 * A volume enters a level under `enter` free and leaves it only over `leave`, so one sitting at the line doesn't flap
 * between levels as files come and go.
 */
const DISK = { tight: { enter: 20 * GB, leave: 25 * GB }, severe: { enter: 5 * GB, leave: 8 * GB } } as const

const MEMORY: Partial<Record<MemoryLevel, PressureLevel>> = { warn: 'tight', critical: 'severe' }

/**
 * How long the kernel must say less before the memory level drops: macOS's level is slow to change already, but
 * Linux's comes from a ten-second stall average that crosses its line from one scan to the next.
 */
const MEMORY_EASES_MS = 60_000

const RANK = { normal: 0, tight: 1, severe: 2 } as const

const HEAVIEST = 3

const worse = (a: PressureLevel | undefined, b: PressureLevel | undefined): PressureLevel | undefined => (!a ? b : !b ? a : RANK[b] > RANK[a] ? b : a)

/** A volume's level, given the level it held before. */
const diskLevel = (free: number, held: PressureLevel | undefined): PressureLevel | undefined => {
  const past = (level: PressureLevel) => free < (held !== undefined && RANK[held] >= RANK[level] ? DISK[level].leave : DISK[level].enter)
  return past('severe') ? 'severe' : past('tight') ? 'tight' : undefined
}

/** The memory level, rising at once and falling only once the kernel has said less for `MEMORY_EASES_MS`. */
const memoryLevel = (said: PressureLevel | undefined, held: PressureState['memory'], now: number): PressureState['memory'] => {
  if (!held || (said && RANK[said] >= RANK[held.level])) return said && { level: said }
  const lower = held.lower ?? now
  return now - lower >= MEMORY_EASES_MS ? said && { level: said } : { level: held.level, lower }
}

/**
 * The pressure state after a reading of the memory level, each volume's free space and the sessions' memory, at `now`.
 * The worse of memory and the shortest volume wins, memory on a tie.
 */
export const stepPressure = (
  reading: { memory: MemoryLevel; volumes: VolumeFree[]; sessions: SessionMemory[] },
  before: PressureState,
  now: number,
): PressureState => {
  const memory = memoryLevel(MEMORY[reading.memory], before.memory, now)
  const short = reading.volumes.flatMap((volume) => {
    const level = diskLevel(volume.free, before.disks[volume.dir])
    return level ? [{ volume, level }] : []
  })
  const disks = Object.fromEntries(short.map(({ volume, level }) => [volume.dir, level]))
  const disk = short.sort((a, b) => RANK[b.level] - RANK[a.level] || a.volume.free - b.volume.free)[0]
  const level = worse(memory?.level, disk?.level)
  if (!level) return { ...(memory && { memory }), disks }
  const why = memory?.level === level ? 'memory' : 'disk'
  const heaviest = [...reading.sessions]
    .sort((a, b) => b.rss - a.rss)
    .slice(0, HEAVIEST)
    .map(({ session, rss }) => ({ session, mb: Math.round(rss / 1e8) * 100 }))
  const pressure: Pressure = {
    level,
    why,
    ...(why === 'disk' && { disk: { dir: disk!.volume.dir, freeGb: Math.round(disk!.volume.free / GB) } }),
    since: before.pressure?.since ?? now,
    heaviest,
  }
  return { ...(memory && { memory }), disks, pressure }
}
