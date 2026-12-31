---
{
  "reviewed": "2026-12-31",
  "type": "term",
  "name": "Waiting on you",
  "summary": "A session held by a screen (blocked) or a question (needs_input), or holding an answer or failure that nobody has typed into the session since it arrived, unless the answer is a hire's to its hirer's prompt while its hirer (or, once moved by a worker, its new lead) runs; on the board, one wait per such session, in the order to go to them.",
  "in": "tower",
  "refs": [
    "hub/src/bridge/status.ts#waitsOnSomeone",
    "hub/src/bridge/board.ts#withReports",
    "hub/src/bridge/life.ts#attentionOf",
    "hub/src/bridge/board.ts#waitingOrder",
    "hub/src/shared/waits.ts#transitions",
    "hub/src/shared/waits.ts#nextWait",
    "hub/src/shared/waits.ts#heededWaits"
  ]
}
---
[`waitsOnSomeone`](ref:hub/src/bridge/status.ts#waitsOnSomeone) decides from the log that a session waits; typing into
the session ends an answer's or a failure's wait. A `watching` session ([[watching-status]]) never waits: something it
started will wake it. Nor does a `leaving` one's outcome, as it goes home when its turn ends; its screens and questions still wait ([[leave]]). Whom it waits on is the board's: an answer is read by whoever asked, so a hire's answer to its
hirer's prompt (`promptBy` on its latest conversation) waits on its hirer while the hirer runs, or, once a worker moved
it under another lead with `crew/move` (its crew edge names `movedBy`, [[crews]]), on that lead while it runs. The card
then has `waiting: false` and `waitsOn` (that worker's current card and callsign), its status word says "waiting on
<CALLSIGN>", and it leaves `board.waiting`, the rings, N and the counts. A screen, a question or a failure of a hire still
waits on you (only someone at its terminal answers those), as does its answer once that worker stops running, or to a
prompt you typed it. Either way the card's attention ([`attentionOf`](ref:hub/src/bridge/life.ts#attentionOf)) is
`needs` for a screen or a question, `broken` for a failure, `ready` for an answer (decision [[attention-list]]). `board.waiting` lists one **wait** per waiting card
([`waitingOrder`](ref:hub/src/bridge/board.ts#waitingOrder)): `reason` (`blocked`, `asks`, `failed`, `done`, ranked
in that order, then by the longest wait), `since` (the card's `enteredAt`), `detail` (the screen's kind, or the tool it
asks to run), on an `asks` wait `ask` (`permission`, `question` or `plan`) and `call`, the tool call it asks about (the
first of its asks, the one on screen, [[log-reductions]]), with `asked`, that call as what it asks, an edit's or a
write's texts left to the call's read (decision [[ask-by-keys]]), and `key`, `id@since`, which names that one wait: the worker's next wait has another (decision
[[attention-list]]).

What renderers do about waits is shared (`src/shared/waits.ts` and `src/shared/rings.ts`, gathered in `cards.ts`), so every renderer acts on the
same events:

- [`transitions`](ref:hub/src/shared/waits.ts#transitions)`(prev, next)`: the waits that began and ended between two
  boards, nothing on the first board a renderer sees. Notifications, rings and pulses key on it.
- [`nextWait`](ref:hub/src/shared/waits.ts#nextWait)`(waits, visited, here)`: N and ⌥J go round the waits (and the
  policies' offers after them, [[attention-list]]), each once a round, skipping the worker you are at.
- [`waitsOnYouOf`](ref:hub/src/shared/waits.ts#waitsOnYouOf)`(board)`: what waits on you, the one derivation every
  renderer counts and draws (the page's Waiting on you and desk, the phone's Inbox, the board summary). **Needs** are
  what holds until you act: waits other than `done`, the extensions' asks and offers, workers stranded on duty, and
  `board.mail`, the messages pending for you in messaging, each with its thread's home: the page's row for one written
  at a subject's home (a checkout's review) names that subject as messaging does and opens it. **Finished** is `board.finished`
  ([`finishedOf`](ref:hub/src/bridge/board.ts#finishedOf)): a worker's answer you haven't seen, worth a look, nothing
  stuck, drawn apart and not counted. Typing into the worker ends its `done` wait, and opening it on any device marks
  it seen (`marks/seen`, fired by the shared attention machine on the page and in Tower 3D, by `seenCall` on the
  phone): whichever comes first ends it. A worker you started that went home within `retention.finishedDays` (3) keeps
  its unseen answer there, its card on the board, so its last report isn't missed; a hire's goes to its hirer, and
  what any gone worker said before the marks' first fact is no news. `needsCount` is the count every surface shows.
- Snoozing a worker holds its answers back until a time the user picks, or until it needs them: its `done` wait and its
  finished entry, and, under a snooze with a time, what held it (a question, a screen, a failure, a stranding) by the
  time it was snoozed, so a snoozed question waits till later and is asked again, notified and rung, as the snooze ends;
  a snooze until it needs the user holds back only answers. What holds it after the snooze is heeded as ever
  ([`snoozedKeys`](ref:hub/src/shared/waits.ts#snoozedKeys)). It is the user's on every device, a fact in `tower.marks`
  (`marks/snooze`, `marks/wake`), and the board's `snoozed` lists the snoozes standing as it is built
  ([`snoozedOf`](ref:hub/src/bridge/board.ts#snoozedOf)), so a snooze ends by the clock with nothing written: the tower
  publishes once more at the first one's end ([`snoozeEndsAt`](ref:hub/src/bridge/board.ts#snoozeEndsAt)).
  `dismissedOn` leaves out what a snooze holds back with the dismissals, so counts, N, rings, notifications and the
  Inbox agree. Every renderer offers the same choices (an hour, three, tomorrow morning, until it needs you), turned into
  a time in the viewer's own time zone ([`snoozeUntil`](ref:hub/src/shared/snooze.ts#snoozeUntil)): a worker's row and
  head on the page and in Tower 3D, its ⋯ sheet on the phone, `tower x inbox snooze` for workers.
- Dismissing (✕) a wait, an ask or a stranded worker takes it out of your way until the worker waits again
  ([`heededWaits`](ref:hub/src/shared/waits.ts#heededWaits)): counts, N, rings, notifications, Tower 3D's lamps and
  edge arrows. It is the user's on every device, a fact the tower writes to its stream `tower.marks` (`marks/dismiss`,
  [[logs-are-facts]]), and the board's `dismissed` lists the keys still standing
  ([`withDismissed`](ref:hub/src/bridge/board.ts#withDismissed)). A notification another device dismissed closes. The
  ring setting stays the viewer's own: in `tower.store` (`waits.ring`: once, remind every `REMIND_MS`, off), with a sound for a
  question (a screen, a tool, a failure) apart from one for an answer ([`SOUNDS`](ref:hub/src/shared/rings.ts#SOUNDS), a score each renderer plays).
