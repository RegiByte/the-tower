---
{
  "reviewed": "2026-12-31",
  "type": "flow",
  "name": "Sitting at a desk in Tower 3D",
  "summary": "In Tower 3D you aim at a worker's desk and press E: the desk panel opens as a modal over the world, the session's real terminal opens on its terminal stream and claims the PTY size unless another terminal is open on the session, and every key you type reaches the host in order.",
  "in": "tower-core",
  "involves": ["operator", "tower3d", "tower-server", "host-daemon", "claude-code", "system-root"],
  "refs": [
    "hub/extensions/tower3d/renderer/src/acts.ts#offersOf",
    "hub/extensions/tower3d/renderer/src/desk.ts#makeSeat",
    "hub/extensions/tower3d/renderer/src/controls.ts#onKey",
    "hub/extensions/tower3d/renderer/src/panels.ts#RUN",
    "hub/extensions/tower3d/renderer/src/navigation.ts#goDesk",
    "hub/extensions/tower3d/renderer/src/panels.ts#focusDesk",
    "hub/extensions/tower3d/renderer/src/term.ts#lend",
    "hub/extensions/tower3d/renderer/src/views.ts#terminal",
    "hub/src/shared/term-view.ts#termHandlers",
    "hub/src/shared/term-view.ts#mountTermView",
    "hub/src/shared/termkeys.ts#terminalKeymap",
    "hub/src/tower/tower.js#keySender",
    "hub/src/tower/tower.js#keyWrites",
    "hub/src/tower/tower.js#relay",
    "hub/src/tower/http-streams.ts#muxWatch",
    "hub/src/tower/http-streams.ts#screenStream",
    "hub/src/tower/http-streams.ts#terminalStream",
    "hub/src/tower/http.ts#command",
    "hub/extensions/tower3d/renderer/src/hosting.ts#viewHosting",
    "hub/extensions/tower3d/renderer/src/hosting.ts#deskCard",
    "hub/extensions/tower3d/renderer/src/panels.ts#TAB_ENTER",
    "hub/extensions/tower3d/renderer/src/panels.ts#drawDeskFoot",
    "hub/extensions/tower3d/renderer/src/door.ts#deskTabOf",
    "hub/src/views/card.ts#mount",
    "hub/extensions/tower3d/renderer/src/panels.ts#mountDeskScreen",
    "hub/extensions/tower3d/renderer/src/panels.ts#replay",
    "hub/extensions/tower3d/renderer/src/input.ts#startInput",
    "hub/src/machine.ts#hostRequest",
    "hub/src/host/main.ts#handle",
    "hub/extensions/tower3d/renderer/src/views.ts#withDeskFolded",
    "hub/extensions/tower3d/renderer/src/views.ts#layoutNow",
    "hub/extensions/tower3d/renderer/renderer.json"
  ]
}
---
```mermaid
sequenceDiagram
  participant O as [[operator]]
  participant D as [[tower3d]]
  participant T as [[tower-server]]
  participant H as [[host-daemon]]
  participant R as [[system-root]]
  participant C as [[claude-code]]
  O->>D: walk, aim at a desk
  D->>D: offersOf(desk): sit on E (card can drive)
  O->>D: E
  D->>D: goDesk: travel to its floor, focusDesk: open the desk modal
  D->>T: mux/watch terminal/<id> (via /tower.js)
  T->>R: read sessions/<id>.jsonl
  T-->>D: snapshot {data, cols, rows, exited, terminals}
  D->>T: resize {id, cols, rows} (claim, when terminals is 0)
  T->>H: resize
  H->>R: r event
  H->>C: PTY resize
  loop typing
    O->>D: keys
    D->>T: keys {id, data}, one request at a time
    T->>H: write
    H->>R: i event
    H->>C: PTY write
    C->>H: output
    H->>R: o event
    R-->>T: tailed line
    T-->>D: {key, data: o} on /mux
  end
  O->>D: ✕ or a click on the world
  D->>T: mux/unwatch
```

- **Aim, then E.** What sits under the crosshair offers its verbs on every frame
  ([`offersOf`](ref:hub/extensions/tower3d/renderer/src/acts.ts#offersOf)); a desk's `use` is "sit" while its card is live
  ([[verb-prompts]]). E runs it through the act table ([`RUN`](ref:hub/extensions/tower3d/renderer/src/panels.ts#RUN)):
  [`goDesk`](ref:hub/extensions/tower3d/renderer/src/navigation.ts#goDesk) travels to the desk's floor if needed, and
  [`focusDesk`](ref:hub/extensions/tower3d/renderer/src/panels.ts#focusDesk) opens the desk panel by the app's `go`
  ([[tower3d-system]]), a modal over the dimmed world. While it is open the scene isn't drawn: the canvas keeps its last frame and updates go on. A video-wall
  tile opens the same panel where you stand. A worker gathered with its crew sits at a meeting table instead
  ([[whereabouts]]); aiming at it, or at its empty desk, opens the same panel.
- **The transport depends on where Tower 3D runs.** At `/r/tower3d/` `/tower.js` calls the routes and opens one
  `/mux` stream; framed from a shelf in the tower page, it posts to the page, which makes the same requests through
  its [`relay`](ref:hub/src/tower/tower.js#relay). The server parses each command by its schema
  ([`command`](ref:hub/src/tower/http.ts#command)) and relays it to the host over `control.sock`
  ([`hostRequest`](ref:hub/src/machine.ts#hostRequest)) ([[renderer-api]]).
- **Snapshot, then tail.** The screen stream sends the screen rebuilt from the log, then each `o`, `r` and `x` the
  host appends ([`screenStream`](ref:hub/src/tower/http-streams.ts#screenStream)). A session that is no longer running
  sends only its snapshot: the terminal opens read-only, claims nothing and sends no keys.
- **Claimed on open, when it is the only terminal.** One PTY, one size: the terminal the user acted on last owns it. The desk opens the
  `terminal/<id>` stream, whose snapshot says how many other terminals are open on the session
  ([`terminalStream`](ref:hub/src/tower/http-streams.ts#terminalStream); a monitor's `screen/<id>` stream is not one).
  With none, the worker's terminal, which Tower 3D lends the card's Terminal tab
  ([`terminal`](ref:hub/extensions/tower3d/renderer/src/views.ts#terminal), [`lend`](ref:hub/extensions/tower3d/renderer/src/term.ts#lend)), fits the terminal to the modal at the
  viewer's font (`tower.prefs`) and sends `resize` as soon as the snapshot arrives, so typing works at once. Beside
  another it reads "watching" at a font that fits, so opening never reflows the session under whoever is working.
  A key or a pointer press in the terminal, a paste or a drop on it, or text given it with no key claims, before
  what caused it reaches the PTY; the pointer passing over it, xterm's answers to Claude's queries and focus
  don't, and a reconnect keeps what the view held: the size again only if nobody resized the PTY meanwhile
  ([`takesOnOpen`](ref:hub/src/shared/term-view.ts#takesOnOpen)). A watching view sends a wheel and a focus report without claiming. A resize from another viewer hands the size back. A shell's stream says nothing of
  other terminals, so a shell claims on open. The rule is the shared machine every renderer's terminal runs
  ([`termHandlers`](ref:hub/src/shared/term-view.ts#termHandlers), in xterm by
  [`mountTermView`](ref:hub/src/shared/term-view.ts#mountTermView), [[renderer-shared-modules]], [[machines]]).
- **Keys in order.** [`keySender`](ref:hub/src/tower/tower.js#keySender) sends one `keys` request at a time, the next
  only after the last answered; the keys typed meanwhile go as [`keyWrites`](ref:hub/src/tower/tower.js#keyWrites) of
  them, a terminal's keys in a row joined into one write, so a page slow to hear answers types in fewer writes, not
  later. A key holding Enter, an escape or Ctrl+C is a write of its own: Claude reads text and Enter in one write as a paste,
  and the composer's fold reads Ctrl+C as emptying it only as a write by itself ([[submit-at-prompt]]). The Mac
  editing keys are sent as readline keys by [`terminalKeymap`](ref:hub/src/shared/termkeys.ts#terminalKeymap)
  ([[renderer-shared-modules]]) at the chords `board.keys` binds ([[keymap]]). The host logs `i` before writing to
  the PTY ([`handle`](ref:hub/src/host/main.ts#handle)).
- **The worker is the page's `tower/card`.** The desk mounts the core's worker view at pane scale in the modal
  ([`deskCard`](ref:hub/extensions/tower3d/renderer/src/hosting.ts#deskCard), [`mount`](ref:hub/src/views/card.ts#mount)), through
  one view host made with the library's fills ([`viewHosting`](ref:hub/extensions/tower3d/renderer/src/hosting.ts#viewHosting),
  [[ui-model]]): its head (callsign, status, context and cost, details, what extensions add in `card.head`, Resume, Let
  go, Send home, and "tower" when Tower 3D is framed, an act of its own) and its tab row, `card.panes`: Terminal,
  Brief, Changes, Reviews, each thing the worker showed, and any view an extension offers on a card, each drawn and
  run as the tower page draws it, the region's overflow, tucking and seen marks the shared code's ([[region-overflow]]).
  The head's layout is Tower 3D's own ([`layoutNow`](ref:hub/extensions/tower3d/renderer/src/views.ts#layoutNow): its
  `renderer.json`'s, the config's less a region whose entry fails its check, then the viewer's `layout.tower3d`).
  A config layout change reaches the desk when the board's `renderersAt` moves ([[renderers-in-config]],
  [`startAssets`](ref:hub/extensions/tower3d/renderer/src/loads.ts#startAssets)); the viewer's, on the next board.
  `card.desk`, the region the desk drew before, is an alias of `card.head` until 3.0: in each layer of the layout its
  entry is folded under that layer's `card.head` before the layers merge, so a config's or the viewer's `card.desk`
  still overrides Tower 3D's own `card.head` ([`withDeskFolded`](ref:hub/extensions/tower3d/renderer/src/views.ts#withDeskFolded)). A shell has no card: its
  own head and terminal stay.
- **The open tab is the app's.** The tab row asks the app which tab is open and tells it what you pick (the `deskPane`
  of [[tower3d-system]]): none named, the row opens the tab the viewer opens workers on (Settings, Layout, Workers open on, read by the
  shared row from `tower.store`), by default the terminal while the worker drives, else the Brief, and turns
  to the Brief when the terminal stops driving. A tab asked for from elsewhere (a pending tab on arriving, a keymap
  pane, a note's lines, a showing, a replay) names its pane in the app at once and the row opens it once the card has
  mounted ([`TAB_ENTER`](ref:hub/extensions/tower3d/renderer/src/panels.ts#TAB_ENTER)). A note's lines, which the thread hands
  Tower 3D to display (a `display` event, through the port), open in the desk's Changes
  ([`display`](ref:hub/extensions/tower3d/renderer/src/panels.ts#display)): at the open desk, or, from the reader, at the desk of
  the worker whose lines they are, gone to; a subject Tower 3D has no place for is said in a toast. The door names the
  tab as its stages always have ([`deskTabOf`](ref:hub/extensions/tower3d/renderer/src/door.ts#deskTabOf)).
- **Under the card.** A slim foot ([`drawDeskFoot`](ref:hub/extensions/tower3d/renderer/src/panels.ts#drawDeskFoot)) keeps
  what the worker does now and, while its Brief is open, its sessions: one picked replays its last screen in the
  Terminal tab, read-only and sepia, the card mounted again for it, with a stamp and the way back to live
  ([`replay`](ref:hub/extensions/tower3d/renderer/src/panels.ts#replay),
  [`mountDeskScreen`](ref:hub/extensions/tower3d/renderer/src/panels.ts#mountDeskScreen)), until live is chosen again or Esc
  ([[logbook]]). While a text box has focus, keys type into it and never move you.
- **Leaving.** Esc in the terminal belongs to Claude; ✕, a click on the dimmed world, or Esc outside the terminal
  ([`onKey`](ref:hub/extensions/tower3d/renderer/src/controls.ts#onKey)) closes the panel. Closing unwatches the stream, and the
  session keeps running.
