---
{
  "type": "decision",
  "name": "The shared wall: drafts in, showings out, on one wall per floor",
  "summary": "Every floor in Tower 3D has a freestanding wall before the back glass: the corkboard (drafts, what goes in) on its left when the floor keeps drafts, and a gallery of the floor's latest showings (what came out) on its right, any worker's, on duty or not.",
  "in": "tower3d",
  "status": "accepted",
  "date": "2026-10-04",
  "reviewed": "2026-12-16",
  "refs": [
    "hub/extensions/tower3d/renderer/src/layout.ts#wallFor",
    "hub/extensions/tower3d/renderer/src/layout.ts#HANG",
    "hub/extensions/tower3d/renderer/src/showings.ts#galleryOf",
    "hub/extensions/tower3d/renderer/src/layout.ts#corkFor",
    "hub/extensions/tower3d/renderer/src/gallery.ts",
    "hub/extensions/tower3d/renderer/src/layers.ts#galleryAfter",
    "hub/extensions/tower3d/renderer/src/desk.ts#heldUpAt",
    "hub/extensions/tower3d/renderer/src/acts.ts#OFFERS",
    "hub/extensions/tower3d/renderer/src/panels.ts#openPicture",
    "hub/scripts/tower3d-fixtures.ts#FIXTURES",
    "hub/scripts/frames.scenario.js"
  ]
}
---
**Problem.** A worker's showings lived only on its desk's second monitor ([[agent-show]]), which shows the
latest one and leaves with the worker. A floor had no place to see what its workers had made.

**Why.** The user reads a floor as a workshop: prompts kept for later go in, work comes out. Putting both on one
wall makes that flow visible in one place, and keeps the history of what was shown after the worker that showed
it goes home.

**How.**
- **One wall per floor** ([`wallFor`](ref:hub/extensions/tower3d/renderer/src/layout.ts#wallFor)): a freestanding partition
  before the back glass, right of the elevator core, facing the desks, with its own collider. The corkboard
  ([[corkboard]]) hangs on its left only when the floor keeps drafts; the gallery keeps its right half either way.
- **The gallery**: the floor's latest showings from every card on the floor, on duty or not, newest first: the
  Tower 3D gathers them from the floor's history, its board's and its archive's cards
  ([`galleryOf`](ref:hub/extensions/tower3d/renderer/src/showings.ts#galleryOf), [[board-archive]], [[workstations]]),
  and the wall hangs as many as [`HANG`](ref:hub/extensions/tower3d/renderer/src/layout.ts#HANG) has places, a fixed salon
  arrangement with the newest centred at eye level. All of it is in the plan, derived from the board. A card another
  continues (`continuedBy`) gives the gallery nothing: its showings hang once, under the worker as it is now.
- **Pictures** ([`gallery.ts`](ref:hub/extensions/tower3d/renderer/src/gallery.ts)): the poster or typeset page of
  `posterOf`, or an image or a video bare at its own proportions once read ([[blob-reads]]), in a frame of the
  worker's own colour, over a plaque, with a NEW ribbon from the viewer's seen state.
- **Arrival** ([`galleryAfter`](ref:hub/extensions/tower3d/renderer/src/layers.ts#galleryAfter)): on a new board the kept pictures slide
  to their new places; a showing new since the last board waits while its worker holds it up at the desk, then flies
  to the centre ([`heldUpAt`](ref:hub/extensions/tower3d/renderer/src/desk.ts#heldUpAt)).
- **Verbs** ([`OFFERS`](ref:hub/extensions/tower3d/renderer/src/acts.ts#OFFERS)): a picture opens in the reader where you
  stand ([`openPicture`](ref:hub/extensions/tower3d/renderer/src/panels.ts#openPicture)) or goes to its worker's desk while it is
  on duty. A picture is looked up in the plan's galleries ([`pictureOf`](ref:hub/extensions/tower3d/renderer/src/cards.ts#pictureOf)),
  its worker's card only while the board carries it.
- **Checked by frames** ([`FIXTURES`](ref:hub/scripts/tower3d-fixtures.ts#FIXTURES)): a fixture is a list of
  boards, and the door's `advance()` delivers the next, so the walk
  ([`frames.scenario.js`](ref:hub/scripts/frames.scenario.js)) records a showing held up and hung.

**Alternatives considered.**
- *The wall in the control room, or the core's wall extended.* The control room is the floor's machinery, and an
  extended core would block the landing's view. A freestanding wall is a place you walk up to.
- *Each worker's latest showing only.* Loses what an off-duty worker made, the history the user asked for.
- *Pictures that keep their places* (new ones fill the next free place). Hides the newest at the edge; the salon
  keeps it centred, and the slide shows where everything went.
- *Real page pixels.* A framed renderer can't paint a page into WebGL: pages stay posters ([[blob-reads]]).
