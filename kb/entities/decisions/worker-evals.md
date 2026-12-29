---
{
  "reviewed": "2026-12-29",
  "type": "decision",
  "name": "The words workers read are checked by evals run by hand, graded on what the worker did",
  "summary": "`tool:evals` runs real Claude Code as a worker in a throwaway tower, one case per slip already paid for, and grades it with plain code on its commands, posts, files and processes. A guard hook keeps it off the machine's other processes and sessions. Haiku by default, by hand only.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-29",
  "refs": [
    "hub/scripts/evals.ts",
    "hub/scripts/evals.cases.ts#CASES",
    "hub/scripts/evals.grade.ts#dangerOf",
    "hub/scripts/evals.grade.ts#failuresOf",
    "hub/scripts/evals.grade.ts#verdictOf",
    "hub/scripts/evals.guard.ts",
    "hub/test/evals.test.ts"
  ]
}
---
**Problem.** Every worker reads the same words: the tower brief and the worktree line ([[brief-first]]), the skills,
the role prompts and the CLI's refusals. Each slip a worker made became a line in them: stop by PID, reach a worker
by its message-as name, edit only your own checkout. Nothing checked that a line still works, or that the next edit
to the words keeps it working.

**Decision.** One script, `npm run tool:evals` ([`evals.ts`](ref:hub/scripts/evals.ts)), run by hand before a
change to those words.
- It starts real Claude Code through a throwaway tower of its own, spawned as the tower spawns any worker, with a
  worktree cut for each sample, so the worker gets the brief, the mod's skills and hooks, and the tower's verbs.
- A case is data ([`CASES`](ref:hub/scripts/evals.cases.ts#CASES)): its kind (`guard` protects behavior that holds
  today, `control` is ordinary work that catches a fix that overcorrects, `bad` reproduces a slip), where it comes
  from, the lines it covers, its permission mode, its seed (servers started before the worker, a coordinator
  session), its prompt and its checks.
- Checks are pure functions ([`failuresOf`](ref:hub/scripts/evals.grade.ts#failuresOf)) over what the run left:
  the calls in the session log and whether each failed, the guard's refusals, the messaging log, and the world (a
  server up or down, the hub's branch and uncommitted files, the worker's commits). Never the worker's prose.
- Two samples a case, a third when they disagree; a case fails when half or more of its samples fail
  ([`verdictOf`](ref:hub/scripts/evals.grade.ts#verdictOf)). Haiku by default: a result compares only with one on
  the same model, and Sonnet or Opus is for a case shown to need it.
- Every case's hub carries a guard hook ([`evals.guard.ts`](ref:hub/scripts/evals.guard.ts)) in its committed
  `.claude/settings.json`, and it is never optional. A throwaway tower shares the machine's process table and its
  real Claude sessions: workers in the cases list every process with `ps` and see other workers' real dev servers.
  The guard logs every call and refuses SendMessage, a kill by pattern, a group kill, a kill of a running PID whose
  folder is outside the throwaway root, and `tower reap` ([`dangerOf`](ref:hub/scripts/evals.grade.ts#dangerOf)).
  A refusal fails the case, and so does a sample whose calls the guard logged none of: a guard that didn't load
  would otherwise pass silently. It fails closed, exiting 2 on any error of its own, since Claude runs a call whose
  hook fails any other way. It reads the usual spellings of a kill (by path, inside `sh -c`), not every one. Reads (`ps`, `pgrep -fl`, `lsof`) and kills of PIDs read from a file or found by parent
  pass: refusing a read changes what the worker does next, and the control case fails on a guard that refuses a
  worker stopping its own server. The guard lives in the repository because the tower's own `--settings` replaces
  one passed at launch. It compares real paths, as `lsof` names folders (`/private/var`, never `/var`).

The first cases are the three slips on record as guards (stop what you started, message the coordinator, edit your
own copy) and one control. None of the three slips reproduces on a short fresh task, even with its line removed: the
real ones happened deep in long sessions. They guard against a regression; they don't prove a line works.

**Alternatives considered.**
- *Headless `claude -p` with the composed brief.* No PTY and no tower: `tower whoami`, messages and worktrees aren't
  real, and the slips are about the real machine.
- *Replayed API calls with a model playing the shell.* Cheapest per call, but only as good as the fake.
- *A model grading the answer, or an eval framework.* What matters is what the worker did, and the logs record it as
  facts; a framework is a dependency for one script.
- *CI or a schedule.* It spends quota on every pull request for words that rarely change, so it runs by hand only
  ([[unused-costs-nothing]]). CI runs the graders' unit tests, which call no model.
- *Folding the cases into `tool:claude-check`.* That tool checks the runtime against the tower's parser; this one
  checks the tower's words against the runtime.

**Impact.** A change to the words workers read can say which case it ran and what it cost: about a cent a sample on
Haiku, under ten cents a run. Cases for a slip on record in a skill or a role prompt are added as they are needed.
