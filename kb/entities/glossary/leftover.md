---
{
  "reviewed": "2026-12-29",
  "type": "term",
  "name": "Leftover",
  "summary": "A process a session left running on the machine, found by the TOWER_SESSION_ID every descendant inherits; the session's own runtime is not one: the host's child, and what a launcher the host started (TOWER_LAUNCHER, set on it alone: `tower codex`) starts, its app-server and TUI. An orphan was re-parented out of the host's process tree (to launchd, or WSL's init relay). Once its session no longer runs, the floor's Tidy reaps it.",
  "in": "tower",
  "refs": [
    "hub/src/bridge/resources.ts#resources",
    "hub/src/bridge/resources.ts#LAUNCHER",
    "hub/src/machine.ts#resourcesOf",
    "hub/src/bridge/prunable.ts#prunable"
  ]
}
---
