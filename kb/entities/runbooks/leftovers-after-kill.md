---
{
  "reviewed": "2026-12-31",
  "type": "runbook",
  "name": "Leftovers after a kill",
  "summary": "Processes a session started can outlive it (servers, nohup'd or detached jobs); they are found by the TOWER_SESSION_ID they inherited, listed by tower ps and on the card, and ended by reap.",
  "in": "tower",
  "refs": [
    "hub/src/bridge/resources.ts#resources",
    "hub/src/bridge/resources.ts#parseProcesses",
    "hub/src/machine.ts#resourcesOf",
    "hub/src/machine.ts#scanProcesses",
    "hub/src/machine.ts#reap",
    "hub/src/tower/dispatch.ts#reapSession",
    "hub/src/tower/dispatch.ts#reapProcess",
    "hub/src/views/card.ts#mount",
    "hub/src/bridge/verbs.ts#cardVerbs",
    "hub/src/cli.ts",
    "hub/src/bridge/prunable.ts#prunable"
  ]
}
---
**Symptom.** A session is exited or lost, yet a port it opened still answers. Its card lists what it left running
(pid, ports, orphan, command) and offers `reap` ([`cardVerbs`](ref:hub/src/bridge/verbs.ts#cardVerbs)), and each
renderer lists them where it draws the card. `tower ls` sums them per session. While the session still runs, the tower
page's card head reads the same list as its servers instead: "serving :4802", each listening process with Open beside
(on a page served on `127.0.0.1`, `localhost` or `[::1]`: elsewhere `localhost` is the viewing device, and the row says
to open it on the tower's machine) and End, the processes with no port folded under them
([`mount`](ref:hub/src/views/card.ts#mount)); "left running", in the broken tone for an orphan, only once it stopped.

**Where to look first.** `tower ps`: every [[leftover]] with its session, pid, `orphan` (re-parented out of
the host's process tree) and listening ports. The list is read from `ps` and `lsof`
([`resourcesOf`](ref:hub/src/machine.ts#resourcesOf)), and the live system refreshes it every 5 s while a renderer holds the board, so a card lags
a little. A reap reads it afresh when no renderer does. The scan recognizes this checkout's host script and
detached hosts from other checkouts by the tower's dated log import and host script path
([`runsHost`](ref:hub/src/machine.ts#runsHost)). A sandbox's runtime is excluded just like this system's own.
Its descendants remain visible in the machine-wide list and count as orphans only outside the hosts' trees.

**Likely causes.**
- Killing a session hangs up its PTY. Its ordinary descendants die; whatever ignores SIGHUP or left the terminal's
  session (`nohup`, `&` from Claude's Bash, daemons, detached spawns) survives. Every one still carries
  `TOWER_SESSION_ID`, which is how [`resources`](ref:hub/src/bridge/resources.ts#resources) finds them; the
  session's own Claude, a direct child of a host, is never one.
- A Claude Code background job runs the session's Claude in its own daemon, still marked: it lists as a leftover.
- An agent's test processes (a test tower, headless Chrome) started from a tower session.
- Apple platform binaries hide their environment and are never listed
  ([`parseProcesses`](ref:hub/src/bridge/resources.ts#parseProcesses)).

**Fix.** Reap: the card's `reap`, which ends that session's leftovers
([`reapSession`](ref:hub/src/tower/dispatch.ts#reapSession); `refused` when it left nothing), one of them alone
(`reap/process`, [`reapProcess`](ref:hub/src/tower/dispatch.ts#reapProcess); `refused` unless that pid is one of the
session's leftovers), or `tower reap <id>`; `tower reap` with no id ends what every session of its system root no longer live left running.
The machine's processes carry the sessions of every root on it (a sandbox's too), so a root reaps only sessions
whose logs it holds: a sandbox's host knows none of the real sessions as live. The floor's Tidy lists
the same, per floor, with idle workers and landed worktrees, and ends what it listed in one press ([[tidy]]). Reap sends SIGTERM
([`reap`](ref:hub/src/machine.ts#reap)): check `tower ps` afterwards. Reaping a session also ends its background
jobs. A process started from inside a session that must outlive it (a daemon) is started through the scrub
([[env-scrub]]), or it becomes that session's leftover.
