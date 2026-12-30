---
{
  "reviewed": "2026-12-30",
  "type": "flow",
  "name": "Review round",
  "summary": "One review end to end: a worker (or the user) hires a reviewer in a fork of the author's checkout, the reviewer leaves notes on the checkout's thread, delivers a pointer to them, and the author answers each note on the same thread.",
  "in": "tower",
  "involves": ["tower-mod", "tower-server", "host-daemon", "system-root"],
  "refs": [
    "hub/extensions/reviews/server.ts#workerOf",
    "hub/extensions/reviews/server.ts#hireReviewer",
    "hub/src/tower/spawning.ts#hired",
    "hub/extensions/reviews/server.ts#said",
    "hub/extensions/reviews/server.ts#unreviewable",
    "hub/extensions/reviews/server.ts#launch",
    "hub/extensions/reviews/client/reviews.ts#sendText",
    "hub/extensions/reviews/client/reviews.ts#givesVerdict",
    "hub/extensions/reviews/client/reviews.ts#unseenBy",
    "hub/src/tower/spawning.ts#spawnCut",
    "hub/extensions/reviews/server.ts#append",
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
  H->>T: reviewer: tower x reviews note --on <checkout> --at repo:path:lines (one per finding)
  T->>R: reviews/append: the next n on reviews/<checkout>.md
  H->>M: reviewer (with tell): tower x reviews send <CALLSIGN>
  M->>T: POST /reviews/send {to: author, cc?: [hirer]}, as the caller
  T->>T: reviews: messaging/post {home: author's inbox, text: sendText(...), to: cc, and the hirer on a verdict}, as the reviewer
  T->>H: tower.wake in the author's log; its runtime takes the notice and reads tower m pending
  A->>T: tower x reviews note --on <checkout> --re <k> (one answer per note)
  T->>R: reviews/append
  Note over A: when hired: tells its hirer what changed and whether it is ready
```

- **Who starts it.** Any worker with `tower x reviews review <CALLSIGN>` (the extension's `review` verb, which hires
  as its caller), or the user from the card's Review, the reviews extension's action (`reviews/hire`). It is offered only when the worker has a conversation, is no reviewer itself, its checkout's
  work goes on and every dir of its floor is a git repo
  ([`unreviewable`](ref:hub/extensions/reviews/server.ts#unreviewable), which `reviews/hire` refuses with). The
  action's call has no `tell`: the reviewer's notes then wait on the thread for the user, who sends them from the
  Reviews panel. `tower x reviews review ... --tell` swaps the prompt for one that makes the reviewer send them itself. The
  verb finds the author on the floor it names, else on any floor or among the cards the board leaves out
  ([`workerOf`](ref:hub/extensions/reviews/server.ts#workerOf), [[board-archive]]). An author off the board is refused,
  naming its resume: a reviewer's crew edge needs its author's card on the board.
- **The fork, the pair and the thread** are [[reviewer]]'s and [[review-threads]]': the reviewer works in a fork of
  the author's checkout ([`fork`](ref:hub/src/worktrees.ts#fork); a failed spawn rolls the cut back,
  [`spawnCut`](ref:hub/src/tower/spawning.ts#spawnCut)), the pair is logged at its spawn ([`launch`](ref:hub/extensions/reviews/server.ts#launch)), and notes are
  appended only through [`reviews/append`](ref:hub/extensions/reviews/server.ts#append), the reviews extension's verb. The hire itself is a fact
  ([[hire]]), never refused by the hiring limits ([[hiring-limits]]).
- **Delivery is mail.** [`sendText`](ref:hub/extensions/reviews/client/reviews.ts#sendText) is one line naming the notes
  new to the target ([`unseenBy`](ref:hub/extensions/reviews/client/reviews.ts#unseenBy)) and how to read and answer them; it
  is posted at the author's inbox ([[messaging-log]]) and waits in its pending, the tower's notice waking it
  ([[messaging-wakes]]), whatever the author is doing. To a hired
  author it ends with whom to report to once the notes are answered: its hirer (`card.hiredBy`).
  An author can also send answers back with `tower x reviews send <REVIEWER>`. The recipient's default thread
  determines the checkout and its new notes, so both directions use the author's thread even for a direct hire.
- **One round.** The reviewer stops after delivering. An author that fixes notes after the verdict sends it back with
  `tower x reviews send <REVIEWER>`, and it re-checks the commits since and gives a verdict on the new head ([[reviewer]]);
  once it has gone home, a re-review is a new hire. The author answers with
  `tower x reviews note --on <checkout> --re <k>`; a note once dealt with is resolved by a note marking it
  (`reviews/resolve`, `tower x reviews resolve <k>`), so it no longer counts as new ([[review-threads]]).
- **The loop closes at the hirer.** When the author was hired, the send carrying the reviewer's verdict copies the
  author's hirer by itself (`reviews/send`, [`givesVerdict`](ref:hub/extensions/reviews/client/reviews.ts#givesVerdict)), and the author, once it has answered every note, reports to its hirer what changed and whether the work
  is ready: the thread alone reaches no one who isn't reading it (the `review` skill and the `reviews:threads` skill). The reviewer reports to its author, so sending the author home sends it too once it has
  given its verdict ([[crews]]); before that, it moves up to the author's lead ([[reviewer]]); once the checkout's work lands, [[tidy]] files the thread.
- **Failure.** `tower x reviews review` fails when the hire is refused, saying which of those is missing, or when the
  tower is down. A send to a recipient off the board needs the thread named (`--on`); mail to one off duty or not
  running says it waits.
