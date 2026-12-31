---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "A worker's title: what it is for, above its callsign, read through one head",
  "summary": "A worker carries a title, what it is for, drawn above its callsign on every surface: a bundled extension's fact that the hirer, the user or any worker sets, or else the opening line of its first prompt, which the core derives; every renderer draws it through one shared head.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-29",
  "refs": [
    "hub/src/shared/head.ts#headOf",
    "hub/src/shared/head.ts#openingLine",
    "hub/src/shared/head.ts#drawnTitle",
    "hub/src/shared/head.ts#titleChars",
    "hub/src/shared/head.ts#cutWhole",
    "hub/src/shared/head.ts#gistRepeatsHead",
    "hub/src/bridge/board.ts#Card",
    "hub/src/bridge/conversation.ts#Conversation",
    "hub/src/bridge/folds.ts#foldBoard",
    "hub/src/bridge/extensions.ts#projectedFold",
    "hub/src/bridge/workers.ts#workerDirectory",
    "hub/extensions/titles/extension.json",
    "hub/src/views/card.ts",
    "hub/src/lib-ui/worker-card.ts",
    "hub/src/shared/pickable.ts",
    "hub/renderers/page/sidebar.js#workerRowHtml",
    "hub/extensions/phone/renderer/workers.js#workerRowHtml"
  ],
  "links": [
    { "to": "extensions", "verb": "uses", "carries": "a writable fact with the workers writer, projected as the card's title and as the extension's part" },
    { "to": "surface-parity", "verb": "follows", "carries": "one head drawn by the page, the phone, Tower 3D and tower agents" },
    { "to": "renderer-is-disposable", "verb": "follows", "carries": "the head is derived in the shared library, never in one renderer" }
  ]
}
---
**Problem.** A card said who a worker is (its callsign) and never what it is for. Users wanted a fixed name per
worker ("PR lander", "auth refactor"). Without one, they repurposed the tab line, which is a status the worker
changes as it works, moved it above the callsign with CSS, and asked every worker never to change it. A coordinator
also couldn't name its crew, since a worker could only write its own fact.

**Why.** The tab line says what a worker is on now. A title says what it is for: set by whoever hired it, and stable.
These are two different facts, so the title gets its own.

**How.**

- **Where it lives.** The bundled `titles` extension declares one writable fact, `title`, with the writers `user` and
  `workers`. It is set by a Title spawn field on hire, Set title… in the card's menu, or the door by callsign. Its
  manifest projects the fact as the card's `title` contribution, with who set it (`by`), and as its part
  `card.x.titles`, so it runs no server code and another extension can read it through `requires`/`wants`.
- **The fallback lives in the core.** With no title set, a card carries `opening`: the first non-empty line of its
  first prompt (the launch prompt, else the first the user gave its first session), with heading marks and markdown
  removed and cut at 200 characters ([`openingLine`](ref:hub/src/shared/head.ts#openingLine)). A heading further
  down is never used. The rule is one sentence, so whoever writes the prompt picks the title by what they write
  first. The fallback is drawn exactly like a set title; only its tip says where it came from.
- **One head.** [`headOf`](ref:hub/src/shared/head.ts#headOf) gives every surface the title, set or derived, and
  `headTip`, `headName` and [`gistRepeatsHead`](ref:hub/src/shared/head.ts#gistRepeatsHead) say it alike. The
  title leads the sidebar row, the worker's head (the card view), the worker card a name opens (also the author's
  card in Messages), Waiting on you, the phone's row and screen title, Tower 3D's desk plate and aimed panel, and
  `tower agents` and `tower whoami`, where it is printed whole. The palette and the pickers find a worker by it.
- **One length, cut when drawn.** Every surface draws the title through
  [`drawnTitle`](ref:hub/src/shared/head.ts#drawnTitle): cut at the titles extension's `length` on the worker's floor
  (60 unless set, [`titleChars`](ref:hub/src/shared/head.ts#titleChars)), on a whole word, ending in "…". The same
  number bounds Set title…, so a set title and one from a first prompt read alike. A surface with less room (a narrow
  row, Tower 3D's plate, by the same word cut, [`cutWhole`](ref:hub/src/shared/head.ts#cutWhole)) cuts it sooner.
  The board and the verbs keep it whole, and so do the tip and the accessible name ("PR lander, ROTOR-45") on every
  surface that cuts it. Where there is no hover (the phone, Tower 3D's aimed panel), a title from a first prompt is
  whole at the top of the Brief, and a set title is cut only when it was set past the length through the hire field
  or the command, or the length was lowered since. A gist that only repeats a derived title is left out.

**Alternatives considered.**

- *A core `card.title` field.* The core would own titles, and nothing would be learned about one extension composing
  on another.
- *A line with a "draw me on top" flag.* One thing doing two jobs.
- *The first heading within the first few lines.* This breaks the common case: "Fix the flaky login test." followed
  by "## Context" would title that worker "Context".
- *A fallback drawn muted.* It reads as a label over content and makes a fresh tower look unfinished.
- *Cutting the title when it is derived, so the board carries 60 characters.* The whole line would be lost to every
  reader, the tip and the verbs included, and changing the length would need the titles derived again.
- *A title drawn whole wherever there is room.* A first prompt's line ran across the whole head and filled the hover
  card, and a title from Set title… was bounded while one from a prompt was not.
- *A lock on a title the user set.* The newest write wins and the tip says who set it. Showing who is simpler than a
  lock.

**Impact.** One more contribution kind, `title`, which renderers learn and regions hold. A bundled extension with no
server code. Every surface leads a worker with what it is for, and the callsign stays the name a worker is messaged
by.
