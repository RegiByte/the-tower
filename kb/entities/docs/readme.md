---
{
  "reviewed": "2026-12-29",
  "type": "doc",
  "name": "README",
  "summary": "The repository's front page takes a new user from installation to a first worker, a crew and ways to extend the tower. Check the requirements, runtime table and examples against their sources when those change.",
  "in": "tower",
  "refs": [
    "hub/scripts/setup.ts",
    "hub/src/doctor.ts#readiness",
    "hub/src/init.ts#initialConfig",
    "hub/src/views/skyline.ts",
    "hub/src/shared/claude.ts#CLAUDE_TESTED",
    "hub/src/shared/codex.ts#CODEX_TESTED",
    "hub/src/shared/opencode.ts#OPENCODE_TESTED",
    "hub/src/bridge/board.ts#DECLARED",
    "hub/src/messaging/wakes.ts#takesNotices",
    "hub/src/cli.ts#main",
    "hub/src/app.ts#openApp",
    "hub/src/shared/model.ts#PROJECT_KEYS",
    "hub/src/renderers.ts#BUILT_INS",
    "hub/extensions/registries/extension.json"
  ]
}
---
`README.md` introduces the tower through [[setup]], a first worker and [[crews]]. Its runtime table copies
[`CLAUDE_TESTED`](ref:hub/src/shared/claude.ts#CLAUDE_TESTED), [`CODEX_TESTED`](ref:hub/src/shared/codex.ts#CODEX_TESTED)
and [`OPENCODE_TESTED`](ref:hub/src/shared/opencode.ts#OPENCODE_TESTED). All three can exchange mail
([[messaging-log]]). Which workers get notices is a separate question ([[messaging-wakes]]).

The examples show how to shape a floor with [[policies]] and [[collections]], share [[extensions]] through
[[registries]], and build a renderer. The page and The Week are [built in](ref:hub/src/renderers.ts#BUILT_INS).
The [[phone]] and [[tower3d]] renderers come from bundled extensions. The command reference covers common
[[tower-cli]] verbs and the [[macos-app]].

Recheck those claims when their sources change. The full references are [[docs-usage]], [[docs-config]],
[[docs-extending]], [[principles]], `AGENTS.md` and [[third-party]].
