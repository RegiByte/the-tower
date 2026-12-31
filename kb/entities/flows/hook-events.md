---
{
  "reviewed": "2026-12-31",
  "type": "flow",
  "name": "Hook events",
  "summary": "How what Claude does inside a session reaches its log: classic hooks over curl and mod events over fetch, both declared by the tower mod, both into the host's hooks socket; the tower command's facts about its own session through the tower's fact verb.",
  "in": "tower",
  "involves": ["claude-code", "tower-mod", "tower-server", "host-daemon", "system-root", "log-reductions"],
  "refs": [
    "hub/src/directory.ts",
    "hub/src/host/main.ts#appendFact",
    "hub/src/mod/hooks/hooks.json",
    "hub/src/mod/hooks/register.js#forward",
    "hub/src/host/main.ts#hooks",
    "hub/src/bridge/status.ts#statusOf",
    "hub/src/bridge/blocked.ts#blockedBy"
  ]
}
---
```mermaid
sequenceDiagram
  participant C as [[claude-code]]
  participant M as [[tower-mod]]
  participant T as [[tower-server]]
  participant H as [[host-daemon]]
  participant R as [[system-root]]
  participant F as [[log-reductions]]
  C->>H: classic hook (SessionStart, UserPromptSubmit, PermissionRequest, Stop, ...) curl POST /hooks/<id>
  C->>M: mod event (turn.start, tool.call, tool.run, turn.step, session.measure, ...)
  M->>H: POST /hooks/<id> {...payload, hook_event_name}
  M->>H: tower.tool.ran / tower.tool.result / tower.tool.abandoned / tower.claude (derived)
  C->>T: tower show / open / keep / home on itself, from the tower command in Bash: the fact verb
  T->>H: control.sock fact: tower.show / tower.keep / tower.leave
  H->>R: h event
  R-->>F: folded: status, facts, conversations
```

- **Declared by the mod.** The plugin's [`hooks.json`](ref:hub/src/mod/hooks/hooks.json) lists the classic
  events and the curl that posts each, beside the mod's modules. Each Claude reads it as it starts, so changing
  the list needs no host restart: sessions started after the change follow it.
- **Addressing.** The host passes `TOWER_SESSION_ID` and `TOWER_HOOKS_SOCKET` in each session's env; both
  transports post to `/hooks/<TOWER_SESSION_ID>` on that socket.
- **Before the first hook.** Claude raises no hook while a startup screen holds it (workspace trust, first-run
  setup, sign-in): until the first status hook, the fold reads the session's output for those screens instead
  ([`blockedBy`](ref:hub/src/bridge/blocked.ts#blockedBy)), and the session is `blocked` ([[attention-list]]). The trust dialog comes
  before the mod's `session.start` and Claude's `SessionStart` (`test/fixtures/trust-dialog.jsonl`).
- **Order.** Claude awaits each hook, and the mod awaits each post, so `h` events land in the order Claude
  raised them. Status depends on that order.
- **Who decides what.** Classic hooks decide most status transitions
  ([`statusOf`](ref:hub/src/bridge/status.ts#statusOf)), `PreCompact` the start of the main loop's compaction (a subagent's names its subagent and is left out); the mod's `turn.start` moves it to working (the only event of a turn Claude opens on prompts it queued), its `turn.complete` decides
  interrupts and failures, its `turn.step` carries model, effort, why the model stopped and the text Claude showed the user that
  step, and its `session.measure` carries context, cost and rate limits. Claude's conversation id comes only from classic hooks (`session_id`).
  The folds read none of these names: Claude's normalizer reads each line into what it means ([[runtime-normalizers]]).
- **Failure.** A post that fails makes the hook exit non-zero; Claude reports it without blocking the
  session. A post for a session the host does not run gets 404, one whose body isn't a JSON object 400.
