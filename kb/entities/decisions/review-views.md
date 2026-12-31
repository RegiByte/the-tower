---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "Review views: a round drawn by Messages' own thread drawing",
  "summary": "Every surface that shows a review (a worker's Reviews tab on the page and the phone, Tower 3D's desk pane, a checkout's review thread, Messages at its review home) draws the round with the one thread drawing comms publishes at `/x/comms/thread.js`: findings and verdicts as quiet marks beside their writers, settled ones folded to a line, quoted lines as numbered code, earlier rounds one line each. A glance on `reviews.thread` says who wrote and who reviews it, whether its heads can land and how many findings it holds; the Reviews tab counts the worker's waiting messages at its review home; the composer writes findings and verdicts only through the reviews verbs.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-31",
  "refs": [
    "hub/extensions/comms/client/thread.ts#messageHtml",
    "hub/extensions/comms/client/thread.ts#repliesHtml",
    "hub/extensions/comms/client/thread.ts#resolvedFold",
    "hub/extensions/comms/client/thread.ts#MESSAGE_CSS",
    "hub/extensions/comms/contract.json",
    "hub/extensions/reviews/client/thread.ts#mount",
    "hub/extensions/reviews/client/thread.ts#mountThread",
    "hub/extensions/reviews/client/thread.ts#glance",
    "hub/extensions/reviews/client/thread.ts#tab",
    "hub/extensions/reviews/client/thread.ts#withoutVerdictLine",
    "hub/extensions/reviews/client/rounds.ts#countedVerdicts",
    "hub/extensions/reviews/extension.json",
    "hub/extensions/comms/client/home.ts#openHomeHtml",
    "hub/extensions/comms/client/side.ts#readSide",
    "hub/src/shared/references.ts#sourcesHtml",
    "hub/renderers/playground/scenes/review-round.js"
  ],
  "links": [
    { "to": "review-rounds", "verb": "follows", "carries": "the round, its fields and the landing read the views draw" },
    { "to": "comms-view", "verb": "amends", "carries": "Messages' thread drawing, published as a client module both draw with" },
    { "to": "surface-parity", "verb": "follows", "carries": "one render path hosted by every surface that shows a review" },
    { "to": "ui-model", "verb": "follows", "carries": "the glance as `board.glance` on the review's subject" }
  ]
}
---
**Problem.** Once a review became a messaging round ([[review-rounds]]), every screen that showed one still drew the
thread file: a worker's Reviews tab on the page and the phone, Tower 3D's desk pane and a checkout's review thread
showed an empty file while the round sat in messaging. Messages could show the round, but as a plain thread: nothing
said which messages were findings or verdicts, whether the work could land, or which notes were settled.

**Why.** A round is a messaging thread, so the drawing that already draws threads (avatars, labels, sources,
reactions, actions, touch menus) should draw it, and every surface should host that one drawing rather than keep a
copy in step ([[surface-parity]]). What reviews adds is only what a round means: which messages count, who is on each
side, and whether a head lands.

**How.**
- *One drawing.* Messages' message drawing lives in `extensions/comms/client/thread.ts`, served as
  `/x/comms/thread.js` and frozen in comms' contract: [`messageHtml`](ref:hub/extensions/comms/client/thread.ts#messageHtml)
  takes a parts object (`marks` beside the writer, actions, classes), [`repliesHtml`](ref:hub/extensions/comms/client/thread.ts#repliesHtml)
  nests a reply to a reply one level under the message it answers, and
  [`resolvedFold`](ref:hub/extensions/comms/client/thread.ts#resolvedFold) folds a message labelled `resolved` to one
  line that opens whole, the focus on it. Messages' own thread view calls the same functions, so a resolved message
  folds and a reply nests there too.
- *Quoted lines as code.* A `lines:` source's quote draws as code numbered from its first line
  ([`sourcesHtml`](ref:hub/src/shared/references.ts#sourcesHtml)), wherever sources are drawn.
- *The review view.* `reviews/thread` ([`mount`](ref:hub/extensions/reviews/client/thread.ts#mount) on a card,
  [`mountThread`](ref:hub/extensions/reviews/client/thread.ts#mountThread) on a `reviews.thread` subject, its place read
  from the key) reads `reviews/round` and `reviews/landing` and reads again on messaging facts at the home. Findings and
  verdicts are quiet marks beside their writer; a verdict that doesn't count (from the author's side, the user's ship)
  is dimmed and says "· doesn't count"; a hold the landing still counts though someone marked it resolved
  carries a "resolved · doesn't count" mark in place of Messages' plain label. Each such mark says why in the gate's
  own words (`keptHoldWhy` and the rule's reasons), in its accessible name and on a press, so a touch or a key reaches
  it as a hover does. A resolved finding, a hold its resolution withdrew, and a verdict a later counted
  one replaces in every repo it applies to fold to one line; which verdicts count is the landing rule's own
  `countedVerdicts`, so a hold the landing still counts is never folded. The line `reviews/verdict` opens a verdict's text with (`verdictLine`) is left out where
  the mark already says it ([`withoutVerdictLine`](ref:hub/extensions/reviews/client/thread.ts#withoutVerdictLine)).
  Earlier rounds at the home are one line each: who opened it, when, `work discarded` or `ended`, and its replies.
- *The glance.* [`glance`](ref:hub/extensions/reviews/client/thread.ts#glance), a view on `reviews.thread` at the
  glance scale, says the checkout's branch and its heads in the repos holding commits of their own, who wrote it and
  who reviews it, the landing line (one lamp and one word: Ready to land, Not ready, Held, Nothing to land, or Unknown
  with why the read failed, then what decides it), and how many findings it holds and how many are resolved. It sits
  at the top of the review view and, inert with nothing to press, of Messages at the review home.
- *Writing.* The composer is `<tower-composer>` with Finding (bug, risk, nit) and Verdict suggestions in its head,
  toggle buttons that turn Note into what it sends; they call `reviews/note` or `reviews/verdict`, the only writers of
  the counted fields. The verdicts offered are those the landing rule counts when the user gives them, asked of
  `countedVerdicts` itself, so the user's ship, which releases nothing, isn't offered; a ship, where one counts, names
  the checkout's heads from the floor's worktree read and is held where it has none of its own. While the user holds,
  Lift my hold beside the landing line resolves every hold of the user's the landing counts, the one act that takes
  them back. Reply and Resolve are each message's actions, in a ⋯ menu on
  touch. A reply written in Messages proper is a plain note.
- *The tab's count.* [`tab`](ref:hub/extensions/reviews/client/thread.ts#tab) shows "N new" from `board.pending` for
  the worker at its review home, which every card can show.
- *Messages at a subject home.* A home whose kind has a pane view gets "Open in review thread" in its head
  ([`openHomeHtml`](ref:hub/extensions/comms/client/home.ts#openHomeHtml)) and its `board.glance` region at the top. The
  column lists subject homes the user follows, has waiting or wrote in under Subjects
  ([`readSide`](ref:hub/extensions/comms/client/side.ts#readSide)).

**Alternatives considered.**
- *Draw the round inside reviews with its own markup.* A second thread drawing to keep in step with Messages', and
  the phone, the page and Tower 3D would differ from Messages on every change.
- *Offer the three verdicts to the user,* as the design drew them. The user's ship counts for nothing, so the
  suggestion taught that it released a hold; a simulated reviewer read it so.
- *Bottom sheets for the Finding and Verdict pickers on the phone,* as the design drew them. Inline toggles take one
  press fewer and keep the text in view; the composer already fits a phone.
- *Count findings as chips with their own state.* A finding's state is derived from its replies and its `resolved`
  label; a stored state would be one more thing to keep true.

**Impact.** Every surface showing a review changes together: the page, the phone and Tower 3D mount
`reviews/thread`, and Messages draws the same messages with the same marks. comms gains a contract (major 1) with the
drawing's names; reviews adds the `glance` view. "What points here" on a message and whether a quote's lines changed
since are not drawn yet; the Changes marks still read thread files until they move to rounds.
