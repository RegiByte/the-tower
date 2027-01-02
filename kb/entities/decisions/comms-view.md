---
{
  "reviewed": "2027-01-02",
  "type": "decision",
  "name": "Messages conversations and discussions",
  "summary": "The Messages client keeps navigation, drafts and pending echoes local while drawing conversations from the shared log.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-20",
  "refs": [
    "hub/src/shared/references.ts#messageReferences",
    "hub/src/shared/references.ts#referencedIn",
    "hub/src/shared/references.ts#linkSubjects",
    "hub/src/shared/references.ts#sourcesHtml",
    "hub/extensions/comms/extension.json",
    "hub/extensions/comms/client/model.ts#changesDrawn"
  ]
}
---
- Messages follows the log from its first read and reads its place again only for a fact that can change what it
  draws ([`changesDrawn`](ref:hub/extensions/comms/client/model.ts#changesDrawn)): anything the user did; a message at
  a home it lists (the home itself, a direct conversation's at the user's inbox, the open thread's, the documents its messages
  name and count) or in a thread it shows; a reaction or label on a message it shows; a follow there; a channel
  opened or described, or a session retired. Messages for you also reads again for every message that reaches the
  user. Messages' column reads again the same way over every place it lists, and for a message from someone else at
  a listed channel that reaches nothing of the user's it reads only that channel's messages past its mark, the
  unread count it draws. Another worker's ack, its cooldown, and messages between workers elsewhere read nothing:
  on a busy floor most facts are those, and each used to read both views whole again (a place's history of up to
  500, the user's inbox of up to 500, every listed place's new messages). Keeping each home's history across mounts
  was rejected: a visit reads its place once, and a cache would be state to justify and keep fresh.
- Messages gives large worker faces a context ring while on duty with a reading. Small reply faces stay plain.
  The ring starts beside the lamp so it stays legible as it fills. Only the part past the floor's effective
  `context.budget` turns red. The lamp update in [`mount`](ref:hub/extensions/comms/client/home.ts#mount) changes
  the ring's style in place so context readings leave the message list and its controls alone.
- Messages suggests channels when the composer sees `#` at the start of a word. It orders channels by recent
  message time and reads their latest messages when the channel picker opens after activity changes. The workers
  after `@` and the channels after `#` come from the library's `offerMentions`, which every composer takes, the Brief's
  and Quote's included ([[tower-elements]]). A channel
  mention in rendered prose links to the existing channel. Code and existing links keep their text, and channel
  mentions add nobody to the message's audience.
- A message id in rendered prose (`m412`, [`messageReferences`](ref:hub/src/shared/references.ts#messageReferences),
  found outside code and links by [`referencedIn`](ref:hub/src/shared/references.ts#referencedIn), the definition
  [[messaging-refs|what points at this]] counts mentions by) links to that message where it lives: its home, its thread open beside it, scrolled to the message and briefly
  tinted. Messages batches unseen ids through `messaging/locations` (API 2.158), which reads thread roots and inbox
  peers from the index without opening each thread or building worker cards. The view ignores results after navigation.
  An id that is no message stays text, as do ids in code and existing links. The target is the place's third argument (`<home>/m<root>/m<n>`), so a link, a reload and Back keep it.
- The Messages row in `document.head` reads the path or home of the displayed Markdown document or html page when
  mounted and counts the messages at that home, as the dialog's toggle does
  ([`watchMessageCount`](ref:hub/extensions/comms/client/home.ts#watchMessageCount)), so the number is the same
  wherever the document is open: it follows the log before its first read, and the button is drawn once that read
  answers. Its button opens the discussion and shows unsent notes beside the count, from Quote’s
  per-home counts in the viewer’s store; the dialog's toggle shows the same cue. Messages lists those documents
  and the ones the user wrote in, even without a follow or pending mail. Each cue says what waits, a quote mark and
  `1 note`, never a bare `unsent` that reads as the composer's draft.
- A document's or an image's discussion in the main pane shows what it is about at its top, under its head
  ([`subjectBlock`](ref:hub/extensions/comms/client/subject-block.ts#subjectBlock)): a glance of it, the region
  `board.glance` ([[ui-model]]), the top of it drawn by the view its type picks, cut to a third of the pane and inert,
  which a press opens; then a foot line: Open the document (the document beside its discussion, full screen on the
  phone), how many of its notes are not sent yet (the notes live in the document's view, where Quote's foot lists
  them), and Fold. Fold shrinks the block to its foot, kept per document in the view's state; a pane under 520 px tall
  shows it folded until the viewer chooses. A gone document has its foot alone, its notes still said. In that
  discussion a thread's head leaves out its way to the document, as a channel's thread does; elsewhere it keeps it.
  Inside the document's dialog the document is beside the discussion, so no block is drawn. Authorship comes from the user’s
  sent messages and live posts and replies. Every listed document contributes to unread counts in the
  column and on the rail, subject to the same mute and pending rules as other homes.
- In Messages a passage in a details block with a plain summary and a single quote or code block starts
  folded. References in the summary stay plain. The comment stays outside the fold. Examples written
  in inline code remain literal and other raw HTML remains escaped.
- Where Messages is narrower than 640px (its own width, a container query, so the phone and a narrow window alike) an
  open thread takes the whole width: the place's head and list hide, and the thread's head leads with a back link
  named after the place it returns to (the channel, Messages for you, the discussion), in place of its ✕ and of the
  home link when that is the same place. Two columns of about 190px each could not be read on a phone. Keyed on
  width, not on touch or on a region the renderer declares, so one render path serves every host. A read that
  failed keeps the list, where its error is drawn. The discussion dialog's thread always takes its pane's whole width,
  so it draws the same head at every width.
- One thread alone is a view of its own, `comms/thread` on `thread` at `pane` scale
  ([`thread`](ref:hub/extensions/comms/client/home.ts#thread)), for a region on a thread (a whiteboard's frame). It is
  Messages itself, mounted on the thread's home with that thread open and drawn in a frame of its own: Messages takes
  where it is drawn (the main pane, a discussion dialog, a thread alone) once, and reads from it whether it reads the
  whole place or one thread, whether it draws the split, and whether a link to its place leaves it. So reply, reactions,
  folds, attachments and drafts are Messages' own, and it writes only through messaging's verbs. It opts out of
  `board.main`: with a pane view on `thread` there, `displayed` would stop at the thread and mount it bare in the main
  pane, while `comms/home` declares `shows: ["thread", "direct", "message"]` on `board` and implements `show(subject)`
  to resolve the message's home via `messaging/locations` and open the thread in Messages (`kit.go`, keeping one history
  entry on both the page and the phone). Tower 3D mounts `comms/thread` directly in its reader panel when `display`
  receives a `thread` subject.
- Messages draws each message through one drawing published as `/x/comms/thread.js`
  ([`messageHtml`](ref:hub/extensions/comms/client/thread.ts#messageHtml)), which the reviews view hosts too
  ([[review-views]]): in a thread, a reply to a reply sits one level under the message it answers, and a message
  labelled `resolved` folds to one line that opens whole. At a subject home whose kind has a pane view (a review's),
  the head offers Open in that view where the renderer can display it (`kit.displays`), the home's `board.glance` region sits at the top, and the column lists such homes
  the user follows, has waiting or wrote in under Subjects.
- A document path in a history or thread opens a [discussion](ref:hub/extensions/comms/client/home.ts#discussion)
  over the current place. The path in a document thread's header opens the document with its top-level
  discussion. Switching threads within it keeps the document mounted, including an HTML page's sandboxed
  frame. The same Messages mount draws its home or thread, with its own cursor and composer.
  The discussion starts hidden: a toggle at the end of the dialog's top bar shows and hides it, saying how many
  messages it holds (every thread at a document's home, an attached image's one thread), and the viewer's last choice is
  kept in `tower.store` beside the width. The document's own Discuss button, and Discuss in a section's menu, open it
  shown without changing that choice: the document is already on screen where they are pressed, so the dialog
  showing it again with its discussion hidden would ask a second press for what the first one asked. Inside the
  dialog the document's own Discuss button draws nothing: the toggle is the same control. Where the dialog is narrower
  than 640px (the phone) the discussion opens as a sheet over the document instead of beside it, the whole width where
  less than a usable strip of the document would show beside it. There the dialog is the screen, with no margin around
  it, and Open in the main pane is not drawn: the dialog already shows the document as large as it can be.
  The top bar names where the document lives (its folder and copy, the full path as its tip): the dialog's title is
  its name, and the document view's own name is not drawn inside the dialog, so the name shows once. Open in the main
  pane closes the dialog and displays the document there; the ⋯ beside it is the document's subject menu (a browser
  tab, its file in Finder and the editor, extensions' actions), drawn through the kit's `menuButton`.
  The dialog sizes the discussion with a split. Documents and attached images share its saved width in
  `tower.store`, separate from the message list width. Double-clicking the grip restores the default.
  A nested link replaces the dialog contents, keeping the original opener. The document beside the discussion is
  drawn by the view the renderer picks for its type, asked for as its `board.main` region, so it has what a worker's
  tab has: contents, layout controls, section menus and passages. Discuss in a section's menu (the
  [`discussSection`](ref:hub/extensions/comms/client/home.ts#discussSection) command on `section` and `subsection`)
  puts the heading into the home composer of the dialog drawing that document, else opens the discussion from the
  document's Discuss button; that button, drawn inside the dialog, goes on in it. An attached image uses the same dialog with its thread and replies directly to the attaching message.
- Messages draws the head of the place being read (a channel, a document, the direct messages, Messages for you) as one
  row across the top, over the list and the open thread, so resizing the split between them never moves it; the
  thread keeps its own small head in its pane. A document's discussion is named as the tower names any document, by
  its file's name with the `doc` icon, in the column's Documents list and in the head, which says its floor and path
  in its repo under the name ("lab · notes/plan.md · discussion"); both tip where it lives
  ([`documentWords`](ref:hub/extensions/comms/client/model.ts#documentWords)). In each conversation list, the date sticks at the top of its day
  group until the next group reaches it. The channel head's edit button opens a dialog prefilled with the
  current name and about. Saving calls `messaging/describe` with the channel number; a refusal stays in the dialog
  alongside the typed fields ([`mount`](ref:hub/extensions/comms/client/home.ts#mount)). Follow and Following say
  what following does in their tip: new posts come to the user; a channel's still count as unread without it while
  the Inbox keeps marks, and a document stays among Documents while followed. After each worker's name and time comes
  `card.author`, a region comms declares opt-in: it draws only the badges of the folds whose manifest names it in
  `optsInto` ([`optedBadges`](ref:hub/src/shared/adds.ts#optedBadges)), drawn as the page draws them, less those
  marked `usual` (the default role), so a coordinator or a reviewer stands out among plain workers without opening a
  card, whose hover card says them all. A badge that says what the worker is busy with (its pull requests, a pin, its
  memory) stays on its card: beside a name it is the worker's state now, not the message's, and changes on old
  messages as the worker moves on. roles and reviews opt in; the pull requests a message's own words link are its
  labels.
- Clear in the head of a channel, a document's discussion, a direct conversation or an open thread, drawn while
  more than one message there waits on the user (one has its own Clear), acknowledges them all (`messaging/ack`) and then marks the place seen, so its
  count leaves the column. A place's waiting messages are the user's pending ones placed there as the column places
  them (`placesOf`); a thread's are those `replyOf` clears.
- Each message drawn is a viewer subject, `message:<n>`, published on the page's bus while it is drawn and cleared
  once it is not, and its hover actions end with the ⋯ of its subject menu where the renderer lends one
  (`kit.menuButton`): Copy as Markdown first, the message as written, then what extensions offer on `message`
  (narrate's Listen).
- On touch (`hover: none`) a message's hover actions are never drawn: each message has one ⋯ of its own at its top
  right, opening a `<tower-menu>` (a sheet on a small screen) with the toolbar's buttons, pressed for it, its id to
  copy, then the lines of its subject menu (`subjectMenu` on `message:<n>`: Copy as Markdown, extensions' actions),
  run by Messages itself, so a renderer that lends no subject menu (the phone) offers them too. Its reaction picker
  opens at the ⋯. A toolbar that waits for a hover made iOS spend the first tap on a link in the row showing it. A
  thread opened on touch leaves its box unfocused, so the keyboard doesn't rise over the thread being read.
- A document discussion's head ends with the ⋯ of the document's own subject menu, keyed as its link is
  (`documentKey`, from `messaging/documents`), while a copy of it is on disk: `kit.menuButton` where the renderer lends
  one, else a `<tower-menu>` of the same lines that Messages runs itself, as it does a message's on touch, so the phone
  offers Copy path and the rest too.
- Each message in an open thread has Reply among its hover actions, where a channel's messages have it, so the two
  read alike. It starts the thread's box with "About m<n>" on a line of its own (in place of one an earlier Reply put
  there) and focuses it at its end, so which message a reply is about is said in its words, the shape a note on a
  passage of a message starts with. The reply sent with that line answers m<n> as its `re`
  ([`aboutIn`](ref:hub/extensions/comms/client/model.ts#aboutIn)), so the message's author hears back whether or not
  they follow the thread; the line removed, or naming the user's own message, it answers what any reply in the thread does. A note on a passage answers
  the message quoted the same way. Messaging gains nothing.
- Words picked inside one message, in a list or a thread, are a passage of its `message:<n>` subject, with the same
  `passage.acts` toolbar as a document's ([[passage-picks]]); a pick across two messages opens none. Quote's Note on
  one replies in the message's thread, quoting the passage, so what can be done on a document's words can be done on
  a message's.
- A message's inline references, `[label](tower:<key>)` in its words, are drawn as links with their kind's icon
  ([`linkSubjects`](ref:hub/src/shared/references.ts#linkSubjects)), and its sources as a quiet row under its words, a
  list named "Sources" with no heading drawn, each source's quote folded under its cut first line and opened in place
  ([`sourcesHtml`](ref:hub/src/shared/references.ts#sourcesHtml)), both from the `subjects` the read gives
  ([[typed-references]]). Pressing one opens what it names: a message in its thread, scrolled to it (placed by
  `messaging/locations` like an id in the words), a worker, the direct messages with one, a worker's lines in its
  Changes, a file of its checkout by its document copy, anything else the board holds where the renderer displays it.
  One that went away is struck, followed by "gone", and pressing it says why; a kind nothing knows is its words alone.
- Pressing a message id in Messages copies the bare id (such as `m789`) for use with `tower m read`
  and briefly shows the result beside it. The worker card’s callsign button uses the same
  [`copyWithStatus`](ref:hub/src/shared/clipboard.ts#copyWithStatus) helper.
- A message sent from a Messages composer is drawn at once, muted and unnumbered, from the composer's draft, and the
  place is read again as soon as the tower answers the post. The echo goes once the read started on that answer is
  drawn, or at once when the tower refuses the post, whose text stays in the box. A view closed before the answer
  leaves the echo in the draft with its number, and the view open then drops it as soon as one of its reads holds the
  message. The echo
  is view state, never a fact: what the log holds is what any reader draws
  ([`mount`](ref:hub/extensions/comms/client/home.ts#mount)).
- A read that fails (the network down, the tower not answering) is said in the view, and the view reads again, waiting
  twice as long after each failure from 1 s up to 30 s, until one lands
  ([`retryReads`](ref:hub/extensions/comms/client/retry.ts#retryReads)): the live stream can stay open through it and
  bring no fact to read on. A channel that doesn't exist is said, not read again.

See the [[messaging-desk|live API]], [[messaging-log|log]], [[messaging-documents|document homes]], [[messaging-reach|mentions]],
[[comms-attachments|attachments]] and [[comms-reactions|reaction picker]].
