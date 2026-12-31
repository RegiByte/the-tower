---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "Messaging from the command line",
  "summary": "Each tower m word maps to one call and distinguishes a refused connection from an unconfirmed send.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-20",
  "refs": [
    "hub/src/messaging/words.ts#MESSAGING_WORDS",
    "hub/src/messaging/words.ts#requestOf",
    "hub/src/messaging/words.ts#addressed",
    "hub/src/shared/launch.ts#MESSAGING_LINE",
    "hub/src/mod/skills/messaging/SKILL.md"
  ]
}
---
- *`tower m`.* Its words are data ([`MESSAGING_WORDS`](ref:hub/src/messaging/words.ts#MESSAGING_WORDS)) parsed by the
  CLI's word machinery ([[cli-words]]), each one call ([`requestOf`](ref:hub/src/messaging/words.ts#requestOf)), its
  reply printed with times in the machine's zone and how long ago. *Recipients after the home.* The free arguments
  right after `send`'s home, or `reply`'s message, that name someone are each a `--to`
  ([`addressed`](ref:hub/src/messaging/words.ts#addressed)): `@CALLSIGN`, `@user`, a worker key, or bare, the callsign
  of a worker on duty or the user's name, read from the board when a bare word is there to decide, never from a list
  kept apart. The first that names no one starts the text, and `--` ends them, so text that is only a callsign is still
  sendable. A bare callsign no one on duty holds is refused, naming `@CALLSIGN` (which reaches a worker off duty too)
  and `--`; a channel after the home is refused, since a thread opens at one home. One message to several is a home and
  a `to` list, which the post verb already took: nothing new reaches the log or the API, and the recipients after the
  first reach it as any `--to` does. `reply` acks the message it answers when it is
  pending, unless `--keep`. A send whose answer never comes back says "Send unconfirmed. Check `tower m sent` before
  sending again. A second send may post twice." and never resends; one the tower refused the connection for says
  nothing was sent. `tower m` alone or with `--help` lists the words, then once what holds for every word: the
  refusals any of them can meet, and how to see what waits for the user (`pending --worker @user`) or whether a
  message still waits with someone. `tower home` names how many messages the leaver still has pending: they stay. The brief
  ([`MESSAGING_LINE`](ref:hub/src/shared/launch.ts#MESSAGING_LINE)) points to the
  [`tower:messaging` skill](ref:hub/src/mod/skills/messaging/SKILL.md).

The [[messaging-desk|desk]] serves the [[messaging-log|log]]. See [[messaging-reach|send previews]], [[messaging-threads|thread search]] and [[messaging-refs|what points at a key]] (`tower m refs`).
