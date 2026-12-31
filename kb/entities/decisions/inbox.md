---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "Inbox: what waits on the user and what is new to them, a bundled extension over a system stream of marks",
  "summary": "The bundled inbox extension derives the user's Inbox from the board: a worker's ask or failure, an extension's ask and a stranded worker first, then a finished worker's answer (the core's, ended by opening the worker anywhere), and documents shown since it was seen, newest first. A review note is a messaging message, so it reaches the user as any thread's message does, as their pending mail. The only state it keeps is the user's marks, as facts in its own system stream (a worker seen, its answers read, an item done), so every renderer on every device reads the same; renderers write them through its verbs and read the Inbox from its board part and its client module.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-04",
  "refs": [
    "hub/extensions/inbox/extension.json",
    "hub/extensions/inbox/server.ts",
    "hub/extensions/inbox/marks.ts#step",
    "hub/extensions/inbox/marks.ts#baselineOf",
    "hub/extensions/inbox/inbox.ts#itemsOf",
    "hub/extensions/inbox/inbox.ts#clearingOf",
    "hub/extensions/inbox/retention.ts#forgottenOf",
    "hub/extensions/inbox/retention.ts#homeAt",
    "hub/extensions/inbox/client/inbox.ts#inboxOf",
    "hub/extensions/inbox/client/inbox.ts#doneCall",
    "hub/extensions/inbox/client/inbox.ts#homesSeenOn",
    "hub/extensions/inbox/client/inbox.ts#homeSeenCall",
    "hub/extensions/comms/client/model.ts#unreadIn",
    "hub/extensions/inbox/client/inbox.ts#muteCall",
    "hub/extensions/inbox/client/inbox.ts#closeCall",
    "hub/extensions/inbox/client/inbox.ts#isClosed",
    "hub/extensions/inbox/inbox.ts#mailItemsOf",
    "hub/extensions/inbox/inbox.ts#mailSubjectOf",
    "hub/extensions/inbox/inbox.ts#withMail",
    "hub/extensions/phone/renderer/inbox.js",
    "hub/src/shared/extensions.ts#BUNDLED"
  ],
  "links": [
    {
      "to": "extensions",
      "verb": "uses",
      "carries": "a system stream with a reduce, verbs and a read with CLI words, card and board folds, a client module"
    },
    {
      "to": "logs-are-facts",
      "verb": "follows",
      "carries": "seeing a worker, reading its answers and clearing an item are logged as what happened; the Inbox is derived"
    },
    {
      "to": "pins",
      "verb": "uses",
      "carries": "a pinned worker's items, and a pinned document's, outlive the retention, read from the pins extension's board part"
    },
    {
      "to": "viewer-prefs",
      "verb": "follows",
      "carries": "marks are the user's across devices, so not in tower.store, which is one browser's"
    },
    {
      "to": "renderer-is-disposable",
      "verb": "follows",
      "carries": "every renderer and the CLI reach the Inbox and its marks the same way"
    }
  ]
}
---
**Problem.** On a phone there is no terminal and no tabs: the user needs one list of what waits on them and what is new
since they last looked, and clearing it on one device has to clear it on every other. `tower.store`, where viewer state
lives ([[viewer-prefs]]), is one browser's `localStorage`, so marks there never cross devices.

**Why.** Seeing a worker and clearing an item are things that happened, so they are facts in a log ([[logs-are-facts]]),
and the Inbox is derived from them and the board. It is one want, so it is an extension ([[extensions]],
[[renderer-is-disposable]]), bundled so the phone can stand on it, and the stream is its own, so the core keeps three
kinds of state.

**How.**

- **The store** is the system stream `marks`: `s` workers seen up to some of their turns, at the fact's time; `a`
  workers' answers read up to some turns, when they were last seen left as it was; `d` items done, by key
  ([`step`](ref:hub/extensions/inbox/marks.ts#step)). A worker is keyed by its first session, so a mark survives a
  resume; a mark never lowers its turns. The first fact ever written is the baseline
  ([`baselineOf`](ref:hub/extensions/inbox/marks.ts#baselineOf)), every worker then on the board seen, written by the server's start when the stream is empty: without it, "nothing marked" has to mean
  "read up to now", and now slides forward so nothing is ever unread.
- **Places of messaging seen**: `h` facts mark a place (a home every reader shares, a channel, a document's or path's
  home or a subject home, by the rule messaging's writer applies (`isSharedHome`), a home messaging holds threads at,
  as an extension's subject keeps its threads once that extension is off, or `@<worker key>` for the direct messages
  with a worker, each as `messaging/history` takes it) seen up to a message's number; a mark never
  moves back, and there is one per place, never one number for all of messaging. The first `h` fact is their baseline,
  holding no place, written by the server's start when the stream has none: a message written before it is no news,
  so a tower that had messaging before the mark doesn't open with every channel unread. The board part carries them
  as `homes` ([`homesSeenOn`](ref:hub/extensions/inbox/client/inbox.ts#homesSeenOn)); `seen-home {home, through}`
  writes one, refusing a number past messaging's log
  ([`homeSeenCall`](ref:hub/extensions/inbox/client/inbox.ts#homeSeenCall)). Messages (`comms`) marks the place open
  in front of the user and counts what is new in each place's latest messages
  ([`unreadIn`](ref:hub/extensions/comms/client/model.ts#unreadIn)): messages by others past its mark and after the
  baseline. The Inbox lists none of it: what waits on the user there is already their pending mail.
- **Places muted**: `m` and `u` facts mute a place and unmute it (verbs `mute` and `unmute`,
  [`muteCall`](ref:hub/extensions/inbox/client/inbox.ts#muteCall)), folded into `homes.muted`. In a muted place
  nothing is news; what reaches the user there still waits, since muting decides only what counts as new and
  following what reaches them. Two facts, not one with a flag: each is what the user did.
- **Places closed**: a `c` fact closes a place up to a message's number (verb `close {home, through}`,
  [`closeCall`](ref:hub/extensions/inbox/client/inbox.ts#closeCall)), folded into `homes.closed`, a number that never
  moves back. A list that names places leaves one out while its latest message is at or before that number
  ([`isClosed`](ref:hub/extensions/inbox/client/inbox.ts#isClosed)), so it comes back on the next message written
  there, with no fact to reopen it. Its history and what waits there stay. Messages closes a direct conversation or a
  document this way; workers come and go, documents pile up, and a list of every place the user ever wrote in grows
  without end.
- **The derivation** ([`itemsOf`](ref:hub/extensions/inbox/inbox.ts#itemsOf)) is the board fold's: what needs the user
  is the core's ([`waitsOnYouOf`](ref:hub/src/shared/waits.ts#waitsOnYouOf), [[waiting-on-you]]), so the phone counts what
  the page counts: waits (`ask`, `failed`, key the wait's), then `stranded` workers on duty (key `stranded:<id>`), what
  the user dismissed on any device left out; then news newest first: `answer` (a finished worker, the core's
  `board.finished`, which the user ends by opening the worker anywhere: its unseen turns, key `answer:<worker>@<turns>`), and `shown` (shown after its worker was last seen). Each item has `t`, `key`, `id` (equal to `key`, so the board's changes diff the list item by item), `at` and `subject`, the subject opening it shows. A card fold gives
  `card.x.inbox.unread`, the unseen turns of a finished worker. The Inbox's own `s` and `a` marks no longer decide
  answers: the core's `marks/seen` does, so every renderer's Finished and the Inbox list the same workers; `a` facts
  already written are read as they are, and no new one is written.
- **The extensions' asks** (`board.asks`) are built beside the folds, so no board fold sees them:
  [`inboxOf`](ref:hub/extensions/inbox/client/inbox.ts#inboxOf) in `/x/inbox/inbox.js` adds them after the waits, as
  `offer` items. They leave by their own actions or `until`, so `done` refuses them.
- **The user's messages** are messaging's: the board carries what is pending for the user as `board.mail` (each one's
  first line, [[waiting-on-you]]), and the phone counts them from it. `messaging/pending` for `@user` reads the whole:
  [`mailItemsOf`](ref:hub/extensions/inbox/inbox.ts#mailItemsOf) makes each a `mail` item (key `mail:<m>`, its
  author, its words, its place by messaging's name for it, opening the subject that place is the home of, a
  checkout's review for a round's note, else its author's card), and [`withMail`](ref:hub/extensions/inbox/inbox.ts#withMail) puts them
  among what needs the user, after the asks and stranded workers. The `list` read joins them itself, and says so when
  messaging can't answer; a renderer reads the pending read and reads it again on each fact of `tower.messaging`. The
  phone's Inbox draws them in Messages' own view instead, under what needs the user, and only counts them. Done on one acknowledges it in messaging (`messaging/ack`, the user's call alone: a worker's would clear its own copy of a message that reached it too), which keeps
  what is pending: the Inbox writes no mark of its own for it, so `tower m pending` and the Inbox never disagree.
- **Verbs**: `seen {session, turns}`, the turns the viewer saw, writes only when it tells something new; `clear {workers}`
  clears the news the viewer saw at once ([`clearingOf`](ref:hub/extensions/inbox/inbox.ts#clearingOf)): every worker
  in it seen up to the turns they saw as one `s`, so a first look at a cluttered Inbox costs one press. Like `seen`, it
  takes what the viewer saw, so an answer that came while the confirm stood open stays; `list` answers `clears`, the input
  for what it lists, for the CLI; `done {keys}`
  marks an answer's worker seen in the core (`marks/seen`), what needs the user as the user's mark (`marks/dismiss`, the tower's stream
  `tower.marks`, read on every renderer as the board's `dismissed`), and the rest as `d`
  ([`doneCall`](ref:hub/extensions/inbox/client/inbox.ts#doneCall)); `d` facts written for needs before that are read as
  they are.
  It refuses as `not_found` a key no item of the Inbox has now (a typo, or an item gone since the viewer saw it: a
  renderer whose board is behind drops the item), except an answer's key while its worker has run those turns, through its resumes ([`answerHeld`](ref:hub/extensions/inbox/inbox.ts#answerHeld)), since
  the worker answering again moves the key on and the Done still means "read up to here".
  The read `list` (CLI word) prints the Inbox, `!` on what needs the user.
- **Retention.** Workers are temporary, so what one left doesn't wait forever: once a worker went home
  the core's `retention.finishedDays` ago (`board.finishedDays`, 3 by default), its answer is no longer finished, and
  what it showed leaves the Inbox
  ([`forgottenOf`](ref:hub/extensions/inbox/retention.ts#forgottenOf)). A worker went home when the user let it go,
  else when it ended, never while on duty ([`homeAt`](ref:hub/extensions/inbox/retention.ts#homeAt)). A worker pinned in the pins extension (`board.x.pins`,
  which the inbox `wants`) keeps its items; of a worker it forgets, a document pinned with it
  (`board.x.pins.shown`, by any session of its lineage and the target) keeps its showings (`Forgotten.kept`, by
  `shownKey`), while they are still news. It reads the cards of the workers gone home within the retention
  (`FoldCtx.cardsSince`, `CallCtx.cardsSince`) and single workers' cards (`card`), the archive's too, since most gone
  workers are off the board, so its cost follows the retention, not history: no fact is written, so it reaches what went
  home before it existed. What needs the user is never forgotten.
- **Review notes** are messages at a checkout's review home (`reviews.thread:…`), so they reach the user by messaging's
  one rule, as any thread's activity does: addressed to them, a reply to them, or in a home or thread they follow. They
  arrive as `mail`, and the Inbox keeps no case of its own for them. It once listed the newest note of every live
  review thread from the reviews extension's floor part, which no renderer drew, and listing them by their own rule
  showed the user workers' talk that wasn't meant for them.

**Alternatives considered.** Marks per browser in `tower.store` (built first, superseded: no crossing devices); a
server-kept viewer record (a fourth kind of state); marks as a collection file (bends what collections are); the core's
Inbox reading `x.reviews` (the first core module coupled to an extension's shape); a fold `adds` kind any extension feeds
(more API than one consumer needs today). For the user's messages, a board fold fed by messaging (every post reaching the user would rebuild the board), and a
Done mark of the Inbox's own beside messaging's ack (two stores saying whether one message still waits). For places
seen, `tower.store` (one browser's), and one global "read through" number (opening one channel would clear them all). For review notes, a case of their own read from the reviews extension's board part (a second rule beside messaging's
for who hears a message, and one that showed the user notes addressed to others). For forgetting, a test "the branch was absorbed" in place of a retention (reviewers' branches never land; absorbed-detection has gaps
of its own); a fact written when the retention passes (a rule derived on read needs none and covers the past).

**Impact.** The marks are the user's, not one renderer's: Done on the phone clears the desktop. Done on what needs the user and the page's
dismissal are one mark, the core's, so neither device's count differs from the other's. A worker that leaves the board and comes
back keeps its mark. Dropping the review case removed `clear`'s `notes` and the `note` item, a major of the
inbox's own version; `d` facts written for notes before then are read as they are and match no item.
