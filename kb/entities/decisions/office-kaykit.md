---
{
  "type": "decision",
  "name": "KayKit in Tower 3D: one measured path, scenes as data",
  "summary": "The KayKit playground measures the bundle into a catalog, turns it into Tower meters by norms and draws scene documents (models, prefabs, theme) through one path that a CLI drives headless; Tower 3D places every KayKit model through that same path: desk dressing per board, and each level's zones composed as checkable prefabs and placed from the plan.",
  "in": "tower3d",
  "status": "accepted",
  "date": "2026-10-06",
  "reviewed": "2026-12-24",
  "refs": [
    "hub/scripts/tower3d-kit.ts",
    "hub/extensions/tower3d/kaykit/src/scene-data.ts#layTheme",
    "hub/extensions/tower3d/renderer/src/kitfile.ts#KitFile",
    "hub/extensions/tower3d/kaykit/src/meshes.ts#meshesFrom",
    "hub/extensions/tower3d/kaykit/src/measure.ts#measureKit",
    "hub/extensions/tower3d/kaykit/src/files.ts#flatFile",
    "hub/extensions/tower3d/renderer/src/kit.ts#loadKit",
    "hub/extensions/tower3d/renderer/src/kit.ts#fillLayer",
    "hub/extensions/tower3d/renderer/src/kit.ts#zonesPlaced",
    "hub/extensions/tower3d/renderer/src/kit.ts#glowKit",
    "hub/extensions/tower3d/renderer/src/zones.ts#PREFABS",
    "hub/extensions/tower3d/renderer/src/zones.ts#furnish",
    "hub/extensions/tower3d/renderer/src/zones.ts#PrefabBox",
    "hub/extensions/tower3d/renderer/src/floorplan.ts#anchorsOf",
    "hub/extensions/tower3d/renderer/src/floorplan.ts#roomsOf",
    "hub/extensions/tower3d/kaykit/scenes/prefabs/room_game.json",
    "hub/extensions/tower3d/renderer/src/layout.ts#solids",
    "hub/extensions/tower3d/renderer/src/zones.ts#floorZones",
    "hub/extensions/tower3d/renderer/src/zones.ts#controlZones",
    "hub/extensions/tower3d/renderer/src/zones.ts#lobbyZones",
    "hub/extensions/tower3d/renderer/src/zones.ts#roofZones",
    "hub/extensions/tower3d/renderer/src/zones.ts#cityModel",
    "hub/extensions/tower3d/renderer/src/zones.ts#floorTheme",
    "hub/extensions/tower3d/renderer/src/layout.ts#colliders",
    "hub/extensions/tower3d/kaykit/scenes/prefabs/office_lounge.json",
    "hub/extensions/tower3d/kaykit/scenes/prefabs/hero_dropship.json",
    "hub/scripts/tour.ts",
    "hub/extensions/tower3d/kaykit/src/catalog.ts#NORMS",
    "hub/extensions/tower3d/kaykit/src/catalog.ts#fit",
    "hub/extensions/tower3d/kaykit/src/scene.ts#Scene",
    "hub/extensions/tower3d/kaykit/src/scene.ts#flatten",
    "hub/extensions/tower3d/kaykit/src/scene.ts#resolve",
    "hub/extensions/tower3d/kaykit/src/draw.ts#build",
    "hub/extensions/tower3d/kaykit/src/gallery.ts#gallery",
    "hub/extensions/tower3d/kaykit/src/check.ts#check",
    "hub/extensions/tower3d/kaykit/src/measure.ts#build",
    "hub/extensions/tower3d/kaykit/src/main.ts",
    "hub/scripts/kaykit.ts",
    "hub/extensions/tower3d/kaykit/scenes/floor_overview.json"
  ]
}
---
**Problem.** Tower 3D builds every object in code, and code placements cannot be checked, rendered headless or
reviewed as a picture. To dress the office with the KayKit bundle, agents need to find models, see them at Tower
scale, compose and check placements and render them, and a human needs to look at the same thing. Two paths for
the same models (a hand-kept scale beside a measured catalog) would drift.

**Why.** Placements as data can be written, diffed and checked without a GPU, and reviewed before the office takes
them. The office then decides only where each scene stands. The taste rules hold throughout: the status colours
stay the loudest thing on a floor, big planes muted, colour spent on small countable things, one hero per floor.

**How.**
- The playground (`extensions/tower3d/kaykit`, beside Tower 3D's renderer in its extension, [`README`](ref:hub/extensions/tower3d/kaykit/README.md)). Its
  [build](ref:hub/extensions/tower3d/kaykit/src/measure.ts#build) measures every glTF of the bundle (downloaded apart and
  passed as `--source`) and the forge's props ([[forge-kit]]) into `out/catalog.json`, and packs the meshes into one
  buffer, each primitive bound to the surface it is drawn in; the source folders are read only and `out/` is derived. The catalog holds facts as
  shipped; [`NORMS`](ref:hub/extensions/tower3d/kaykit/src/catalog.ts#NORMS) turns them into Tower meters and
  [`fit`](ref:hub/extensions/tower3d/kaykit/src/catalog.ts#fit) derives the placed bounds, so a norm changes in one place.
- A scene is one JSON shape ([`Scene`](ref:hub/extensions/tower3d/kaykit/src/scene.ts#Scene)): items (a catalog model, or
  another scene: prefabs are the hierarchy), boxes, labels, lamps, cameras, a theme (alt atlas and hue swaps per
  pack, a model item's own laid over it by [`layTheme`](ref:hub/extensions/tower3d/kaykit/src/scene-data.ts#layTheme)) and a
  light; slots (named places code fills from the board), guides (what the host draws itself: a ghost box, or one of
  the host's own models by name, which the editor draws) and named states, in `groups` that exclude each other (at
  most one of each in a list). A prefab is a pure function of the states its placement asks for:
  [`resolve`](ref:hub/extensions/tower3d/kaykit/src/scene.ts#resolve) applies each state's removals, changes and additions
  in the document's order, and [`flatten`](ref:hub/extensions/tower3d/kaykit/src/scene.ts#flatten) places prefabs in their
  states, keeping where each item was written, the placements it came through and its frame, and each slot in world
  meters under its placing item's id. Scenes live in `extensions/tower3d/kaykit/scenes/`, versioned with the code; the
  gallery is a scene derived from the catalog ([`gallery`](ref:hub/extensions/tower3d/kaykit/src/gallery.ts#gallery)).
- One drawing ([`build`](ref:hub/extensions/tower3d/kaykit/src/draw.ts#build)): each pack's models in one `BatchedMesh`
  per theme and surface they are drawn in, with one toon material over the pack's atlas (or the forge's decal sheet);
  a theme is a texture per pack. [`scripts/kaykit.ts`](ref:hub/scripts/kaykit.ts) (`npm run tool:kaykit`) finds and
  checks in Node and renders by driving the page's `window.kaykit` ([`main.ts`](ref:hub/extensions/tower3d/kaykit/src/main.ts))
  in headless Chrome, so headless and interactive share every line of drawing.
- The office on that path. [`tower3d-kit.ts`](ref:hub/scripts/tower3d-kit.ts) runs before the bundle: it measures
  only the models the office uses with [`measureKit`](ref:hub/extensions/tower3d/kaykit/src/measure.ts#measureKit) (desk
  props, the [`PREFABS`](ref:hub/extensions/tower3d/renderer/src/zones.ts#PREFABS) documents and the desk's dressing, the
  city model's), flattens each prefab in every list of its states with
  [`flatFile`](ref:hub/extensions/tower3d/kaykit/src/files.ts#flatFile) with the footprint a walker bumps into (models and
  boxes standing on the floor, but for those [low](ref:hub/scripts/tower3d-kit.ts#LOW) enough to step over), and writes one git-ignored file, `out/kaykit/kit.kaykit`
  ([`KitFile`](ref:hub/extensions/tower3d/renderer/src/kitfile.ts#KitFile)), which the page fetches as it starts
  ([`loadKit`](ref:hub/extensions/tower3d/renderer/src/kit.ts#loadKit), [[bundled-renderer]]).
  [`fillLayer`](ref:hub/extensions/tower3d/renderer/src/kit.ts#fillLayer) places scene items with the playground's matrices
  and draws each layer as one BatchedMesh per pack, theme and surface. The kit is measured from the subset of the
  bundle vendored in `extensions/tower3d/renderer/kaykit` (`tower3d-kit.ts vendor`, which leaves the workers' `Characters/`
  alone, [[kaykit-workers]]) and the forge's snapshot in `extensions/tower3d/renderer/forge` ([[forge-kit]]), so a fresh clone
  builds it; a model the office places that either folder lacks fails the build before anything is cleared, naming
  it, the prefab placing it and the command that vendors it.
- Two layers per level ([[tower3d-levels]]): the desks' props, the meeting tables in their states and the lobby's
  city model are refilled on every board; the zones ([`zonesPlaced`](ref:hub/extensions/tower3d/renderer/src/kit.ts#zonesPlaced))
  on every rebuild of the building (its structure key, which also holds the month).
- Zones from the plan. A floor's are placed from its named anchors and its rooms' doors ([[floor-plan]]), and
  furniture that would stand inside a room is left out. [`furnish`](ref:hub/extensions/tower3d/renderer/src/zones.ts#furnish) adds each level's zones
  ([`floorZones`](ref:hub/extensions/tower3d/renderer/src/zones.ts#floorZones),
  [`controlZones`](ref:hub/extensions/tower3d/renderer/src/zones.ts#controlZones),
  [`lobbyZones`](ref:hub/extensions/tower3d/renderer/src/zones.ts#lobbyZones),
  [`roofZones`](ref:hub/extensions/tower3d/renderer/src/zones.ts#roofZones)) from its geometry, the projects' colours and the
  month; [`colliders`](ref:hub/extensions/tower3d/renderer/src/layout.ts#colliders) take their footprints, so walkers go
  around them. A floor's furniture is themed in pastels with the project's colour swapped in quietly
  ([`floorTheme`](ref:hub/extensions/tower3d/renderer/src/zones.ts#floorTheme)); its hero goes in turn up the building. The
  lobby's [`cityModel`](ref:hub/extensions/tower3d/renderer/src/zones.ts#cityModel) stands a building per project, taller
  with its workers on duty. Lantern glass and City windows glow by the hour
  ([`glowKit`](ref:hub/extensions/tower3d/renderer/src/kit.ts#glowKit)).
- A prefab may hold boxes besides models: a room's walls, glass (a box with an `opacity`) and trim, sized in metres
  along their own axes, no two sharing a face (coincident faces z-fight). The kit carries them
  ([`PrefabBox`](ref:hub/extensions/tower3d/renderer/src/zones.ts#PrefabBox)), `furnish` places them on the level as the
  zone's `shapes`, the building draws them one mesh per look, and a box standing on the floor counts in the
  footprint (walls and glass are walked round, a door's gap walked through); an opaque one at least eye high stops
  sight ([`solids`](ref:hub/extensions/tower3d/renderer/src/layout.ts#solids)). A new place is a scene document in
  `extensions/tower3d/kaykit/scenes/prefabs` plus a line in `zones.ts`.
- Judged by pictures: [`tool:tour`](ref:hub/scripts/tour.ts) shoots fixed spots on the busy fixture by day and
  on the `night` fixture by night.

**Alternatives considered.**
- *Two KayKit paths* (desk dressing's own and the playground's): zones would be code, and two scale rules drift.
- *The playground among the core's renderers*, where it stood until Tower 3D became an extension: Tower 3D's build and
  nine of its modules import the playground's code and scenes, and the playground's catalog measures the forge vendored
  in Tower 3D, so an extension would reach into the core's folder and the core's tool back into the extension. Nothing
  but Tower 3D uses it.
- *Embedding the playground's whole `out/`*: the meshes of every model for the few the office uses.
- *Re-pivoting every model to its base*: it throws away intended vendor frames (pre-hung cabinets, base-less
  buildings that stack); the [check](ref:hub/extensions/tower3d/kaykit/src/check.ts#check) catches the real mistake, a
  centred frame sunk below the floor.
- *A separate headless renderer*: two drawings to keep in step. *Scenes as a tower collection*: no history or
  review, and these are design artifacts.

**Consequences.** Each level has batches of its own, drawn only while the level is ([[tower3d-levels]]).
