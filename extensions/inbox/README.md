# Inbox

One list of what waits on the user and what is new to them, cleared on one device and cleared on every other.

## What it adds

### The board

`board.x.inbox.items`, the Inbox but the extensions' asks, and `card.x.inbox.unread`, a worker's turns the user hasn't
read. A renderer reads the whole Inbox with `inboxOf(board)` from `/x/inbox/inbox.js`, which adds the extensions' asks
(`board.asks`) after the workers' waits. Each item has `t`, `key`, `at` (epoch ms) and `subject`, the subject opening it
shows:

| `t` | What | Needs the user |
| --- | --- | --- |
| `ask` | a worker waits on an answer or a screen (`key`: the wait's) | yes |
| `failed` | a worker's turn failed | yes |
| `offer` | an extension asks (`key`: the ask's) | yes |
| `stranded` | a worker on duty stopped while nobody meant it to | yes |
| `answer` | a worker's turns past the user's mark: `unread` of its `turns` | no |
| `shown` | a document a worker showed after the user last saw it | no |
| `note` | the newest note, `n` by `author`, on a live review thread, by someone other than the user | no |

`needsYou(item)` tells the two apart. The phone draws it as its Inbox tab.

### The marks

Seeing a worker, reading its answers and clearing an item are facts in the extension's system stream `marks`, so every
renderer on every device reads the same marks. A renderer calls `seenCall(card)` (`inbox/seen {session, turns}`) when
the user opens a worker, the turns it showed them, and `doneCall(items)` (`inbox/done {keys}`) for Done: an answer is
done by reading its worker's answers, what it showed staying news until it is seen. `clearCall(board, news)`
(`inbox/clear {workers, notes}`) clears the news the viewer saw at once: every worker in it seen up to the turns they
saw, in one fact, and every review note in it done, in another; a turn or a note that came after, and what needs the
user, stays. An extension's ask leaves by its own
actions, so `done` refuses one. The first start writes the baseline, every worker then on the board seen and every
review note done, so the Inbox starts with only what waits on the user.

### The CLI

`tower x inbox list` prints the Inbox, `!` on what needs the user, each item's key last; `tower x inbox done <key>...`
and `tower x inbox seen --session <id> --turns <n>` mark it, `tower x inbox clear --workers '<json>' --notes <key>...` clears the news a list gave, from `clears` in `GET /inbox/list`. `GET /inbox/list` answers the same as JSON.

## Add it

It ships with the tower and runs unless `"extensions": { "inbox": { "off": true } }`. Review notes come in while the
bundled reviews extension runs.
