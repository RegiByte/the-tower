---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "Memory and CPU per worker: the core measures, a person acts",
  "summary": "The core reads each process's memory and CPU in the scan it already runs and credits them to their owner (each worker with its own Claude and its sandbox, jobs, shells, the tower, the rest); `GET /machine` and `tower machine` give the numbers, read fresh when asked. Nothing is killed or held: CPU is busy, not pressure.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-30",
  "refs": [
    "hub/src/bridge/footprints.ts#ownersOf",
    "hub/src/bridge/footprints.ts#footprints",
    "hub/src/bridge/memory.ts#macMemory",
    "hub/src/bridge/memory.ts#linuxMemory",
    "hub/src/bridge/resources.ts#CREDIT",
    "hub/src/bridge/resources.ts#parseProcesses",
    "hub/src/machine.ts#readMachine",
    "hub/src/machine.ts#volumesOf",
    "hub/src/tower/http-reads.ts#sessionReads",
    "hub/src/directory.ts#machineLines",
    "hub/scripts/sandbox.ts",
    "hub/src/bridge/pressure.ts#stepPressure",
    "hub/src/bridge/board.ts#Board",
    "hub/src/system.ts#watchSystem",
    "hub/extensions/machine/server.ts#askOf",
    "hub/extensions/machine/server.ts#badgesOf"
  ]
}
---
**Problem.** Many workers share one machine, each a Claude of about 300 MB plus what it starts: a sandbox (a whole
tower with its own sessions), headless Chrome, builds. When the machine slows down, nothing said who holds what, and
the [[leftover]] scan, which already lists every process, left out each session's own Claude on purpose.

**How.** The scan `ps` gains two columns, resident memory and CPU, at no measurable cost
([`parseProcesses`](ref:hub/src/bridge/resources.ts#parseProcesses)). [`ownersOf`](ref:hub/src/bridge/footprints.ts#ownersOf)
credits each process to an owner, in order: the session a tool credited it to (`TOWER_FOR_SESSION`,
[`CREDIT`](ref:hub/src/bridge/resources.ts#CREDIT)), its own session's mark (`TOWER_SESSION_ID`, so a session's own
Claude counts), being one of this system's daemons by their pid files (`tower`), a child of the terms daemon
(`shells`) or the jobs daemon (`jobs`); else its parent's owner, so a program that hides its environment (Apple's own
binaries do) counts as whoever started it, and what launchd or init started unmarked is `rest`.
[`footprints`](ref:hub/src/bridge/footprints.ts#footprints) sums each owner.

The sandbox unsets `TOWER_SESSION_ID`, so its sessions are no [[leftover]] of the worker, and the scrub
([[env-scrub]]) drops it from every daemon. [`sandbox.ts`](ref:hub/scripts/sandbox.ts) sets `TOWER_FOR_SESSION` to the
worker's id instead, which the scrub keeps, so the sandbox's daemons and all they start count toward the worker.
`resources()` never reads it: it credits, and makes nothing a leftover or reapable.

The memory read is the kernel's own ([`macMemory`](ref:hub/src/bridge/memory.ts#macMemory): the pressure level
`kern.memorystatus_vm_pressure_level`, `vm_stat`, swap; [`linuxMemory`](ref:hub/src/bridge/memory.ts#linuxMemory):
`/proc/meminfo` and pressure stall information, `unknown` without it). Volumes are the system root's and the floors'
dirs, each volume once ([`volumesOf`](ref:hub/src/machine.ts#volumesOf)). [`readMachine`](ref:hub/src/machine.ts#readMachine)
reads all three fresh for `GET /machine` ([`sessionReads`](ref:hub/src/tower/http-reads.ts#sessionReads)), which names
each session the tower holds by its callsign; `tower machine` prints it
([`machineLines`](ref:hub/src/directory.ts#machineLines)). Nothing runs while nobody asks ([[unused-costs-nothing]]).

**Pressure on the board.** While the machine is watched, the same 5 s scan, then a read of its own so its failure
costs only the pressure, reads the memory level and the volumes' free space, and
[`stepPressure`](ref:hub/src/bridge/pressure.ts#stepPressure) turns them, with the state before, into the next state,
whose `pressure` is `board.machine` ([`Board`](ref:hub/src/bridge/board.ts#Board)): absent while the machine has room,
so an ordinary day costs the board nothing, else `tight` or `severe`, why (`memory` or `disk`, naming the volume),
`since` the episode's start, and the three heaviest sessions the tower holds, in megabytes rounded to 100. Memory
follows the kernel's level (warn is tight, critical severe), rising at once and falling only once the kernel has said
less for a minute: macOS's level is slow already, but Linux's comes from a ten-second stall average that crosses its
line from scan to scan. A volume is tight under 20 GB free and severe under 5 GB, and leaves each only over 25 GB and
8 GB, each short volume's level held in the state, so one sitting at the line doesn't flap. A percentage of the volume
is no measure: a large disk at 10% free has room for weeks. `since` holds while the level stays above normal, so a
notice dismissed for an episode stays dismissed until the next. The state is the one piece kept here: the hysteresis
needs it. It lives in memory, and starts again from none when nobody observes, so a reading from hours before judges
nothing. `GET /machine` gives the pressure as it would read now.

**Saying it.** The bundled `machine` extension ([`askOf`](ref:hub/extensions/machine/server.ts#askOf),
[`badgesOf`](ref:hub/extensions/machine/server.ts#badgesOf)) reads `board.machine` and starts nothing. While memory is
the cause, tight or severe, each of the heaviest workers' cards carries a badge with what it uses; disk pressure badges no one,
since no worker's memory is its cause. While memory or disk is severe, one ask rings beside the waits, keyed by the
episode's `since` and its cause (memory, or the volume), so the user's dismissal (`marks/dismiss`) holds until the next episode and a cause that comes up later is asked anew: it names the heaviest
worker and opens its card, where ending what it left running already is, or names the volume. The page and Tower 3D
draw both; the phone draws asks and no card badges, and the ask names the worker either way. Turned off, it costs
nothing, and the core's read and board field stay for anyone else to draw. Nothing is ended or held on hires: a person
acts.

Resident memory counts a page shared by several processes in each and leaves out what the compressor holds, so the
owners' sum is no measure of memory in use: it ranks owners, and the read says so. The rest and the tower are named
apart so a reading never blames a worker for what a browser or the tower itself holds.

**Alternatives considered.** An extension doing its own scan, as the community's tower-extension-compute does (its
owner rules and parent crediting shaped these): a second `ps` beside the core's, with owner rules to keep in step by
hand, run on a timer whether or not anyone watches. Footprints on every card: memory and CPU change every scan, so the
board would rebuild and push for every client every 5 s; the numbers belong in a read. `top -l 1` for each process's
physical footprint: it samples for a second. Raising anything on CPU: busy is not pressure.

**Impact.** A worker or the user can see at once which worker, job or app holds the machine, and a coordinator can
look before hiring, and the user hears about it only when it is severe. No host change; the board grows by one field, there only while it matters.
