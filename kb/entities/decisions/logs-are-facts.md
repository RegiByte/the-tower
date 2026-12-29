---
{
  "reviewed": "2026-12-29",
  "type": "decision",
  "name": "Logs are the facts; everything else is derived",
  "summary": "Four kinds of stored state: the config (intent), the append-only logs (facts, one writer per log, each fact what happened and not a copy of a tool's output), the collections (files kept for later) and the installations (versions of extensions a registry put in place, never edited, removed when nothing names them); status, facts, screens, resume chains and the workers they make (callsign and showings across resumes) are computed from them.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-09-30",
  "refs": [
    "hub/src/shared/model.ts#LogEvent",
    "hub/src/messaging/writer.ts#openWriter",
    "hub/src/bridge/facts.ts#factsOf",
    "hub/src/bridge/chains.ts#resumes",
    "hub/src/host/session.ts#hookFact",
    "hub/src/bridge/status.ts#statusOf"
  ]
}
---
**Context.** Renderers come and go, and what a renderer wants to show keeps changing (status, waiting on
you, cost, resume chains). Stored derived state goes stale and needs migrations.

**Decision.** The host appends every fact about a session to one asciicast-shaped log: output, input,
resizes, hook and mod events, exit. Nothing else about a session is stored. Which session resumes which is
derived from Claude's `session_id` in the hooks, never written down. The rule:

- **Four kinds of stored state.** The config (intent), the logs (facts), the collections ([[collections]]): files a
  project keeps for later, which are neither intent nor facts about a session, and the installations
  ([[system-root]]): versions of extensions a registry put in place, never edited, removed when nothing names them.
  An installation is code that runs or data that carries meaning, kept on disk where the tower sees it; it is not a
  cache, since the tower loads it as it is and its source can't always be fetched again.
- **One writer per log.** The host writes the session logs (`sessions/`) and stays the single writer of everything
  about a session; the jobs daemon writes the jobs log (`jobs/`), what happened to each command it runs, since a job's
  end must be written by what outlives the tower ([[jobs-own-daemon]]); the tower writes the logs of what it observes
  that belong to no session, and each project's (`streams/`, [[probes]], [[policies]]), and the messaging log
  (`messaging/`): what it did for each caller who posted, followed or acknowledged, which it alone checks and appends
  ([[messaging-log]]). A stream is a log. Among the tower's own streams is `streams/system/tower.marks/`, what the
  user did about what waits on them: [`marksStep`](ref:hub/src/bridge/marks.ts#marksStep) folds its `d {keys}` facts,
  each the keys the user dismissed (`marks/dismiss`), into the board's `dismissed`, and its `s {workers}` facts, each
  worker the user saw up to its turns (`marks/seen`), into the board's `finished`, and its `z {worker, until}` and
  `w {worker}` facts, a worker snoozed until a time (or until it needs the user) and one woken (`marks/snooze`,
  `marks/wake`), into the board's `snoozed`, so a dismissal, a seeing and a snooze hold on every device and no browser
  keeps one of its own ([[waiting-on-you]]). A snooze's end is never written: whether it stands is read against the
  clock as the board is built ([`snoozeStands`](ref:hub/src/bridge/marks.ts#snoozeStands)). Which answers are no news on the first start
  is derived from the stream's first fact, never written as a baseline.
- **A fact is what happened, not a copy.** The host appends a hook as [`hookFact`](ref:hub/src/host/session.ts#hookFact)
  of its body: `PostToolUse` without its `tool_response`, everything else as posted. A tool's
  output is a copy of what the runtime keeps in its own transcript (`transcript_path` is on every hook); kept in the log it
  was most of its bytes, read by nothing, and a second copy of every secret a tool read. The trim lives where the host
  appends, so it holds for every transport that posts a hook (Codex posts `PostToolUse` too). A tool's input is a
  fact once: the Claude mod no longer subscribes to the classic `PreToolUse` and `PostToolUse`, which repeated the
  input of its `tool.call` and the session's context on every call, read only as the call's start and end; its
  `tower.tool.ran` carries the input a call ran with only when Claude changed it ([[tower-mod]]).
- **A cache is not state.** A fold's result at a byte offset of a log is a cache: logs are append-only, so a checkpoint
  keyed by its log, offset and the code that made it stays valid; it is never authoritative, always safe to delete,
  and recomputed from the log when missing ([[fold-checkpoints]]).

**Alternatives considered.**
- A status database or per-session state file updated by the host: it puts interpretation in the one process that
  cannot be restarted cheaply.
- Keeping tool output with a retention window: a pruner rewrites append-only files, for bytes nothing reads.
- Trimming tool output in the hook command or the mod: any other poster would bring the bodies back; the host is the
  single writer, so the rule is stated once there.

**Consequences.** A new fact is a new fold step, and it applies to every past session retroactively, with one
exception: a fact read from output after the first prompt reaches only the sessions whose screen recording is still
kept. Tidy trims an archive's screen recording to its last frame when `retention.screenDays` is set
([[log-retention]]), and the output it drops is gone; a trimmed archive stays under the rule it was split by, and a
later, wider rule doesn't reach its output. Logs
are replayed to answer questions, which costs time on large logs (`/screen` replays the whole log). A fold step that
ever wants a tool's output reads Claude's transcript, not the log.
