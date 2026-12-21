---
{
  "type": "system",
  "name": "Tower",
  "summary": "The process started beside the host and terms at the config's port: the renderer API every renderer and worker drives, the modules renderers share, git for the floors' worktrees, and the disposable renderers it serves at /r/<name>/.",
  "in": "tower",
  "reviewed": "2026-12-21",
  "refs": ["hub/src/tower/http.ts#run", "hub/src/renderers.ts#renderersOf", "hub/src/tower/served.ts"]
}
---
The core of the tower beside the [[host]] and [[terms]]: the [[tower-server]] (the renderer API, not disposable), the
[[renderer-shared-modules]] it serves bundled, and [[worktrees]], the git the API's verbs run. It turns the
[[live-system]] into the board and relays requests to the daemons. The [slot loop](ref:hub/src/tower/spine.ts#slots) and the extensions' server modules,
[imported](ref:hub/src/tower/extensions.ts#startOf) rather than spawned, run in the same process ([[extensions]]).

The renderers it serves are disposable ([[renderer-is-disposable]]): the tower page ([[web-tower]]), [[tower3d]], and
The Week ([`renderers/week/`](ref:hub/renderers/week/week.js)), a plain page over the same API that reads the budget
week as a yearbook from the board, `/stats` by hour and each floor's archive ([[renderers-in-config]]). The date labels
use the system sans-serif so zero is plain in the Default theme. The renderer others copy is an example extension, `atrium`
([`main.js`](ref:hub/examples/extensions/atrium/client/main.js)), which hosts the tower's views on the library alone; CI
boots it ([`atrium-boot.ts`](ref:hub/scripts/atrium-boot.ts)), opening an extension's tab and checking that its view
fills it, since every copy inherits what it gets wrong.
