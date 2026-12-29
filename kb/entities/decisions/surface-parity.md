---
{
  "reviewed": "2026-12-29",
  "type": "decision",
  "name": "Content offers the same wherever it appears",
  "summary": "A change to content shown in more than one place (the page, the phone, Tower 3D, shown documents, messages, the shelf, workers through verbs) reaches each in the same pull request; its Surfaces section says so place by place, a reviewer checks those lines against the code, and only a closed list of reasons keeps a change in one place.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-28",
  "refs": [
    "hub/PRINCIPLES.md",
    "hub/AGENTS.md",
    "hub/extensions/reviews/skills/review/SKILL.md",
    "hub/src/views/shown.ts#mount",
    "hub/extensions/phone/renderer/renderer.json"
  ],
  "links": [
    { "to": "renderer-is-disposable", "verb": "follows", "carries": "a capability every renderer can reach; this asks that each one showing the content got it" },
    { "to": "agents-have-every-capability", "verb": "follows", "carries": "workers, through verbs, are one of the places" },
    { "to": "reviewer", "verb": "uses", "carries": "the review skill's check of a PR's Surfaces lines" }
  ]
}
---
**Problem.** The same content appears in many places: a markdown document on the page, on the phone, in a message,
on the shelf, as something a worker showed; a worker in the page's dialogs and in Tower 3D. Drawn by separate paths,
it drifts: a feature lands where its author was looking and is missing everywhere else, and nothing on a pull request
asks the question.

**Why.** The user meets one tower, not one renderer. [[renderer-is-disposable]] makes every capability reachable by
every renderer and [[agents-have-every-capability]] by every worker; neither asks whether each place that shows the
content got the change. That question is cheapest when the author answers it, and only works when a reviewer checks
the answer against the code.

**How.**
- *One render path, hosted in each place.* Content drawn alike is drawn by one view, mounted wherever it appears: the
  views by type in `src/views` ([`shown`](ref:hub/src/views/shown.ts#mount) among them) fill the regions the page and
  the [phone](ref:hub/extensions/phone/renderer/renderer.json) offer. A fix to a copy is a fix to every copy, or a move
  to the shared path.
- *The author says where.* `AGENTS.md` asks every PR body for a **Surfaces** section: each place the changed content
  appears, one line each, with the change or the exception below that keeps it out.
- *The reviewer checks.* The `reviews:review` skill holds those lines against the code and flags a change to shared
  content that reaches one place, or a fix made in one copy of duplicated logic ([[reviewer]]).
- *The closed list.* A change may stay out of a place only for one of these, named in its line:
  - *The medium can't hold it:* it is bound to what only one place has (Tower 3D's scene and its play, a touch
    gesture, the macOS app's native window). What the content offers beyond that still reaches the others.
  - *That place never shows the content:* bringing it there is a new feature, not a missed one.
  - *How it is drawn, not what it offers:* layout, density and look may differ between renderers, as long as the
    content and what the user can do with it are the same.
  - *Outside the repository:* a user's own renderer or a registry's extension is reached through the shared view or the
    board it reads, not edited.

  "Later", "a separate PR" and "few use that surface" are not reasons. Work too large for one pull request makes a
  pull request too large, not a surface optional. A capability a user triggers is never on the list for workers: it
  is a verb.

**Alternatives considered.** *A GitHub pull request template*: workers open pull requests with
`gh pr create --body`, which never shows it, so the question would reach no one. *An open-ended "where it makes
sense"*: every omission finds a reason; a closed list turns each into a named, checkable claim. *An automated check*:
which places show a given piece of content is a judgment a reviewer reading the diff makes better than a script.

**Impact.** Every pull request carries a Surfaces section and every review checks it; [[principles]] states the rule.
A change that genuinely needs a new exception adds it to this list in its pull request.
