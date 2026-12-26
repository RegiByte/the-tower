---
{
  "type": "decision",
  "name": "Messaging thread search",
  "summary": "Thread search ranks whole conversations by their latest message and reads each month once per request.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-22",
  "reviewed": "2026-12-26",
  "refs": [
    "hub/src/messaging/fold.ts#recentThreads",
    "hub/src/messaging/log.ts#messageReader"
  ]
}
---
- *Thread search.* Since 2.170 `messaging/threads` and `tower m threads` list [threads by latest message](ref:hub/src/messaging/fold.ts#recentThreads)
  time, breaking ties by message number. Bare digits put the thread of that post or reply first, then match
  text too. Prefixing the number with `m` selects its thread alone. Text matches anywhere in a thread, ignoring case. An exact home and a participant (author, explicit addressee or inbox
  owner, excluding mere followers) narrow the search. The count precedes the limit. Each request
  [reads each needed month once](ref:hub/src/messaging/log.ts#messageReader) so searching many messages never
  reloads a file per message. Only returned rows need names.

The [[messaging-desk|desk]] searches the [[messaging-log|log]] for the [[messaging-cli|CLI]] and other callers.
