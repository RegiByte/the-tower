---
{
  "reviewed": "2026-12-29",
  "type": "decision",
  "name": "Budgets on counts, never time",
  "summary": "CI holds what the tower sends to byte budgets per part of the board, per card and per archived card, and the page boot to a budget of requests and modules, each with headroom: counts that barely move between runs, never timings, which flake on a shared runner.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-29",
  "refs": [
    "hub/test/budgets.test.ts#BOARD",
    "hub/test/budgets.test.ts#CARD",
    "hub/test/budgets.test.ts#ARCHIVED",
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
  `<checkout>`, so where either sits doesn't move them. It runs in about a second with the other tests.
- *Page boot requests* ([`BOOT_REQUESTS`](ref:hub/scripts/page-boot.ts#BOOT_REQUESTS)): the boot check in headless
  Chrome counts the URLs the page requests from its load to its floor unfolded, and the distinct modules among them.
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
- *Building the board in-process from the bridge alone*: fully deterministic, but it leaves out every extension: their
  parts and what the board says of them, `extensions`, the fixture board's largest part.
- *Budgets measured on the real system*: its board is several times the fixtures', but it isn't reproducible in CI.
  Fixtures catch relative growth, which is what a gate needs.

**Impact.** A pull request that grows the board, a card, an archived card or the page's boot past its budget fails
with what grew and the line to raise; the budgets move in reviewed commits, so the record of the tower's size is in
git.
