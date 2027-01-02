---
{
  "reviewed": "2027-01-02",
  "type": "decision",
  "name": "Wakes: a fact in the worker's own log, taken as one fixed notice",
  "summary": "When messages arrive for a running worker on Claude, opencode, or a Codex behind its own app-server (runtimes.codex.appServer), the tower logs tower.wake {through} in its session through the host immediately for the first mail and then once per cooldown, with user mail bypassing the delay, at most one outstanding per worker, none from the user's stop until the user's next prompt and none while it starts or waits on the user; the session's mod, plugin or Codex wrapper reads GET /messaging/notice, which gives one fixed notice that quotes no message only while the worker still has mail no notice covers, and posts tower.noticed {through, wake}. The fold reads both beside tower.letGo, so a wake never moves heardAt; a notice covers its mail once the turn it entered ends unstopped, the user's stop undoes it and a refused one covers until the next prompt, so stopped mail wakes the worker after the user's next prompt.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-20",
  "refs": [
    "hub/src/messaging/wakes.ts#wakeAt",
    "hub/src/messaging/wakes.ts#wakeDue",
    "hub/src/messaging/wakes.ts#wakeableOf",
    "hub/src/messaging/wakes.ts#lastPending",
    "hub/src/messaging/wakes.ts#noticeOf",
    "hub/src/messaging/wakes.ts#NOTICE",
    "hub/src/messaging/wakes.ts#WAKES_ON",
    "hub/src/messaging/wakes.ts#takesNotices",
    "hub/src/codex-session.ts#codexSession",
    "hub/src/shared/codex.ts#runsAppServer",
    "hub/src/tower/wakes.ts#wakes",
    "hub/src/tower/spine.ts#tower",
    "hub/src/messaging/desk.ts#messagingDesk",
    "hub/src/bridge/facts.ts#WAKE",
    "hub/src/bridge/facts.ts#NOTICED",
    "hub/src/bridge/facts.ts#NOTICE_FAILED",
    "hub/src/messaging/wakes.ts#deferred",
    "hub/src/messaging/wakes.ts#coveredBy",
    "hub/src/messaging/wakes.ts#heldOf",
    "hub/src/messaging/words.ts#printed",
    "hub/src/shared/launch.ts#TOWER_URL",
    "hub/src/mod/hooks/register.js#pollNotices",
    "hub/src/mod/opencode/index.js",
    "hub/src/bridge/runtimes/opencode.ts",
    "hub/test/wakes.test.ts",
    "hub/test/fixtures/claude-wake.jsonl",
    "hub/test/fixtures/claude-wake-stopped.jsonl",
    "hub/test/fixtures/opencode-wake.jsonl",
    "hub/test/fixtures/codex-wake.jsonl"
  ],
  "links": [
    { "to": "messaging-reach", "verb": "reads", "carries": "what each worker has pending" },
    { "to": "messaging-log", "verb": "uses", "carries": "a signal after each fact written" },
    { "to": "worker-prompts", "verb": "follows", "carries": "an act on a worker is named in its log before it lands" },
    { "to": "log-reductions", "verb": "uses", "carries": "tower.wake and tower.noticed, folded beside tower.letGo; stoppedBy" },
    { "to": "tower-mod", "verb": "uses", "carries": "the mod and the plugin take the notice and post tower.noticed" },
    { "to": "codex", "verb": "uses", "carries": "a Codex behind its own app-server takes the notice as a turn its wrapper starts" }
  ]
}
---
**Problem.** A message reaches a worker's pending view ([[messaging-reach]]), but a worker sitting idle never looks.
It has to be invited to check, without the tower typing in its composer (where the user may hold a draft), without
any peer's words reaching the model as if the user said them, and without starting work the user just stopped.

**Why.** A notice is the smallest trusted thing a runtime can be given: it says mail may be waiting and points at
`tower m pending`, where each message is read with its author. What a peer wrote never travels in it, so no peer can
speak in the tower's or the user's voice. The decision to wake is the tower's, and like every act on a worker it is
named in the worker's log before it lands ([[worker-prompts]]).

**How.**
- *The engine* ([`core:wakes`](ref:hub/src/tower/wakes.ts#wakes)) runs on each debounced publisher refresh, and
  reads the board's cards. Each fact the writer writes, by any path, asks for a board (the engine hears the desk's
  `onChange` and calls the publisher's `refresh`), and so does the wake clock's tick, so the engine never builds
  cards of its own outside the board: a config the tower can't take leaves no board, wakes no one until it is mended,
  and is said on the board, never a crash in a listener nothing answers. Even an identical board can hide a
  config edit or a notice taken while new mail arrived, so refresh listeners run after deduplication too.
  The notice route reads the live workers' cards as they are now
  ([`liveCards`](ref:hub/src/tower/publisher.ts#publisher)), built from the cards the board can hold, not every card in
  history, kept until the system changes, since a notice is held back on the exact
  status (`booting`, `blocked`, `needs_input`), which the debounced board may not show yet.
  For each running worker whose session takes notices ([`takesNotices`](ref:hub/src/messaging/wakes.ts#takesNotices),
  read from its header: Claude and opencode, [`WAKES_ON`](ref:hub/src/messaging/wakes.ts#WAKES_ON), and a Codex that
  [`runsAppServer`](ref:hub/src/shared/codex.ts#runsAppServer)) it reads ([`wakeableOf`](ref:hub/src/messaging/wakes.ts#wakeableOf)) its last pending message
  ([`lastPending`](ref:hub/src/messaging/wakes.ts#lastPending)) against what the notices of its lineage cover
  ([`coveredBy`](ref:hub/src/messaging/wakes.ts#coveredBy), below), and [`wakeDue`](ref:hub/src/messaging/wakes.ts#wakeDue)
  says whether it is due one: mail no notice covers, no wake of its session outstanding, no stop of the user's holding
  (`userStopHolds`), and it not starting, blocked or asking. When the cooldown permits, the host appends
  `tower.wake {through}` to its log.
- *Cooldown.* The short burst delay left busy workers interrupted every few seconds. [`wakeAt`](ref:hub/src/messaging/wakes.ts#wakeAt)
  admits the first wake immediately and derives the next deadline from the lineage's last accepted `tower.noticed`
  and the worker's current interval (assignment override, `messaging.cooldownSeconds`, then 60 seconds). Refusals
  start no interval. A user stop undoes the running turn’s notice time along with its coverage, restoring the last settled time. Uncovered user mail bypasses the delay and the resulting notice starts a fresh interval.
  One loop timer revisits the earliest deadline. New mail never slides it, and clearing mail cancels the need for a
  wake. Mid-turn and idle notices share this decision across all runtimes.
- *Stops.* M055's "respect a stop only where reliably signaled" is read as: only a proven stop holds wakes. The user's
  stop (`stoppedBy: 'user'`) holds them until the user's own next prompt (composer or Remote Control), as M065 asks: a
  turn a peer, a task's notification or the tower's notice starts doesn't end it ([[log-reductions]]). A stop no one is
  known to have made (a Codex denial, an approve-then-Esc, a turn a worker typed keys into) holds nothing: a wrong wake
  is cheap, since the notice authorizes no resuming and the sandbox showed a stale one doesn't resume the work, and a
  missed one leaves mail unread. The known cost: once a worker typed keys into a turn, the user's own Esc in it reads
  unknown too, and opencode, which doesn't refuse a notice after a stop as Claude does, takes the wake.
- *Outstanding* is derived: a session's latest wake until a `tower.noticed` names it (by its number in the session,
  `wake`, or, from a mod older than that, by a `through` at least its own). Until the fact reads back from the log,
  the engine remembers the wake it sent, so the next board doesn't send it again.
- *Covered.* A notice covers the mail through its `through` only once the runtime has had it read: taken into a turn,
  it covers when that turn ends, and the user's stop of that turn undoes it; refused (Claude drops a notice queued in
  a turn the user stopped, and refuses one after a stop until input comes), it covers until the session's next
  prompt. So mail that lands just before the user's Esc, in either order, wakes the worker once the user prompts
  again: the S1 case the stress critique found ([`claude-wake-stopped`](ref:hub/test/fixtures/claude-wake-stopped.jsonl)).
- *The notice.* Every session the tower starts gets [`TOWER_URL`](ref:hub/src/shared/launch.ts#TOWER_URL). Its mod or
  plugin asks `GET /messaging/notice` with its session header every two seconds and gets
  ([`noticeOf`](ref:hub/src/messaging/wakes.ts#noticeOf)) the outstanding wake's number and, as `through`, the worker's
  last pending as read, so mail that came after the wake rides on it. It gives nothing (`{}`) while the worker has no
  mail a notice would cover, as when it read and cleared it during its own turn; while it is
  [`deferred`](ref:hub/src/messaging/wakes.ts#deferred), since a dialog can open between a wake and its read; and
  while the user's stop holds. The one [`NOTICE`](ref:hub/src/messaging/wakes.ts#NOTICE) text opens with
  `[Tower notice]` and says it is the tower's messaging, not the user, since a runtime may hand it over as a tool's
  output the model never called; it asks the worker to read its mail before ending the turn, to `ack` what asks
  nothing of it so pending doesn't grow, and authorizes no resuming of interrupted work. A Codex behind its own app-server has no plugin: its wrapper
  ([`codexSession`](ref:hub/src/codex-session.ts#codexSession), [[codex]]) asks the same way and starts a turn on the
  thread its TUI shows, `turn/start` with no input and the notice as the output of a tool named `tower_notice`: on an
  idle thread a turn of its own, on a running one added at its next tool boundary. Claude takes it as the mod's own prompt (`wait: false`: into a running
  turn at its next tool boundary, or a turn of its own); opencode as the plugin's synthetic inbox item, steered (into
  a running execution at its next step), resuming an idle session, and taken once opencode delivers it, so the one
  outstanding wake is the one notice opencode holds; a user's Esc, which runs what is steered, is undone by the plugin
  stopping the restart ([[tower-mod]]). Neither touches the composer. Each remembers the last wake it submitted, so a tick before the fact folds back
  doesn't submit it again, then posts `tower.noticed {through, wake, drop?}`, or `tower.notice-failed {message}` when asking
  or taking failed ([[tower-mod]]).
- *Never the user's.* Claude raises no prompt to a mod for its own submission; opencode's tagged item reads as the
  plugin's prompt ([[runtime-normalizers]]); Codex raises no `UserPromptSubmit` for a turn the app-server's client
  starts, so its turn has no prompt at all. Neither counts as a user turn, lifts a stop's wait or empties a held
  composer. Both facts fold beside `tower.letGo`, so neither moves `heardAt` and stuck detection ([[log-reductions]]).
- *Old mail stays quiet.* Covered is folded across the lineage, so a resumed worker isn't woken again for what an
  earlier session's notices covered. Mail that arrives while the user's stop stands is uncovered, so it invites a
  check once the user's next turn starts.
- *Why mail is still with someone.* `sent` and `read m<n>` say who hasn't cleared a message, which is not whether they
  read it (no seen mark), each with why when the tower can tell ([`heldOf`](ref:hub/src/messaging/wakes.ts#heldOf),
  printed by [`printed`](ref:hub/src/messaging/words.ts#printed)): off duty, not running, the user's stop holds, its
  runtime takes no notices, woken at a time, or not woken yet. Mail a notice covered for good reads woken; past that,
  the user's stop comes first, since it holds back any outstanding or refused notice.

**Alternatives considered.**
- *Typing into the composer* (`tower submit`): it competes with the user's draft and reads as a typed prompt.
- *Peer text in the notice*: it puts a peer's words where the model reads the tower's or the user's.
- *A notice per arrival*: two queued notices cost two turns reading the same mail (research M006); one outstanding at a
  time, with covered tracked by message number, not counts.
- *Deciding in the notice read*: a read would write. The engine decides; the read only reports.
- *Pushing to the mod*: the mod can only call out (the host's hooks socket, the tower's port), and a host change
  restarts every session; a two-second poll of a local read costs little.
- *Raising an outstanding wake's `through` for later arrivals in the log*: it makes "one outstanding" mean several
  facts. The notice read carries later arrivals instead (`through` as read), which writes nothing.
- *A notice covering its mail once submitted*: the user's Esc can drop it from the queue, or Claude refuse it after
  the stop, and the mail then waited for unrelated new mail (stress critique, S1).
- *opencode's notice queued, taken once queued*: a queued item waits for the prompt the execution runs to finish,
  however long, while the tower counted it taken, so every wake of a long turn queued another. They then ran one by
  one inside the same execution after it, each its own turn, and held off `tower home` until they drained.
- *opencode's notice queued, taken once delivered*: one at a time, but a busy worker still reads no mail until its
  prompt finishes, and one stale notice could still follow `tower home`.
- *A wake after a busy turn ends without reading the mail*: it would land on top of the worker's closing message and
  could pull it off waiting for the user. Mail a worker saw and didn't read stays pending until the next wake.

**Impact.** No host change. API minor (2.108): `GET /messaging/notice`; 2.111 adds its `wake` and the reach's
`held`. A mod, plugin or wrapper older than `wake` posts `tower.noticed {through}` and skips a second notice for mail
it was already given, so a re-wake for that mail stays outstanding in its session; the sandbox showed a running Claude
picks up the new mod without a resume. Sessions started before the change take no
notices; a wake logged for one stays outstanding, so it gets no second. A Codex takes notices only behind its own
app-server (`runtimes.codex.appServer`, off by default, as Codex labels the app-server experimental): one started
`--no-daemon` is never woken, and takes notices from its next resume under the key. On Codex a denial and an
approve-then-Esc read unknown (B1), so a wake follows them; the sandbox showed the notice after a denial doesn't retry
the denied command. The Brief shows a notice turn's work under the turn before it, as it does
for a task notification's. On a reviewed Codex launch stops read unknown more often, which matters once Codex wakes exist.
