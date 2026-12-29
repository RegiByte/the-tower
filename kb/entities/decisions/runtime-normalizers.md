---
{
  "reviewed": "2026-12-29",
  "type": "decision",
  "name": "Runtime normalizers: logs stay native, folds read what a line means",
  "summary": "A session's log stays as its runtime wrote it. Every fold reads it through a pure per-line normalizer chosen by the header's runtime, which turns each hook line into tagged plain data (neutral events, the tower's own facts, and the runtime's extras) in log order; a runtime's raw field names are read only inside its normalizer.",
  "in": "bridge",
  "status": "accepted",
  "date": "2026-11-15",
  "refs": [
    "hub/src/bridge/events.ts#NormalEvent",
    "hub/src/bridge/events.ts#Happening",
    "hub/src/bridge/events.ts#towerFact",
    "hub/src/bridge/events.ts#towerFactOf",
    "hub/src/bridge/normalize.ts#normalizerOf",
    "hub/src/bridge/normalize.ts#readableEvents",
    "hub/src/bridge/runtimes/claude.ts#normalizeClaude",
    "hub/src/bridge/events.ts#ToolFormat",
    "hub/src/bridge/runtimes/claude.ts#claudeTools",
    "hub/src/bridge/runtimes/claude-lines.ts#skimClaude",
    "hub/src/bridge/facts.ts#factsAfter",
    "hub/src/tail.ts#factEvents",
    "hub/src/bridge/turns.ts#turnsByConversation",
    "hub/src/bridge/turns.ts#toolCallOf",
    "hub/src/bridge/runtimes/opencode.ts#normalizeOpencode",
    "hub/src/bridge/runtimes/opencode.ts#opencodeTools",
    "hub/src/bridge/runtimes/codex.ts#normalizeCodex",
    "hub/src/bridge/status.ts#nextState",
    "hub/src/bridge/runtimes/claude.ts#claudeAskCall",
    "hub/src/bridge/asks.ts#AskCall"
  ]
}
---

**Problem.** The bridge was written against one runtime, Claude Code: status, facts, conversations, the composer and
the brief each switched on Claude's `hook_event_name` and read its payload fields. A second runtime would have had
to imitate Claude's event names or fork every fold.

**Why.** [[logs-are-facts]]: a log line records what happened, and meaning is derived when the log is read. So the
log keeps each runtime's own shape, and the reading is where runtimes differ.

**How.** [`normalizerOf`](ref:hub/src/bridge/normalize.ts#normalizerOf) picks a runtime's normalizer by
`runtimeOf(header)`. A normalizer is pure: one `LogEvent` in, zero or more
[`NormalEvent`](ref:hub/src/bridge/events.ts#NormalEvent)s out. The host's own `o i r x` events pass as they are; an
`h` line becomes `[t, 'e', happening]`, a [`Happening`](ref:hub/src/bridge/events.ts#Happening) tagged by `t`:

- **neutral** events every fold may read (`conversation.entered`, `turn.step`, `tool.call`, `compaction.started`, …),
  each carrying `agent` when a subagent's loop raised it;
- **the tower's own facts** (`tower.*`), decoded the same way for every runtime by
  [`towerFactOf`](ref:hub/src/bridge/events.ts#towerFactOf), since the host writes them in one envelope, which
  [`towerFact`](ref:hub/src/bridge/events.ts#towerFact) builds for every writer;
- **extras** only one runtime has: Claude's peer messages (`claude.sent`, `claude.received`).

The folds read one ordered stream, `log.flatMap(normalize)`: status and conversations read the neutral events, the
facts fold and the brief read the extras they need too, and the brief keeps log order for free. The set of tags is
internal to the bridge (it never reaches the board, the API or a log). Besides the events both runtimes share, it holds: `ready` (the session can take a prompt; Claude's `SessionStart` other than after a
compaction), prompts and their delivery carrying an `id` (a prompt sent during a turn waits and is delivered inside
it), `said` (a step's text logged apart from the step), `permission.answered`, `compaction.failed`, `turn.retrying`,
`conversation.titled`, `runtime.models`, and `charged` (what one request cost, for a runtime that says it besides its
running total).

[`normalizeClaude`](ref:hub/src/bridge/runtimes/claude.ts#normalizeClaude) reads Claude's classic hooks and its mod's
events. How a tool call reads in words is presentation, not what happened, so the normalizer leaves it out: a
`tool.call` carries its tool and input, and the runtime's [`ToolFormat`](ref:hub/src/bridge/events.ts#ToolFormat)
([`claudeTools`](ref:hub/src/bridge/runtimes/claude.ts#claudeTools)) words it where it is drawn, the brief's line in
`stepsOf` (with `arg`, the call's own argument beside the description a runtime gave: a shell call's command, a
subagent's type) and the card's label in the facts fold. A shape the line can't word costs only the brief. How a call reads
as the ask about it is the runtime's too: its reader's `askCall` ([`claudeAskCall`](ref:hub/src/bridge/runtimes/claude.ts#claudeAskCall))
fills one [`AskCall`](ref:hub/src/bridge/asks.ts#AskCall) from its own input fields (`multiSelect`, `file_path`), so
the tool-call read's `ask` names none of them ([[ask-by-keys]]).

[`normalizeOpencode`](ref:hub/src/bridge/runtimes/opencode.ts#normalizeOpencode) reads the lines the tower's opencode
plugin posts ([[opencode]]): opencode's bus events, each under its own `type`, and the plugin's own (`plugin.started`,
`tool.execute.before`, `mcp.status`, `plugin.failed`, read as `events.lost`); how its executions, inbox and child
sessions read is [[opencode]]'s. A call's start and end (`session.tool.called`,
`.success`) move no status, since calls run in parallel and one ending would pull a pending ask back to working. The
normalizer stays per line, so what needs two lines is joined in the plugin before it posts (a step's model on its
end, a child's spawn on its call, a session's cost with its subagents') or in a fold (spend from what each request
`charged`, [[log-reductions]]). [`opencodeTools`](ref:hub/src/bridge/runtimes/opencode.ts#opencodeTools) words its
calls, a path shown relative to the session's cwd under either of its spellings (opencode reports the realpath).
opencode raises no extras.

[`normalizeCodex`](ref:hub/src/bridge/runtimes/codex.ts#normalizeCodex) reads Codex's hooks, which the tower
declares per session ([[codex]]), and the models fact its launch logs. Codex raises nothing before its first prompt,
so its normalizer also reads output: a write that draws its empty composer is `composer.drawn`, which
[`nextState`](ref:hub/src/bridge/status.ts#nextState) reads as at its prompt only while the session boots, since the
composer is drawn again whenever it empties; and the escape its terminal writes as a turn fails, which no hook says,
is `turn.ended` with an error. Its permission check (`permission.review`) names no call, so its `request` is
keyed by the call's tool and input. Only `blocked` naming a permission (`kind=permission`, `ask.shown`) makes a
check an ask, the oldest still pending, since automatic review can settle it without a dialog. Any other state is `ask.closed`,
which answers the oldest ask that shows a dialog as it closes, before the call ends. Codex raises no extras.

The tail's skim of a `PostToolUse` line (in logs the Claude mod wrote before it posted `tower.tool.ran`), read
by its bytes without parsing its tool's input, is Claude's line format too, kept apart in
[`skimClaude`](ref:hub/src/bridge/runtimes/claude-lines.ts#skimClaude) because the bridge also runs in the browser.

Each fold normalizes where a raw event enters it, so logs, the tail and the fold checkpoints stay raw.
[`factsAfter`](ref:hub/src/bridge/facts.ts#factsAfter) normalizes inside its `try`, so a line the normalizer can't
read breaks its own session ([[broken-logs]]). [`turnsByConversation`](ref:hub/src/bridge/turns.ts#turnsByConversation),
[`toolCallOf`](ref:hub/src/bridge/turns.ts#toolCallOf) and `conversationsOf` read the log through
[`readableEvents`](ref:hub/src/bridge/normalize.ts#readableEvents), which stops at the first line the normalizer
can't read: a broken session's brief holds what came before that line, as its facts do. A
header naming a runtime with no normalizer breaks that session at its first event; a header naming none is Claude's.

**Who stopped a turn.** A turn that ended `aborted` carries `by: 'user'` where the runtime's line says its interrupt
key ended it, and nothing otherwise: an unknown stop is never taken for the user's. Claude's `turn.complete` says
`aborted` only for Esc: a denied permission ends its turn `answer` (`interrupts`, `permission-denied`). opencode's
`session.execution.interrupted` says `user` for Esc, and `shutdown`, its reason when none is given, for a rejected
permission (`opencode-permission`); `superseded` and `inactivity` aren't the user's either. Codex's `Interrupt`
follows a denial too, and a denial reads in the hooks as Esc after an approval while the approved call runs
(`codex-interrupt`): its normalizer says `user`, and the facts fold keeps it only when no call Codex raised a permission
check about is in flight ([`stoppedByAfter`](ref:hub/src/bridge/facts.ts#stoppedByAfter)), since a normalizer reads one
line and holds no state across lines. Under Codex's automatic review (`codex-auto-review`) every escalated call raises
that check, settled with no dialog, so an Esc while one runs reads as unknown though no one was asked: stops read
unknown more often on a reviewed launch than on a plain one. A key a worker types through the tower (`POST /keys`) reads as the user's in
every runtime's events: only `tower.keys` says a worker typed, so the facts fold reads a stop as unknown when a worker
typed keys into the turn. opencode's synthetic inbox item tagged `metadata.tower: 'notice'`, the tower's notice of
waiting messages, is the plugin's prompt; any other synthetic item still reads as a command from the composer
([[messaging-wakes]]).

**Alternatives considered.** Reading Codex's approval and denial from the words its screen draws ("You approved",
"You canceled"): rejected, they are presentation, drawn again on repaints. Taking every Codex `Interrupt` for the
user's: rejected, a Codex denial would then read as a stop where Claude's and opencode's don't. Translating Claude's events into a common log format at write time: rejected, the log
would hold an interpretation, and changing it would need a migration. A separate fold for a runtime's extras beside
the neutral ones: rejected, the brief interleaves both and would have to merge them back into log order. A neutral
vocabulary for prompt origins and turn-end reasons: Claude's strings serve as one, and opencode's normalizer writes
its prompts and turn ends in them (`composer`, `ok`, `aborted`, `error`), which the folds read
([`USER_ORIGINS`](ref:hub/src/bridge/conversation.ts#USER_ORIGINS)).

**Impact.** Adding a runtime is a normalizer, and a skim if its lines carry large payloads; no fold changes for what
it shares.
