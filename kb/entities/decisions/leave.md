---
{
  "type": "decision",
  "name": "A worker ends itself with its own callsign, once its turn ends",
  "summary": "tower home naming the worker's own callsign logs tower.leave in its own log; the card is leaving until the user types to it, its outcome waiting on nobody meanwhile, and once the main loop's turn completes the tower runs the card's send-home, each kill named as the worker's own act.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-10-13",
  "reviewed": "2026-12-28",
  "refs": [
    "hub/src/directory.ts",
    "hub/src/bridge/facts.ts#LEAVE",
    "hub/src/bridge/facts.ts#leavesNow",
    "hub/src/bridge/facts.ts#factsAfter",
    "hub/src/bridge/board.ts#Card",
    "hub/src/tower/dispatch.ts#sendLeaversHome",
    "hub/src/shared/status-words.ts#statusName",
    "hub/src/shared/crews.ts#jobsLeftBy",
    "hub/src/shared/duty.ts#jobsLeftWords",
    "hub/src/mod/skills/handbook/SKILL.md"
  ],
  "links": [
    { "to": "crews", "verb": "uses", "carries": "the card's send-home, a kill per running worker under it, then its own" },
    { "to": "worker-prompts", "verb": "uses", "carries": "each kill named by the leaving worker's id (tower.kill)" },
    { "to": "agent-show", "verb": "extends", "carries": "a fact the worker logs in its own log through the tower's fact verb" }
  ]
}
---
**Problem.** Standing work runs unwatched: a run that posts its findings somewhere and is done stays on duty, ready,
until someone ends it. A worker could end itself with `tower kill` on its own session, but a kill mid-turn ends the
turn before `turn.complete`, the event its latest answer is folded from (`conversationsAfter`). Its brief would show no
answer, and a next run reading its predecessors would find no handoff note.

**Decision.**
- *Only the worker's own callsign.* `tower home <CALLSIGN>` naming the caller's own card (`card.id` is
  `TOWER_SESSION_ID`) calls the tower's `fact` verb, `{name: 'leave'}`, which logs `{hook_event_name: 'tower.leave'}`
  in the session's own log, as `tower show` does ([[agent-show]]): no host change. A bare `tower home` stays a usage error, so ending oneself
  takes reading one's callsign (`tower whoami`). Naming anyone else is that worker's `send-home`, unchanged ([[crews]]).
- *Folded, not stored.* The fold sets `facts.leaveAt`; a later `prompt.submit` from a user
  origin clears it ([`USER_ORIGINS`](ref:hub/src/bridge/conversation.ts#USER_ORIGINS), a worker's `tower x reviews send` excepted, which older logs hold from before review notes were mail),
  so someone typing to the worker keeps it on duty. Any other prompt, a peer's message, a task notification or a
  cross-session notice, leaves it set: such a prompt is often delivered as the turn ends, and a leave it cleared was
  never armed again. The worker answers it and goes when that turn ends, or, arriving before the sweep sees its turn
  start, goes without answering. `card.leaving` is a running card with `leaveAt` set, and a leaving card's outcome
  (`done`, `failed`: [`isOutcome`](ref:hub/src/bridge/status.ts#isOutcome)) waits on nobody, so its `Stop` before going
  raises no wait or ring. A screen or a question still waits on the user: the turn can't end until someone answers.
- *Effective when the turn ends.* [`leavesNow`](ref:hub/src/bridge/facts.ts#leavesNow): a leave is pending and no
  main-loop turn runs (`turnStartedAt` cleared by `turn.complete`, after the answer is folded). On every change of the
  live system the tower server ([`sendLeaversHome`](ref:hub/src/tower/dispatch.ts#sendLeaversHome)) takes each leaving
  card that `leavesNow` (computing the cards only when a live session does, or a departure is in flight) and runs its `send-home` through the public `kill` handler, each body parsed by the verb's schema as
  a `POST` would be: a move up a crew for each worker under it whose edge stays ([[crews]]), then everyone else under
  it that runs, deepest first, then itself.
  Each kill is `by` the leaving worker ([[worker-prompts]]). A worker is sent once while it is leaving; a host that goes away ends the card's leaving until it is back, which sends the worker again, and a config the tower can't take holds the leave until it is fixed. The leave lives in
  the log, so a turn that completed while the tower was down is acted on when it starts.
- *Its jobs are named, not cancelled.* A job outlives its owner ([[jobs-own-daemon]]), and it may serve another
  worker or the user, so going home leaves it running. `tower home`, for oneself or a worker sent home, names each job
  that those going home started, from any session of their lineage, and that still runs: its id, owner, command,
  folder and age, and `tower job cancel <id>`. Send home on the page, the phone or Tower 3D asks with the same words
  ([`jobsLeftWords`](ref:hub/src/shared/duty.ts#jobsLeftWords), in the shared `sendHome`). Both read the board's `jobs`
  ([`jobsLeftBy`](ref:hub/src/shared/crews.ts#jobsLeftBy), in `/lib/board.js` for any renderer), and store nothing.
- *Drawn as a word.* `statusName` adds `going home` (`working, going home`), which every renderer and `tower agents`
  read. The `tower:handbook` skill says to end oneself with one's own callsign, after this turn.

**Alternatives considered.**
- *An immediate self-kill* (the card's `kill` call when no `send-home`): a CLI-only change, but it loses the last answer.
- *Writing the handoff to a file, showing it, then killing*: works, but the brief stays empty and every policy gains a
  ritual.
- *A bare `tower home` meaning oneself*: one slip ends the caller; naming oneself is deliberate.
- *A host change that ends a session after its next turn*: the host stays small and knows nothing of turns; the tower
  already folds them.

**Impact.** Log: the `tower.leave` fact. Board: `card.leaving`. Tower server: a reaction to the live
system that sends leaving workers home. CLI: `tower home` with one's own callsign. Shared: `statusName` says
`going home`. A worker ended this way is off duty, resumable, its last answer kept.
