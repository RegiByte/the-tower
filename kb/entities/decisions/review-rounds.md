---
{
  "reviewed": "2027-01-02",
  "type": "decision",
  "name": "Review rounds: a checkout's review is a messaging thread at its subject home",
  "summary": "A checkout's review is a round: a messaging thread at `reviews.thread:floor:<project>/<project>/<checkout>`, one per generation of work (the first root since the checkout's branch was created). Findings and verdicts are fields of a message, `x.reviews`, counted only where the reviews code that writes them wrote them, by the tower's served ruling on the block (by `via` for messages from before the ruling); `resolved` is the round's one label. The author's side is every worker that worked in the checkout during the round, and it never counts. Notes are addressed through messaging, so they wait in pending like any mail. Thread files from before rounds stay kept, read by no landing.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-31",
  "supersedes": "review-threads",
  "refs": [
    "hub/extensions/reviews/client/rounds.ts#landingProblems",
    "hub/extensions/reviews/client/rounds.ts#glanceProblems",
    "hub/extensions/reviews/client/rounds.ts#verdictApplies",
    "hub/extensions/reviews/client/rounds.ts#fieldOf",
    "hub/extensions/reviews/client/rounds.ts#writtenAt",
    "hub/extensions/reviews/client/rounds.ts#currentRound",
    "hub/extensions/reviews/client/rounds.ts#addressees",
    "hub/extensions/reviews/client/rounds.ts#linesKey",
    "hub/extensions/reviews/client/rounds.ts#isDiscardNote",
    "hub/extensions/reviews/round-reads.ts#roundOf",
    "hub/extensions/reviews/round-reads.ts#sideOf",
    "hub/extensions/reviews/round-reads.ts#generationStart",
    "hub/extensions/reviews/round-text.ts#roundText",
    "hub/extensions/reviews/server.ts#writeRound",
    "hub/extensions/reviews/server.ts#audienceOf",
    "hub/extensions/reviews/server.ts#oldThread",
    "hub/extensions/reviews/server.ts#landingOf",
    "hub/extensions/reviews/extension.json",
    "hub/scripts/land.ts#reviewRefusals",
    "hub/scripts/land.ts#holdsTo",
    "hub/scripts/land.ts#judgeOf",
    "hub/test/reviews.test.ts",
    "hub/test/land.test.ts",
    "hub/test/server.test.ts"
  ],
  "links": [
    { "to": "landing-rule", "verb": "amends", "carries": "the rule's input: a round's messages and the author's side, not a thread file" },
    { "to": "review-threads", "verb": "supersedes", "carries": "where a review is written: a messaging thread, not a markdown file" },
    { "to": "reviewer", "verb": "amends", "carries": "who a reviewer's notes reach, and its verdict as a field" },
    { "to": "messaging-log", "verb": "follows", "carries": "notes, fields and labels as messaging facts, one writer" }
  ]
}
---
**Problem.** A review lived in one markdown file per checkout, with its own grammar: headings, local `nN` numbers,
anchor syntax, two verdict grammars, a resolution grammar, a pointer mail, Tidy filing. Fifteen concepts duplicated
what messaging already does, and they leaked: a verdict was any bold first line, so a worker could write one for its
own work; a successor in the same checkout counted as an outsider; a finding named no head, so a bug against one pull
request held every pull request of the checkout; notes reached nobody until someone sent a pointer, so nothing waited
in pending.

**Why.** Messaging already has threads, addressing, pending, replies, labels, refs to lines and a log with one writer.
A review written there inherits all of it, and every surface that draws messages draws a review. What reviews must add
is only what messaging can't know: which messages count for landing, and who the author's side is.

**How.**
- *A round is a thread.* Its home is the checkout's subject, `reviews.thread:floor:<project>/<project>/<checkout>`
  (`reviewHome`). Its root is a post with the author's card as a source (`card:<author worker key>`) and, when the
  checkout still has a thread file from before rounds, that file (`item.reviews:<project>/<checkout>.md`); every later
  note is a reply. Quoted lines are `lines:<author key>/<repo>/<path>#a-b` sources with their words, read in the
  author's copy by its first session's key, which a resume keeps.
- *Generations.* The current round is the first root posted since the checkout's branch was created
  (`generationStart`, from the reflog's creation, `createdAt` on worktree and branch reads), and a root is a round only
  when a reviews verb opened it (`opensRound`, by its `via`): any other post at the home is talk there, which the rule
  never reads and which can't move a hold out of its sight. A home holding only talk is refused at landing. A reused checkout name
  opens a new round and inherits nothing; with no root since then, a landing fails closed and names the older rounds.
- *Fields counted where reviews' code wrote them.* `reviews/note --finding bug|risk|nit` writes `x.reviews = {finding, heads}`, the
  heads what the writer read per repo (the commit a reviewer's fork started from, as its cut recorded it in `towerFork`, under its `Snapshot of …` commit the
  one it sits on; anyone else's the checkout's HEAD); `reviews/verdict` writes `{verdict, heads}`. Since the message
  write rule, messaging refuses `x.reviews` from anything but reviews' own code, each writing verb, the discard answer
  and the board trigger declare their block's shape in the manifest, and every read serves the tower's ruling on the
  block ([[message-blocks]]). [`writtenAt`](ref:hub/extensions/reviews/client/rounds.ts#writtenAt) is the one reading
  of it, behind `fieldOf`, `hiredOf` and the discard note, so the landing rule and the round's views can't disagree: a
  `checked` block was written at the place its `as` names, and counts only as that place's field (a verdict from
  `verbs.verdict`, a finding from `verbs.note`); an `unchecked` one, from before the rule, by the verb its `via` ends
  in, so a hand post, a raw `x.reviews` or a `ship` label counts for nothing; an `ignored` one counts for nothing, and
  the round's text and view say each one and how many (`ignoredOf`). `resolved` is the one label: anyone's settles a
  finding, a mark from outside the author's side withdraws a hold (the user's hold only the user's own mark, or a ship of new commits since it: the user's
  hold names the heads it held and holds every head within them, whatever ship comes after), and nothing but a later verdict withdraws a ship.
- *The author's side.* Every worker whose card worked in the checkout since the generation began, on duty or gone home,
  plus the round's author and each worker a reviewer's hire on the round names (a successor whose pull request is
  this checkout's, working in a worktree of its own, [[reviewer]]) (`sideOf`). Its verdicts never count, so a successor
  can't ship work it took over. The user's
  verdict counts only as a hold.
- *Addressing.* A note from the author's side is addressed to nobody: its replies reach each note's writer. A reviewer
  hired with `--tell` addresses the side on duty, else the round's author; one hired without it addresses its hirer
  (a worker, else the user), who forwards with `reviews/send`: one reply in the round, `to` the target and any `--cc`,
  copying the target's lead when the notes hold the sender's verdict, with the notes it hadn't had as message refs.
  A lead on the author's side gets that implicit copy only if `addressees` includes it for this sender. The
  reply target and explicit copies are independent of this rule.
- *Reads.* `reviews/round` gives the round as JSON (roots with replies and `ended: 'discarded'`, the current round,
  the side, `file`); `reviews/thread` words it; `reviews/landing` judges each repo's head as a view can
  (`glanceProblems`). The view and lander share `verdictApplies`. A verdict folds only once a later verdict applies
  to each head it names. Folding by repo would hide a standing ship on another pull request. Only another headless hold supersedes a hold naming no head. While an exact ship stands,
  another head's ship leaves that head ready, but a later hold on another head is `undecided` until the lander
  compares patches. Without an exact ship it must judge other heads' ships too. A glance never
  says ready where tool:land, which compares patches, would refuse.
- *Landing.* tool:land reads the round (`reviewRefusals`) and runs [[landing-rule]] with a judge of the project's git
  (`judgeOf`): `carriesTo` for verdicts and `holdsTo` for findings, so a finding holds only a head carrying every patch
  of the commit it read. A review that is only a thread file is refused: open a round, have the head shipped.
- *Discard* writes its recovery note in the round, marked `x.reviews.discarded`, and files nothing.

**Alternatives considered.**
- *Keep both paths, files and rounds, until old reviews drain.* Two landing rules to keep in step and a switch day
  nobody can date; old pull requests re-ship on messaging instead.
- *Mark the round done.* A stored end would need writing on every landing and discard; the generation is derived from
  git, and the next branch opens the next round.
- *Count verdicts by their writer's role.* Roles are a convention of one project; working in the checkout is a fact
  the board already holds.
- *Judge landing in the client.* The client can't run git, and copying the rule into a renderer would make two.

**Impact.** The reviews extension moves to a major (`landingProblems`' input type changes). Tidy no longer files
threads, the thread file format is no longer written, and old files stay readable as kept items. The board gains each
worker's pending count by home, and the card's `unseen` adds it. The panes draw rounds ([[review-views]]); the floor
fold and the Changes marks still read files until they move to rounds.
