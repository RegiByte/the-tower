# The API

Everything a renderer can do is an HTTP route on `http://127.0.0.1:<port>`. `tower api` lists every verb, read and
stream, one line each, `tower api <name>` prints one's schema, and `GET /schema` serves them all.

Since 2.161, `messaging/history` and `messaging/thread/<m>` give each message with repo paths in its text a
`documents` list. Each entry names the original `word`, its `home`, the `count` of posts and replies at that home
and `location` tagged by `t` as `hub`, `worktree` (with its owner's callsign in `owner`) or `gone`.
`tower m send` and `reply` accept `--ref ./plan.md`, appending the absolute path in backticks to the message.
For a worker, post and reply can return `worktreeOnly`, the absolute paths that need landing or copying to
the hub's notes before the worktree goes away. The CLI prints a warning for each after confirming the send.
Use `GET /messaging/documents?names=…` for other views. Pass absolute paths or `doc:` keys separated by newlines
and URL-encoded together. The answer's `documents` maps each repo name requested to the same fields except `word`.
Since 2.197, `GET /messaging/subjects?keys=…&links=…` names subjects for anything drawn outside a message:
subject keys and URLs, each newline-separated, answer `subjects` as a message read gives them, one per URL an
extension's `links` claim.
`GET /document/<project>/<repo>/<path>` serves the main copy first, then a worktree copy, oldest current session first.
Since 2.164, a worktree location includes its `checkout`. Pass `?checkout=<name>` to restrict the search after
a main checkout miss to that checkout. The batch read accepts `doc-copy:<checkout>/<project>/<repo>/<path>`.
A bare `doc:` key uses that same search. A path in a message or batch checks only the main checkout and the
worktree named by that path. Two paths can therefore share a count while reporting different locations.
A configured main checkout is readable even when no worker has used it. A worktree needs a current holder.
As with `GET /files/raw/<project>/<id>/<repo>/<file...>`, a copy must be a regular file of at most 50 MiB
inside that checkout after resolving links, excluding Git metadata. A hub link cannot reach into a worktree.
`gone` means the lookup found no readable copy.
A line and column suffix or heading fragment in prose stays in the word but is omitted from the discussion key.
Like the checkout browser, this read trusts local callers with repo files, including hidden and untracked files,
so workers can share drafts and ignored notes before committing them. A message is not required to read a file.
Since 2.171 the batch accepts explicit `path:` homes. Raw paths outside configured repos remain omitted
so callers can discover repo links in prose. An explicit `path:` home has a discussion
and count but no copy served by `/document`, so their location is `gone`.

Since 2.193, every read of messages gives each message that names a subject a `subjects` list: one entry per
subject its words' inline references (`[label](tower:<key>)`) and its sources (`refs`) name, each with its `key` (the
subject's, without a place), `kind`, `name`, `where` it is (`shown by RICK-15`, `in FRIDAY-84’s worktree`), `gone`
with why where it went away, and `open`, what a worker runs or reads to open it. It is derived when read and never
stored; a kind no running part of the tower knows is left out, so a reader draws its label. A subject key is
`<kind>:<rest>[#<place>]`, read by `subjectKey` of `/lib/board.js` (decision `typed-references`); the writer refuses a
key that doesn't read in either placement, never one whose subject is gone. `markdownHtml` draws an inline reference as
its words in a span carrying its key (`data-subject-ref`), which `linkSubjects` of `/lib/view.js` turns into a link
from the read's `subjects`; `sourcesHtml` draws the sources row.

`GET /messaging/participants?name=…` (2.171) accepts an absolute path (including outside repos),
a `doc:` or `path:` home, or a `doc-copy:` key, URL-encoded. It answers
`{ home, participants }`. Each participant has the usual `w`, `name`, `onDuty` and `live`, plus all applicable
`reasons` in priority order. The first applicable reason orders the participants.

- `holder` identifies the worker holding the named worktree, even when the hub has a copy. A bare home
  uses the checkout of the current readable copy.
- `first` identifies the first worker to show the file. Every worker who showed it also has `showed`.
- `wrote` includes authors of posts and replies in the shared discussion.

Off-duty workers include `goneAt` in epoch milliseconds. Use the worker key for identity across resumes and
callsign reuse. Reasons are evidence of participation and do not establish authorship.

- **Verbs**: `POST /<verb>` with a JSON body: `spawn`, `resume`, `submit`, `keys`, `kill`, `collection/create`,
  `tidy`, the config verbs (`config/add`, `config/append`, `config/set`, `config/remove`, with `GET /config`: one
  checked edit each, `docs/config.md`) and the rest, and the extensions' verbs by their names (`reviews/append`).
  Every POST carries the header `origin: http://127.0.0.1:<port>`; without it the tower answers 403, its guard against
  other web pages.
- **Prompts**: `submit` types after whatever the worker's composer holds and is queued while Claude works.
  `submit/at-prompt` submits only while the worker sits at its prompt with nothing in its composer, and never presses
  Enter once the worker moved: a composer for people calls this one. `submit/follow-up` is the same check while the
  worker works: the prompt goes into its runtime's own queue (Claude Code, opencode; `card.queued` lists it until the
  turn takes it in) or into its running turn at once (Codex), and at its prompt it sends as `submit/at-prompt` does,
  so a turn ending as it is called refuses nothing (since 2.192). Each answers once the runtime logs the prompt
  taken (or, for `submit`, the command it runs, such as `/clear`), and `not_taken` when nothing took it (something in the terminal holds the keyboard). Each says when it
  refuses in its schema. `interrupt` stops a working worker's turn by its runtime's interrupt keys, which the tower
  knows per runtime, and answers once the log shows the turn ended (since 2.192).
- **What waits on the user** (since 2.194): `waitsOnYouOf(board)` of `/lib/cards.js` is the one derivation
  every renderer draws. `needs` is what holds until the user acts: the workers' screens, questions and failures, the
  extensions' asks and offers, the workers stranded on duty, and `board.mail`, the messages pending for the user (each
  one's first line, and since 2.207 its thread's `home`, so a message at a checkout's review opens the review). `finished` is the workers whose answer nobody has typed into since. `needsCount` is the count to
  show, and `GET /board/summary` gives it as `needs`. A dismissal is the user's, not one device's: `POST /marks/dismiss
  {keys}` writes it to the tower's stream `tower.marks`, and the board's `dismissed` lists the keys still standing, which
  `waitsOnYouOf` leaves out. A wait's key names that one wait, so the worker's next wait comes back. A key nothing on the
  board has is refused `not_found`. A message leaves `mail` when it is acknowledged (`messaging/ack`). A snooze is the
  user's too (since 2.195): `POST /marks/snooze {session, until?}` holds a worker's answers back until `until`,
  or until it needs the user without one, and what held it by then; `POST /marks/wake {session}` ends it. The board's
  `snoozed` lists the snoozes standing, and `waitsOnYouOf` leaves out what they hold back (`snoozedKeys`).
- **Answering a waiting worker**: a worker blocked on a dialog is a `board.waiting` entry whose `ask` says what it
  asks (`permission`, `question`, `plan`) and whose `call` names the tool call. `/conversations/<id>/tool/<call>` reads
  what it asks as `ask`, one shape for every runtime (`AskCall` in `/lib/board.js`): draw from it, never from a
  runtime's own input fields. A question or plan whose input holds none has no `ask`: only its terminal can answer it.
  `POST /ask/answer {id, call, answer}` answers by keys into the dialog, the answer an intent; `POST /ask/trust {id}`
  trusts the folder, and the git repository it is in, on Claude's trust screen. "Always allow" is left to the terminal.
- **Which page the user is at**: a page names itself and its renderer on its board stream,
  `GET /board?viewer=<id>&renderer=<name>` (its own id, new on every load), and calls `POST /viewer/active {viewer}`
  when it gains focus and as the user acts. The board's `viewers` (`Board['viewers']` in `/lib/board.js`) then says the viewer
  the user acted on last (`active`), the one of each renderer (`last`), for what only one page should do (play a
  sound, speak), and the worker each has selected (`selected`, said with `tower.select(id)`). The tower holds them in
  memory and never logs them. `tower.js` does all of it for a page, as `tower.viewer`.
- **The worker selected on the tower page** is `board.viewers.selected?.[board.viewers.last?.page]`: undefined when
  nothing is selected, when no tower page is open, and while none has been acted on since the tower started (`last`
  comes from `viewer/active` alone). A consumer that wants an answer then can take the one entry of
  `viewers.selected` when it holds exactly one.
- **Worker directory** (since 2.183). `GET /board/workers` reads the current published board once as
  JSON. It includes `runtimes` and each floor's `id`, `name`, session ids (`sessions`), `onDuty` count and crew
  `rows` in reporting order. Each row has a `depth`, an `away` flag for a hire on another floor and a compact
  `card` with contact details and the same raw `status` as the board. Its `conversations` contains at most the
  latest prompt and answer. Use `statusName(card)` and `gistLine(card)` from `/lib/cards.js` for display.
  A session can belong to the floor even when it has no row.
- **Worker context** (since 2.183). `GET /board/workers/<id>` includes the
  worker's identity, runtime, floor, checkout paths, shelf, collection descriptions, config path and extension
  lines and guidance. A session absent from the board answers `not_found`.
- **A worker's timeline** (since 2.185). `GET /timeline/<id>` reads each session the worker ran as up to
  `<id>` from the logs, oldest first (`SessionTimeline` in `/lib/board.js`): its `id`, `startedAt`, each `status` it
  entered (`{at, status, blocked?}`, as the card's `status` and `enteredAt` read then, and a blocked worker's change
  of screen at the time it showed) and each change of its
  `context` use (`{at, percent}`), times in epoch ms. It replays what the board shows only as it stands now. `lost` is
  the tower's reading of liveness, not a fact of the log, so it never appears.
- **Server timings** (since 2.183). Read `GET /perf` before a workload and again within a minute.
  Each read extends observation for one minute. After that the monitor stops and the samples disappear.
  The reply (`ServerTimings` in `/lib/extension.js`) gives `since`, `until` and four independent rings, oldest
  first, with completion times `at` in epoch ms and durations in ms. Nothing is saved to disk.
  - `boards` keeps 128 successful builds including serialization when performed, with card count and UTF-8 message
    bytes before compression. The cause is the first trigger in a debounce window (`change`, `clock` or `client`),
    a new `listener`, or a `direct` build without serialization (`bytes: null`).
  - `folds` keeps 512 extension totals by id and source (live board or archive), included in build or archive time.
  - `requests` keeps 256 matched HTTP handler times by method and route template, grouping assets by directory.
    This measures stream setup for SSE (including the initial machine scan wait on `/board`) and excludes time waiting before the handler starts and network delivery.
  - `lag` keeps 60 one-second intervals of event-loop delay above the 10 ms sampling period (count, mean and peak).
  The bundled `perf` extension summarizes these samples with `tower x perf timings`.
- **Board-stream opens** (since 2.199). `GET /perf/streams` answers every `GET /board` and `GET
  /board/changes` opened since the tower started, oldest first (`StreamOpens` in `/lib/extension.js`). The tower keeps
  them from its start, unread or not, up to `kept` (512), and a restart forgets them. Nothing is saved to disk. Each
  open gives `at`, `stream` (`board` or `changes`), the `viewer` and `renderer` it named (null when none), `firstMs`
  from the open to its first event sent (the machine read and debounce it waited for) with `firstBytes` before
  compression (on a resumed stream, every change it was sent first), `resumed` (since 2.200: on a `GET
  /board/changes` opened with `since`, whether it was sent the changes since that board, else null), and `closed`: null while open, else `{at, by}`, `by` being `client` (the other end closed it: the browser, or a
  proxy in front of the tower, which reports a dead connection so after its own timeout), `tower` (the tower ended it) or `error` with the socket's `code` (the connection died). A page names a new
  viewer on every load, so a viewer's later opens are reconnects. The bundled `perf` extension summarizes them with
  `tower x perf opens`.
- **Reads**: `GET /board` (SSE: `{v, board}`, again on every change), `GET /board/changes` (the board as changes, which
  `tower.js` folds), `/board/summary` (the board once, as JSON cut down to how it stands: the health, each floor's
  counts and compact cards, every string a worker writes clipped; `?project=<id>` for one floor), `/renderers`,
  `/stats` (`Stats` in `/lib/stats.js`), `/changes/<id>`, `/conversations/<id>`, `/timeline/<id>`,
  `/archive/<project>` (the floor's cards the board leaves out, the board's `Card` shape), `/collection/…`,
  `/titles/…`, `/thumbnail/<id>/<path>`, `/landing`, `/origins`, `/patterns`, `/extensions`, and the extensions' reads
  (`/reviews/round/<project>`, `/policies/runs/<project>`). `/thumbnail` draws only on macOS and answers
  `unavailable` elsewhere: draw the type label, or read `/shown/<id><path>`. `/shown/<id><path>` answers
  `refused`, saying why, for a file the tower won't serve though a showing names it: no regular file (a FIFO, a
  device, a folder), a shown file whose path now leads elsewhere through a link, or an image a markdown report pulls in whose links lead out
  of the report's real folder or into something hidden there. What a shown html page pulls in is read with its links
  followed. A file gone is `not_found`. Every read and every file the tower serves (a renderer's, `/lib/`,
  `/design.css`) answers `HEAD` as it answers `GET`, without the body, since 2.186; a stream refuses it as
  `invalid`, since a reply to `HEAD` ends at its headers.
- **Resuming a board stream** (since 2.200). Every `GET /board/changes` event that brings a board, whole or
  as a change, carries `id: <run>.<version>`: `run` is new each time the tower starts, `version` moves with each board.
  A stream opened with `?since=<id>` of the board its reader holds is sent, as its first events, the changes from that
  board to the board now, each with its own id (one empty change, `{keys: {}}`, when it holds the board now), while the
  tower keeps them: it keeps the changes it sent, never more than one board's worth, and never across a restart. Else
  the first event is the whole board, as without `since`. `tower.js` passes the id of the board it holds on every
  reopen, so a page that comes back (a phone unlocked, a laptop woken) is sent what changed rather than the whole
  board, and it publishes the board once for events that arrived together. A reader of its own passes `since` the same
  way; one that ignores ids reads exactly the stream it read before. `Last-Event-ID` is not read: only the reader knows
  it still holds the board, as after a change that failed to apply.
- **Every event stream** (`/board`, `/board/changes`, `/mux` and the streams under it) opens with a `retry: 500`
  line, so a browser reconnects half a second after a drop, and carries a `beat` event (`event: beat`, empty
  `data:`) every 25 s, unless the client is still reading what was sent, since 2.192. A reader of plain messages reads past both:
  `EventSource.onmessage` never sees a named event, and a reader of its own takes only blocks with `data:` and no
  `event:`. `tower.js` reopens its streams itself, half a second after a drop and three after an error answer, so each
  reopen can name what the page holds. The beat keeps a proxy from dropping a quiet connection and says the stream is alive: `tower.js` closes and
  reopens a stream silent for a minute, which a socket that died without closing (a sleep, a lost network) would
  otherwise leave open and quiet, and tells `onBoardError` it lost the tower meanwhile. The minute's end gives
  the stream two more seconds, counted once the page runs, so a page that wakes from a freeze (a locked phone, a
  laptop asleep) reads the beats its socket held before taking it for dead.
- **Streams**: a session's screen, an interactive terminal, a shell (`screen/<id>`, `terminal/<id>`, `shell/<id>`),
  and the version of a file a read serves (`version/<read>`, such as `version/shown/<id>/<path>`), multiplexed on one
  connection, `GET /mux`. `tower.versions(read, fn)` hands `fn` `{t: 'version', modifiedAt}` as the watch begins and
  each time the file changes, `modifiedAt` null while it is gone: draw the read again on each. A shown html page
  changes with the module files bundled into it too. The tower watches the
  file's folder only while someone listens. Messaging as it is written (`messaging/live`, `MessagingMsg`) gives the
  log's last `n` as the watch begins, then each fact as it is written; `tower.messaging(after, fn)` hands `fn` every
  fact past your cursor `after`, in order and once each, reading `/messaging/facts` up to that `n` first and again after
  a reconnect. A post or reply fact carries `reach` (since 2.185): each worker it reached, by worker key, with
  why (`to`, `reply`, `inbox`, `direct`, `follow <home or thread>`), as the tower resolved it when it was written, so
  a reader need not fold the log from the start to know an audience. Keep the last `n` you handled as your cursor. Neither opens the board, so a page reading messages is no
  board viewer.
- **Errors** are data: `{t: 'error', code, message}`. Branch on `code` (`invalid`, `not_found`, `refused`,
  `unavailable`, `not_at_prompt`…, all of them in `/schema`'s `error`), never on `message`.

`GET /schema` serves every verb's input and reply, and the error, as JSON Schema, and every GET route as a read
(`reads`, keyed by name: its `path` with named params like `/screen/{id}`, its `kind`, `json`, `stream`, `page` or
`schema`, and its `query` as JSON Schema when it takes one), every core verb's stages as `flows`
([Flows](extensions.md#extensions)), and the shapes of the data each running extension writes as `shapes` (since
2.209, [the shapes of its data](extensions.md#extensions), one capability's at `/schema/shapes/<cap>`): a renderer or a script in any language learns the contract from the tower. A
read's reply has its type in `Tower['get']` of `/lib/client.js`, which `tower.get('<read>')` answers with.

The version is `major.minor`, the same on the board, `/schema` and `/tower.js`. An addition an older client reads past
moves the minor; a rename, a removal or a changed meaning moves the major, with a line in the release's notes saying
what to do. The tower makes a best effort to avoid majors.

**View state** (marks, a remembered tab, a viewer's preference) goes in `tower.store`: `tower.store.set(key, value)`,
`await tower.store.get(key)`, `tower.store.on((key) => …)`. It lives in the viewer's browser under keys every page
shares, the tower page included, so the files you mark viewed in one renderer are viewed in the next.
`tower.remember` and `tower.recall` keep one value for the page alone.

**The viewer's appearance** is `tower.prefs` (`Tower['prefs']` in `/lib/client.js` types each pref).
`tower.js` keeps it in the viewer's browser, shared by every page of theirs, and puts it on your page's root before it
paints, so a page that links `/design.css` and draws with its variables follows it with no code. A document you draw in
a frame without scripts takes it as `<html ${tower.prefs.attributes()}>`; a terminal takes its face and size with
`terminalFont` of `/lib/terminal.js`. Offer its settings with `prefSections` and `wirePrefs` of `/lib/settings.js`: a
setting the tower adds later reaches your popover with nothing to wire.

Which store, then: the **config** holds intent, the same in every browser (projects, the editor, the user's name); a
renderer's **`settings`** in the config hold that renderer's own art or behaviour (Tower 3D's cats); **`tower.prefs`**
holds how the viewer likes to read, across renderers; **`tower.store`** holds view state (marks, a remembered tab).

**Scripts and cron jobs are clients too.** Anything running as you may call every verb:

```sh
B=http://127.0.0.1:4317
curl -s -XPOST $B/spawn -H "origin: $B" -H 'content-type: application/json' \
  -d '{"project":"my-app","prompt":"Run the test suite and list the tests that fail."}'
# Node 24 can read one complete message from the board stream from any directory.
node --experimental-eventsource -e '
  const s = new EventSource(process.argv[1]);
  s.onmessage = e => { s.close(); console.log(e.data) };
  s.onerror = () => { throw Error("stream failed") };
  setTimeout(() => { throw Error("stream timed out") }, 15000).unref()
' "$B/board"
```
