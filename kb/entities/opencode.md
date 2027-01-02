---
{
  "reviewed": "2026-12-31",
  "type": "external",
  "name": "opencode",
  "summary": "The opencode v2 TUI, the tower's second runtime: one standalone server per session in a real PTY, configured through its env and read through the tower's plugin on its event bus.",
  "in": "tower",
  "refs": [
    "hub/src/shared/opencode.ts#OPENCODE_TESTED",
    "hub/src/shared/launch-opencode.ts",
    "hub/src/shared/launch-opencode.ts#opencodeInstructions",
    "hub/src/mod/opencode/tui.ts",
    "hub/src/opencode-state.ts#sweepOpencodeStates",
    "hub/src/bridge/runtimes/opencode.ts#normalizeOpencode",
    "hub/test/opencode.test.ts",
    "hub/src/doctor.ts#readiness",
    "hub/src/shared/spawn-form.ts#modelNote",
    "hub/src/bridge/runtimes/opencode-asks.ts#opencodeAsks",
    "hub/src/bridge/runtimes/opencode-asks.ts#readOpencodeDialog",
    "hub/scripts/runtime-check.opencode.scenarios.ts"
  ],
  "links": [
    { "to": "tower-mod", "verb": "triggers", "carries": "bus events to the tower's opencode plugin (session.*, permission.*, form.*, mcp.status.changed) and its tool, shell and session context hooks" }
  ]
}
---
A session runs opencode when its spawn names `runtime: 'opencode'` and the config has a `runtimes.opencode` key; a
session's runtime is fixed for its life and its resume chain. The releases the tower is tested on are
[`OPENCODE_TESTED`](ref:hub/src/shared/opencode.ts#OPENCODE_TESTED): a session outside the range is flagged on the
board, and how the range moves is [[new-opencode-release]]. A v1 opencode refuses the plugin.

**How a session starts** ([`launch-opencode.ts`](ref:hub/src/shared/launch-opencode.ts)). Every session runs its own
server (`--standalone`): opencode applies its config when its server starts, so a session attached to a running
server would read that server's config, another session's brief or no plugin, without a word. The config reaches it
as `OPENCODE_CONFIG_CONTENT`, which opencode merges over the user's and the project's own: the tower's plugin with the
brief as its option, which the plugin adds to every request's system prompt (composed by
[`opencodeInstructions`](ref:hub/src/shared/launch-opencode.ts#opencodeInstructions), as the read
`runtimes/opencode/launch`, `tower launch --runtime opencode`, shows it by part), the plugins the config and the floor's extensions name
([`configOf`](ref:hub/src/shared/launch-opencode.ts#configOf)), the session's skills under their full names ([[extension-skills]]), and the model, its effort as the model's variant
(`provider/model#effort`). The user's config dir, credentials and saved conversations stay theirs, and the skills and
global instructions opencode loads by default (its own, and the user's `~/.claude` ones) keep loading. The first
prompt goes as `--prompt`, which opencode submits once it is ready; a resume opens the saved conversation with `-s`,
and names it to the plugin too (its `session` option), since opencode raises no event naming the conversation until a
prompt comes and the plugin takes the tower's wakes into it before one does.

**Its callsign in the TUI** ([`tui.ts`](ref:hub/src/mod/opencode/tui.ts)). opencode's TUI loads the TUI part of every
plugin its server loads, from the same directory, so the tower's plugin shows the worker's callsign right-aligned above
the composer (the `session.composer.top` slot), where Claude shows `--name`. The server's plugin options don't reach a
plugin's TUI part: the server hands the TUI only the plugin's path. So every launch, spawn and resume, sets
the callsign as `TOWER_CALLSIGN`, the name the tower logged as `tower.named`. opencode's home screen, where a worker
spawned with no prompt waits, has no slot near its composer, so the label shows from the first prompt on. The part is
plain calls into OpenTUI's Solid renderer, which opencode hands every TUI plugin as `@opentui/solid`, so it needs no JSX
compile step and is typechecked with the rest of the repo.

**Its state dir.** The TUI keeps preferences that outrank the config (a model's variant), its prompt history and its
tabs in its state dir, so every session gets a fresh one as its `XDG_STATE_HOME`, under
`<root>/cache/opencode/<id>/`. Nothing reads it or resumes from it, so it is a cache: before each opencode start the
tower deletes every one whose session the host doesn't run
([`sweepOpencodeStates`](ref:hub/src/opencode-state.ts#sweepOpencodeStates)), never on exit.

**What the tower reads.** The tower's plugin ([[tower-mod]]) posts opencode's bus events and what it joins onto them;
[`normalizeOpencode`](ref:hub/src/bridge/runtimes/opencode.ts#normalizeOpencode) reads them
([[runtime-normalizers]]). A prompt sent while a turn runs waits in the session's inbox and is delivered inside it, so
status follows executions and the Brief opens a turn where its prompt is delivered. A subagent runs in a child
session. opencode's cost is its conversation's, cumulative across every session that ran it; the spend the stats
count comes from what each step and compaction charged ([[log-reductions]]). opencode names a conversation itself;
the title stays in the normalized stream (`conversation.titled`) with no card field.

**What it can't offer.** The board says so per runtime (`board.runtimes.opencode`,
[`DECLARED`](ref:hub/src/bridge/board.ts#DECLARED)): no `blocked` or `watching` status, no rate limits and no Claude
`SendMessage` peers. The plugin sees compaction events for `/compact`, while other slash commands run in the TUI.
The [worker's brief](ref:hub/src/shared/launch.ts#MAIL_REACHING_LINE) explains how to reach workers on any runtime
with `tower m` ([[messaging-cli]]). Pending mail can wake an opencode worker ([[messaging-wakes]]).
The models it offers are those its latest session reported, which leaves out
providers defined in an `opencode.json`, and a model it doesn't know runs on its default without a word: so its list
is not complete (`absent: modelList`), and the new-worker form and `tower hire` take any model id, saying when it isn't
in the list ([[web-tower]], [[tower-cli]]). Its default model is the one its spawns that asked for none ran on: the
model reaches it in env, not argv, so each spawn logs what it asked for as `tower.asked` ([[log-reductions]]). Its
events don't say who sent a prompt: each one arrives as text in the session's inbox.

**Choosing it.** Claude stays the default and a required dependency. A worker starts on opencode only when picked:
the form's runtime choice, drawn once the config runs more than one, or `tower hire runtime opencode`. `tower doctor`
checks each binary `runtimes.opencode.argv` starts, its version against the tested range, only when the config runs it;
it checks no provider, since any opencode command but `--version` may start or attach to a server. A command that
isn't installed exits before opencode prints anything, and the card says so (`startFailure`). The spawn still
answers `spawned`: the host runs the command, and only its exit tells, so dispatch checks no PATH of its own (its PATH
can differ from the host's). `tower hire` reads the board once the hire has settled (logged and live, or exited), and
fails with the card's `startFailure` when that board holds it: a command that isn't installed exits within
milliseconds, before the hire settles, but one that takes longer to fail (a wrapper script) is hired as usual, and
only its card says so.

**When the plugin stops hearing it.** The plugin's subscribe loop posts `plugin.failed` with its error when it dies;
the normalizer reads it as `events.lost`, the fold keeps the error, and the card says it (`card.eventsLost`),
drawn as the shared gist: the tower stopped hearing opencode, its status stands where the events stopped, and, while
it still runs, a kill and a resume start a fresh plugin; an ended card keeps the fact without the advice. It holds for the rest of the session: a plugin reload
after it is not read as hearing it again.

**Its dialogs** (recorded on 2.2.5; [`opencodeAsks`](ref:hub/src/bridge/runtimes/opencode-asks.ts#opencodeAsks)
answers them by keys, [[ask-by-keys]]). A permission ("△ Permission required", the command or the edit's diff) ends
in one row of buttons, `Allow once  Always allow  Reject`: ←/→ move between them and wrap, Enter confirms, and
"Always allow" takes no second step. Questions ("Questions") draw numbered options, `N. <label>`, the last `Type your
own answer`, which typing replaces inline; ↑/↓ move, Enter picks (or toggles, on a question taking several answers,
drawn `[ ]`/`[✓]`). The own answer is edited only while open: a character typed opens it (and Enter, on a question
taking several answers, while it is unchecked: both check it; Enter on it checked unchecks it and leaves it closed); moving off it and back closes it, its check put back if it holds what it
held when opened; erase does nothing while it is closed. The hint under the options names what Enter does (`submit`,
`confirm`, `toggle`, `edit`, `done`), and reads `esc close` while the own answer is open. Several questions are tabs, their titles in a row ending in `Submit`, the one shown in bold:
Enter on a one-answer question picks and moves to the next tab, Tab moves on from a several-answer one, and the
`Submit` tab reads each question back as `<title>: <answers>` before Enter sends them. No text marks the highlight:
it is a colour from the user's theme, a background on the highlighted button and a foreground on the highlighted
question's number, so [`readOpencodeDialog`](ref:hub/src/bridge/runtimes/opencode-asks.ts#readOpencodeDialog)
reads it as the one row or button unlike the others, and refuses a screen where it can't tell. Esc answers (it
rejects a permission, dismisses a form), so nothing backs out by it. A reject takes no reason in the TUI, so a denial
with one is refused `not_offered`; answering through opencode's server, which might carry one, is the draft
`balmy-lantern`. Parallel calls raise their asks at once and the TUI shows them one after another. Too short a
terminal draws the buttons off screen, and the verb refuses `not_shown`.

**Where its asks are named.** A permission arrives as `permission.asked` (`data.id`, the request `per_…`;
`data.source.id`, the tool call `call_…`; `data.action`, `data.resources` and `data.save`, the pattern "always"
would save, which no read serves yet), a question form as `form.created` (`data.form.id`, the request `frm_…`;
`data.form.metadata.tool.id`, the call; `data.form.fields`, the questions). Replies name the request:
`permission.replied` (`requestID`, `reply: once | always | reject`) and `form.replied` (`id`, `answer: {q0: …}`), or `form.cancelled` (`id`) when Esc dismisses it.
A form the question tool didn't raise names no call, so the verb refuses it `moved`. The question tool takes no
`custom` from the model (its description says the own answer is added automatically), so every question it raises
ends in `Type your own answer`. A subagent's asks come from its child session and hold the worker the same way, not yet recorded. The runtime-check
scenarios `ask-permission`, `ask-questions` and `permission-parallel` answer them through the verb on each release, and
`ask-undo` sends the verb's undos on both kinds of question (typing an own answer, Enter opening it, Enter unchecking
it) and checks each leaves the row as it was.

The recorded fixtures `test/fixtures/opencode-*.jsonl`, with
[their expectations](ref:hub/test/opencode.test.ts), are the reference for what the bridge expects of it.
