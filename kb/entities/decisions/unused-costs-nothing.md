---
{
  "reviewed": "2026-12-30",
  "type": "decision",
  "name": "A feature nobody uses costs nothing",
  "summary": "An extension turned off starts no code and contributes nothing, and work done for a view runs only while a client watches it, so the tower's cost at rest is what is in use, not everything it can do.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-24",
  "refs": [
    "hub/PRINCIPLES.md",
    "hub/src/bridge/extensions.ts#resolve",
    "hub/src/shared/extensions.ts#OFF_UNTIL_ON",
    "hub/src/tower/screens.ts#screenMirrors",
    "hub/src/system.ts#watchSystem"
  ]
}
---
**Problem.** The tower grows by capabilities, most of them in use only some of the time, and it runs all day on one
machine beside many workers. A feature that polls, watches or computes whether or not anyone looks at it adds a cost
that grows with every feature added, paid by the work that is in use.

**Why.** The tower is local and should stay cheap to run with many workers and views open for a long time.
Keeping a capability shouldn't need a choice between its cost and removing it: what is off or unwatched
should cost nothing, so adding a capability is never a tax on the ones that are used.

**How.**
- *Off is off.* An extension turned off (`extensions.<id>.off`) is refused before anything starts
  ([`resolve`](ref:hub/src/bridge/extensions.ts#resolve)): no server code runs, and it contributes nothing to the board
  or a page beyond its line in the extensions list. A bundled one can ship off until the user turns it on
  ([`OFF_UNTIL_ON`](ref:hub/src/shared/extensions.ts#OFF_UNTIL_ON), [[extensions]]). Turned off per floor
  (`projects.<p>.capabilities.<cap>.off`), it stays accepted: the floor loses its launch parts and skills, but its
  server module and timers still run, even when every floor has it off. That is a known gap in this rule.
- *Work for a view runs while it is watched.* A session's screen mirror is built when the first viewer opens it and
  dropped a grace period after the last leaves ([`screenMirrors`](ref:hub/src/tower/screens.ts#screenMirrors)); the
  system's `ps` scans and repo watches run only while a client observes it
  ([`watchSystem`](ref:hub/src/system.ts#watchSystem), [[live-system]]), so with no renderer open the tower runs no
  `ps` or git.

**Alternatives considered.** *Computing everything ahead so every view opens instantly*: it spends work on views no one
opens, and the tower already makes a first observer wait for one fresh read. *Removing features to stay fast*: it
loses capability for a cost the shape above avoids.

**Impact.** A review asks of a new timer, watch or background task what stops it when nothing uses it.
[[principles]] states it as a rule.
