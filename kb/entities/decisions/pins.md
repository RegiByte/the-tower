---
{
  "reviewed": "2027-01-02",
  "type": "decision",
  "name": "Pins: a worker or a document it showed pinned to come back to, a bundled extension over a system stream",
  "summary": "The bundled pins extension pins a worker, or a document a worker showed together with that worker, with a note on why, through its verbs (`pin`, `unpin`, `pin-shown`, `unpin-shown`) and their CLI words. Pins live in its own system stream, so its board fold lists every pin, archived workers included, for its section view in the page's board.sections, where a document's row opens its worker with the document; card and shown folds add a `pinned` badge and the pin or unpin action; a read lists pins across floors with their session ids.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-11-25",
  "refs": [
    "hub/extensions/pins/extension.json",
    "hub/extensions/pins/server.ts",
    "hub/extensions/pins/pins.ts#step",
    "hub/extensions/pins/pins.ts#pinsOf",
    "hub/extensions/pins/pins.ts#shownPinsOf",
    "hub/src/shared/subject-menu.ts#subjectMenu",
    "hub/extensions/pins/client/section.ts#mount",
    "hub/extensions/pins/client/section.ts#tab",
    "hub/src/shared/extensions.ts#BUNDLED"
  ],
  "links": [
    {
      "to": "extensions",
      "verb": "uses",
      "carries": "a system stream, verbs and a read with CLI words, card and board folds, a section view"
    },
    {
      "to": "sidebar-regions",
      "verb": "uses",
      "carries": "a list-scale view in board.sections, its tally from the tab export"
    },
    {
      "to": "renderer-is-disposable",
      "verb": "follows",
      "carries": "a want built as an extension, every part reachable from any renderer and the CLI"
    },
    {
      "to": "agents-have-every-capability",
      "verb": "follows",
      "carries": "pin, unpin and list as CLI words a worker types"
    }
  ]
}
---
**Problem.** A user who wants to return to a conversation months later, such as the one that made an artifact, had no
way to mark it. Once its worker went home, it was one card among many in a floor's archive.

**Why.** It is one want among many, so it is an extension ([[extensions]], [[renderer-is-disposable]]), bundled so the
page offers it from the start. A pin has to be listed once its worker went home, since that is when it is needed.

**How.**

- **The store** is the extension's system stream `pins`: `p` a worker pinned (`session`, the `project` it ran on,
  `note`), `u` one unpinned ([`step`](ref:hub/extensions/pins/pins.ts#step)). The floor is part of the pin fact,
  since the board holds only live cards and a board fold has no other way to find an archived worker's floor. A
  second `p` of the same session replaces its note and keeps the first pin's time, so the section's order and ages
  say when it was pinned.
- **Verbs** `pin {session?, note?}` and `unpin {session?}`, system-scoped, take the calling worker's session when
  none is named ([`server.ts`](ref:hub/extensions/pins/server.ts)). `pin` refuses a session no log holds, `unpin` one
  that isn't pinned, each naming where to look. A worker types `tower x pins pin --note '<why>'`.
- **The read** `list` (CLI word `list`) answers every pin, newest first, with its callsign, floor, session and note
  ([`pinsOf`](ref:hub/extensions/pins/pins.ts#pinsOf)), and prints one line each.
- **The board fold** puts the same list at `board.x.pins.pins`, callsigns resolved through `callsignOf`, so archived
  workers keep their name. The **card fold** adds a `pinned` badge, the note as its hint and its own pin glyph
  (`client/pin.svg`) as its icon, and the Pin to sidebar or Unpin from sidebar action, which the page draws on the
  worker's row, its header and its ⋯ menu, and the palette lists. The labels name the sidebar so they don't read as
  the layout's own "Pin to the row".
- **The section** `pins/section` ([`mount`](ref:hub/extensions/pins/client/section.ts#mount)) is a `list`-scale view
  on the board, drawn in the page's `board.sections` ([[sidebar-regions]]): one row per pin with the floor's chip,
  the note and the age. A row displays `card:<session>`, which the page finds in the archive once the worker went
  home, and its × calls `unpin`. Its [`tab`](ref:hub/extensions/pins/client/section.ts#tab) is the count, or none
  while nothing is pinned, which leaves the section undrawn.

- **Documents.** A document a worker showed is pinned with the worker, so a pin has one place to go: `s` (`session`, a
  session the worker ran as; `target`, the file's real path or the address as `tower show` recorded it; `project`;
  `note`) and `x` unpin, keyed by session and target ([`shownPinsOf`](ref:hub/extensions/pins/pins.ts#shownPinsOf)).
  Pinned by target, not by one showing, so showing the file again keeps it pinned; a worker is matched by any session
  of its lineage, so a resume does too. Verbs `pin-shown {target, session?, note?}` and `unpin-shown {target,
  session?}` (CLI `tower x pins pin-shown <file>`), separate from `pin` and `unpin` rather than a flag on them; a file
  target is taken by its real path, and one the worker never showed is refused with what it did show. The board part
  `board.x.pins.shown` carries each with its callsign, its title and `subject`, the key of its latest showing. A
  `shown` fold adds the `pinned` badge and Pin document or Unpin document on every showing of it, which the page draws
  beside the open document's tab and in its ⋯ menu, and the phone in the ⋯ sheet of a document's screen, the
  same shared menu ([`subjectMenu`](ref:hub/src/shared/subject-menu.ts#subjectMenu), whose Extensions group lists any extension's verbs and commands on a showing). The
  labels say "document" because the page draws them beside the worker's own Pin to sidebar. In the section a document
  is its own row (a page glyph, its title, "shown by" its worker and the note), not a child of its worker's row: the
  worker needn't be pinned, and one list by pin time stays one list. The row displays its `subject`, which the page
  opens as the worker with that document's tab, its other tabs beside it; for a worker off the board the page reads
  the floors' archives first and places the showing by its worker (`placedAt` in `renderers/page/page.js`), since the
  layout climbs from a showing to its worker through the board alone.

**Alternatives considered.**

- *A writable fact in the worker's own log* (the first draft). The pin would travel with the session, but a board fold
  reads facts only on a card, so the section could list only live workers unless the core grew facts on the board
  fold or a read the board subscribes to. The stream needs no core change.
- *A kept item about the conversation.* A collection item already links back to the worker that kept it, but it is a
  document, not a mark on a worker, and a worker that kept nothing has none.
- *A pinned document as a child row under its worker.* It needs a synthetic parent row when the worker itself isn't
  pinned, two orders in one list, and a pinned document then reads as pinning the worker.
- *Pinning one showing (`session` and `at`).* Precise, but a document shown again would read as unpinned, and a worker
  pinning from the CLI knows its file, not the moment it showed it.
- *A `shown` field on `pin` and `unpin`.* One verb doing two things, by an optional field.
- *A pin icon in place of the badge.* Wanted later, once badges can carry icons.

**Impact.** Pinned documents (pins 1.1) need no core change; the Inbox keeps a pinned document's item when it forgets
its worker ([[inbox]]). A worker's showings are folded only while its card is on the board, so a document of a worker
long archived is pinned from the CLI with `--session`. One bundled capability, `pins`, an API minor: a user's extension of that id is refused until renamed.
Nothing in the core changed beyond its name in [`BUNDLED`](ref:hub/src/shared/extensions.ts#BUNDLED).
