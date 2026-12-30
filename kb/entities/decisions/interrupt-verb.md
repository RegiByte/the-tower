---
{
  "reviewed": "2026-12-30",
  "type": "decision",
  "name": "A turn is interrupted by its runtime's keys, answered once the log shows it ended",
  "summary": "interrupt presses the runtime's interrupt keys, declared per runtime in its reader table (Esc on Claude and Codex, Esc twice on opencode), only while the worker works with nothing asked, a worker's interrupt named first as tower.keys; it answers once the fold reads the main loop back at its prompt, else not_taken, and refuses not_working where no turn runs or a dialog would take the keys. tower interrupt is its CLI word.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-29",
  "refs": [
    "hub/src/tower/prompting.ts#interrupt",
    "hub/src/bridge/events.ts#InterruptKeys",
    "hub/src/bridge/events.ts#RuntimeReader",
    "hub/src/bridge/normalize.ts#interruptOf",
    "hub/src/bridge/runtimes/claude.ts#claudeInterrupt",
    "hub/src/bridge/runtimes/codex.ts#codexInterrupt",
    "hub/src/bridge/runtimes/opencode.ts#opencodeInterrupt",
    "hub/src/bridge/facts.ts#KEYED_BY",
    "hub/src/shared/api.ts#VERBS",
    "hub/src/shared/api.ts#ERROR_CODES",
    "hub/src/cli.ts",
    "hub/src/cli-verbs.ts#CLI_VERBS",
    "hub/test/server.test.ts"
  ],
  "links": [
    { "to": "submit-at-prompt", "verb": "follows", "carries": "an act answered only once the log shows it took, else not_taken" },
    { "to": "worker-prompts", "verb": "uses", "carries": "a worker's interrupt named as tower.keys before the first key" },
    { "to": "runtime-normalizers", "verb": "refines", "carries": "the interrupt keys declared beside the runtime's normalizer, asks and composer" },
    { "to": "renderer-api-contract", "verb": "refines", "carries": "the verb interrupt and the code not_working" }
  ]
}
---
**Problem.** Stopping a worker's turn from outside its terminal meant sending the right raw key for its runtime
through `keys`, with nothing saying it took. Each caller had to know that Claude and Codex stop on one Esc and
opencode on two, and had to read the board to see whether the turn ended. A key sent while a dialog was up answered
the dialog.

**Why.** [[renderer-is-disposable]] and [[agents-have-every-capability]]: stopping a turn is a capability every
renderer and every worker needs, so the core owns which keys do it and when they are safe to press. A reply that
means "the turn ended" holds the same evidence rule as `submit` ([[submit-at-prompt]]): writing keys proves
nothing.

**How.**
- Each runtime's reader declares [`InterruptKeys`](ref:hub/src/bridge/events.ts#InterruptKeys), a field of
  [`RuntimeReader`](ref:hub/src/bridge/events.ts#RuntimeReader) beside its asks and composer, read through
  [`interruptOf`](ref:hub/src/bridge/normalize.ts#interruptOf), which throws for a runtime the bridge has no reader for, as its other fields do. It is a list of presses, each its own write, and the
  pause between them. The values are [Claude's](ref:hub/src/bridge/runtimes/claude.ts#claudeInterrupt) Esc,
  [Codex's](ref:hub/src/bridge/runtimes/codex.ts#codexInterrupt) Esc and
  [opencode's](ref:hub/src/bridge/runtimes/opencode.ts#opencodeInterrupt) two Escs 200 ms apart. opencode's first
  Esc arms the stop ("esc again to interrupt") for 5 s. Each runtime takes the keys only while its composer has the
  keyboard: under a dialog or menu they answer or close it.
- [`interrupt`](ref:hub/src/tower/prompting.ts#interrupt) runs in the session's prompt queue beside the submit verbs,
  so it never lands among a prompt's keys. It refuses `refused` on a session whose log the fold can't read to its
  end (`broken`): its status stays where the fold stopped, so the turn's end would never show. It refuses `not_working` unless the fold reads the worker `working`.
  Asking something (`needs_input`) or held by a screen (`blocked`), the keys would answer it. Idle, done, failed or
  watching, no turn runs. A worker's interrupt (`by`) is named first as `tower.keys`
  ([`KEYED_BY`](ref:hub/src/bridge/facts.ts#KEYED_BY)), so the turn's end isn't read as the user's stop
  (`stoppedBy`, [[worker-prompts]]). After the keys, it waits up to 10 s for the status to leave `working`. Back at
  its prompt, it answers `ok`. Gone anywhere but its prompt (asking something, or its process ended), it answers `moved`. Still working, it answers
  `not_taken`, because something in the terminal holds the keyboard.
- A working worker's card offers `interrupt`, unless its log is broken, ([`cardVerbs`](ref:hub/src/bridge/verbs.ts#cardVerbs)), named Stop its
  turn. The page and Tower 3D draw it in the card's ⋯ menu and the palette, from the board. The phone draws it in its
  worker sheet. Tower 3D also offers it as an act held on I, as it holds kill on X. The Brief's chat box (the bundled `chat` extension, hosted alike on each surface)
  offers it as a quiet text button in the line under the box, apart from Send. Stop sits behind a menu, a hold or that
  line, never as a button beside Send that a stray press reaches. Each surface says
  [`stoppedTurnLine`](ref:hub/src/shared/duty.ts#stoppedTurnLine) once the verb answers.
- `tower interrupt <id|CALLSIGN>` calls it through the tower, naming its caller from `TOWER_SESSION_ID`. The
  handbook teaches workers to use it rather than raw keys.
- Checked live on Claude 2.1.349, Codex 0.180.0 and opencode 2.6.7, each mid-turn: the log shows Claude's
  `turn.complete` aborted, Codex's `Interrupt` hook and opencode's `session.execution.interrupted` with reason
  `user`. One Esc leaves opencode's turn running, and so does a second one 10 s later. Claude stopped before it
  streams anything puts the prompt back in its composer, as its user's Esc does. A
  [server test](ref:hub/test/server.test.ts) holds the refusals.

**Alternatives considered.**
- *A mode flag on `keys` or `submit`*: one verb doing two things doubles what every caller holds in mind
  (`composition-over-optionality`). A verb of its own shares the queue and evidence rule.
- *Ctrl+C*: Claude's Ctrl+C on an empty composer arms its exit, so a user's second Ctrl+C would quit it.
- *Confirm on the screen that opencode armed the stop before the second press*: the two presses within its 5 s
  window are what its source and a live run show, and the log's end of turn already confirms the result.
- *Answer once the keys are written*: it answers ok for keys a menu swallowed, the failure `submit` already learned.

**Impact.** Workers stop another's turn with `tower interrupt` and learn whether it stopped. Renderers call
`interrupt` and branch on `not_working`, `moved` and `not_taken`. A runtime added later
declares its keys in its reader, where a later capability table can read them.
