---
{
  "reviewed": "2026-12-28",
  "type": "doc",
  "name": "PRINCIPLES.md",
  "summary": "The rules a change to the repository keeps, each with its reason and the decision behind it; loaded into every agent's context and taking precedence over a contributor's own or their agent's general instructions when working here.",
  "in": "tower",
  "refs": [
    "hub/PRINCIPLES.md",
    "hub/CLAUDE.md",
    "hub/AGENTS.md",
    "hub/extensions/reviews/skills/review/SKILL.md"
  ]
}
---
`PRINCIPLES.md` at the repository root states the values the architecture rests on as rules a diff can be checked
against: the system (Unix, Emacs, open systems, processes of data, [[not-a-framework]], [[unused-costs-nothing]]), state ([[logs-are-facts]], [[fold-checkpoints]], [[system-root]]),
code ([[functional-core]], [[composition-over-optionality]], [[machines]], [[fail-clearly]], [[interaction-quality]]) and boundaries
([[renderer-is-disposable]], [[surface-parity]], [[extensions]], [[replaceable-dependencies]], [[agents-have-every-capability]], [[host-owns-ptys]], [[env-scrub]],
[[renderer-api-contract]]). Each rule names its decision; the decision holds the reasoning.

Claude loads it through `CLAUDE.md`, which imports it before `AGENTS.md`; other agents read only `AGENTS.md`, whose
first line sends them to it. The reviews extension's `reviews:review` skill has a reviewer check a diff against the project's stated rules
([[reviewer]]).

A change that has to break a rule changes the rule and its decision in the same pull request. A decision that
changes what a rule says updates the rule.
