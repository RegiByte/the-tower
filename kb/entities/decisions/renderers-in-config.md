---
{
  "reviewed": "2026-12-28",
  "type": "decision",
  "name": "Renderers are declared in the config, served at /r/<name>/",
  "summary": "A renderer is a directory of built files the tower serves at /r/<name>/ at its origin. The core declares page (the tower page), week (The Week) and doc (one view in a tab of its own); an extension contributes more in its manifest; the config's renderers add to them or override their fields, renderer picks what / opens, and each renderer's settings pass through unread. Available is derived: the entry exists. Each renderer declares in a renderer.json at its root the regions it draws contributions in, its kit, the chords it keeps, its default layout and whether it is listed, served with it, and landing says where an extension's contributions land. A shelf entry { renderer: <name> } frames a declared renderer in the tower page, settings and all.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-10-08",
  "refs": [
    "hub/src/shared/model.ts#ShelfEntry",
    "hub/src/renderers.ts#BUILT_INS",
    "hub/renderers/doc/doc.js",
    "hub/renderers/doc/renderer.json",
    "hub/src/shared/shown-tab.ts#shownTabHref",
    "hub/src/renderers.ts#renderersOf",
    "hub/src/renderers.ts#defaultRenderer",
    "hub/src/renderers.ts#rendererFile",
    "hub/src/shelf.ts#hiddenBelow",
    "hub/src/inside.ts#inside",
    "hub/src/shared/model.ts#RendererConfig",
    "hub/src/tower/http-clients.ts#rendered",
    "hub/src/tower/http-clients.ts#home",
    "hub/src/tower/http-clients.ts#renderersRead",
    "hub/src/tower/tower.js",
    "hub/src/shared/shelf-words.ts#renderersHtml",
    "hub/extensions/tower3d/renderer/src/acts.ts#catName",
    "hub/src/renderers.ts#declaredAt",
    "hub/src/shared/regions.ts#Region",
    "hub/src/shared/regions.ts#landing",
    "hub/src/shared/regions.ts#CLI_REGIONS",
    "hub/renderers/page/renderer.json",
    "hub/extensions/tower3d/renderer/renderer.json",
    "hub/renderers/week/renderer.json",
    "hub/src/renderers.ts#layoutProblems",
    "hub/src/renderers.ts#withLayoutProblems",
    "hub/src/renderers.ts#rendererRegions",
    "hub/src/shared/regions.ts#landingLine",
    "hub/src/bridge/extensions.ts#contributedRenderers",
    "hub/src/bridge/extensions.ts#heldRenderers",
    "hub/src/renderers.ts#defaultName",
    "hub/src/renderers.ts#themesOf"
  ]
}
---
**Problem.** A renderer living only on a project's shelf reaches the user only if their config puts a path into
this repo on one project's shelf, `/` opens one fixed page, and a renderer of the user's own has nowhere to live but
inside a project.

**Why.** The tower is several renderers over the same data and an invitation to write another. A renderer belongs to
the system, not to a project: the user declares it, makes it the default, and keeps it outside the repo, where an
update of the core never touches it.

**How.**
- *The config.* `renderers: { <name>: { root, entry?, settings? } }` and `renderer: <name>`. `root` is the absolute
  directory of the renderer's built files, `entry` its page in it. The core declares `page`, `week` and `doc`
  ([`BUILT_INS`](ref:hub/src/renderers.ts#BUILT_INS)); a config entry under a built-in's name overrides its fields,
  so `{ "week": { "settings": … } }` keeps the root ([`renderersOf`](ref:hub/src/renderers.ts#renderersOf)).
  `renderer` defaults to `page`; naming a renderer that isn't served is a config error, said by `/` ([`defaultRenderer`](ref:hub/src/renderers.ts#defaultRenderer)).
  `theme` picks one of the themes the accepted extensions offer the renderer, by id (`<provides>/<name>`), and
  `themes`, the absolute paths of stylesheets its pages load after that one, stacks the user's own over it
  ([`themesOf`](ref:hub/src/renderers.ts#themesOf), [[themes]]).
- *Contributed by an extension* (since 2.13, [[extensions]]). A manifest's `renderers` declares the same fields, its
  `root` a folder inside the extension, each named `<provides>` or `<provides>.<name>` (so a name is one word or two
  joined by a dot); a built-in's name refuses the extension. [`contributedRenderers`](ref:hub/src/bridge/extensions.ts#contributedRenderers)
  reads them from the accepted extensions with their roots made absolute, and `renderersOf` merges the built-ins,
  then those, then the config's: `renderers.<name>` in the config overrides an extension's fields as a built-in's, so
  its `settings` stay the user's. Each carries `from`, its capability, in `GET /renderers`. It serves while its
  extension is accepted; enabling one is the extension's `path`, nothing in `renderers`. The bundled [[phone]] and
  [[tower3d]] are two.
- *Serving.* [`/r/<name>/`](ref:hub/src/tower/http-clients.ts#rendered) serves the entry, and `/r/<name>/<file>` anything
  below the root but a path with a part starting with `.` ([`rendererFile`](ref:hub/src/renderers.ts#rendererFile),
  [`hiddenBelow`](ref:hub/src/shelf.ts#hiddenBelow)) and one a link takes outside the root by its real path, which
  answers `refused` naming the link and where it leads ([`inside`](ref:hub/src/inside.ts#inside)), at the tower's origin, unsandboxed: a declared renderer is
  trusted like the tower page and calls the routes directly. Its files carry CORS so a framed renderer loads them,
  which lets any site read them too: a root that is a repo or a project folder would otherwise give the web its
  `.git` and `.env`. `/` redirects to the configured renderer ([`home`](ref:hub/src/tower/http-clients.ts#home)), keeping
  the query, and the browser keeps the fragment (`/#<id>`).
- *Available, derived.* A renderer is available while its entry exists. The core never builds a renderer: `npm ci`
  builds those that ship built ([[bundled-renderer]]), Tower 3D's pages copied into `out/` beside its bundle, so its
  root is built output. An unbuilt renderer's URL shows a page naming the missing entry and linking those that are
  built, and for a bundled extension's ([`isBundledDir`](ref:hub/src/extensions.ts#isBundledDir)) the command that
  builds it; an undeclared name's lists the declared ones.
- *Its extension off or refused* (since 2.86). [`heldRenderers`](ref:hub/src/bridge/extensions.ts#heldRenderers) names
  the renderers of the extensions that don't run, read from each manifest as far as it goes, with why and the fix: the
  address answers that, as unbuilt does (`unavailable`), and so a shelf entry framing it. The entry costs only itself:
  the board carries it, and `tower config check` warns rather than fails, since the tower takes it and shows it once the
  extension runs. `renderer` naming it fails the check and `/`, with the same words; `GET /renderers` answers all the
  same, `default` the name the config gives ([`defaultName`](ref:hub/src/renderers.ts#defaultName)), so every page still
  opens at its own address.
- *One view in a tab of its own.* `doc` ([`doc.js`](ref:hub/renderers/doc/doc.js)) hosts the one view its hash names
  (`#v/<view>/<key>[/<read>]`, the page's grammar) on that subject as the board holds it, through the shared view host,
  its section menus drawn by the view host's toolbar region, any other region by the library's region of actions, its kit its own (toasts, confirm, a bus, `display`
  opening the page on the subject's worker in a tab of its own; `go` and `href` to a location in this tab, by its hash,
  while it can draw it, a view the tower offers on a subject the board holds, so a shelf entry's rows and a document's
  images work there and Back returns, and to the page at that location, in this tab too, otherwise). What its view
  keeps of itself (`kept`, a document's scroll) is kept on the history entry of its location, so Back draws it as left. It draws in the page's themes (`themesOf`). A shown markdown file's
  "Open in a browser tab" leads there ([`shownTabHref`](ref:hub/src/shared/shown-tab.ts#shownTabHref), [[agent-show]]).
  A subject the board no longer holds is said, with a link to the file while the read its location names answers;
  with no location it says what it is for. Its board stream says `renderer=doc`, so the page's viewer stays the page.
- *Following the config live.* The board's `renderersAt` (since 2.188) is a short hash of what `GET /renderers`
  answers from: the config's `renderer` and `renderers` and what the accepted extensions contribute, computed with no
  file read. A renderer that read `/renderers` reads it again when it moves, so an edit of a layout and its problems
  reaches an open page without a reload: the tower page and doc in their board subscription, Tower 3D's assets from its
  live feed ([`startAssets`](ref:hub/extensions/tower3d/renderer/src/loads.ts#startAssets)). A change to a
  `renderer.json` on disk alone doesn't move it.
- *Discovery.* `GET /renderers` ([`renderersRead`](ref:hub/src/tower/http-clients.ts#renderersRead)), computed per request:
  the default and each renderer with its root, entry, `available` and `settings`. The tower page lists them on its rail ([[rail]]) and Tower 3D
  with [`renderersHtml`](ref:hub/src/shared/shelf-words.ts#renderersHtml), each but one whose `renderer.json`
  sets `listed: false` (since 2.55): `doc` does, since it only makes sense opened on a subject from its hash. An
  extension's manifest says the same beside the `root` (since 2.87), for a page whose root's `renderer.json` declares
  for another entry: `tower3d.lab` does, a developer's bench nobody else is offered. The route
  keeps every renderer, the unlisted with the field, since `doc` and the page look themselves up in it.
- *Declared regions.* A renderer's `renderer.json` at its root ([`declaredAt`](ref:hub/src/renderers.ts#declaredAt))
  holds its `regions` ([`Region`](ref:hub/src/shared/regions.ts#Region): an id `<kind>.<place>`, the subject kind,
  what it holds, for views their scale and arity (`one`, `tabs`, `all`: [[sidebar-regions]], or `toolbar`: [[passage-picks]]) and, on one of arity `all`,
  the region its views open in as entries (`opens`: [[sidebar-nav]]), whether it offers only the views that ask for it
  (`optIn`), and words for where it is, including a short heading). The library’s `placements` groups contributions on demand, including display on any subject (`anySubject`) and the forms and pickers each region `presents`. The file also declares its `kit`, the chords it `keeps`, its
  default `layout`, its `themeSample`, the module whose `sample()` draws its own parts for the Theme dialog
  ([[themes]]), `themesOf`, the renderer whose themes it draws in, `listed`, and
  (since 2.86) `madeFor`, the kind of screen it is sized for, with the `title` the tower page offers it by on one, all served in `GET /renderers` beside its fields; a renderer with no file declares nothing. The
  file declares for its `entry` (`index.html` unless set), so a second renderer on one root (`tower3d.lab`) declares
  nothing from it. Tower 3D's build copies its file into `out/`. The `tower` command's regions are `cli.regions` in
  `/schema` ([`CLI_REGIONS`](ref:hub/src/shared/regions.ts#CLI_REGIONS)). An ask lands in the board's regions only
  when folded on the board, since one folded on another kind is about a floor's things. [`landing`](ref:hub/src/shared/regions.ts#landing)
  (`cards.ts`) answers which regions of each draw an extension's commands and fold contributions; `tower extensions
  check` prints it, and `docs/extending/extensions.md`'s table is generated from the shipped declarations by `npm run
  served:update`, its staleness failing `npm test`. A file that doesn't parse declares nothing and carries its `problem`, which `tower config check` warns of; the renderer, and every other, serves all the same. The tower reads
  `keeps` for extensions' chords; a renderer hosting views reads its `kit` and `layout`, the config's
  `renderers.<name>.layout` over its own and the viewer's over both ([[ui-model]]); `GET /renderers` serves the
  config's as `configLayout`. `landing` places a view in the regions holding views of its kinds at its scales, less those
  it opts out of ([[region-overflow]]), where the renderer's kit lends what it needs.
- *Overflow forms* (since 1.138, [[region-overflow]]). A region lists in `overflows` the forms the renderer draws it in
  when full, its default first; the page declares `wrap` where it draws it and its layout defaults for the budgets
  later forms read, and Tower 3D `wrap` on its three regions, which it draws by its own layout ([[tower3d-desk]]). [`layoutProblems`](ref:hub/src/renderers.ts#layoutProblems) checks the config's layout for a
  renderer against its regions and those of the extensions that would start: a form not offered, a budget for what a
  region doesn't hold or doesn't read, a pin where nothing pins or of nothing offered, an unpin of nothing pinned
  below, a region nobody declares. `GET /renderers` serves it per renderer as `layoutProblems`
  ([`withLayoutProblems`](ref:hub/src/renderers.ts#withLayoutProblems)) and `tower config check` lists it. `landing`
  carries each region's form under the renderer's and the config's layout, so `tower extensions check` says when a
  contribution goes behind a menu and how to pin it. [`rendererRegions`](ref:hub/src/renderers.ts#rendererRegions)
  reads every renderer's region ids, the config's included, for the warning on an extension laying one out.
- *Settings* are the renderer's own configuration, passed through unread. A renderer reads its own with
  `await tower.renderer()` ([`tower.js`](ref:hub/src/tower/tower.js)), which takes its name from its `/r/<name>/` path,
  framed or not; null for any other page. Tower 3D reads `settings.cats`, its cats' names
  ([`catName`](ref:hub/extensions/tower3d/renderer/src/acts.ts#catName)).
- *Shelves stay* for a project's own pages, framed and sandboxed, and `/run/<project>/<n>` runs one on its own.
- *A renderer on a shelf.* A shelf entry `{ "label": …, "renderer": "<name>" }`
  ([`ShelfEntry`](ref:hub/src/shared/model.ts#ShelfEntry)) names a declared renderer: the tower page frames
  `/r/<name>/` sandboxed and relays the API over `postMessage` as for an `html` entry, so a renderer runs inside
  another with its `settings`, and the shelf names no path inside a hub or a build.

**Alternatives considered.**
- *Renderers on the board.* They don't change with the system's sessions, and a read computed per request says
  whether one is built now.
- *A stored availability flag, or the core building renderers.* Availability is a fact on disk, and a renderer's
  build is its own business.
- *Tower 3D's root at its source directory, available when its bundle exists*: a second rule for one renderer.
  Copying the pages into `out/` makes the root the built output, one rule for every renderer.
- *A renderer's other pages on a shelf (`{ renderer, entry }`).* A second page is a renderer of its own, declared
  with its `entry` (`tower3d.lab`: `root` Tower 3D's `out/`, `entry` `lab.html`). An `html` entry can't be one that
  fetches its files, as Lab fetches its models ([[bundled-renderer]]).

- *Leaving an unlisted renderer out of `GET /renderers`.* The route is data: `doc` and `tower.renderer()` find
  themselves in it. "Unlisted" is about the lists drawn to the user.
- *The page naming the renderer it offers on a phone.* A renderer of the user's own, made for a phone, could never be
  offered, and the page would know an extension by name. The page takes the last listed that says `madeFor: "phone"`:
  the config's come after the extensions', theirs after the core's, so one the user added wins over one that ships.
- *An extension's renderer as an `html` shelf entry relative to the extension.* A second base-directory rule; the
  config's own `RendererConfig` with a relative `root` is the same data.

**Impact.** A user writes a renderer anywhere, declares it, and makes it the default without touching the repo; an
extension ships one with nothing in the user's config.
