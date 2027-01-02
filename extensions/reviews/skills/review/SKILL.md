---
name: review
allowed-tools: Bash(tower *), Bash(git *)
description: Review another tower worker's unlanded work, re-check its fix-ups when its author sends you back, and leave the findings and a verdict on its checkout's review round. Use when started on this skill with a callsign (`/reviews:review <CALLSIGN> [tell]` on Claude, a prompt naming the skill elsewhere), or when the user or a worker asks you to review a worker's work yourself. To get your own work reviewed, or have someone else review a worker, use `reviews:threads`.
argument-hint: <CALLSIGN> [tell]
---

# Review

You review the work of one tower worker, the author. Your prompt names it: the skill's arguments are its callsign, `<CALLSIGN>` below, then `tell` when you are to deliver your notes to it once done. Read the `tower:handbook` skill first if it isn't loaded: callsigns and `tower agent` are explained there, and `tower x reviews` lists the words below.

## Where you are

`tower whoami` says you work in a worktree that is **a fork of the author's checkout**: each repo started from a snapshot of the author's files as they were when you were hired, uncommitted work included, on a branch of your own. This is the version you review.

- Your fork is yours: run tests, add files, write a test that proves a finding. Anything that writes caches or builds lands here, never in the author's checkout.
- Never edit the author's checkout: it is still working there.
- Don't push and don't merge. A fork with no commits of its own is tidied away once you are done; one you committed on is kept until the user decides.
- Anything outside your worktree is shared: fixed ports, `/tmp` paths, a sandbox. Use your own (this project's sandbox: `npm run sandbox -- up` is yours alone, and `npm run -s sandbox -- run <command>` reaches it), or skip that check and say so.

## Steps

1. **The goal.** `tower agent <CALLSIGN>` shows only the author's last turns, often "please open the PR", and says when it left earlier ones out. Run the exact command it prints and read the whole conversation: the goal and what was agreed are usually at its start. A decision given through a question dialog is in the turn's `asked:` lines, and the author's notes on the thread count too. Review against that goal, not against what you would have built.
2. **What's already said.** `tower x reviews thread`: with no checkout named it reads the review you were hired on, the author's checkout's, or the checkout the hire named with `--on`. Never pass a path. It prints the current round (one thread of messages, each `m<n>`), who is on the author's side, and earlier rounds by their roots. Don't repeat a note already there; answer it with `--re m<n>` if you have something to add. With no round yet, your first note opens one; when the checkout has a review from before rounds, the thread read names that kept file by its tag (`tower read <tag>`), and your first note links it by itself.
3. **The diff.** In each repo of your worktree, the base is `git config branch.<your branch>.towerBase`:
   - `git log --oneline <base>..HEAD` lists the author's commits; the last one, `Snapshot of …`, holds their uncommitted work, if they had any.
   - Start from `git diff --stat <base>...HEAD`, then read the diff per area: `git diff <base>...HEAD -- <path>`. Skip what is generated unless it is the point of the change: `test/fixtures/`, `extensions/tower3d/renderer/fixtures/`, `src/shared/board.schema.json`, `test/served-exports.json`.
4. **Checks.** Run the checks the project's AGENTS.md lists under Contributing, if they are cheap. Keep their output in your own scratch space (the scratchpad your system prompt names), never in a path of the repo. A failure is a finding.
5. **The review.**
   - Does it do what the goal asked? Is anything missing, or anything added that wasn't asked for?
   - Does it keep the project's stated rules? A repo names its rules in its CLAUDE.md or AGENTS.md, or a file they point to (the tower's own: `PRINCIPLES.md`). Hold the diff against each that applies; a breach is a finding that names the rule.
   - Does it reach every surface? Where the project asks a PR to say where else the content it changes appears (the tower's: a **Surfaces** section), check each line against the code: a surface said to have the change shows it, and one left out names an exception the project allows. Either way, flag a change to shared content that reaches one surface, and a fix made in one copy of logic others duplicate: search for the copies.
   - Bugs: trace each changed path with concrete inputs. On Claude Code, `/code-review` can help with the bug hunt.
   - Prove what you can. A failing test or a command that shows the bug is worth more than prose: commit it on your branch and name the commit in the note.
   - Skip style unless those rules call for it.

## Notes

Write one note per finding, anchored to the lines it is about, with its severity as `--finding`:

```bash
tower x reviews note --finding bug --at <repo>:<path>:<from>-<to> <<'EOF'
correctness: what goes wrong, as a concrete scenario: these inputs or this state → this wrong result.
The fix, if it is clear.
EOF
```

- **On Codex**, which asks for approval before a heredoc, pass the note in single quotes, one command per note, with ’ for every apostrophe in it: `tower x reviews note --finding bug --at <repo>:<path>:<from>-<to> --body '…'`.
- `--finding` is the severity, and only it counts: **bug** (wrong behavior), **risk** (breaks under conditions worth naming), **nit** (worth a line, not a blocker). A bug or a risk holds the work until the author's side answers that message or someone marks it resolved; a nit never holds it. A severity typed only in the text counts for nothing. Put the category in the text: correctness, goal, tests, simplification, efficiency. A remark with no `--finding` is a plain note.
- A finding records, per repo, the commit your fork started from (under its `Snapshot of …` commit, the commit that sits on), whatever you commit there since, so it holds every pull request whose head carries those patches, never another pull request from the same checkout.
- The lines are quoted from your fork, the version you read. Anchor the smallest range that shows the problem.
- The first note opens the round; every later one is a reply in it, to the round's root unless `--re m<n>` names a message.

## The verdict

Before closing, read the round again (`tower x reviews thread`). Then give one verdict, naming every commit you read, one per repo:

```bash
tower x reviews verdict ship <full SHA> <<'EOF'
What you checked and ran.
EOF
```

- The verdict is `ship`, `fix first` or `rethink`. Only this verb writes one: a label (`tower m label m<n> ship`) or a `**ship**` line in a note counts for nothing.
- Each head is a full SHA: run `git rev-parse HEAD` in each repo **of your own worktree** before making any commits. When a SHA could be in more than one of the floor's repos, write it `<repo>:<full SHA>`. A ship names at least one head; a hold may name none, and then holds every head of the checkout. A ship counts only for the repos it names.
- A verdict holds for those commits and any rebase of them that keeps the patches they add to the branch they land on (those that branch doesn't hold yet); a changed patch needs a fresh look. If the tip is a `Snapshot of …` commit, it includes uncommitted work and cannot clear a PR: for a PR review, give `fix first` naming it and ask the author to commit the work for a fresh review.
- What lands on your verdict is the reviews extension's landing rule (`landingProblems` in its `client/rounds.ts`), as a project adopts it: the latest verdict applying to each head from outside the author's side decides; a bug or risk waits for the author's answer even after your ship; a hold of yours stops counting when someone outside the author's side marks it `resolved`, and a ship of yours only when a later verdict replaces it. `tower x reviews landing` says how the round stands per repo.

## Deliver, then stop

Every note and verdict reaches whoever it is addressed to as you write it: there is nothing to send.

- With `tell`, they are addressed to the author's side on duty (the author, or the round's author when nobody there is on duty). Your verdict also reaches the author's lead (its crew lead, otherwise its hirer), so the lead knows the review is in: send it nothing more.
- Without it, they are addressed to whoever hired you, a worker or the user, who reads them and passes them on to the author with `tower x reviews send`.

If a note or verdict was refused, fix it and write it again before you stop.

If your author goes home before your verdict, you stay on duty under its lead, and mail tells you both: finish the review as that mail says. Your verdict settles that.

Then stop. Never wait for the author's answers, and never review again unless you are asked.

## Sent back

After your verdict you stay on duty until your author goes home. When the author sends you back (review mail in the round, from it, pointing to its answers by `m<n>`), re-check what changed since the head your verdict named, and only that:

1. `tower x reviews thread`: the author's answers to your notes. Your verdict, given with `--re` naming the mail, clears it from your pending; ack any other mail (`tower m ack <m>`) once read.
2. The new head: the branch the author's PR comes from, shared by your worktree (`git branch --list 'tower/<checkout>*'`). `git log --oneline <named head>..<branch>` lists the commits since. If the author rebased, `git range-diff <base>..<named head> <base>..<branch>` with `<base>` the branch it lands on (`origin/main` here): `=` marks a commit whose patch is unchanged, and only the others need reading.
3. Read each new or changed commit. Does it answer your notes, and do the answers hold? Anything else it changes is reviewed as in the Steps above, with notes of its own.
4. Close as before, on the new head: `tower x reviews verdict ship <full SHA of the branch tip>` (or `fix first`), saying which commits you read and that the rest was read in your earlier verdict. Give it with `--re m<n>`, the author's mail that sent you back: a reply reaches the writer of what it answers, so the author has it whether or not you were hired with `tell`. Answer a finding the author's reply leaves open with `--re m<n>`, or mark one its fix settled `resolved` (`tower x reviews resolve m<n>`).

A re-check covers the commits since your verdict and nothing more. If the author changed the work beyond your notes enough that the earlier verdict no longer says much, give `fix first` naming the new head and ask for a fresh review.
