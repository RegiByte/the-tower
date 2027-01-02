---
{
  "reviewed": "2027-01-02",
  "type": "decision",
  "name": "A reviewer is a worker hired in a fork of the author's checkout",
  "summary": "Any worker's card offers Review, the reviews extension's `reviews/hire`: a spawn in a new worktree forked from a snapshot of the author's checkout (uncommitted work included), started on the extension's `reviews:review` skill; the reviewer reads the author's goal and diff, runs checks in its own copy, leaves one note per finding on the author's thread, and stops after one round. The pair is logged at its spawn: its `of` field, and the crew edge and hiring exemption reviews' launch contributor gives; a worker that logged none of them is no reviewer, whatever its prompt.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-10-06",
  "refs": [
    "hub/src/worktrees.ts#fork",
    "hub/src/worktrees.ts#snapshot",
    "hub/src/tower/spawning.ts#spawnCut",
    "hub/src/shared/api.ts",
    "hub/extensions/reviews/server.ts#launch",
    "hub/extensions/reviews/server.ts#unreviewable",
    "hub/extensions/reviews/server.ts#ofCard",
    "hub/extensions/reviews/server.ts#pinnedRefusal",
    "hub/extensions/reviews/server.ts#readsFork",
    "hub/extensions/reviews/server.ts#alsoReviewing",
    "hub/extensions/reviews/client/rounds.ts#hiredOf",
    "hub/extensions/reviews/server.ts#settleReviewer",
    "hub/extensions/reviews/extension.json",
    "hub/src/bridge/board.ts#withReports",
    "hub/extensions/reviews/client/reviews.ts#reviewerOf",
    "hub/src/shared/worker-details.ts#pairLineOf",
    "hub/extensions/reviews/skills/review/SKILL.md",
    "hub/extensions/reviews/skills/threads/SKILL.md",
    "hub/src/directory.ts",
    "hub/renderers/page/index.html",
    "hub/renderers/page/page.js",
    "hub/extensions/tower3d/renderer/src/acts.ts#KEY",
    "hub/extensions/tower3d/renderer/src/seating.ts#seatsOf",
    "hub/extensions/tower3d/renderer/src/desk.ts#makeVisitor",
    "hub/extensions/tower3d/renderer/src/life.ts#carryIn",
    "hub/extensions/tower3d/renderer/src/life.ts#carryChair",
    "hub/scripts/sandbox.ts"
  ],
  "links": [
    { "to": "review-rounds", "verb": "writes", "carries": "one note per finding and a closing verdict, in the round of the author's checkout" },
    { "to": "tower-cuts-worktrees", "verb": "uses", "carries": "a fork: a cut from a snapshot of a checkout" },
    { "to": "extensions", "verb": "uses", "carries": "the reviews extension's `reviews/hire`, its `of` spawn field and launch contributor" },
    { "to": "agents-have-every-capability", "verb": "follows", "carries": "any worker can hire a reviewer, its own included" }
  ]
}
---
**Problem.** Reviewing a worker's work meant the user reading the Changes pane alone, or prompting a second
worker by hand, with no shared context and nowhere for the findings to go. The flow people expect: a worker
writes, and a second one reviews it before anyone merges.

**Why.** The pieces existed: worktrees cut by the tower, the Changes read, `tower agent` for the author's goal,
review threads for findings ([[review-threads]]), and every verb in every worker's hands
([[agents-have-every-capability]]). What was missing was where the reviewer works, how it is started and paired,
and how its findings reach the author.

**How.**
- *A fork, not the author's checkout.* A reviewer that runs tests writes caches and builds; in the author's
  worktree that collides with the author still working there. `spawn {cut: {from: <checkout>}}`
  ([`fork`](ref:hub/src/worktrees.ts#fork)) cuts a new worktree in every repo of the project, each started from a
  [`snapshot`](ref:hub/src/worktrees.ts#snapshot) of the source checkout: its HEAD with every staged, unstaged and
  untracked file on top, committed from a copy of its index (`GIT_INDEX_FILE`, dated no later than the real one so a
  same-second edit isn't read as clean: [`copyIndex`](ref:hub/src/private-index.ts#copyIndex)), so the author's index,
  files and refs are never touched. Each branch records the base the source's work counts from (`againstFor`), so the fork's
  Changes start as the author's did at the snapshot, plus `towerFork` (the snapshot) and `towerFrom` (the checkout).
  Origin is fetched first, as for a cut (else `offline`); nothing is pushed. The fork is a general primitive: trying an alternative from another worker's state
  takes the same call.
- *Tidy knows a fork.* A fork's snapshot is the source's work, so only commits made on top of it count as unpushed;
  a fork with none is [[absorbed]], `removable` once its reviewer stops, and Tidy deletes its branch. A reviewer that
  committed a failing test leaves its fork `at-risk` until the user decides.
- *The verb.* The reviews extension's card fold offers Review on each card, the action
  `['reviews/hire', {project, of: callsign}]` in `board.adds`, once it has a conversation, when every dir of its floor is
  a git repo (`floor.git`) and its checkout's work goes on (`card.checkoutState` live: a fork needs the checkout, and
  work that landed has nothing left to review), unless it is itself a reviewer
  ([`unreviewable`](ref:hub/extensions/reviews/server.ts#unreviewable)). `reviews/hire {project, of, by?, tell?}` refuses
  with the same reason, else spawns `{cut: {from: <author's checkout>}, skill: {name: 'reviews:review', args: '<CALLSIGN> [tell]'},
  x: {reviews: {of: <CALLSIGN>}}}`, a hire when `by` is given. Workers run it as `tower x reviews review <CALLSIGN> [--tell]`, a verb of its own over the same function, its caller the hirer. Both take `tower hire`'s launch options and pass them to the spawn as given, validated there as a hire's: `runtime`, `model`, `effort`, `callsign`, the named `argv` `command`, and other extensions' spawn fields in `x` (`--x '{"roles": {"role": "reviewer"}}'`). What a review means stays its own: the floor (the author's), the fork, the skill and `x.reviews.of`; `cwd`, `cut`, `prompt`, `project` (on `review`) or an `x.reviews` given are refused as `invalid`, naming why ([`pinnedRefusal`](ref:hub/extensions/reviews/server.ts#pinnedRefusal)). A reviewer runs on any runtime: the spawn names the skill, and the runtime words it, a slash command on Claude and a sentence elsewhere ([[extension-skills]]). The skill is the extension's, `reviews:review` among its `skills`; the core's card has no `review` verb and the
  mod ships no review skill.
- *The skill* (`extensions/reviews/skills/review/SKILL.md`): read the goal (`tower agent`), the thread so far, and the diff
  (`git diff <towerBase>...HEAD` in the fork, the same change the author's Changes pane shows); run the project's
  checks if cheap; review against the goal and the project's stated rules (those its CLAUDE.md or AGENTS.md name,
  the tower's own [[principles]]), a breach a finding naming the rule, and whether the change reaches every place its content appears, per the PR's Surfaces lines ([[surface-parity]]); prove what it can with a test committed in the fork. It never edits the
  author's checkout, never pushes, and uses its own sandbox root and port for anything shared.
- *Findings are notes.* One `tower x reviews note --on <author's checkout> --at repo:path:lines` per finding, its body led by a
  severity (**bug**, **risk**, **nit**) and a category, with a concrete failure scenario; then a closing note with the
  verdict (**ship**, **fix first**, **rethink**) naming the commit reviewed, what was run, and the snapshot reviewed. Anchors on a checkout your
  own worktree forked are quoted from your fork, the version read, so the Reviews tab marks them "changed since" once
  the author moves on.
- *Delivery* is messaging's addressing ([[review-rounds]]). Without `tell`, the reviewer's notes are addressed to its
  hirer (a worker, else the user), who forwards them with `tower x reviews send <CALLSIGN>`. With `tell`, which the
  hire records as the reviewer's `x.reviews.tell` fact, they are addressed to the author's side on duty. Either way
  they wait in pending. A send is one reply in the round, `to` the target, carrying the notes the target hadn't had as
  message refs; its text names the target's lead to report to once they are answered (its `reportsTo`: its crew lead,
  otherwise its hirer), and the send copies that lead when the notes hold the sender's own verdict, so the lead knows
  the review is in even if the author stalls. A lead on the author's side gets this implicit copy only when
  `addressees` includes it: a successor sending its reviewer back after its own verdict leaves the stopped author
  out. An explicit `--cc` still reaches that author. An author hiring its own reviewer passes `tell`. The author, once it has
  answered the notes, reports to its lead what changed and whether the work is ready (the `reviews:threads` skill).
- *A hire.* `tower x reviews review` calls `reviews/review`, which shares `reviews/hire`'s function, with the calling worker as `by`, a spawn with `hire` like `tower hire`, so the tower logs
  `tower.hire` in the hirer's log and the reviewer's card names who hired it; the floor's hiring limits never refuse a
  review ([[hiring-limits]]): reviews' launch contributor ([`launch`](ref:hub/extensions/reviews/server.ts#launch))
  returns `exempt: ['hiring']` and `reportsTo: <CALLSIGN>` on a spawn whose `of` is set (never on a resume or a fork),
  logged as `tower.exempt` and `tower.reports-to` before the worker starts ([[extensions]], [[crews]]).
- *A review on another checkout.* A successor that took a lane over in a worktree of its own still answers to
  the pull request's checkout, whose round holds the review. `--on <checkout>` (`on` on `hire` and `review`) names
  it. The reviewer forks the worker's own checkout as ever, and its `on` fact (`tower.x.reviews.on`, logged at its
  spawn) makes that checkout its card's thread: its default for `thread`, `note`, `verdict` and `resolve`, the
  checkout a `send` to it names, the one its moved-crew mail points to, and the one its verdict settles its crew edge
  on ([`settleReviewer`](ref:hub/extensions/reviews/server.ts#settleReviewer)). It still reads and quotes from its
  fork there ([`readsFork`](ref:hub/extensions/reviews/server.ts#readsFork)). The hire writes itself on that round, as
  its hirer and addressed to nobody: a message whose reviews field `hired` (the reviewer, the worker it reviews by
  worker key, that worker's worktree) only the hire verbs write
  ([`hiredOf`](ref:hub/extensions/reviews/client/rounds.ts#hiredOf), by where reviews' code wrote it, [[review-rounds]]). The round read puts each worker
  a hire names on the round's author's side ([[review-rounds]]), so the successor's answers settle findings there and
  its own verdict can't clear its pull request. The side is read from the round, never from a card's part: the cards a
  round read gets are the core's, and a reviewer leaves the board. A name git doesn't know on the
  author's floor is refused.
- *Direct hires.* A custom brief with `tower hire x.reviews.of <CALLSIGN>` establishes the same crew edge.
  Without a snapshot fork, reviews takes the checkout from the author's card by the session `reportsTo` names,
  including through resumes. A role alone identifies no author. If the author's card is missing on that floor,
  the worker must name the checkout explicitly.
- *One round, and re-checks when sent back.* The reviewer stops after delivering. Its verdict names the head it read,
  so fixing its notes in new commits leaves the head without a ship ([[landing-rule]]). The reviewer stays on duty
  after its verdict until its author goes home, so the author sends it back (`tower x reviews send <REVIEWER>`), and it
  re-checks only the commits since the head it named, which its fork reaches through the refs its worktree shares with
  the author's (`git range-diff` skips a rebased commit whose patch is unchanged), then posts a verdict on the new head
  (the `reviews:review` skill's *Sent back*). The rule doesn't change: every patch that lands was read by a reviewer, the
  earlier ones in its first verdict and the fix-ups in its re-check. A reviewer gone home means a fresh review: a new
  fork from a new snapshot. Running `review` again while a reviewer is on duty still hires, since a second,
  independent review (another model or runtime) is a real ask. Its answer names that worker's reviewers still on
  duty, each with the heads its last verdict read, and the `send` that has one re-check instead
  ([`alsoReviewing`](ref:hub/extensions/reviews/server.ts#alsoReviewing)). It doesn't pick one: a checkout can
  hold several pull requests, each with its own reviewer, and the heads say which read this work. The threads skill
  gives both paths.
- *A review outlives its author.* The launch contributor gives the reviewer's crew edge `stays` ([[crews]]), so when its
  author is sent home, by the user, by its hirer or by itself, before the verdict, `send-home` moves the reviewer up to
  the author's own lead instead of ending it, and its notes still land in the author's round. Authors hand off mid-review, and
  a reviewer ended with its author was rehired from scratch. Its verdict (`reviews/verdict`, a field of its message that [[landing-rule]] counts) on its author's checkout makes the verb call `crew/move` to its current lead without `stays` ([`settleReviewer`](ref:hub/extensions/reviews/server.ts#settleReviewer)), so a reviewer done with its review goes home
  with whoever it reports to. A move up a crew is seen by the extension's board trigger
  ([`movedReviewers`](ref:hub/extensions/reviews/server.ts#movedReviewers)), which mails the new lead, copying the
  reviewer, once per move, read from the edge (a new session where the old edge stayed, logged by `crew/move`) and never
  from `reportsTo`, which a resumed lead also changes: whose work it reviews, whom it reports to now, and the `send … --cc <lead>` that delivers the verdict
  to both. The author is read from the reviewer's `of` fact, never the moved edge
  ([`ofCard`](ref:hub/extensions/reviews/server.ts#ofCard)), so its thread, badge and default checkout stay. An
  author with no lead takes its reviewer home, as do a crash or a lost session, which have no send-home: the reviewer
  then stays until its lead's own exit or `tower m retire`.
- *The pair is logged.* The reviewer's `of` fact (`tower.x.reviews.of`) names its author at its spawn, and the crew edge
  by reviews names the same callsign (a fork carries the fact and no edge). That edge is the card's `x.reviews.of`
  ([`ofCard`](ref:hub/extensions/reviews/server.ts#ofCard),
  read by [`reviewerOf`](ref:hub/extensions/reviews/client/reviews.ts#reviewerOf), the reviews client's); the core's card has no
  field of its own for it. The crew edge gives `card.crew` and `card.reportsTo`, and the fork's git record gives `card.worktree.from`. The card
  fold adds the badge "reviews MARCO-87", which the tower page, the worker card, Messages beside the reviewer's name and Tower 3D's desk panel draw among the card's badges; Tower 3D draws
  [`pairLineOf`](ref:hub/src/shared/worker-details.ts#pairLineOf) ("reviews MARCO-87"), given the callsign
  `reviewerOf` reads, on the desk's name tag. `tower agents` and `tower agent` say the crew edge, "in MARCO-87's crew, by
  reviews" ([`withReports`](ref:hub/src/bridge/board.ts#withReports) gives the card's `reportsTo` from it). The words `tower whoami` and the card say include "exempt from hiring limits by
  reviews".
- *Known by its facts alone.* A worker whose launch logged no `tower.x.reviews.of`, `tower.exempt` or
  `tower.reports-to` reads as a plain worker, whatever its first prompt says: no `x.reviews.of`, no crew edge by
  reviews, no hiring exemption. The core never reads a prompt to find a reviewer.
- *In Tower 3D the reviewer sits beside its author* at the author's desk, on a notebook whose lid shows its
  terminal ([`makeVisitor`](ref:hub/extensions/tower3d/renderer/src/desk.ts#makeVisitor)), all where the desk dressing's slots
  place them ([[desk-dressing]]): its chair at `reviewer`, turned as that slot is, its notebook at `reviewer_notebook`, its subagents standing
  on the floor at `visitor_<n>`; which desk it sits at is derived like every seat ([[workstations]]). It brings that
  chair: coming, it rolls it in ahead of it from the elevator and sets it down at its seat
  ([`carryIn`](ref:hub/extensions/tower3d/renderer/src/life.ts#carryIn)); going home, it stands up from it and rolls it ahead
  of it the whole way into the elevator, where it stands deeper in the car than the reviewer
  ([`carryChair`](ref:hub/extensions/tower3d/renderer/src/life.ts#carryChair)).

**Alternatives considered.**
- *A review that also takes a prompt or a cut.* Composition over optionality: a review is a spawn plus the fields it
  pins, and the raw `spawn` is there for anything else. Pinned fields are refused, never dropped, so a caller learns
  what the review owns.
- *The skill's slash command as every runtime's prompt.* opencode and Codex run no such command. Before extensions
  gave every runtime their skills, an opencode reviewer started so failed to load the skill, globbed the tower's own
  source for `SKILL.md` and reviewed from it: it worked by luck, and such runtimes were refused until 2.82.
- *The reviewer works in the author's worktree.* Sees exactly the author's files, but its tests and builds write
  there while the author works. Rejected after the user's comment on the draft.
- *A worktree on the author's branch.* Misses uncommitted work, which the Changes pane includes, and `cut` only
  takes bases on origin.
- *`git stash create` for the snapshot.* It refreshes the real index and can take `index.lock` while the author
  runs git; the copied index touches nothing.
- *The reviewer `SendMessage`s the author.* Lands mid-turn, outside the composer, invisible on the board. `submit`
  reaches the author as a prompt the user sees in its terminal.
- *Claude's `/code-review` alone.* No goal, nothing kept. The skill may use it for the bug hunt.
- *Agents iterate until the reviewer approves.* Cost and drift are unbounded with nobody watching; rounds stay one
  request each.
- *A ship covers later commits that only answer its notes.* Saves the re-check, but no code can tell such a commit from
  any other, so patches would land that no reviewer read.
- *A fresh reviewer for each fix-up.* Reads the whole change again for a one-line fix, and was what authors did: four
  reviewers for two small pull requests.
- *Tower 3D: the reviewer at its own desk, with a clipboard or a ribbon naming the author.* Reads as two workers
  who happen to share a word.
- *Gate Review on `floor.bases`*: a fork needs no base on origin, so floors of local repos would lose it; `floor.git`
  says what the fork needs.

**Impact.** API: `spawn.cut.from`; `reviews/hire` and `floor.git` (1.95); the review verbs' launch options (2.6), on every runtime (2.82). Git: branch records `towerFork` and
`towerFrom`; a fork's exposure counts only commits beyond its snapshot. Board: `card.x.reviews.of`, `card.crew`,
`card.exempt`, `card.worktree.from`, the Review action. The reviews extension's `skills`: `review` and `threads`. Its words `review` and `send`.
