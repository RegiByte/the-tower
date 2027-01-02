---
{
  "reviewed": "2027-01-02",
  "type": "decision",
  "name": "The brief: a worker's last turns across its lineage, each with Claude's steps, read from the logs when asked, drawn as a stream",
  "summary": "A worker's brief lists the saved conversations of every session it ran as, each with its session and its turns, every one unless the deprecated brief.pairs cuts them to the last that many (a user prompt or another worker's message, what Claude did on the way: its words between tool calls, each tool call in one line, the messages it sent, what it showed the user, and its latest answer, with when each was given); they are derived from the session logs when /conversations/<id> is read, never kept in facts or on the board, and a conversation reads whole, or one tool call in full, on demand. One shared view draws it inline in every renderer as a stream in time order, in Messages' rows: runs of one author under its avatar, tool calls folded to a line that says what failed, words others said to it past ten rendered lines folded (its own never), the earlier sessions as separators folded until opened, what the worker does now at its end, markdown rendered or raw by the viewer's choice.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-10-06",
  "refs": [
    "hub/src/bridge/turns.ts#turnsByConversation",
    "hub/src/bridge/turns.ts#turnsOf",
    "hub/src/bridge/turns.ts#stepsOf",
    "hub/src/bridge/turns.ts#Step",
    "hub/src/bridge/runtimes/claude.ts#lineOf",
    "hub/src/bridge/turns.ts#toolCallOf",
    "hub/src/bridge/turns.ts#wholeConversation",
    "hub/src/bridge/messages.ts#deliveries",
    "hub/src/views/brief-references.ts#briefReferences",
    "hub/extensions/comms/client/posted.ts#attachedHtml",
    "hub/src/shared/brief.ts#toolCallHtml",
    "hub/src/shared/brief.ts#openTools",
    "hub/src/shared/brief.ts#withWhole",
    "hub/src/shared/brief.ts#joinedWholes",
    "hub/src/shared/brief.ts#withWholesRead",
    "hub/src/shared/brief.ts#toolCallSettled",
    "hub/src/shared/brief.ts#saidWhat",
    "hub/src/tower/http-reads.ts#conversation",
    "hub/src/tower/http-reads.ts#toolCall",
    "hub/src/tail.ts#turnEvents",
    "hub/src/bridge/turns.ts#briefOf",
    "hub/src/bridge/turns.ts#Turn",
    "hub/src/bridge/turns.ts#BriefSession",
    "hub/src/bridge/turns.ts#PeerFrom",
    "hub/src/bridge/messages.ts#delivered",
    "hub/src/bridge/messages.ts#receipts",
    "hub/src/bridge/board.ts#LineageSession",
    "hub/src/shared/brief.ts#briefParts",
    "hub/src/shared/brief.ts#briefHtml",
    "hub/src/shared/brief.ts#BriefView",
    "hub/src/shared/brief.ts#shownFrom",
    "hub/src/shared/brief.ts#resumedIdle",
    "hub/src/shared/brief.ts#briefCss",
    "hub/src/shared/brief.ts#openFolds",
    "hub/src/shared/brief.ts#foldedBriefHtml",
    "hub/src/shared/brief.ts#expandedSaid",
    "hub/src/shared/brief.ts#saidText",
    "hub/src/shared/brief.ts#saidOf",
    "hub/src/shared/brief.ts#BRIEF_MARKDOWN_KEY",
    "hub/src/shared/settings.ts#markdownSection",
    "hub/src/shared/markdown.ts#markdownCss",
    "hub/src/shared/markdown.ts#fenceText",
    "hub/src/shared/highlight.ts#fenceLang",
    "hub/src/shared/highlight.ts#highlightCss",
    "hub/extensions/reviews/client/thread.ts#mount",
    "hub/src/shared/model.ts#briefConfig",
    "hub/src/tower/http-reads.ts#conversations",
    "hub/src/directory.ts#threadLines",
    "hub/renderers/page/index.html",
    "hub/renderers/page/page.js",
    "hub/extensions/tower3d/renderer/src/ui.ts#logbookBriefHtml",
    "hub/extensions/tower3d/renderer/src/panels.ts#chooseBriefMarkdown",
    "hub/src/shared/brief-follow.ts#followHandlers",
    "hub/src/shared/brief-follow.ts#watchFollow",
    "hub/src/shared/brief-follow.ts#briefNewHtml",
    "hub/src/shared/brief.ts#saidKeys",
    "hub/src/shared/brief-stream.ts#streamOf",
    "hub/src/shared/brief-stream.ts#conversationEntries",
    "hub/src/shared/brief-stream.ts#stoppedWords",
    "hub/src/shared/brief-stream.ts#promptedOf",
    "hub/src/shared/brief.ts#measureFolds",
    "hub/src/shared/brief.ts#measureNewFolds",
    "hub/src/shared/brief.ts#settleEntries",
    "hub/src/shared/brief.ts#tickSince",
    "hub/src/shared/brief.ts#boardFaces",
    "hub/src/shared/brief.ts#briefMarkdownHtml",
    "hub/test/brief-follow.test.ts",
    "hub/test/turns.test.ts"
  ],
  "links": [
    { "to": "tower-server", "verb": "reads", "carries": "the session logs of a worker's lineage and each conversation's resume chain, on each GET /conversations/<id>, a conversation whole on GET /conversations/<id>/<conversation>, and one call on GET /conversations/<id>/tool/<call>" },
    { "to": "system-root", "verb": "reads", "carries": "config.json's brief.pairs (deprecated), project over top level, every turn while unset" },
    { "to": "markdown-safe", "verb": "uses", "carries": "markdownHtml as said, inline; markdownCss" },
    { "to": "shared-panels", "verb": "extends", "carries": "review note bodies as markdown" },
    { "to": "logbook", "verb": "extends", "carries": "the Logbook draws the same brief" }
  ]
}
---
**Problem.** The brief is where the user reads what a worker did after its terminal is closed. The fold keeps only a
conversation's latest prompt and answer, so what was asked and answered before the last turn, in an earlier session
of the same worker, or by another worker's message, is unreachable without resuming it, though the logs hold every
turn. And a dialogue read latest first, raw, unfoldable and uncopyable reads badly.

**Why.** A session usually runs a long curated prompt, a long working turn and a result, then a short ask and its
reply: the last turns are the useful window. A worker is its lineage of sessions, not one session. Since
[`markdownHtml`](ref:hub/src/shared/markdown.ts#markdownHtml) is safe by construction ([[markdown-safe]]), every
renderer can draw the brief alike, inline.

**Decision.**
- *Turns, from the logs.* `GET /conversations/<id>` ([`conversations`](ref:hub/src/tower/http-reads.ts#conversations))
  serves each conversation with every one of its turns, oldest first. `brief.pairs`
  ([`briefConfig`](ref:hub/src/shared/model.ts#briefConfig)), deprecated since 2.56 and gone at 3.0, cuts each to its
  last that many, with `earlier` when it holds turns before them. A whole conversation costs little: the fold reads
  every turn of a log whatever the count, and a 300-turn brief is drawn again on a new turn in about 40 ms. A turn ([`Turn`](ref:hub/src/bridge/turns.ts#Turn)) is a
  user prompt, a message another worker sent, or a prompt something else gave (`origin`, since 2.179: the tower's
  messaging notice, a background task's end, a prompt the worker scheduled, anything else as a plugin's), with Claude's
  latest main-loop answer before the next prompt. Every prompt opens its own turn: Claude takes the tower's notice with no
  `prompt.submit` of the mod's, so the notice is known by its fixed text, and without a turn of its own the work it
  woke ran on in the turn before, whose answer was then drawn again among the steps that followed; a turn
  with no answer is still being worked on, or ended without one. A runtime that delivers the next prompt inside the
  running execution (opencode: a steered or queued prompt, the tower's notice among them) ends no turn between them, so
  the earlier turn's answer is what its main loop said last before the prompt was delivered, and stays none when it
  said nothing. A turn that failed holds what it failed with (`error`,
  since 2.83), for a runtime whose log says: drawn as a "Turn stopped" line with what it failed with in words (the message an API error's JSON carries, else its first line, [`stoppedWords`](ref:hub/src/shared/brief-stream.ts#stoppedWords)), and on the latest turn a way to ask it to carry on.
  [`turnsByConversation`](ref:hub/src/bridge/turns.ts#turnsByConversation)
  reads them from the log, and [`turnsOf`](ref:hub/src/bridge/turns.ts#turnsOf) continues a resumed conversation into
  its source session's log only while the count falls short. Every read of a brief, a conversation or a tool call
  parses only what they fold from ([`turnEvents`](ref:hub/src/tail.ts#turnEvents)), the log's hook lines and the output
  lines that carry Codex terminal states ([[codex]]): the rest of the output, most of a log's bytes, is skipped unparsed, so a read stays cheap on a long session.
  [`wholeConversation`](ref:hub/src/bridge/turns.ts#wholeConversation) gives every turn of one conversation, at
  `GET /conversations/<id>/<conversation>` ([`conversation`](ref:hub/src/tower/http-reads.ts#conversation)). `tower agent`
  prints the brief, and where a conversation's `earlier` is set, the exact `tower agent <session> <conversation>` that
  prints every turn, oldest first (by session, which a later holder of the callsign never takes over): a reviewer takes a worker's goal from it, and the goal is often before the last
  turns. An earlier session's conversations each get that command, since it shows none of their turns. The prompt
  opening a hired worker's first conversation is named as its hirer's: `promptBy` covers only a latest prompt.
- *Steps, since 1.133.* A turn carries `steps` ([`Step`](ref:hub/src/bridge/turns.ts#Step)), what Claude did between
  its prompt and its answer, read from the log by [`stepsOf`](ref:hub/src/bridge/turns.ts#stepsOf): its words between
  tool calls (`turn.step`'s `answer`), each main-loop tool call in one line
  ([`lineOf`](ref:hub/src/bridge/runtimes/claude.ts#lineOf): its telling field, a path relative to the session's folder)
  with how it ended (`tower.tool.result`, `tower.tool.abandoned`, or abandoned when its turn ended aborted with it still
  running, for a runtime whose interrupt names no call) and how long it ran (the mod's `tower.tool.ran`, an older log's
  `PostToolUse`), and each message
  it sent another worker (`session.send`, its recipient named through
  [`deliveries`](ref:hub/src/bridge/messages.ts#deliveries); its `SendMessage` call is not drawn again). Since 2.68, each
  file or address it showed the user (`tower.show`, [[agent-show]]) is a `shown` step, after the calls of the message
  that ran `tower show`: Claude logs a message's words just after its calls and the showing comes while its call runs,
  so it goes after the calls logged so far, past the words when they came first (with calls in parallel, after the
  last of them, not the one that showed): a showing is part of the
  conversation, read where it happened, and every showing the worker made is one, a target shown twice appearing twice;
  one another party placed beside it (`placedBy`, `tower show-beside`) is no step of its turns, since it is not the
  worker's work ([`stepsOf`](ref:hub/src/bridge/turns.ts#stepsOf)). A step's calls
  are logged before its words, since they run while Claude streams: the fold puts the words first. A call that waits on
  another of its message to end is logged after its step, so it joins the next step's calls; but a step that stopped
  for anything but tool use (`turn.step`'s `stopReason`, the answer's step among them) asked for none, so what is still
  pending goes before its words. A `SendMessage` after a slow `Bash` in one message would otherwise put the message
  after the answer's words, which were then drawn as a step and again as the answer. The answer is not a step: its last words, or in a turn answered before it ended the words it was answered by, even with calls after them. A subagent's events stay out, its steps counted on the `Agent` call that started it (`agent.spawn`). A call
  reads in full on demand at `GET /conversations/<id>/tool/<call>` ([`toolCallOf`](ref:hub/src/bridge/turns.ts#toolCallOf),
  [`toolCall`](ref:hub/src/tower/http-reads.ts#toolCall)): its input as logged, its permission check, how it ended, its
  error. The tool's output is not in the log (the host leaves it out), so it is not served. A question dialog
  (`AskUserQuestion`) is the exception that carries its answer in the input: Claude logs `answers` (question to label
  chosen) and `annotations` only in the input the call ran with (`tower.tool.ran`'s `input`, an older log's
  `PostToolUse` `tool_input`), so its line reads each question, led by its header, with the
  answer and the user's note on one line and never clipped, `unanswered` while none is logged, a call whose `questions`
  is no array taking the generic line, and the full read prefers the input the call ran with once it
  arrived: `tower.tool.ran` carries one only when Claude changed the call's (its defaults filled in, a dialog's
  answers added). `tower agent` prints a turn's dialog lines between its prompt and its answer, so a reviewer sees decisions
  made in a dialog.
- *Workers' messages are turns.* A prompt of peer origin whose text is a delivery from another Claude session
  ([`delivered`](ref:hub/src/bridge/messages.ts#delivered)) opens a turn carrying `from`
  ([`PeerFrom`](ref:hub/src/bridge/turns.ts#PeerFrom)): the sender's callsign, and its session when
  [`receipts`](ref:hub/src/bridge/messages.ts#receipts) finds it. Peer turns count toward `brief.pairs` like any other
  (a predictable count). Task notifications, idle notices
  and subagent hand-backs open no turn. A conversation's `prompt`, on the board and cards, stays the user's.
- *The worker's lineage.* [`briefOf`](ref:hub/src/bridge/turns.ts#briefOf) walks the worker's
  [`lineage`](ref:hub/src/bridge/chains.ts#lineage) up to the session asked for, each conversation carrying its
  `session` ([`BriefSession`](ref:hub/src/bridge/turns.ts#BriefSession)). Every lineage session holds a saved
  conversation (the one the next resumed), so "session 2 of 3" is counted from the brief alone. `card.lineage`
  ([`LineageSession`](ref:hub/src/bridge/board.ts#LineageSession)) lists the sessions a worker ran as, and
  [`shownFrom`](ref:hub/src/shared/brief.ts#shownFrom) marks a showing with the session it came from.
- *Messages in the stream* (since 2.177, [`brief-messages.ts`](ref:hub/src/shared/brief-messages.ts)). A renderer
  that reads the worker's messaging activity (`messaging/activity?worker=`, its latest 500, read again as messaging
  facts arrive) hands it to the view, which draws each message the worker sent or received among its turns by time:
  a row by its author, headed with whom it went to or where ("to @X · thread m412", "in #channel"), its labels in
  words, a ✓ once cleared (the clear time, `clearedAt`, in its tip), its reactions grouped by emoji with their count,
  and, while a received one still waits on the worker, "not answered" with its age. The `tower m` call that sent a
  message is absorbed: [`joinSent`](ref:hub/src/shared/brief-messages.ts#joinSent) matches each sent message to a
  call of the session that wrote it (`by`) that ran when it was written, from its start to when its end was logged
  (a tool step's `endedAt`, since a call's `ms` leaves out a wait on a permission prompt; with none, until the
  session's next call). It matches one to one, in message order: a call whose line runs `tower` first, then the one
  whose command holds the message's addressees, the message it answers or its first words, then one no earlier
  message took, so sends running side by side each get their own call.
  [`absorbed`](ref:hub/src/shared/brief-messages.ts#absorbed) leaves out a call that ended well, whose command its step words whole (a
  step is `clipped` when its command runs past its first line or the line's length, so what the stream can't read stays a
  call), and whose every piece (split on `;` and `&&` outside quotes) is a `tower m` word, a send among them having
  written a message drawn; the fate under each
  message says what `pending`, `react`, `ack` and `label` did. A send that wrote nothing was refused and stays a call,
  and so does any command that also does other work. Under Everything, a received message the worker only acknowledged
  (cleared it with a reaction, an ack or a label, and wrote nothing in its thread after it) folds to one line: its
  author, its first line, its reactions or ✓, its time; a press opens it in place. Most of what a busy coordinator
  receives is only acknowledged, so this is what shortens its stream; folding three or more messages in a row with one
  other rarely applies, since a coordinator's partners
  interleave. What the worker sent, answered or still has stays whole: those are its decisions and its open ends. The
  bar chooses Everything or Messages
  ([`messagesOnly`](ref:hub/src/shared/brief-stream.ts#messagesOnly): prompts and messages only, none folded), under
  Messages its participants, most messages first, four shown and the rest counted, each pressed to draw only the
  messages with it ([`participantsOf`](ref:hub/src/shared/brief-stream.ts#participantsOf)), and "● N not answered",
  pressed to go to the next ([`briefTalk`](ref:hub/src/shared/brief.ts#briefTalk)). Nothing is stored: the join is
  made each time the brief is drawn.
- *One view, in shared code* ([`brief.ts`](ref:hub/src/shared/brief.ts), over the pure
  [`brief-stream.ts`](ref:hub/src/shared/brief-stream.ts)): [`streamOf`](ref:hub/src/shared/brief-stream.ts#streamOf)
  turns the brief into plain entries in time order, and the view draws them as one stream in the rows Messages draws,
  so a worker is followed as a channel is read. Each conversation opens on a separator (its day; its place when its
  session holds several; "Session 2 · resumed …" when the worker ran as more than one), which holds what extensions add
  to the conversation. In it ([`conversationEntries`](ref:hub/src/shared/brief-stream.ts#conversationEntries)), what
  one author said or did in a row is one run under one avatar, as Messages groups a home: the user's prompts, another
  worker's message, a hirer's launch prompt (marked "hire brief"), and the worker's words, calls, showings and answer;
  a run ends where the author or the day changes or five minutes pass, or where a turn begins, and a message the worker
  sent is a run of its own, headed with whom it went to. A turn the tower's notice opened draws no prompt: what woke the
  worker is already in the stream as the message itself, and the worker's new run under its avatar marks the turn. A turn
  a background task's end, a schedule or a plugin began opens on a quiet line (its icon, "Background task ended" or
  "… failed" with the command's description and exit code, "Scheduled prompt" or "Prompted by a plugin" with its first
  line, its time), which nothing else in the stream says; a press shows its whole text in place under "<what> · <time>",
  a `data-expand` button as words folded to their start have. Either kind of turn still at work with nothing drawn yet
  opens the worker's run head at its start, so the call it runs first sits under its own turn. Every author is on the left, its avatar its runtime's mark and its lamp
  ([`boardFaces`](ref:hub/src/shared/brief.ts#boardFaces)), so the runtime is said once by the face and needs no chip.
  The worker's tool calls in a row fold to one line, "4 tool calls · Read, Bash" (an MCP tool by its own name, cut
  past 24 characters, the whole names in the tip), always followed by what went wrong
  in them ("· 1 failed · 1 denied", a lamp and a word each), so a fold never hides a failure the worker's next words
  contradict; opened, each call is a line with its lamp, tool and line, a `<details>` the renderer reads once and draws
  with [`toolCallHtml`](ref:hub/src/shared/brief.ts#toolCallHtml), kept once it ended
  ([`toolCallSettled`](ref:hub/src/shared/brief.ts#toolCallSettled): one still running is read again after each draw
  while it is open). What it showed in a row is one box, a line each, which a tap opens where the renderer opens a
  showing (`opens`, from `kit.displays` in the shared view; the card's latest showing of that target, `shownSubject`),
  its name alone where it opens none. While the worker works on its latest prompt, the stream ends on what it does
  now, under its latest words: the running call in bold in the runtime's own description of it,
  then its tool and its command in mono (a step's `arg`), or, with no description, its tool leading and its argument
  after it, as every call line reads, and a timer; the two calls before it, the run's older calls folded under "N earlier
  calls · this turn", and between calls "Writing its next step" with the time since its last; a subagent's call says
  its steps so far. Nothing new is logged for it: it is the same turns, read again as events arrive, and the head's
  status word stays the one place that announces. The earlier sessions are separators folded closed, drawn by
  [`foldedBriefHtml`](ref:hub/src/shared/brief.ts#foldedBriefHtml) as the separator alone and their conversations only
  once opened (the renderer draws again on its `toggle`; `briefHtml`, which draws them all, is deprecated until 3.0): a
  long lineage would otherwise hold every earlier turn in the document, and every hidden node is paid for on each draw
  and restyle (a lineage of four sessions and 400 turns drew some 35,000 nodes). A resume never given a prompt says so
  ([`resumedIdle`](ref:hub/src/shared/brief.ts#resumedIdle)). The stream is a `role="feed"` of `article` runs named by
  author and time; avatars are hidden from assistive tech, the name follows them. A row's actions (Copy, and what
  extensions offer on it) show on hover and focus, and behind one ⋯ per row on a touch screen: what is the same for
  every row (the runtime, Export) is said once, in the head. Words others said to the worker (the user's prompts, a
  hirer's brief, another worker's message) past ten rendered lines fold to their start with
  "Show all · N lines", counted as drawn rather than by characters, since a line's length depends on the width:
  after each draw a renderer counts only the words the draw brought or changed
  ([`measureNewFolds`](ref:hub/src/shared/brief.ts#measureNewFolds)), and all of them again when the width changes or
  a picture in them loads ([`measureFolds`](ref:hub/src/shared/brief.ts#measureFolds)), a brief growing taller counting
  none, and all of them again once the web fonts load, since lines counted before were counted in the fallback's
  metrics. Counting lays out the words counted, and a long brief lays out only what is in view: once an entry of the
  stream has been laid out at its real size, the renderer settles it
  ([`settleEntries`](ref:hub/src/shared/brief.ts#settleEntries)), and a settled entry but the latest is
  `content-visibility: auto` at the size the browser remembered for it, so the browser styles and lays out the entries
  in view, and a turn arriving on a 200-turn brief costs what its latest entries cost, where the whole stream laid out
  again cost seconds of the main thread per turn, paid by whatever read layout next. Opening a brief still lays it out
  whole once: an entry skipped before it was ever laid out would come into view at a guessed size, and scrolling up
  would move what is read by the difference. The entries stay in the document, so find in page, selection, copy and
  assistive technology reach every one. Hovering an entry leaves it contained: a row's actions sit inside its entry, and
  WebKit, which Tower.app runs on, was seen leaving an entry's head unpainted on a long-lived Brief while hover flipped
  its containment (the likely cause, not reproduced off the screen it was seen on). Only an entry whose actions are opened on a touch screen, or that holds keyboard focus, is drawn
  whole, so the menu below its row and its focus ring aren't clipped. Attachment previews contribute no lines of prose. The worker's own words (its words between calls, its answers, the messages it sends) never fold, at any
  length: they are why the brief is read, and a fold keyed to them broke under the reader, since a worker's last words
  in a turn are a step while it works and its answer once it ends, under another key, so an expanded summary folded
  again and the page shrank under the reader as the turn ended. A fold the viewer opened stays open across draws
  ([`expandedSaid`](ref:hub/src/shared/brief.ts#expandedSaid)), so what arrives folds nothing the viewer reads. Live
  timers tick in place ([`tickSince`](ref:hub/src/shared/brief.ts#tickSince)) without a draw. "Earlier turns", shown
  on a conversation the config cuts, reads it whole, drawn in place
  ([`withWhole`](ref:hub/src/shared/brief.ts#withWhole)) and joined to each later read's last turns of it
  ([`joinedWholes`](ref:hub/src/shared/brief.ts#joinedWholes)): a turn once past never changes, so its turns before
  those, then those, are the conversation whole as of that read, with no read of its own. Only when a read's last turns
  start past every turn the whole holds, turns having come between, is it read whole again
  ([`withWholesRead`](ref:hub/src/shared/brief.ts#withWholesRead), the one read step both renderers share); one that
  fails to read is let go and said, and the brief is drawn as read. So a worker at work, its
  latest turn moving with each tool call and message, keeps it whole and what the viewer expanded in it open. A
  tool call opened while it runs is drawn as last read until it is read again. A
  brief shown is read again whenever its card's status, when its runtime was last heard from (`heardAt`: every tool call
  starting or ending, every step and message is heard, shown to a 5 s grain that moves once more as its last grain
  ends, [[renderer-api]]), its conversations or their additions move
  ([`briefKey`](ref:hub/src/shared/brief.ts#briefKey)), in the page's Brief and Tower 3D's logbook alike. A message to a subagent is its `SendMessage` call, its
  address no worker's. Copy takes
  the text as written, read from the reply the renderer holds ([`saidText`](ref:hub/src/shared/brief.ts#saidText),
  [`saidWhat`](ref:hub/src/shared/brief.ts#saidWhat) naming it), never from the html. The stream's entries are plain
  data so that messages joined from the messaging log slot in as more items of a run, by their author and time.
- *Following the end* is one machine both renderers run on the shared loop
  ([`followHandlers`](ref:hub/src/shared/brief-follow.ts#followHandlers), [[machines]]): following, the end is kept in
  view through every draw and anything that grows outside one (a tool call opened, an image, the composer's foot), each
  size change of the scroller or what it holds observed ([`watchFollow`](ref:hub/src/shared/brief-follow.ts#watchFollow));
  a scroll toward the top lets go, and while the viewer reads above, the messages drawn since (prompts and every
  message written, by [`saidKeys`](ref:hub/src/shared/brief.ts#saidKeys), never tool calls or showings, so a run
  of reads says nothing and the button's "messages" stay messages) are counted on an "N new ↓" button at the bottom centre ([`briefNewHtml`](ref:hub/src/shared/brief-follow.ts#briefNewHtml)).
  Reaching the end or pressing it follows again. Only a scroll up lets go, since growing content never scrolls up and
  its scroll can arrive before its size is observed. The page's Brief, Tower 3D's desk brief and its reader's logbook
  each run one; the UI SDK's stick-to-end scroll area was tried and works under the morph in Chrome and WebKit, but
  would keep a second "following" the machine copies, behind a new element.
  A renderer passes `adds` to draw what extensions contribute to a conversation (its badges, its actions) on that
  conversation's heading, by its id and (since 2.21) the session it is drawn in, and `acts` (since 1.118) what is offered on a prompt, an answer, or Claude's words or message
  on the way (`said`, side `step.<n>` since 1.133, [[ui-model]]) beside
  its copy, each by the key [`saidOf`](ref:hub/src/shared/brief.ts#saidOf) gives it: the view is pure and draws
  nothing when they are not given. Each part a viewer holds carries an id by the morph's rule
  ([[drawn-or-owned]]), its place under the view model's `scope` (since 2.21: a view's mount, or the container a
  renderer draws it in): a conversation, a run, words and their expand box, an earlier session's fold, a tool call
  or a run of them. A tool call's id is keyed by the session it is drawn in as well as its own key, since a resumed
  conversation's turns are drawn again in the session that resumed it.
- *References.* The [Brief view](ref:hub/src/views/brief-references.ts#briefReferences) resolves rendered words
  where the renderer offers links to Messages. Even without those links, the page and phone use Messages’
  [attachment renderer](ref:hub/extensions/comms/client/posted.ts#attachedHtml) to read attached files through
  their collection and open images in the pan and zoom dialog. Hiding or leaving the Brief closes the dialog.
  The view batches message numbers and document paths across the visible turns, relative
  to the worker’s directory, and reads channel names once when needed. A document opens with its discussion in
  Messages. Worker mentions use the board because a turn has no recorded addressees. They refresh as workers
  arrive or resume, independently of Messages, wherever the renderer can display a card. Raw words and copies stay literal.
- *Rendered or raw* is a viewer's choice in `tower.store`, made in a `<tower-choice>` in the brief's ⋯ menu
  ([`briefMarkdownHtml`](ref:hub/src/shared/brief.ts#briefMarkdownHtml)) or in the settings
  ([`BRIEF_MARKDOWN_KEY`](ref:hub/src/shared/brief.ts#BRIEF_MARKDOWN_KEY),
  [`markdownSection`](ref:hub/src/shared/settings.ts#markdownSection)): view state, not config
  ([[renderer-is-disposable]]). Rendered, it is `markdownHtml` with highlighted fences
  ([`fenceLang`](ref:hub/src/shared/highlight.ts#fenceLang), [`fenceText`](ref:hub/src/shared/markdown.ts#fenceText),
  [`markdownCss`](ref:hub/src/shared/markdown.ts#markdownCss), [`highlightCss`](ref:hub/src/shared/highlight.ts#highlightCss));
  a review message's body is drawn the same way in the review view
  ([`mount`](ref:hub/extensions/reviews/client/thread.ts#mount)).
- *Inline in every renderer.* The tower page draws it in its Brief pane, Tower 3D at its desks with the same Brief and
  in its reader's [Logbook](ref:hub/extensions/tower3d/renderer/src/ui.ts#logbookBriefHtml) ([[logbook]]), and `tower agent` prints the current
  session's conversations in full ([`threadLines`](ref:hub/src/directory.ts#threadLines)) and one line per earlier
  session. A redraw keeps what the viewer opened, read back from what it drew
  ([`openFolds`](ref:hub/src/shared/brief.ts#openFolds), [`expandedSaid`](ref:hub/src/shared/brief.ts#expandedSaid),
  [`openTools`](ref:hub/src/shared/brief.ts#openTools)), kept no longer than the open brief. The page's Brief reads
  again as the worker calls each tool (`heardAt` moves), so steps arrive while it works, within 5 s.

**Alternatives considered.**
- *Fold every turn into `Conversation`.* Full prompt text of every turn of every session would sit in memory and in
  each fold, for something read when a brief opens. The log is the stored fact ([[logs-are-facts]]).
- *Put the turns, or a `worker` view, on the board.* The board is pushed on every change and already carries every
  card ([[board-archive]]); the bridge derives the lineage.
- *Cut by characters or time.* A turn is the unit the user reads; a count is predictable.
- *Keep the brief in a frame and wire copy and folds from the parent.* Needs `allow-same-origin`, and every control
  is wired twice. The guarantee rests on `markdownHtml` and its test.
- *The text to copy in a data attribute.* Every prompt and answer twice in the html; the renderer holds the reply.
- *Steps on the board, or every call's input in the brief.* A call's input runs to a hundred KB (a `Write`'s content);
  a line each is small, the input is read when opened.
- *A chat of bubbles, the user's prompts on the right, Export, copy and the runtime on each.* Drawn until 2.169: a
  busy worker read as a terminal again, the chrome repeated on every bubble said nothing new, and a fold of tool calls
  could hide a failure. Messages' rows read the same whoever wrote them and carry what is the same for every row once.
- *Fold long words by characters.* A row's height depends on the width it is drawn at; lines are counted as drawn.
- *A tool's output, from Claude's transcript.* Couples the tower to Claude's private file format; the input and how it
  ended say what a call did, and nobody asked for more.

**Consequences.** Opening a brief reads one log per session in the worker's lineage and in each conversation's chain,
as `/screen` does. `prompt` and `answer` stay the latest of the whole conversation, which the board and cards use. A
renderer that draws `markdownHtml` or the Reviews panel adds `markdownCss` and wires `data-copy-code`.
