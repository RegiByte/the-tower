---
{
  "reviewed": "2027-01-02",
  "type": "decision",
  "name": "Messaging reach and direct conversations",
  "summary": "The desk resolves addresses at send time so the fold can reproduce the audience from the log alone.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-20",
  "refs": [
    "hub/src/messaging/fold.ts#reachOf",
    "hub/src/messaging/desk.ts#authorFollow",
    "hub/src/shared/mentions.ts#mentionsIn",
    "hub/src/messaging/desk.ts#addresseesOf",
    "hub/src/shared/markdown.ts#markdownMentions",
    "hub/extensions/comms/client/model.ts#mentionedIn",
    "hub/src/messaging/fold.ts#pairOf"
  ]
}
---
- A message reaches
  ([`reachOf`](ref:hub/src/messaging/fold.ts#reachOf)) each worker following its home or thread, each worker in its
  `to`, on a reply each worker in its thread's root message's `to` (with reason `to`, derived in `reachOf` from the
  messages already in the log with no new fact), an inbox's owner, the thread opener on an inbox reply, and the author of
  the message a reply answers; never its own author. A later reply's `--to` reaches that worker for that reply alone,
  not later replies; a worker on the root's `to` list still receives replies while off duty, waiting in its pending.
- *An author follows its thread.* At a channel, a document or a path, a worker that opens a thread follows it, and the
  user follows every thread they write in, opened or replied to
  ([`authorFollow`](ref:hub/src/messaging/desk.ts#authorFollow)): the desk writes the `follow` of `thread:<root>`
  right after the message, in the same synchronous step, so nothing is written between them, and the message's answer
  names it (`followed`). A worker's reply follows nothing, an extension follows nothing (it catches up from its
  cursor, and has no assignment to end a follow), and inbox replies already reach the owner and opener except the author. Reading, reacting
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
- *Mentions.* A mention in a message's text is an address, the same as `to`: an `@` at the start of a word, outside
  code and links, naming a callsign in capitals as minted (so `@node-24` stays a word), `user` or a worker key
  ([`mentionsIn`](ref:hub/src/shared/mentions.ts#mentionsIn), read by markdown's own lexer, so a code span, a fence
  or a link's words name a worker without addressing it). The desk resolves each
  one as it resolves `to`, when the message is sent, and writes the keys into the message's `to`, merged with those
  named there ([`resolveAddresses`](ref:hub/src/messaging/desk.ts#resolveAddresses)). One that names no worker, or several,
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

**Impact.** API 2.110 adds the author's follow (`followed` on a post's or reply's answer) and the user's direct message to a worker.

The [[messaging-desk|desk]] writes follows to the [[messaging-log|log]]. See [[messaging-retire|when follows end]] and [[messaging-activity|how recipients clear messages]].
