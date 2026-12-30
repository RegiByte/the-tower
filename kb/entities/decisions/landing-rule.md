---
{
  "reviewed": "2026-12-29",
  "type": "decision",
  "name": "One landing rule, the reviews extension's, adopted by a project",
  "summary": "Whether a review lets a head land is one pure function of the reviews extension, `landingProblems`: on a callsign checkout, the latest verdict by another worker on a head carrying the same change is a ship, and every bug or risk someone else wrote has the author's reply or a resolution, and no resolution stands in for that ship; a thread only its author wrote, or on a checkout naming no author, lands once every note is resolved. The caller says which heads carry the same change. The rule blocks nothing by itself: this project's tool:land adopts it as its policy, and every other text points at it instead of restating it.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-28",
  "refs": [
    "hub/extensions/reviews/client/reviews.ts#landingProblems",
    "hub/extensions/reviews/client/reviews.ts#landingProblemText",
    "hub/extensions/reviews/client/reviews.ts#rulingOf",
    "hub/extensions/reviews/client/reviews.ts#Carries",
    "hub/extensions/reviews/server.ts#closesReview",
    "hub/scripts/land.ts#carriesTo",
    "hub/scripts/land.ts#withoutBookkeeping",
    "hub/scripts/land.ts#reviewProblems",
    "hub/extensions/reviews/skills/review/SKILL.md",
    "hub/extensions/reviews/skills/threads/SKILL.md",
    "hub/AGENTS.md",
    "hub/test/reviews.test.ts",
    "hub/test/land.test.ts"
  ],
  "links": [
    { "to": "review-threads", "verb": "reads", "carries": "a checkout's thread: its verdicts, findings, replies and resolutions" },
    { "to": "reviewer", "verb": "reads", "carries": "the reviewer's closing verdict, naming the commit it read" },
    { "to": "extensions", "verb": "follows", "carries": "a capability an extension provides and a project adopts" }
  ]
}
---
**Problem.** The rule deciding whether a reviewed pull request lands was written in four places that disagreed:
tool:land's own gate, the review mail and skills, AGENTS.md and the lander's role prompt. The gate was built around
notes ("is every note settled?") while the review process is built around verdicts and severities, so it blocked on
what the process calls harmless: a reviewer's own nit in a one-round review, the author's reply after a ship, a
retraction, a fix-first about a sibling pull request on the same checkout. Coordinators spent their time resolving notes
by hand to unblock landings, and the rule was patched edge by edge. Separately, a ship bound to one head SHA, so
every rebase that kept the change asked for a fresh review unless the landing run itself had rebased it.

**Why.** One rule, stated once, stops the copies drifting, and stating it in the process's own terms (verdicts that
name a head, findings that lead with a severity) removes the special cases instead of enumerating them. The rule
belongs to the extension that owns review threads, but a project's development process must not become a constraint
for every tower user: the extension provides the capability and a project adopts it as its policy.

**How.**
- *The rule* is [`landingProblems`](ref:hub/extensions/reviews/client/reviews.ts#landingProblems)`(thread, head,
  carries)`, a pure function exported from the reviews client (`/x/reviews/reviews.js`). On a checkout named after its
  author's callsign where anyone else has written: among verdicts by other workers that name a head carrying the same
  change (or no head), the latest is a ship; and every note by someone other than the author whose first line leads
  with `**bug**` or `**risk**` has the author's own `--re` reply, before or after the ship, or anyone's resolution.
  Nothing else is read: nits, remarks, retractions, goal notes and the author's own notes never hold a landing. No
  resolution stands in for the ship: work whose reviewer left without a verdict lands when someone other than the
  author posts one, on the record. A verdict stops counting only when someone other than the author resolves it (a
  coordinator clearing a stale fix-first); the author cannot resolve a verdict away. A thread only its author wrote,
  or one on a checkout whose name identifies no author, lands once every note is resolved.
- *Verdicts name their head.* [`rulingOf`](ref:hub/extensions/reviews/client/reviews.ts#rulingOf) is the one strict
  parser: an unanchored note whose first line is `**ship** <sha>`, `**fix first** <sha>` or `**rethink** <sha>` alone, a
  ship always naming its commit. A negative verdict naming another pull request's head holds only that change; one
  naming no head, as older threads hold them, holds every head of the checkout until a later ship. The server's
  `closesReview`, which moves a reviewer done with its review, reads the same parser.
- *Carry.* Whether two heads hold the same change needs git, so the caller supplies
  [`Carries`](ref:hub/extensions/reviews/client/reviews.ts#Carries): `same`, `changed`, or `missing` for a commit the
  repository doesn't hold, which carries nothing and is named in the refusal. Every verdict carries this way, fix-first
  included. This project's tool:land supplies [`carriesTo`](ref:hub/scripts/land.ts#carriesTo): the same ordered patch
  IDs since each head's merge-base with main, leaving out those main already holds. The patches are compared without
  bookkeeping lines ([`withoutBookkeeping`](ref:hub/scripts/land.ts#withoutBookkeeping)): the kb's front matter
  `reviewed` dates and `API_STAMP` in `src/shared/api.ts`, the stamp only while every stamp line the file changes keeps
  one major, since a change of major is a decision a reviewer reads. A commit with no other change counts as none, and a file
  holding one is compared by its changed lines without their context, which differs once main holds the line. A rebase
  onto a main that already took some of a pull request's bumps, or another pull request's pending `API_STAMP`, drops
  them, and a release numbering the stamp rewrites its old side; a date that says when an entity was last checked, or a
  stamp `tool:stamps` checks, changes nothing a reviewer reads. Any other line still makes the change new. Both heads are read against the same
  main, so the same own patches means every patch that would land is one the verdict read; a pull request stacked on
  another keeps its verdict once the one below lands and the rebase drops its commits. CI still runs on every landing,
  since a carried verdict never saw the new base.
- *Several pull requests of one checkout* share its thread and each lands on its own latest verdict: a verdict naming
  another pull request's head doesn't carry to this one, so it neither counts for nor holds it. A **bug** or **risk**
  still holds every head of the checkout until answered, since findings name no head. A `no-ship` refusal names the
  thread's latest ship as a lead to its reviewer, and says it may be another pull request's.
- *Refusals are data.* The rule returns tagged problems (`no-ship`, `held`, `unanswered`, `open`), each naming the
  note and who can act; [`landingProblemText`](ref:hub/extensions/reviews/client/reviews.ts#landingProblemText) words
  one.
- *Adoption.* tool:land ([[releases]]) calls the rule and refuses on its answer. The review skill, the threads skill
  and AGENTS.md point at the rule instead of restating it, saying only what each reader must do: name the reviewed
  commit in the verdict, answer each bug or risk.

**Alternatives considered.**
- *Laying out `reviewed` dates on landing instead of comparing past them.* tool:land already lays out the kb's front
  matter, but a date is the author's record of a review, not a layout: the lander can't know it, and keeping it out of
  pull requests would change how every author reviews an entity. Leaving the bumps out of the comparison keeps them as
  written and touches only the carry.
- *Resolving every note as a second way to land on a reviewed callsign checkout.* It let an author resolve the
  reviewer's fix-first and land a head nobody shipped, contradicting the rule's own statement.
- *Verdicts only.* The verdict decides and findings are never read: one sentence, no duty for the author. Rejected
  because a reviewer who writes a bug after its ship and forgets a fix-first would see it land silently, and authors
  already answer most bug and risk findings.
- *Scope every note to a pull request.* Keeps notes as gate inputs with a field and a flag per note, and still needs a
  clause for each kind of remark; the verdict already names a head, and the severity already says what is a finding.
- *Fix the instructions only.* No wording makes a one-round reviewer's nit non-blocking under a gate that blocks on it.
- *A read on the extension's server.* Would let anyone ask over HTTP, but the carry needs git against the branch a
  project lands on, which the extension doesn't know; a pure function with the carry supplied keeps one answer.
- *Map each verdict to its pull request by branch.* The carry already ties a verdict to the change it read, which is
  what a branch would stand for; a mapping would add a field to every verdict and still miss a rebased branch.
- *Carry only within the run that rebased.* Ties approval to who rebased rather than what changed.
- *Carry over every patch since the merge-base.* A stacked pull request lost its verdict when the one below it landed:
  the rebase dropped commits main now held, the series shrank, and nothing the reviewer read had changed.

**Impact.** The reviews extension gains `rulingOf`, `landingProblems`, `landingProblemText` and the `Carries` and
`LandingProblem` types, and negative verdicts may name a head. tool:land's own gate and in-run carry are gone. Authors'
replies after a ship, reviewers' nits and remarks no longer block, and a rebase that keeps every patch keeps its
verdicts.
