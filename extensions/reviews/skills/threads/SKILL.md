---
name: threads
allowed-tools: Bash(tower *)
description: Get a worker's work reviewed and deal with review notes. Use when the user says "get yourself reviewed", "get this reviewed", "have someone review this", "hire a reviewer", "review <CALLSIGN>'s work" without meaning you personally, when your task asks for a review before landing, when told of new review notes, or to read, answer or resolve notes on a checkout's review thread.
---

# Review threads

Every checkout has one thread of notes, worked with `tower x reviews`. Run `tower x reviews` for what it tells workers in full, and `tower x reviews <word> --help` for a word's flags.

**On Codex**, which asks for approval before a heredoc, pass a note in single quotes, one command per note, with ’ for every apostrophe in it: `tower x reviews note --body '…'`.

## Get yourself reviewed

1. Commit your work: the reviewer forks your checkout, uncommitted work included, but a commit is what you will be answering for.
2. State the goal on your thread, because a reviewer judges against it. `tower x reviews note <<'EOF'` … `EOF`: what was asked and what was agreed. A decision given through a question dialog is in `tower agent` (its `asked:` lines), so it needn't be restated.
3. Name your own callsign, from `tower whoami`: `tower x reviews review <YOUR CALLSIGN> --tell`. It is never limited by the floor's hiring limits. `--tell` has the reviewer send you its notes when done.
   It takes `tower hire`'s launch options too: `--model <m>`, `--effort <e>`, `--runtime <id>`, `--callsign <C>`, `--command <name>`, and other extensions' spawn fields as JSON, `--x '{"roles": {"role": "reviewer"}}'`. What it is cut from and starts on are its own: `--cut`, `--cwd`, `--prompt` and `--project` are refused. `tower x reviews review --help` lists them.
4. Carry on or end your turn: the notes reach you as mail, and the tower tells you when it is waiting (`tower m pending`). Don't wait in a loop.

To have another worker's work reviewed, name its callsign instead. To review a worker's work yourself, use the `reviews:review` skill.

For a direct hire with a custom brief, use `tower hire x.reviews.of <CALLSIGN>` on the author's floor.
Include `x.roles.role reviewer` if the floor uses that role. The callsign sets the default thread for
`thread`, `note` and `resolve`. A direct hire still needs instructions to fetch the work it reviews.

## Answer notes

When told of new notes (review mail points to a thread; ack it with `tower m ack <m>` once read):

1. `tower x reviews thread`: the thread, the notes new to you and the repo names anchors take.
2. Act on each note: change the code, or decide it stays.
3. Answer each: `tower x reviews note --re <k> <<'EOF'` … `EOF`: what you changed, with the commit, or why it stays. Answer a **bug** or **risk** even after a ship: the landing rule (`landingProblems`, the reviews extension's) waits for your reply to each.
4. Resolve a note that is dealt with and needs no answer: `tower x reviews resolve <k> …`. A body is optional: `--body "…"` or a heredoc says why.
5. If you committed fixes after a reviewer's verdict, the verdict no longer covers your head: send the reviewer back, `tower x reviews send <REVIEWER>`, and it re-checks only the commits since and posts a verdict on the new head. A reviewer no longer on duty (`tower agents`) can't: hire a fresh review instead.
6. When you report to a worker (the review mail names your lead; otherwise the worker that hired you, in `tower whoami`), report to it what changed and whether the work is ready (after the re-check, when you sent the reviewer back): in a message, or in your last answer where workers can't message each other. The thread alone is no report.
