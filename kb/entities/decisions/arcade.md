---
{
  "type": "decision",
  "name": "The arcade: a floor's games as cabinets in its game room",
  "summary": "Workers make mini-games, each one self-contained html file, and keep them in the floor's games collection; Tower 3D draws each as an arcade cabinet in the floor's game room, along its front wall, and E plays it in a sandboxed frame on the right half of the screen while the camera faces the cabinet and the music stops. The core learns nothing about games.",
  "in": "tower3d",
  "status": "accepted",
  "date": "2026-10-07",
  "reviewed": "2026-12-24",
  "refs": [
    "hub/extensions/tower3d/renderer/src/games.ts",
    "hub/extensions/tower3d/renderer/src/layout.ts#arcadeFor",
    "hub/extensions/tower3d/renderer/src/layout.ts#arcadeSignFor",
    "hub/extensions/tower3d/renderer/src/arcade.ts#buildArcadeSign",
    "hub/extensions/tower3d/renderer/src/arcade.ts",
    "hub/extensions/tower3d/renderer/src/layers.ts#cabinetsOf",
    "hub/extensions/tower3d/renderer/src/zones.ts#controlZones",
    "hub/extensions/tower3d/renderer/src/panels.ts#openGame",
    "hub/extensions/tower3d/renderer/src/panels.ts#gameEntered",
    "hub/extensions/tower3d/renderer/src/app.ts#followCabinet",
    "hub/extensions/tower3d/renderer/src/building.ts#frameAside",
    "hub/extensions/tower3d/renderer/src/ui.ts#gameHtml",
    "hub/src/shared/titles.ts",
    "hub/src/tower/http-shelf.ts#collectionItem",
    "hub/src/mod/skills/handbook/SKILL.md",
    "hub/extensions/tower3d/renderer/src/fixtures.ts#fixtureTower",
    "hub/scripts/frames.scenario.js"
  ]
}
---
**Problem.** Workers on a night shift asked to make something fun had nowhere to put it: a game shown with
`tower show` sits beside one worker and leaves with it, and nothing in the building is a place to play.

**Why.** The tower is the user's HQ, lived in all day. A floor's own games, made by its workers and played in the
building, make it a place. It also exercises [[collections]] as designed: a kind of file nobody had named, given a
meaning by one renderer, with no change to the core.

**How.**
- **A collection like drafts.** `games` is declared in the config's `collections`, for every project (the user's
  answer: each floor has its own games). A worker keeps one with `tower keep games game.html` ([[workers-edit-kept-items]]); the
  board carries the items, their tags and keepers, never content. What a game is lives in Tower 3D
  ([`games.ts`](ref:hub/extensions/tower3d/renderer/src/games.ts)), named once there.
- **One cabinet per game** ([`arcadeFor`](ref:hub/extensions/tower3d/renderer/src/layout.ts#arcadeFor)), only on a floor
  that declares `games`: in the game room under the loft's deck ([[floor-plan]]), along its front wall toward the
  lounge, facing into the room, the newest (latest id, as created items are named) nearest the door, as many as fit
  (six on its 9 m wall), each with a collider. Moved there from the control room's glass front when the control
  room went up onto the deck.
- **A sign while the room is empty** ([`arcadeSignFor`](ref:hub/extensions/tower3d/renderer/src/layout.ts#arcadeSignFor),
  [`buildArcadeSign`](ref:hub/extensions/tower3d/renderer/src/arcade.ts#buildArcadeSign)): on a floor that keeps no game, or
  doesn't declare `games`, a board on the front wall where the cabinets would stand says how to fill it: declare
  `games` in the config (only when the floor lacks it), ask a worker for a game, each `.html` kept there becomes a
  machine. Derived from the board (whether `games` is declared, how many items it holds); the first game kept takes it
  down, the cabinets saying the rest.
- **The cabinet** ([`arcade.ts`](ref:hub/extensions/tower3d/renderer/src/arcade.ts)): blocks in the floor's colour, a marquee
  (the room's `picture`) with the game's title and its keeper, an attract screen with the tag. The title is the
  html's `<title>`, else the tag, read once per `modifiedAt` through
  [`itemTitles`](ref:hub/src/shared/titles.ts) (shared with drafts and `tower kept`). A
  [`cabinetsOf`](ref:hub/extensions/tower3d/renderer/src/layers.ts#cabinetsOf) layer keyed by project and id redraws one when its
  title, keeper or tint changes.
- **Playing** ([`openGame`](ref:hub/extensions/tower3d/renderer/src/panels.ts#openGame), entered by
  [`gameEntered`](ref:hub/extensions/tower3d/renderer/src/panels.ts#gameEntered) as the app loop goes to it, [[tower3d-system]]): the act `{kind: 'arcade', project,
  id}` offers E play. The panel takes the right half of the screen (head: title, keeper, ↗ to play it in a browser
  tab, ✕); the body is `<iframe sandbox="allow-scripts allow-pointer-lock">` on
  `/collection/<project>/games/<id>`, focused at once. The camera flies to face the cabinet straight on in the
  left half of the view ([`frameAside`](ref:hub/extensions/tower3d/renderer/src/building.ts#frameAside)). The music pauses and
  nothing restarts it while a game is open (B unmutes without playing); closing (✕, a click on the world, Esc when the page has the keys) flies
  home and resumes it unless muted. While the game has focus the page gets no keys, so ✕ is the way out. A
  game kept meanwhile moves every cabinet along: the camera follows the open game's cabinet, and a game pushed off the
  end of the arcade closes ([`followCabinet`](ref:hub/extensions/tower3d/renderer/src/app.ts#followCabinet)). Going to any other
  panel from a game (a desk by a toast's Go, say) closes the game.
- **Contained by what exists.** The tower serves a collection's html under the shelf CSP sandbox
  ([`collectionItem`](ref:hub/src/tower/http-shelf.ts#collectionItem)): an opaque origin, so a game's POST is refused
  (403) and it has no storage. High scores are kept in memory (the user's answer).
- **Workers are told how** ([`SKILL.md`](ref:hub/src/mod/skills/handbook/SKILL.md)): one html file, inline CSS and JS,
  no network, a `<title>`, no storage, alert or forms, keyboard and mouse, any frame size; preview with
  `tower show`, keep with `tower keep games`. The tower brief says nothing of games.
- **Checked by frames**: `busy`'s alpha keeps three games (two titled, each with a keeper, and one untitled without one,
  their texts what the fixture's [tower](ref:hub/extensions/tower3d/renderer/src/fixtures.ts#fixtureTower) answers); the walk aims at a cabinet, plays
  it and closes it.

**Alternatives considered.**
- *One cabinet that opens a list.* The user chose one per game: a cabinet is a thing you walk up to.
- *The large centred modal.* The user chose the side panel, half the screen, with the cabinet in view.
- *A `connect-src 'none'` CSP on games.* It would stop a game reaching the network, but the server would have to
  know what `games` means. The skill asks for no network instead; a game can still `fetch`.
- *Saving high scores.* Would need a writer the sandbox can't reach; in memory is enough for now.
- *Cabinets elsewhere in the room.* The side walls hold the shell bench and the shelf, the back wall the video wall;
  the glass front is the one stretch that grows with nothing else.
- *Cabinets along the game room's left glass or its glazed side.* The front wall is solid and faces the door, so
  every cabinet is seen on the way in; the glass stays clear toward the desks. Dummy cabinets in an empty room are
  still not built.

**Impact.** Tower 3D gains an act kind, layers for the cabinets and the empty room's sign, a panel and a camera
framing. No API, board or host change. Every floor shows its arcade once the user declares `games` in the config.
