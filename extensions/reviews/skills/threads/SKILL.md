---
name: threads
allowed-tools: Bash(tower *)
description: Get a worker's work reviewed and deal with review notes. Use when the user says "get yourself reviewed", "get this reviewed", "have someone review this", "hire a reviewer", "review <CALLSIGN>'s work" without meaning you personally, when your task asks for a review before landing, when told of new review notes, or to read, answer or resolve notes on a checkout's review round.
---

# Review rounds

A checkout's review is a messaging thread at its home, `reviews.thread:floor:<project>/<project>/<checkout>`: one **round** per generation of work on the checkout, its first note the root and every later note a reply, each numbered `m<n>` as any message is. Work it with `tower x reviews`; run `tower x reviews` for what it tells workers in full, and `tower x reviews <word> --help` for a word's flags. Review mail is ordinary mail: `tower m pending` shows it, `tower m ack <m>` clears it, `tower m refs` lists what points at a subject.

**On Codex**, which asks for approval before a heredoc, pass a note in single quotes, one command per note, with ’ for every apostrophe in it: `tower x reviews note --body '…'`.

## Get yourself reviewed

1. Commit your work: the reviewer forks your checkout, uncommitted work included, but a commit is what you will be answering for.
2. State the goal, because a reviewer judges against it. `tower x reviews note <<'EOF'` … `EOF`: what was asked and what was agreed. It opens your checkout's round when there is none yet. A decision given through a question dialog is in `tower agent` (its `asked:` lines), so it needn't be restated.
3. Name your own callsign, from `tower whoami`: `tower x reviews review <YOUR CALLSIGN> --tell`. It is never limited by the floor's hiring limits. `--tell` has the reviewer's notes and verdict reach you as it writes them; without it they go to whoever hired the reviewer.
   It takes `tower hire`'s launch options too: `--model <m>`, `--effort <e>`, `--runtime <id>`, `--callsign <C>`, `--command <name>`, and other extensions' spawn fields as JSON, `--x '{"roles": {"role": "reviewer"}}'`. What it is cut from and starts on are its own: `--cut`, `--cwd`, `--prompt` and `--project` are refused. `tower x reviews review --help` lists them.
4. Carry on or end your turn: the notes reach you as mail, and the tower tells you when it is waiting (`tower m pending`). Don't wait in a loop.

When your pull request comes from another checkout's branch (you took over a lane in a worktree of your own), its review is that checkout's: add `--on <that checkout>` to `review`, so the reviewer reads your fork, writes on that round and settles there with its verdict, and note there with `--on` too. That round's author's side is the workers of that checkout, which you are not: an answer of yours doesn't settle a finding there, so after answering one mark it with `tower x reviews resolve m<n> --on <that checkout>`, and never give a verdict there, since one from outside the side counts as a review.

To have another worker's work reviewed, name its callsign instead; leave out `--tell` to have the notes come to you first, then pass them on with `tower x reviews send <CALLSIGN>`. To review a worker's work yourself, use the `reviews:review` skill.

For a direct hire with a custom brief, use `tower hire x.reviews.of <CALLSIGN>` on the author's floor.
Include `x.roles.role reviewer` if the floor uses that role. The callsign sets the default checkout for
`thread`, `note`, `verdict` and `resolve`. A direct hire still needs instructions to fetch the work it reviews.

## Answer notes

When told of new notes (review mail names them by `m<n>`; answering a note with `--re` clears it from your pending, as `tower m reply` does, so ack with `tower m ack <m>` only what you don't answer):

1. `tower x reviews thread`: the current round, who is on the author's side, each message with its finding or verdict, and the repo names anchors take.
2. Act on each note: change the code, or decide it stays.
3. Answer each: `tower x reviews note --re m<n> <<'EOF'` … `EOF`: what you changed, with the commit, or why it stays. A **bug** or **risk** finding holds the work until someone on the author's side (you, or any worker that worked in your checkout during the round) answers it like this, even after a ship. Your answer reaches the note's writer.
4. Mark a note `resolved` once it is dealt with and needs no answer: `tower x reviews resolve m<n> …`. Words are optional: `--body "…"` or a heredoc, written as a reply first. Your own mark settles a finding, but not a reviewer's hold: only someone outside the author's side can withdraw a `fix first` or `rethink`, and only the user their own (a reviewer's ship lifts the user's hold only on new commits since it), and a ship is replaced only by a later verdict.
5. Never give a verdict on your own work: the author's side's verdicts don't count. If you committed fixes after a reviewer's verdict, the verdict no longer covers your new head: send the reviewer back, `tower x reviews send <REVIEWER>`, which forwards your answers to it in the round, and it re-checks only the commits since and gives a verdict on the new head. Don't run `review` again for this: that hires another reviewer, who reads everything afresh. A reviewer no longer on duty (`tower agents`) can't be sent back: hire a fresh review instead.
6. When you report to a worker (`tower whoami` names it: the worker you report to now, or else the one that hired you), report to it what changed and whether the work is ready (after the re-check, when you sent the reviewer back): in a message, or in your last answer where workers can't message each other. The round alone is no report.

A second, independent review is a hire: when the user or your lead asks for one (another model or runtime reading the same work), run `review` again with its launch options, `tower x reviews review <CALLSIGN> --tell --runtime <id> --model <m>`. `--runtime` takes a runtime the config names (`tower config get runtimes`). Its answer names the reviewers of yours still on duty, each with the heads its last verdict read (one checkout can hold several pull requests), and the latest verdict from outside your side is the one a landing counts.

## Landing

A landing reads the current round: the latest verdict from outside the author's side must be a ship naming each repo's head (or a rebase of it with the same patches), and every bug or risk needs an answer or a `resolved` mark. `tower x reviews landing [checkout]` says, per repo, what still stands in the way; an `undecided` verdict there names another head, which the lander judges. A review that is only a thread file from before rounds is refused: open a round with a note and have the head shipped.
