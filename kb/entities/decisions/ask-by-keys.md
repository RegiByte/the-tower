---
{
  "reviewed": "2026-12-30",
  "type": "decision",
  "name": "A waiting worker is answered by keys its screen confirms",
  "summary": "ask/answer and ask/trust answer a worker's dialog (a permission, questions, a plan, the trust screen) by the keys its user would press, each chosen from its screen read again, and press the key that sends the answer only once the screen shows it picked and the worker still waits on that call; what a runtime draws and which keys it takes are a table beside its normalizer.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-03",
  "refs": [
    "hub/src/bridge/asks.ts",
    "hub/src/bridge/asks.ts#moveOf",
    "hub/src/bridge/asks.ts#trustMove",
    "hub/src/bridge/asks.ts#otherQuestion",
    "hub/src/bridge/asks.ts#otherPermission",
    "hub/src/bridge/asks.ts#pendingBeside",
    "hub/src/bridge/asks.ts#withFilesIn",
    "hub/src/bridge/asks.ts#AskTable",
    "hub/src/bridge/runtimes/claude-asks.ts#claudeAsks",
    "hub/src/bridge/runtimes/claude-asks.ts#readClaudeDialog",
    "hub/src/bridge/runtimes/opencode-asks.ts#opencodeAsks",
    "hub/src/bridge/runtimes/opencode-asks.ts#readOpencodeDialog",
    "hub/src/bridge/runtimes/codex-asks.ts#codexAsks",
    "hub/src/bridge/runtimes/codex-asks.ts#readCodexDialog",
    "hub/scripts/runtime-check.codex.scenarios.ts",
    "hub/src/bridge/normalize.ts#asksOf",
    "hub/src/bridge/status.ts#Ask",
    "hub/src/bridge/asks.ts#boardAskOf",
    "hub/src/bridge/board.ts#firstAskOf",
    "hub/src/bridge/grid.ts",
    "hub/src/bridge/screen.ts#gridOf",
    "hub/src/tower/screens.ts#screens",
    "hub/src/tower/keys.ts#answerAsk",
    "hub/src/tower/keys.ts#trust",
    "hub/src/tower/keys.ts#keyed",
    "hub/src/tower/keys.ts#settled",
    "hub/src/shared/api.ts#VERBS",
    "hub/src/shared/api.ts#ERROR_CODES",
    "hub/test/asks.test.ts",
    "hub/scripts/runtime-check.claude.scenarios.ts#SCENARIOS",
    "hub/scripts/runtime-check.opencode.scenarios.ts",
    "hub/src/bridge/asks.ts#AskCall",
    "hub/src/bridge/turns.ts#toolCallOf",
    "hub/src/bridge/runtimes/claude.ts#claudeAskCall",
    "hub/src/bridge/runtimes/opencode.ts#opencodeAskCall",
    "hub/src/bridge/asks.ts#Writes",
    "hub/src/shared/line-diff.ts#writesHtml",
    "hub/src/shared/answer-form.ts#answerHandlers",
    "hub/src/shared/answer-form.ts#answerKind",
    "hub/src/shared/answer.ts#answerIn",
    "hub/test/answer-form.test.ts",
    "hub/src/views/card.ts#mount",
    "hub/src/views/brief.ts#mount",
    "hub/src/views/terminal.ts#mount",
    "hub/src/shared/view-parts.ts#sayAnswering",
    "hub/src/shared/status-words.ts#asksYou"
  ],
  "links": [
    { "to": "runtime-normalizers", "verb": "refines", "carries": "a runtime's dialogs and keys, registered beside its normalizer as RuntimeReader.asks" },
    { "to": "renderer-api-contract", "verb": "refines", "carries": "ask/answer, ask/trust and the codes not_shown, no_option, not_offered, mismatch, moved" },
    { "to": "submit-at-prompt", "verb": "uses", "carries": "the same guard: checked as the call arrives and again before the key that sends" }
  ]
}
---
**Problem.** A worker blocked on a dialog (a tool's permission, `AskUserQuestion`, `ExitPlanMode`, Claude's trust
screen, opencode's permission and question forms) could be answered only in its terminal. The board said it waited,
and `/conversations/<id>/tool/<call>` what it asked, but a renderer without a terminal (the phone) had nothing to
answer with but blind keys: a dialog answered elsewhere, a moved highlight or a narrow screen turned them into the
wrong answer, and the trust screen's default, "No, exit", quits the worker on a blind Enter.

**Why.** [[renderer-is-disposable]]: answering is a capability every renderer and worker needs, so it is a core verb.
It works for every runtime the tower runs, and is added to by a table, not a mechanism, per runtime. Getting the
answer right matters more than always answering: a refusal leaves the dialog for the terminal.

**How.**
- The board's wait names what it asks: a `needs_input` wait carries `ask` (`permission`, `question`, `plan`) and
  `call`, from the session state's asks ([`Ask`](ref:hub/src/bridge/status.ts#Ask), [[log-reductions]]).
- What it asks reads in one shape for every runtime: the tool-call read's `ask`
  ([`AskCall`](ref:hub/src/bridge/asks.ts#AskCall), from [`toolCallOf`](ref:hub/src/bridge/turns.ts#toolCallOf)), a
  permission's tool and what it touches (its whole input when no field names it: an MCP tool's), and for an edit or a
  write what it puts in the file ([`Writes`](ref:hub/src/bridge/asks.ts#Writes): an edit's old and new text, a write's
  text), a question tool's questions (options, a description only where it says more than its label, `many`, `typed`),
  a plan's markdown; a question or plan whose input holds none has no `ask`, and only the terminal answers it.
- The board's wait carries it too, as `asked` ([`firstAskOf`](ref:hub/src/bridge/board.ts#firstAskOf), API 2.69), so
  a renderer draws and answers an ask without a read: the session state's calls in flight keep the input each was
  called with, and the runtime's reader reads the asked one as the per-call read does. What a permission writes is
  said there by its path and its lines alone ([`boardAskOf`](ref:hub/src/bridge/asks.ts#boardAskOf),
  [`WritesLines`](ref:hub/src/bridge/asks.ts#WritesLines)): the board reaches every client on every change, and a
  write's text is a whole file. Its texts stay on the per-call read, and every renderer draws them alike, as a line
  diff clipped until opened whole ([`writesHtml`](ref:hub/src/shared/line-diff.ts#writesHtml)), the form below
  first. A plan's markdown rides on the board: a wait's change carries it once, as the wait appears (the board's
  `waiting` changes by id), and it is what a plan's answer is decided on.
  Each runtime's reader fills it from its own input fields ([`claudeAskCall`](ref:hub/src/bridge/runtimes/claude.ts#claudeAskCall),
  [`opencodeAskCall`](ref:hub/src/bridge/runtimes/opencode.ts#opencodeAskCall), [[runtime-normalizers]]), so a renderer
  that answers never reads them. It reads the input the call was raised with: Claude's `ExitPlanMode` runs with none.
- `POST /ask/answer {id, call, answer}`: the answer is an intent, never an index: `allow`, `deny` (with a reason where
  the runtime takes one), `pick` (each question's labels and an answer of its own, in the order asked), `approve`
  (`auto` or `manual`), `revise` (feedback). `POST /ask/trust {id}` trusts the folder on the trust screen, its own verb
  rather than a mode of the first. It picks one of the two options Claude is known to offer, by its exact words: "Yes, I
  trust this folder", or, in a linked worktree or a folder inside a repository, "Yes, I trust this folder and its
  repository", which a terminal under 47 columns (on 2.1.346) draws as the short one, so the short one says nothing of
  where the folder is. Any other is refused `no_option`. In a repository both do the same: Claude records trust of the
  repository's root (seen on 2.1.346), which covers its worktrees and its settings, so what asks the user says so.
- One form answers for every renderer, the library's `/lib/answer.js` (API 2.90): a machine
  ([`answerHandlers`](ref:hub/src/shared/answer-form.ts#answerHandlers)) that
  [`answerIn`](ref:hub/src/shared/answer.ts#answerIn) runs in an element. The Brief
  ([`tower/brief`](ref:hub/src/views/brief.ts#mount)) holds it in its composer's place, so every renderer hosting that
  view answers, and the phone draws it in a sheet over its Inbox too. The terminal
  ([`tower/terminal`](ref:hub/src/views/terminal.ts#mount)) draws no form: it shows only the runtime's own dialog,
  answered by its keys, since the dialog already asks there what a form would ask again over it. The shared form draws its title in sentence case. A permission that writes a file is allowed only
  once its texts are read and drawn. Each ask has a form of its own, by its wait and call: what was typed to one never
  stays for the next, an answer goes once, and no press on the form counts within 700 ms of an ask coming to it, whatever stood there before
  ([tests](ref:hub/test/answer-form.test.ts)). Several questions are a tab each; a pick may turn to the next one and never sends. A wait
  [`answerKind`](ref:hub/src/shared/answer-form.ts#answerKind) answers `undefined` for (the sign-in, an ask with no call)
  is the terminal's alone, and the Brief says so. The renderer names the terminal as its viewer would (`terminal`).
- What is asked is shown once on a screen. The worker view ([`tower/card`](ref:hub/src/views/card.ts#mount)) has an ask
  bar only to send a viewer where it is answered: it hides while a view shown says it answers
  ([`sayAnswering`](ref:hub/src/shared/view-parts.ts#sayAnswering)), as the Brief and the terminal do. A hidden terminal
  keeps its size ([`tower/terminal`](ref:hub/src/views/terminal.ts#mount)), so the bar coming and going never shortens
  the screen a dialog is read from.
- The card says what it asks for in kind and number (`Card.asks`), so a worker's line reads "3 questions"
  ([`asksYou`](ref:hub/src/shared/status-words.ts#asksYou)) and never the question tool's name.
- A session's dialog is answered by one verb at a time, `ask/answer` and `ask/trust` alike: two answerers (a phone
  and the page) would each read a screen the other's keys are moving.
- [`answerAsk`](ref:hub/src/tower/keys.ts#answerAsk) refuses `moved` unless the worker's first ask is on `call`,
  and when that ask names no call (Claude's calls alike, one tool and one input, in flight at once; a form no tool raised;
  a PreToolUse hook of the user's that rewrites the input, so the request's no longer matches the call's),
  then runs [`keyed`](ref:hub/src/tower/keys.ts#keyed): read the screen as a grid with a style per cell
  (`core:screens`, [`gridOf`](ref:hub/src/bridge/screen.ts#gridOf)), have the runtime's table read the dialog, and
  let the pure [`moveOf`](ref:hub/src/bridge/asks.ts#moveOf) choose one key or refuse. After each key the screen must
  change and then hold still for 120 ms ([`settled`](ref:hub/src/tower/keys.ts#settled): a runtime draws a dialog
  in several writes, and the comparison includes styles, since opencode moves its highlight by colour only). The key
  that sends (`final`) goes only once the highlight is on the answer, the typed text reads back, a review screen reads
  every answer, and the worker still waits on `call`.
- A refusal undoes the keys that changed the screen, last first. Each move says what undoes it, since only the
  planner knows what a key does (a runtime's Enter may toggle or confirm): an arrow by the other, a toggle by
  toggling again, typing by an erase per character, an erase by typing back what it erased. Never Esc, which answers
  (Claude denies, opencode rejects). A key that picks a question's answer and moves on can't be undone without
  answering, so a refusal after it leaves the earlier questions picked and nothing sent.
  Where a runtime edits a question's own answer only while open (opencode: typing or Enter opens it, checked), its
  table names the keys that close it (`DialogKeys.close`) and the reader says when it is open: typing into it closed
  is undone by erasing and closing it, a toggle that opened it by closing it, one that unchecked it by opening it and
  keeping it, and a toggle on it open is refused before it is sent. After undoing, the verb reads the dialog again and
  compares it with the dialog as it found it (or as the last key nothing undoes left it): a refusal that could not put
  it back says so. An own answer already holding text can't be erased in opencode while closed, so the verb refuses
  it `mismatch` with nothing changed. Where only a key opens it (`DialogKeys.open`, Codex's Tab, which also closes it
  emptied), opening it is undone by closing it. Where it is the question's notes, sent with whichever option is picked
  (`DialogOption.notes`, Codex's), notes a label would carry are emptied first, undone by opening them and typing them
  back.
- Several questions without a review (Codex's: `tabs.unreviewed`, Enter on the last sends them all) are answered one
  after another; each is checked before the key that moves on, and only the last one's key is `final`.
- A queued question (Codex's, [[codex]]) is drawn as a line until a key opens it (`Dialog.closed`, `DialogKeys.show`),
  undone by the key that puts it back. Codex shows the next one before it says the last was answered, so its dialog says
  which question it shows, and [`otherQuestion`](ref:hub/src/bridge/asks.ts#otherQuestion) refuses one that isn't the
  one answered. A permission's dialog whose runtime says what it asks about (Codex's, `Dialog.about`: the command it
  draws, the files its edits name, or what else it shows) is compared the same way, failing closed:
  [`otherPermission`](ref:hub/src/bridge/asks.ts#otherPermission) presses only for an ask about the command it draws,
  or for edits whose files (`PermissionAsk.files`, API 2.100) are every one it draws, in order, each exactly as
  written once a relative one is resolved as the runtime draws it
  ([`withFilesIn`](ref:hub/src/bridge/asks.ts#withFilesIn), on the board, against the folder the runtime's own hook
  names): unlike a label, a path that differs by a space is another file, but where the dialog wraps a path, the space
  it may have dropped at the row's end can't be told from none. It refuses `mismatch` before any key
  otherwise, naming what the dialog shows, and `not_shown` for a command or a list of files the dialog cuts short. A
  dialog that names only files reads alike for any check asking to edit them, so an edits dialog is refused `mismatch`
  while another permission check is pending ([`pendingBeside`](ref:hub/src/bridge/asks.ts#pendingBeside)): a stale
  one may be what the board names while the dialog shows the other.
- The table reads the dialog given what the call asks (`Wait.asked`), since a screen alone may not say where an
  option's label ends: Claude draws a label and its description in one grey once its terminal is unfocused
  ([[claude-code]]). [`readClaudeDialog`](ref:hub/src/bridge/runtimes/claude-asks.ts#readClaudeDialog) takes an option
  as the one asked at its number only when its rows are that label, ending where a row ends, then that description and
  nothing else. A question with an option drawn otherwise, whose input doesn't read, or whose tabs don't count its
  questions, is refused `not_shown`: nothing then says which option is which.
- What a screen draws is compared with what was asked, typed or picked without spacing, control characters or
  `\uFFFD` ([`squeezed`](ref:hub/src/bridge/asks.ts#squeezed)): a row ends inside a word where there is no space to
  end it at, and Claude draws a line break as `�`. Labels are told apart by their number, so nothing is lost by it.
- A question taking several answers is refused `not_shown` where a short screen cuts its options: one out of sight may
  be checked.
- Codes: `moved` (it no longer waits on that call), `not_shown` (the screen doesn't draw the dialog in full: widen
  the terminal), `no_option` (no option the answer names; the message lists those offered), `not_offered` (an answer
  this runtime can't give by keys, an opencode reason), `mismatch` (the screen doesn't come to show the answer, or its permission dialog isn't about the command the ask
  names, API 2.99, or the files its edits name, API 2.100).
- Each runtime's [`AskTable`](ref:hub/src/bridge/asks.ts#AskTable) sits beside its normalizer and is reached by
  [`asksOf`](ref:hub/src/bridge/normalize.ts#asksOf): how its screen reads as a dialog, its keys, the labels an
  intent picks, and whether a denial takes a reason. What each runtime draws is in [[claude-code]], [[opencode]] and
  [[codex]]. An option that widens what a runtime allows for good (Codex's "don't ask again", which writes a rule
  into the user's own config) is named by no answer, so it stays the terminal's.
- Typed text (a reason, feedback, an own answer) is one line with no control characters, checked by the verb's
  input schema: a newline would be Enter, sending the answer before it is read back, and Esc would answer.
- Digits are never sent: Claude's digit picks and confirms in one key, with no check between.
- A worker's keys into a dialog are named in its log before the first, as any keys are ([[worker-prompts]]).
- [Tests](ref:hub/test/asks.test.ts) replay each recorded dialog and check every key against the screen just before
  it. The runtime-check scenarios `ask-permission`, `ask-questions`, `ask-questions-unfocused`, `ask-questions-breaks`, `ask-plan`,
  `ask-parallel`, `trust-dialog` and `trust-worktree` (Claude) and
  `ask-permission`, `ask-questions`, `ask-undo` (opencode) and `ask-permission`, `ask-questions`, `queued` (Codex) call the verbs on
  each new release, refusals included, so a release that moves a dialog fails its check ([[new-claude-release]],
  [[new-opencode-release]], [[new-codex-release]]).

**Alternatives considered.**
- *The form opened from the worker view's ask bar, over any tab*: drawn first. Beside the terminal's own dialog, or under
  a bar saying the same, it asked one thing twice, and laid in the page's flow it shortened the terminal. The user chose
  one place per screen: the Brief, or the terminal.
- *The form laid over the top of the terminal while its worker waits*: built, then removed. It asked the same thing as
  the dialog drawn under it, over the screen the viewer was already answering in, and a preference to keep it would be
  a flag nobody turns on. The terminal answers by its own keys; the Brief, the worker card and the phone hold the form.
- *Claude's `PermissionRequest` hook decides*: the mod would hold the request open and answer it with the verb's
  decision. It reaches into the mod's internals, covers one runtime, and the user rejected it as too specific.
- *Answer opencode through its server's reply route* (`permission.replied`, `form.replied`), which could carry a
  reject reason: a second mechanism beside keys, for one answer keys can't give. Kept as the draft `balmy-lantern`,
  to build if users ask for reasons from the phone.
- *Claude's colours tell a label from its description*: they do only while its terminal is focused. Sending it a
  focus-in first would tell Claude that a terminal nobody looks at is looked at.
- *An option's index, the label as a check*: an index means nothing once options change with the user's settings,
  and a renderer reads labels from the call's input anyway.
- *"Always allow" from outside the terminal*: its scope differs per runtime and tool, and the asker would have to show
  it. Left to the terminal.
- *Blind keys from a table, unchecked*: what the verb exists to prevent.

**Impact.** A renderer answers a wait from the board (`Wait.ask`, `Wait.call`, and since API 2.69 `Wait.asked`, what
it asks), reading the call at `/conversations/<id>/tool/<call>` (API 2.63) only for what an edit or a write puts in
its file. No host change. A worker answered this way sees the same dialog its
terminal shows move as the keys arrive.
