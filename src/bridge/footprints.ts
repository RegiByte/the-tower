/**
 * Whose memory and CPU the machine's processes are: each worker's (its own Claude, what it started, and what a tool
 * started for it under `CREDIT`), the jobs daemon's jobs, the terms daemon's shells, the tower's own daemons, and the
 * rest of the machine. Resident memory counts a page shared by several processes in each of them and leaves out what
 * the compressor holds, so the owners' sum is no measure of memory in use: it ranks them.
 */
import type { Process } from './resources.ts'

/** The tower's own daemons by pid: its host, terms, jobs and the tower server. */
export type Daemons = Map<number, 'host' | 'terms' | 'jobs' | 'tower'>

export type Owner = { t: 'session'; session: string } | { t: 'jobs' } | { t: 'shells' } | { t: 'tower' } | { t: 'rest' }

/** What an owner's processes use: resident memory in bytes, CPU in percent of one core, and how many there are. */
export type Use = { rss: number; cpu: number; procs: number }

export type Footprint = Owner & Use

const REST: Owner = { t: 'rest' }

/**
 * A process's owner: the session it is credited to, then its own session's mark, then being one of the tower's daemons
 * or a child of the terms or jobs daemon; else its parent's, so a program that hides its environment (Apple's own
 * binaries do) counts as whoever started it. What launchd or init started with no mark is the rest of the machine.
 */
export const ownersOf = (procs: Process[], daemons: Daemons): Map<number, Owner> => {
  const byPid = new Map(procs.map((proc) => [proc.pid, proc]))
  const owners = new Map<number, Owner>()
  const ownerOf = (pid: number, seen: Set<number>): Owner => {
    const known = owners.get(pid)
    if (known) return known
    const proc = byPid.get(pid)
    if (!proc || seen.has(pid)) return REST
    seen.add(pid)
    const credited = proc.credit ?? proc.session
    const parent = daemons.get(proc.ppid)
    const owner: Owner =
      credited !== undefined
        ? { t: 'session', session: credited }
        : daemons.has(pid)
          ? { t: 'tower' }
          : parent === 'terms'
            ? { t: 'shells' }
            : parent === 'jobs'
              ? { t: 'jobs' }
              : proc.ppid <= 1
                ? REST
                : ownerOf(proc.ppid, seen)
    owners.set(pid, owner)
    return owner
  }
  for (const { pid } of procs) ownerOf(pid, new Set())
  return owners
}

const keyOf = (owner: Owner): string => (owner.t === 'session' ? `session:${owner.session}` : owner.t)

/** Each owner's use, heaviest in memory first. */
export const footprints = (procs: Process[], daemons: Daemons): Footprint[] => {
  const owners = ownersOf(procs, daemons)
  const uses = new Map<string, Footprint>()
  for (const proc of procs) {
    const owner = owners.get(proc.pid)!
    const key = keyOf(owner)
    const use = uses.get(key) ?? { ...owner, rss: 0, cpu: 0, procs: 0 }
    uses.set(key, { ...use, rss: use.rss + proc.rss, cpu: use.cpu + proc.cpu, procs: use.procs + 1 })
  }
  return [...uses.values()].sort((a, b) => b.rss - a.rss)
}
