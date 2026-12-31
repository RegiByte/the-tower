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
    "hub/src/shared/launch.ts#MESSAGING_LINE",
    "hub/src/mod/skills/messaging/SKILL.md"
  ]
}
---
- *`tower m`.* Its words are data ([`MESSAGING_WORDS`](ref:hub/src/messaging/words.ts#MESSAGING_WORDS)) parsed by the
  CLI's word machinery ([[cli-words]]), each one call ([`requestOf`](ref:hub/src/messaging/words.ts#requestOf)), its
  reply printed with times in the machine's zone and how long ago. `reply` acks the message it answers when it is
  pending, unless `--keep`. A send whose answer never comes back says "Send unconfirmed. Check `tower m sent` before
  sending again. A second send may post twice." and never resends; one the tower refused the connection for says
  nothing was sent. `tower m` alone or with `--help` lists the words, then once what holds for every word: the
  refusals any of them can meet, and how to see what waits for the user (`pending --worker @user`) or whether a
  message still waits with someone. `tower home` names how many messages the leaver still has pending: they stay. The brief
  ([`MESSAGING_LINE`](ref:hub/src/shared/launch.ts#MESSAGING_LINE)) points to the
  [`tower:messaging` skill](ref:hub/src/mod/skills/messaging/SKILL.md).

The [[messaging-desk|desk]] serves the [[messaging-log|log]]. See [[messaging-reach|send previews]], [[messaging-threads|thread search]] and [[messaging-refs|what points at a key]] (`tower m refs`).
