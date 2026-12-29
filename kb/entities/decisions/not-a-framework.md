---
{
  "reviewed": "2026-12-29",
  "type": "decision",
  "name": "Not a framework: grow through the contribution points that exist",
  "summary": "A new capability rides a contribution point the manifest already has before it gets a registration system of its own, and a new abstraction arrives with the concrete case that needs it, so the tower's pieces don't add up to a framework nobody chose.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-24",
  "refs": [
    "hub/PRINCIPLES.md",
    "hub/src/shared/extensions.ts#Manifest",
    "hub/src/shared/extensions.ts#Started"
  ]
}
---
**Problem.** Renderers, elements, themes, contextual actions, shelf items and annotations each look reasonable on
their own. Added one at a time, each with its own way to register, its own lifecycle and its own conventions, they
become an application framework: something an extension author must learn whole before contributing a part, and that
no one designed.

**Why.** The tower's promise to an author is that a capability can be added without understanding the whole
application ([[extensions]]). Every new registration mechanism is one more thing to learn, version and keep working
([[renderer-api-contract]]). An abstraction built for imagined uses fits none of the real ones when they come, and
still has to be carried.

**How.**
- *Ride what exists.* A capability lands as one more kind in the manifest's contributions
  ([`Manifest`](ref:hub/src/shared/extensions.ts#Manifest): verbs, commands, slots, regions, items, renderers, themes)
  or in the server module's ([`Started`](ref:hub/src/shared/extensions.ts#Started): verbs, folds,
  slots, launch), resolved, versioned and listed like the rest, before it gets a registry of its own. Shelf items and
  renderers began as config keys and became manifest contributions, not separate systems.
- *A concrete case first.* A new abstraction or primitive comes with the case that needs it today, and is shaped by
  enough real cases to fit the next one. "Open systems first" says what to build once the cases are in hand; this rule
  says not to build it before.
- *Small contracts.* No dependency-injection container, component hierarchy or abstraction whose use needs long
  documentation to follow. Plain data, functions and platform standards (custom elements, ES modules) come first.

**Alternatives considered.** *A plugin system per capability*: each is simpler to write alone, and together they
are the framework this rule prevents. *Generalising ahead of use*: it guesses at cases that may never come and makes the
first real one bend to the guess.

**Impact.** A review asks of a new mechanism which contribution point it could have been, and of a new abstraction
which case needs it now. [[principles]] states it as a rule.
