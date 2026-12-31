---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "A prompt from outside the terminal is checked against the composer",
  "summary": "submit/at-prompt types a prompt only while the worker sits at its prompt with nothing in its composer, checked as the call arrives and again before Enter; submit/after-clear clears what the composer holds first; submit, which queues while Claude works, refuses a worker asking something or held by a screen. What the composer may hold is folded from the log as a hint, which the screen confirms or denies before a refusal. All answer only once the runtime logs the prompt taken, else not_taken.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-11-01",
  "refs": [
    "hub/src/bridge/composer.ts",
    "hub/src/bridge/composer.ts#heldAfter",
    "hub/src/bridge/composer.ts#COMPOSER_CLEARED",
    "hub/src/bridge/composer.ts#promptRefusal",
    "hub/src/bridge/composer.ts#isPlain",
    "hub/src/bridge/composer.ts#AT_PROMPT",
    "hub/src/bridge/composer.ts#AT_COMPOSER",
    "hub/src/bridge/facts.ts#factsAfter",
    "hub/src/tower/prompting.ts#submitAtPrompt",
    "hub/src/tower/prompting.ts#submitAfterClear",
    "hub/src/tower/prompting.ts#readiness",
    "hub/src/tower/prompting.ts#composerOnScreen",
    "hub/src/tower/prompting.ts#markCleared",
    "hub/src/tower/prompting.ts#clearHeld",
    "hub/src/tower/prompting.ts#typeAtPrompt",
    "hub/src/bridge/runtimes/claude-composer.ts#readClaudeComposer",
    "hub/src/tower/prompting.ts#submit",
    "hub/src/tower/prompting.ts#composerReady",
    "hub/src/tower/prompting.ts#typeChecked",
    "hub/src/tower/prompting.ts#movedWhileTyped",
    "hub/src/tower/prompting.ts#typePrompt",
    "hub/src/tower/prompting.ts#submitTaken",
    "hub/src/bridge/composer.ts#TYPED_ORIGINS",
    "hub/scripts/sandbox-session.ts#SESSION",
    "hub/test/server.test.ts",
    "hub/src/machine.ts#pressSubmit",
    "hub/src/bridge/verbs.ts#cardVerbs",
    "hub/src/shared/api.ts#VERBS",
    "hub/src/shared/api.ts#ERROR_CODES",
    "hub/test/composer.test.ts",
    "hub/test/fixtures/composer-typed.jsonl",
    "hub/test/fixtures/escaped-prompt.jsonl",
    "hub/scripts/runtime-check.claude.scenarios.ts#SCENARIOS"
  ],
  "links": [
    { "to": "board-verbs", "verb": "refines", "carries": "the card verb prompt, offered while the worker takes one" },
    { "to": "log-reductions", "verb": "uses", "carries": "typed input, prompt.submit and command.run of the composer, an aborted turn.complete" },
    { "to": "worker-prompts", "verb": "uses", "carries": "a worker's prompt named in the target's log before it is typed" },
    { "to": "renderer-api-contract", "verb": "refines", "carries": "submit/at-prompt, submit/after-clear and the codes not_plain, not_at_prompt, composer_holds, composer_unseen, moved, not_taken" },
    { "to": "prompt-images", "verb": "uses", "carries": "clearComposer and tower.composer-cleared, a composer read off the screen" }
  ]
}
---
**Problem.** `submit` types into Claude's composer and presses Enter, checking nothing: it appends to text someone
half typed in the terminal, and while the worker asks a question or waits on one of Claude's screens the text answers
it. A composer drawn outside the terminal (the Brief's `card.composer`) puts that in front of people who never see the
terminal, so a wrong submit is unseen.

**Why.** [[renderer-is-disposable]]: whether a worker takes a prompt is a rule every composer needs, so the core
decides it, on the live fold, at the moment of the call. The text never submitting into a dialog matters more than it
always submitting.

**How.**
- The fold keeps `heldSince`, when the composer may have started holding text, a hint rather than a verdict
  ([`heldAfter`](ref:hub/src/bridge/composer.ts#heldAfter)): typed input while the composer has focus
  ([`AT_COMPOSER`](ref:hub/src/bridge/composer.ts#AT_COMPOSER)), but not a bare Esc, Enter or Shift+Tab; and an Esc before Claude
  streamed anything, a main-loop `turn.complete` aborted with no answer and no step or call in the turn, which puts the
  prompt back in the composer ([recorded](ref:hub/test/fixtures/escaped-prompt.jsonl)). A `prompt.submit` or
  `command.run` from the composer, Ctrl+C typed at it ([recorded](ref:hub/test/fixtures/composer-typed.jsonl)), a
  new conversation, or the tower's `tower.composer-cleared` once it deleted a prompt it couldn't finish
  ([[prompt-images]]), empties it; a compaction keeps it. Keys answering a
  permission dialog or the trust screen are typed while the composer has no focus, and fill nothing.
- At its prompt is [`AT_PROMPT`](ref:hub/src/bridge/composer.ts#AT_PROMPT): idle, done, failed or watching.
  [`promptRefusal`](ref:hub/src/bridge/composer.ts#promptRefusal) says `not_at_prompt` outside it, `composer_holds`
  while `heldSince` is set. The card offers `prompt` and `clear-and-prompt` at its prompt, whatever `heldSince` says
  ([`cardVerbs`](ref:hub/src/bridge/verbs.ts#cardVerbs)): the log alone can't tell text from a key that left none.
- [`readiness`](ref:hub/src/tower/prompting.ts#readiness) decides as the call arrives. Outside `AT_PROMPT` it refuses
  `not_at_prompt`. With `heldSince` unset the composer is empty. With it set, the runtime's composer is read off the
  screen ([`composerOnScreen`](ref:hub/src/tower/prompting.ts#composerOnScreen), Claude's
  [reader](ref:hub/src/bridge/runtimes/claude-composer.ts#readClaudeComposer)): drawn empty, with no pasted file
  being read, the tower logs `tower.composer-cleared` and waits for the fold to read it
  ([`markCleared`](ref:hub/src/tower/prompting.ts#markCleared)), then types; drawn holding text, it is `holds`; not
  drawn, as under a menu, `composer_unseen`; on a runtime whose composer the tower doesn't read, `composer_holds`
  on the log's word.
- [`submitAtPrompt`](ref:hub/src/tower/prompting.ts#submitAtPrompt) refuses `holds` as `composer_holds`, its message
  quoting the end of the text. [`typeAtPrompt`](ref:hub/src/tower/prompting.ts#typeAtPrompt) types the prompt ([`typePrompt`](ref:hub/src/tower/prompting.ts#typePrompt), its images each taken first, [[prompt-images]]), then waits for the fold to
  read every paste back from the log (the fold counts typed input, `typed`). Enter
  ([`pressSubmit`](ref:hub/src/machine.ts#pressSubmit)) is pressed only if the status and its `since` are unchanged and
  nobody else typed, a worker's prompt named in the log just before it ([[worker-prompts]]), so text left unsent
  names nobody; otherwise it answers `moved` ([`movedWhileTyped`](ref:hub/src/tower/prompting.ts#movedWhileTyped))
  and the text waits, visible, in the composer, which then reads `composer_holds`.
- [`submitAfterClear`](ref:hub/src/tower/prompting.ts#submitAfterClear) is the same verb with `holds` cleared first
  ([`clearHeld`](ref:hub/src/tower/prompting.ts#clearHeld)): a Delete and a Backspace for each character of the text
  drawn, a round at a time, until the screen draws the composer empty: Delete takes what stands after the caret (a
  caret moved left), Backspace what stands before it, and lines scrolled out of view come into it as the rest is
  deleted; then `tower.composer-cleared`, since the fold doesn't read either key as emptying it. Both only edit text
  (checked on Claude 2.1.349: no exit hint, a turn carries on). Ctrl+C would not do: on Claude 2.1.349 a Ctrl+C that clears text also arms the exit, so the user's own
  Ctrl+C to stop the turn just sent quits Claude, and one landing as a turn starts interrupts it and keeps the text.
  Nothing is pressed once the worker leaves its prompt (its status or `since` moved), while a pasted file is still
  being read, after a round that left the drawn text as it was, or once the fold counts more typed input than the
  tower's own writes (someone typing), which refuses `composer_holds` with what is left. A round that leaves the drawn
  text no shorter is still progress: in a composer taller than its view, the rows above take the place of those deleted. A composer the screen doesn't draw refuses `composer_unseen` and
  presses nothing, and a card offers `clear-and-prompt` only on a runtime whose composer the tower reads (Claude): on
  Codex and opencode no key is ever typed. The Brief offers it after a `composer_holds` refusal as **Clear it and
  send**.
- [`isPlain`](ref:hub/src/bridge/composer.ts#isPlain) is checked first, on the text the prompt opens with (a prompt
  opening with an attached image opens with no text, so it is plain, [[prompt-images]]): Claude's composer leaves
  plain-prompt mode on a leading `/` (a command, opening a panel that takes keys while no status moves) and `!` (the
  rest runs as a shell command, likewise unseen by the status, and the composer then reads `composer_holds`), even
  after whitespace. The verb refuses them `not_plain`, its message naming the worker's terminal as the place to run
  them. `#`, `@`, `?`, `&` and `\` submit as prompts: typed, `@` opens a file picker, but a paste does not (checked on
  Claude 2.1.316).
- [`submit`](ref:hub/src/tower/prompting.ts#submit) keeps queueing while Claude works, and refuses `not_at_prompt`
  outside `AT_COMPOSER`. `tower submit` goes through the tower, so the CLI gets the same refusal. A prompt while the
  worker works with the composer checked is `submit/follow-up` ([[follow-up-prompts]]), over the same
  [`composerReady`](ref:hub/src/tower/prompting.ts#composerReady) and
  [`typeChecked`](ref:hub/src/tower/prompting.ts#typeChecked), checked again before Enter against where the worker
  still takes a prompt.
- Both press Enter through [`submitTaken`](ref:hub/src/tower/prompting.ts#submitTaken), which answers only once the
  fold records a new prompt from the composer ([`TYPED_ORIGINS`](ref:hub/src/bridge/composer.ts#TYPED_ORIGINS):
  `composer`, or `peer` for a worker's) or a command run from it (`commands`: Claude's `/clear`, `/compact` and
  `/tasks` log `command.run` and no prompt, so `submit` of one would otherwise always answer `not_taken`), and
  `not_taken` when neither comes within 10 s. `peer` is also a Claude
  SendMessage's delivery, so one landing during the wait on a worker whose keyboard is held reads as taken; Codex,
  where the keyboard is held, has no SendMessage. Writing the keys proves nothing:
  Codex 0.179's file viewer, opened by a click on a file link in its transcript, takes the keyboard while the composer
  stays drawn and empty, and drops every paste and Enter. Each runtime logs a taken prompt at once, mid-turn too
  (measured on real logs: Claude's `prompt.submit` within 0.15 s, Codex's `UserPromptSubmit` within 1.5 s, steered
  into a running turn; opencode's `session.inbox.enqueued` within 0.05 s, its delivery waiting for the turn, so
  enqueued is what counts). A notice an app-server or plugin starts a turn with has another origin, so it never passes
  for the prompt. The wait runs inside the session's prompt queue, so each prompt is confirmed on its own. The
  sandbox's fake Claude ([`SESSION`](ref:hub/scripts/sandbox-session.ts#SESSION)) logs each line typed into it up to Enter as
  a prompt, so a submit there is confirmed as on a real worker.
- [Tests](ref:hub/test/composer.test.ts) replay the fixtures, and the claude-check scenarios `composer-typed` and
  `escaped-prompt` call the verb on each Claude release, once to submit and once to be refused; `composer-edited` sends
  at a composer whose key was typed and deleted, and through `submit/after-clear` at text with the caret moved into it,
  cleared with no Ctrl+C written, each prompt checked to be taken exactly as sent (`not_plain` reads the text
  alone, so no scenario watches it; the leading characters were checked by hand on Claude 2.1.316, and a release that
  changes them is read from its changelog). A [server test](ref:hub/test/server.test.ts) drives both verbs at the
  sandbox's fake Claude on a real host, whose composer is drawn as Claude's: a key typed and deleted sends and is
  marked cleared, held text is quoted, clear-and-send deletes it and sends, a busy worker gets no key, and no Ctrl+C
  is ever typed.

**Claude's idle overlays.** Some of Claude's screens take keys while the status reads idle or failed. The session
feedback survey ("How is Claude doing this session?", 1 Bad 2 Fine 3 Good 0 Dismiss) shares the composer: in Claude
2.1.316 it reads a rating only when the composer holds exactly one character, a digit, after a pause or on Enter. A
paste of more than one character is typed into the composer and submitted as a prompt, so only a one-character prompt
that is a rating digit can answer it; nothing refuses that. A rating typed in the terminal is a key at the composer,
so the fold reads the composer as holding text after the survey took the digit and drew it empty again, until the
next prompt submitted there: recorded on a worker whose Brief refused prompts for an hour after a rating, its plugin
notices meanwhile starting turns that, rightly, empty nothing. The screen read before a refusal answers it. The usage-limit menu after a turn the limits stopped is a
list that takes focus; it was not raised on a throwaway system, so it is not matched. If it captures pastes, the
screen fold (`screen.ts`, as `blocked.ts` matches startup screens) is where a `dialog_open` refusal would read it.

**Alternatives considered.**
- *Drop the check from composers outside the terminal*: a prompt typed after half-typed text merges two people's words
  into one, and nobody looking at the Brief sees it.
- *Read the screen in the fold*: the fold is pure over the log and never runs a terminal emulator; the screen is
  read where a prompt is sent, and a composer drawn empty is written back as the fact `tower.composer-cleared`.
- *Teach `heldAfter` the keys that leave nothing*: a deleted key, an arrow at an empty composer and a rating digit
  each look like text in the log, and the next screen that takes keys would be missed again.
- *A `force` flag on `submit/at-prompt`*: one verb that both refuses and clears doubles what every caller must hold
  in mind; `submit/after-clear` is a second verb over the same core.
- *Change `submit`'s meaning to refuse while Claude works*: its queueing is a feature workers use (`tower x reviews send`, a
  hire's brief), so the safe verb is a second one sharing `typePrompt`'s core.
- *Clear the composer first (Ctrl-U)*: it destroys someone's typing and sends keys whose meaning depends on the
  screen.
- *Append, as `submit` does*: it merges two people's words into one prompt.
- *`typedAt < since`, the waits' rule*: a turn a background task starts moves `since` past text still in the
  composer, and keys answering a dialog would read as text.
- *Read Codex's file viewer off the screen and refuse before typing*: it covers the one overlay seen, and the next
  one that holds the keyboard (on any runtime) would lie again. Confirming the prompt in the log covers them all, at
  the cost of a reply that waits for the runtime (0.05 to 1.5 s).
- *A new verb that confirms*: the old one would keep answering ok for keys nobody took; `ok` getting stricter leaves
  every caller reading it right.
- *Leave `watching` out of at its prompt*: it would block a composer for any worker running a monitor; the check
  before Enter covers a task waking it.

**Impact.** A composer outside the terminal calls `submit/at-prompt` and draws the card's `prompt` verb, offered
whenever the worker sits at its prompt. A key that left the composer empty no longer refuses a prompt on Claude, whose
composer the tower reads: the refusal comes only with the text quoted, and `submit/after-clear` (the card's
`clear-and-prompt`) clears it and sends. On a runtime whose composer isn't read, the log's word still
refuses until a prompt is submitted there or Ctrl+C clears it. `submit` and `tower submit` refuse a
worker that asks something or waits on a screen (API 1.134). Their `ok` means the runtime took the prompt, and a
prompt nothing took answers `not_taken` (API 2.130).
