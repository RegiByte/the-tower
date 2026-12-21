---
{
  "type": "decision",
  "name": "Tower 3D starts under a loading screen, its shaders compiled before the first draw",
  "summary": "index.html draws the elevator's panel before the bundle runs, a button per stage of the start (settings, models and the kit, the board, building the floors, lighting the scene) lit as the page reaches it. A live page draws nothing until its first board is built and every program its first frame uses is compiled off the main thread (renderer.compileAsync); that frame is drawn under the screen, which then fades. A fixture page drops the screen as it boots and draws from its start.",
  "in": "tower3d",
  "status": "accepted",
  "date": "2026-10-11",
  "reviewed": "2026-12-21",
  "refs": [
    "hub/extensions/tower3d/renderer/index.html",
    "hub/extensions/tower3d/renderer/src/loading.ts",
    "hub/extensions/tower3d/renderer/src/boot.ts",
    "hub/extensions/tower3d/renderer/src/loads.ts#startAssets",
    "hub/extensions/tower3d/renderer/src/system.ts",
    "hub/extensions/tower3d/renderer/src/files.ts#prefetch",
    "hub/extensions/tower3d/renderer/src/feed.ts#onLiveBoard",
    "hub/extensions/tower3d/renderer/src/feed.ts#onLoaded",
    "hub/extensions/tower3d/renderer/src/feed.ts#startOn",
    "hub/extensions/tower3d/renderer/src/frames.ts#frameScene",
    "hub/extensions/tower3d/renderer/src/feed.ts#failStart"
  ]
}
---
**Problem.** Drawn as soon as it could, a reload showed a half-loaded look (the city alone while the first board came),
then froze while one task built the building and the first full draw compiled every shader program on the main
thread with the GPU's program cache cold.

**How.**
- *The screen is static html.* `#loading` in [index.html](ref:hub/extensions/tower3d/renderer/index.html) shows at once, in
  the design tokens of either scheme; its motion is transform and opacity, so it keeps moving while the main thread
  blocks, and stops for reduced motion. [`loading.ts`](ref:hub/extensions/tower3d/renderer/src/loading.ts) lights a stage,
  says why a start failed and leaves; [`boot.ts`](ref:hub/extensions/tower3d/renderer/src/boot.ts) drops it on a fixture
  page.
- *The files arrive while the settings are read.* [`boot.ts`](ref:hub/extensions/tower3d/renderer/src/boot.ts) starts
  fetching every model and the kit ([`prefetch`](ref:hub/extensions/tower3d/renderer/src/files.ts#prefetch)) before it starts
  the page's system, whose [`lighting`](ref:hub/extensions/tower3d/renderer/src/system.ts#lighting) resource reads the lighting setting before anything draws ([[tower3d-system]]);
  the models stage parses what has arrived ([[bundled-renderer]]). Every floor needs all of them, so none waits for a
  later stage.
- *The first board is a sequence.* [`onLiveBoard`](ref:hub/extensions/tower3d/renderer/src/feed.ts#onLiveBoard) hands it to
  [`startOn`](ref:hub/extensions/tower3d/renderer/src/feed.ts#startOn): a paint, its floors' archives read
  ([`settledArchives`](ref:hub/extensions/tower3d/renderer/src/archive.ts#settledArchives)) and the board taken in one
  dispatch, so a failure taking it fails the start, a paint, the scene set as a frame
  sets it ([`frameScene`](ref:hub/extensions/tower3d/renderer/src/frames.ts#frameScene): the rig's lights and shadows are part
  of each program's key, so compiling without them misses half the programs), `compileAsync`, then the first frame
  drawn under the screen as it fades. Boards arriving meanwhile supersede one another; the latest follows.
- *The board is seen before it is drawn.* The system's assets resource starts the loads
  ([`startAssets`](ref:hub/extensions/tower3d/renderer/src/loads.ts#startAssets)) and hands the page their promise; the page
  subscribes to the board as it boots, while they load, and hands every board to its attention machine as it arrives
  ([[attention-list]], [[machines]]). Drawing waits for
  the models ([`onLoaded`](ref:hub/extensions/tower3d/renderer/src/feed.ts#onLoaded)) and the start waits on a shown tab
  (Chrome decodes an image and runs a frame only for one), so a page opened or reloaded behind another tab still
  rings when a worker starts waiting on you.
- *Nothing is drawn before.* Frames update but don't draw until `startOn` is done, so the city never shows alone.
- *A failed start says why.* A resource of the system that fails to start, and every one skipped for it, is written
  on the loading screen by name by [`boot.ts`](ref:hub/extensions/tower3d/renderer/src/boot.ts), which rejects the door's
  `ready()` with them ([[tower3d-system]]). Past that, [`failStart`](ref:hub/extensions/tower3d/renderer/src/feed.ts#failStart)
  toasts what fails later (the models' load, building the first board), writes it on the loading screen and rejects
  `ready()` with it ([[tower3d-door]]).

**Alternatives considered.**
- *Drawing the city while waiting*: it is the half-loaded look, and its own first draw compiles programs on the
  main thread.
- *Yielding between levels while building*: no less work, and the screen already shows "building the floors".
- *The floors in view first, the rest of the models after*: every floor draws desks, workers and the kit, so
  holding some back is the half-loaded look again.

**Impact.** The shader compile never blocks a drawn frame; cold, it is a wait the screen animates through.
