---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "Review threads: one conversation per checkout, kept as a markdown file",
  "summary": "Notes about work that hasn't landed live in one append-only markdown thread per checkout (a tower worktree across every repo of its project, or the main checkouts as `main`), kept in a `reviews` collection; the user, the workers in that checkout and reviewers all write to it, a note may quote the lines it is about, and delivery is a submit into the worker the user picks.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-10-06",
  "refs": [
    "hub/extensions/reviews/client/thread.ts#threadMount",
    "hub/extensions/reviews/extension.json",
    "hub/extensions/reviews/server.ts",
    "hub/src/bridge/checkouts.ts#checkoutState",
    "hub/src/bridge/checkouts.ts#landedByRecord",
    "hub/extensions/reviews/threads.ts#filedThreadOf",
    "hub/extensions/reviews/threads.ts#cardPart",
    "hub/extensions/reviews/client/reviews.ts",
    "hub/extensions/reviews/client/reviews.ts#parseThread",
    "hub/extensions/reviews/client/reviews.ts#anchorState",
    "hub/extensions/reviews/client/reviews.ts#anchorStates",
    "hub/extensions/reviews/server.ts#anchors",
    "hub/extensions/reviews/threads.ts#threadFileOf",
    "hub/extensions/reviews/client/anchors.ts#threadMarks",
    "hub/extensions/reviews/client/composer.ts#mount",
    "hub/extensions/reviews/client/panel.ts#threadViewAt",
    "hub/extensions/reviews/client/reviews.ts#sendText",
    "hub/extensions/reviews/client/reviews.ts#givesVerdict",
    "hub/extensions/reviews/threads.ts#floorThreads",
    "hub/extensions/reviews/server.ts",
    "hub/extensions/reviews/server.ts#append",
    "hub/extensions/reviews/filing.ts#tidyEntries",
    "hub/extensions/reviews/client/reviews.ts#landedThreadId",
    "hub/extensions/reviews/client/reviews.ts#verdictOf",
    "hub/extensions/reviews/threads.ts#reviewHistory",
    "hub/extensions/reviews/client/reviews.ts#resolvesOf",
    "hub/extensions/reviews/client/reviews.ts#resolvedIn",
    "hub/extensions/reviews/client/reviews.ts#unseenBy",
    "hub/src/directory.ts",
    "hub/src/changes.ts#changesIn",
    "hub/src/worktrees.ts#cut",
    "hub/src/worktrees.ts#ownCommits",
    "hub/renderers/page/index.html",
    "hub/renderers/page/page.js",
    "hub/src/shared/checkouts.ts#sendTargets",
    "hub/src/shared/checkouts.ts#sendTarget",
    "hub/extensions/reviews/client/panel.ts#threadViewOf",
    "hub/extensions/reviews/client/panel.ts#cardThread",
    "hub/extensions/reviews/client/panel.ts#floorThread",
    "hub/extensions/reviews/client/thread.ts#mountThread",
    "hub/extensions/reviews/client/reviews.ts#threadCheckoutOf",
    "hub/extensions/tower3d/renderer/src/panels.ts#sendNotes",
    "hub/extensions/tower3d/renderer/src/pigeonhole.ts",
    "hub/extensions/tower3d/renderer/src/layout.ts#pigeonholeFor",
    "hub/extensions/tower3d/renderer/src/desk.ts#dressPapers",
    "hub/extensions/reviews/client/panel.ts#reviewsHtml",
    "hub/test/reviews.test.ts"
  ],
  "links": [
    { "to": "changes-view", "verb": "uses", "carries": "the diff notes are written over, and the lines they quote" },
    { "to": "collections", "verb": "uses", "carries": "one thread file per checkout in the `reviews` collection" }
  ]
}
---
**Problem.** Reviewing a worker's work, whether the user reads it or a reviewer worker does, leaves feedback
with no way back to the author. Copying findings into a terminal by hand is friction, and the author, its
resumes and a reviewer have no shared place to talk about the same lines. `SendMessage` reaches a peer, but
nobody sees it on the board. GitHub threads exist only once a PR is open, and many changes never get one.

**Why.** A person reviewing the Changes pane, a [[reviewer]] worker, the author answering, an author walking
through its own diff and a handoff to whoever works in the checkout next share one shape: a message about a
checkout's unlanded work, sometimes pointing at code. One primitive covers all of them with no new code per use
([[agents-have-every-capability]]: what the user can write, a worker can write).

**How.**
- *Subject: a checkout, across every repo of its project.* A tower cut makes one worktree name in every
  project dir, and a session there works in all of them, so one thread covers a ticket that touches several
  repos. The main checkouts are the checkout named `main`, as `git worktree list` shows it; `cut` refuses the
  name `main` so the two can't collide.
- *Owner: the bundled reviews extension* ([`extensions/reviews`](ref:hub/extensions/reviews/extension.json), since
  1.93; before, the core). Its `reviews` collection is owned: the generic writes are refused naming
  `reviews/append`, its generic reads stay open, and its doors say how others reach it (`edit` and `delete` as
  `none`, the domain's append-only rule and filing by Tidy). A config's `collections.reviews` line overrides its
  label and description, and on a floor with `capabilities.reviews.off` the threads stay files nobody folds
  ([[extensions]]).
- *Storage: `collections/<project>/reviews/<checkout>.md`*, one plain markdown file per thread, readable with
  `cat`. Each message is a heading `## <author> · <time> · n<k>[ · re n<j>]`, then optional anchors as
  `` `repo:path:lines` `` each followed by the quoted lines as they were, then the body. The quote keeps a note
  readable once the code moves on; [`anchorState`](ref:hub/extensions/reviews/client/reviews.ts#anchorState) looks for those
  lines in a worker's current Changes to say whether they changed or left the diff; an anchor without a quote, as
  `reviews/append` may write one, can't go stale and only leaves the diff with its file. The extension answers it for every
  anchor of a card's thread with its read `anchors/<project>?card=<id>`
  ([`anchors`](ref:hub/extensions/reviews/server.ts#anchors)), against the core's `changes/<id>` (since 1.116), so a
  renderer's Reviews read no diff of their own.
- *Marks on the Changes* (since 1.116): each card's fold adds a mark per anchor of the thread it reads
  ([`threadFileOf`](ref:hub/extensions/reviews/threads.ts#threadFileOf),
  [`threadMarks`](ref:hub/extensions/reviews/client/anchors.ts#threadMarks)): `n3` on the lines it is about, saying
  "noted in n3"; a quote of removed lines marks none. Changes draw them as any extension's marks ([[changes-view]]).
  Lines picked there are noted through [`reviews/composer`](ref:hub/extensions/reviews/client/composer.ts#mount), a
  view on `lines` in the `lines.acts` region under them ([[ui-model]]). The format is a pure parser
  and printer ([`reviews.ts`](ref:hub/extensions/reviews/client/reviews.ts), the extension's client, served as
  `/x/reviews/reviews.js`), total over hand edits. It holds the format's names (the collection's, a thread's file and a
  filed thread's) and the types of `reviews/append`'s input and reply; the core holds none of them.
- *Writing: append only, through one verb.* [`reviews/append`](ref:hub/extensions/reviews/server.ts#append) numbers the
  note from the thread and writes it whole (`ctx.collections.put`), each append after the one before it, so appends
  from the page, `reviews/note` and every worker never interleave; a generic append would leave numbering to clients racing each other. It refuses an
  unknown `re`, a note with neither body nor anchor, and a body that would break the parse (a heading outside a
  fence, a fence left open). Authorship is declared in the heading: same-user processes are trusted. This narrows
  [[workers-edit-kept-items]] for this collection: anyone appends, nobody rewrites.
- *A narrow thread writes in a sheet* (reviews 2.1): under 560 px the thread view tightens, puts a note's reply and
  resolve on a row of their own, and writes a reply or a new note in a bottom sheet (`<tower-drawer>`,
  [`threadMount`](ref:hub/extensions/reviews/client/thread.ts#threadMount)), through the same `reviews/append`. A
  renderer with history gives the sheet an entry, so Back closes it.
- *No states but resolved, and it is a note.* No status or kinds: "fixed in 3f2a" is a reply, and a reviewer's
  finding is a note. `reviews/resolve` (the reviews collection's edit door) appends a note like any other whose body
  opens `**Resolved:** n3, n4` ([`resolvesOf`](ref:hub/extensions/reviews/client/reviews.ts#resolvesOf)), so a thread holding one
  reads as before wherever resolving is unknown; it refuses a note that is missing, resolved already or a resolution
  itself. [`resolvedIn`](ref:hub/extensions/reviews/client/reviews.ts#resolvedIn) folds which notes are resolved, by what. What a
  worker hasn't seen is every message after its own last one, but resolved notes and resolutions that say nothing
  more ([`unseenBy`](ref:hub/extensions/reviews/client/reviews.ts#unseenBy)), worked out, not stored. The Reviews panel dims a
  resolved note under a mark naming its resolution and offers Resolve on the others while the work is live.
- *Delivery: mail to a worker the user picks* (by default the one most recently active in the checkout), through
  `reviews/send`, which posts at the worker's inbox with `messaging/post` as its caller: the mail waits in the
  worker's pending and the tower's notice wakes it ([[messaging-wakes]]), so nothing is typed into a composer the user
  may be writing in, and a worker busy, blocked or off duty still gets it. A typed prompt landed in the middle of the
  user's draft when both happened at once, which is why delivery moved onto messaging.
  [`sendText`](ref:hub/extensions/reviews/client/reviews.ts#sendText), the mail's text, never carries notes inline: one line naming the sender, the
  notes new to the target and the checkout, how to read and answer them, and, to a worker that reports to another, that it
  reports to that lead once it has, whoever sends it: the callsign of `card.reportsTo`, its crew lead, otherwise its hirer
  ([[crews]]), so a worker `crew move` put under a new lead is told to report there, never to who ran `tower hire`; `x.reviews` carries `{checkout, notes}`. Sending a few notes and "go read the
  new ones" are the same call. `send` takes its recipients, `to`, and `cc` for others on the same
  mail, and adds one by itself: the recipient's lead, when the notes it points to hold the sender's own verdict
  ([`givesVerdict`](ref:hub/extensions/reviews/client/reviews.ts#givesVerdict)), a worker's: the user's notes are signed
  with the user's name and a send from the page is signed `the user`, so the user's own verdict copies no one. An author reports to its lead once
  it has answered, so the lead hears of a review when a round closes, never of each batch of notes or answers: copied
  on every send, a coordinator of several lanes was woken by each batch with nothing to do. The page's Send and Tower 3D's world (a desk's papers, a thread in the pigeonholes,
  [`sendNotes`](ref:hub/extensions/tower3d/renderer/src/panels.ts#sendNotes)) both call it with the thread as `on`.
- *Where the work stands.* [`checkoutState`](ref:hub/src/bridge/checkouts.ts#checkoutState) folds each checkout to
  `live`, `landed` or `gone`: `main` is always live; a worktree is landed by the rule Tidy files on (absorbed or
  [[carried]] everywhere), with `empty` when every branch cut under it gained no commits of its own
  ([`ownCommits`](ref:hub/src/worktrees.ts#ownCommits)), and gone once its folder is missing with nothing saying its
  work landed. The state is the core's, a fact about a checkout ([`src/bridge/checkouts.ts`](ref:hub/src/bridge/checkouts.ts#checkoutState),
  read from a floor's worktrees, kept branches and `floor.main`); the extension adds what only threads know: a
  worktree Tidy removed is landed through the thread it filed after the card started
  ([`filedThreadOf`](ref:hub/extensions/reviews/threads.ts#filedThreadOf), applied by
  [`landedByRecord`](ref:hub/src/bridge/checkouts.ts#landedByRecord)). Each card carries the core's `checkoutState`
  and, in `x.reviews` ([`cardPart`](ref:hub/extensions/reviews/threads.ts#cardPart)), the checkout its thread is about
  (a reviewer's is its author's, [`threadCheckoutOf`](ref:hub/extensions/reviews/client/reviews.ts#threadCheckoutOf), by `x.reviews.of`: the
  checkout its worktree was forked from, and once that worktree is gone its author's current card, read from the session
  its crew edge named at its spawn ([`authorOf`](ref:hub/extensions/reviews/server.ts#authorOf)), so a board build reads
  one card for it, not every card), its
  `threadState`, the thread `filed` for its own work, `unseen` and the `note` call, the last two only while the
  work is live; the reviews extension's Review is offered only while its own work is ([[board-verbs]], [[reviewer]]). `reviews/append` still takes any
  checkout. The core's card holds none of them: no thread state, unseen count or note verb.
- *Lifecycle: the thread is live as long as the work is unlanded.* Tidy files a worktree's thread once its work
  has landed and `main`'s once every main checkout is level with its upstream and no worker runs there: the reviews
  extension's floor fold lists one tidy entry per landed thread, naming its checkout so the autotidy extension files it
  once that checkout's workers went home, where its settings say so
  ([`tidyEntries`](ref:hub/extensions/reviews/filing.ts#tidyEntries)) and its answer to `tower/tidy.apply` files each
  ([`start`](ref:hub/extensions/reviews/server.ts#start), [[tidy]]); a [[discard]]ed worktree's gets the note naming its
  tips in its answer to `tower/discard.record`, and is filed in its answer to `tower/discard.done`, once the worktree
  is gone. The core's Tidy and discard know no thread. A filed thread takes the name [`landedThreadId`](ref:hub/extensions/reviews/client/reviews.ts#landedThreadId)
  gives it (`<checkout>@<time>.md`) and frees the checkout's name, so a reused name never inherits old notes.
  Filed threads are the review history: [`reviewHistory`](ref:hub/extensions/reviews/threads.ts#reviewHistory), at
  `GET /reviews/history/<project>`, gives every thread, each message with its verdict
  ([`verdictOf`](ref:hub/extensions/reviews/client/reviews.ts#verdictOf): `**ship**`, `**fix first**` or `**rethink**` in a note without anchors),
  and each author's tally.
- *Changes on main count from the upstream* (unpushed commits and the working tree), from `HEAD` only without one,
  so a commit doesn't turn every note outdated ([[changes-view]]).
- *On the board:* the extension's [`parse`](ref:hub/extensions/reviews/server.ts) reads each thread once per
  version of its file; [`floorThreads`](ref:hub/extensions/reviews/threads.ts#floorThreads) gives each floor
  `x.reviews.threads` (checkout, item, count, last message, `landed`, `resolved`, `state`, the note call), each a subject
  `reviews.thread:<project>/<checkout>` others may contribute to; the core's floor has no copy. The view
  `reviews/checkout-thread` draws such a subject where no worker's view is
  ([`mountThread`](ref:hub/extensions/reviews/client/thread.ts#mountThread)): the same view as a worker's Reviews tab,
  over the place [`floorThread`](ref:hub/extensions/reviews/client/panel.ts#floorThread) gives it, read as the worker on
  duty in the checkout, so a note's lines and where its anchors stand are reached only while one is.
- *Workers:* reviews' words under `tower x reviews` ([[cli-words]]). `thread [checkout]` is the read `thread/<project>`: the thread, the notes new to the caller and the repos an anchor can name. `note [--on <checkout>] [--re <k>] [--at repo:path:<line>[-<line>] …]` is the verb `reviews/note`, the text form of `append`: it requires nonblank text on stdin or in `--body` even with anchors, signs with the calling worker's callsign and quotes each anchor from the checkout's files where the tower runs, from the caller's own copy when it is a fork of that checkout. `resolve <k> … [--on <checkout>]` fills the checkout and author from its caller. A checkout is always a name (`daniel-16`, `main`): the schema of `thread`, `note` and `resolve` refuses anything else, a path included, and the refusal carries the field's description, which says what to pass; a path would otherwise read as a thread nobody wrote. Both take a note's number as `3` or `n3`, which is how workers type it first. `send <CALLSIGN> [--on <checkout>] [--cc <CALLSIGN> …]` is Send for workers, mail signed by its caller. `review` and `send` find their worker on any floor.
- *One file per note, threads worked out from replies naming their parent:* nobody can read the thread as one file.
- *A thread per branch or per repo:* one ticket spanning repos would split into several threads.
- *Resolving by rewriting a note* (`reviews/edit`): ends append-only, and a thread's file would no longer be its
  history.
- *Findings as JSON with triage states:* not readable as a conversation; keep, drop and addressed are better said
  as replies, and "addressed" can't be worked out from the diff, since a changed line isn't a fix.
- *The reviewer `SendMessage`s the author:* invisible on the board, and it lands outside the composer.
- *Only worktrees, no `main`:* many users never cut worktrees, and git already treats main as one.
- *Deciding note offers in the panels:* each renderer would hold the rule; the board carries the state instead.
