---
{
  "type": "decision",
  "name": "Messaging activity and clear times",
  "summary": "Activity includes sent and received messages even after a recipient clears them, with the first clear time derived per recipient.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-22",
  "reviewed": "2026-12-23",
  "refs": [
    "hub/src/messaging/fold.ts#cleared",
    "hub/src/messaging/fold.ts#labelsChanged"
  ]
}
---
- A message reaches [[messaging-reach|its recipients]]. Its `ack` clears only its author's pending, in the same line, so a reply and its acks publish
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
- *Activity.* Since 2.165 `messaging/activity` pages by number over a worker's sent and reached messages
  (clearing changes nothing), a direct pair or a thread. The in-memory index carries the message time for
  half-open time windows. Each message includes its reached parties, full thread size and the same document data as history.
  Since 2.172 each reached party that cleared the message carries when (`clearedAt`): the fold keeps, per message and
  worker, the time of the post, reply, ack, reaction or label that took it out of their pending
  ([`clearedAt`](ref:hub/src/messaging/fold.ts#clearedAt)). It is derived from the log like the rest of the index, so
  a Brief can say "cleared 5:59 PM" without anything new stored.
  A worker's activity is read from the fold's index of the messages each worker wrote or was reached by
  (`involved`), not a walk of every message, since an open Brief reads it again as messages touching its worker
  arrive.

**Impact.** API 2.123 makes a reaction clear the message from its writer's pending, past reactions included; no shape changes. 2.134 adds labels: the `label` and `unlabel` facts and verbs, and a message's `labels` as read.

See the [[messaging-log|fold]], [[messaging-documents|document data]] and [[comms-reactions|reaction picker]].
