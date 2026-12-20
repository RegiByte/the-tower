---
{
  "type": "decision",
  "name": "Wakes: a fact in the worker's own log, taken as one fixed notice",
  "summary": "When messages arrive for a running worker on Claude, opencode, or a Codex behind its own app-server (runtimes.codex.appServer), the tower logs tower.wake {through} in its session through the host, at most one outstanding per worker, none from the user's stop until the user's next prompt and none while it starts or waits on the user; the session's mod, plugin or Codex wrapper reads GET /messaging/notice and gives its runtime one fixed notice that quotes no message, then posts tower.noticed. The fold reads both beside tower.letGo, so a wake never moves heardAt, and 'covered through' is the largest through across the worker's lineage.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-20",
  "reviewed": "2026-12-20",
  "refs": [
    "hub/src/messaging/wakes.ts#wakeDue",
    "hub/src/messaging/wakes.ts#wakeableOf",
    "hub/src/messaging/wakes.ts#lastPending",
    "hub/src/messaging/wakes.ts#noticeOf",
    "hub/src/messaging/wakes.ts#NOTICE",
    "hub/src/messaging/wakes.ts#WAKES_ON",
    "hub/src/messaging/wakes.ts#takesNotices",
    "hub/src/codex-session.ts#codexSession",
    "hub/src/shared/launch-codex.ts#runsAppServer",
    "hub/src/tower/wakes.ts#wakes",
    "hub/src/tower/spine.ts#tower",
    "hub/src/messaging/desk.ts#messagingDesk",
    "hub/src/bridge/facts.ts#WAKE",
    "hub/src/bridge/facts.ts#NOTICED",
    "hub/src/bridge/facts.ts#NOTICE_FAILED",
    "hub/src/messaging/wakes.ts#deferred",
    "hub/src/shared/launch.ts#TOWER_URL",
    "hub/src/mod/hooks/register.js#pollNotices",
    "hub/src/mod/opencode/index.js",
    "hub/src/bridge/runtimes/opencode.ts",
    "hub/test/wakes.test.ts",
    "hub/test/fixtures/claude-wake.jsonl",
    "hub/test/fixtures/opencode-wake.jsonl",
    "hub/test/fixtures/codex-wake.jsonl"
  ],
  "links": [
    { "to": "messaging-log", "verb": "uses", "carries": "what each worker has pending, and a signal after each fact written" },
    { "to": "worker-prompts", "verb": "follows", "carries": "an act on a worker is named in its log before it lands" },
    { "to": "log-reductions", "verb": "uses", "carries": "tower.wake and tower.noticed, folded beside tower.letGo; stoppedBy" },
    { "to": "tower-mod", "verb": "uses", "carries": "the mod and the plugin take the notice and post tower.noticed" },
    { "to": "codex", "verb": "uses", "carries": "a Codex behind its own app-server takes the notice as a turn its wrapper starts" }
  ]
}
---
**Problem.** A message reaches a worker's pending view ([[messaging-log]]), but a worker sitting idle never looks.
It has to be invited to check, without the tower typing in its composer (where the user may hold a draft), without
any peer's words reaching the model as if the user said them, and without starting work the user just stopped.

**Why.** A notice is the smallest trusted thing a runtime can be given: it says mail may be waiting and points at
`tower m pending`, where each message is read with its author. What a peer wrote never travels in it, so no peer can
speak in the tower's or the user's voice. The decision to wake is the tower's, and like every act on a worker it is
named in the worker's log before it lands ([[worker-prompts]]).

**How.**
- *The engine* ([`core:wakes`](ref:hub/src/tower/wakes.ts#wakes)) runs after each fact the writer writes, by any
  path (the writer's `onWrite`), and each board.
  For each running worker whose session takes notices ([`takesNotices`](ref:hub/src/messaging/wakes.ts#takesNotices),
  read from its header: Claude and opencode, [`WAKES_ON`](ref:hub/src/messaging/wakes.ts#WAKES_ON), and a Codex that
  [`runsAppServer`](ref:hub/src/shared/launch-codex.ts#runsAppServer)) it reads ([`wakeableOf`](ref:hub/src/messaging/wakes.ts#wakeableOf)) its last pending message
  ([`lastPending`](ref:hub/src/messaging/wakes.ts#lastPending)) against the largest `through` of a wake in any session
  of its lineage, and [`wakeDue`](ref:hub/src/messaging/wakes.ts#wakeDue) says whether it is due one: mail newer than
  every wake, no wake of its session outstanding, no stop of the user's holding (`userStopHolds`), and it not
  starting, blocked or asking. Due, the tower has the host append `tower.wake {through}` to its log.
- *Stops.* M055's "respect a stop only where reliably signaled" is read as: only a proven stop holds wakes. The user's
  stop (`stoppedBy: 'user'`) holds them until the user's own next prompt (composer or Remote Control), as M065 asks: a
  turn a peer, a task's notification or the tower's notice starts doesn't end it ([[log-reductions]]). A stop no one is
  known to have made (a Codex denial, an approve-then-Esc, a turn a worker typed keys into) holds nothing: a wrong wake
  is cheap, since the notice authorizes no resuming and the sandbox showed a stale one doesn't resume the work, and a
  missed one leaves mail unread. The known cost: once a worker typed keys into a turn, the user's own Esc in it reads
  unknown too, and opencode, which doesn't refuse a notice after a stop as Claude does, takes the wake.
- *Outstanding* is derived: a session's `wokeThrough` past its `noticedThrough`. Until the fact reads back from the
  log, the engine remembers the wake it sent, so the next board doesn't send it again.
- *The notice.* Every session the tower starts gets [`TOWER_URL`](ref:hub/src/shared/launch.ts#TOWER_URL). Its mod or
  plugin asks `GET /messaging/notice` with its session header every two seconds and gets
  ([`noticeOf`](ref:hub/src/messaging/wakes.ts#noticeOf)) the outstanding wake's `through`, held back (`{}`) while the
  worker is [`deferred`](ref:hub/src/messaging/wakes.ts#deferred), since a dialog can open between a wake and its read, and the one
  [`NOTICE`](ref:hub/src/messaging/wakes.ts#NOTICE) text, which says it comes from the tower, not the user, and
  authorizes no resuming of interrupted work. A Codex behind its own app-server has no plugin: its wrapper
  ([`codexSession`](ref:hub/src/codex-session.ts#codexSession), [[codex]]) asks the same way and starts a turn on the
  thread its TUI shows, `turn/start` with no input and the notice as the output of a tool named `tower_notice`: on an
  idle thread a turn of its own, on a running one added at its next tool boundary. Claude takes it as the mod's own prompt (`wait: false`: into a running
  turn at its next tool boundary, or a turn of its own); opencode as the plugin's synthetic inbox item, queued, resuming
  an idle session. Neither touches the composer. Each remembers the last `through` it submitted, so a tick before the fact folds back
  doesn't submit it again, then posts `tower.noticed {through, drop?}`, or `tower.notice-failed {message}` when asking
  or taking failed ([[tower-mod]]).
- *Never the user's.* Claude raises no prompt to a mod for its own submission; opencode's tagged item reads as the
  plugin's prompt ([[runtime-normalizers]]); Codex raises no `UserPromptSubmit` for a turn the app-server's client
  starts, so its turn has no prompt at all. Neither counts as a user turn, lifts a stop's wait or empties a held
  composer. Both facts fold beside `tower.letGo`, so neither moves `heardAt` and stuck detection ([[log-reductions]]).
- *Old mail stays quiet.* Covered is folded across the lineage, so a resumed worker isn't woken again for what an
  earlier session was woken for, and a notice its runtime refused still covers its mail. Mail that arrives while the
  user's stop stands is uncovered, so it invites a check once the user's next turn starts.

**Alternatives considered.**
- *Typing into the composer* (`tower submit`): it competes with the user's draft and reads as a typed prompt.
- *Peer text in the notice*: it puts a peer's words where the model reads the tower's or the user's.
- *A notice per arrival*: two queued notices cost two turns reading the same mail (research M006); one outstanding at a
  time, with covered tracked by message number, not counts.
- *Deciding in the notice read*: a read would write. The engine decides; the read only reports.
- *Pushing to the mod*: the mod can only call out (the host's hooks socket, the tower's port), and a host change
  restarts every session; a two-second poll of a local read costs little.
- *Raising an outstanding wake's `through` for later arrivals*: it saves one reminder in a long busy turn and makes
  "one outstanding" mean several facts. Not taken: a later arrival waits for the next wake.

**Impact.** No host change. API minor (2.108): `GET /messaging/notice`. Sessions started before the change take no
notices; a wake logged for one stays outstanding, so it gets no second. A Codex takes notices only behind its own
app-server (`runtimes.codex.appServer`, off by default, as Codex labels the app-server experimental): one started
`--no-daemon` is never woken, and takes notices from its next resume under the key. On Codex a denial and an
approve-then-Esc read unknown (B1), so a wake follows them; the sandbox showed the notice after a denial doesn't retry
the denied command. The Brief shows a notice turn's work under the turn before it, as it does
for a task notification's. On a reviewed Codex launch stops read unknown more often, which matters once Codex wakes exist.
