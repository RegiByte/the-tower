---
{
  "reviewed": "2027-01-02",
  "type": "container",
  "name": "tower mod",
  "summary": "The Claude Code mod loaded into every Claude session, and its opencode plugin loaded into every opencode session, posting the runtime's events and a few derived ones to the host, and teaching the session the tower: the tower command on its PATH and three skills, tower:handbook, tower:messaging and tower:guide.",
  "in": "host",
  "refs": [
    "hub/src/mod/hooks/register.js#register",
    "hub/src/mod/hooks/register.js#pollNotices",
    "hub/src/mod/hooks/register.js#takeNotice",
    "hub/src/mod/hooks/register.js#forward",
    "hub/src/mod/hooks/hooks.json",
    "hub/src/mod/.claude-plugin/plugin.json",
    "hub/src/mod/bin/tower",
    "hub/src/mod/skills/handbook/SKILL.md",
    "hub/src/mod/skills/guide/SKILL.md",
    "hub/src/mod/skills/messaging/SKILL.md",
    "hub/src/mod/opencode/index.js",
    "hub/src/mod/opencode/tui.ts",
    "hub/src/shared/launch-opencode.ts#configOf",
    "hub/src/shared/launch.ts#WHOAMI_LINE"
  ],
  "links": [
    { "to": "host-daemon", "verb": "sends", "carries": "from the opencode plugin: opencode's bus events under their own types (tool output left out, a child session's lines with its parentID, a step's end with its model, a subagent call's first progress with the child it spawned, a session's usage with the total of it and its subagents), plugin.started (release, reloaded, models), tool.execute.before, mcp.status and plugin.failed, POST /hooks/<id> on hooks.sock" },
    { "to": "host-daemon", "verb": "sends", "carries": "mod events under Claude's names (turn.step with usage and the step's visible text, tool.call, session.measure, ...) and tower.tool.ran / tower.tool.result / tower.tool.abandoned / tower.claude, POST /hooks/<id> on hooks.sock" },
    { "to": "tower-server", "verb": "reads", "carries": "from the mod and the plugin: GET /messaging/notice every two seconds, at the TOWER_URL the tower started the session with" },
    { "to": "tower-server", "verb": "reads", "carries": "from the tower command: GET /board, the first event; /conversations/<id> (agent); /archive/<project> for a callsign no worker on duty has; collection items (kept, read); /extensions and /schema (extensions, api); any extension's read through `tower x`" },
    { "to": "tower-server", "verb": "calls", "carries": "from the tower command: collection/create (keep), spawn (hire), submit, interrupt, the calls a card offers (home, let-go), extension/restart (extensions restart), reveal and edit, any extension's verb through `tower x`; and fact, the worker's facts about itself: tower.show (show, open), tower.keep (keep) and tower.leave (`tower home` with the caller's own callsign, [[leave]])" }
  ]
}
---
The plugin `tower`, loaded add-only with `--plugin-dir src/mod`: its skills are `tower:handbook`, `tower:messaging` and `tower:guide`, the names every runtime gives them ([[extension-skills]]). An event under Claude's name carries Claude's payload; what the
mod derives is posted under `tower.*`, a namespace Claude's own events never use. Payloads that would repeat the
conversation are cut: `tool.check` leaves out the tool input its `tool.call` carries; `tower.tool.ran`, posted
once a call that `tool.run` let run has run, carries how long it ran and the input it ran with only when that differs
from its `tool.call`'s, key order aside (a tool's defaults filled in, a question dialog's answers added); and `session.compact`
posts `trigger`, `instructions` and a `messageCount` in place of the messages it summarizes (the whole
conversation, megabytes in a long session). Each hook awaits its post, so
events reach the log in the order Claude raised them.

Both take the tower's wakes ([[messaging-wakes]]): from the session's start they ask the tower for its notice every two
seconds ([`pollNotices`](ref:hub/src/mod/hooks/register.js#pollNotices)). The mod submits the notice's fixed text as its own
prompt with `wait: false`, which enters a running turn at its next tool boundary or starts one, and never touches the
composer; Claude raises no `prompt.submit` to a mod for its own submission, so the notice turn has no prompt in the log.
The plugin steers it into the main session as a synthetic item tagged `metadata.tower: 'notice'` with the wake it
answers, resuming an idle session: a steered item reaches a running execution at its next step, where a queued one
would wait for the prompt it runs to finish, and every notice queued meanwhile would then run as a turn of its own,
holding off `tower home`. Its main session is the latest one an event named that no other session started, or, in a
resumed conversation that has raised none yet, the one its launch names (the plugin's `session` option). Each submits a `through` once, and posts `tower.notice-failed` when asking or taking failed (a hooks module has no
console). Each posts `tower.noticed` once its runtime took or refused it, with the runtime's reason when refused:
Claude refuses one after a stop with no input since, and drops one still queued when its turn is stopped. The plugin
posts it when opencode delivers the item to the model (`session.inbox.delivered`), so the wake stays outstanding while
the item waits and the session holds one notice at most; one cancelled before delivery is posted refused. It reads each
root session's inbox apart, since the TUI can run several. opencode's Esc interrupts with `resume: true`, which runs
whatever is steered at once; when the only items steered at the user's interrupt are the tower's notices and the
execution it restarts delivers one first, the plugin interrupts that execution too (`resume: false`). The log then
reads as a notice taken into a turn the user stopped, opened and stopped within milliseconds, which the fold undoes
until the user's next prompt ([[messaging-wakes]]).

`agent.spawn` is posted once Claude has started the subagent, with Claude's answer under `result`: the
`agentId` every event of the subagent's loop carries, and the model it runs on. It joins a spawn to its loop
([[log-reductions]]: `subagentRuns`).

`tower.claude` carries `$.session.version()` (the release, `claude --version`'s), posted right after
`session.start`: the release a session runs is a fact in its own log ([[new-claude-release]]).

`tower.tool.abandoned` exists because a denied permission or an Esc cancels the mods API calls made inside that
event: the abandoned call is remembered and posted at the loop's `turn.complete`.

Classic hooks (curl), declared in the same `hooks/hooks.json`, still deliver the classic events
(`SessionStart`, `Stop`, `PreCompact`, `PermissionRequest`, `PostToolUseFailure`, ...) because the mods API's `classic.*`
events never fire: two transports into one socket. The classic `PreToolUse` and `PostToolUse` are not among them: each
repeated its call's input and nine fields of session context on every call, read only as the call's start and end,
which the mod's `tool.call`, `tower.tool.ran` and `tower.tool.result` say. A classic hook also reaches the log when Claude's built-in `sec-default` mod keeps a mod event from user
mods, as it keeps `session.compact` inside an organization ([[claude-code]]). Each Claude reads that list from the plugin as it starts, so changing it needs no host restart
([[host-owns-ptys]]).

The plugin's `bin/tower` is on the Bash tool's PATH in every session. The shared system prompt ([[brief-first]]) gives the
startup command, peer contact ([[agent-directory]]), showing work ([[agent-show]]), stopping by PID, editing kept items
in place ([[workers-edit-kept-items]]) and worktree boundaries ([[tower-cuts-worktrees]]). The handbook covers exceptions and tasks such as opening files
([[open-files]]) and managing hires ([[hiring-limits]], [[crews]]).
The messaging skill covers durable mail ([[messaging-cli]]). The reviews extension teaches its own threads and
reviewers ([[review-threads]], [[reviewer]]). Its `guide` skill is for the user, not for work: when they ask how to use the
tower or for a tour, the session reads [[docs-usage]] from the checkout, the capabilities and patterns the tips show
(`src/shared/capabilities.ts`, `docs/patterns/`), and the live system (`whoami`, `agents --all`, `kept`), tours their
own floors, and offers one live demo.

**The opencode plugin.** [`src/mod/opencode/index.js`](ref:hub/src/mod/opencode/index.js) is a v2 opencode plugin
that an opencode session loads through the config its launch composes
([`configOf`](ref:hub/src/shared/launch-opencode.ts#configOf), [[opencode]]), with the tower's brief as its option; the mod's
skills reach it beside the extensions' ([[extension-skills]]). It subscribes to opencode's bus and posts each event as it is, skipping the streaming
deltas and the boot's list-changed events, and leaving out a tool's output (what it read, most of a log's bytes, kept
in opencode's database). What the bus doesn't say it posts or joins on the line, since the normalizer reads one line
at a time ([[runtime-normalizers]]): its release, whether it was reloaded mid-session and the models it can run
(`plugin.started`); the tool a call runs (`tool.execute.before`, which alone names it); a child session's `parentID`
on every line it raises; a step's model, named at its start, on its end; the child a subagent call spawned, on the
call's first progress; and a session's cost summed with its subagents' (`total`). Its shell hook puts `bin/tower` on
every shell's PATH, and its context hook adds the brief to every request. Each post is awaited, so lines keep the bus's
order. When its subscription dies it posts `plugin.failed`, read as `events.lost` and said on the card (`eventsLost`, [[opencode]]). Beside it,
[`tui.ts`](ref:hub/src/mod/opencode/tui.ts) is the plugin's TUI part, which shows the worker's callsign above the
composer ([[opencode]]).
