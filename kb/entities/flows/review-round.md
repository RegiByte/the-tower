---
{
  "reviewed": "2027-01-02",
  "type": "flow",
  "name": "Review round",
  "summary": "One review end to end: a worker (or the user) hires a reviewer in a fork of the author's checkout, the reviewer writes its notes as a messaging round at the checkout's home, addressed to the author's side (with tell) or to its hirer, who forwards them, and the author answers each in the same round.",
  "in": "tower",
  "involves": ["tower-mod", "tower-server", "host-daemon", "system-root"],
  "refs": [
    "hub/extensions/reviews/server.ts#workerOf",
    "hub/extensions/reviews/server.ts#hireReviewer",
    "hub/src/tower/spawning.ts#hired",
    "hub/extensions/reviews/server.ts#unreviewable",
    "hub/extensions/reviews/server.ts#launch",
    "hub/src/tower/spawning.ts#spawnCut",
    "hub/extensions/reviews/server.ts#writeRound",
    "hub/src/worktrees.ts#fork",
    "hub/src/worktrees.ts#snapshot",
    "hub/extensions/reviews/skills/review/SKILL.md",
    "hub/extensions/reviews/skills/threads/SKILL.md"
  ]
}
---
```mermaid
sequenceDiagram
  participant A as author's Claude
  participant M as [[tower-mod]] (tower command)
  participant T as [[tower-server]]
  participant H as [[host-daemon]]
  participant R as [[system-root]]
  A->>M: tower x reviews review <CALLSIGN> [--tell]
  M->>T: POST /reviews/review {of: CALLSIGN, tell?}, as the caller
  T->>T: reviews: finds the author (workerOf), the caller is the hirer
  T->>T: reviews: tower/spawn {cut: {from: checkout}, skill: reviews:review <CALLSIGN> [tell], x: {reviews: {of}}, by, hire: true}
  T->>T: reviews' launch: reportsTo CALLSIGN, exempt hiring, so the limits skip it
  T->>T: fork: a worktree per repo from a snapshot of the author's checkout
  T->>H: spawn in the fork, its facts first (tower.x.reviews.of, tower.exempt, tower.reports-to), started on the review skill
  T->>H: fact tower.hire {id: reviewer} in the hirer's log
  H->>R: h event in the hirer's log
  Note over H: the reviewer reads the goal and the diff, runs checks in its fork
  H->>T: reviewer: tower x reviews note --finding bug --at repo:path:lines (one per finding)
  T->>T: reviews: messaging/post at the checkout's home (the round's root), then messaging/reply, x.reviews via reviews/note
  T->>R: messaging log: to the author's side on duty (tell) or the reviewer's hirer
  H->>T: reviewer: tower x reviews verdict <ship|fix first|rethink> <sha>...
  T->>H: tower.wake in the addressee's log; its runtime takes the notice and reads tower m pending
  Note over T: without tell, the hirer forwards: tower x reviews send <author>, one reply in the round with message refs
  A->>T: tower x reviews note --re m<n> (one answer per finding)
  T->>R: messaging log: a reply, reaching the note's writer
  Note over A: when hired: tells its hirer what changed and whether it is ready
```

- **Who starts it.** Any worker with `tower x reviews review <CALLSIGN>` (the extension's `review` verb, which hires
  as its caller), or the user from the card's Review, the reviews extension's action (`reviews/hire`). It is offered only when the worker has a conversation, is no reviewer itself, its checkout's
  work goes on and every dir of its floor is a git repo
  ([`unreviewable`](ref:hub/extensions/reviews/server.ts#unreviewable), which `reviews/hire` refuses with). The
  action's call has no `tell`: the reviewer's notes are then addressed to the user, who forwards them. `tower x reviews review ... --tell` swaps the prompt for one that makes the reviewer send them itself. The
  verb finds the author on the floor it names, else on any floor or among the cards the board leaves out
  ([`workerOf`](ref:hub/extensions/reviews/server.ts#workerOf), [[board-archive]]). An author off the board is refused,
  naming its resume: a reviewer's crew edge needs its author's card on the board.
- **The fork, the pair and the thread** are [[reviewer]]'s and [[review-threads]]': the reviewer works in a fork of
  the author's checkout ([`fork`](ref:hub/src/worktrees.ts#fork); a failed spawn rolls the cut back,
  [`spawnCut`](ref:hub/src/tower/spawning.ts#spawnCut)), the pair is logged at its spawn ([`launch`](ref:hub/extensions/reviews/server.ts#launch)), and notes are
  written through the reviews verbs ([`writeRound`](ref:hub/extensions/reviews/server.ts#writeRound)). The hire itself is a fact
  ([[hire]]), never refused by the hiring limits ([[hiring-limits]]).
- **Delivery is messaging's addressing** ([[review-rounds]], [[messaging-log]]): every note waits in its
  addressees' pending, the tower's notice waking them ([[messaging-wakes]]). A reviewer hired with `tell` addresses the
  author's side on duty; one hired without it, its hirer (the user for the card's Review), who forwards with
  `tower x reviews send <CALLSIGN>`: one reply in the round, `to` the target, carrying the notes it hadn't had as
  message refs, naming whom to report to once they are answered. An answer from the author's side is a reply and
  reaches the note's writer.
- **One round.** The reviewer stops after delivering. An author that fixes notes after the verdict sends it back with
  `tower x reviews send <REVIEWER>`, and it re-checks the commits since and gives a verdict on the new head ([[reviewer]]);
  once it has gone home, a re-review is a new hire. The author answers with
  `tower x reviews note --re m<n>`; a message once dealt with is marked `resolved` (`tower x reviews resolve m<n>`).
- **The loop closes at the hirer.** When the author was hired, the send carrying the reviewer's verdict copies the
  author's lead by itself (`reviews/send`). For a lead on the author's side, the copy follows the same addressing
  rule as a note from the sender ([[review-rounds]]), and the author, once it has answered every note, reports to its hirer what changed and whether the work
  is ready: a round reaches only whom it addresses (the `review` skill and the `reviews:threads` skill). The reviewer reports to its author, so sending the author home sends it too once it has
  given its verdict ([[crews]]); before that, it moves up to the author's lead ([[reviewer]]); the round ends with its generation of work, and nothing is filed.
- **Failure.** `tower x reviews review` fails when the hire is refused, saying which of those is missing, or when the
  tower is down. A send to a recipient off the board needs the checkout named (`--on`); mail to one off duty or not
  running says it waits.
