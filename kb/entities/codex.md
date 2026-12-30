---
{
  "reviewed": "2026-12-29",
  "type": "external",
  "name": "Codex",
  "summary": "The Codex CLI's TUI, the tower's third runtime: one session per worker in a real PTY, configured by -c overrides alone and read through hooks the tower declares and trusts per session.",
  "in": "tower",
  "refs": [
    "hub/src/shared/codex.ts#CODEX_TESTED",
    "hub/src/shared/launch-codex.ts",
    "hub/src/shared/launch-codex.ts#viaAppServer",
    "hub/src/shared/launch-codex.ts#appServerLaunch",
    "hub/src/shared/codex.ts#runsAppServer",
    "hub/src/codex-session.ts#codexSession",
    "hub/src/codex-rpc.ts#connectCodex",
    "hub/src/shared/paths.ts#codexSocketPath",
    "hub/src/shared/launch-codex.ts#codexHookHash",
    "hub/src/codex.ts#codexModelsFact",
    "hub/src/shared/launch-codex.ts#codexSkillsBlock",
    "hub/src/shared/launch-codex.ts#codexInstructions",
    "hub/src/bridge/runtimes/codex.ts#normalizeCodex",
    "hub/src/bridge/runtimes/codex.ts#STATE",
    "hub/src/bridge/runtimes/codex-lines.ts#statedLines",
    "hub/src/bridge/runtimes/codex-asks.ts#codexAsks",
    "hub/src/bridge/runtimes/codex-asks.ts#readCodexDialog",
    "hub/src/bridge/asks.ts#otherPermission",
    "hub/src/bridge/asks.ts#pendingBeside",
    "hub/src/bridge/asks.ts#withFilesIn",
    "hub/src/bridge/runtimes/codex.ts#patchFiles",
    "hub/src/bridge/status.ts#Ask",
    "hub/src/bridge/board.ts#DECLARED",
    "hub/src/config-check.ts#codexPlugins",
    "hub/scripts/runtime-check.codex.scenarios.ts",
    "hub/test/codex.test.ts"
  ],
  "links": [
    { "to": "host-daemon", "verb": "posts to", "carries": "every hook event Codex raises, by the same curl command Claude's hooks use, on the hooks socket" },
    { "to": "messaging-wakes", "verb": "takes", "carries": "the tower's notice, as a turn its wrapper starts on its app-server, under runtimes.codex.appServer" }
  ]
}
---
A session runs Codex when its spawn names `runtime: 'codex'` and the config has a `runtimes.codex` key; a session's
runtime is fixed for its life and its resume chain. The releases the tower is tested on are
[`CODEX_TESTED`](ref:hub/src/shared/codex.ts#CODEX_TESTED): a session outside the range is flagged on the board, and
how the range moves is [[new-codex-release]].

**How a session starts** ([`launch-codex.ts`](ref:hub/src/shared/launch-codex.ts)). Codex's TUI runs in the host's
PTY with `--no-daemon`, so each session runs its own backend (any `-c` forces one anyway; the flag keeps Codex's
warning about it off the status line), and everything the tower gives it is a `-c` override: nothing is written under
the user's `CODEX_HOME`, whose auth, config, MCP servers and `codex resume` list stay theirs and list the worker's
conversation too. The overrides:

- **Hooks**, one `hooks.<Event>` per event the tower hears, each the same command Claude's hooks run: curl posts what
  Codex writes on stdin to the host, the session read from the env the host gives. The host logs it as it logs
  Claude's, a `PostToolUse`'s `tool_response` left out ([[host-daemon]]).
- **Their trust**: Codex runs a hook only once it is trusted by the hash of its declaration, so
  [`codexHookHash`](ref:hub/src/shared/launch-codex.ts#codexHookHash) computes it at spawn, a port of Codex's own
  (sha256 over the key-sorted JSON of the event's declaration), and passes every hash as one inline table
  `hooks.state={…}`: a dotted `hooks.state."<key>"` is split on the dots of the key's `config.toml` and dropped. The
  command never changes per session, so neither do the hashes. A Codex release that changes its hash brings back its
  "Hooks need review" screen; the runtime check says so.
- **The session's folder**, trusted under its realpath for that session only (`projects={…}`), so Codex's folder
  trust screen never shows.
- **No update check** (`check_for_update_on_startup=false`): when a newer release is out, Codex opens a dialog as
  it starts, "Update now" highlighted (it runs `brew upgrade --cask codex` on a Homebrew install), and writes
  `state=blocked:app=codex:kind=question:id=startup/update`, which no ask stands for, so the worker reads idle under
  it. A prompt typed to it then, by the tower, the phone or the runtime check, is Enter on "Update now": the check's
  `boot` scenario upgraded the user's Codex this way (0.178.0 to 0.179.0). The user updates Codex by hand, and the
  runtime check tests each release it finds ([[new-codex-release]]).
- **The question tool** (`--enable default_mode_request_user_input`), which Codex ships as under development, its
  startup warning silenced: without it the model asks in prose and no question is an ask.
- **The brief and the skills**, as `developer_instructions`: the tower's brief, the worktree line, what contributors
  add, and the session's skills, the tower's and its floor's extensions', listed by file in Codex's own
  `<skills_instructions>` form ([`codexSkillsBlock`](ref:hub/src/shared/launch-codex.ts#codexSkillsBlock)), which the model reads
  when one matches or a prompt names it ([[extension-skills]]). Codex
  loads skills only from folders it scans and plugins installed in its home, so they are not in its `/skills` list.
  The key replaces any `developer_instructions` of the user's own. One function composes them
  ([`codexInstructions`](ref:hub/src/shared/launch-codex.ts#codexInstructions)), for the launch and for the read
  `runtimes/codex/launch` (`tower launch --runtime codex`), which shows them by part with their sizes.
- **The model**, `--model`, and its effort, `model_reasoning_effort`; the first prompt is the positional argument,
  after `--`. A resume runs `codex resume <thread>` with the same overrides.

**Behind its own app-server** (config `runtimes.codex.appServer`, off by default). The session runs as
`tower codex <socket> <n> <argv…>` ([`viaAppServer`](ref:hub/src/shared/launch-codex.ts#viaAppServer)), the
command line above whole, its first `n` words the config's command. The wrapper
([`codexSession`](ref:hub/src/codex-session.ts#codexSession)) splits it
([`appServerLaunch`](ref:hub/src/shared/launch-codex.ts#appServerLaunch)): `codex app-server --listen unix://<socket>`
gets every `-c`, `--enable` and `--disable`, so hooks, trust and brief apply to every turn the server runs (Codex
files them as the session-flags layer the trust hashes against); the TUI gets `--remote` (`resume --remote <thread>`
on a resume), the model, the prompt and any other flag; `--no-daemon` is dropped. The config's command starts both, so
a wrapper of the user's own still runs. The socket is a cache under `<root>/cache/codex/`
([`codexSocketPath`](ref:hub/src/shared/paths.ts#codexSocketPath)). The server, the TUI and the wrapper share the PTY's
process group: the tower's kill, the kernel's hang-up after a hard kill of the wrapper, and the wrapper's end when the
TUI exits all stop the server; the session ends as the TUI did (`signal: 1` on the tower's kill, as plain Codex). The
host knows nothing of it. The tower marks the wrapper `TOWER_LAUNCHER`, which it passes to neither child, so the
server and the TUI aren't counted as left running ([[leftover]]). Through the socket the wrapper gives the tower's
notice ([[messaging-wakes]]). The header says which topology a session ran
([`runsAppServer`](ref:hub/src/shared/codex.ts#runsAppServer)), and a resume composes again from the config, so
a worker moves either way on its next resume. Codex labels the app-server experimental; on 0.179.0 `/exit` leaves
"Disconnected… To reconnect, run: codex --remote unix://…" as the last screen, and a hard kill leaves no socket.

The `tower` command comes from the PATH every runtime inherits (`npm link` at setup): Codex has no plugin to put the
mod's `bin` on it. Codex's sandbox and approvals stay the user's: a command that writes outside its folder or
reaches the network needs an approval, `tower` among them, which the sandbox stops at the tower's loopback port. Since
0.180.0 an eligible workspace-write session with no reviewer configured has its automatic review give or refuse it,
with no dialog; `-c approvals_reviewer="user"` in the config's `argv` makes each one the user's ask, as the permission
scenarios launch. The user lets it through with a rule of their own,
`prefix_rule(pattern=["tower"], decision="allow")` in `~/.codex/rules/default.rules`: Codex then runs a command made
of `tower …` alone outside its sandbox. The rule matches only what Codex can split into plain words (asked of 0.174.0): a
heredoc, a redirect, `$(…)` or an escape inside a quote still needs an approval, so the reviews skills have a Codex worker pass a note
in one pair of single quotes. Rules load only from files, so no `-c` carries one per session; a per-session
permission profile could allow one unix socket, but only on Codex's experimental network proxy and with the tower's API
on a socket, so the tower doesn't. A contributor may pass no `-c` on Codex, since
the core composes the flag; the config's `argv` may ([[extensions]]).

**What the tower reads** ([`normalizeCodex`](ref:hub/src/bridge/runtimes/codex.ts#normalizeCodex),
[[runtime-normalizers]]). Codex raises no hook before its first prompt: a session spawned without one has no
conversation, and is read as at its prompt once its screen draws the empty composer (`composer.drawn`, read only
while it boots). A positional prompt starts the conversation as Codex boots. Its `session_id` is its thread id, the
conversation a resume continues. `UserPromptSubmit` opens a turn. A sampling `PostModelRequest` gives the step and
its model even when `token_usage` is null. That step leaves token totals and the last context reading unchanged.
A compaction's request belongs to the compaction. `Stop` ends the turn with its final answer.
`Interrupt` (Esc, or a denied permission) ends it idle, and the calls it cut off read abandoned in the Brief. A
denial and Esc after an approval, while the approved call runs, raise the same hooks: `PermissionRequest`, the dialog
shown and closed, `Interrupt`, and no `PostToolUse` ([`codex-interrupt`](ref:hub/test/fixtures/codex-interrupt.jsonl));
only the screen's words differ. So an `Interrupt` is the user's stop only with no such call in flight
([[runtime-normalizers]]).
`PreCompact` and `PostCompact` bound a compaction, manual or
automatic. The models a spawn can name are those `codex debug models` lists, logged as a fact as each session starts
([`codexModelsFact`](ref:hub/src/codex.ts#codexModelsFact)); with their context windows, a step's tokens give its
context use.

**A turn that fails.** Codex raises no hook as a turn, or a `/compact`, fails. Each failed attempt of its request raises
`PostModelRequest` with `status: failed`, and nothing in it says whether Codex tries again: a rate limit, a server
error or a dropped connection is tried up to six times, while a refused request, a spent usage limit or a full context
fails at the first. Codex's terminal does say it: by the program status protocol (OSC 7501) it writes
`state=error:app=codex` once, after the last attempt, and never for a request it tries again. The normalizer reads
that escape as the turn's end with an error ([`STATE`](ref:hub/src/bridge/runtimes/codex.ts#STATE)),
so the worker is `failed` until its next prompt. The failed attempt's hook holds the error in Codex's words
(`turn.error`): the latest is what the card and the turn say it failed with. A resume
writes no escape again: the worker is idle, and its Brief keeps the error on the turn that failed, read from the log of
the session that ran it. The lines with this protocol's escapes are the only lines of a started
session's output its facts read, found in the log's bytes without parsing any other
([`statedLines`](ref:hub/src/bridge/runtimes/codex-lines.ts#statedLines)). An escape the terminal's reads cut across two
output lines is read whole: a line whose output ends inside one, its opening begun and no terminator, gives that end
to the next output line, which is read with it first. The reader searches the whole output for a state change.
Only the last 80 bytes of the JSON-encoded output can hold an unfinished escape that fits the carry limit, so
[`cutAt`](ref:hub/src/bridge/runtimes/codex-lines.ts#cutAt) searches just that suffix for the final ESC.
A prompt queued behind a
request that fails for good joins its turn, which carries on and answers it, so nothing failed and Codex writes none.

**Its asks.** Codex can settle a `PermissionRequest` automatically, with no dialog: its automatic review
(`--approve-for-me`, and since 0.180.0 the default reviewer of an eligible workspace-write session) settles the check itself. Checks are pending in the order their hooks came, as parallel calls
can raise several, until each one's dialog shows, its call's `PostToolUse` answers it, or the turn ends. Only
`state=blocked:app=codex:kind=permission` makes the oldest pending check a permission the user must answer; a
question's blocked state (`kind=question`) is its call's own ask, and another dialog closing leaves the pending checks
as they are. Known limit: a check the automatic review refuses raises no hook at all (no `PostToolUse`), and the turn
goes on, so it stays pending until the turn ends. A permission dialog later in that turn would be labelled with the
refused command. None was seen on 0.178.0: automatic review settled every later check in its turn, and a switch to
asking by `/permissions`, which opens mid-turn, applies from the next turn. Answering a dialog by keys reads what it
asks about ([`otherPermission`](ref:hub/src/bridge/asks.ts#otherPermission)), from the dialog's first title row (a
command can draw another), and presses only for a command ask whose command the dialog draws whole, blank lines
included. A command Codex cuts short (`[… N lines] ⌃a view all`, N not the lines left out) is refused `not_shown`:
the lines it hides could tell a refused command from its retry. An edits dialog (`apply_patch` writing outside the
folder: "Would you like to make the following edits?") draws a `Destination:` row per file the patch names, in its
order: each file it adds, updates or deletes, and an update's `Move to:` after its own (seen on 0.179.0). A path too
long for its row wraps onto the rows below, from the row under the label when the label's row can't hold it, at a
space, which it drops, or inside a word; it is compared reading each row's end either way. A list too tall for the
screen ends with the same `[… N lines]` marker. A relative path (`probe/x.txt`,
`../lab/x.txt`) is drawn resolved against the worker's folder as Codex sees it, its realpath (`/private/tmp/…` on
macOS), `.` and `..` read off the text (seen on 0.179.0, in a read-only sandbox, which asks before every edit). The ask
carries the files its patch names (`files`, [`patchFiles`](ref:hub/src/bridge/runtimes/codex.ts#patchFiles)), and the
board resolves the relative ones the same way ([`withFilesIn`](ref:hub/src/bridge/asks.ts#withFilesIn)) against the
folder Codex's hook names as `cwd`, its realpath, which the call in flight keeps (`CallInFlight.folder`): no answer
reads the disk. The verb presses only when the dialog draws them all, in order, each exactly; a list cut short is
refused `not_shown`, and another list `mismatch`. A dialog names only files, so a stale check asking to edit the
same files otherwise would read alike: while any other permission check is pending, an edits dialog is refused
`mismatch` ([`pendingBeside`](ref:hub/src/bridge/asks.ts#pendingBeside)). Codex runs a turn's calls one at a time,
raising the next check only once the last call ends (two parallel patches seen on 0.179.0), so in the default mode
none is pending beside a dialog. Anything else is refused `mismatch`, naming what the dialog shows: another command,
a command row it can't read, or an ask about something other than a command or edits.
The hook names no call and adds to the call's input a `description` and, since 0.179.0, the `sandbox_permissions` it
asks for (`require_escalated`), both dropped before it is matched with its call:
the ask is keyed by the call's tool and input, tied to the call in flight with them (any of Codex's calls may ask, its
sandbox deciding as it runs); a denial ends the turn. A question is the
question tool's own call (`request_user_input`), its dialog up while the call runs. Codex shows one dialog at a time
and writes `state=blocked` once it shows, after the hook that asks, and another state only once it closes: that
other state answers the oldest ask that shows a dialog (`ask.closed`) as the user answers it, not as the allowed call
ends, which can take minutes or never be reported. The call's `PostToolUse` answers it too, for a close never written.
A queued question draws no dialog, so no state ends its ask. Both are answered by keys
([`codexAsks`](ref:hub/src/bridge/runtimes/codex-asks.ts#codexAsks), [[ask-by-keys]]): a permission's "Yes, proceed"
or its "No", never its "don't ask again", which writes a rule into the user's own Codex config and stays the
terminal's; a denial takes no reason. A question's own answer is its notes on the "None of the above" Codex adds to
every question; several questions are answered one after another, the last sending them all with no review.

**Its queued questions.** Codex's other question tool, `request_user_input_async`, is the only one it lists to the
model up front (seen on 0.177.4): its call returns at once, its questions wait in a line under the composer while the
worker goes on, and Codex drops those left as the turn ends. The brief sends workers to the one that waits, or to end
their turn with the question. One queued all the same is an ask: the worker waits on the user (`needs_input`) while
its loop works beneath. Codex answers each question on its own, so each is read as a call of its own,
`<call>-<index>`, and its ask is `queued` ([`Ask`](ref:hub/src/bridge/status.ts#Ask)): it outlives its call's result,
until the prompt Codex submits as the reply names it, which is read as the answer and not as a prompt, or until the
turn ends. An ask that stops the loop (a permission) comes before it. Answering opens the line by a key
([`readCodexDialog`](ref:hub/src/bridge/runtimes/codex-asks.ts#readCodexDialog)). Known limits: a question skipped in
the terminal raises no hook, so it reads as asked until the turn ends; one with no suggested answers, or scrolled, is
answered in the terminal.

**What it can't offer** ([`DECLARED`](ref:hub/src/bridge/board.ts#DECLARED)): no `watching` status; no rate limits; no SendMessage between sessions (`tower m` mail reaches it all the same); no callsign in its TUI; no slash commands in the log (a worker starts on a skill by a sentence naming it); a model list that may
miss the user's own providers (`modelList`); the commentary between tool calls, only the final
answer (`commentary`); who sent a prompt (`promptOrigin`); and subagents, not yet recorded (`subagents`). Codex names its thread itself, in its own store, which the tower doesn't read.
`runtimes.codex.plugins` is refused by the config check ([`codexPlugins`](ref:hub/src/config-check.ts#codexPlugins)):
a Codex plugin loads only once installed into the user's home.

**Its file viewer.** In Codex 0.179 a click on a file link in the transcript opens a viewer pane beside it that holds
the keyboard (`esc close · … · Tab link`) while the composer stays drawn, empty, and the status reads done: typed
keys and pastes go to the viewer, which drops them. The tower doesn't read the pane; a prompt it types there is
answered `not_taken`, since Codex logs no `UserPromptSubmit` ([[submit-at-prompt]]). Esc closes it.

The recorded fixtures `test/fixtures/codex-*.jsonl`, with [their expectations](ref:hub/test/codex.test.ts), are the
reference for what the bridge expects of it, and the runtime check's
[scenarios](ref:hub/scripts/runtime-check.codex.scenarios.ts) record them again on a new release.
