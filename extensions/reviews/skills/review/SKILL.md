---
name: review
allowed-tools: Bash(tower *), Bash(git *)
description: Review another tower worker's unlanded work, re-check its fix-ups when its author sends you back, and leave the findings as notes on its checkout's review thread. Use when started on this skill with a callsign (`/reviews:review <CALLSIGN> [tell]` on Claude, a prompt naming the skill elsewhere), or when the user or a worker asks you to review a worker's work yourself. To get your own work reviewed, or have someone else review a worker, use `reviews:threads`.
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
2. **What's already said.** `tower x reviews thread`: with no checkout named it reads the author's thread, which is yours. Never pass a path. Don't repeat a note already there; answer it with `--re <k>` if you have something to add.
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

Write one note per finding, anchored to the lines it is about:

```bash
tower x reviews note --at <repo>:<path>:<from>-<to> <<'EOF'
**bug** · correctness
What goes wrong, as a concrete scenario: these inputs or this state → this wrong result.
The fix, if it is clear.
EOF
```

- **On Codex**, which asks for approval before a heredoc, pass the note in single quotes, one command per note, with ’ for every apostrophe in it: `tower x reviews note --at <repo>:<path>:<from>-<to> --body '…'`.
- The severity comes first: **bug** (wrong behavior), **risk** (breaks under conditions worth naming), **nit** (worth a line, not a blocker). The category comes after it: correctness, goal, tests, simplification, efficiency.
- The lines are quoted from your fork, the version you read. Anchor the smallest range that shows the problem.
- Before closing, read the thread again for new findings. Write one unanchored closing note. Put only `**ship** <full SHA>`, `**fix first** <full SHA>` or `**rethink** <full SHA>` on the first line, `<full SHA>` the commit you reviewed: run `git rev-parse HEAD` in the floor’s main repo **in your own worktree** before making any commits. A verdict holds for that commit and any rebase of it that keeps the patches it adds to the branch it lands on (those that branch doesn't hold yet); a changed patch needs a fresh review. If the tip is a `Snapshot of …` commit, it includes uncommitted work and cannot clear a PR: for a PR review, write `**fix first**` naming it and ask the author to commit the work for a fresh review. Below that line, describe what you checked and ran and identify the snapshots of any other repos you reviewed.
- What lands on your verdict is the reviews extension's landing rule (`landingProblems` in its `client/reviews.ts`), as a project adopts it: a **bug** or **risk** waits for the author's answer even after your ship, and a nit or remark never holds the work.

## Deliver, then stop

- With `tell`: once at least one note was written, `tower x reviews send <CALLSIGN>` mails the author a pointer to your notes. When the author reports to another worker (its crew lead, otherwise its hirer), the send carrying your verdict copies that lead by itself, so the lead knows the review is in even if the author stalls; a send without a verdict of yours reaches the author alone. Don't add `--cc` for the lead. If a note was refused, fix it and write it again before sending; never send after a failed note.
- Without it, leave the notes: the user reads them in the Reviews tab and sends them on. When the author reports to another worker, still tell that lead the verdict, in one line: your callsign, the author's, the verdict and the thread (`tower x reviews thread`), with `tower m send @<LEAD>`.

If your author goes home before your verdict, you stay on duty under its lead, and mail tells you both: finish the review and send it as that mail says.

Then stop. Never wait for the author's answers, and never review again unless you are asked.

## Sent back

After your verdict you stay on duty until your author goes home. When the author sends you back (review mail from it pointing to its answers), re-check what changed since the head your verdict named, and only that:

1. `tower x reviews thread`: the author's answers to your notes.
2. The new head: the branch the author's PR comes from, shared by your worktree (`git branch --list 'tower/<checkout>*'`). `git log --oneline <named head>..<branch>` lists the commits since. If the author rebased, `git range-diff <base>..<named head> <base>..<branch>` with `<base>` the branch it lands on (`origin/main` here): `=` marks a commit whose patch is unchanged, and only the others need reading.
3. Read each new or changed commit. Does it answer your notes, and do the answers hold? Anything else it changes is reviewed as in the Steps above, with notes of its own.
4. Close as before, on the new head: `**ship** <full SHA of the branch tip>` (or `**fix first**`), saying which commits you read and that the rest was read in your earlier verdict. Then send it to your author.

A re-check covers the commits since your verdict and nothing more. If the author changed the work beyond your notes enough that the earlier verdict no longer says much, write `**fix first**` naming the new head and ask for a fresh review.
