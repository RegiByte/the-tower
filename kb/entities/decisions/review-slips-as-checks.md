---
{
  "reviewed": "2026-12-30",
  "type": "decision",
  "name": "A repeated review slip becomes a check",
  "summary": "A slip reviews catch again and again, that a machine finds without false positives, becomes a tell in tool:tells, run in CI.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-29",
  "refs": [
    "hub/scripts/tells.ts",
    "hub/scripts/playground-check.ts",
    "hub/.github/workflows/ci.yml",
    "hub/AGENTS.md"
  ]
}
---

## Context

Workers repeat the same slips, and reviewers catch them by hand each time. A reviewer's note fixes one
instance and teaches one worker; the next worker makes the same slip, and the next reviewer spends a note on
it again. Prose in `AGENTS.md` or a worker's memory doesn't stop it either: the slip comes from editing, not
from not knowing the rule.

## Decision

A slip that review threads have caught at least twice, and that a machine can find without judgment and
without false positives, becomes a tell in [`tool:tells`](ref:hub/scripts/tells.ts), which CI and
`npm run check` run. Its failure names the fix. It lands passing on `main`, its existing hits fixed in the
same pull request. A slip that needs judgment to see stays with review.

The checks are for the development of this repository only. Nothing in them runs on a user's floor or in
what extensions do.

The tells today:

- **Side stripes**: a bar down one side of a box, the first of the design rules ([[design-system]]).
- **Stacked doc blocks**: a `/**` block that closes on the line right above another opens. It comes of
  inserting a declaration between another's doc and that declaration, or of leaving a removed declaration's
  doc behind. The declaration under both then carries a doc written for something else, and the declaration
  it was written for has none. Review threads caught it more often than any other slip a machine can find. A
  block that stands alone (`@typedef`, `@callback`, `@import`) may sit above another.

The same reasoning holds for a slip no reviewer saw: a playground scene whose fixture fell behind what its view
reads drew an error, unseen, since `tool:lib-ui` opens only the scenes its steps drive and CI lets it fail.
[`test:playground`](ref:hub/scripts/playground-check.ts), a blocking step of CI's `boots` job, opens every
scene and fails naming each one that can't draw.

## Alternatives considered

An Oxlint rule, through Oxlint's JavaScript plugins, would see the syntax tree rather than lines. Lint is
opt-in and outside CI ([[lint]]), the plugins are still experimental, and both tells are found reliably by
lines. Weighed and left with review:

- A comment that contrasts with a rejected alternative ("instead of", "rather than"): the same words are
  how the tower's comments state a domain rule, so a check would flag good comments, and review threads
  didn't flag it twice.
- Two blank lines left after removing code: caught four times, but a line-based check can't tell code from
  a template literal that holds blank lines, and the tree has no tokenizer to tell them apart. That is a
  formatter's job.
- `pkill` or `killall` in scripts, a bare `#<n>` for a pull request in docs, and a real home folder in a
  committed file: no review thread caught one in a committed file, and the last can't be told from the
  placeholders fixtures use without naming the real one.

## Consequences

A new tell is added to `scripts/tells.ts` and its header, with the review notes it came from named in its
pull request. A tell's hits on `main` are fixed when it lands, so a later failure is always the change's own.
