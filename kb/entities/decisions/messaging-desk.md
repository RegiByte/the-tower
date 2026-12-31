---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "The messaging desk and live API",
  "summary": "The desk resolves callers and names against the live system and serves durable facts to every client.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-20",
  "refs": [
    "hub/src/messaging/desk.ts#messagingDesk",
    "hub/src/messaging/desk.ts#isSettled",
    "hub/src/messaging/reads.ts#MessagingReads",
    "hub/src/tower/spine.ts#messaging",
    "hub/src/tower/http.ts#httpServer",
    "hub/src/shared/api.ts#MESSAGING_VERBS",
    "hub/src/shared/api.ts#MESSAGING_QUERIES",
    "hub/src/tower/tower.js",
    "hub/src/tower/http-streams.ts#streamAt"
  ]
}
---
- *Served.* The [`messagingDesk`](ref:hub/src/messaging/desk.ts#messagingDesk) is the core resource
  [`core:messaging`](ref:hub/src/tower/spine.ts#messaging): closed until the [http server](ref:hub/src/tower/http.ts#httpServer)
  holds its port and opens it, the port being the writer's lock. Opening writes the retires the log lacks (the system
  has tracked every log by then); a log that can't be read whole leaves messaging `unavailable` ("Messages
  unavailable. Inbox incomplete: …"), the rest of the tower up. Until it is open a call answers `unsettled`, an error
  code meaning "the same call a moment later may succeed".
- *Its API* ([`MESSAGING_VERBS`](ref:hub/src/shared/api.ts#MESSAGING_VERBS),
  [`MESSAGING_QUERIES`](ref:hub/src/shared/api.ts#MESSAGING_QUERIES), [`MessagingReads`](ref:hub/src/messaging/reads.ts#MessagingReads)):
  `messaging/channel`, `describe`, `post`, `reply`, `ack`, `react`, `unreact`, `label`, `unlabel`, `follow`, `unfollow`
  and `retire` each write one fact (a post or reply can also write a separate [[messaging-reach|author follow]]); `pending`, `sent`, `activity`, `threads`, `thread/<m>`, `history`, `facts` (enriched with `root` and `home`, a message's with its `reach` by worker and reason as the fold kept it, filtered by a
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
  start ctx's `call`, captured at start. A message's `x.<cap>` is written only by `<cap>`'s own code, in the shape
  the place it runs at declares, and the message records that place as `as` ([[message-blocks]]). An extension catches up with the facts read from a cursor it stores, and
  derives what it already did from its own messages (`messaging/sent`), so a lost cursor never posts twice.
- *On the board.* The board carries what is pending for the user as `board.mail`, and each worker's pending messages
  counted by the home of their thread as `board.pending` (by worker key, a worker with none left out), read from the
  desk once per state its log holds ([`pendingCounts`](ref:hub/src/messaging/desk.ts#messagingDesk)): a card's badge
  for its mail at one home, such as a review's, is that home's count, the same number on every renderer, cleared as the
  worker answers or acknowledges it.
- *The live view* ([`live`](ref:hub/src/messaging/desk.ts#messagingDesk), `messaging/live` on the mux): the log's
  last `n` as a snapshot, then each fact once the writer has it durable
  ([`onWrite`](ref:hub/src/messaging/writer.ts#Writer)), enriched as the facts read gives it. It holds no backlog:
  a reader catches up from its own cursor through the facts read, which `tower.messaging` does
  ([`tower.js`](ref:hub/src/tower/tower.js)), again after a reconnect. A reader opens no board, so it is no viewer.
- *Callers.* A worker's call waits for its session to settle ([`isSettled`](ref:hub/src/messaging/desk.ts#isSettled): a
  conversation entered, or a Claude launch that resumes none; another runtime's resume isn't read from its argv, so
  its session settles only with its first conversation) and is refused `unsettled` when it doesn't, so `w` is never a guess; the user is `user`, an extension `x:<cap>`, and a slot's or board trigger's call its `of`'s.
  A home or addressee is named as `#channel`, `@CALLSIGN`, `@user`, a worker key, an absolute path (its document), or
  a home key. A callsign names its one holder on duty, else the one worker that ever held it, on or off duty
  ([`workerNamed`](ref:hub/src/messaging/desk.ts#messagingDesk)); only several holders with none or several on duty
  is ambiguous, and the refusal lists each holder as `@<key>` with its status. A name no worker ever held that is the
  configured user's (`user.name`, any case) is refused naming the fix, `@user`, since workers copy the name threads
  print ("reached RegiByte"). The design first resolved a callsign
  only to a holder on duty, so that mail to an off-duty worker named its key on purpose (M095). The cold critiques
  showed that costs a retry and a copied key when only one worker ever held the callsign, and that it refused
  even reading the history with a worker gone home; the user amended the rule on 2026-12-20. The send's answer
  still says a worker is off duty before anyone relies on it.
- *Names and availability.* The [desk](ref:hub/src/messaging/desk.ts#messagingDesk) derives one directory from all
  cards, archived authors included. It indexes the first card without a successor for each worker key, so a resume
  supplies the current name, duty and live state. A burst of thread reads shares that work. Every [[live-system]]
  change discards the directory immediately, even while retirement waits, and the next lookup builds it again.

**Impact.** API 2.105 adds its verbs, reads and the `unsettled`
code, and `messaging` is reserved; 2.106 adds following and retiring; 2.107 its live view, `tower.messaging`,
extensions reaching it by its own names and `Caller.of`. 2.109 adds a party's `live`, the reads' `names`, and the follow target with its name on `follow` and `unfollow`'s answers.

The [[messaging-log|writer]] opens before [[messaging-retire|retirement]] catches up. See [[messaging-documents|document reads]],
[[messaging-threads|thread search]], [[messaging-activity|activity]], [[messaging-cli|CLI words]] and [[comms-view|Messages]].
