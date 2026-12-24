---
{
  "type": "decision",
  "name": "The tower is a directory for its agents, and carries their messages",
  "summary": "Every worker the tower runs can learn who it is and who else is on duty, on every floor, through a tower command the mod puts on its PATH; a Claude worker reaches a live peer through Claude Code's own session messaging, by the peer name the board joins onto each card, and the tower carries messages of its own that outlive sessions and restarts, addressed to workers, in its messaging log.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-10-04",
  "reviewed": "2026-12-24",
  "refs": ["hub/src/cli-verbs.ts#CLI_VERBS", "hub/src/directory.ts#cardAt", "hub/src/directory.ts#cardFacts", "hub/src/shared/crews.ts#workerAt", "hub/src/shared/crews.ts#holdersOf", "hub/src/mod/bin/tower", "hub/src/mod/skills/handbook/SKILL.md", "hub/src/bridge/resources.ts#sessionClaudes", "hub/src/bridge/resources.ts#registrationFile", "hub/src/machine.ts#peersIn", "hub/src/bridge/board.ts#board", "hub/src/shared/launches.ts#resumeRequest", "hub/src/bridge/chains.ts#resumeName", "hub/src/shared/callsign.ts#callsigns", "hub/src/shared/launches.ts#spawnRequest", "hub/src/shared/spawn-form.ts#spawnCall"]
}
---
**Problem.** The user names workers by [[callsign]] ("reach out to DAEDALUS-88"), but a worker knew neither its
own callsign nor anyone else's. Claude Code already carries messages between sessions on the machine
(`ListAgents`, `SendMessage`), under names of its own (`managing-claudes-9a`). Nothing told a worker which
name belongs to which callsign, floor or task.

**Decision.**
- The board joins each card to its Claude's peer name (`card.peer`). A session's own Claude is the host's child carrying the
  session's `TOWER_SESSION_ID` ([`sessionClaudes`](ref:hub/src/bridge/resources.ts#sessionClaudes)). Claude Code registers it in
  `<config dir>/sessions/<pid>.json` with its `name`, the config dir being that Claude's own `CLAUDE_CONFIG_DIR` (read from
  the same `ps` scan) or `~/.claude` ([`registrationFile`](ref:hub/src/bridge/resources.ts#registrationFile)). The live
  system reads it with the leftovers.
- Every Claude spawn and resume passes the worker's [[callsign]] as Claude's `--name` ([[host-owns-ptys]]), so a worker's
  peer name is its callsign, across resumes too: a resume that carries a worker on runs under its callsign
  ([`resumeName`](ref:hub/src/bridge/chains.ts#resumeName)), a fork under its own.
  [`cardAt`](ref:hub/src/directory.ts#cardAt) finds a callsign on several cards (a worker on duty wins over past
  ones), reading the floors' archives when no worker on duty has it ([[board-archive]]); it takes a session id as well
  ([`workerAt`](ref:hub/src/shared/crews.ts#workerAt)), which names one worker for good, so the commands `tower agent`
  prints to read further name the session, not the callsign. `tower callsign <CALLSIGN>` lists every worker that
  carried one ([`holdersOf`](ref:hub/src/shared/crews.ts#holdersOf): each by its last card, a resume chain once), with
  its floor, span and first prompt, composed from the board, the archives and `/conversations` with no read of its
  own. The handbook says to read a past conversation with these, never a session's log, which fills a worker's context
  long before it says what was said.
- The tower mod ships `bin/tower` (`src/directory.ts`), which Claude Code puts on the Bash tool's PATH. Its verbs are
  the workers' entries of the command's one table, [`CLI_VERBS`](ref:hub/src/cli-verbs.ts#CLI_VERBS) ([[tower-cli]]:
  `tower --help`, `tower <verb> --help`, and listed when a verb is unknown), each run by its handler in
  [`WORKER_RUNS`](ref:hub/src/directory.ts#WORKER_RUNS); [[tower-mod]] names them, and each verb's decision says what it does
  ([[review-threads]], [[reviewer]], [[crews]], [[leave]], [[let-go]], [[hiring-limits]], [[policies]], [[probes]], [[extensions]],
  [[open-files]], [[agent-show]], [[workers-edit-kept-items]]). `tower whoami` says who the worker is, its floor, its
  shelf and collections and the config's path from `/board/workers?session=<id>`. `tower agents [--all]` reads the
  crews at `/board/workers`. `tower agent <CALLSIGN>` reads `/board` and `/conversations/<id>` through the [[renderer-api]]. Each says a worker's context use, the card's
  `context` (share of the model's window, as the runtime last measured it: Claude's `session.measure` during a turn,
  not at every step; opencode's every step), said as possibly trailing the latest steps: `whoami` in a sentence, `agents` and `agent` as `context N%` beside the model, and nothing before
  a first reading. The worker's brief points to them, so a worker reads its context use instead of guessing it. The directory folds no logs.
- `tower hire` sends what a quick hire in a renderer sends, built by the same
  [`spawnForm`](ref:hub/src/shared/spawn-form.ts#spawnForm) and [`spawnCall`](ref:hub/src/shared/spawn-form.ts#spawnCall)
  over the floor's offered calls, an extension's spawn fields given as `x.<cap>.<field> <value>`, on a prompt from stdin or from
  any item of the floor's collections by its tag: the core reads an item's text and never what a draft means
  ([[collections]]). `floor <id>` sends it to another floor's calls, when the user asks for work there ([[hire]]).
  `runtime <id>` starts it on another runtime than Claude's: one the tower doesn't know, or the config doesn't run, is
  refused with the fix ([`runtimeRefusal`](ref:hub/src/shared/spawn-form.ts#runtimeRefusal)); any `model` id is sent,
  with a line when it isn't in the runtime's list ([`modelNote`](ref:hub/src/shared/spawn-form.ts#modelNote), [[opencode]]).
- Its skill (`skills/handbook`) teaches the tower, the command, and how to reach out, and pre-approves `Bash(tower *)`.
  Every Claude spawn and resume also appends a short tower brief to Claude's system prompt (`--append-system-prompt`): the
  session is a tower worker, a callsign is not a `SendMessage` name, and the recipe to reach one ([[brief-first]],
  [[the-user]]). A resume's is ignored: `--resume` keeps the brief its conversation started with.
- An opencode worker has no peer: opencode carries no messages between sessions, so its board runtime lists `peers`
  in `absent`, and its brief, which the tower's opencode plugin adds to every request, tells it to say what another
  worker needs in its answer for the user or its hirer to pass on.
- A peer message is Claude Code's, visible in both sessions, and reaches only a Claude running now. Workers hold
  every verb of the renderer API ([[agents-have-every-capability]]).
- The tower also carries messages of its own ([[messaging-log]]): addressed to a worker by its key, so they reach it
  across resumes, kept in a log of its own and read back after any restart, with who still owes an answer folded
  from it. A worker of any runtime, the user and an extension post and read them alike.

**Alternatives considered.**
- *The join only, without `--name`.* Every worker would answer to two names forever.
- *The command folds the logs itself, like `tower ls`.* Every log read per call, and a second reader beside the
  renderer API.
- *A mailbox in collections.* Items are files kept for later, not facts in order: no single writer to check an
  acknowledgment against, no order to read who still has what. The tower's own messages are a log ([[messaging-log]]);
  Claude Code's peer messages stay Claude's.
- *The skill alone, no brief.* A skill loads when Claude judges it relevant, and Claude's own messaging tools match
  "reach out" first.

**Consequences.** The directory depends on a file format Claude Code doesn't document: a change in the
fields of `sessions/*.json` leaves `peer` empty. With the tower down, `tower` fails and says how to
start it. Claudes started outside the tower are not on the board; `ListAgents` still lists them.
