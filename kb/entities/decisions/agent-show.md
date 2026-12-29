---
{
  "reviewed": "2026-12-29",
  "type": "decision",
  "name": "A worker shows the user things beside itself, as facts in its log",
  "summary": "tower show puts a file a worker wrote, or a web page, in front of the user, and tower open asks them to open a page in a browser tab; each is an tower.show event in the worker's own log, folded onto its card, and every renderer draws them beside the worker that showed them.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-10-04",
  "refs": [
    "hub/src/views/shown.ts#mount",
    "hub/src/tower/http-shown.ts#shownTitles",
    "hub/src/thumbnails.ts#thumbnailOf",
    "hub/src/shared/shown-tab.ts#shownTabHref",
    "hub/src/directory.ts#shownOf",
    "hub/src/tower/dispatch.ts#logFact",
    "hub/src/tower/dispatch.ts#showBeside",
    "hub/src/shared/api.ts#VERBS",
    "hub/src/bridge/facts.ts#Shown",
    "hub/src/bridge/facts.ts#factsAfter",
    "hub/src/bridge/board.ts#Card",
    "hub/src/bridge/board.ts#shownBy",
    "hub/src/bridge/chains.ts#lineage",
    "hub/src/shelf.ts#shownReach",
    "hub/src/shelf.ts#realBeside",
    "hub/src/tower/http-shown.ts#shownFile",
    "hub/src/tower/http-shown.ts#shownStat",
    "hub/src/tower/http-shown.ts#reportStat",
    "hub/src/tower/http-shown.ts#serveShown",
    "hub/src/tower/http-streams.ts#shownPageVersions",
    "hub/src/tower/shown-modules.ts#bundledPage",
    "hub/src/page-modules.ts#bundleGraph",
    "hub/src/shared/worker-details.ts#shownTitle",
    "hub/src/shared/launch.ts#towerBrief",
    "hub/src/look.ts#look",
    "hub/src/look.ts#lookable",
    "hub/src/headless.ts#withPage",
    "hub/src/doctor.ts#readiness",
    "hub/src/mod/skills/handbook/SKILL.md",
    "hub/renderers/page/index.html",
    "hub/renderers/page/page.js",
    "hub/src/shared/view-item.ts#typeView",
    "hub/src/shared/view-item.ts#versionedRead",
    "hub/src/tower/http-streams.ts#versionStream",
    "hub/src/views/link.ts#mount",
    "hub/src/shared/subjects.ts#shownSubject",
    "hub/extensions/tower3d/renderer/src/showing.ts#posterOf",
    "hub/extensions/tower3d/renderer/src/desk.ts#holdUp",
    "hub/extensions/tower3d/renderer/src/gallery.ts",
    "hub/test/fixtures/shown.jsonl",
    "hub/test/fixtures/lineage-heir.jsonl"
  ]
}
---
**Problem.** A worker that wrote a report, a plan or a page had no way to put it in front of the user except
naming a path in its answer. Opening that path was their job, somewhere else, and the result lost its tie to the
worker that made it.

**Decision.**
- Two commands on the mod's `tower` ([[agent-directory]]): `tower show <file|url> [title]` and
  `tower open <url> [title]`. A file must exist and is resolved to its real path, links followed, so a file a worker saves through a link in its worktree (a notes folder shared with the main checkout) outlives the worktree; `open` takes only http(s).
- The command calls the tower's `fact` verb, `{name: 'show', value: {kind, target, title?}}`, as the session
  (`tower-session`); the tower appends `{hook_event_name: 'tower.show', kind, target, title?}` to the session's own
  log through the host's `fact` ([[let-go]]), the event a [[tower-mod]] event would be ([[hook-events]]). Through the
  dispatch, it is wrapped and listed like every verb ([[extensions]]): an `around` link on
  `tower/fact` sees a worker's own showings, and one on `tower/show` those placed beside it. The tower must be up; the tower page need not be open. Only a running worker logs
  a fact, and only about itself.
- Another party puts a file or a page beside a running session through the `show` verb, `{id, kind, target, title?,
  by?}` ([`showBeside`](ref:hub/src/tower/dispatch.ts#showBeside)), which `tower show-beside <CALLSIGN|session>
  <file|url> [title]` calls: a coordinator places a hire's brief beside its tab, where the user follows it. It logs the
  same `tower.show` on that session through the host's `fact`, no host change, with `placedBy`: `{session}` for the
  worker `by`, `{}` for the user, so the user tells what was placed from the worker's own output (the tower page's
  tab tip says who put it there). A worker placing on its own session shows it as its own. Same-user processes are
  trusted, so anyone may place beside anyone; only a running session takes one, and a file must be there (its real
  path is logged). `tower hire` takes no `--show`: hire, then show beside. The card's Open beside on a server a running
  worker listens on calls it with the url `http://localhost:<port>` ([[leftover]]).
- A framed `url` is also fetched once, without credentials (`no-cors`): when that fails or gets no answer in 15 s (a
  server stopped or not up yet, a port that speaks no HTTP, an http page under an https one), the frame's place says
  nothing there answers as a web page, with Try again, and an answer that comes later (a cold compile) brings the frame
  back; Try again drops the ask before it ([`tower/link`](ref:hub/src/views/link.ts#mount)). The frame
  itself keeps a browser's error from the page.
- `kind` takes the shelf's words: `file` (drawn in place), `url` (framed in place), `link` (opened in a browser
  tab: one that refuses framing, such as a claude.ai artifact).
- The tower brief (`launch.ts`) says that the user watches from the tower and that every file or page written for
  them to read gets `tower show`, again after a change ([[brief-first]]). The handbook covers `tower open`. Showing adds to how a worker answers or
  publishes, and replaces neither.
- Before showing an html page it wrote, a worker looks at it: `tower look <file|url> [--size WxH] [--shot <file>]`
  ([`look`](ref:hub/src/look.ts#look)) renders it once in a fresh headless Chrome and prints the path of a picture of
  it (below the fold too, up to 4000 px), its size (saying when it is wider than the window), and every console
  message, page error and failed load. A page can be broken (an uncaught error, an empty chart, a layout that
  overflows) while it looks fine to the worker that wrote it, and the user is the one who finds out. A load event that
  doesn't come in 15 s (a request that never answers) doesn't hold it: it goes on with the page as drawn and names the
  requests still open ([`Stall`](ref:hub/src/headless.ts#Stall)). It runs no tower
  and logs nothing: one run, one result, no browser kept between runs. It renders files and loopback URLs only
  ([`lookable`](ref:hub/src/look.ts#lookable)), and refuses any other host: the page runs its JavaScript, and a worker
  looks at what it wrote or serves itself. The core it drives Chrome with
  ([`withPage`](ref:hub/src/headless.ts#withPage)) is the one the repository's browser scripts use. Chrome is
  `CHROME`, else the platform's usual install; without it the verb fails naming the fix, and `tower doctor` warns.
  The brief names it in one clause beside `tower show`, and nowhere else: agents overuse a tool they are nudged
  toward.
- The bridge folds them into `facts.shown`, oldest first. Showing a target again moves it last with a new `at`,
  so a renderer shows it again, as news. The fold retains the session's earliest `firstAt` for the target too,
  so a later showing cannot change who showed the document first ([[messaging-documents]]). Only the latest time
  goes on the card. A showing names a path, never a copy: the tower page draws a shown file again,
  where it was scrolled to, each time the file at that path changes on disk, written in place or replaced by a rename,
  through the read's version stream (`version/shown/<id>/<path>`, `tower.versions`), watched only while its tab is
  drawn ([[tower-server]]). Tower 3D does the same in its desk panel's tab and its reader, and paints the showing's
  picture in the world again on each change it hears there, a file deleted staying drawn as it was until it is
  written again; a picture whose showing nobody has open is not watched, and keeps what it last read until one is
  opened. A file deleted says so in its tab until it is written again. The card carries `shown`, `at` in epoch ms.
- A worker keeps what it showed across resumes: `card.shown` holds the showings of every session the worker ran
  as ([[resume]], [`lineage`](ref:hub/src/bridge/chains.ts#lineage)), each with the `session` that showed it,
  which is the one `/shown/<session>/<path>` serves it by. A target shown again in a later session moves last.
  While the worker has run as more than one session, both renderers mark a showing's tab with its session (`s1`,
  "session 1 of 2 · Oct 6, 21:40" in its title) from `card.lineage` ([[brief-turns]]).
- `GET /shown/<id>/<path>` serves a file the session showed, anything beside or below an html file it showed
  (the shelf's rule), or an image beside or below a markdown one ([[blob-reads]]), none of it hidden: no file whose
  path below the page's folder has a part starting with `.` ([`shownReach`](ref:hub/src/shelf.ts#shownReach)).
  It is served with the shelf's CSP `sandbox` (a video, a sound or a PDF with `nosniff` instead; a video both renderers play in a
  `<video>` with controls; a PDF the page frames unsandboxed in the browser's own viewer, `tower/pdf`, while Tower 3D
  frames it sandboxed like any other file ([`shownHtml`](ref:hub/extensions/tower3d/renderer/src/ui.ts#shownHtml)), where no
  viewer opens).
- Who can read it bounds the route, more than what it serves. The answer carries no CORS header, so a page at
  another origin can load it as an `<img>` or a frame but never read it; the tower answers only its own Host names,
  so DNS rebinding gets a 403 ([[agents-have-every-capability]]); a shown page runs at an opaque origin and reads
  nothing of the tower. Only pages at the tower's origin (renderers and `/run` pages, which the user declared) and
  the user's own browser tab read it. The session id is no secret and needs to be none. What is left to bound is
  how much one showing opens to those readers: a page shown from a home or a repo's root would open `.ssh`, `.aws`,
  `.git` and `.env` with it, and no page pulls those in. Links below the folder are followed, so a page's assets
  linked in from elsewhere still load.
- An html page the route serves as a page has its local module scripts bundled into it
  ([`bundledPage`](ref:hub/src/tower/shown-modules.ts#bundledPage), from
  [`serveShown`](ref:hub/src/tower/http-shown.ts#serveShown)). The page runs at the null origin, where a browser loads a
  module script and every import in CORS mode, and the route answers no CORS header, so no module beside it would
  load. Answering CORS instead was ruled out: Chrome sends a sandboxed page's module loads with no `Referer`, so the
  page's own load looks the same as a load from a sandboxed frame on any other site, which would then read the file.
  Bundling changes no answer about who reads what. The bundling is the library's `/lib/modules.js`
  ([`bundleGraph`](ref:hub/src/page-modules.ts#bundleGraph)), which the exports extension bundles a page's carried
  files with; the route gives it where a reference leads and how a file is read. The bundler reads a module only through
  [`shownFile`](ref:hub/src/tower/http-shown.ts#shownFile), the route's own rule, and only a JavaScript file. Nothing
  else is read from disk: esbuild expands an import of a pattern (``import(`./x/${n}.js`)``, folded from
  `'' + './x/' + n` too) into every matching file below a module's folder, from the folder the tower was started in
  when a module has none, without asking a plugin, and a climb (`../`) leaves any folder. So each module is lexed
  before esbuild sees it ([`forBuild`](ref:hub/src/page-modules.ts#forBuild)): a computed name that starts from a
  relative path leaves the script as written, named as an import of a computed name, and every other computed name
  passes through a function as it runs, which esbuild never expands. `require` is read as the global it is in a
  browser. Imports resolve as the browser resolves them against the page's
  address under `/shown/<session>`, a bare name through the page's import map. A bundled module's `import.meta`
  (its `url` and `resolve`, held in a name or not) answers for its own address, replaced by esbuild as an expression, so an asset it finds
  beside itself (`new URL('./icon.png', import.meta.url)`) is found where it is on disk. A module script inside a
  `<template>`, `<noscript>` or `<textarea>`, which never runs, is left where it is. An address elsewhere (a CDN module, an
  `https:` module script with its `integrity`) stays as written and loads as before. The scripts become one graph, so
  a module two of them import runs once. A script whose graph imports what the route won't serve it, or that can't be
  bundled, stays as written and is named, with why, on a bar at the top of the page. A file is named in the page's
  served text (the bar, esbuild's messages, the bundle's comments, a module's `import.meta`) only by its path from the
  page's folder, and a file that can't be read by its error's code: never by its path on disk. A page with no module script is
  served byte for byte as before, `/frame-keys.js` added after its doctype; a script's read of the page (`sec-fetch-dest: empty`)
  gets the file as written. The page's version stream covers the module files its bundling read, and those it would
  read but found gone, found again on each change ([`shownPageVersions`](ref:hub/src/tower/http-streams.ts#shownPageVersions)),
  so an edit to one of them, or one deleted and written back, draws the page again as it would the page; a module the
  read refuses for its reach is never watched. A version is sent whenever what the page is made of changes (each
  file's time, size and presence), even when the latest time doesn't move. A module whose folder is removed is a
  change, not an error: a folder watch never sees a folder below it made again ([[parcel-watcher]] says why), so the module is followed again on
  the page's next change to anything it is made of, and an edit to it before then isn't drawn.
- A markdown report's images are held tighter ([`reportStat`](ref:hub/src/tower/http-shown.ts#reportStat)): a file only
  shown reports pull in must lead, through its links, to a file inside the real folder of one of them, in nothing
  hidden there ([`realBeside`](ref:hub/src/shelf.ts#realBeside)), or the read answers `refused`, saying where it
  leads. A report often sits among content the worker didn't write (a cloned repo, downloads), where an image's name
  may be a link to anything the user can read (`shot.png` → `~/.ssh/id_rsa`), and a report's images leave the origin:
  the exports extension carries them out, so the origin no longer bounds who reads them. A file an html page also pulls
  in is read as the page's, its links followed.
- Every file the read serves is a regular file, or it is `refused` naming what it is: a FIFO or a device would hold
  the tower's read, a folder has nothing to serve. A shown file must still be at the real path it was shown at
  ([`shownStat`](ref:hub/src/tower/http-shown.ts#shownStat)): `tower show` names a file by its real path, so a link on that
  path, the file's or a folder's above it, was put there since. A folder moved with a link left in its place refuses
  its showings until they are shown again. `titles/shown` names such a file by its file name with the refusal in `refused`, as it
  does one the tower may not look at.
- `tower/shown` ([`mount`](ref:hub/src/views/shown.ts#mount)) lists everything a worker showed on its card, each
  target once, newest first, by day or as a grid: a document's title and first line from `titles/shown/<id>`
  ([`shownTitles`](ref:hub/src/tower/http-shown.ts#shownTitles), derived from the files on each read), an image's thumbnail
  from `thumbnail/<id>/<path>`, drawn by the platform's thumbnailer (macOS's `sips`; none on Linux or WSL, where the row keeps its
  type label, [[platforms]]) at most 480 px and kept in the system's cache by what made it
  ([`thumbnailOf`](ref:hub/src/thumbnails.ts#thumbnailOf)), safe to delete. It is a segment on the phone, and offered in
  every renderer's `card.panes`; the page's own layout hides it there, since each showing is already one of its tabs
  (a user's `renderers.page.layout` naming it in the region's `order` shows it again).
- The tower page adds a tab per showing beside the worker's other tabs, opening a new one when you are on that
  worker and notifying when you are not. Each tab is drawn by the view its type picks, the same views by type as a
  kept item's ([[ui-model]]): markdown renders, each of its sections offering what acts on it from a ⋯ on its heading, an image opens fitted to the pane and zooms in it (`<tower-zoom>`, [[tower-elements]]), text is drawn as written, a
  page is framed as served, a file the tower draws nothing of is left to Finder and the editor, and an address is
  `tower/link`'s: a `url` framed, a `link` one Open ↗, since a browser opens no tab by itself. A user's view for a
  type takes those showings over through the layout. × closes a showing for this viewer
  (kept in the browser); a new showing of it comes back. A showing left for another tab stays drawn, hidden, so it
  is as it was left when its tab is picked again: its scroll, a video's place, a page's own state (the ones shown
  last, in this browser tab). A hidden video is paused; a hidden page keeps running, its timers, requests and sound
  included, since a sandboxed frame can only be dropped, not paused. A showing is a subject, `shown:<card>/<at>`,
  a file's carrying its read path and media type, an address itself as its body and `text/uri-list` ([[extensions]]): what extensions add to it is drawn beside the tabs while it is open.
- "Open in a browser tab", the showing's `out` line, opens a markdown file in the doc renderer, drawn as the page
  draws it, section menus and toolbar included ([`shownTabHref`](ref:hub/src/shared/shown-tab.ts#shownTabHref),
  [[renderers-in-config]]); any other showing at its own address, the file's read under the sandbox CSP.
- Text picked in a shown markdown file is a `passage` of the showing, and the bundled `quote` extension types a
  prompt about it into the worker that showed it ([[passage-picks]]).
- The brief draws each showing where it happened, among its turn's steps, a chip a tap opens ([[brief-turns]]), in
  the tower page, the phone and Tower 3D's logbooks alike; the page keeps its tabs too.
- Tower 3D draws the latest on a second monitor on the worker's desk and opens every showing as a tab of the desk
  panel ([[tower3d]]); each floor's gallery hangs its latest showings, off-duty workers' included ([[shared-wall]]).

**Alternatives considered.**
- *A `TowerVerb` relayed to open pages.* With no page open, or after a reload, the showing is gone. A
  showing is a fact about a session, and facts live in its log ([[logs-are-facts]]).
- *Each showing's file version on the board.* Every renderer would have it with no stream, but the tower would
  watch the folder of every file any card ever showed, past workers' included, for as long as it runs. A version
  stream watches only what a view has open.
- *A renderer polling the file.* Each renderer would write it again, and a write shows only at the next poll.
- *Watching the file itself.* A watch is bound to the file it opened: a writer that renames a new file onto the path
  leaves it watching the old one.
- *Showings stay with the session that showed them.* The user sees a resume of a worker as the same worker, and a
  resumed worker would come back with empty tabs while the gallery named its stopped predecessor.
- *Snapshot the file's content when shown.* Logs stay small, and a worker updates a file and shows it
  again.
- *Serve only the types a page can pull in* (the tower's web types). A page at an opaque origin pulls in audio,
  AVIF or a file of a type the tower doesn't name, served as `application/octet-stream`, and secrets are named by where they live more
  than by their extension.
- *Refuse links that leave the page's folder.* Breaks pages whose assets are linked in, and guards against no reader
  the origin doesn't already stop.
- *A tower verb that opens things on the user's machine, for showing.* Not needed: showing puts the page beside the
  worker. Opening a file in the user's Finder or editor has its own verbs, `tower reveal` and `tower edit`
  ([[open-files]]).

**Consequences.** The monitors and the gallery catch up with a file only while someone has its showing open, or
when the picture is painted for the first time.
Showing an html file exposes its directory and below, its hidden files and folders apart, to
pages at the tower's origin; an html shelf entry, which the user declares, still serves everything below its page. A file deleted after it was shown answers `not_found`; one the read's rule keeps from the tower answers `refused`, so a renderer tells the two apart. A markdown report whose images are linked in from outside its folder draws them as missing until they are copied beside it. Closing a showing is per browser
in the tower page; Tower 3D keeps no ×, and what it has opened is kept with its spot.
