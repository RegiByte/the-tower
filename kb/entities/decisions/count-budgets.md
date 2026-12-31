---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "Budgets on counts, never time",
  "summary": "CI holds what the tower sends to byte budgets per part of the board, per card and per archived card, and the page boot to a budget of requests and modules, each with headroom, and the text a new worker is launched with to its exact measure by part: counts that barely move between runs, never timings, which flake on a shared runner.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-29",
  "refs": [
    "hub/test/budgets.test.ts#BOARD",
    "hub/test/budgets.test.ts#CARD",
    "hub/test/budgets.test.ts#ARCHIVED",
    "hub/test/budgets.test.ts#LAUNCH",
    "hub/src/bridge/launch.ts#claudeLaunchText",
    "hub/src/bridge/launch.ts#codexLaunchText",
    "hub/scripts/page-boot.ts#BOOT_REQUESTS",
    "hub/scripts/tower-alone.ts#withTower",
    "hub/src/tower/perf.ts"
  ]
}
---
**Problem.** The tower had probes (`tool:start`, the perf extension's timings, `tool:frames`, the tower log's
over-50-ms warnings) and nothing that failed when the board doubled, the page's boot gained a hundred requests or a
card grew a large part. A regression surfaced months later, measured by hand, not in the pull request that caused it.

**Why.** A timing gate on a shared CI runner flakes, and a flaky gate is soon ignored. The bytes of a board built
from the same logs, and the modules a page requests to draw the same system, are counts: they move only when the code
does. Gating on them catches growth where it is added, at no cost to what the tower can do: a deliberate growth
raises its budget in the same pull request, which says why.

**How.**
- *Board and archive bytes* ([`budgets.test.ts`](ref:hub/test/budgets.test.ts#BOARD)): a tower alone
  ([`withTower`](ref:hub/scripts/tower-alone.ts#withTower)) runs every bundled extension over every recorded session
  log in `test/fixtures/`, each once started minutes ago and once days ago. Its first board's message is measured per
  top-level part (an extension's part at `x.<cap>`), per floor and per card ([`CARD`](ref:hub/test/budgets.test.ts#CARD)),
  and `GET /archive/<project>` per archived card ([`ARCHIVED`](ref:hub/test/budgets.test.ts#ARCHIVED)). A part with
  no budget of its own counts in its level's `rest`; a failure names each part over its budget, and the largest
  parts of a `rest` over its own. Paths under the throwaway root count as `<root>` and under the checkout as
  `<checkout>`, so where either sits doesn't move them. The tower alone sees a machine that runs no process (`ps` and
  `lsof` that list nothing come first on its PATH): the tower ties a process to a session by the `TOWER_SESSION_ID` in
  its environment, machine-wide, so a process elsewhere carrying a fixture's id (another checkout's `test:api` acting as
  a recorded worker, a sandbox seeded from the fixtures) would add a leftover to that card's floor and a Tidy to its
  actions. It runs in about a second with the other tests.
- *Page boot requests* ([`BOOT_REQUESTS`](ref:hub/scripts/page-boot.ts#BOOT_REQUESTS)): the boot check in headless
  Chrome counts the URLs the page requests from its load to its floor unfolded, and the distinct modules among them.
- *Launch text bytes* ([`LAUNCH`](ref:hub/test/budgets.test.ts#LAUNCH)): a tower alone with every bundled extension on
  its defaults answers `runtimes/claude/launch` for one floor ([`claudeLaunchText`](ref:hub/src/bridge/launch.ts#claudeLaunchText),
  the read `tower launch` prints): the whole appended system prompt, and by part the tower's brief, each launch
  contributor's text and each skill's description. Every worker reads that text in every request, and it grows one
  reasonable paragraph at a time, so each part is held to its measure exactly: it has no timestamps to absorb, and a
  shrink fails too, so the baseline follows a trim down. The failure names each part that moved, and says text needed
  only for some tasks belongs in a skill. It measures the bundled set: extensions a user adds are theirs to read with
  `tower launch`. It measures Claude's alone: Codex's and opencode's reads
  ([`codexLaunchText`](ref:hub/src/bridge/launch.ts#codexLaunchText)) compose the same brief lines, contributor texts
  and skill descriptions around a few lines of their own (an opencode worker's brief differs by its line on reaching
  another worker; Codex's adds a line on asking and the frame of its skills list, which names each skill's file), and
  no bundled contributor's text varies by runtime, so Claude's measure moves for every change the others would. The
  failure says `tower launch --runtime codex` shows the largest of the three.
- Budgets sit about a quarter over what was measured, a `rest` about half, so timestamps and an extension's `slow`
  problem on a busy runner don't trip them, and a doubling does.
- Timings stay for people to read: the perf extension ([`perf.ts`](ref:hub/src/tower/perf.ts)) and `tool:start`,
  compared on one machine.

**Alternatives considered.**
- *Timing gates* (board build, boot time): flaky on shared runners, which is what made counts the rule.
- *A byte budget as the guard against an undiffable list*: a list re-sent whole on every change is a structural
  defect that stays small in bytes; the id-keyed check in `test/board-lists.test.ts` catches that class
  ([[renderer-api-contract]]), and these budgets catch size.
- *Folds per event*: the session fold steps once per appended event by construction, and how many board builds an
  event causes depends on the publisher's coalescing timer, so the count is a timing in disguise. An extension's folds
  run once per subject per build, a count of the fixture rather than of a regression.
- *Seeding the fixtures under ids no other system uses*: ids sit in the bytes measured and in the events that chain
  sessions, so each would be rewritten at the same length throughout every log, and the measure would still read the
  machine's processes, only less likely to match.
- *Building the board in-process from the bridge alone*: fully deterministic, but it leaves out every extension: their
  parts and what the board says of them, `extensions`, the fixture board's largest part.
- *Launch text with headroom, like the board's*: it would let several paragraphs in before failing, and nothing in it
  moves between runs.
- *Measuring Codex's and opencode's launch text too*: every brief or skill description edit would then move three
  baselines for what one already catches, and the text only Codex has is a few constants in `launch-codex.ts`, whose
  diff shows them. Codex's measure would also carry each skill's file path, which moves with where the checkout sits.
- *Budgets measured on the real system*: its board is several times the fixtures', but it isn't reproducible in CI.
  Fixtures catch relative growth, which is what a gate needs.

**Impact.** A pull request that grows the board, a card, an archived card, the page's boot past its budget, or the launch text at all, fails
with what grew and the line to raise; the budgets move in reviewed commits, so the record of the tower's size is in
git.
