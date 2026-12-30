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

const GB = 1e9

/**
 * A volume enters a level under `enter` free and leaves it only over `leave`, so one sitting at the line doesn't flap
 * between levels as files come and go.
 */
const DISK = { tight: { enter: 20 * GB, leave: 25 * GB }, severe: { enter: 5 * GB, leave: 8 * GB } } as const

const MEMORY: Partial<Record<MemoryLevel, PressureLevel>> = { warn: 'tight', critical: 'severe' }

const RANK = { normal: 0, tight: 1, severe: 2 } as const

const HEAVIEST = 3

/** A volume's level, given the level its pressure stood at before. */
const diskLevel = (free: number, before: PressureLevel | undefined): PressureLevel | undefined => {
  const past = (level: PressureLevel) => free < (before !== undefined && RANK[before] >= RANK[level] ? DISK[level].leave : DISK[level].enter)
  return past('severe') ? 'severe' : past('tight') ? 'tight' : undefined
}

/**
 * The pressure now from the memory level, each volume's free space and the sessions' memory, given the pressure before
 * (`undefined` when there was none). Memory is the kernel's level, already slow to change; each volume holds its level
 * until it is clear of the line. The worse of memory and disk wins, memory on a tie.
 */
export const pressureOf = (
  reading: { memory: MemoryLevel; volumes: VolumeFree[]; sessions: SessionMemory[] },
  before: Pressure | undefined,
  now: number,
): Pressure | undefined => {
  const memory = MEMORY[reading.memory]
  const heldBefore = before?.why === 'disk' ? before.level : undefined
  const disks = reading.volumes
    .flatMap((volume) => {
      const level = diskLevel(volume.free, before?.why === 'disk' && before.disk?.dir === volume.dir ? heldBefore : undefined)
      return level ? [{ volume, level }] : []
    })
    .sort((a, b) => RANK[b.level] - RANK[a.level] || a.volume.free - b.volume.free)
  const disk = disks[0]
  const level = [memory, disk?.level].reduce<PressureLevel | undefined>((worst, l) => (l && (!worst || RANK[l] > RANK[worst]) ? l : worst), undefined)
  if (!level) return undefined
  const why = memory === level ? 'memory' : 'disk'
  const heaviest = [...reading.sessions]
    .sort((a, b) => b.rss - a.rss)
    .slice(0, HEAVIEST)
    .map(({ session, rss }) => ({ session, mb: Math.round(rss / 1e8) * 100 }))
  return {
    level,
    why,
    ...(why === 'disk' && { disk: { dir: disk!.volume.dir, freeGb: Math.round(disk!.volume.free / GB) } }),
    since: before?.since ?? now,
    heaviest,
  }
}
