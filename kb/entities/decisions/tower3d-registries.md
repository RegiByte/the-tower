---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "Tower 3D's shell is state with its owners, keyed layers, act tables and ticks",
  "summary": "Tower 3D's mutable state lives with its owners; what the page has chosen is the app's db, and each type lives in the module that owns its field (no shared state record); desks, walls and guests are keyed layers reconciled against the plan; what each act kind offers and does are tables keyed by kind; a frame is an ordered list of ticks; the door drives a typed Engine.",
  "in": "tower3d",
  "status": "accepted",
  "date": "2026-10-04",
  "refs": [
    "hub/extensions/tower3d/renderer/src/app.ts#Db",
    "hub/extensions/tower3d/renderer/src/layers.ts#reconcile",
    "hub/extensions/tower3d/renderer/src/acts.ts#byKind",
    "hub/extensions/tower3d/renderer/src/panels.ts",
    "hub/extensions/tower3d/renderer/src/stage.ts#startStage",
    "hub/extensions/tower3d/renderer/src/door.ts#installDoor"
  ]
}
---
**Problem.** A renderer that grows a thing at a time (a layer of things drawn per board, a kind of thing to aim at, a
per-frame job) repeats itself: near-identical keep/make/remove loops, act kinds dispatched by `if` chains in two
places (offers, run), one long `update`, state scattered in module-level `let`s, and a door ([[tower3d-door]]) that
must be handed every closure.

**Why.** "Mods emerge, then freeze": extract the patterns that already exist, build on them, and only then name the
shape of a mod. These shapes extract; they are not a plugin API.

**How.**
- **State with its owners**: no shared state record; each field lives with its owner, and
  each type lives in the module that owns its field (`Panel`, `View`, `Hold` and `Standing` beside the app's
  [`Db`](ref:hub/extensions/tower3d/renderer/src/app.ts#Db), `Spot` in the keeper); the building as built, its level roots, its counts,
  its keyed layers' maps and the workers on their way are the world's cells ([[tower3d-system]]); the simulated clock and the walker, written from several resources, are leaf resources
  every reader is handed (`sim`, `walker`, [[tower3d-system]]); a cell one resource alone writes stays in its start (the frames'
  meter and landing doors, the panels' open draft, the HUD's new-action dots); what the page has decided (the panel, the view, a ride,
  a flight, a cut, a pet, what is aimed at and held, whether walking has the mouse) is the app loop's db
  ([[tower3d-system]]), the showings you have seen included. Render memos and derived caches stay beside the function
  that uses them.
- **Keyed layers** ([`reconcile`](ref:hub/extensions/tower3d/renderer/src/layers.ts#reconcile)): a layer says which slots
  the plan wants by key, which level each stands on (its item hangs on that level's root, [[tower3d-levels]]), how
  to make an item, whether a kept item still fits (desks re-dress, walls compare their content key), and what
  happens as one leaves (a desk's worker walks out). Every layer is an export of `layers.ts`.
- **Act tables** ([`byKind`](ref:hub/extensions/tower3d/renderer/src/acts.ts#byKind)): `ByKind<R, Args>` maps every
  `Act['kind']` to a function given its own kind. `OFFERS` (pure, in `acts.ts`) and `RUN` (the shell, in
  `panels.ts`) are both total, so a new kind fails the typecheck until it has both. The building's own verbs
  (`next`, `overview`, `stop`) run before the table.
- **Ticks**: a frame is `TICKS`, an ordered list of functions over one `Frame` (`dt`, `t`, the turn taken), in the
  frames resource ([`startFrames`](ref:hub/extensions/tower3d/renderer/src/frames.ts#startFrames)).
- **The door out** ([`installDoor`](ref:hub/extensions/tower3d/renderer/src/door.ts#installDoor)): it reads the app's db and the resources it is handed, and
  drives an `Engine`, the functions the page's own input and frames call. The three.js setup is the stage resource
  ([`startStage`](ref:hub/extensions/tower3d/renderer/src/stage.ts#startStage), [[tower3d-system]]), which layers and the door
  read the scene and camera from.

A refactor of these shapes is checked with `npm run tool:frames` ([[tower3d-door]]), expecting identical frames.

**Alternatives considered.**
- State passed explicitly to every function: more functional on paper, but every call site and handler changes
  and the shell stays imperative (three.js objects, the DOM).
- A split by concern with modules importing each other: cycles between panels and navigation. The split is by
  resource instead ([[tower3d-system]]), wired as data with no import cycles: `RUN` is the panels resource's, and
  calls navigation, started before it.

**Impact.** Adding a layer, an act kind or a tick is one entry each; the page around them is split by resource
([[tower3d-system]]).
