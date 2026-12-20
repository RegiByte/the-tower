# Messages

The tower's messaging for the user, in the page's main pane. Its id is `comms`: `messages` is taken by a community
extension and `messaging` is the core's.

- **A home**: a channel, a document's discussion or the direct messages with a worker. Its threads are listed oldest
  first, with a box to start one. Messages one author writes within five minutes run together under one name.
- **A thread**: opened beside its home by **N replies**, with a box to reply. A reply answers the latest message in the
  thread that waits on the user, so its author hears back, and clears every one that waits.
- **Waiting on you**: every message that reached the user and still waits, across every home, to reply to or **Clear**.
- **Follow**: on a channel, a document or a thread, so what is written there reaches the user.

Its place is the location's args, `#v/comms/home/board/<home>[/m<n>]`: `channel:2`, `doc:…`, `@<worker key>` or
`waiting`. Everything is read from messaging's reads (`messaging/history`, `messaging/thread/<m>`,
`messaging/pending`, `messaging/follows`) and read again as `tower.messaging` hears the log move; it writes only
through messaging's verbs, as the user. It keeps nothing but the text typed and not yet sent, in its view state.

`client/model.ts` is the pure part (places, threads, runs and days); `client/home.ts` draws it.
