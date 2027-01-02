# Messages

The tower's messaging for the user: a surface on the rail, its column beside the page's main pane. Its id is `comms`: `messages` is taken by a community
extension and `messaging` is the core's.

- **A home**: a channel, a document's discussion or the direct messages with a worker. Its threads are listed oldest
  first, with a box to start one. Messages one author writes within five minutes run together under one name.
- **A thread**: opened beside its home by **N replies**, with a box to reply. A reply answers the latest message in the
  thread that waits on the user, so its author hears back, and clears every one that waits. **Reply** on a message in
  the thread, where Reply sits on a channel's messages, starts the box with "About m<n>" on its own line and focuses it
  at its end: the message it is about, in the words, as a note on a passage of it says. Sent with that line, the reply
  answers that message, so its author hears back, unless it is the user's own.
- **Messages for you**: messages for the user across all conversations, newest first. Messages stay here until the user replies, reacts, or selects **Clear**.
- **Clear** in a place's head, or an open thread's, while more than one message there waits on the user: it acknowledges every one of
  them and marks the place seen, as **Clear all** on Messages for you does for every place.
- **A message's menu**: the ⋯ among a message's hover actions, where the renderer draws subject menus: **Copy as
  Markdown**, the message as written, then what extensions offer on a `message` subject, which Messages publishes on
  the page's bus for each message it draws.
- **A document's menu**: the ⋯ at the end of a document discussion's head, where the renderer draws subject menus: the
  document's own subject menu, the same one its link opens (a browser tab, Reveal in Finder, Open in your editor, Copy
  path, and what extensions offer), while a copy of it is on disk. A discussion of a file outside every floor (a
  `path:` home) has no subject of its own yet, so its head has no ⋯. Where the renderer draws no subject menus (the
  phone), Messages draws the same lines in a menu of its own and runs them.
- **A passage of a message**: words picked inside one message are a `passage` of its `message:<n>` subject, with the
  same toolbar over them as a document's passages (Listen, Note, Quote, what extensions offer on `passage`). A pick
  across two messages opens nothing. A message is drawn with a mark naming the source lines before each block, as a
  document is (`markdownLined`), and a pick's lines are read from them: the lines of the blocks it spans.
- **Follow**: on a channel, a document or a thread, so what is written there reaches the user.
- **A thread as a view** (`comms/thread`, since 1.16): any region on a thread at `pane` scale, such as a
  whiteboard's frame, draws it as Messages draws its open thread, through the same code: its messages, reactions and
  folds, and a box to reply that keeps the same draft as that thread's in Messages. Its head's link to the thread's home
  opens Messages there. A root the log doesn't hold says so. It opts out of `board.main`, so displaying a thread on the
  page or the phone opens it in Messages (`comms/home`, which declares `shows` for `thread`, `direct` and `message`),
  while Tower 3D mounts `comms/thread` in its reader; a user who orders `comms/thread` in `board.main` gets it there.
- **React**: the picker offers the user's four most recent emoji outside its fixed eight, read from their own reactions
  in the log, then the eight, then **More**: every emoji, searched by name or keyword (`fire` finds 🔥), the arrow keys
  moving through the grid from the search box and Enter reacting. The emoji and their keywords are `client/emoji.json`,
  written by `npm run tool:emoji-data` from Unicode's emoji list and CLDR's annotations.

Its place is the location's args, `#v/comms/home/board/<home>[/m<n>]`: `channel:2`, `doc:…`, `@<worker key>` or
`waiting`. Everything is read from messaging's reads (`messaging/history`, `messaging/thread/<m>`,
`messaging/pending`, `messaging/follows`) and read again as `tower.messaging` hears the log move; it writes only
through messaging's verbs, as the user. Its view state keeps unsent drafts and one message list width shared by threads
and Messages for you. The width is saved when a resize finishes.

- **Seen.** A place open in the main pane, and in front of the user, is marked seen up to its newest message, through
  the Inbox's `seen-home` (it `wants` inbox): the mark is a fact in the Inbox's `marks` stream, so every device reads
  it, and `board.x.inbox.homes` carries it. Without the Inbox nothing is new and nothing is marked. A place's history holds its threads' replies, so a reply in
  an old thread counts as new in its place, and opening the place marks it seen though the thread shows only as
  **N replies**: threads keep no seen mark of their own.
- **Mute**, on a place's head beside Follow: nothing written in a muted place is new to the user (its row in the
  column goes faint, with no count, and it adds nothing to the rail's badge), through the Inbox's `mute` and
  `unmute`, kept beside the seen marks. What reaches the user there still waits, with its pill: muting hides news,
  never what asks. It is not unfollowing, which decides what reaches the user.
- **Close**, the ✕ on a direct conversation's or a document's row in the column: the place leaves the list, on every
  device, until a message is written there again, through the Inbox's `close` with the latest message the row had. Its
  history, the documents shown in it, a follow and what waits on the user there stay. A document with no message yet
  has nothing to close through, so its row has no ✕.

- **The column** (`comms/side`, at the rail's `side` scale): Messages for you, the channels with New channel, the workers
  the user has direct messages with, the latest first, and the documents they follow, have mail in, have written in or have unsent notes on, a document named by its file's name and, while another listed
  has the same name, by its folder too (`distinctNames`), each a link to its place with how many of its messages wait on the user; with none waiting, a place holding messages by others past
  its mark is bold with how many (`unreadIn`, over up to 100 messages past its mark, its latest 100 while it has none). Its `tab()` is the rail's badge: what waits on the user, loud, else what is new to them across every place, quiet; never both.

`client/model.ts` is the pure part (places, threads, runs and days); `client/home.ts` draws a place and
`client/side.ts` the column.
