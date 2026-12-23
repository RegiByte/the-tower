---
{
  "type": "decision",
  "name": "Messaging assignments, follows and cooldowns",
  "summary": "A retire ends the follows and cooldown override belonging to an ended assignment while preserving pending mail.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-20",
  "reviewed": "2026-12-23",
  "refs": [
    "hub/src/messaging/retire.ts#endOf",
    "hub/src/messaging/retire.ts#missingRetires",
    "hub/src/messaging/retire.ts#endsDue",
    "hub/src/messaging/retire.ts#retireOf"
  ]
}
---
- *Cooldown.* A worker sets its own interval with `messaging/set-cooldown` (API 2.159). The `cooldown` fact records
  seconds or null to reset. The fold keeps the latest override with its session so a retire sets `endsCooldown`
  only for an override made through the ending session. A later resume's choice survives. `messaging/cooldown`
  reads the effective interval and source. Only the choice belongs here, since [[messaging-wakes]] derives the
  deadline from the session logs and the current setting.
- *Assignment ends.* A session's end is evidenced by its log alone ([`endOf`](ref:hub/src/messaging/retire.ts#endOf)):
  an exit that is neither the host stopping nor a kill from outside, whatever its code, or the user letting it go. A
  host stop, a lost session or an outside kill is no evidence. Each evidenced end after the log's first fact gets one
  `retire` ([`missingRetires`](ref:hub/src/messaging/retire.ts#missingRetires)), whether the tower was up when it
  ended or reads it later, and it ends the worker's follows made by a session of its lineage up to it, computed when
  written ([`retireOf`](ref:hub/src/messaging/retire.ts#retireOf)): a follow a later resume renewed stays. Pending
  mail is never retired. The desk writes them at open and then on every change the system sees, asking each session
  only whether its end is due ([`endsDue`](ref:hub/src/messaging/retire.ts#endsDue)) and reading lineage only when
  one is, so a live end and one read at the next start give the same fact. A host stop strands a worker with its
  follows; `messaging/retire` (`tower m retire <worker>`) ends them by hand with `end: user`, refused while the
  worker's latest session is live, since that session's own end will.

The [[messaging-desk|desk]] records assignment ends in the [[messaging-log|log]]. They affect [[messaging-reach|future reach]].
