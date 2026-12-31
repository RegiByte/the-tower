---
{
  "reviewed": "2026-12-31",
  "type": "flow",
  "name": "Resume",
  "summary": "A new session continues one of the conversations an earlier session saved; which session resumes which is derived from Claude's session_id, never stored.",
  "in": "tower",
  "involves": ["operator", "tower-server", "host-daemon", "claude-code", "system-root", "log-reductions"],
  "refs": [
    "hub/src/shared/launches.ts#resumeRequest",
    "hub/src/shared/launch.ts#CARRY_ON",
    "hub/src/tower/spawning.ts#resume",
    "hub/src/tower/spawning.ts#resumeOnce",
    "hub/src/tower/spawning.ts#gate",
    "hub/src/cli.ts#towerCommand",
    "hub/src/bridge/chains.ts#heldBy",
    "hub/src/bridge/chains.ts#runsAs",
    "hub/src/system.ts#watchSystem",
    "hub/src/bridge/board.ts#checkoutGone",
    "hub/src/bridge/conversation.ts#conversationsAfter",
    "hub/src/bridge/chains.ts#resumes",
    "hub/src/bridge/chains.ts#resumedBy",
    "hub/src/bridge/chains.ts#continues",
    "hub/src/bridge/chains.ts#lineage",
    "hub/src/bridge/chains.ts#resumeName",
    "hub/src/worktrees.ts#briefFor",
    "hub/src/bridge/board.ts#unresumableAt",
    "hub/src/shared/status-words.ts#UNRESUMABLE_NAME",
    "hub/src/bridge/worktrees.ts#restoreOf",
    "hub/src/bridge/worktrees.ts#readsSince",
    "hub/src/worktrees.ts#restoreWorktree",
    "hub/src/shared/launch.ts#Restored"
  ]
}
---
```mermaid
sequenceDiagram
  participant O as [[operator]]
  participant T as [[tower-server]]
  participant F as [[log-reductions]]
  participant H as [[host-daemon]]
  participant C as [[claude-code]]
  participant R as [[system-root]]
  O->>T: GET /conversations/<id>
  T->>F: briefOf(session): every saved conversation of its worker's sessions, latest prompt and answer, last turns
  O->>T: resume {id, conversation, prompt?}
  T->>T: refuse unless the session saved that conversation and no running session is in it
  T->>T: a gone worktree restored under its name (recut, kept branch, or cut afresh), else refused as lost
  T->>H: spawn {new id, same project, same cwd, args: --name <worker's callsign> --resume <conversation> [-- [how it was restored] <prompt>]}
  H->>C: new PTY
  H->>R: new sessions/<id>.jsonl
  C->>H: SessionStart {source: resume, session_id: <conversation>}
  H->>R: h event
  R-->>F: the new session holds the conversation as resumed: chain derived
```

- **A session is a worker; a conversation is Claude's.** A session holds one or more [[conversation]]s, a
  new one after each `/clear`. Only a saved one (it got a prompt, or was itself resumed) can be resumed.
- **One Claude per conversation.** A resume is refused while a running session is already in the conversation
  ([`heldBy`](ref:hub/src/bridge/chains.ts#heldBy)): its latest conversation, or, before Claude reports one, the one
  its header's argv resumes, so a resume holds its conversation from the moment the host starts it. The refusal names
  the holder by the callsign it runs under ([`runsAs`](ref:hub/src/bridge/chains.ts#runsAs)). The tower runs
  resumes one at a time ([`resume`](ref:hub/src/tower/spawning.ts#resume)), each until the system holds the session it
  started, so two requests at once start one session. `tower resume` asks the same queue through `POST /resume` ([`towerCommand`](ref:hub/src/cli.ts#towerCommand)), and fails with the fix `tower up` when no tower runs. Resuming a conversation
  a running session has left (by `/clear`) still forks.
- **Same command.** A resume or fork starts under the `argv` command its source's header names, since each command
  may run Claude under its own account and config dir, where its conversations live. One whose command the config no
  longer names is refused (`config`), saying to bring it back; a header with none, from before named commands or a
  single-command `argv`, resumes under `argv`'s first.
- **Same restriction.** A lineage a launch contributor restricted (`tower.restricted`) resumes or forks only while
  that contributor restricts the new launch too; otherwise it is refused, naming why and the fix
  ([`unrestricted`](ref:hub/src/bridge/launch.ts#unrestricted)).
- **Same directory.** Claude files conversations by directory, so the resume runs in the source's `cwd`
  under the same project ([`resumeRequest`](ref:hub/src/shared/launches.ts#resumeRequest)). In a [[worktree]] the
  directories follow from `cwd` and the worktree line of the system prompt is composed again, with the branch read
  from git then ([`briefFor`](ref:hub/src/worktrees.ts#briefFor)), though Claude doesn't read it: `--resume` keeps
  the system prompt its conversation started with and ignores a new `--append-system-prompt`. A fork resumes in the same `cwd`, so it shares
  its parent's worktree.
- **A gone worktree comes back under its name.** If any of its folders is gone, the resume restores it first, once the
  launch is weighed, by what git reads after a fetch ([`restoreOf`](ref:hub/src/bridge/worktrees.ts#restoreOf),
  [`restoreWorktree`](ref:hub/src/worktrees.ts#restoreWorktree)): git still lists it (`lost`), its folders recut from
  their branches; its [[kept-branch]] outlived it (`kept`), checked out again; nothing of it is left (`fresh`, the
  common case once [[autotidy]] removed it with its landed branch), cut again on the branch a cut would name, from
  origin's default, which loses nothing because only landed work goes with its branch. Where none applies (a lost
  tree on a detached HEAD, several kept branches cut under the name, no default on origin) it is refused as `lost`,
  naming the fix. The resumed session is told in its first prompt, only on that resume, which restore ran, from what
  and at which commit ([`restoredPrompt`](ref:hub/src/shared/launch.ts#restoredPrompt)), so it doesn't look for a
  branch or commits that are gone: a prompt is the one channel every runtime reads on a resume, its system prompt
  being fixed. A prompt the resume carries (the user's, a hirer's, `carry-on`'s) follows the note in the same
  message; with none, the note asks the worker to make no changes, answer briefly and wait, so the restore spends one
  short turn. Its resume's hint says so wherever it is offered ([`verbHint`](ref:hub/src/shared/verb-words.ts#verbHint),
  [`RECUT_ON_RESUME`](ref:hub/src/shared/verb-words.ts#RECUT_ON_RESUME)). The reply carries `restored` too. A session that then fails to start leaves the worktree restored for the next try.
- **A restore is never tidied away.** From before its restore until its session is on duty (or already ended), the
  resume in flight holds its directory as an occupant of the worktree, as a worker on duty does, so Tidy, which never
  removes an occupied worktree, can't remove one a resume just recut before the resumed worker shows on the board.
- **Whether it can be resumed is on the board, before the click.** A worker not running whose `cwd` is no longer in
  its floor is `unresumable: 'outside'`, one whose worktree is gone and can't be restored `'gone'`
  ([`unresumableAt`](ref:hub/src/bridge/board.ts#unresumableAt), [`checkoutGone`](ref:hub/src/bridge/board.ts#checkoutGone)),
  judged only by git read since the session started ([`readsSince`](ref:hub/src/bridge/worktrees.ts#readsSince));
  it offers no `resume`, a stranded one is not on duty, and every renderer and `tower agent` say why
  ([`UNRESUMABLE_NAME`](ref:hub/src/shared/status-words.ts#UNRESUMABLE_NAME)). A worktree the resume can restore
  leaves it resumable, the card's `worktree.gone` saying its folder is gone meanwhile.
- **The chain is derived.** [`resumes`](ref:hub/src/bridge/chains.ts#resumes) links a resumed conversation
  to the nearest earlier session that saved it; [`resumedBy`](ref:hub/src/bridge/chains.ts#resumedBy) to the
  nearest later one that resumed it. A conversation resumed twice from one session forks; each link is to the
  nearest session in time, and names it by its worker's callsign
  ([`SessionLink`](ref:hub/src/bridge/chains.ts#SessionLink)) on the board and in the brief.
- **What carries over.** A resumed session that has no prompt or answer yet shows its source's; a worker's brief
  holds every session it ran as ([[brief-turns]]).
- **Same worker, or a fork.** A session whose first conversation resumes its source's latest saved one
  [`continues`](ref:hub/src/bridge/chains.ts#continues) it: the board gives it the source's [[callsign]] and
  showings ([[agent-show]]), and the source's card names it `continuedBy` (`{id, callsign}`). A resume of an earlier conversation
  (one before a `/clear`) forks a new worker. The resume runs Claude under the name that follows
  ([`resumeName`](ref:hub/src/bridge/chains.ts#resumeName)), so its peer name stays the callsign.
- **Gated as a new worker is.** Once the floor's launch contributors ran (kind `resume` or `fork`), the resume raises
  `tower/spawn.gate` ([`gate`](ref:hub/src/tower/spawning.ts#gate), [[extensions]]): no hire, so the core's limits
  pass it, and an extension's refusal refuses it before the host starts anything.
- **A prompt rides along.** `resume` takes an optional `prompt`, passed after `--` as a spawn's is; a stranded worker
  cut off mid-turn offers `carry-on` ([[carry-on]]), and without a prompt it resumes idle. `tower resume <id>
  [--carry-on]` resumes the latest saved conversation.
