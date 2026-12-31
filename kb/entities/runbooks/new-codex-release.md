---
{
  "reviewed": "2026-12-31",
  "type": "runbook",
  "name": "New Codex release",
  "summary": "A Codex release outside the tested range: the board flags each worker on it, and the range moves only after `tool:codex-check` records the scenarios again on it and reads clean against the baseline and the fixtures.",
  "in": "tower",
  "refs": [
    "hub/src/shared/codex.ts#CODEX_TESTED",
    "hub/src/shared/codex.ts#CODEX_SURFACES",
    "hub/scripts/runtime-check.ts",
    "hub/scripts/runtime-check.ts#due",
    "hub/scripts/runtime-check.codex.ts#CODEX",
    "hub/scripts/runtime-check.codex.scenarios.ts#SCENARIOS",
    "hub/scripts/runtime-check.codex.scenarios.ts#MODEL",
    "hub/scripts/runtime-check.codex.fakes.ts#fakes",
    "hub/scripts/runtime-check.report.ts#scenarioDifferences",
    "hub/test/codex-shapes.json",
    "hub/test/codex.test.ts",
    "hub/test/asks.test.ts",
    "hub/test/fixtures/"
  ]
}
---
**Symptom.** The tower reads [[codex]]'s hook events, the hash it trusts a hook by, a few `-c` keys and flags, its
model list, the escape it writes as a turn fails or a dialog opens or closes, and the dialogs it answers by keys, each listed with where it is read in
[`CODEX_SURFACES`](ref:hub/src/shared/codex.ts#CODEX_SURFACES); they change between releases, and Codex ships often.
When one drifts, nothing crashes: the board goes quietly wrong, or a changed hook hash brings back Codex's "Hooks need
review" screen and the tower's hooks stop running. A card whose session runs a Codex outside
[`CODEX_TESTED`](ref:hub/src/shared/codex.ts#CODEX_TESTED) is flagged untested.

**Where to look first.** `npm run tool:codex-check -- run` records on the installed release every scenario in
[`SCENARIOS`](ref:hub/scripts/runtime-check.codex.scenarios.ts#SCENARIOS), one per fixture `test/fixtures/codex-*.jsonl`,
each driven as its fixture was, and reports everything that reads differently. It is the runner Claude's and opencode's
checks run on ([[new-claude-release]], [[new-opencode-release]]: shapes, status replays, retries, `due`, `accept`), with
Codex's part one record, [`CODEX`](ref:hub/scripts/runtime-check.codex.ts#CODEX), in its own throwaway system
(`/var/tmp/tower-codex-check`, port 4398). `npm run -s tool:codex-check -- due`
([`due`](ref:hub/scripts/runtime-check.ts#due)) exits 0 when the installed release reads above the range and no pull
request titled `Codex <release>` is open or merged, 1 when not, 2 when it can't tell: the check line of the policy that
offers the run on each new release. It reads only the installed Codex (`codex --version`), never upstream's releases.
- **Model.** The scenarios run on Codex's fast model at its lowest effort
  ([`MODEL`](ref:hub/scripts/runtime-check.codex.scenarios.ts#MODEL)), on the user's own Codex login: no key is passed,
  and each run spends that account's usage. A model the release no longer lists fails every scenario at spawn: name
  the release's fast model there.
- **Failures.** `failed` and `retried` run on a local provider
  ([`fakes`](ref:hub/scripts/runtime-check.codex.fakes.ts#fakes)) that refuses their requests, so they cost nothing. A
  release that no longer writes the escape the tower reads a failure by ([[codex]]) stops `failed` short, waiting on
  the status.
- **Queued questions.** `queued` runs on the same provider, which asks by Codex's queued question tool: the brief sends
  workers away from it, so a real model seldom uses it on cue ([[codex]]).
- **Reviewer.** Since 0.180.0 Codex's automatic review settles an eligible session's permission checks when no
  reviewer is configured, with no dialog; `permission`, `deny`, `interrupt` and `ask-permission` launch with
  `approvals_reviewer="user"` so each check draws the dialog its fixture holds, and `auto-review` launches with
  `--approve-for-me`.
- **Asks.** `ask-permission` and `ask-questions` answer Codex's dialogs through `POST /ask/answer`, refusals included,
  so a release that redraws a dialog or moves its keys fails its check ([[ask-by-keys]]); their fixtures are what
  [`asks.test.ts`](ref:hub/test/asks.test.ts) replays key by key.
- **Surfaces no fixture covers.** Every session runs the tower's hooks; no session draws "Hooks need review" (the hash
  [`codexHookHash`](ref:hub/src/shared/launch-codex.ts#codexHookHash) computes still matches Codex's own); a session the
  tower killed reads as sent home. `SubagentStart` and `SubagentStop` are not recorded: the model spawns no subagent in
  the default mode.
- **Changelog.** Codex keeps none on disk: its release notes since the tested release are read by hand for the
  surfaces `CODEX_SURFACES` lists, the hook engine's and the TUI's dialogs first.

Sessions end as their fixtures did, `/exit` typed and sent. Their conversations land in the user's own `CODEX_HOME`, as
every Codex session's do, and the folders the scenarios run in are trusted per session, so nothing is written to the
user's Codex config.

**Fix: move the range.**
1. Exit 0: raise `CODEX_TESTED.highest` to the release, and `npm run tool:codex-check -- accept` to take the baseline
   [`test/codex-shapes.json`](ref:hub/test/codex-shapes.json) on it, both in one commit. Its pull request is titled
   `Codex <release>: tested`, which `due` reads. A release that drops what an older one had raises `lowest` too.
2. Exit 1: read each difference in `<root>/report.md`. A scenario that stopped short is run again with `--only`; one
   that differs because of how it was driven (the model skipped a step the scenario waits on, or named a question's
   options otherwise) is fixed in the scenario. A key or event gone, a hook review screen, or a replay that differs
   again is drift: fix the normalizer (`src/bridge/runtimes/codex.ts`), the dialogs (`codex-asks.ts`) or the launch
   (`src/shared/launch-codex.ts`) against the recording in `<root>/recordings/`, replace the fixture with it under the
   name the tests already use (its home path, the checkout's path in the skills listing and its thread id rewritten, as
   every fixture's are: `/Users/developer`, `/Users/developer/code/tower`, `00000000-0000-7000-8000-000000000001`; since
   0.178.0 the status line draws the machine's hostname too, scrubbed to `machine-01.local`, at times in pieces with cursor moves between them, so the
   scrub is checked on the drawn text with the writes joined and the escapes stripped), update its expectation
   in [`codex.test.ts`](ref:hub/test/codex.test.ts) or `asks.test.ts` by hand, `npm test`, then raise the range. A new
   key or event is read for whether the bridge should use it, then accepted.
3. What stays human: the release notes; a surface a release changes that no scenario provokes (a targeted scenario);
   replacing a fixture; and updating `CODEX_SURFACES` and the scenarios when the tower reads something new.
