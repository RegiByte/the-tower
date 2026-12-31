---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "The library: one curated surface for code outside the core",
  "summary": "Code outside the core builds on the library, modules at /lib/<module>.js, each a file of src/lib/ holding only named re-exports, and a deprecated alias for a name on its way out. One specifier works in a browser, in server code through the resolve hook, and in a bundler through a tsconfig path. API_VERSION versions it, every name with its since, and five checks in npm test hold it: shape, declarations, reach, runtimes and direction.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-11-05",
  "refs": [
    "hub/src/lib/words.ts",
    "hub/src/shared/view-parts.ts",
    "hub/src/lib/extension.ts",
    "hub/src/lib/modules.ts",
    "hub/src/page-modules.ts#bundleGraph",
    "hub/src/tower/served.ts#LIBRARY",
    "hub/src/tower/served.ts#SERVER_ONLY",
    "hub/src/tower/served.ts#serverOnlyModule",
    "hub/src/lent-modules.ts",
    "hub/src/types.ts#writeTypes",
    "hub/test/types.test.ts",
    "hub/tsconfig.types.json",
    "hub/test/library.ts#shapeOf",
    "hub/test/library.ts#reachNow",
    "hub/test/library.ts#libraryInCore",
    "hub/test/library.test.ts",
    "hub/test/runtimes/generic.json"
  ]
}
---
**Problem.** The contract for code outside the core was whatever `src/shared` happened to export through a barrel:
`/cards.js` alone served hundreds of values, most of them helpers exported for a sibling module. An extension's server and
client had no single way to import a name, since a client used `/media.js` and server code `tower:media.js`. The
bundled extensions used no public name at all. Nothing could be refactored freely, because nobody had chosen what was
API.

**Why.** The core can refactor only if its contract is a short list someone chose name by name, and a list is only the
contract if authors can find everything they need on it.

**How.**
- **Files that only name.** Each `src/lib/<module>.ts` holds named re-exports and named re-exports of types; a name on its way
  out stays there as a deprecated alias with the import it needs, until the major that removes it. Adding an export to a source file changes no library name until someone writes it
  into a library file. A name stands in one module. A browser module that draws a tower element is served with that
  element's module imported ahead of it ([`LIB_DEFINES`](ref:hub/src/tower/served.ts#LIB_DEFINES)), so a page that
  imports it alone draws the element defined while the file stays only names; `lib-ui.test.ts` names an entry missing
  from the table, reading what each module's exports reach, and holds the library to reaching `/lib-ui/` by the table
  alone ([[tower-elements]]).
- **One specifier.** `/lib/<module>.js` is a URL in a browser ([`LIBRARY`](ref:hub/src/tower/served.ts#LIBRARY) in
  `SOURCE_DIRS`, so a library file is served like any other, once, with its imports as URLs, and a page's import map and
  preloads cover it). [`lent-modules.ts`](ref:hub/src/lent-modules.ts) maps the prefix to the source in node, and
  tsconfig paths do it for bundlers.
- **Membership is use.** A name is in the library when some extension, example, renderer, core view or Tower.app uses
  it, or when an author needs it to use what the library already holds: the type of a library function's argument
  (`TermViewIo`, `mountTermView`'s `io`), the kit for a renderer that lends none (`NO_KIT`), the splitting and naming
  a view needs to publish the `section` subjects `tower/document` publishes (`sectionsHtml`, `sectionLabels`, beside
  `sectionsOf`). A type is in it when a kept function's signature names it, a method of a kept type included
  (`RegionOptions`, `Kit.region`'s), or when it is a field of a kept type whose value every view or extension
  author handles in their own code (`Scale`, each view's `ctx.scale`). A type only a host or renderer author builds
  in place is not: it is spelled through its holder (`HostDeps['fills']`, not `Fills`). A name that has met one consumer is marked `@provisional`: it may change in a minor until a second
  consumer promotes it. A name whose output carries something for the core alone says that part is unspecified:
  `sectionsHtml`'s html draws the sections, and the source marks in it are not contract.
- **A core view is a client.** `src/views/` imports the library by URL, and reaches `src/shared` by path for what only
  the views use, until a second consumer asks. A sibling renderer can mount a core view, so a view's drawing is no
  contract: what enters the library is what a renderer needs to draw for itself, the subjects and the href checks
  among it. What the views draw alike ([`view-parts.ts`](ref:hub/src/shared/view-parts.ts)) sits below `src/shared`, so `/lib/view.js` reaches no view.
- **Each module says where it runs.** Generic, browser or server, by the tsconfig under `test/runtimes/` that checks it.
  To make that true the data the board and the panels are made of left the I/O modules that declared them:
  `repo-changes.ts` holds a repo's commits, files and hunks, `model.ts` holds `SystemPaths`, `viewer.ts` the kinds a
  viewer keeps, and `panel-html.ts` a panel's html, none of it reaching node or the DOM. A generic file imports its dependencies
  directly to keep browser code out of its module graph. highlight.js's and xterm's types name the DOM's
  library, which would give every module in the same program the DOM's types: the generic check maps highlight.js to a
  small declaration, and fails if it ever reads `lib.dom.d.ts` or node's types.
- **Server code stays in node.** `/lib/extension.js` and `/lib/modules.js` (a page's module scripts bundled with
  esbuild, [`bundleGraph`](ref:hub/src/page-modules.ts#bundleGraph), which the shown read and the exports extension
  share) answer a browser with a module that throws the reason as it runs
  ([`serverOnlyModule`](ref:hub/src/tower/served.ts#serverOnlyModule)), still exporting its names so that the browser
  doesn't stop first at a missing name.
- **Versioned by `API_VERSION`.** `test/served-exports.json`'s `library` holds each module's runtime, each name's
  `since`. `served:update` stamps a name new since the branch left origin/main with `API_STAMP`, pending until the release writes its number, on every run, and keeps the `since` of a name origin/main lists. A name removed under the same major fails
  the test. What a name's type means is for the pull request to call a minor or a major.
- **Five checks in `npm test`** ([`library.test.ts`](ref:hub/test/library.test.ts)): shape, with once across modules;
  declarations; reach, nothing in `extensions/`, `examples/`, `renderers/` and `apps/` importing the core by path, nor through
  its old served modules or a core view's URL (the tower's elements, `/lib-ui/<module>.js` but its internal SDK bundle,
  are reached by URL like the library, [[tower-elements]]); runtimes; direction, nothing in `src/` importing the library by path, and only a core
  view or an element (`<tower-rail>` reads the board through it) by URL.
- **The old way out is closed.** The modules served before the library answer `not_found`;
  `docs/migrating-to-2.md` maps each, and every 1.x name the library no longer exports, to what replaces it.
- **Types outside the checkout.** `tower types <dir>` ([`writeTypes`](ref:hub/src/types.ts#writeTypes)) writes the
  declarations the checkout's TypeScript emits for the library, the elements and the bundled clients
  (`tsconfig.types.json`, comments kept so `@deprecated` reaches editors) into `<dir>/.tower/types/`, with a tsconfig to
  extend that maps `/lib/*.js`, `/lib-ui/*.js`, `/tower.js` and `/x/<cap>/*.js`. Each element module has a type for its
  element ([`TowerMenuElement`](ref:hub/src/lib-ui/menu.ts#TowerMenuElement)) that its class implements and
  `HTMLElementTagNameMap` gives its tag. It names nothing of the UI SDK, megabytes of a beta's types: a menu's items are
  written out as the tower's own type, and an element's `api`, the SDK's controller, has the members the tower itself
  calls, the rest reached by a cast. So the bundles the elements stand on (`sdk`, `markdown-engine`) leave the tree.
  Every package the tree names is vendored, worked out from the declarations. The tsconfig names Node's types only where
  there is server code to need them: an extension whose manifest names a `server`, or a folder with no manifest. It leaves `skipLibCheck` off, since with it on a missing package turns what it reaches into `any`
  unsaid. A fixture in `test/outside/`,
  importing from every module, typechecks in a temporary folder against that tree alone.

**Alternatives considered.** Keeping the old served modules with named lists fixes accidents but keeps the grab-bags. Two
surfaces, one for authors and one for renderers, means two contracts. An npm package needs an account and a release
step, and the project is local only. `tower:` as the one specifier can't resolve in a browser without an import map on
every page. A version number of the library's own would be a second number that must agree with `API_VERSION`. A digest of the
declarations each module reaches, kept in `served-exports.json` to show in review which modules' types moved, moves
with no change to a library type: it hashes the transitive declaration closure by file path, so moving a type between
files, or nearly any shared-type edit, moves it. A signal that fires on every change gets regenerated unread, and adds a conflict-prone diff to most pull requests. A note that doesn't fail would be as
unread, and a per-name signature is a larger design than the contract needs; the hard failure on a removed name is
what holds it.

**Impact.** Only `/lib/` is contract, which the docs say plainly; the repo's checks hold the repo, and
an outside author can still import a checkout path. See [[renderer-api-contract]], [[renderer-shared-modules]] and
[[extensions]].
