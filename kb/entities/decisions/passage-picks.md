---
{
  "reviewed": "2026-12-30",
  "type": "decision",
  "name": "Text picked in a shown document is a passage subject, read from the page and acted on over the frame",
  "summary": "A selection in a markdown document drawn by sections, a text file drawn as written (a showing, a kept item, a shelf file), a shown html page that reports it through /frame-picks.js, a message in Messages or a prompt or answer in the Brief, becomes a passage subject once it stops changing: the page reads the frame's selection on each animation frame, since nothing in the frame is heard, and a shared machine (src/shared/picks.ts) says when it settles. The passage carries its words, its sections and its source lines (read from comments sectionsHtml writes before each block), is lit by a CSS highlight, and the page draws what acts on it (passage.acts) in a popover opened at it, the tower page as a toolbar whose view opens on a press. The bundled quote extension's composer adds a note on it, and its notes view in document.foot sends a document's notes as one message in its discussion; on a prompt or answer in the Brief it quotes the passage into the worker's chat box.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-11-05",
  "refs": [
    "hub/src/shared/picks.ts",
    "hub/src/shared/picks.ts#PICK_HANDLERS",
    "hub/src/shared/picks.ts#SETTLE_MS",
    "hub/src/shared/markdown.ts#sectionsHtml",
    "hub/src/shared/source-lines.ts#sourceMark",
    "hub/src/shared/source-lines.ts#SOURCE_MARK",
    "hub/src/shared/source-lines.ts#linesPicked",
    "hub/src/shared/passage.ts#Passage",
    "hub/src/shared/passage.ts#passageSubject",
    "hub/src/lib/board.ts",
    "hub/src/shared/subjects.ts#parentOf",
    "hub/src/shared/view-sections.ts#drawSections",
    "hub/src/shared/view-passages.ts#pickPassages",
    "hub/src/shared/view-passages.ts#TOOLBAR_WRAP_PX",
    "hub/src/shared/view-host.ts#viewHost",
    "hub/src/shared/view-host.ts#passageKey",
    "hub/src/lib-ui/popover.ts",
    "hub/src/lib-ui/toolbar.ts",
    "hub/src/shared/view-passages.ts#offsetIn",
    "hub/src/views/text.ts#mount",
    "hub/src/views/html.ts#mount",
    "hub/src/shared/view-passages.ts#reportedSource",
    "hub/src/shared/view-passages.ts#pageSource",
    "hub/src/shared/markdown.ts#markdownLined",
    "hub/src/shared/markdown.ts#markdownMentionsLined",
    "hub/src/shared/view-passages.ts#sourceLinesIn",
    "hub/extensions/quote/client/notes.ts#aboutMessage",
    "hub/src/tower/frame-picks.js",
    "hub/src/shared/source-lines.ts#textLines",
    "hub/src/shared/extensions.ts#RESERVED",
    "hub/renderers/page/renderer.json",
    "hub/extensions/quote/extension.json",
    "hub/extensions/quote/client/foot.ts#mount",
    "hub/extensions/quote/client/notes.ts#messageOf",
    "hub/extensions/quote/client/composer.ts#mount",
    "hub/examples/extensions/narrate/extension.json",
    "hub/scripts/webkit.ts",
    "hub/src/shared/view-marks.ts#markPassages",
    "hub/src/shared/view-marks.ts#rangesOf",
    "hub/src/shared/view-marks.ts#drawnText",
    "hub/src/shared/view-marks.ts#Found",
    "hub/src/shared/view-marks.ts#documentFoot",
    "hub/src/shared/views.ts#Mark",
    "hub/src/views/brief.ts#mount",
    "hub/extensions/chat/client/input.js#mount",
    "hub/extensions/chat/README.md"
  ],
  "links": [
    { "to": "markdown-safe", "verb": "follows", "carries": "nothing of the renderer's in the frame, nothing heard there" },
    { "to": "agent-show", "verb": "extends", "carries": "a showing's passages" },
    { "to": "machines", "verb": "follows", "carries": "the pick machine (src/shared/picks.ts)" },
    { "to": "ui-model", "verb": "extends", "carries": "the passage viewer subject and the passage.acts region" },
    { "to": "extensions", "verb": "uses", "carries": "the quote extension's composer view" }
  ]
}
---
**Problem.** A user reading a plan or a report a worker showed wants to answer one part of it: "this paragraph is
wrong", "expand this". To do that they had to copy the words, switch to the worker's terminal, paste them and say
which file and where. The section commands in the gutter ([[markdown-safe]]) act on a whole section, not on a
sentence the user picked.

**Decision.**
- *A passage is a viewer subject* ([`passageSubject`](ref:hub/src/shared/passage.ts#passageSubject) in `/lib/board.js`, API 1.170),
  like `lines` picked in a worker's Changes: never on the board, a child of the showing or item the document is
  ([`parentOf`](ref:hub/src/shared/subjects.ts#parentOf)). Its [`Passage`](ref:hub/src/shared/passage.ts#Passage)
  holds the quote as the document draws it (also its `body`, typed `text/plain`, so anything that reads a subject's
  text reads it) and its source lines, nothing more: no heading nor sections, since the quote and the lines place it
  in any file, and nothing that acts on a passage read them. For a showing of a file it also holds the worker's card and the file's real path.
- *Two kinds of document, one capture.* [`pickPassages`](ref:hub/src/shared/view-passages.ts#pickPassages) holds
  everything about picking in a frame where nothing runs: the selection read, the machine, the highlight, the popover and
  its region. A view hands it its frame and says where a range is in its own terms (`Where`). `tower/document` and
  `tower/shelf` (by `drawSections`) say block lines; [`tower/text`](ref:hub/src/views/text.ts#mount),
  which draws plain text, source code and JSON as written, says exact lines: its frame's text is the file's, so the
  characters before each end of the range ([`offsetIn`](ref:hub/src/shared/view-passages.ts#offsetIn)) give the lines
  ([`textLines`](ref:hub/src/shared/source-lines.ts#textLines)), and the quote keeps its indentation.
- *Source lines are data the document carries.* [`sectionsHtml`](ref:hub/src/shared/markdown.ts#sectionsHtml)
  writes a comment `src:<from>-<to>` ([`sourceMark`](ref:hub/src/shared/source-lines.ts#sourceMark)) before each
  top-level block's html, counted from the tokens' `raw`. The view walks the frame's comments against the picked
  range, and [`linesPicked`](ref:hub/src/shared/source-lines.ts#linesPicked) takes the last mark before the start and the
  last one up to the end. A comment changes nothing a reader sees, and a block whose html leaves an element open (a
  `<details>`) still draws as before. The lines are block-level: the quote pins down the words. The marks are the
  core's own: `sectionsHtml` is in the library ([[library]]), and its contract is html that draws the sections, the
  rest unspecified, so the mark's shape can change in any version and `linesPicked` and `SOURCE_MARK` stay internal.
- *The selection is read, not heard.* Nothing in a document frame calls a listener in WebKit ([[markdown-safe]]), so
  there is no `mouseup` or `selectionchange`. On each animation frame while the document is seen, the view reads the
  frame's selection from the page (`allow-same-origin`). It tells the machine a signature of
  the selection's ends, or none while it is collapsed or holds only white space.
- *When a selection is a pick is a shared machine* ([`picks.ts`](ref:hub/src/shared/picks.ts), [[machines]]). A
  selection unchanged for [`SETTLE_MS`](ref:hub/src/shared/picks.ts#SETTLE_MS) is picked. Since there is no
  `mouseup`, that delay is what separates a drag from a finished pick. The pick is held until it is let go: by
  `drop` (what it holds is `done`, Escape, or a press lands outside it on the page), or by the selection collapsing
  (a click in the document). A pick moves no focus: the popover opens without taking it, so the focus and the
  selection stay where the user left them and the passage can be copied (Cmd+C) as it is. Pressing a toolbar button
  leaves the frame's selection as it was; pressing a view's button focuses the view's first field, since the press
  asked for it. A tap presses a toolbar's button as it ends, on the mouse's release: iOS Safari sends no click for a
  tap in the page while the frame shows its selection's handles, only dismissing them, so the first tap would do
  nothing. A held pick that a new selection grows out of (keys extending it, or a press in the frame starting
  another) puts the popover aside until the new one settles, so it moves to the new pick once rather than flickering.
- *Nothing of the renderer's goes in the frame.* The passage is lit by the CSS Custom Highlight API, registered on
  the frame's window from the page (`::highlight(tower-passage)`), so the document's DOM is untouched. The frame's
  `::selection` takes the same color: Chrome paints the selection of a frame that lost the focus (to the popover) in its
  own dark grey over the highlight, which on a dark code block hid the pick. What acts on
  it is the `passage.acts` region (views and commands at `row` scale), drawn in a `<tower-popover>` of the page's own
  document opened at the passage in the top layer (`openAt`, its anchor the first line's start and the passage's
  height, read every frame): over the passage, or under it where the frame (and what scrolls it) has no room above,
  set aside while the passage is out of their sight. On a touch screen the toolbar's room reaches the viewport's top,
  since iOS Safari opens its own menu under a selection and would cover a toolbar there; a view opened from it keeps
  to the frame's room. The tower page declares the region of arity `toolbar`
  ([[tower-elements]]' `<tower-toolbar>`): a button per view and command, each its glyph (a view's or command's
  `words.icon`) or its label, the label its tip, wrapping past `TOOLBAR_WRAP_PX`. The popover carries its side as
  `data-tip-side`, so the tips stand on that side of the buttons too, off the passage. A command runs on its press and the
  toolbar lets the pick go as it starts (narrate's Listen); a view mounts in the toolbar's place (quote's Ask). A view
  there dispatches a bubbling `done` to let the pick go, as the reviews composer does under picked lines.
- *Keyboard access.* The frame names the open popover with `aria-details`. From that frame, plain Tab takes the
  toolbar's one tab stop. The shared document view offers its frame's keys to
  [`passageKey`](ref:hub/src/shared/view-host.ts#passageKey) in `/lib/view.js`, so standalone tabs work too.
  A renderer that receives forwarded script-frame keys calls it after checking the sender and focus.
  The first view's tip and `aria-keyshortcuts` follow the live binding. The [[keymap]] command `note-passage` (⌘⌥M) presses its
  first view button from the frame or the toolbar. It never runs a toolbar command. WebKit hears no keys in
  script-disabled frames, so Tab there follows the native order to the toolbar, where Enter or the shortcut opens
  the view. Opening the command palette moves focus off the passage, so the command is left out of it.
- *Acting on a passage is an extension's.* The bundled `quote` extension's
  [`composer`](ref:hub/extensions/quote/client/composer.ts#mount) adds a note on the passage to the document's notes,
  kept in the viewer's browser (`tower.store`, each note under its own key by the document's home) and sending
  nothing; its [`notes`](ref:hub/extensions/quote/client/foot.ts#mount) view in `document.foot` marks each noted
  passage, gathers the notes in a bar and a composer, and sends them as one message in the document's discussion
  ([[messaging-documents]]), mentioning the workers in its To, the passage folded under a summary and the comment whole
  ([`messageOf`](ref:hub/extensions/quote/client/notes.ts#messageOf)). It once typed a prompt straight into the worker
  that showed the document; a note waits instead, so several reach their reader at once, a document no worker showed
  can be noted, and the author who made it is reached rather than whoever showed it. It is named for what it does,
  and leaves the noun `passage` to the core's subject, which other extensions may act on too; `ask` is a name the core
  keeps ([`RESERVED`](ref:hub/src/shared/extensions.ts#RESERVED)).
- *A page that runs its own scripts reports its selection* ([`reportedSource`](ref:hub/src/shared/view-passages.ts#reportedSource)).
  A shown html page runs at an origin of its own (`allow-scripts`, no `allow-same-origin`), so the page can't read
  its frame. The tower adds [`/frame-picks.js`](ref:hub/src/tower/frame-picks.js) to every html file it serves
  sandboxed, beside `/frame-keys.js`, first after its doctype: a `<meta>` Content-Security-Policy governs only what
  follows it, so a page that allows only inline scripts (as one written to run offline does) still runs them. It hears the page's own `selectionchange`, scroll and resize, and sends
  `{t: 'pick', token, sig, quote, rect, place}`, or `{t: 'pick', token}` for none, `place` being the words of the
  nearest heading at or above the selection's start, which a passage carries so a note names where an html passage
  sits as it names a markdown passage by its section; the
  tower sends `{t: 'unpick'}` to let it go. Since any script in the page can send the same, the words are the page's
  word, and four things bound what it can do. Only [`tower/html`](ref:hub/src/views/html.ts#mount) listens, and only
  for a page with a source (a showing of a file, or a document by its home, as Messages' discussion dialog draws it):
  an address a worker showed is `tower/link`'s, framed from its own server, with no tower
  script in it. It hears only its own frame's window. Only the document the frame holds at its first load: on the
  frame's first `load` the tower sends it a random token (`{t: 'picks', token}`), which every pick must carry, and a second `load`
  (a link followed, a script sending the frame elsewhere, a reload) ends it, failing closed. The token closes the
  window before that `load`, when a document navigated to could already post: it never had the token, and every
  document in a sandboxed frame has the same opaque origin, so its origin can't tell them apart. A page that sends
  the frame elsewhere before its own load ends (`location.replace`, a meta refresh) hands the token to where it sent
  it; that is the page's own choice, as its words are its word. And a new selection
  only while the frame holds the focus, as a pick made by hand does: otherwise a script selecting on a timer would
  open the popover over what the user was doing elsewhere. A new selection heard without the
  focus lets go of the one heard before, so a pick still settling when the user clicks away doesn't open. The pick held is followed as it
  moves or ends wherever the focus is, so the popover keeps up with the page's scroll; it reports where the first line starts and ends too. The passage has no lines,
  and nothing marks it as the page's: the `quote` composer draws the same as for any passage, the words left
  unshown, so a page's script could report other words than those selected and they would go with the prompt unseen.
  The user chose one presentation for every file over showing a page's words, and a field nothing read was dropped with it.
  Since the token comes only once the frame has loaded, the page says its selection again when it arrives: one made
  while it still loaded is heard then.
- *A passage can be marked where it is drawn* ([`markPassages`](ref:hub/src/shared/view-marks.ts#markPassages), API
  2.180). A view that gathers something about passages (the quote extension's notes) publishes each passage on the bus
  under the subject drawn and marks it ([`Mark`](ref:hub/src/shared/views.ts#Mark), `hot` while the user points at
  it). The view drawing the document lights each marked passage with a second highlight, `tower-noted` (the accent's
  12% tint, 18% for `tower-noted-hot`, and an underline in the accent, which keeps it seen where a tint is too faint
  against the page), and draws its mark's label in a layer of the page by the column's left edge at the passage's
  first line, the labels of one line joined ("1–3"), hidden from assistive tech since what marked it says it in its
  own words. It finds the words again in what the frame draws now, the drawn text read once per light
  ([`drawnText`](ref:hub/src/shared/view-marks.ts#drawnText)) and every passage found in it
  ([`rangesOf`](ref:hub/src/shared/view-marks.ts#rangesOf), white space squeezed as a selection's is), lit again at
  most once an animation frame however many marks change in it, so a passage
  follows the file as it is edited, and says back where it found each on the `document` subject's `found`
  ([`Found`](ref:hub/src/shared/view-marks.ts#Found)): how many times, and the first line of each where the view reads
  lines. Of several, the one whose first line is the passage's own is lit. In a page that runs its own scripts
  `/frame-picks.js` does the finding and lighting inside it (`{t: 'marks'}`, answered `{t: 'marked'}` as it scrolls);
  its answer is the page's word and decides only where labels are drawn. The `document.foot` region under each
  document view (markdown, text and html; [`documentFoot`](ref:hub/src/shared/view-marks.ts#documentFoot)) is where
  such a view lives, and `display` of a marked passage scrolls it into sight. Its band is the view's panel; under an
  html page it takes the page's own background, asked of each document the frame loads (`{t: 'ground'}`, answered
  with the first opaque background of the page's body or root), since a page brings colours of its own and a band in
  the tower's read as a strip of something else under a dark page. A page that paints none, or doesn't answer, leaves
  the panel. The quote composer keeps its own surface on the band. A document whose file can't be read
  (deleted or moved) still draws the region under what it says of the read, its subject `gone`
  ([`goneFoot`](ref:hub/src/shared/view-marks.ts#goneFoot)), so notes on a deleted file can still be sent.
- *Picks from the page* ([`pageSource`](ref:hub/src/shared/view-passages.ts#pageSource), API 2.190).
  Text a view draws in the page itself, not in a frame, is picked the same way: `pickPassages` takes any element, and a
  source says what is picked and of which subject (`take` names it, so one element can hold many). `pageSource` reads
  the page's own selection inside the element, and the view says what a range is a pick of. Messages names the message
  whose words hold it all (a `message:<n>` subject, [[comms-view]]). A message's markdown carries the same source
  marks as a document's ([`markdownLined`](ref:hub/src/shared/markdown.ts#markdownLined),
  [`markdownMentionsLined`](ref:hub/src/shared/markdown.ts#markdownMentionsLined)), read by the same walk
  ([`sourceLinesIn`](ref:hub/src/shared/view-passages.ts#sourceLinesIn), served for any view that draws them), so a
  pick's lines are the blocks it spans, never narrowed, as in a document. Matching the picked words against the
  message's lines, whole or within a block, was tried first and credited a pick to another line holding the same words
  where markup split them on the line picked: a wrong line said in a reply is worse than a block's lines. A range across two
  messages is no pick, so no toolbar opens. A range that runs past a message's words without picking more (a
  triple-click on its last paragraph ends in the next element) is in them. The page has one selection, which a field
  takes as it is focused, so while the focus is in the popover the selection is not read and the pick stays held; its
  highlight keeps the words lit. Keys reach the toolbar from the page, outside the popover. The page's selection is heard
  (`selectionchange`, the source's `listen`), so its picks are read each animation frame only while one is made or held,
  and a view open all day, as Messages is, costs nothing while no one picks: a frame where nothing runs hears nothing,
  so a framed document is read every frame it is seen. The `quote` composer on a
  passage of a message replies in its thread instead of keeping a note
  ([`aboutMessage`](ref:hub/extensions/quote/client/notes.ts#aboutMessage): "About" and an inline reference to the
  passage, `[this passage of m<n>, lines a–b](tower:message:<n>#La-b)` ([[typed-references]]), the passage quoted, the
  user's words), answering the message quoted, so its author hears back (on the user's own message, the latest one waiting on them there, else the message quoted),
  and clearing every one waiting on the user there, as Messages' own reply does: a note on a message is a reply, the quote its anchor.
- *Picks in the Brief* ([`tower/brief`](ref:hub/src/views/brief.ts#mount)). The Brief draws its prompts and answers in
  the page, so it picks with `pageSource` too: a range inside one prompt's or answer's words is a passage of its `said`
  subject, which carries the worker's card, and a range across two is no pick. Its markdown carries no source marks,
  so a Brief passage has no lines. The `quote` composer on a passage of `said:<key>` quotes it into the worker's chat
  box rather than keeping a note: it dispatches `chat:quote` on the page's document with the card and the passage under
  `>`, and the box drawn for that worker (the `chat` extension's [`input`](ref:hub/extensions/chat/client/input.js#mount))
  puts it at its caret and answers in the event, as `quote:doc` is answered. The act lives in `quote` because a note answers where the
  passage came from (a document's discussion, a message's thread, a worker's chat box), so the toolbar holds one act
  where a second, offered on every passage by kind alone, would sit dead on documents and messages; the insertion lives
  in `chat` because only the box knows its caret, its draft and its markers.
- `tool:webkit` took a `--drag` ([`webkit.ts`](ref:hub/scripts/webkit.ts)), real AppKit mouse events, to check a
  selection in WebKit, where it matters.

**Alternatives considered.**
- *`allow-scripts` in document frames, with a listener relaying the selection.* A document's raw HTML would run, and
  [[markdown-safe]] keeps it from running.
- *Reading the selection on a page `pointerup`.* A press inside the frame never reaches the page, and keys can extend
  a selection too.
- *Wrapping the passage in a `<mark>`.* That writes into the document, shifts what the next pick reads, and has to
  be undone exactly.
- *Placing the box in the gutter.* The gutter is 168px wide, too narrow for a prompt, and its rows are placed by
  sections.
- *A box placed by hand in the frame's parent* (until 2.49). It opened quote's prompt at once on every selection,
  which stood between the user and copying the passage, and was clipped to the frame's host. The toolbar puts each
  action behind a press, icons first so many extensions' actions still scan, and the SDK's popover follows the
  passage in the top layer; its `openAt` and `<tower-toolbar>` are what the right-click menu stands on next.
- *Quote as a command that opens its composer.* It would put "open a view" inside a command, a contract every view on
  a subject would then need; a region that draws views as buttons keeps it data.
- *A way for a command to say it is done.* A toolbar's command acts once, so the toolbar lets the pick go as it
  starts; no command needed a new member of its context. Narrate's `speak` resolves only once the reading ends.
- *Serving the pick machine as `/picks.js`, and the source marks from `/markdown.js`.* Nothing outside the
  core needs either: the core's views import [`picks.ts`](ref:hub/src/shared/picks.ts) and
  [`source-lines.ts`](ref:hub/src/shared/source-lines.ts) by source, and the subject is published only in the
  library's `/lib/board.js`.
- *Preset prompts (Explain, Rewrite) beside the text box.* The user asked for one prompt of their own.
- *Collecting notes on passages into a review thread.* That fits reviewing a long document in one go, and the
  reviews extension could add a view `on: ["passage"]` for it. A direct prompt came first.

**Consequences.** Every markdown document and text file a view draws reads its frame's selection while seen, at the
cost of one selection read per animation frame. A long selection's text is read once per change. The toolbar covers a little of the document
while a pick is held, the prompt more once Ask is pressed. A shown html page's passage is the page's word, sent as it said it; a page that draws its text on a canvas or takes the selection for itself offers none, and following any link
in it ends its passages until the view draws it again. Tower 3D and The Week draw no `passage.acts`, so a passage
there acts on nothing.
