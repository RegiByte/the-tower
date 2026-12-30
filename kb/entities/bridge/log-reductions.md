---
{
  "reviewed": "2026-12-30",
  "type": "library",
  "name": "Log reductions",
  "summary": "Pure functions over session logs and streams: status, facts, screens, conversations, briefs, resume chains, messages, leftovers and peer names, rate-limit readings, stats, and the board that gathers them for every renderer.",
  "in": "bridge",
  "refs": [
    "hub/src/bridge/defaults.ts#runtimeDefaults",
    "hub/src/bridge/defaults.ts#reportedModels",
    "hub/src/bridge/status.ts#nextState",
    "hub/src/bridge/status.ts#Ask",
    "hub/src/bridge/status.ts#tied",
    "hub/src/bridge/status.ts#identityOf",
    "hub/src/bridge/blocked.ts#blockedBy",
    "hub/src/bridge/facts.ts#factsAfter",
    "hub/src/bridge/rate-limits.ts#accountLimits",
    "hub/src/bridge/stats.ts#stats",
    "hub/src/bridge/messages.ts#deliveries",
    "hub/src/bridge/messages.ts#delivered",
    "hub/src/bridge/messages.ts#receipts",
    "hub/test/stats.test.ts",
    "hub/test/frozen-fixtures.test.ts",
    "hub/src/bridge/screen.ts#snapshot",
    "hub/src/bridge/screen.ts#lastFrame",
    "hub/src/bridge/status.ts#withLiveness",
    "hub/src/bridge/turns.ts#briefOf",
    "hub/src/bridge/timeline.ts#timelineOf",
    "hub/src/bridge/screen.ts#mirrorOf",
    "hub/src/bridge/screen.ts#headlessTerminal",
    "hub/test/screen.test.ts",
    "hub/src/bridge/conversation.ts#conversationsAfter",
    "hub/src/bridge/chains.ts#threads",
    "hub/src/bridge/resources.ts#resources",
    "hub/src/bridge/resources.ts#sessionClaudes",
    "hub/src/bridge/resources.ts#registrationFile",
    "hub/src/bridge/board.ts#board",
    "hub/src/bridge/folds.ts#foldBoard",
    "hub/src/bridge/life.ts#lifeOf",
    "hub/src/bridge/verbs.ts",
    "hub/src/bridge/checkouts.ts",
    "hub/src/bridge/worktrees.ts",
    "hub/src/bridge/retention.ts",
    "hub/src/bridge/landed.ts"
  ]
}
---
`src/bridge`. Each reduction is written as a fold step, so a log can be folded whole, from a checkpoint
([[fold-checkpoints]]), or one event at a time as it is tailed. A fold reads a log through its runtime's normalizer,
never a runtime's raw fields ([[runtime-normalizers]]):

- [`nextState`](ref:hub/src/bridge/status.ts#nextState): `booting | blocked | idle | working | needs_input | watching |
  done | failed | exited`, with `since`. Until Claude raises its first hook, output is read for a screen that holds
  the session before it starts ([`blockedBy`](ref:hub/src/bridge/blocked.ts#blockedBy), [[attention-list]]); after it, only for the escapes a Codex
  writes as its state changes: its turn fails, or a dialog opens or closes ([[codex]]). Classic
  hooks decide most transitions; a `Stop` listing a running background task or a cron is `watching`, any other
  `done` ([[watching-status]]); the mod's `turn.complete` and `tower.tool.abandoned` decide interrupts and failures (a
  turn ending in an error or a refusal is `failed`). A compaction runs from its `PreCompact` to its `SessionStart`
  with `source: compact` ([[claude-code]]): a manual `/compact` is `working` between the two, then `idle`, or
  `watching` again when it started while the session watched; any other trigger leaves the status as it was. A
  `blocked` state carries its screen and nothing else, any other the compaction in progress, and the card says
  `compacting` while one runs in a working session. A subagent's compaction raises the same hooks; where they carry its
  `agent_id` it is left out. On a release whose hooks name no subagent nothing tells it apart, so its start can show a
  working main loop as `compacting` until the loop's next step, and its end can end a manual one early (known gaps).
  The mod's `session.compact` names no subagent on any release, so outside an organization a subagent's still reads
  as the main loop's automatic start, with the same `compacting` gap. For opencode ([[opencode]]): a session is `idle` once its plugin says it is ready, a question form is
  `needs_input` like a permission ask, a stop with no turn running leaves the status as it is (opencode runs a manual
  `/compact` as an execution of its own), and a compaction that fails ends like one that ends; it is never `blocked`
  or `watching`. Beside its status, a state keeps the session's **asks**, what it waits on the user to answer, in the
  order the runtime shows them: each its kind (`permission`, `question`, `plan`), the tool call it asks about, the runtime's own id for
  it, and the subagent that raised it. Claude's `PermissionRequest` names no call, only its tool and input: the
  call is the one in flight with that [identity](ref:hub/src/bridge/status.ts#identityOf) (its `tool.call`'s tool and
  input, keys in any order) whose `tool.check` (the mod's) said `ask` and that no ask names yet, in whatever order
  checks, requests and results come ([recorded](ref:hub/test/fixtures/ask-parallel.jsonl) in parallel). A check can say
  `ask` and raise no dialog (Skill, SendMessage, as in `peer-sender`): its identity matches no request. Calls alike
  (one tool, one input) can't be told apart, so their asks name no call until all but one have ended; one ending ends
  one ask alike. opencode's asks name their call and their request (`permission.asked`,
  `form.created`), and its replies name the request. An ask ends with its request's reply, its dialog closing (the
  oldest of its loop's asks that shows one: Codex's terminal state, [[codex]]), its call's result (Claude's
  `tower.tool.result`; the tail skims an older log's `PostToolUse` to its name), or the end of the turn of the loop that raised it.
  A `queued` ask (Codex's queued questions, [[codex]]) doesn't stop its loop, so those that do come before it, and neither a dialog closing nor its
  call's result ends it: its call stays in flight until its reply or the turn's end.
  A call in flight keeps the tool and input it was called with and the loop that called it. A subagent's turn end
  drops its calls; the main loop's drops every call but those an ask still standing is about: a background
  subagent's ask outlives the main loop's stop, its call with it (`subagent-permission`), while an interrupt that
  leaves a foreground subagent's call with no end leaves no call behind.
  Asks, not the hooks that raise them, make a session `needs_input`, until the last is answered, a subagent's as the
  main loop's (its dialog blocks the worker all the same; opencode's child sessions raise theirs the same way, not yet
  recorded):
  opencode raises one ask per parallel call at once and shows them one after another, and the status its loops reach
  meanwhile is kept beneath (`loop`), to go back to. A session without an `x` event that the host no longer runs is `lost`
  ([`withLiveness`](ref:hub/src/bridge/status.ts#withLiveness)).
- [`factsAfter`](ref:hub/src/bridge/facts.ts#factsAfter), the fold step every reader of facts takes, and the one place
  a bad event is caught: a step that throws leaves the facts as they were with `broken`, and after it only the user
  letting the worker go is folded ([[broken-logs]]). What it folds is the `Facts` type in `src/bridge/facts.ts`:
  state, context, cost, rate limits, the main loop's latest model and effort, Claude's release, the current tool
  and what Claude said this turn, the [[conversation]]s, what the worker showed and kept, the timed facts
  [`stats`](ref:hub/src/bridge/stats.ts#stats) reduces over a window ([[stats]]), and the subagents it started. The
  tower's own facts fold here too: `tower.named` is the callsign the session was started under ([[callsign]]),
  `tower.asked` the model and effort a spawn asked its runtime for (every spawn logs it, as only Claude's argv says
  them), `tower.started-from` the subject a spawn's prompt came from ([[extensions]]), `tower.prompt` makes a worker's typed prompt `peer`, `tower.keys` and `tower.kill`
  name who typed or killed ([[worker-prompts]]), `tower.leave` a worker asking to go home ([[leave]]). A stop while
  idle counts no turn, and a manual compaction opens no turn span. `stoppedBy` says who stopped the main
  loop's last turn that ended aborted, until its next turn starts ([`stoppedByAfter`](ref:hub/src/bridge/facts.ts#stoppedByAfter),
  [[runtime-normalizers]]): `user` only where the runtime's event said its interrupt key did and no call it asked
  permission about (`reviewed`, Codex's `permission.review`) was in flight, and no worker typed keys into the turn
  (`tower.keys`, whose Esc the runtime can't tell from the user's); absent, it is not known. `tower.wake`, the tower's
  wake of a worker for its messages, and `tower.noticed`, the mod's or plugin's word that its runtime took or refused
  the notice, fold beside `tower.letGo`, never `heardAt`, as does `tower.notice-failed`: into the wake that is
  `outstanding` and what the session's notices cover, taken ones settled when the main loop's turn ends and undone by
  the user's stop, refused ones uncovered by the next prompt; `userStopHolds` marks a user's stop until the user's next prompt ([[messaging-wakes]]). `ran` notes the runtime showed it runs (output, or
  an event of its own, not a tower fact); a session that exited non-zero by itself before that gets the card's
  `startFailure`, naming the command and `tower doctor`, as a command that isn't installed does. While a session stands `failed`,
  the card's `failure` says why, clipped, and the failed turn's `error` in the Brief says it whole, for a runtime whose log
  holds the error (`turn.error`: Codex and opencode; Claude's `turn.complete` has only its reason). Context is a step's tokens over its model's window,
  for a runtime that reports its models' windows (`runtime.models`, opencode). Spend is each cost reading's increase on
  its conversation's running total, a resumed conversation's first reading carrying what was spent before; for a
  runtime that says what each request cost (opencode's steps and compactions, `charged`), spend is each charge at its
  time from the first one on, and its readings add nothing, since opencode's total holds the conversation's earlier
  sessions at any reading and a compaction's reading comes before its charge.
- Messages between Claude sessions are folded as digests, never text. [`deliveries`](ref:hub/src/bridge/messages.ts#deliveries)
  joins every send to the session that logged the same text as received, nearest in time, so a brief's message step
  names the recipient whatever the address was (a name, or a reply's socket path, which nothing else ties to a session). A
  message arrives as a prompt wrapping the text as sent, read by [`delivered`](ref:hub/src/bridge/messages.ts#delivered);
  [`receipts`](ref:hub/src/bridge/messages.ts#receipts) is the same join from the receiving side, which names the
  sender in a brief ([[brief-turns]]). A peer-origin prompt without that wrapper is a subagent's hand-back.
- [`conversationsAfter`](ref:hub/src/bridge/conversation.ts#conversationsAfter) and
  [`threads`](ref:hub/src/bridge/chains.ts#threads): each conversation with its latest prompt and answer, linked to
  the sessions it was resumed from and by ([[resume]]). [`briefOf`](ref:hub/src/bridge/turns.ts#briefOf) gathers a
  worker's saved conversations and their last turns from the logs when a brief is asked for, never kept
  ([[brief-turns]]).
- [`timelineOf`](ref:hub/src/bridge/timeline.ts#timelineOf): a worker's past, which the board keeps only as it stands
  now. It steps the facts fold over each session of the worker's lineage, from the same events, and records each status
  the session entered (with when, as the card's `enteredAt` read then; a change of screen while `blocked` at the event
  that showed it) and each change of its context use. It is read
  from the logs when `GET /timeline/<id>` asks, never kept; `lost`, which liveness adds from outside the log, is not in
  it.
- [`waitsOnSomeone`](ref:hub/src/bridge/status.ts#waitsOnSomeone): see [[waiting-on-you]].
- [`lifeOf`](ref:hub/src/bridge/life.ts#lifeOf): a worker's lifecycle as its card spells it
  ([`WorkerLife`](ref:hub/src/bridge/life.ts#WorkerLife)), from one session's facts, the one derivation of those flags: Tower 3D's fixture boards take theirs from it too.
- [`snapshot`](ref:hub/src/bridge/screen.ts#snapshot) and [`screenAt`](ref:hub/src/bridge/screen.ts#screenAt): replay
  `o` and `r` events into a headless xterm to redraw a screen now or at any moment. An ended session's snapshot is its
  last frame ([`lastFrame`](ref:hub/src/bridge/screen.ts#lastFrame), [[fullscreen-tui]]); `tower screen <id>` reads the
  same frame, or with a time the screen as it stood then. [`mirrorOf`](ref:hub/src/bridge/screen.ts#mirrorOf) keeps a
  running session's screen current from its replay on. Every headless screen is a
  [`headlessTerminal`](ref:hub/src/bridge/screen.ts#headlessTerminal), which gives a character the cells Claude Code
  does, the rule the viewers' terminals follow ([[renderer-shared-modules]]).
- [`resources`](ref:hub/src/bridge/resources.ts#resources): a session's [[leftover]] processes, from `ps` and `lsof`
  output. [`sessionClaudes`](ref:hub/src/bridge/resources.ts#sessionClaudes): each session's own Claude, from the same
  `ps` output, and [`registrationFile`](ref:hub/src/bridge/resources.ts#registrationFile), where Claude Code
  registers its peer name ([[agent-directory]]).
- [`board`](ref:hub/src/bridge/board.ts#board): the whole system as one view for renderers: projects as floors of
  cards, who waits on you ([[waiting-on-you]]), the verbs each card, conversation and floor offers ([[board-verbs]]),
  each floor's hiring limits, every runtime the config starts sessions of as `runtimes[id]` (its label, its tested
  range, its commands, the releases live workers run outside that range, the statuses its workers can be in, what it
  can't offer (`absent`, [`DECLARED`](ref:hub/src/bridge/board.ts#DECLARED)), the models it
  can start a worker on with their efforts (Claude's declared, opencode's as its latest session reported them:
  [`reportedModels`](ref:hub/src/bridge/defaults.ts#reportedModels)), and the model and effort it starts a new worker on when
  asked for neither, read from that runtime's spawns that asked for none (`tower.asked`, or Claude's argv in a log
  from before it):
  [`runtimeDefaults`](ref:hub/src/bridge/defaults.ts#runtimeDefaults); one value for the machine, Claude's per-project
  precedence not modelled), each card's `runtime` (its header's, Claude's for a log from before runtimes were logged),
  whether the host is outdated, the rate limits per `runtimes.claude.argv` command
  ([`accountLimits`](ref:hub/src/bridge/rate-limits.ts#accountLimits), [[probes]]), `today` ([[stats]]), shells, and
  `machine` while the machine is short of memory or disk, absent otherwise
  ([`stepPressure`](ref:hub/src/bridge/pressure.ts#stepPressure), [[worker-resources]]).
  The core's board is built first; then each running extension's folds put its part at a subject's `x`, its
  contributions at `board.adds` and its asks at `board.asks` ([`foldBoard`](ref:hub/src/bridge/folds.ts#foldBoard),
  [[extensions]]): the core's never reads them. Its shape, field by field, is the board schema
  (`src/shared/board.schema.json`, served at `GET /schema`).

`npm test` replays the recorded sessions in `test/fixtures/*.jsonl` against hand-written expectations. Since a log
is never migrated ([[logs-are-facts]]), five of them recorded by the first releases are frozen
([`frozen-fixtures.test.ts`](ref:hub/test/frozen-fixtures.test.ts)): held to their bytes and replayed to the facts
they show, they prove today's folds still read the shapes those releases wrote, and are never regenerated.
