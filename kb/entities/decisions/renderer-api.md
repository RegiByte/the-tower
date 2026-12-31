---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "The tower's routes are the renderer API",
  "summary": "Every renderer drives the system through the tower server's HTTP routes, versioned major.minor by API_VERSION: framed shelf pages reach them over a postMessage tunnel, pages at the tower's origin call them directly, and streams share one multiplexed connection.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-10-03",
  "refs": [
    "hub/src/shared/api.ts",
    "hub/src/shared/api.ts#QUERIES",
    "hub/src/shared/shelf-page.ts",
    "hub/src/tower/tower.js",
    "hub/src/tower/http-streams.ts#openMux",
    "hub/src/tower/http-shelf.ts#run",
    "hub/src/tower/tower.js#relay",
    "hub/renderers/page/index.html",
    "hub/renderers/page/page.js",
    "hub/src/tower/publisher.ts#streamChanges",
    "hub/src/tower/publisher.ts#firstEvents",
    "hub/src/tower/board-resume.ts#advanced",
    "hub/src/shared/board-patch.ts#change",
    "hub/src/shared/board-patch.ts#changedBoard"
  ]
}
---
**Context.** Shelf pages and renderers need to read the system and act on it, or no renderer could ever do what
the tower page does: the tower could not be replaced from inside it.

**Decision.** Those routes are the API: commands declared as schemas in [`src/shared/api.ts`](ref:hub/src/shared/api.ts)
([[renderer-api-contract]]), reads, streams and the tunnel typed in
[`src/shared/shelf-page.ts`](ref:hub/src/shared/shelf-page.ts) (`Reads`, `Streams`, `TowerVerb`). Two transports carry it, hidden by
[`/tower.js`](ref:hub/src/tower/tower.js):

```
framed (opaque origin)                      at the tower's origin (/r/<name>/, /run/<project>/<n>)
page → tower  {t: 'call', id, verb, body}   POST /<verb>
page → tower  {t: 'get', id, path}          GET  /<path>
page → tower  {t: 'text' | 'blob', id, path}  GET  /<path>, as text or as a Blob of its type
page → tower  {t: 'watch', id, path}        POST /mux/watch {mux, key, path}  (events on GET /mux)
page → tower  {t: 'unwatch', id}            POST /mux/unwatch {mux, key}
page → tower  {t: 'tower', verb, …}         —   (select, home, shelf, go, display: the framing tower's own view; prefs: the viewer's appearance)
page → tower  {t: 'remember', value}        localStorage, keyed by the page's path
page → tower  {t: 'recall', id}             localStorage, keyed by the page's path
page → tower  {t: 'store', key, value}      localStorage, keyed by `key`, shared by every page
page → tower  {t: 'stored', id, key}        localStorage, keyed by `key`, shared by every page
tower → page  {v, board} · answer · event    GET /board/changes {v, board | change | error} · replies · GET /mux
tower → page  {t: 'prefs', prefs}           localStorage `tower.prefs`, the viewer's appearance
tower → page  {t: 'scheme', scheme}         its scheme alone, for a `url` entry's frame
```

A board the tower can't build arrives as `{v, error: {code, message}}` on the same stream and message, handed to
`tower.onBoardError` ([[board-errors]]).

`tower.js` reads the board as changes ([`/board/changes`](ref:hub/src/tower/publisher.ts#streamChanges)): a whole board,
then each change from the board before it, in the shape of [`board-patch.ts`](ref:hub/src/shared/board-patch.ts#change):
`{to}`, `{keys, gone}`, or `{items, order}` for a list of objects with unique string `id`s, the one rule that reads the
data, so the board's shape can grow without the format changing. It folds each change into the board it holds
([`changedBoard`](ref:hub/src/shared/board-patch.ts#changedBoard)) and freezes what is new, so a part a change didn't
touch is the same object in every board after it and no consumer can write to one; `tower.onChange` hands the change
itself to a page that wants it. A whole board on that stream (the first, after an error, a reconnect the tower can't
resume, or once a client that fell behind drained) starts the chain again. Every event that brings a board carries
`id: <run>.<version>`, and `tower.js` reopens the stream itself with `?since=` the id of the board it holds
([`firstEvents`](ref:hub/src/tower/publisher.ts#firstEvents)): the tower sends the changes since that board while it
keeps them, else the whole board. It keeps the changes it sent, never more text than one board and nothing per client
([`board-resume.ts`](ref:hub/src/tower/board-resume.ts#advanced)), and the board at the last of them, whose gap to the
published board is taken as one change when a change stream next needs it. `tower.js` publishes the board once for the
events that arrived together, so a resume of twenty changes is one render. `/board`
stays as it was, whole on every change, for any client that reads it directly; a framed page's relay sends whole
boards, a structured clone apiece.

- **Why changes:** a busy tower publishes about twice a second, nearly always one card's `heardAt`; whole, each was
  ~62 KB gzipped (a 254 KB board outruns gzip's 32 KB window, so the stream can't reuse the last one), ~1 Mbps to every
  open page, most of a phone's relayed link. As changes the same minutes cost a few hundred bytes. Measured, the CPU a
  phone spends per board barely moves (its redraw dominates); the win is the bytes.
- **Rejected:** RFC 6902 by index (a new card at the top shifts every index, rewriting cards that didn't change and
  losing their identity; its paths mean nothing without the board they were taken against); whole cards and floors
  replaced (twice the bytes, and says only "card X changed"); negotiating on `/board` or named events on it (an
  `onmessage` reader would stop seeing changes).
- **Why resume:** a phone reopens its stream on every app switch or unlock, a few times a minute in use, and each
  reopen was the whole board, about 100 KB gzipped on a large tower. Resumed, a reopen after a few seconds is a few
  hundred bytes to a few KB; on a slow link, the bytes are most of the wait.
- **Rejected for resume:** `Last-Event-ID` (never sent on `tower.js`'s own reopens, and a browser resends it after a
  change that failed to apply, resuming onto a board the page no longer holds: only the reader knows what it holds); a
  ring of whole boards (most of a megabyte apiece in memory); a board pinned per closed viewer (a TTL and memory per
  viewer, for a case the `resumed` field of `GET /perf/streams` has yet to show matters); composing the changes into
  one (a new pure function every change shape must respect, for little at the gaps measured).
- **A grain for `heardAt`:** most of the boards a busy floor publishes moved nothing but one card's `heardAt` (and
  the inbox's answer item that copies it), and every one is redrawn by every open page, which on a phone costs main
  thread and battery. So a card's `heardAt` moves at most once per 5 s grain: the start of the grain it was heard in,
  then its end once that grain is over ([`heardGrain`](ref:hub/src/bridge/board.ts#heardGrain)). The second move is
  what keeps an open brief, read again as `heardAt` moves, from missing the last steps of a grain until the next event:
  the publisher arms one timer for the end of the current grain when a card was heard in it
  ([`heardMovesAt`](ref:hub/src/bridge/board.ts#heardMovesAt)), replaced by each publish. Stuck detection and stats
  read the fact, never the card. On a busy floor's recording the grain cut about 40% of the boards; on a quiet one,
  a few percent. *Rejected:* a plain floor, as `typedAt` has, which leaves an open brief without a grain's last
  steps until the worker is heard again, through a long build; leaving it, which keeps the phone redrawing on each
  heartbeat.

A renderer relays a page it frames with [`tower.relay`](ref:hub/src/tower/tower.js#relay), part of `tower.js`: the
framed page's requests go to the routes they name, its watches through the framing page's own `tower.watch`, and
the board, board errors and the viewer's appearance follow as they change. The relay is paired per load: the frame's URL carries a fresh `?tower=<token>`, `tower.js` sends it
with every message, and nothing reaches the page before its `hello`. A document the frame navigates to never has
the token. Each load of the frame pauses the relay, which asks the frame with no token to `prove` itself with a nonce
new to that load; the page echoes it in `here` with its token and the relay goes on, sending what it held. Only that
echo proves the page: in WebKit what a page posts from `pagehide` arrives after the next document's `load`, and the
document left can't echo a nonce sent after it went. WebKit fires `load` on a same-document hash change too, so a
framed renderer moving its own hash stays paired there. A frame that doesn't answer within a second has its watches
closed and the relay ended until a page says hello, so a page followed by a link neither reads the board nor drives
the routes. Streams are multiplexed on one SSE connection per client
([`openMux`](ref:hub/src/tower/http-streams.ts#openMux)): a browser holds at most six connections to a host, and a
renderer with a live screen per desk would otherwise starve. The tower page itself streams through
`tower.js`. A declared renderer runs at the tower's origin at `/r/<name>/` ([[renderers-in-config]]), and
[`/run/<project>/<n>`](ref:hub/src/tower/http-shelf.ts#run) serves a shelf's `html` entry there too, so it runs on its
own, full screen. [[tower3d]] is a full-parity renderer.

`get` answers JSON as data and anything else as text, `text` reads any read as text and `blob` as a `Blob` of its
type, which is how a framed renderer draws an image in WebGL ([[blob-reads]]). The reads (a shelf's files, a
collection's item, a file a worker showed, [[changes-view]], [[stats]], [[review-threads]] and more) are typed by
`Reads` in `shelf-page.ts`; every verb and every GET route are listed at `/schema` ([[tower-server]]), and each verb's reply
and its errors are in [[renderer-api-contract]].
`remember`/`recall` keep one value per page in the viewer's browser (where a walker stood): a framed page's
own storage throws at its opaque origin, so the framing tower keeps it, per shelf entry.
`tower.store.set`/`get` keep values under keys every page shares, the tower page included, in the same
storage: what one renderer marks (the files viewed in a diff), another reads in the same browser. The viewer's
appearance and colour scheme, `prefs` and `scheme`, are [[viewer-prefs]].

**Alternatives considered.**
- A semantic message set per verb: a second vocabulary to keep in step with the routes, for no gain.
- A WebSocket per client: Node has no WebSocket server built in; SSE plus POST needs no dependency.
- A connection per stream: breaks past five or six live screens.
- A board route a framed page fetches itself: at an opaque origin the route would need
  `Access-Control-Allow-Origin: *`, and with no auth any site open in the browser could read every prompt.
- Guards on which verbs a page gets: the environment is trusted (local, one operator), and a page's code
  could reach the routes anyway once it runs at the tower's origin.

**Consequences.** The tower *server* is no longer disposable: its routes are the contract, and only the tower
*page* is a disposable renderer. A page's remote scripts can type into PTYs. Both transports carry the API version
`v`, checked by `tower.js`, and a breaking change to the routes or the board moves its major ([[renderer-api-contract]]).
A framed page sits at an opaque origin, where modules load only with CORS: the tower serves its shared modules,
stylesheet and faces to any origin ([`ANY_ORIGIN`](ref:hub/src/tower/http-replies.ts#ANY_ORIGIN)).
