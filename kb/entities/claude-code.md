---
{
  "reviewed": "2026-12-29",
  "type": "external",
  "name": "Claude Code",
  "summary": "The Claude Code TUI, run in a real PTY per session, with its classic hooks and mods API.",
  "in": "tower",
  "refs": [
    "hub/src/shared/claude.ts#CLAUDE_TESTED",
    "hub/src/shared/claude.ts#CLAUDE_SURFACES",
    "hub/src/bridge/runtimes/claude.ts#happeningOf",
    "hub/test/fixtures/",
    "hub/src/bridge/runtimes/claude-asks.ts#claudeAsks",
    "hub/src/bridge/runtimes/claude-asks.ts#readClaudeDialog",
    "hub/src/bridge/runtimes/claude-asks.ts#readClaudeTrust"
  ],
  "links": [
    { "to": "host-daemon", "verb": "sends", "carries": "classic hook input JSON (SessionStart, UserPromptSubmit, PermissionRequest, Stop, ...), declared by the tower mod, via curl POST /hooks/<id> on hooks.sock" },
    { "to": "tower-mod", "verb": "triggers", "carries": "mod events: session.*, prompt.submit, command.run, turn.*, tool.*, agent.spawn" }
  ]
}
---
Its event names and payloads drift between releases; the recorded fixtures under `test/fixtures/` are the reference
for what the bridge expects. The releases the tower is tested on are one range,
[`CLAUDE_TESTED`](ref:hub/src/shared/claude.ts#CLAUDE_TESTED), beside the list of Claude's surfaces the tower reads
([`CLAUDE_SURFACES`](ref:hub/src/shared/claude.ts#CLAUDE_SURFACES)); a session on a release outside it is flagged on
the board, and moving the range is the runbook [[new-claude-release]].

Every session runs Claude's fullscreen TUI ([[fullscreen-tui]]). A fullscreen start that dies before it finishes (a
session killed while it boots) makes Claude's next launch on the machine, any project's, fall back to the classic
renderer once, saying so in its first line of output; the launch after it tries fullscreen again. A worker started in
that window keeps the classic screen until it is resumed.

Inside a Team or Enterprise organization, or on a machine with managed settings, Claude seats its built-in mod
`sec-default`, which keeps some mod events from user mods, the tower's included: `session.compact`, and
`session.append` from compaction or `settings.read`. The classic hooks still fire, so a compaction is read from
`PreCompact` (`trigger: auto | manual`), raised before every compaction, including one that gives up with no
`SessionStart` ([`happeningOf`](ref:hub/src/bridge/runtimes/claude.ts#happeningOf); fixtures `compact-auto`,
`compact-manual`, and their `-outside-org` twins that raise `session.compact` too). One a plugin triggers may raise
none. A subagent's compaction raises the same `PreCompact` and `SessionStart` (`source: compact`) as the main loop's,
under the main session's `session_id`. Before 2.1.323 it carries no `agent_id` (`compact-subagent`), and nothing
tells the two apart; since then it carries `agent_id` and `agent_type`, and the fold leaves it out
([`compactionAfter`](ref:hub/src/bridge/status.ts#compactionAfter); `compact-subagent-overlap`). A turn
that ends in error when automatic compaction thrashes raises no `PreCompact` and no `Stop`; the mod's `turn.complete`
still arrives, with `reason: error` (`compact-thrashing`).

**Its dialogs** (recorded on 2.1.335 and 2.1.349; [`claudeAsks`](ref:hub/src/bridge/runtimes/claude-asks.ts#claudeAsks) answers
them by keys, [[ask-by-keys]]). A permission, a question and a plan approval draw numbered options, `N. <label>`,
the highlighted one marked `❯` ([`readClaudeDialog`](ref:hub/src/bridge/runtimes/claude-asks.ts#readClaudeDialog));
a long label wraps onto rows indented like it. ↑/↓ move (a permission's list stops at its ends), Enter confirms, a
digit picks and confirms in one key, and Esc answers: it denies. A permission's options vary with the tool and the
user's settings, `Yes` first and `No` last; Tab on `No` turns it into `No, and tell Claude what to do differently`,
where a reason is typed inline. A question's label has its description on the rows
below, indented alike; from 2.1.339 on both are drawn in one grey once the terminal loses focus (`ESC[O`, which a
renderer's terminal sends as it is left; any key brings the colours back), so a question is read against its call's
labels and descriptions (`ask-questions-unfocused`). The option after those asked takes an answer of its own ("Type
something.", from 2.1.339 "Type something else"); one taking several answers draws `[ ]`/`[✔]` and a `Submit` row,
`Next` before another question; several questions are tabs, and the last tab reviews every answer, quoting as JSON one
that holds a comma or a quote where several were taken. Through 2.1.337 the tabs are `☐`/`☒` then `✔ Submit` and the
review `→ <answers>`; from 2.1.339 on they are `Ask`, the headers (`✔` after one answered) and `Submit`, the one shown
inverse, and the review has the answers beside each header in bold. 2.1.339 also dropped option previews and the "Chat
about this" row. Text half typed at the prompt goes into the question's own answer as it opens (2.1.349). A plan's options name approving with auto
mode or manually, and its third takes feedback ("Tell Claude what to change"). The trust screen
([`readClaudeTrust`](ref:hub/src/bridge/runtimes/claude-asks.ts#readClaudeTrust)) marks one of two unnumbered
options with `❯`, wraps, and highlights "No, exit" first, so a blind Enter quits the worker. A short screen scrolls the
list (`↑`/`↓` before the cut rows, `+N more options` below them) and keeps the `❯` row on it. `PermissionRequest` names no tool call, only its `tool_name` and
`tool_input`, which are its call's (as `tool.call` logged them, keys in another order); it follows the `tool.check` of
that call. Calls run in parallel that each ask (two Reads outside the folder) raise
check, request, check, request before any answer, and their dialogs show one after another in that order
(`ask-parallel`). A subagent's permission draws the same dialog in the worker's terminal.
