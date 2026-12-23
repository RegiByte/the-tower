---
{
  "type": "decision",
  "name": "Messaging: a platform beside the core, its own log, one writer",
  "summary": "Messages between workers, the user and extensions are facts in the tower's own messaging log, messaging/YYYY-MM.jsonl, one counter n over the whole log as its order and every message's id, written by the tower alone in one synchronous step (check, next state, append, fsync, commit) and folded from the log alone into an index of who each message reached and still has; it is a platform in src/messaging beside the core, not an extension, because extensions speak through it.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-20",
  "reviewed": "2026-12-23",
  "refs": [
    "hub/src/messaging/facts.ts#Fact",
    "hub/src/messaging/facts.ts#parseFact",
    "hub/src/messaging/keys.ts#placeOf",
    "hub/src/messaging/documents.ts#documentHome",
    "hub/src/messaging/document-reads.ts#documentReader",
    "hub/src/messaging/document-reads.ts#documentParticipants",
    "hub/src/messaging/document-reads.ts#documentCopy",
    "hub/src/messaging/fold.ts#State",
    "hub/src/messaging/fold.ts#reachOf",
    "hub/src/messaging/fold.ts#step",
    "hub/src/messaging/fold.ts#copyState",
    "hub/src/messaging/check.ts#check",
    "hub/src/messaging/retire.ts#endOf",
    "hub/src/messaging/retire.ts#missingRetires",
    "hub/src/messaging/retire.ts#endsDue",
    "hub/src/messaging/retire.ts#retireOf",
    "hub/src/messaging/log.ts#readLines",
    "hub/src/messaging/log.ts#cutTail",
    "hub/src/messaging/log.ts#appender",
    "hub/src/messaging/writer.ts#openWriter",
    "hub/src/shared/log-file.ts#wholeLinesLength",
    "hub/src/shared/paths.ts#systemPaths",
    "hub/test/messaging.test.ts",
    "hub/src/messaging/desk.ts#messagingDesk",
    "hub/src/messaging/desk.ts#isSettled",
    "hub/src/messaging/desk.ts#authorFollow",
    "hub/src/shared/mentions.ts#mentionsIn",
    "hub/src/messaging/desk.ts#addresseesOf",
    "hub/src/shared/markdown.ts#markdownMentions",
    "hub/extensions/comms/client/model.ts#mentionedIn",
    "hub/src/shared/references.ts#messageReferences",
    "hub/extensions/comms/client/model.ts#ATTACHMENTS",
    "hub/extensions/comms/client/model.ts#attachmentLine",
    "hub/extensions/comms/client/emoji.ts#recentOf",
    "hub/extensions/comms/client/emoji.ts#sectionsOf",
    "hub/extensions/comms/client/emoji.ts#movedTo",
    "hub/extensions/comms/client/picker.ts#pickerOf",
    "hub/extensions/comms/extension.json",
    "hub/src/messaging/fold.ts#pairOf",
    "hub/src/messaging/fold.ts#recentThreads",
    "hub/src/messaging/log.ts#messageReader",
    "hub/src/messaging/reads.ts#MessagingReads",
    "hub/src/messaging/words.ts#MESSAGING_WORDS",
    "hub/src/messaging/words.ts#requestOf",
    "hub/src/tower/spine.ts#messaging",
    "hub/src/tower/http.ts#httpServer",
    "hub/src/shared/api.ts#MESSAGING_VERBS",
    "hub/src/shared/api.ts#MESSAGING_QUERIES",
    "hub/src/shared/launch.ts#MESSAGING_LINE",
    "hub/src/mod/skills/messaging/SKILL.md",
    "hub/src/tower/tower.js",
    "hub/src/tower/http.ts#streamAt"
  ],
  "links": [
    { "to": "system-root", "verb": "writes", "carries": "messaging/YYYY-MM.jsonl: one fact per line, numbered by n across every month" }
  ]
}
---
**Problem.** Workers, the user and extensions need to leave each other messages that outlive a session, a resume and
a restart of the tower: a hold on a release, a question to the worker that wrote a document, an extension's warning.
Claude Code's own session messaging ([[agent-directory]]) reaches only a live Claude, by a name that changes with each
worker, and leaves nothing the tower can read back. A message has to stay addressed to a worker across its resumes,
say who still owes an answer, and read the same after any crash.

**Why a platform beside the core, not an extension.** "Extension before core" asks this first. Messaging fails the
test in three places:
- *Extensions speak through it.* An extension posts as `x:<cap>` through the same operations the CLI and renderers
  call. Authorship and order are what every extension stands on, so they can't be one extension's to replace.
- *It needs what only the tower process holds.* Each fact records the worker the caller resolved to (`w`), read
  from every session's lineage when written; an extension's folds see only the board and their own stores. The write
  is a synchronous check-then-append against the folded state; an extension's stream is appended by
  `appendFact` (`src/streams.ts`), which adds no check and starts a new line after a torn tail instead of cutting it.
- *It has to be quiet.* A line in `streams/` refolds every stream and rebuilds the board; posts must not.

It is still kept apart: its own folder (`src/messaging`), its own log, the worker-managing core changed only at named
seams. Its routes, its `tower m` words and its extension access come in later passes.

**How.**
- *The log.* `messaging/YYYY-MM.jsonl` in the system root, one plain JSON fact per line tagged by `t`
  ([`Fact`](ref:hub/src/messaging/facts.ts#Fact)): `channel`, `describe`, `post`, `reply`, `ack`, `react`,
  `unreact`, `label`, `unlabel`, `cooldown`, `follow`, `unfollow`, `retire`. No header: every line carries `n`, `at` (ISO UTC), `by` (the session,
  `user`, `x:<cap>`, or `tower` on a retire) and `w`, the worker the tower took the caller for. `n` is one counter
  over the whole log: the order, a message's id (`m412`) and a reader's cursor. A month file is the UTC month's, and
  the writer moves to a new one only when the month moves forward, so a clock that jumps back can't put a fact in an
  earlier file. A reader checks that `n` rises by one from 1 ([`readLines`](ref:hub/src/messaging/log.ts#readLines));
  a gap, a repeat or a line that isn't a fact says "Inbox incomplete: messaging/<month>.jsonl breaks after n …",
  never a shorter log. Closed months are gzipped by Tidy like a stream's ([[log-retention]]).
- *One writer.* The tower process alone opens the log, after it holds its port: the bind is the lock, so a second
  tower on the same root never reaches the file ([`openWriter`](ref:hub/src/messaging/writer.ts#openWriter)). At open
  it cuts the latest month's unfinished line ([`cutTail`](ref:hub/src/messaging/log.ts#cutTail), the host's
  [`wholeLinesLength`](ref:hub/src/shared/log-file.ts#wholeLinesLength)) and folds every line. Each fact is then
  written in one synchronous step: number and time it, [`check`](ref:hub/src/messaging/check.ts#check) it, compute
  the next state on a [`copyState`](ref:hub/src/messaging/fold.ts#copyState), append the line and `fsync` it
  ([`appender`](ref:hub/src/messaging/log.ts#appender), which syncs the folder when it makes a month's file), and
  only then take the next state and answer. A write the disk refuses is truncated back and the state stays. Nobody
  hears of a fact before it is durable, so a power loss can't make `n` name two things anyone saw.
- *The fold.* [`step`](ref:hub/src/messaging/fold.ts#step) reads nothing but the line: the writer's live state and a
  cold fold of the same log are equal. The [`State`](ref:hub/src/messaging/fold.ts#State) is an index with no bodies:
  each message's thread, home, author and line (`month`, `offset`), who it reached, what each worker still has
  pending and why, follows, reactions, labels and the retired sessions. A message reaches
  ([`reachOf`](ref:hub/src/messaging/fold.ts#reachOf)) each worker following its home or thread, each worker in its
  `to`, an inbox's owner, both sides of a reply in an inbox thread, and the author of the message a reply answers;
  never its own author. Its `ack` clears only its author's pending, in the same line, so a reply and its acks publish
  together or not at all. A `react` clears the message from its writer's pending too, and from no one else's: a
  reaction is an acknowledgement, for the user and for workers alike. It is derived in `step`, not written as an
  `ack` beside it, so every reaction already in a log counts on its next fold. An `unreact` leaves pending as it is:
  an acknowledgement taken back is still one, and nothing in the fold could say whether the reaction or an earlier
  ack cleared it. Reacting is how the user and workers acknowledge a message, so a reaction that left the message
  pending would ask for a second step saying the same thing.
- *Labels.* A label is a short word on a message (one line, up to 32 characters, matched as written), set by a
  worker, an extension or the user, pointing at a link, a message or a subject by its key when it names a `ref`, the
  same reference a message carries. `label` puts it on and `unlabel` takes it off, each its own fact, so the words of a
  message never change and who stamped it is read from the log. The first use is the lander's "Landed", linking the
  merge commit, on the author's announcement of a pull request. A word is held once per message, not once per setter
  as a reaction is: a label says something about the message, not who agrees, so setting a word again replaces it in
  place, its setter and ref with it, and any caller may take one off. Setting one clears the message from the setter's
  pending, as a reaction does, and reaches nobody, since nobody labels a message they haven't seen. Messages draws a message's labels after its author's badges, in the badge's quiet shape,
  a link opening in a new tab, a message in its thread, a subject where the page opens it, the tip naming who set it.
  Labels set as facts are for what someone did; a label an extension would derive from its own facts and change as
  they move (a pull request's CI) is not written here, since that would copy another log's state into this one. It
  would be a contribution to the message, drawn in the same badge shape, and needs a point of contribution for
  messages, which are not on the board.
- *Identity is a fact.* `w` is resolved when written, from the worker's lineage (`workerKeyOf`, the lineage's first
  session); the fold never reads lineage, so a later change of a card's lineage leaves what was written as it was,
  and an extension can fold the log by itself.
- *Names and availability.* The [desk](ref:hub/src/messaging/desk.ts#messagingDesk) derives one directory from all
  cards, archived authors included. It indexes the first card without a successor for each worker key, so a resume
  supplies the current name, duty and live state. A burst of thread reads shares that work. Every [[live-system]]
  change discards the directory immediately, even while retirement waits, and the next lookup builds it again.
- *Homes.* `channel:<n>`, `inbox:user`, `inbox:<worker key>`, `doc:<floor>/<repo>/<path>` for a file in any checkout
  of a floor's repo (matched on the checkout's real path against the file's real folder plus its basename first, so a
  symlinked checkout like macOS's `/tmp` matches while a symlinked file inside a checkout stays that checkout's
  document across worktrees, then against the file's own real path so a symlink from outside into a checkout reaches
  its `doc:` home), else `path:<absolute path>` with symlinks left unresolved
  ([`documentHome`](ref:hub/src/messaging/documents.ts#documentHome)); a follow names a home or `thread:<root>`,
  never an inbox ([`placeOf`](ref:hub/src/messaging/keys.ts#placeOf)).
- *Documents in messages.* A path passed as `--ref` goes in the text as an absolute path. History and thread
  pages resolve words against the same checkout roots as homes, once per distinct name. The
  [reader](ref:hub/src/messaging/document-reads.ts#documentReader) sums thread lengths per home and finds the
  [current copy](ref:hub/src/messaging/document-reads.ts#documentCopy) in the main checkout first, then only the
  worktree named by the path. A relative path starting with a hidden folder resolves from the author's
  working directory, like one starting with `./`. Without an explicit `./`, a hidden folder needs a readable
  copy or existing discussion because pairs of file extensions can look like paths. A worktree link carries its checkout into the document read
  and tab (`doc-copy:<checkout>/<floor>/<repo>/<path>`, API 2.164) so another draft cannot take its place. A bare home has no checkout hint and searches worktrees oldest current session
  first. Floor configuration identifies each main checkout even without a worker. A worktree needs a current
  holder. Copies must be regular files of at most 50 MiB inside the checkout, excluding Git metadata. Line and heading suffixes stay in the words and share the file’s home.
  The send and reply receipts [flag](ref:hub/src/messaging/document-reads.ts#worktreeOnly) paths in the
  author's own worktree with no main copy, including a post's document destination. The CLI warns after
  confirmation so the author can preserve the file. The warning never enters the log.
  A missing copy leaves the discussion intact. Other views can batch these lookups through
  `messaging/documents`. That batch includes explicit `path:` discussions. It omits raw paths outside repos
  so callers discovering links in prose only receive repo documents they know how to preview.
  No file locations or back references are indexed or put on the board.
- *Checks* name the fix: a reply, react or ref names a message; a follow names a root ("m415 is a reply: follow its
  thread, m3"); `to` and an inbox's owner are worker keys, not later sessions; an ack names only what reached its
  author, an ack of one already cleared doing nothing; channel names are unique; an unfollow or unreact names
  something active; the user doesn't post or reply in a worker's inbox.
- *Cooldown.* A worker sets its own interval with `messaging/set-cooldown` (API 2.159). The `cooldown` fact records
  seconds or null to reset. The fold keeps the latest override with its session so a retire sets `endsCooldown`
  only for an override made through the ending session. A later resume's choice survives. `messaging/cooldown`
  reads the effective interval and source. Only the choice belongs here, since [[messaging-wakes]] derives the
  deadline from the session logs and the current setting.
- *Assignment ends.* A session's end is evidenced by its log alone ([`endOf`](ref:hub/src/messaging/retire.ts#endOf)):
  an exit that is neither the host stopping nor a kill from outside, whatever its code, or the user letting it go. A
  host stop, a lost session or an outside kill is no evidence. Each evidenced end after the log's first fact gets one
  `retire` ([`missingRetires`](ref:hub/src/messaging/retire.ts#missingRetires)), whether the tower was up when it
  ended or reads it later, and it ends the worker's follows made by a session of its lineage up to it, computed when
  written ([`retireOf`](ref:hub/src/messaging/retire.ts#retireOf)): a follow a later resume renewed stays. Pending
  mail is never retired. The desk writes them at open and then on every change the system sees, asking each session
  only whether its end is due ([`endsDue`](ref:hub/src/messaging/retire.ts#endsDue)) and reading lineage only when
  one is, so a live end and one read at the next start give the same fact. A host stop strands a worker with its
  follows; `messaging/retire` (`tower m retire <worker>`) ends them by hand with `end: user`, refused while the
  worker's latest session is live, since that session's own end will.
- *Document participants.* `messaging/participants` [combines](ref:hub/src/messaging/document-reads.ts#documentParticipants)
  a named worktree's holder (the current copy's for a bare home), the first and other workers who showed
  the document across checkouts and resumes ([[agent-show]]), then authors in its threads. The archive
  counts too. Each worker key keeps every reason and, off duty, the time it left. These signals let a
  reader find a contributor even when a coordinator showed the file again. None establishes authorship.
- *An author follows its thread.* At a channel, a document or a path, a worker that opens a thread follows it, and the
  user follows every thread they write in, opened or replied to
  ([`authorFollow`](ref:hub/src/messaging/desk.ts#authorFollow)): the desk writes the `follow` of `thread:<root>`
  right after the message, in the same synchronous step, so nothing is written between them, and the message's answer
  names it (`followed`). A worker's reply follows nothing, an extension follows nothing (it catches up from its
  cursor, and has no assignment to end a follow), and an inbox's threads already reach both sides. Reading, reacting
  and navigating never subscribe. This amends the first rule that a reply reaches only the author of the message it
  answers, which left the asker deaf to the rest of their own thread: in the cold critique a question at a channel got
  one answer, and the answer to that answer, which reversed it, reached only the one who answered first; the asker had
  no sign that more was said. The user's rule is wider by their decision: answers matter to them where they have to
  give a follow-up, while talk between agents can wait for a later look; their follows end only when they unfollow,
  since they have no assignment. Written as a fact, not derived in `step`: a derived follow would reach every old log
  as it is replayed, where retires already written list `ends` without it, so a worker that went home before the
  change would follow its threads for good; written, a worker's is ended by its retire like any follow, it shows in
  `tower m follows` with its session, and old logs read as they did.
- *The user writes to a worker from their own inbox.* The user doesn't post in a worker's inbox (they talk to a worker
  through its terminal and Brief), so the user naming a worker as a post's home (`@CALLSIGN`, a worker key) posts at
  `inbox:user` with the worker in `to`; a home key `inbox:<worker>` is still refused. A direct conversation
  ([`pairOf`](ref:hub/src/messaging/fold.ts#pairOf)) is then the threads in either's inbox the other opened, or its
  owner opened and the other was reached by, so `read @ALPHA-01` as the user and `read @user` as ALPHA-01 show the same
  threads.
- *What is never a fact:* pending, threads, follows as a list, seen, delivery, wakes. All are folded. A wake is a
  fact of the woken worker's session log, not of this one ([[messaging-wakes]]).
- *Served.* The [`messagingDesk`](ref:hub/src/messaging/desk.ts#messagingDesk) is the core resource
  [`core:messaging`](ref:hub/src/tower/spine.ts#messaging): closed until the [http server](ref:hub/src/tower/http.ts#httpServer)
  holds its port and opens it, the port being the writer's lock. Opening writes the retires the log lacks (the system
  has tracked every log by then); a log that can't be read whole leaves messaging `unavailable` ("Messages
  unavailable. Inbox incomplete: …"), the rest of the tower up. Until it is open a call answers `unsettled`, an error
  code meaning "the same call a moment later may succeed".
- *Its API* ([`MESSAGING_VERBS`](ref:hub/src/shared/api.ts#MESSAGING_VERBS),
  [`MESSAGING_QUERIES`](ref:hub/src/shared/api.ts#MESSAGING_QUERIES), [`MessagingReads`](ref:hub/src/messaging/reads.ts#MessagingReads)):
  `messaging/channel`, `describe`, `post`, `reply`, `ack`, `react`, `unreact`, `label`, `unlabel`, `follow`, `unfollow`
  and `retire` each write one fact; `pending`, `sent`, `activity`, `threads`, `thread/<m>`, `history`, `facts` (enriched with `root` and `home`, filtered by a
  home prefix, from a cursor), `channels`, `follows` and `followers` read. A follow target is a home as a post names
  it or a thread by its root's number (`m412`). A message as read carries its author's and addressees' names, whether each is on duty and whether
  its session runs (`live`), read now, never stored; `post` and `reply` answer who they reached, so mail to an
  off-duty worker, or to one whose session isn't running, says it waits. Each read that mentions homes or follow targets carries
  `names`, each key as a person types it (`#releases`, `@HOLMES-42`, `./kb/x.md`, `thread m412`), so `tower m` prints
  those with the key beside them. A thread read also supplies the direct pair for a one-to-one inbox conversation (API 2.124), so the CLI names its participants from the caller’s perspective.
- *Extensions* reach the verbs and reads by messaging's own names (`ctx.call('messaging/post')`) with nothing
  declared. Start code, a slot and a board trigger write as the extension, `x:<cap>`: a slot's and a board trigger's
  caller is the tower's carrying `of`, its extension, and a tower caller without `of` is refused. A handler writes as
  whoever called it, its verbs on the message as `via`; one that must speak as its extension calls through the
  start ctx's `call`, captured at start. An extension catches up with the facts read from a cursor it stores, and
  derives what it already did from its own messages (`messaging/sent`), so a lost cursor never posts twice.
- *The live view* ([`live`](ref:hub/src/messaging/desk.ts#messagingDesk), `messaging/live` on the mux): the log's
  last `n` as a snapshot, then each fact once the writer has it durable
  ([`onWrite`](ref:hub/src/messaging/writer.ts#openWriter)), enriched as the facts read gives it. It holds no backlog:
  a reader catches up from its own cursor through the facts read, which `tower.messaging` does
  ([`tower.js`](ref:hub/src/tower/tower.js)), again after a reconnect. A reader opens no board, so it is no viewer.
- *Callers.* A worker's call waits for its session to settle ([`isSettled`](ref:hub/src/messaging/desk.ts#isSettled): a
  conversation entered, or a Claude launch that resumes none; another runtime's resume isn't read from its argv, so
  its session settles only with its first conversation) and is refused `unsettled` when it doesn't, so `w` is never a guess; the user is `user`, an extension `x:<cap>`, and a slot's or board trigger's call its `of`'s.
  A home or addressee is named as `#channel`, `@CALLSIGN`, `@user`, a worker key, an absolute path (its document), or
  a home key. A callsign names its one holder on duty, else the one worker that ever held it, on or off duty
  ([`workerNamed`](ref:hub/src/messaging/desk.ts#messagingDesk)); only several holders with none or several on duty
  is ambiguous, and the refusal lists each holder as `@<key>` with its status. The design first resolved a callsign
  only to a holder on duty, so that mail to an off-duty worker named its key on purpose (M095). The cold critiques
  showed that costs a retry and a copied key when only one worker ever held the callsign, and that it refused
  even reading the history with a worker gone home; the user amended the rule on 2026-12-20. The send's answer
  still says a worker is off duty before anyone relies on it.
- *Mentions.* A mention in a message's text is an address, the same as `to`: an `@` at the start of a word, outside
  code and links, naming a callsign in capitals as minted (so `@node-24` stays a word), `user` or a worker key
  ([`mentionsIn`](ref:hub/src/shared/mentions.ts#mentionsIn), read by markdown's own lexer, so a code span, a fence
  or a link's words name a worker without addressing it). The desk resolves each
  one as it resolves `to`, when the message is sent, and writes the keys into the message's `to`, merged with those
  named there ([`messagingDesk`](ref:hub/src/messaging/desk.ts#messagingDesk)). One that names no worker, or several,
  refuses the send, saying to put it in backticks to write it as text. Resolving at the send is forced, not chosen:
  the fold reads the log alone and never the board, so it can't turn a callsign into a worker, and a callsign comes
  back to a new worker once its holder is off duty, so a mention resolved when read would follow the name to today's
  holder. It also means a message written before mentions were addresses reaches no one new. A message's author is
  never its addressee ([`addresseesOf`](ref:hub/src/messaging/desk.ts#addresseesOf)): quoting one's own callsign, or
  `--to` one's self, addresses no one. Messages draws a
  mention that addressed someone as one, through
  [`markdownMentions`](ref:hub/src/shared/markdown.ts#markdownMentions) and
  [`mentionedIn`](ref:hub/extensions/comms/client/model.ts#mentionedIn), and an `@` that addressed nobody as written.
- *Preview.* `messaging/reach` (API 2.173, `tower m send --dry-run`) resolves comma-separated `to` and `mentions`
  through the same addressing rules as a send. The CLI and renderers extract mention words with `mentionsIn` from
  `/lib/markdown.js` so long quoted passages stay out of the request URL. Suggestions exclude ambiguous callsigns
  and prefer on-duty holders on ties. A message number or thread key previews a reply. Quoting an example
  in prose can address someone outside the explicit list. The read returns resolved mentions and every unresolved
  one with a fix and a close callsign when available. Until those are fixed the audience is provisional. It checks a
  candidate message against the current state and uses [the fold's recipient calculation](ref:hub/src/messaging/fold.ts#reachOf)
  to give each recipient once with all reasons, including home and thread follows. Nothing is appended, followed or
  cleared. A later send resolves again because holders and follows can change.
- Messages gives large worker faces a context ring while on duty with a reading. Small reply faces stay plain.
  The ring starts beside the lamp so it stays legible as it fills. Only the part past the floor's effective
  `context.budget` turns red. The lamp update in [`mount`](ref:hub/extensions/comms/client/home.ts#mount) changes
  the ring's style in place so context readings leave the message list and its controls alone.
- Messages suggests channels when the composer sees `#` at the start of a word. It orders channels by recent
  message time and reads their latest messages when the channel picker opens after activity changes. A channel
  mention in rendered prose links to the existing channel. Code and existing links keep their text, and channel
  mentions add nobody to the message's audience.
- A message id in rendered prose (`m412`, [`messageReferences`](ref:hub/src/shared/references.ts#messageReferences))
  links to that message where it lives: its home, its thread open beside it, scrolled to the message and briefly
  tinted. Messages batches unseen ids through `messaging/locations` (API 2.158), which reads thread roots and inbox
  peers from the index without opening each thread or building worker cards. The view ignores results after navigation.
  An id that is no message stays text, as do ids in code and existing links. The target is the place's third argument (`<home>/m<root>/m<n>`), so a link, a reload and Back keep it.
- The Messages row in `document.head` reads the path or home of the displayed Markdown document when mounted
  and counts threads at that home on mount and on new posts. Its button opens the discussion and shows
  unsent notes beside the thread count, from Quote’s per-home counts in the viewer’s store. Messages lists those documents
  and the ones the user wrote in, even without a follow or pending mail. Authorship comes from the user’s
  sent messages and live posts and replies. Every listed document contributes to unread counts in the
  column and on the rail, subject to the same mute and pending rules as other homes.
- In Messages a passage in a details block with a plain summary and a single quote or code block starts
  folded. References in the summary stay plain. The comment stays outside the fold. Examples written
  in inline code remain literal and other raw HTML remains escaped.
- A document path in a history or thread opens a [discussion](ref:hub/extensions/comms/client/home.ts#discussion)
  over the current place. The path in a document thread's header opens the document with its top-level
  discussion. Switching threads within it keeps the document mounted, including an HTML page's sandboxed
  frame. The same Messages mount draws its home or thread, with its own cursor and composer.
  The dialog sizes the discussion with a split. Documents and attached images share its saved width in
  `tower.store`, separate from the message list width. Double-clicking the grip restores the default.
  A nested link replaces the dialog contents, keeping the original opener. A heading puts its title into the home
  composer. An attached image uses the same dialog with its thread and replies directly to the attaching message.
- *Attachments are paths in the text.* A file pasted, dropped or picked into a Messages composer waits there, drawn
  and removable, across navigation for the page’s lifetime. An image opens in the same zoom frame before send,
  from its local URL, without a discussion until it has a message. On send, Messages keeps it in the comms extension’s tower-wide collection
  `comms.attachments` ([[collections]]) through `collection/create`, and the message's text names it by its path,
  markdown's image for an image and a link for any other file
  ([`attachmentLine`](ref:hub/extensions/comms/client/model.ts#attachmentLine)). The fact keeps one shape and every
  reader, on any runtime, reads a path; Messages draws an image or link whose path is in that collection from the
  tower (`/collection/_tower/comms.attachments/<id>`). Consecutive images share a preview row. A single image keeps its proportions within the column width and half the
  conversation pane height. A pair shares one height within the same limit, with widths proportional to the images.
  Three or more use square previews that wrap. Each is a button that opens the full image in a tower dialog with pan and zoom. Other attachments are
  named links. Messages leaves
  every other path as markdown drew it, since the page reads no file outside a route. The collection, not
  `upload`'s temp folder, because a message outlives what the OS clears there. A send the tower refuses keeps what
  it already kept, so sending again writes no second copy. An attachments field on the post was rejected: a second
  shape of message every reader would have to learn, for what a path already says.
- Messages draws the head of the place being read (a channel, a document, the direct messages, Messages for you) as one
  row across the top, over the list and the open thread, so resizing the split between them never moves it; the
  thread keeps its own small head in its pane. In each conversation list, the date sticks at the top of its day
  group until the next group reaches it. The channel head's edit button opens a dialog prefilled with the
  current name and about. Saving calls `messaging/describe` with the channel number; a refusal stays in the dialog
  alongside the typed fields ([`mount`](ref:hub/extensions/comms/client/home.ts#mount)). Follow and Following say
  what following does in their tip: new posts come to the user; a channel's still count as unread without it while
  the Inbox keeps marks, and a document stays among Documents while followed. After each worker's name and time come
  the badges extensions give it, drawn as the page draws them, less those marked `usual` (the default role), so a
  coordinator or a reviewer stands out among plain workers without opening a card, whose hover card says them all.
- Messages with reactions show the Add reaction button beside the chips. It opens the message's reaction picker
  from that button. The message actions can also open the same picker. The picker's row is the user's recent emoji,
  then a fixed eight, then More. The recent ones are the last four distinct emoji of the user's own `react` facts
  outside the eight ([`recentOf`](ref:hub/extensions/comms/client/emoji.ts#recentOf)), read back from the end of
  `messaging/facts` once per page. The live subscription catches up from the page cursor across
  mounts and reconnects, while each view keeps its own cursor for changes to the conversation. They are derived, never stored, so they are
  the same on every renderer and device. More opens every emoji (Unicode's, up to the version the supported systems
  draw), searched by name and CLDR keyword ([`sectionsOf`](ref:hub/extensions/comms/client/emoji.ts#sectionsOf)),
  from `emoji.json`, which ships with the comms client and is read from the tower when More is first pressed, or
  when a recent emoji needs its name (`npm run tool:emoji-data` writes it; a country's flag has `flag` among its
  keywords). The search box keeps the focus while the arrow keys move through the grid
  ([`movedTo`](ref:hub/extensions/comms/client/emoji.ts#movedTo)), so typing and choosing need no Tab; Enter reacts.
  The fact takes any emoji, so the picker needs nothing from the core.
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
- *Thread search.* Since 2.170 `messaging/threads` and `tower m threads` list [threads by latest message](ref:hub/src/messaging/fold.ts#recentThreads)
  time, breaking ties by message number. Bare digits put the thread of that post or reply first, then match
  text too. Prefixing the number with `m` selects its thread alone. Text matches anywhere in a thread, ignoring case. An exact home and a participant (author, explicit addressee or inbox
  owner, excluding mere followers) narrow the search. The count precedes the limit. Each request
  [reads each needed month once](ref:hub/src/messaging/log.ts#messageReader) so searching many messages never
  reloads a file per message. Only returned rows need names.
- *Activity.* Since 2.165 `messaging/activity` pages by number over a worker's sent and reached messages
  (clearing changes nothing), a direct pair or a thread. The in-memory index carries the message time for
  half-open time windows. Each message includes its reached parties, full thread size and the same document data as history.
  Since 2.172 each reached party that cleared the message carries when (`clearedAt`): the fold keeps, per message and
  worker, the time of the reply, ack, reaction or label that took it out of their pending
  ([`clearedAt`](ref:hub/src/messaging/fold.ts#clearedAt)). It is derived from the log like the rest of the index, so
  a Brief can say "cleared 5:59 PM" without anything new stored.
  A worker's activity is read from the fold's index of the messages each worker wrote or was reached by
  (`involved`), not a walk of every message, since an open Brief reads it again as messages touching its worker
  arrive.
- *`tower m`.* Its words are data ([`MESSAGING_WORDS`](ref:hub/src/messaging/words.ts#MESSAGING_WORDS)) parsed by the
  CLI's word machinery ([[cli-words]]), each one call ([`requestOf`](ref:hub/src/messaging/words.ts#requestOf)), its
  reply printed with times in the machine's zone and how long ago. `reply` acks the message it answers when it is
  pending, unless `--keep`. A send whose answer never comes back says "Send unconfirmed. Check `tower m sent` before
  sending again. A second send may post twice." and never resends; one the tower refused the connection for says
  nothing was sent. `tower m` alone or with `--help` lists the words, then once what holds for every word: the
  refusals any of them can meet, and how to see what waits for the user (`pending --worker @user`) or whether a
  message still waits with someone. `tower home` names how many messages the leaver still has pending: they stay. Workers learn it from one brief line
  ([`MESSAGING_LINE`](ref:hub/src/shared/launch.ts#MESSAGING_LINE)) and the
  [`tower:messaging` skill](ref:hub/src/mod/skills/messaging/SKILL.md).

[`test/messaging.test.ts`](ref:hub/test/messaging.test.ts) replays fixture logs: who a message reaches as follows come
and go, a torn last line cut at open, a session that ended while the tower was down retired once with its follows,
and the writer's state equal to a cold fold of what it wrote.

**Alternatives considered.**
- *An extension owning a stream.* Fails the three points above: every other extension would depend on one, its
  appends can't be checked against state, and each post would rebuild the board.
- *A system stream through `appendFact`.* No check-then-append and no cut: a complete line that lost its newline
  becomes a fact once the next append adds one, after its writer was told it failed.
- *A daemon of its own, like the jobs daemon.* A job's end must be written by what outlives the tower; a message is
  written only while someone is asking the tower to write it, so the tower is enough, and its port is the lock.
- *A header line.* A torn first line would then break the whole log; every line carries `n` and `at` instead.
- *Storing the index.* It is folded; a checkpoint of a closed month in `cache/` may come later, as a cache.

**Impact.** A fourth log beside `sessions/`, `jobs/` and `streams/` ([[logs-are-facts]]), with the tower as its one
writer. Tidy lists its closed months with the system's streams. API 2.105 adds its verbs, reads and the `unsettled`
code, and `messaging` is reserved; 2.106 adds following and retiring; 2.107 its live view, `tower.messaging`,
extensions reaching it by its own names and `Caller.of`. 2.109 adds a party's `live`, the reads' `names`, and the follow target with its name on `follow` and `unfollow`'s answers. 2.110 adds the author's follow (`followed` on a post's or reply's answer) and the user's direct message to a worker. 2.123 makes a reaction clear the message from its writer's pending, past reactions included; no shape changes. 2.134 adds labels: the `label` and `unlabel` facts and verbs, and a message's `labels` as read.
