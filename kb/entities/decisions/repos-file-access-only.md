---
{
  "reviewed": "2026-12-29",
  "type": "decision",
  "name": "A project's other repos are file access only",
  "summary": "Claude sessions get the project's other dirs as permissions.additionalDirectories: only the directory a session starts in loads CLAUDE.md, skills, commands and agents.",
  "in": "host",
  "status": "accepted",
  "date": "2026-10-05",
  "refs": [
    "hub/src/shared/launch.ts#settingsArgs",
    "hub/src/shared/launch.ts#grantedDirs",
    "hub/src/shared/model.ts#sessionDirs",
    "hub/src/shared/launch-opencode.ts#opencodeSpawn"
  ]
}
---
**Context.** Sessions got the project's other dirs with `--add-dir`, which also loads each dir's `.claude/`
skills, commands and agents, so a session in a three-repo project listed a skill kept in every repo three times.

**Decision.** [`settingsArgs`](ref:hub/src/shared/launch.ts#settingsArgs) passes the dirs as
`permissions.additionalDirectories` in the session's `--settings`, composed by clients since 2026-10-08
([[host-owns-ptys]]): the same file access, none of the config loading.
The directory a session starts in (the [[hub]] or the repo chosen at spawn) is the only one that configures it.
Checked on Claude Code 2.1.289: with `--add-dir` a repo's skill is listed; with `additionalDirectories` it is not,
and the repo's files read without a prompt either way.

The dirs are [`sessionDirs`](ref:hub/src/shared/model.ts#sessionDirs) of the session's `cwd` but its own: a session
in a [[worktree]] gets the same worktree of the project's other repos, never their main checkouts
([[tower-cuts-worktrees]]).

**Alternatives considered.** `--add-dir` with skills disabled: no flag does it (`--disable-slash-commands` drops
every skill). Keeping skills out of repos:
puts the fix on every repo instead of the tower.

**Consequences.** A repo's own skills are reachable only from a session started in it. A repo's CLAUDE.md was never
loaded (that takes `CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1`), and still is not. The directories outside
the project's repos are granted the same way ([`grantedDirs`](ref:hub/src/shared/launch.ts#grantedDirs)): the floor's
collections directory and the tower-wide one ([[workers-edit-kept-items]]), and in a [[worktree]] the directory sources of its links
([[tower-cuts-worktrees]]). Since Claude Code 2.1.326, `--add-dir` asks to trust a directory outside a trusted one at
every session start, an answer that holds for that session only, because the directory's `.claude/` loads; a directory
in `additionalDirectories` it doesn't ask about, and an edit there in `acceptEdits` or auto mode asks no permission,
as with `--add-dir`. The settings are the clients' ([[host-owns-ptys]]).
An opencode session's launch passes none of these directories
([`opencodeSpawn`](ref:hub/src/shared/launch-opencode.ts#opencodeSpawn)).

The user-facing docs say it as well: [[docs-config]] (`repos`), [[readme]] and [[docs-usage]]; each refs
[`settingsArgs`](ref:hub/src/shared/launch.ts#settingsArgs), so a change in how repos are granted re-checks them.
