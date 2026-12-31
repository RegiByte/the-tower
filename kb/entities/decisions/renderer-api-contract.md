---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "The renderer API is declared once, as schemas",
  "summary": "Every verb of the renderer API is a zod schema of its input and reply in one module; the tower parses every request with it and answers failures as typed errors, each action the board offers carries its ready request, and the schemas are served as JSON Schema for renderers in any language. Its version is major.minor, moved once per release: pull requests stamp what they add pending, the tower reads a pending stamp as the number its release will give it, and the release writes the numbers; only a major breaks a renderer. What the tower serves for renderers to build on (/tower.js, /design.css and the shared modules) is part of the contract: removing or renaming an export is a major, adding one a minor, held by a test over a checked-in list of every served name.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-10-04",
  "refs": [
    "hub/src/shared/api.ts#VERBS",
    "hub/src/shared/board-patch.ts#change",
    "hub/test/board-lists.test.ts#ATOMIC",
    "hub/src/shared/extensions.ts#MANIFEST_SCHEMA",
    "hub/src/shared/api.ts#ApiError",
    "hub/src/tower/http.ts#command",
    "hub/src/tower/http.ts#READS",
    "hub/src/tower/http.ts#apiSchema",
    "hub/src/shared/api.ts#API_VERSION",
    "hub/src/shared/api.ts#API_STAMP",
    "hub/src/shared/versions.ts#readStamps",
    "hub/src/shared/released.ts#RELEASED",
    "hub/scripts/stamps.ts",
    "hub/src/update.ts#update",
    "hub/test/stamps.test.ts",
    "hub/src/tower/tower.js",
    "hub/src/tower/served.ts#towerClient",
    "hub/src/tower/served.ts#libraryUrls",
    "hub/test/served.test.ts",
    "hub/test/served-exports.json",
    "hub/docs/extending/api.md",
    "hub/src/bridge/verbs.ts#cardOffers",
    "hub/test/board.test.ts",
    "hub/src/shared/api.ts#ERROR_STATUS",
    "hub/src/shared/api.ts#ERROR_CODES",
    "hub/src/collections.ts#itemVersion",
    "hub/scripts/board-schema.ts",
    "hub/test/board-schema.test.ts",
    "hub/src/shared/shelf-page.ts#Tower",
    "hub/tsconfig.client.json",
    "hub/tsconfig.page.json",
    "hub/src/shared/views.ts"
  ]
}
---
**Problem.** The [[renderer-api]] is the contract the next renderer reads, and that renderer may not be written in
TypeScript. A type the server doesn't check lets malformed requests through as coerced values; errors that are only
messages can be shown but never acted on; and every renderer that turns a verb the board offers into a request by hand
gets it slightly differently.

**Why.** A renderer must be able to learn the contract from the tower, send a request the tower checks, branch on what
went wrong, and know which changes can break it.

**How.**
- **One schema per verb.** [`VERBS`](ref:hub/src/shared/api.ts#VERBS) in `src/shared/api.ts` holds `{ input, reply }`
  as zod schemas; `Verbs` and the replies are `z.infer` of them, so the types can't drift from what is checked. zod
  runs in the tower only: the host and the terms daemon keep their own small protocols.
- **One dispatch.** Every `POST /<verb>` is parsed, handled and answered in one place
  ([`command`](ref:hub/src/tower/http.ts#command), through the dispatch's `call`, which an extension's `POST
  /<cap>/<verb>` goes through too, [[extensions]]); a body that doesn't parse is refused before any handler runs.
  `mux/watch` and `mux/unwatch` are transport: parsed the same way, but not verbs. Every GET read is an entry of one
  table ([`READS`](ref:hub/src/tower/http.ts#READS)), matched on its pathname, its query parsed by its schema in
  `QUERIES` before its handler runs.
- **Errors are data.** Every failure, of a verb, a read or a handler that throws, answers
  [`{t: 'error', code, message}`](ref:hub/src/shared/api.ts#ApiError). Renderers branch on `code`, never on `message`;
  the codes and what each means are [`ERROR_CODES`](ref:hub/src/shared/api.ts#ERROR_CODES), their HTTP statuses
  [`ERROR_STATUS`](ref:hub/src/shared/api.ts#ERROR_STATUS). The board stream sends `{v, error: {code, message}}`
  while the tower can't build the board ([[board-errors]]); over the postMessage tunnel an answer's error carries the
  same `{code, message}`, and `tower.js` rejects with an `Error` holding `code`.
- **Verbs come with their requests.** Everything the board offers verbs on (a card, a conversation, a floor, a note, a
  worktree, a branch, a policy, an offer…) carries `actions`: each verb offered now,
  with its `call` when it is a request, `[verb, body]` with every field the board knows. The renderer adds only what
  the user supplies (a prompt's text, a floor's directory). `drive`, `brief` and `goto` are moves within the
  renderer, not requests, and have no call. `actions` is the one shape; 2.0 removed the `verbs` and `calls` that
  repeated it apart.
- **The contract is served.** `GET /schema` answers the verbs' input and reply schemas, every GET route as a read
  (with its reply's schema where [`READ_REPLIES`](ref:hub/src/shared/api.ts#READ_REPLIES) declares one, as for
  [[board-summary]]), the shapes of the data each running extension writes (`shapes`, each capability's fingerprinted
  on its `board.extensions` entry so a reader refetches only the one that moved) and the error as JSON Schema ([`apiSchema`](ref:hub/src/tower/http.ts#apiSchema), [[tower-server]]), and its `streams`: the board's message as the JSON Schema of
  the TypeScript type `BoardMsg`, JSDoc as descriptions. `npm run schema:board`
  ([`board-schema.ts`](ref:hub/scripts/board-schema.ts)) writes the committed `src/shared/board.schema.json` from the
  type, and [`board-schema.test.ts`](ref:hub/test/board-schema.test.ts) fails when it is stale. `tower api board`
  prints it.
- **Writes name the version they edited.** `collection/write` carries the item's `modifiedAt` as the writer last saw
  it and is `refused` once the file has moved on, so two editors saving within a board's round trip never overwrite
  each other; [`itemVersion`](ref:hub/src/collections.ts#itemVersion) is the same mtime the board shows. A config
  verb that replaces or removes a value names the value it read at its key (`was`) instead, since the config is many
  values with two writers ([[config-writes]]).
- **One version, `major.minor`, and only a major breaks.** It lives only in
  [`API_VERSION`](ref:hub/src/shared/api.ts#API_VERSION), filled into `tower.js` as it is served
  ([`towerClient`](ref:hub/src/tower/served.ts#towerClient)), and carried by `GET /board`, `GET /board/changes` and the tunnel's `board`
  message alike. An addition an older renderer reads past (a board field, a verb, a read, a stream) moves the minor; a
  rename, a removal or a changed meaning a renderer would misread moves the major, and the release's notes say why
  ([[releases]]). A changed meaning every renderer still reads right moves the minor: the rule protects renderers, and
  a verb that now also clears what a read lists leaves every reader right, the read listing less. `tower.js` reads a board from a
  tower of its own major at its own minor or newer. A renderer kept apart from the tower pins the version it was
  written against in its script URL (`/tower.js?v=2.0`), and the script refuses to load into a tower of another major
  or an older minor; a page that names none moves with the tower. `tower.version` is the full version. A new
  reserved first segment ([`RESERVED`](ref:hub/src/shared/extensions.ts#RESERVED)) is an addition too: a user's
  extension of that name is refused until renamed, the refusal and the release's notes saying so (`config`, 1.147).
  An extension others contribute to holds its own version to the same rule from the other side: at a minor it may
  accept more of what they supply (answers to its hooks, items in its collections, views in its regions), and asking
  more of them is a major of that extension, never of the tower. Nothing checks it; the tower's refusal of a dependent
  whose required major doesn't match enforces it once the author keeps it ([[extensions]]).
- **The version moves once per release.** Renderers see releases, so the minor moves once for all a release adds, and
  no pull request writes a number. One that adds sets [`API_STAMP`](ref:hub/src/shared/api.ts#API_STAMP) pending, the
  major then `.%NEXT:tower%`, and stamps what it adds the same way: a `@since`, a doc's "since", a manifest's
  `requires.tower`, a served name's `since` (`served:update` stamps one new since the branch left origin/main with `API_STAMP`, on every run); an extension's own
  version bump is the major then `.%NEXT:<id>%`, as is a `wants` of it. A breaking change writes the next major the
  same way. Every pull request writes the same text, so parallel ones merge with no conflict, and one that lands after
  a release still gets the next number. The tower reads a pending stamp as the number its release will give it, the
  minor after the last release's at its major, or the major's `.0`
  ([`readStamps`](ref:hub/src/shared/versions.ts#readStamps), from the record of the last release,
  [`RELEASED`](ref:hub/src/shared/released.ts#RELEASED)), wherever it reads a version: `API_VERSION`, every manifest it
  reads, `x-since`, and the text of `/schema` and of `tower types`. So a checkout running unreleased (a worktree, a
  sandbox, a hub on `main`) serves `<major>.<minor>` like a release, the number its release will carry, and a page
  loaded from it keeps reading the tower once that release is cut. The release step, `npm run tool:stamps -- release`
  ([`stamps.ts`](ref:hub/scripts/stamps.ts)), writes each pending stamp as that number and the record as the versions
  released; nothing else writes the record. `tool:stamps -- tag` is the only way to tag: it refuses a commit not on
  `origin/main`, or one holding a pending stamp or a record that isn't its own, and release.yml checks the tagged tree on push.
  A hand-made tag can reach a checkout before that check runs, so [`tower update`](ref:hub/src/update.ts#update)
  independently refuses to move to a tag with any pending stamp, including an extension's ([[releases]]).
  CI holds the rest: `tool:stamps -- check`, on every tree, refuses a number stamped above the record (a version field,
  a served `since`, or one written the way the tower writes its own, at the API's major: after since, API,
  `API_VERSION`, tower, minor, added in, or in parentheses) and a pending stamp the version it names doesn't carry;
  `tool:stamps -- added HEAD^1`, on a pull request, refuses a new served name or a changed board schema while
  `API_STAMP` is still the release's. A verb, read, stream or hook added with `API_STAMP` left alone passes it: nothing
  lists them as data, so that stays the review's to catch ([`stamps.test.ts`](ref:hub/test/stamps.test.ts)). A branch
  opened before stamps were pending, rebased, runs `tool:stamps -- unstamp`: its numbers above the record become
  pending stamps. A branch that missed a release reads its pending stamps as a number that release already gave out,
  until it is rebased.
- **The board's changes are part of the contract.** `GET /board/changes` names each board it brings by an event id,
  `<run>.<version>`, which a reader passes back as `since` to resume; the id is opaque, and the run makes one from
  before a restart miss. `GET /board/changes` and `tower.onChange` carry a change in three
  node shapes, `{to}`, `{keys, gone}` and `{items, order}`, with one rule for which a part takes: a list whose every
  element has a unique string `id` is diffed by id, by that key alone, forever ([`board-patch.ts`](ref:hub/src/shared/board-patch.ts#change),
  [[renderer-api]]). A reader takes `{to}` at any node, so the board growing only makes a part coarser; renaming or
  reshaping a node is a major. Boards handed to a page are read-only, frozen by `tower.js`. A test walks the board's
  schema and every extension's declared board parts, and fails on a list of objects whose items don't require a string
  `id`, unless its committed list of lists sent whole names it with why
  ([`ATOMIC`](ref:hub/test/board-lists.test.ts#ATOMIC)): a list that can't be diffed is caught where it is added.
- **The served modules are part of the contract.** Every module of the library ([`/lib/`](ref:hub/src/tower/served.ts#libraryUrls)),
  each of the tower's elements ([`/lib-ui/`](ref:hub/src/tower/served.ts#libUiUrls): a `tower-*` tag's attributes,
  properties, events and custom states, never the SDK parts it builds inside, [[tower-elements]]),
  `/design.css` (its custom properties and classes) and `/tower.js` (the members of `window.tower`) are imported by URL
  by a renderer copied out of the checkout, so they are versioned with the API: removing or renaming a name is a major,
  with a line in the release's notes saying what to use instead; adding one is a minor; a name on its way out stays `@deprecated`
  until a major. The libraries served beside them (`/xterm.js`, `/marked.js`…) are those libraries' own APIs, outside
  the contract, and so are the internal URLs each served module's files and packages are loaded from (`/shared/…`,
  `/src/…`, `/vendor/…`, `/lib-ui/sdk.js`, [[renderer-shared-modules]]): a library module names what it re-exports from those files,
  and its names are what a renderer imports, chosen name by name ([[library]]).
  [`test/served-exports.json`](ref:hub/test/served-exports.json) lists every served name as of the major it
  was written at, the elements' names under `libUi`; [`served.test.ts`](ref:hub/test/served.test.ts) fails when a listed name is gone and the major
  hasn't moved, and on any other difference, so an addition is a deliberate `npm run served:update` that shows in the
  diff. `window.tower` is typed once, as [`Tower`](ref:hub/src/shared/shelf-page.ts#Tower) beside the protocol it
  speaks: `tower.js` is checked against it through JSDoc ([`tsconfig.client.json`](ref:hub/tsconfig.client.json), run
  by `npm run typecheck`, which checks the other JavaScript served as written the same way: The Week's `week.js` and
  the mod's `register.js`), and Tower 3D, The Week and the tower page ([`tsconfig.page.json`](ref:hub/tsconfig.page.json)) are
  checked against the same type. Extensions build on the same contract and three lists beside it: the manifest's key
  paths, each lane's ctx members, and the core's problem codes and names, held by the same test ([[extensions]]).
  No extension reaches into a renderer's code: what a renderer offers extensions is the same contract, its declared
  regions and kit, the views it hosts and the layout over them ([[ui-model]]), and customizing the renderer itself is a
  copy of it with the user's own layer on top ([`docs/extending/renderers.md`](ref:hub/docs/extending/renderers.md)).

**Alternatives considered.**
- Hand-written parsers beside the types: a second copy of every shape, which drifts.
- The board as a zod schema too: a large type only the bridge builds, already pinned by the board tests; its schema is
  generated from the type instead.
- One integer that moves on every change: a renderer kept apart breaks on each addition it would have read past.
- A number per pull request, the next free minor, restamped by the lander when another took it: parallel pull requests
  touched the same lines in `api.ts`, the served list and the manifests for stamps alone, so each landing was a rebase
  and a restamp. Every pull request writing the release's next number (the record's minor plus one): conflict-free,
  but one that lands after that release silently carries a number already released, and a number written in words
  can't be told from a reference. Reading the last release from its tag instead of a record: rebase-merge rewrites
  the release's commit, so it can't be tagged before it lands, and its pull request, holding numbers above the last
  tag, looks exactly like a number written by hand. Serving a pending stamp as it is, read as newer than every
  release of its major: a renderer or extension doing its own feature check meets a version that isn't
  `<major>.<minor>`, a page loaded from it refuses the release that follows, and every place a person reads a version
  needs a formatter to keep the token from them.
  Full semver: a patch says nothing to a renderer.
- Served modules outside the contract, or frozen: outside, every copied renderer breaks silently on a rename; frozen,
  they collect dead names and stop moving with the renderers that need them.
- A plugin API into a renderer (hooks into the tower page's code): a second contract over one renderer's internals,
  while the config, the logs and the collections hold the whole state and the API does every act. What a renderer
  can't hold extends the core instead, through extensions, versioned with this API; a place on screen is a view any
  renderer that hosts views mounts by the same contract ([[ui-model]]).

**Impact.** A renderer in any language can read `/schema`, build requests from the board's `actions`, and act on `code`.
Old pages break once on a major, by design, and never on a minor; `npm test` stops a removal of a served name that
doesn't move the major.
