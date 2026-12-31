---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "The board stream says why it can't build the board",
  "summary": "When building the board throws, GET /board sends {v, error: {code, message}} in place of the board, config for a config the tower can't read or take and internal otherwise; tower.js hands it to onBoardError, every renderer shows it over its last board, and a watch on the config file brings the board back once it is fixed.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-10-07",
  "refs": [
    "hub/src/system.ts#takenConfig",
    "hub/src/system.ts#configLack",
    "hub/src/tower/publisher.ts#built",
    "hub/src/tower/answers.ts#errorOf",
    "hub/src/inside.ts#OutsideError",
    "hub/src/tower/http-replies.ts#problemPage",
    "hub/src/tower/http.ts#withConfig",
    "hub/src/shared/shelf-page.ts#BoardMsg",
    "hub/src/shared/shelf-page.ts#BoardError",
    "hub/src/shared/health.ts#boardErrorTitle",
    "hub/src/shared/health.ts#HostState",
    "hub/src/shared/api.ts#ERROR_CODES",
    "hub/src/shared/model.ts#ConfigError",
    "hub/src/system.ts#readConfig",
    "hub/src/system.ts#watchSystem",
    "hub/src/tower/tower.js",
    "hub/renderers/page/index.html",
    "hub/renderers/page/page.js",
    "hub/extensions/tower3d/renderer/src/feed.ts#onBoardError"
  ]
}
---
**Problem.** A board the tower can't build (a hand-edited config with a value it can't use, or JSON that doesn't
parse) must not leave every renderer empty with the reason only in `tower.log`, nor end the tower process.

**Why.** A renderer that can't get a board should say why, and every renderer should be able to, so the reason
belongs to the API, not to one page. The fix is the user's (a typo in the config): the message has to name it.

**How.**
- **The stream carries the failure.** [`built`](ref:hub/src/tower/publisher.ts#built) catches whatever
  building the board throws and sends `{v, error: {code, message}}`
  ([`BoardMsg`](ref:hub/src/shared/shelf-page.ts#BoardMsg)) on the same stream, deduplicated like boards
  ([`publish`](ref:hub/src/tower/publisher.ts#publish)); a framed page's `board` message carries it the same way.
  On `/board/changes` the board after a failure comes whole, since there is no board to take a change from.
- **Two codes.** [`ConfigError`](ref:hub/src/shared/model.ts#ConfigError) marks what the user must fix in the config:
  a file gone or unreadable, JSON that doesn't parse, and JSON holding no object ([`readConfig`](ref:hub/src/system.ts#readConfig) names the
  file), and a key with a value the tower can't use, thrown where that key is read. Every read goes through it, so a
  read with no caller to answer, such as the repos' refresh after a worktree verb, keeps the last read. It answers `config`; a file a link takes outside the folder it was asked of ([`OutsideError`](ref:hub/src/inside.ts#OutsideError)) answers `refused`; anything else answers `internal` and goes
  to the log with its stack ([`errorOf`](ref:hub/src/tower/answers.ts#errorOf)). The same mapping answers any request
  whose handler throws.
- **Two reads of the config.** The running tower reads through
  [`takenConfig`](ref:hub/src/system.ts#takenConfig): a config short of what every read stands on
  ([`configLack`](ref:hub/src/system.ts#configLack): `argv`, `projects`, each project's `hub` and `repos`), or one
  still spelling `probes`, refused since 2.0 with the line to write ([[probes]]), is a `ConfigError`, so the board says it and no later read meets the hole. What must reach a config the tower can't take
  uses the plain [`readConfig`](ref:hub/src/system.ts#readConfig): `tower down`, `tower config check`, `tower doctor`,
  the config verbs that repair it, and the port the tower binds at start, so a JSON object short of those keys still
  brings the tower up to say so. A file that names no port at all (gone, unreadable, not JSON, no object) stops
  `tower up`, `tower down` and every verb that reads it, each saying why in a line: guessing would start a second tower. A new reader
  takes `takenConfig` unless it is one of those.
- **A listener costs only itself.** A board goes to its listeners on the publish timer, with no caller to answer, and
  the config can go bad after the board was built, so each is run under `logged`: a failure is said in the log, and
  the next board reaches every listener again. Work with no caller that needs cards reads them from the board rather
  than building its own from the config: the wake engine, run after each message written, reads the board each write
  publishes ([[messaging-wakes]]), so a config the tower can't take leaves it nothing to do and the board says why.
- **Renderers.** `tower.onBoardError(fn)` is called with an `Error` holding `code`, at once if the tower's latest word
  was a failure; the next board through `subscribe` means it recovered. Renderers show it over the last board they
  drew, headed by [`boardErrorTitle`](ref:hub/src/shared/health.ts#boardErrorTitle) (Tower 3D, before its first board,
  on its loading screen, [[tower3d-start]]); the tower page relays it to a framed page.
- **A lost tower is a board error too.** When `/board` drops, `tower.js` tells `onBoardError` an error of code
  `disconnected` ([`BoardError`](ref:hub/src/shared/shelf-page.ts#BoardError): told by the client, never sent by the
  tower) and reopens the stream itself when the browser gives up on it, or when it hears nothing for a minute: every
  event stream beats while quiet ([`eventStream`](ref:hub/src/tower/encoding.ts#eventStream)), so a silent one died
  without the browser knowing. While it lasts, the page, the phone and Tower 3D show it through one
  [`boardErrorHtml`](ref:hub/src/shared/health.ts#boardErrorHtml), saying since when the board stands; the page and
  the phone dim the board, the page reads the host as `unknown`
  ([`HostState`](ref:hub/src/shared/health.ts#HostState)), and each stops its times at the moment it was lost.
- **Recovery without a reload.** [`watchSystem`](ref:hub/src/system.ts#watchSystem) watches the config's directory
  for the config file (editors replace it on save, which a watch on the file itself would lose), so a fix publishes
  the board at once. A config the tower can't read keeps the system's last reads.

**Alternatives considered.**
- *An SSE `event: error`.* `EventSource` raises its own `error` on every dropped connection, on the same listener: a
  renderer couldn't tell the tower's word from a restart.
- *A fallback board (empty floors, `error` field).* A board that looks real while saying nothing; renderers would draw
  an empty tower.
- *Validating the whole config with a schema on every read.* A config the tower's readers don't foresee fails where
  it is first read, as `internal`, shown the same way. `tower config check` and `tower doctor` name each problem at
  its key path ([`configProblems`](ref:hub/src/config-check.ts#configProblems)), outside the board.
- *Retrying on a timer.* The config watch is the event the board waits for; nothing else can fix it.

**Impact.** The tower survives config JSON that doesn't parse. `/`, `/r/<name>/` and `/run/<project>/<n>` need the
config to find what they serve, so they answer the `config` error as an HTML page a browser tab reads
([`withConfig`](ref:hub/src/tower/http.ts#withConfig), [`problemPage`](ref:hub/src/tower/http-replies.ts#problemPage));
the API's routes answer JSON. The host, the terms daemon and `tower` read the config their own way.
