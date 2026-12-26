---
{
  "type": "decision",
  "name": "The rail: one column that picks what the sidebar and the main pane hold",
  "summary": "The tower page declares board.rail, drawn by <tower-rail>: Floors, the page's own sidebar; each surface, a view at the new side scale that asks for the rail, drawn in place of the sidebar while open, its places in the main pane; and every renderer listed, framed over both as the core view tower/renderer at #r/<name>/<its hash>. The entry open is derived from the location, so Back is the browser's; each entry's last place is view state; one framed renderer stays alive when left. The entries are railEntries, derived from the board and GET /renderers, so any renderer draws the same rail with one tag.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-12-20",
  "reviewed": "2026-12-26",
  "refs": [
    "hub/src/shared/rail.ts#railEntries",
    "hub/src/shared/rail.ts#railCurrent",
    "hub/src/shared/rail.ts#railHome",
    "hub/src/shared/rail.ts#railHost",
    "hub/src/shared/rail.ts#railPlacesKey",
    "hub/src/shared/regions.ts#SCALES",
    "hub/src/shared/views.ts#RENDERER_VIEW",
    "hub/src/shared/views.ts#rendererLocation",
    "hub/src/shared/views.ts#hashOf",
    "hub/src/shared/views.ts#locationOf",
    "hub/src/shared/subjects.ts#rendererSubject",
    "hub/src/shared/shelf-page.ts#TowerVerb",
    "hub/src/views/renderer.ts#mount",
    "hub/src/lib-ui/rail.ts",
    "hub/src/tower/tower.js",
    "hub/renderers/page/renderer.json",
    "hub/renderers/page/page.js#paintRail",
    "hub/renderers/page/regions.js#regions",
    "hub/renderers/week/index.html",
    "hub/renderers/week/week.js",
    "hub/renderers/playground/scenes/rail.js"
  ]
}
---
**Problem.** The tower had a sidebar and a main pane, but nothing to switch between surfaces. Other renderers were
plain links in the sidebar's foot, each leaving the page and reconnecting everything. Messaging needed a place of its
own beside the floors, and Taboada's dock showed people want to move between renderers quickly.

**Why.** Slack's model is a rail, a sidebar and a main pane: the rail picks what the sidebar lists, and the main pane
shows the one thing open. In the tower the rail picks among the page's own sidebar (Floors), an extension's sidebar
(a surface, Messages first) and whole renderers. Keeping it inside the page means one board connection, views kept
warm, and links between a thread and a worker that are one `display` away, with no message protocol between frames.

**How.**
- *A region and a scale.* The page declares `board.rail` (opt-in, `side` scale). A surface is a view `on: ["board"]`,
  `scales: ["side"]`, `optsInto: ["board.rail"]`. While its entry is open it is drawn in place of the sidebar under the
  brand row, and hidden with `visible(false)` when another entry opens. Its places are views of its own extension on
  `board.main`. The first such view on the board is its home, where its entry opens when no place is kept. Its rail
  badge is its `tab` export.
- *A renderer as a place.* `renderer:<name>` is a viewer subject. The core view `tower/renderer` frames it with the
  shelf's relay at an opaque origin, `self` left out. The location `#r/<name>/<its own hash>` carries where it is: the
  framed `tower.js` says its hash with the `at` verb on hello and on each change, and the view follows it in place
  (`kit.go`). The page puts the stage over the sidebar and the main pane, its shell dock hidden: the
  renderer framed takes everything right of the rail (`body.staged`). The renderer left last is
  kept alive, hidden (`RENDERERS_KEPT`, one), and told so: the view's `visible` sends the relay's `visible` message,
  which the framed `tower.js` reads into `tower.visible()` and `onVisible` (a hidden frame's document stays visible).
  Tower 3D rests while it is hidden: its music waits and its frames stop, both going on as it shows again.
- *Derived, not stored.* `railEntries(board, renderers, host, layout)`: Floors, then the surfaces the host's region offers,
  then each renderer listed and not made for a phone, ordered and hidden by the layout of `board.rail` (ids: the view's,
  `renderer:<name>`). `railCurrent` reads the entry open from the location: a renderer location names its renderer,
  a view of a surface's extension that surface, anything else Floors. Only each entry's last place is kept
  (`railPlacesKey(host)` in `tower.store`, `rail.places.<host>`, view state), by host, since two hosts' places need
  not be places of each other.
- *The drawer hosts.* `railHost`: the renderer drawing the rail is its host when it declares `board.rail`, else the
  config's default renderer when it does, else the first that does. So a page-like renderer that declares the region
  (one the user makes the default, or any other) carries the rail as its own, and a renderer that declares none (The
  Week) carries it as a guest of the default's. Other hosts are framed entries of a host's rail, like any renderer.
- *Any renderer.* `<tower-rail>` draws itself from `window.tower`. In the host each entry is a link to its kept place
  or home, so Back is the browser's, and pressing the open entry fires `reselect`: the page shows or hides its sidebar.
  In another renderer each link opens the host there (The Week carries it with one tag). Framed, it draws nothing.
  The Week also hides its masthead back link when framed, using the same `tower.framed` flag.
- *Marks are icons, never initials.* Floors is the tower; a surface its view's `words.icon`; a renderer the `icon` its
  `renderer.json` names (since 2.115: a core icon, or an SVG below its root, as The Week's and Tower 3D's); without
  one, a plain page.

**Alternatives considered.**
- *One host for every renderer: the first that declares `board.rail`.* Always the page, so another renderer declaring
  the region drew the rail as a guest: its links opened the page and its own entry showed as open.
- *A shell above renderers (the dock in core).* Two navigation columns beside the page's own sidebar, a reload on
  every switch, and Messages as a whole renderer repeating the floors' chrome. Its strength, a full-screen renderer one
  press away, is kept as the stage.
- *Links between renderers.* Every switch reloads terminals and the board.
- *Messages on the nav row or as a sidebar section.* A pane inside the main pane, or channels fighting the floors for
  one column.
- *Storing the current entry.* It would drift from the URL. The location already says it.

**Impact.** A core region, scale, viewer kind, core view and element; `API_VERSION` 2.114. The page's nav row loses
Floors and its collapsed column of lamps goes: the rail stays when the sidebar hides. Measured in headless Chrome,
Tower 3D shown costs about 10% of a core in the GPU process; kept hidden it costs nothing measurable, since the
browser stops drawing a hidden cross-origin frame. The sidebar foot's renderer links are gone: the rail lists every renderer. Tower 3D's
help card still lists renderers its own way. The phone draws no rail yet.
