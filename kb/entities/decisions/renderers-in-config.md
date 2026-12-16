---
{
  "type": "decision",
  "name": "Renderers are declared in the config, served at /r/<name>/",
  "summary": "A renderer is a directory of built files the tower serves at /r/<name>/ at its origin. The core declares page (the tower page), week (The Week), tower3d, doc (one view in a tab of its own) and phone (the workers, their Briefs and what was shown, on a phone); an extension contributes more in its manifest; the config's renderers add to them or override their fields, renderer picks what / opens, and each renderer's settings pass through unread. Available is derived: the entry exists. Each renderer declares in a renderer.json at its root the regions it draws contributions in, its kit, the chords it keeps, its default layout and whether it is listed, served with it, and landing says where an extension's contributions land. A shelf entry { renderer: <name> } frames a declared renderer in the tower page, settings and all.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-10-08",
  "reviewed": "2026-12-16",
  "refs": ["hub/src/shared/model.ts#ShelfEntry", "hub/src/renderers.ts#BUILT_INS", "hub/renderers/doc/doc.js", "hub/renderers/doc/renderer.json", "hub/renderers/phone/phone.js", "hub/renderers/phone/inbox.js", "hub/renderers/phone/workers.js", "hub/renderers/phone/library.js", "hub/renderers/phone/renderer.json", "hub/src/shared/shown-tab.ts#shownTabHref", "hub/src/renderers.ts#renderersOf", "hub/src/renderers.ts#defaultRenderer", "hub/src/renderers.ts#rendererFile", "hub/src/shelf.ts#hiddenBelow", "hub/src/shared/model.ts#RendererConfig", "hub/src/tower/http.ts#rendered", "hub/src/tower/http.ts#home", "hub/src/tower/http.ts#renderersRead", "hub/src/tower/tower.js", "hub/src/shared/shelf-words.ts#renderersHtml", "hub/renderers/tower3d/src/acts.ts#catName", "hub/src/renderers.ts#declaredAt", "hub/src/shared/regions.ts#Region", "hub/src/shared/regions.ts#landing", "hub/src/shared/regions.ts#CLI_REGIONS", "hub/renderers/page/renderer.json", "hub/renderers/tower3d/renderer.json", "hub/renderers/week/renderer.json", "hub/src/renderers.ts#layoutProblems", "hub/src/renderers.ts#withLayoutProblems", "hub/src/renderers.ts#rendererRegions", "hub/src/shared/regions.ts#landingLine", "hub/src/bridge/extensions.ts#contributedRenderers", "hub/src/renderers.ts#themesOf"]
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
  directory of the renderer's built files, `entry` its page in it. The core declares `page`, `week`, `tower3d`, `doc` and `phone`
  ([`BUILT_INS`](ref:hub/src/renderers.ts#BUILT_INS)); a config entry under a built-in's name overrides its fields,
  so `{ "tower3d": { "settings": … } }` keeps the root ([`renderersOf`](ref:hub/src/renderers.ts#renderersOf)).
  `renderer` defaults to `page`; naming a renderer that isn't declared is a config error ([`defaultRenderer`](ref:hub/src/renderers.ts#defaultRenderer)).
  `theme` picks one of the themes the accepted extensions offer the renderer, by id (`<provides>/<name>`), and
  `themes`, the absolute paths of stylesheets its pages load after that one, stacks the user's own over it
  ([`themesOf`](ref:hub/src/renderers.ts#themesOf), [[themes]]).
- *Contributed by an extension* (since 2.13, [[extensions]]). A manifest's `renderers` declares the same fields, its
  `root` a folder inside the extension, each named `<provides>` or `<provides>.<name>` (so a name is one word or two
  joined by a dot); a built-in's name refuses the extension. [`contributedRenderers`](ref:hub/src/bridge/extensions.ts#contributedRenderers)
  reads them from the accepted extensions with their roots made absolute, and `renderersOf` merges the built-ins,
  then those, then the config's: `renderers.<name>` in the config overrides an extension's fields as a built-in's, so
  its `settings` stay the user's. Each carries `from`, its capability, in `GET /renderers`. It serves while its
  extension is accepted; enabling one is the extension's `path`, nothing in `renderers`.
- *Serving.* [`/r/<name>/`](ref:hub/src/tower/http.ts#rendered) serves the entry, and `/r/<name>/<file>` anything
  below the root but a path with a part starting with `.` ([`rendererFile`](ref:hub/src/renderers.ts#rendererFile),
  [`hiddenBelow`](ref:hub/src/shelf.ts#hiddenBelow)), at the tower's origin, unsandboxed: a declared renderer is
  trusted like the tower page and calls the routes directly. Its files carry CORS so a framed renderer loads them,
  which lets any site read them too: a root that is a repo or a project folder would otherwise give the web its
  `.git` and `.env`. `/` redirects to the configured renderer ([`home`](ref:hub/src/tower/http.ts#home)), keeping
  the query, and the browser keeps the fragment (`/#<id>`).
- *Available, derived.* A renderer is available while its entry exists. The core never builds a renderer: `npm run
  tower3d` copies Tower 3D's pages into `out/` beside its bundle, so its root is built output and exists only once
  built. An unbuilt renderer's URL shows a page naming the missing entry and linking those that are built; an
  undeclared name's lists the declared ones.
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
- *A phone's own renderer.* `phone` ([`phone.js`](ref:hub/renderers/phone/phone.js)) is three tabs, each answering
  one question, sized for a phone rather than the page made narrower: the Inbox, what wants the user, from the bundled
  `inbox` extension's `inboxOf` ([`inbox.js`](ref:hub/renderers/phone/inbox.js)), its asks as cards answered in place only
  where one tap answers them (a permission that writes nothing, the trust screen), anything more opening the ask's sheet
  in a `<tower-drawer>`, its news as rows with Done; Workers, those on duty by attention (a lamp, the last tool line,
  how long ago it was heard, its unread turns from `card.x.inbox.unread`), the floor shown picked in a sheet of floors
  to search ([`floorSheet`](ref:hub/src/shared/floor-picker.ts#floorSheet), those with workers on duty first), one New
  worker button opening the shared new-worker form in a sheet (`spawnIn`) on the floor shown, or on the only floor that can start one, or else on none,
  Start waiting until one is picked; the form's floor is changed in the same sheet of floors stacked over the form,
  keeping what was typed, and the phone then opens the worker it starts; and each floor's past workers read from
  `GET /archive/<project>` ([`workers.js`](ref:hub/renderers/phone/workers.js)); a view's `run('spawn')` opens the same
  sheet, on a draft from the drafts editor's Start session, the draft deleted once a worker starts on it; the Library, what was shown, each
  floor's shelf and its collections, a collection or a markdown shelf entry a searchable list (`mountItemList` over the
  titles reads) whose document steps to its neighbours in the list ([`library.js`](ref:hub/renderers/phone/library.js)).
  The tabs hide inside a subject. Every screen stands on the shared history helper: each keeps its scroll, floor and
  search on its entry, and each sheet, its own (the ask, a ⋯ menu, a confirm, the floors, the floors over the form) and every `<tower-drawer>` a view opens
  on its screen (heard by its `opened` and `closed`), is an entry of its own, so Back and the OS gesture close it
  first and nothing else. A worker opened
  is marked seen through the inbox's `seen`; Done goes through its `done`, both only on the user's taps. A worker's
  Brief has its `card.composer` region at the foot; a shown file or a shelf entry is drawn on a screen that is its
  `board.main` region, in the view the tower picks for its type (`pickView`: a markdown file in `tower/document`, an
  image in `tower/image`, a shelf entry in `tower/shelf`), through the shared view host; a location naming another
  view than that pick (an image of a document, `tower/image` on the document with the image's read) has a route of its
  own, `#v/<view>/<key>~<arg>`, so the image opens alone on its screen and Back returns to the document. While a worker waits on the
  user, a sheet in the composer's place draws what it asks from its `board.waiting` entry (`ask`, `call`, and the
  call as what it asks, `asked`, one shape for every runtime), reading the call (`toolCall`) only for what an edit or a
  write puts in its file, which it shows before it offers Allow, and answers through `ask/answer`: a question's options by their labels,
  a permission or a plan by intent; Claude's trust screen through `ask/trust`. A refusal is said in the sheet by its
  code. A wait that names no call, or one that doesn't say what it asks, is left to the terminal. Its type is one step larger than
  the tokens' (no field under 16 px, which iOS zooms into), it keeps its foot above the keyboard by the visual
  viewport, and a web app manifest opens it full screen from a home screen. The tower page offers it once on a narrow,
  coarse-pointer screen; it never sends a phone there on its own.
- *Discovery.* `GET /renderers` ([`renderersRead`](ref:hub/src/tower/http.ts#renderersRead)), computed per request:
  the default and each renderer with its root, entry, `available` and `settings`. The tower page and Tower 3D list
  them with [`renderersHtml`](ref:hub/src/shared/shelf-words.ts#renderersHtml), each but one whose `renderer.json`
  sets `listed: false` (since 2.55): `doc` does, since it only makes sense opened on a subject from its hash. The route
  keeps every renderer, the unlisted with the field, since `doc` and the page look themselves up in it.
- *Declared regions.* A renderer's `renderer.json` at its root ([`declaredAt`](ref:hub/src/renderers.ts#declaredAt))
  holds its `regions` ([`Region`](ref:hub/src/shared/regions.ts#Region): an id `<kind>.<place>`, the subject kind,
  what it holds, for views their scale and arity (`one`, `tabs`, `all`: [[sidebar-regions]], or `toolbar`: [[passage-picks]]) and, on one of arity `all`,
  the region its views open in as entries (`opens`: [[sidebar-nav]]), whether it offers only the views that ask for it
  (`optIn`), and words for where it is), its `kit`, the chords it `keeps`, its
  default `layout`, its `themeSample`, the module whose `sample()` draws its own parts for the Theme dialog
  ([[themes]]), `themesOf`, the renderer whose themes it draws in, and `listed`, all served in `GET /renderers` beside its fields; a renderer with no file declares nothing. The
  file declares for its `entry` (`index.html` unless set), so a second renderer on one root (Tower 3D's Lab) declares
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
  ([`catName`](ref:hub/renderers/tower3d/src/acts.ts#catName)).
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
  with its `entry` (Tower 3D's Lab: `root` its `out/`, `entry` `lab.html`). An `html` entry can't be one that
  fetches its files, as Lab fetches its models ([[bundled-renderer]]).

- *Leaving an unlisted renderer out of `GET /renderers`.* The route is data: `doc` and `tower.renderer()` find
  themselves in it. "Unlisted" is about the lists drawn to the user.
- *An extension's renderer as an `html` shelf entry relative to the extension.* A second base-directory rule; the
  config's own `RendererConfig` with a relative `root` is the same data.

**Impact.** A user writes a renderer anywhere, declares it, and makes it the default without touching the repo; an
extension ships one with nothing in the user's config.
