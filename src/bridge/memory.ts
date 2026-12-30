/**
 * The machine's memory as its kernel tells it. The level is the kernel's own judgement of pressure, already slow to
 * change: memory in use is high on a quiet day on a Mac, which keeps what it can in its caches and compressor.
 */

/** `unknown` where the kernel gives no level: Linux without pressure stall information. */
export type MemoryLevel = 'normal' | 'warn' | 'critical' | 'unknown'

/** In bytes: the machine's memory, what is in use, and swap in use. */
export type Memory = { total: number; used: number; swap: number; level: MemoryLevel }

const MAC_LEVELS: Record<string, MemoryLevel> = { '1': 'normal', '2': 'warn', '4': 'critical' }

const pages = (vmStat: string, name: string): number => {
  const match = new RegExp(`^${name}:\\s+(\\d+)\\.`, 'm').exec(vmStat)
  if (!match) throw new Error(`vm_stat says nothing of "${name}"`)
  return Number(match[1])
}

const MEGABYTES = { K: 1 / 1024, M: 1, G: 1024 } as const

/**
 * `sysctl -n kern.memorystatus_vm_pressure_level vm.swapusage` and `vm_stat`. In use is as Activity Monitor counts it:
 * wired, what the compressor occupies, and the apps' own pages less the purgeable ones.
 */
export const macMemory = (sysctl: string, vmStat: string, total: number): Memory => {
  const [level, swapUsage = ''] = sysctl.trim().split('\n')
  const swap = /used = ([\d.]+)([KMG])/.exec(swapUsage)
  if (!swap) throw new Error(`sysctl vm.swapusage reads "${swapUsage}", with no swap used`)
  const page = Number(/page size of (\d+) bytes/.exec(vmStat)?.[1])
  if (!page) throw new Error('vm_stat names no page size')
  const used = (pages(vmStat, 'Pages wired down') + pages(vmStat, 'Pages occupied by compressor') + pages(vmStat, 'Anonymous pages') - pages(vmStat, 'Pages purgeable')) * page
  return { total, used, swap: Math.round(Number(swap[1]) * MEGABYTES[swap[2] as keyof typeof MEGABYTES] * 2 ** 20), level: MAC_LEVELS[level!.trim()] ?? 'unknown' }
}

/** The share of the last ten seconds in which some task, or every task (`full`), stalled waiting on memory. */
const PSI_WARN = 10
const PSI_CRITICAL = 10

const avg10 = (psi: string, kind: 'some' | 'full'): number | undefined => {
  const value = new RegExp(`^${kind} avg10=([\\d.]+)`, 'm').exec(psi)?.[1]
  return value === undefined ? undefined : Number(value)
}

/** `/proc/meminfo`, and `/proc/pressure/memory` where the kernel has it. */
export const linuxMemory = (meminfo: string, psi: string | undefined): Memory => {
  const kib = (name: string) => {
    const match = new RegExp(`^${name}:\\s+(\\d+) kB`, 'm').exec(meminfo)
    if (!match) throw new Error(`/proc/meminfo says nothing of ${name}`)
    return Number(match[1]) * 1024
  }
  const total = kib('MemTotal')
  const some = psi === undefined ? undefined : avg10(psi, 'some')
  const full = psi === undefined ? undefined : avg10(psi, 'full')
  const level: MemoryLevel = some === undefined ? 'unknown' : (full ?? 0) >= PSI_CRITICAL ? 'critical' : some >= PSI_WARN ? 'warn' : 'normal'
  return { total, used: total - kib('MemAvailable'), swap: kib('SwapTotal') - kib('SwapFree'), level }
}
