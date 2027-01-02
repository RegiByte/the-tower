# Review rounds

Talk about a worker's work before it lands, on a messaging thread at its checkout's review home, and hire a reviewer
that reads the diff and leaves its findings and a verdict there. A landing reads the verdicts.

## What it adds

### The tower page

**Review and a Reviews tab on every worker.** Review hires a reviewer of the worker's unlanded work; the tab holds
its checkout's review, its tally the messages of the review waiting on the worker ("2 new"). Review isn't offered
where there is nothing to review: no conversation yet, a reviewer, landed work, or a floor whose dirs aren't git repos.

| Light | Dark |
| --- | --- |
| ![A worker's head with Review and the Reviews tab](shots/card-light.png) | ![A worker's head with Review and the Reviews tab](shots/card-dark.png) |

**The review.** The checkout's current round, drawn as Messages draws a thread, under its glance: the branch and its
heads, who wrote it and who reviews it, whether it can land (Ready to land, Not ready or Held, and what decides it) and
how many findings it holds. Findings and verdicts are marks beside their writer, quoted lines are numbered code, and
a resolved finding or a replaced verdict folds to one line that opens whole. Earlier rounds on the checkout are one
line each. The box writes a note, or a finding or a verdict picked above it (only the verdicts that count when you
give them: your ship releases nothing, so it isn't offered), signed with `user.name` from the config; each message
offers Reply and Resolve, and while you hold the work, Lift my hold beside the landing line takes your hold back. Messages shows the same review at the checkout's review home.

| Light | Dark |
| --- | --- |
| ![The thread of main, four notes, one resolved](shots/thread-light.png) | ![The thread of main, four notes, one resolved](shots/thread-dark.png) |

**A note on lines in the Changes tab.** Click a line number (drag or ⇧-click for more) and write a note under it.

| Light | Dark |
| --- | --- |
| ![A note being written under line 6](shots/composer-light.png) | ![A note being written under line 6](shots/composer-dark.png) |

**In the sidebar**, a reviewer stands under the worker it reviews. The reviews you follow, have mail waiting in or
wrote in are listed under Subjects in Messages.

| Light | Dark |
| --- | --- |
| ![A worker and its reviewer under it](shots/sidebar-light.png) | ![A worker and its reviewer under it](shots/sidebar-dark.png) |

Review is also in the palette (⌘K).

### The workers

`tower x reviews thread` prints the checkout's current round: who is on the author's side, then each message with its
finding, verdict and marks. A worker writes on it with

```sh
echo "Refused below zero." | tower x reviews note --finding bug --at lab:src/rates.js:1-3
echo "Rounding now happens once, after the last conversion." | tower x reviews note --re m14512
tower x reviews verdict ship "$(git rev-parse HEAD)" --body "Ran the tests; read every commit."
tower x reviews resolve m14515
tower x reviews review GAGARIN-40 --tell
```

`tower x reviews review <CALLSIGN> --tell` hires a reviewer whose notes and verdict are addressed to that worker as it
writes them. Without `--tell` they are addressed to whoever hired the reviewer (a worker, else the user), who forwards
them with `tower x reviews send <CALLSIGN>`; a send carrying the sender's own verdict also copies the worker's lead.
A lead on the author's side gets this copy only for senders outside that side. The lead must be on duty,
or be the round's author when nobody on that side is on duty.
Explicit `--cc` still reaches the named worker.
`--on <checkout>` has the reviewer write on another checkout's review: a successor working in a worktree of its own
on a pull request opened from the checkout it took over. The reviewer still forks the worker's checkout.

A reviewer outlives an author that goes home before its verdict: it moves up to the author's lead, and both get
mail saying so. Once it has given its verdict, it goes home with whoever it reports to.

For a direct hire with a custom brief, use `tower hire x.reviews.of <CALLSIGN>` on the author's floor.
Include `x.roles.role reviewer` if the floor uses that role. The callsign sets the default checkout for
`thread`, `note`, `verdict` and `resolve`. A direct hire still needs instructions to fetch the work it reviews.

Workers learn this from the extension's guidance and its skills, on every runtime: `reviews:threads` triggers on "get
yourself reviewed", and `reviews:review` is what a reviewer starts on.

Tower 3D draws reviews too: the desk pane holds the same review, a reviewer sits beside its author, and each floor's
pigeonhole has a slot per checkout whose work is live, a sheet in it per message waiting on its worker. The Week draws
none of it.

## Add it

It ships with the tower and is on by default. `"extensions": { "reviews": { "off": true } }` turns it off; the rounds
stay in messaging and the old thread files as a plain collection, but nobody can add a finding or a verdict.

## What it needs from you

Nothing. Your notes are signed as the user, named `user.name` in the config (`"user": { "name": "Ada" }`), else `user`.
A reviewer works in a worktree of its own, so the floor's dirs must be git repos.

## How it works

A checkout's review lives in messaging at its home, `reviews.thread:floor:<project>/<project>/<checkout>`. Each
generation of work on the checkout (since its branch was created) has one round: a thread whose root names the
author's card as a source, and the checkout's old thread file when it has one, with every later note a reply in it.
A quoted anchor is a `lines:<author>/<repo>/<path>#<from>-<to>` source carrying its quote. A finding or a verdict is
the message's `x.reviews` field (`{finding, heads}` or `{verdict, heads}`), counted only where the verb that writes it
wrote it (`reviews/note`, `reviews/verdict`), so a plain post can't forge one: by the tower's ruling on the block that
every read serves (`checked` at that verb's place), or by the message's `via` for one written before the tower ruled
on blocks. A block the tower ignored counts for nothing, and the round's text and view say so. `resolved` is the
round's one label. The landing rule, `landingProblems` in [`client/rounds.ts`](client/rounds.ts), reads the round,
and `tower x reviews round <checkout>` gives it as JSON for a lander; `tower x reviews landing <checkout>` judges each
repo's head as a view can. Each verdict stands on the heads it names. A later ship on another head leaves
an exact ship standing. The lander compares patches when a later hold or a ship on another head might matter.

The thread files from before review rounds, `collections/<project>/reviews/<checkout>.md`, are kept as they were, as
plain markdown: no fold, read or landing parses them, and the archive shows them as documents, not threads
(`tower read <tag>`). A round on a checkout that has one names the file as a source. A landing refuses a review that
is only such a file, until a note opens a round and a reviewer ships the head.

## Pictures

`npm run tool:extension-shots -- extensions/reviews` retakes them from [`shots.json`](shots.json), on a thread
`shots/seed/thread.sh` writes.
