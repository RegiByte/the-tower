---
{
  "reviewed": "2026-12-29",
  "type": "decision",
  "name": "The system prompt carries the everyday recipes; the tower:handbook skill is the handbook",
  "summary": "The three runtimes share a brief for startup, peer contact, showing work, stopping by PID and worktree safety. The directory gives current values. Skills and extension guidance teach tasks on demand.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-10-07",
  "refs": [
    "hub/src/shared/launch.ts#towerBrief",
    "hub/src/shared/launch-opencode.ts#opencodeSpawn",
    "hub/extensions/drafts/server.ts",
    "hub/src/mod/skills/handbook/SKILL.md"
  ]
}
---
**Problem.** A worker learns the tower from two texts: the tower brief in its system prompt, sent on every turn,
and the `tower:handbook` skill, loaded only when a session decides to. The verbs workers use right without loading
the skill are the ones the brief spells out, and a session that never loads the skill still has to show its work,
keep its ideas and reach a peer correctly.

**Decision.**
- The tower brief ([`towerBrief`](ref:hub/src/shared/launch.ts#towerBrief)) is a short list, most important first:
  run `tower whoami` as you start and read context use there and in `tower agents` when measured;
  reach a worker by its **message as** name from `tower agents`, signing with your
  callsign and naming commits and paths; every file or page made for the user gets `tower show` (a path named in
  an answer is not shown), kept where it lasts rather than in a temporary folder unless it is throwaway, shown
  again after a change, and made as a local html file rather than a claude.ai artifact unless the user asks for one; what it starts it stops by PID, since `pkill -f` or `killall` with a pattern matches other
  workers, whose command lines carry their briefs and paths. Every worker gets the rule against creating or removing
  worktrees unasked, even in a main checkout. A worker in a worktree also gets the paths and edit boundary.
  Every worker learns to edit kept items in place before any extension teaches how to add one ([[workers-edit-kept-items]]).
  Where the floor has drafts, the drafts extension's launch contributor adds the line that sends off-goal ideas and
  later prompts to `tower keep drafts`. The last lines point to the messaging and handbook skills.
- Codex and opencode have no SendMessage. Their reaching line
  ([`MAIL_REACHING_LINE`](ref:hub/src/shared/launch.ts#MAIL_REACHING_LINE)) names the tower's mail, `tower m send
  @CALLSIGN`, which reaches a worker on any runtime. The tower's opencode plugin adds it to every
  request, from the option its launch's config gives it
  ([`opencodeSpawn`](ref:hub/src/shared/launch-opencode.ts#opencodeSpawn)).
- The handbook covers peer exceptions, hiring and crews, keeping, policies, shelf and config edits, worktree
  practice and the API. Live values belong to `whoami` and `agents` ([[agent-directory]]). The messaging skill
  teaches the mail commands ([[messaging-cli]]). The reviews extension owns review guidance ([[review-threads]]).
- The brief's last line names the shelf and the config: a worker cold to the tower read the user's "shelf" as a
  collection, since neither text said the word.
- Showing and stopping are tooling, not rules: they say how the tower sees a worker's files and what its command
  lines hold, and leave where files go to the user's own instructions. Workers named files' paths without showing
  them, and showed files from temporary folders a later renderer couldn't reach; checkers stopping their dev servers
  with `pkill -f` killed every worker on a machine (on macOS a trailing `-n` is read as a second pattern, matching
  every `--name`).

**Alternatives considered.**
- *Keep "load the skill first" in the brief.* It was written for Haiku, which read "reach out to Q-61" as a job for
  `SendMessage` alone ([[agent-directory]]). The brief now carries the recipe that prevents that, and a session that
  never loads the skill still does it right.
- *The whole skill in the system prompt.* It is sent on every turn of every session, and most turns need none of
  reviews, hiring or the API.

**Impact.** One composer keeps the everyday lines in order across all three runtimes. A Claude session gets the brief its conversation
started with: `--resume` ignores a new `--append-system-prompt`, so a changed brief reaches a resumed Claude worker
only in a new conversation. An opencode resume composes its config again, so it carries the current brief.
A change to the brief runs `tool:evals` first, whose cases guard its lines against the slips they came from
([[worker-evals]]).
