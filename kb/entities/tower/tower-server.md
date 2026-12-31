---
{
  "reviewed": "2026-12-31",
  "type": "container",
  "name": "Tower server",
  "summary": "The HTTP server whose routes are the renderer API, and which serves the renderers at /r/<name>/: the board from the live system, commands relayed to the daemons, streams multiplexed per client.",
  "in": "tower-core",
  "refs": [
    "hub/src/tower/perf.ts#serverTimings",
    "hub/src/tower/perf.ts#streamOpens",
    "hub/src/tower/spine.ts#tower",
    "hub/src/tower/http-replies.ts#sandboxed",
    "hub/src/tower/http-replies.ts#byteRange",
    "hub/src/tower/http.ts#handle",
    "hub/src/tower/http.ts#command",
    "hub/src/tower/http.ts#READS",
    "hub/src/tower/http.ts#describeReads",
    "hub/src/tower/http.ts#describeStreams",
    "hub/src/tower/http.ts#shapesRead",
    "hub/src/tower/http-streams.ts#versionStream",
    "hub/src/tower/http-streams.ts#shownPageVersions",
    "hub/src/page-versions.ts#followPage",
    "hub/src/file-versions.ts#fileVersions",
    "hub/src/tower/http.ts#route",
    "hub/src/tower/http.ts#readBody",
    "hub/src/tower/dispatch.ts#HANDLERS",
    "hub/src/tower/files.ts#inCollection",
    "hub/src/bridge/board.ts#board",
    "hub/src/tower/tower.js",
    "hub/src/tower/http-streams.ts#screenStream",
    "hub/src/tower/screens.ts#screenMirrors",
    "hub/src/tower/screens.ts#lastFrames",
    "hub/src/tower/http-streams.ts#openMux",
    "hub/src/tower/http-streams.ts#sse",
    "hub/src/tower/encoding.ts#eventStream",
    "hub/src/tower/encoding.ts#sendBody",
    "hub/src/tower/http-shelf.ts#run",
    "hub/src/tower/http-clients.ts#rendered",
    "hub/src/tower/http-replies.ts#keptFile",
    "hub/src/tower/http-clients.ts#clientFile",
    "hub/src/tower/http-clients.ts#served",
    "hub/src/tower/http-clients.ts#preloaded",
    "hub/src/tower/served.ts#clientModule",
    "hub/src/tower/served.ts#moduleGraph",
    "hub/src/tower/served.ts#staticImports",
    "hub/src/tower/served.ts#importMap",
    "hub/src/tower/served.ts#withModuleUrls",
    "hub/src/tower/publisher.ts#boardOf",
    "hub/src/tower/http-clients.ts#home",
    "hub/src/renderers.ts#renderersOf",
    "hub/renderers/page/index.html",
    "hub/renderers/page/page.js",
    "hub/test/server.test.ts",
    "hub/src/views/shelf.ts#showPage",
    "hub/src/views/html.ts#mount",
    "hub/extensions/tower3d/renderer/src/ui.ts#relayedFrameHtml",
    "hub/src/tower/publisher.ts#sender",
    "hub/src/tower/publisher.ts#firstEvents",
    "hub/src/tower/board-resume.ts#advanced",
    "hub/src/tower/board-resume.ts#changesSince",
    "hub/src/tower/publisher.ts#take",
    "hub/src/tower/publisher.ts#openBoardStream",
    "hub/src/tower/publisher.ts#currentBoard",
    "hub/src/tower/publisher.ts#latestBoard",
    "hub/src/tower/publisher.ts#subscribe",
    "hub/src/shared/board-patch.ts#boardChange"
  ],
  "links": [
    { "to": "live-system", "verb": "uses", "carries": "watchSystem: sessions with facts, live set, shells, leftovers; onChange publishes the board" },
    { "to": "host-daemon", "verb": "calls", "carries": "spawn, write, resize, kill over control.sock" },
    { "to": "terms-daemon", "verb": "calls", "carries": "spawn, write, resize, kill and attach over terms.sock" },
    { "to": "system-root", "verb": "reads", "carries": "config.json on every request; shelf files under each project's hub, or a shelf item in its collection" },
    { "to": "operator", "verb": "opens", "carries": "a path the system names in Finder (reveal) or the user's editor (edit), project dirs in a new editor window (open)" },
    { "to": "system-root", "verb": "writes", "carries": "config.json, one checked edit per config verb, then read again at once" },
    { "to": "system-root", "verb": "writes", "carries": "collection items: create, write, delete inside declared collections" }
  ]
}
---
`tower up` starts it detached with the daemons ([[bring-up]]), `npm run tower` in the foreground, on the
config's `port`, read when it starts ([[port-in-config]]). The process is eleven braided resources and one per
extension ([[spine]], [[extensions]]): this server is `core:http`, over `core:dispatch` (the verbs' handlers),
`core:publisher` (the board and its clients), `core:screens` (the sessions' screens), `core:extensions` (what the extensions show), `core:system`,
`core:config`, `core:perf`, `core:messaging`, `core:wakes`, and `core:slots`, the slot loop ([`runSlots`](ref:hub/src/slots.ts#runSlots): the extensions' slots, the policies extension's among them, [[policies]]). SIGTERM (`tower down`) or SIGINT halts them in reverse: the server closes every connection, its streams
stop with them, and `core:screens` drops its mirrors. `GET /extensions` answers every extension and the resources'
topology, and `GET /schema` serves an extension's manifest as `extension`. `GET /config` reads the config file as it
holds it, and the config verbs edit it one key at a time ([[config-writes]]). The board (floors of cards, rate limits, today's stats, extensions, shells) is
derived by [`board`](ref:hub/src/bridge/board.ts#board), with the running extensions' folds on it
([`boardOf`](ref:hub/src/tower/publisher.ts#boardOf): a fold that calls `ctx.board()` throws, since it holds the board), and pushed over SSE, debounced, only when it differs from the board last sent: whole on `GET /board`; on `GET
/board/changes` whole first, then as a change from the board before it ([`boardChange`](ref:hub/src/shared/board-patch.ts#boardChange)),
taken once per board for every such client ([`take`](ref:hub/src/tower/publisher.ts#take)), and whole again after a
board the tower couldn't build; each such event carries the id of the board it brings, and a stream reopened with
`?since=` that id is sent the changes since it while the publisher keeps them, else the whole board ([[renderer-api]]).
The changes kept are the texts already sent, capped at one board's text, and lost on a restart
([`board-resume.ts`](ref:hub/src/tower/board-resume.ts#changesSince)): a cache, keyed by the run each id names. `GET /board/summary` answers the same board once as a small JSON
cut of how it stands, `?project=` for one floor ([[board-summary]]). It carries the present, and
every other card is read at [`/archive/<project>`](ref:hub/src/tower/http-reads.ts#archive) ([[board-archive]]). The board's
`jobs` holds the jobs running or over within the last day, `GET /jobs` every job the log holds, and a job's screen
streams at `/job/<id>/screen` from the jobs daemon while it keeps it, as a shell's does from terms
([`streamPty`](ref:hub/src/tower/http-streams.ts#streamPty), [[jobs]]). A session screen is
a stream ([`screenStream`](ref:hub/src/tower/http-streams.ts#screenStream)): a snapshot, marked `exited` (read-only) unless
the host still runs the session and its log holds no exit yet (the host's live set is polled, so it can still list a
session that just exited), then the log's output as it is appended. A running session's screen is one
[mirror](ref:hub/src/tower/screens.ts#screenMirrors) shared by all its viewers, the verbs that read a screen among them ([[ask-by-keys]]): the first builds it, replaying the
log once ([`mirrorOf`](ref:hub/src/bridge/screen.ts#mirrorOf)), it follows the log with one tail, and every later
viewer is sent its snapshot at the size the mirror drew it (a resize its replay took has no `r` to follow), so a floor of monitors opening at once costs one replay per session, not one per
monitor. It outlives its last viewer briefly, so a reconnect finds it built, and is kept nowhere else. A session no longer running is sent its last frame, a
[snapshot](ref:hub/src/bridge/screen.ts#snapshot) of the log at the size its replay drew it, and no mirror. A log that holds its exit never changes,
so its frame is computed once and kept in memory ([`lastFrames`](ref:hub/src/tower/screens.ts#lastFrames), bounded, guarded by the log's size). A session without an exit in its log (stranded by the host) is replayed on every
open. An interactive terminal opens the same stream as `terminal/<id>`
([`terminalStream`](ref:hub/src/tower/http-streams.ts#terminalStream)), whose snapshot also says how many other terminals
are open on the session, so a renderer claims the PTY size on open only as the sole one ([[tower3d-desk]]). A board
client observes the machine while it holds the board ([[live-system]]); its first board waits three seconds at most for
that read, so a repo that hangs costs a slow first board, not a blank page, and what isn't read yet comes on later
boards. No client builds a board of its own: a new client is sent the published board while it is current (built since
the last change the system, the extensions or a viewer reported, and within the clock), else it waits for the next
publish, within the debounce, so clients that connect together share one build
([`openBoardStream`](ref:hub/src/tower/publisher.ts#openBoardStream)). With no reader, changes publish nothing and
the board goes stale until a client asks; a machine read that finds something moved reports a change, so a first
client after none still sees what runs. A board costs tens of milliseconds of the tower's thread, and every `tower`
command opens `/board`, so a build per client made each command a build and, when anything had moved, a broadcast to
every page outside the debounce. A client sees a board up to the debounce old, and up to the clock for what the tower
doesn't report as a change; one that acts and then reads (`tower hire`) waits on the stream for the board that shows
what it did.

`GET /board/workers` gives each floor's [crews](ref:hub/src/bridge/workers.ts#workerDirectory) with contact and
activity details. `GET /board/workers/<id>` gives one session’s [working context](ref:hub/src/bridge/workers.ts#workerContext).
The directory [observes the machine](ref:hub/src/tower/publisher.ts#observedBoard) for peer names and checkout
paths with the same bounded wait as the first event on a stream.
Both reads and `GET /board/summary` use the current board or wait together for the next publish
([`currentBoard`](ref:hub/src/tower/publisher.ts#currentBoard)), whose failure reaches each read as its own API error.
Every `tower x` command reads `GET /extensions` for the registry and words, so that read answers immediately.
Only its list of exemptions uses the last published board during a pending debounce
([`latestBoard`](ref:hub/src/tower/publisher.ts#latestBoard)). If a publish was skipped for lack of readers,
the board is older than the clock or no successful board is available, it builds one synchronously. A new listener
([`subscribe`](ref:hub/src/tower/publisher.ts#subscribe)) takes a current board immediately and builds one
when none is current, since its first callback runs during registration. Dispatch still decides from fresh facts.
A hire reads its floor's name and limits from the config alongside the current cards ([[hiring-limits]]).
A verb that decides from a machine read, Tidy among them, waits for all of it (`observe`).

Screens and shells stream on their own routes or
multiplexed on one connection per client ([`openMux`](ref:hub/src/tower/http-streams.ts#openMux)). Only `/mux` carries
`messaging/live`, messaging's facts as the writer makes them durable after the log's last `n` as a snapshot
([[messaging-desk]]), and `version/<read>` ([`versionStream`](ref:hub/src/tower/http-streams.ts#versionStream)): the read is answered as over HTTP, and
the file it serves is watched through its folder, one [`subscribe`](ref:hub/src/subscribe.ts#subscribe) per folder
however many listen and none once the last leaves ([`fileVersions`](ref:hub/src/file-versions.ts#fileVersions)), its
subfolders left out; each change sends the file's `mtimeMs`, null while there is no file, so a rename onto the path
and a write in place both count. A shown html page's version is the latest of its own and of the module files its
bundle read or found gone ([`shownPageVersions`](ref:hub/src/tower/http-streams.ts#shownPageVersions),
[`followPage`](ref:hub/src/page-versions.ts#followPage)), those files found again by the same bundling on each change,
so an edit to a module draws the page again, and a module deleted and written back keeps its watch by its path as the
page does. Changes are taken one at a time, and a version is sent only when what the page is made of (each file's time, size and
presence) differs from when the last was sent, so a save that writes many modules draws the page once; its
`modifiedAt` is the latest time, or the moment the change was seen when that didn't move. A module's watch ending (its
folder removed) is a change; only the page's own ends the stream, said with no path. A folder removed is let go a
second later and watched again only after that ([[parcel-watcher]]), so a module whose folder is written back within
the second is followed again a second late. A page with no module script
watches its own file alone. A read that answers no file is refused. Requests from
any other site are refused.

A viewer that stops reading (a suspended tab, a frozen web view) costs the tower a bounded amount: a board client
still reading an earlier event is sent the newest whole board once it has, the ones between skipped
([`sender`](ref:hub/src/tower/publisher.ts#sender)), which on `/board/changes` starts its chain of changes again; a screen, shell or mux connection, whose bytes can't be
skipped, is closed once what waits for it hasn't drained within a time or a size bound
([`sse`](ref:hub/src/tower/http-streams.ts#sse)), and its client reconnects and starts again from a snapshot (`tower.js` re-watches every stream on a new mux). A stream that fails to open answers its
watch with the failure and leaves nothing behind on the mux.

Renderers are served at [`/r/<name>/`](ref:hub/src/tower/http-clients.ts#rendered): the entry, or any file below the
renderer's root that isn't hidden there (`.git`, `.env`) and that no link takes outside it, at the tower's origin and unsandboxed, since the user declared them; its files are readable from
any origin, so a renderer framed on a shelf at an opaque origin still loads its modules. Framed at the tower's
origin, as a shown URL, `tower.js` calls the routes itself; only a frame at an origin of its own is relayed. `/` redirects to the configured
one ([`home`](ref:hub/src/tower/http-clients.ts#home)), and `GET /renderers` lists every one
([`renderersOf`](ref:hub/src/renderers.ts#renderersOf)), built or not, those extensions contribute marked `from`
([[renderers-in-config]]). A renderer that
isn't built, or a config that can't be read, shows as an HTML page saying so: a reader of `/` is in a browser tab.
A running extension's `client` folder is served the same way at [`/x/<cap>/`](ref:hub/src/tower/http-clients.ts#clientFile),
readable from any origin: its commands' modules, which renderers import ([[extensions]]).

The routes are the renderer API ([[renderer-api]]); the tower page (`renderers/page/`) is one renderer over them, and reaches them only
through [`/tower.js`](ref:hub/src/tower/tower.js) like any other: the board, commands (the calls of the board's `actions` where it
offers them), reads and streams. It relays a framed shelf page's requests to the same `tower.js`.

Every command goes through [`command`](ref:hub/src/tower/http.ts#command): the body, read up to 28 MB
([`readBody`](ref:hub/src/tower/http.ts#readBody), refused past it as `invalid` with the rest left unread), is parsed by the verb's
schema in [`api.ts`](ref:hub/src/shared/api.ts), handled by its entry in
[`HANDLERS`](ref:hub/src/tower/dispatch.ts#HANDLERS) with the caller the request claims, and the reply checked against
the verb's reply schema, all through the dispatch's [`call`](ref:hub/src/tower/dispatch.ts#call), by which an
extension's `POST /<cap>/<verb>` is answered too, and a writable fact's door `POST /<cap>/facts/<name>`; a path no entry of `READS` matches is an extension's read when its
first segment is a running capability ([[extensions]]). Handlers
return a reply or an error as a value; a daemon that answers no becomes `refused` (`not_found` when the terms daemon
holds no such shell), one that doesn't answer `unavailable`. A spawn, a resume or a fork answers once the system tracks the new session's log, or
after `TRACK_TIMEOUT_MS` without it, answering `spawned` all the same ([`host`](ref:hub/src/tower/dispatch.ts#host)). Every GET but the served files (`/tower.js`, the
design, the modules, the vendored scripts) is an entry of [`READS`](ref:hub/src/tower/http.ts#READS), matched by
[`route`](ref:hub/src/tower/http.ts#route): an API read answers as data, so an extension's `ctx.read` takes the same
reply ([[extensions]]), and pages, streams and the schema are served on the response itself. A HEAD takes the same
path as a GET, Node dropping the body, except on a stream, which it refuses as `invalid`: a HEAD reply ends at its
headers, so a client would send its next request on a connection the stream still holds. The typecheck refuses an
entry naming a read the API doesn't declare and a declared read with no entry. Reads answer their failures as the same `{t: 'error', code, message}` ([[renderer-api-contract]]).
[`/schema`](ref:hub/src/tower/http.ts#apiSchema) serves every verb's input and reply, every entry of `READS` as a read
(its path with named params, its kind, its query's schema, and its reply's where the API declares one in
`READ_REPLIES`), the shapes of the data each running extension declares it writes, `shapes`, by `<cap>/<contract name>`
([`servedShapes`](ref:hub/src/bridge/shapes.ts#servedShapes), one capability's with its fingerprint at
`/schema/shapes/<cap>`, [[extension-system]]), and the error, as JSON
Schema, derived by [`describeReads`](ref:hub/src/tower/http.ts#describeReads) from the entries themselves, the streams described on their `READS` entries (`/board`, `/mux`) beside `terminal/<id>`, which only `/mux` reaches, and the `board` stream's message as the JSON Schema generated from `BoardMsg` ([[renderer-api-contract]]); `/board` sends `{v, served, board}`, or `{v, served, error}` while the board can't be built ([[board-errors]]), `served` the code the tower started on ([[stale-page]]). A handler
that throws answers `config` for a [`ConfigError`](ref:hub/src/shared/model.ts#ConfigError), else `internal`
([`errorOf`](ref:hub/src/tower/answers.ts#errorOf)), and goes to the log.

The design system's `/design.css` and faces, `/tower.js` and the shared modules
([[renderer-shared-modules]]) are served readable from any origin, each source file once at its own internal URL
(`/shared/`, `/src/`, `/vendor/`, [`served`](ref:hub/src/tower/http-clients.ts#served)) so a page holds one instance of
every module, and the library, at `/lib/`, is served the same way ([[library]]), and so are the tower's elements at `/lib-ui/`, their SDK bundled once at `/lib-ui/sdk.js` ([[tower-elements]]), every one of them answered by [`servedModule`](ref:hub/src/tower/served.ts#servedModule); a core view or a bundled client's `.ts` is bundled with its own modules and packages, what it reaches
below `src/` imported by URL, and the library, the elements, `/tower.js` and `/x/` kept as the URLs they are, in a checkout or out of it ([`clientModule`](ref:hub/src/tower/served.ts#clientModule)). A renderer's html page is
served with its module scripts' static graph ([`preloaded`](ref:hub/src/tower/http-clients.ts#preloaded),
[`moduleGraph`](ref:hub/src/tower/served.ts#moduleGraph)), each module's static imports lexed from its text
([`staticImports`](ref:hub/src/tower/served.ts#staticImports)), which reads no other file, its dynamic imports of any
shape left to the browser: an import map
([`importMap`](ref:hub/src/tower/served.ts#importMap)) naming each file and package at the hash of its text, served
`immutable`, and each served module at its file's hashed URL, so a reload asks again only for what changed; and a
`modulepreload` link for each module, so the browser asks for them at once rather than one level of imports at a
time. A renderer's own JavaScript modules carry the hash as a query so even a build that names its own files
with hashes keeps its paths. The [entry script](ref:hub/src/tower/served.ts#withModuleUrls) gets the same URL
as its preload because the browser resolves a script's `src` directly. A page with an import map of its own keeps
it and its entry URLs. Modules keep importing the unhashed URLs and the map resolves them, so one file is still one module record. The
tower keeps the last two distinct graphs of renderer modules per HTML page, so a load can finish across an edit.
An expired renderer hash answers `not_found` with a request to reload. A listener installed before the first
rewritten entry offers a Reload button if the graph fails to load, even when the renderer cannot start.
The tower keeps its own hashed modules for the life of the process. An unknown library hash after a restart
answers the current text uncached. Every other response from a file or
built text carries `cache-control: no-store` (`FRESH`): pages, redirects, problem pages. The few large unhashed texts
(`/tower.js`, `/design.css`, the unhashed module URLs, the vendored scripts, and the bundles of `/x/<cap>/`'s TypeScript
clients and core views, built in memory) are `no-cache` with an `ETag` of their text ([`revalidated`](ref:hub/src/tower/http-replies.ts#revalidated)), and unhashed files under `/r/<name>/` (except HTML pages) and `/x/<cap>/`
(but its bundles) with an `ETag` of the file's identity, its inode, mtime and size ([`keptFile`](ref:hub/src/tower/http-replies.ts#keptFile)),
so a 304 costs no read: a reload over a slow link is a 304, and a file edited on disk
reaches the next load. The `GET /renderers` read, about 20 KB that a page and its rail each ask at load, is revalidated
by an ETag of its JSON too ([`revalidatedRead`](ref:hub/src/tower/http-replies.ts#revalidatedRead)), without the
open `access-control-allow-origin` of the served texts: like every read, only the tower's own origin reads it. The modules, a renderer's pages and its files, and the JSON every read answers, go gzipped to a client that takes it
([`sendBody`](ref:hub/src/tower/encoding.ts#sendBody)), but for media whose format is compressed already (images,
video, audio, fonts) and a byte range, and so do the event streams, the board's, the mux's and each screen's ([`eventStream`](ref:hub/src/tower/encoding.ts#eventStream)):
each event is one write flushed through the gzip stream, and a stream's backlog is read on that stream, so a slow
client is still closed once it falls too far behind.
With no validators a browser may keep a response for the life of its process; only a hashed URL and the fonts are
cached outright. What renderers build on is part of the
API's contract ([[renderer-api-contract]]); the internal URLs are not.

Shelf entries are served only when declared in the config or contributed by an extension on the floor, indexed
config's first, with a CSP `sandbox` header
([`sandboxed`](ref:hub/src/tower/http-replies.ts#sandboxed)); a video, a sound or a PDF (a `video/*`, `audio/*` or `application/pdf` media type) gets
`nosniff` instead: it runs no script at the tower's origin, and Chrome plays no media document and opens no PDF viewer
under a sandbox. A page a renderer frames is
held by that header and by its iframe's own `sandbox` attribute at once, so it gets what the two share: a new
permission goes in the header and in each frame that needs it
([`tower/shelf`](ref:hub/src/views/shelf.ts#showPage), [`tower/html`](ref:hub/src/views/html.ts#mount), Tower 3D's
[`relayedFrameHtml`](ref:hub/extensions/tower3d/renderer/src/ui.ts#relayedFrameHtml)). A file says its length, without
which WebKit refuses it as a media element's `src` (`MEDIA_ERR_SRC_NOT_SUPPORTED`), and answers a single byte range
([`byteRange`](ref:hub/src/tower/http-replies.ts#byteRange)), as media players ask to stream and seek a file. An html one gets `<script src="/frame-keys.js">` first after its doctype
([`withFrameScripts`](ref:hub/src/tower/http-replies.ts#withFrameScripts)), before any policy the page declares in a
`<meta>`, which sends its keys, and nothing else, to the tower framing it ([[keymap]]), and `<script src="/frame-picks.js">`
before it, which sends its selection ([[passage-picks]]). So are collection items
(`/collection/<project>/<collection>/<item>`, the project `_tower` for a tower-wide one; a contributed item from its
extension's folder while the store holds none of its id; `/titles/collection/…` and `/titles/shelf/…` list a
collection's or a shelf entry's files by their titles and first lines, [[collection-lists]]), and [`inCollection`](ref:hub/src/tower/files.ts#inCollection)
changes items only inside a collection the config declares for the project ([[collections]]). A file a worker
showed (`/shown/<id>/<path>`) is served the same way, and only while that session's log shows it ([[agent-show]]). `/submit` types a prompt
into a worker's composer through [`typePrompt`](ref:hub/src/tower/prompting.ts#typePrompt), each image in it taken by
the runtime before the rest is typed ([[prompt-images]]), and `/submit/at-prompt` only while it sits at its prompt with
nothing in its composer ([[submit-at-prompt]]). A worker's `submit`, `spawn`,
`kill` and `keys` (with `by`) are named in the target's log first ([[worker-prompts]]); a `/spawn` with `hire` is
weighed against the floor's limits by [`hired`](ref:hub/src/tower/spawning.ts#hired) ([[hiring-limits]]); a worker that
asked to go home is sent home once its turn completes ([[leave]]). An `item` shelf entry's file is served from its
collection, alone ([[shelf-items]]).

An open `html` entry is framed with scripts, popups and pointer lock allowed. It gets the board over
`postMessage` and reaches every route through the page's `tower.relay`;
[`/run/<project>/<n>`](ref:hub/src/tower/http-shelf.ts#run) serves the same entry at the tower's origin, unsandboxed,
as a renderer of its own; its redirect to the entry's page keeps the query (`?board=`, `?seed=`).

The publisher and HTTP server share `core:perf` for [server timings](ref:hub/src/tower/perf.ts#serverTimings). Reading `GET /perf` starts or extends
one minute of observation. Only then do board builds, fold totals, HTTP handler times and event-loop delay enter
fixed rings in memory. The bundled `perf` extension summarizes them for `tower x perf timings`. Beside that observer,
`core:perf` keeps one ring always, from the tower's start ([`streamOpens`](ref:hub/src/tower/perf.ts#streamOpens)): the
last 512 board streams, each one's open (viewer and renderer as its query named them), its first event (time from the
open and bytes before compression, and on a change stream reopened with `since` whether it resumed) and its close, by the connection's other end (the browser, or a proxy in front of the tower), the tower, or a socket error read from the socket
at close. [`openBoardStream`](ref:hub/src/tower/publisher.ts#openBoardStream) records each, and the first board as
the stream is sent it, directly or by the next publish. A day of a phone reconnecting can't be measured from a window
that starts when someone reads it, so this ring is not observed on demand; it costs one entry per open, no timer and no
scan, lives in memory only and is gone on restart. `GET /perf/streams` serves it, and `tower x perf opens` sums it by
renderer and by viewer: a page names a new viewer on every load, so a viewer's later opens are reconnects.

One integration test ([`server.test.ts`](ref:hub/test/server.test.ts)) boots this file as its own process on a throwaway
root, with no host or terms daemon (a session is a log written into the root), and drives it over HTTP.
