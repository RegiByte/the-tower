# Inbox

One list of what waits on the user and what is new to them, cleared on one device and cleared on every other.

## What it adds

### The board

`board.x.inbox.items`, the Inbox but the extensions' asks, and `card.x.inbox.unread`, a worker's turns the user hasn't
read. A renderer reads the whole Inbox with `inboxOf(board)` from `/x/inbox/inbox.js`, which adds the extensions' asks
(`board.asks`) after the workers' waits. Each item has `t`, `key`, `id` (the same as `key`, so the board's changes diff the
list item by item), `at` (epoch ms) and `subject`, the subject opening it shows:

| `t` | What | Needs the user |
| --- | --- | --- |
| `ask` | a worker waits on an answer or a screen (`key`: the wait's) | yes |
| `failed` | a worker's turn failed | yes |
| `offer` | an extension asks (`key`: the ask's) | yes |
| `stranded` | a worker on duty stopped while nobody meant it to | yes |
| `mail` | a message `m` pending for the user in the tower's messaging, by `author`, its `text` (`key`: `mail:<m>`) | yes |
| `answer` | a worker's turns past the user's mark: `unread` of its `turns` | no |
| `shown` | a document a worker showed after the user last saw it | no |
| `note` | the newest note, `n` by `author`, on a live review thread, by someone other than the user | no |

`needsYou(item)` tells the two apart. The phone draws it as its Inbox tab.

The user's messages are messaging's, not the board's, so no board part holds them: a renderer reads what waits for the
user (`GET /messaging/pending?worker=@user`, again on each fact `tower.messaging` hands it), makes them items with
`mailItemsOf(messages, cards)` and joins them with `withMail(inboxOf(board), mail)`, among what needs the user. Done
on one acknowledges the message in messaging; the Inbox keeps no mark of it.

### The marks

A worker's answers are the core's: an `answer` item is a finished worker (`board.finished`), and seeing it is the
core's mark (`marks/seen`, which a renderer calls through `seenCall(board, card)` of `/lib/cards.js` as the user opens
the worker), so the Inbox and every renderer's Finished list the same workers. What a worker showed, and clearing an
item, are facts in the extension's system stream `marks`, so every renderer on every device reads the same marks. A
renderer calls `seenCall(card)` (`inbox/seen {session, turns}`) when the user opens a worker, which marks what it
showed seen, and `doneCall(items)` (`inbox/done {keys}`) for Done: an answer is done by marking its worker seen in the
core, what it showed staying news until it is seen. `clearCall(board, news)`
(`inbox/clear {workers, notes}`) clears the news the viewer saw at once: every worker in it seen up to the turns they
saw, its answer in the core and what it showed in one fact, and every review note in it done, in another; a turn or a note that came after, and what needs the
user, stays. A renderer calls `muteCall(home)` and `unmuteCall(home)` to mute a place of messaging and unmute it, and
`closeCall(home, through)` (`inbox/close {home, through}`) to close one up to the latest message it drew there:
`isClosed(board, home, latest)` says the place stays out of the lists that name it, until a message past that number is
written there. An extension's ask leaves by its own
actions, so `done` refuses one. The first start writes the baseline, every worker then on the board seen and every
review note done, so the Inbox starts with only what waits on the user.

### Retention

Workers are temporary, so what one left behind doesn't wait forever: once a worker went home the core's
`retention.finishedDays` ago (`board.finishedDays`, 3 unless the config says otherwise), its answer is no longer
finished, and what it showed and its checkout's review notes leave the Inbox, whether or not its work landed. A checkout's notes stay while a worker that worked there is on duty or hasn't been gone that
long; a main checkout's always stay, and a topic thread's (`<callsign>-<topic>`) stay while its callsign's checkout's
do. A worker pinned with the pins extension keeps what it showed and its notes. Nothing is written: the rule is applied as the Inbox is derived, from
when each worker went home as its card says, so it reaches workers that went home before it existed. What needs the
user is never forgotten.

### The CLI

`tower x inbox list` prints the Inbox, the user's messages included, `!` on what needs the user, each item's key last, then the workers snoozed (`z`, until when); `tower x inbox done <key>...`
and `tower x inbox seen --session <id> --turns <n>` mark it, `tower x inbox clear --workers '<json>' --notes <key>...` clears the news a list gave, from `clears` in `GET /inbox/list`. `tower x inbox snooze <worker> [--for 3h | --until <time>]` and `tower x inbox wake
<worker>` snooze a worker for the user and wake it (the core's `marks/snooze` and `marks/wake`, since 1.%NEXT:inbox%): while it is snoozed, its
answer and what it showed stay out of the Inbox. `GET /inbox/list` answers the same as JSON.

## Add it

It ships with the tower and runs unless `"extensions": { "inbox": { "off": true } }`. Review notes come in while the
bundled reviews extension runs, and pins keep a gone worker's showings and notes while the bundled pins extension runs.
The retention is the core's `retention.finishedDays` (`docs/config.md`).
