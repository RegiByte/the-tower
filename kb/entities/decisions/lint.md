---
{
  "reviewed": "2026-12-29",
  "type": "decision",
  "name": "Opt-in whole-tree linting",
  "summary": "A pinned Oxlint profile gives fast feedback after edits on correctness and renderer imports.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-23",
  "refs": [
    "hub/.oxlintrc.json",
    "hub/package.json",
    "hub/AGENTS.md",
    "hub/.github/workflows/ci.yml"
  ]
}
---

## Context

Type checking alone lets a renderer import internal URLs outside the [[renderer-api-contract]].

## Decision

Run `npm run lint` locally over the whole tree. Enable rules individually as errors. Each addition
states the defect it catches in the pull request and lands clean with no known false positives.

## Alternatives considered

Category presets flag deliberate idioms such as short-circuit calls and imports used only in JSDoc.
A full scan takes a fraction of a second, so selecting changed files would add a choice of diff base
for little benefit.

## Consequences

Lint stays opt-in, outside CI and `npm run check`. Review still covers computed import URLs.
When adding code under a hidden root directory, include it alongside `.claude` in the config.
