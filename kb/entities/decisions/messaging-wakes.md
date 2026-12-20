---
{
  "type": "decision",
  "name": "Wakes: a fact in the worker's own log, taken as one fixed notice",
  "summary": "When messages arrive for a running worker on Claude or opencode, the tower logs tower.wake {through} in its session through the host, at most one outstanding per worker, none after the user stopped its turn and none while it starts or waits on the user; the session's mod or plugin reads GET /messaging/notice and gives its runtime one fixed notice that quotes no message, then posts tower.noticed. The fold reads both beside tower.letGo, so a wake never moves heardAt, and 'covered through' is the largest through across the worker's lineage.",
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
    "hub/src/tower/wakes.ts#wakes",
    "hub/src/tower/spine.ts#tower",
    "hub/src/messaging/desk.ts#messagingDesk",
    "hub/src/bridge/facts.ts#WAKE",
    "hub/src/bridge/facts.ts#NOTICED",
    "hub/src/shared/launch.ts#TOWER_URL",
    "hub/src/mod/hooks/register.js#pollNotices",
    "hub/src/mod/opencode/index.js",
    "hub/src/bridge/runtimes/opencode.ts",
    "hub/test/wakes.test.ts",
    "hub/test/fixtures/claude-wake.jsonl",
    "hub/test/fixtures/opencode-wake.jsonl"
  ],
  "links": [
    { "to": "messaging-log", "verb": "uses", "carries": "what each worker has pending, and a signal after each fact written" },
    { "to": "worker-prompts", "verb": "follows", "carries": "an act on a worker is named in its log before it lands" },
    { "to": "log-reductions", "verb": "uses", "carries": "tower.wake and tower.noticed, folded beside tower.letGo; stoppedBy" },
    { "to": "tower-mod", "verb": "uses", "carries": "the mod and the plugin take the notice and post tower.noticed" }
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
- *The engine* ([`core:wakes`](ref:hub/src/tower/wakes.ts#wakes)) runs after each message written and each board.
  For each running worker on a runtime that takes notices ([`WAKES_ON`](ref:hub/src/messaging/wakes.ts#WAKES_ON):
  Claude and opencode) it reads ([`wakeableOf`](ref:hub/src/messaging/wakes.ts#wakeableOf)) its last pending message
  ([`lastPending`](ref:hub/src/messaging/wakes.ts#lastPending)) against the largest `through` of a wake in any session
  of its lineage, and [`wakeDue`](ref:hub/src/messaging/wakes.ts#wakeDue) says whether it is due one: mail newer than
  every wake, no wake of its session outstanding, its last turn not stopped by the user (`stoppedBy`), and it not
  starting, blocked or asking. Due, the tower has the host append `tower.wake {through}` to its log.
- *Outstanding* is derived: a session's `wokeThrough` past its `noticedThrough`. Until the fact reads back from the
  log, the engine remembers the wake it sent, so the next board doesn't send it again.
- *The notice.* Every session the tower starts gets [`TOWER_URL`](ref:hub/src/shared/launch.ts#TOWER_URL). Its mod or
  plugin asks `GET /messaging/notice` with its session header every two seconds and gets
  ([`noticeOf`](ref:hub/src/messaging/wakes.ts#noticeOf)) the outstanding wake's `through` and the one
  [`NOTICE`](ref:hub/src/messaging/wakes.ts#NOTICE) text, which says it comes from the tower, not the user, and
  authorizes no resuming of interrupted work. Claude takes it as the mod's own prompt (`wait: false`: into a running
  turn at its next tool boundary, or a turn of its own); opencode as the plugin's synthetic inbox item, queued, resuming
  an idle session. Neither touches the composer. The mod or plugin then posts `tower.noticed {through, drop?}`
  ([[tower-mod]]).
- *Never the user's.* Claude raises no prompt to a mod for its own submission; opencode's tagged item reads as the
  plugin's prompt ([[runtime-normalizers]]). Neither counts as a user turn, lifts a stop's wait or empties a held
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

**Impact.** No host change. API minor (2.107): `GET /messaging/notice`. Sessions started before the change take no
notices; a wake logged for one stays outstanding, so it gets no second. Codex wakes are not here: its sessions run
`--no-daemon` and have no way in (plan B4). The Brief shows a notice turn's work under the turn before it, as it does
for a task notification's. Known limits: a worker's Esc (`POST /keys` with `by`) leaves the stop unknown, so a wake may
follow it; Claude then refuses the notice itself, opencode takes it. On a reviewed Codex launch stops read unknown more
often, which matters once Codex wakes exist.
