---
{
  "reviewed": "2026-12-31",
  "type": "library",
  "name": "Renderer shared modules",
  "summary": "The TypeScript modules of src/shared that hold what every renderer draws alike (cards, the Changes and Stats panels, a worker's brief, icons, terminal keys), reached by renderers through the library's names (/lib/), each source file served once at its own internal URL so a page holds one instance of every module.",
  "in": "tower-core",
  "refs": [
    "hub/src/shared/tab-regions.ts#tabRegions",
    "hub/src/shared/contribution-regions.ts#contributionRegions",
    "hub/src/shared/subject-menus.ts#subjectMenus",
    "hub/src/tower/served.ts#LIBRARY",
    "hub/src/tower/served.ts#importMap",
    "hub/src/tower/served.ts#sourceModule",
    "hub/src/tower/served.ts#vendorModule",
    "hub/src/tower/served.ts#sourceUrl",
    "hub/src/shared/media.ts#mediaTypeOf",
    "hub/src/shared/repos.ts#checkoutDirs",
    "hub/src/shared/waits.ts",
    "hub/src/shared/panels.ts",
    "hub/src/shared/brief.ts",
    "hub/src/shared/highlight.ts",
    "hub/extensions/drafts/client/drafts.ts",
    "hub/src/shared/items.ts",
    "hub/extensions/reviews/client/reviews.ts",
    "hub/src/shared/icons.ts",
    "hub/src/shared/status-words.ts#bubbleOf",
    "hub/src/shared/crews.ts#hireRefusal",
    "hub/src/shared/checkouts.ts#sendTargets",
    "hub/src/shared/changes-panel.ts#markedChangesHtml",
    "hub/extensions/reviews/client/panel.ts#reviewsHtml",
    "hub/extensions/drafts/client/drafts.ts#readDraft",
    "hub/extensions/reviews/client/reviews.ts#parseThread",
    "hub/src/shared/icons.ts#ICON",
    "hub/src/shared/settings.ts",
    "hub/src/shared/tips.ts",
    "hub/src/shared/capabilities.ts#CAPABILITIES",
    "hub/src/shared/capabilities.ts#parsePattern",
    "hub/src/shared/capabilities.ts#tipAt",
    "hub/src/shared/verb-words.ts#VERB_WORDS",
    "hub/src/shared/palette.ts#paletteEntries",
    "hub/src/shared/palette.ts#rankPalette",
    "hub/src/shared/markdown.ts#markdownHtml",
    "hub/src/shared/markdown.ts#documentHtml",
    "hub/src/shared/termkeys.ts#terminalKeymap",
    "hub/src/shared/keymap.ts#COMMANDS",
    "hub/src/shared/terminal.ts",
    "hub/src/shared/terminal.ts#copyToClipboard",
    "hub/src/shared/prefs.ts",
    "hub/extensions/policies/client/policies.ts",
    "hub/src/shared/loop.ts#loop",
    "hub/src/shared/reads.ts#heldHandlers",
    "hub/src/shared/changes-reads.ts#changesHandlers",
    "hub/extensions/reviews/client/panel.ts#heldThread",
    "hub/src/shared/attend.ts#attendNext",
    "hub/src/shared/viewer.ts#readViewer",
    "hub/src/shared/spawn.ts#wireSpawn",
    "hub/src/shared/spawn.ts#spawnIn",
    "hub/src/shared/spawn.ts#SpawnDrafts",
    "hub/src/shared/spawn.ts#SpawnIo",
    "hub/src/shared/palette.ts#PaletteContext",
    "hub/src/shared/term-view.ts#termHandlers",
    "hub/src/shared/term-view.ts#mountTermView",
    "hub/src/shared/term-view.ts#mountTermViewUnfocused",
    "hub/src/shared/term-view.ts#fileMentions",
    "hub/src/machine.ts#writeUpload",
    "hub/src/shared/viewer.ts#seenOf",
    "hub/src/shared/adds.ts#rankedActions",
    "hub/src/shared/fill.ts#fill",
    "hub/src/shared/morph.ts#morph",
    "hub/src/shared/history.ts#placeIn",
    "hub/src/shared/history.ts#pushOnLinks",
    "hub/src/shared/history.ts#backFrom",
    "hub/test/history.test.ts"
  ]
}
---
The library ([[library]]) is what code outside the core builds on: each `/lib/<module>.js` names what it re-exports
from these modules, and only its names are contract. Until 2.0 the tower also served these modules themselves at
the root (`/cards.js` and 27 siblings) and lent them to extensions' server code as `tower:<name>.js`; 2.0 serves
neither, and `docs/migrating-to-2.md` names the library module that replaces each.

Every source file below `src/` a page reaches, a library module, a core view or a bundled client, is served once at
a URL of its own ([`sourceUrl`](ref:hub/src/tower/served.ts#sourceUrl): `/lib/<file>.js`, `/shared/<file>.js`,
`/src/<path>.js`, a core view at `/x/tower/<file>.js`), transpiled alone with each import rewritten to the URL of
what it names ([`sourceModule`](ref:hub/src/tower/served.ts#sourceModule)); each npm package one imports is bundled
once at `/vendor/<package>.js` ([`vendorModule`](ref:hub/src/tower/served.ts#vendorModule)). One URL is one module
record, so `pressing`'s in-flight set, the panel kit's painted cache and the toasts' stack are one on a page, whatever
imports them. Each is built on request and cached until a file it was built from changes, with CORS open so a shelf
page framed at an opaque origin can import it; a renderer page's import map names each at its text's hash
([`importMap`](ref:hub/src/tower/served.ts#importMap)). The `/shared/` and `/src/` URLs are not contract. These
modules hold what a renderer would otherwise write twice, so a sibling renderer written from scratch reaches the same
behavior ([[renderer-is-disposable]]):

- Card words live in a module per concern (`status-words.ts`, `waits.ts`, `rings.ts`, `crews.ts`, `past.ts`,
  `tidy.ts`, `duty.ts`, `limits.ts`, `health.ts`, `shelf-words.ts`, `worktree-words.ts`, `checkouts.ts`, …).
  The core imports each module directly. The library names the exports renderers use for
  cards (status words and glyphs, the status counts' and the host lamp's words, what a live
  region says as waits begin), the plain-text gist and its HTML form (`gistLineHtml`, API 2.118), which draws a muted
  `Prompt:` prefix for a prompt shown outside a working turn, the spawn form and its request (an empty model or effort said as what the board's
  `runtimes.claude.defaults` observed, `opus 5.5 (default)`, or as the runtime's default, by its label, until one is
  seen), round-robin through waits, dismissals and the ring
  setting kept in `tower.store`, the sounds as scores, who a review's notes can be sent to, the hiring limits
  ([[hire]]), crews ([[crews]]) and the past by crew.
- `panels.ts`: the Changes, Stats and Extensions panels, as pure views (view model in, html out), the line-picking logic,
  one stylesheet and the data attributes each renderer wires ([[shared-panels]]), with code highlighted by
  `highlight.ts` (highlight.js, whose core and languages it registers are each served once under `/vendor/`). It gathers a module per concern (`changes-reads.ts`, `changes-lines.ts`,
  `changes-panel.ts`, `stats-panel.ts`, `extensions-panel.ts`, `file-acts.ts`, `panel-html.ts`, `panel-kit.ts`, `panels-css.ts`), whose
  names the library's `/lib/changes.js`, `/lib/stats.js`, `/lib/extensions-panel.js` and `/lib/view.js` re-export. No core module holds review threads:
  their format, their anchors and the Reviews panel are the reviews extension's client, `/x/reviews/reviews.js`,
  `/x/reviews/anchors.js` and `/x/reviews/panel.js` ([[review-threads]]).
- `brief.ts`: a worker's brief by session, the current one in full and the earlier ones folded, each turn with
  Claude's steps between its prompt and its answer, as a pure view over the `/conversations/<id>` read, and the label of the session a showing came from ([[brief-turns]]).
- Drafts' editing moved into the bundled drafts extension's client, `/x/drafts/drafts.js`
  ([`drafts.ts`](ref:hub/extensions/drafts/client/drafts.ts), [[extensions]]); its old URL `/drafts.js` went at
  2.0. No core module needs it: the new-worker form and the palette reach drafts as any extension ([[extensions]],
  [[command-palette]]). Both still take its functions from a renderer until 3.0 (`SpawnIo.drafts`,
  `PaletteContext.draftsOf`), and none of the tower's gives them.
  The new-worker form runs in any shell a renderer gives it ([`spawnIn`](ref:hub/src/shared/spawn.ts#spawnIn): a
  root it draws in, `open`, `close`, and where the caret starts); `wireSpawn` is the modal dialog's shell, Esc and a
  press that begins and ends on its backdrop (`onBackdropPress`, the core of `closeOnBackdrop`) dispatching Cancel, and the
  phone's is a `<tower-drawer>` sheet, so its fields, extension fields, defaults and validation are one model. It is
  the composer the chat uses, Start in its foot, over a row of chips (Floor, Where, Model, Callsign, each extension's
  spawn field), each opening its fields in a `<tower-popover presentation="auto">`, a sheet on a small touch screen; a
  field that refuses what was typed, or a floor not yet picked, opens its chip at Start, focused, and the chip says
  why in a word. `start-again` (⌥⌘↩) starts a worker and keeps the form on the same choices, its prompt emptied. It
  opens on a floor or on none yet, Start opening the Floor chip until a `floor` event picks one; that event, at any time, draws the
  form again on the new floor with every text typed kept (the prompt, the callsign, a cut's name and branch) and
  each choice the new floor still offers (runtime, model, effort, an extension's field), where it starts back at the
  new floor's default. A renderer's way of picking the floor is its own: the floor picker of
  `/lib/view.js` ([`floorSheet`](ref:hub/src/shared/floor-picker.ts#floorSheet), `floorPickHtml`, `floorRows`), a
  row naming the floor and a `<tower-drawer>` over the item list's search, is the phone's.
  Given `io.upload` (API 1.169), a file dropped anywhere on the dialog, or pasted on its prompt without plain text, is
  uploaded as a terminal's is (below) and its path typed at the prompt's caret, so a screenshot dragged in reaches
  Claude as its file; a drop that misses the prompt never opens the file in place of the page. Its Attach button picks
  files (on a phone, a photo, the camera or Files) to the same end: `attachHtml` and
  [`wireAttach`](ref:hub/src/shared/uploads.ts#wireAttach) of `/lib/view.js` (API 2.79) say the upload's progress and a refusal (one over the bound) beside the button. Its file input's `cancel`, the picker closed with nothing picked, bubbles to the dialog, and `wireSpawn` takes only the dialog's own as Esc.
  Given `io.region`, the renderer's view host's, the prompt mounts the extensions' tools beside its Attach
  (`composer.tools`) on an `open` draft named for that opening of the form, which a start that keeps the form open
  renews and its closing ends ([[composer-tools]]).
- `items.ts`: any collection's items as rows and trays (title, tag, keeper, age), whole or bounded to the newest, how an item is read by its type,
  and what to ask before deleting one ([[collection-trays]]); a collection's tray as a view (`mountKeptTray`, the shape of
  `tower/tray` and `drafts/tray`, [[ui-model]]).
- The reviews extension's `reviews.ts`, served at `/x/reviews/reviews.js` only: the thread format, its parse and
  append, anchors and their state against a diff (`anchorStates`, by `<n>|<i>`, which the extension's
  `anchors/<project>` read answers), the text that sends notes ([[review-round]], [[review-threads]]), the landing rule
  (`landingProblems`, [[landing-rule]]), and `reviewerOf`, a reviewer read at `x.reviews.of`. `worker-details.ts` holds no reviewer reading: its `pairLineOf` and
  `whereLineOf` take the reviewed callsign from their caller.
- `icons.ts`: the inline SVG every renderer draws for the same things, and `withIcons`, which draws the text marks
  shared words carry as those icons ([[design-system]]).
- `settings.ts`: the settings sections, a body each and a popover's section around it (alerts, sound, which labelled regions' buttons are on screen, and the viewer's appearance drawn from descriptors and wired by
  `wirePrefs`) as pure views, its stylesheet and the data attributes a renderer wires, drawn by the settings dialog's
  core views and Tower 3D's popover ([[viewer-prefs]]).
- `layout-choices.ts`: the choices a viewer makes about a renderer's layout, read from the board, the renderer and the
  viewer's layer (`sectionRegions`, `screenGroups`, `sectionChoices`), and that layer written anew (`withShown`,
  `withFolded`, `withOnScreen`) ([[sidebar-regions]]).
- `prefs.ts`: the viewer's appearance record `tower.prefs` keeps, its defaults, and whether to move less (`reducedMotion`) ([[viewer-prefs]]).
- `terminal.ts`: a browser terminal's face and size from the record, and the size a watched one fits at, from cells
  measured in its face ([[viewer-prefs]]).
- `term-view.ts`: a terminal a viewer has open on a PTY, as a machine on `loop`
  ([`termHandlers`](ref:hub/src/shared/term-view.ts#termHandlers): opening, watching, owning, exited): the PTY has
  one size, held by the terminal the user acted on last: a key or a pointer pressed in it, a paste or files dropped on
  it, or text they give it with no key (a menu paste, dictation) takes it, and so does a terminal opened while no other terminal views the PTY; nothing else does, focus included. A press lands in
  one terminal, so two views of one PTY in a page never trade the size. A watching view sends the PTY only a wheel,
  a focus report (xterm's as its window gains or loses focus) and the user's text, so neither the pointer passing
  over it under Claude's any-event mouse mode nor xterm's own answers to Claude's terminal queries (each opening with
  an escape) take the size or reach Claude twice; a stream that reconnects
  keeps a watching view watching and an owning one holding only while nobody resized the PTY meanwhile. A resize
  from anyone else hands it back, a pane or font change fits the
  PTY only while this viewer holds it, and a PTY that exits while viewed (its stream's `x`) leaves the view
  read-only, as a past session opens: a view still mounted on it, a kept worker or a grid cell, sizes nothing. Nor does a view whose pane has no box, a tab
  hidden with `display: none`: it draws again when the box is back, and takes then the size it was owed. [`mountTermView`](ref:hub/src/shared/term-view.ts#mountTermView) runs it in
  xterm.js, whose constructors the renderer passes in; every terminal of the tower page and Tower 3D is one
  ([[machines]], [[tower3d-desk]]), a worker's through [`sessionIo`](ref:hub/src/shared/term-view.ts#sessionIo) and a
  shell's through [`shellIo`](ref:hub/src/shared/term-view.ts#shellIo). Its terminal takes focus as the first snapshot of a live
  PTY opens it, the view being where the viewer types; a later one (the stream reconnecting) leaves focus where the
  viewer has it, in the terminal or elsewhere on the page; a renderer showing one inside a view of its own (a dialog, a
  viewer with keys of its own) mounts it with [`mountTermViewUnfocused`](ref:hub/src/shared/term-view.ts#mountTermViewUnfocused),
  which takes focus only from a press in it or the renderer's `term()?.focus()`, so an Escape meant for the view never
  reaches Claude. A web address it writes (given xterm's web-links addon) or a hyperlink a program
  marks (OSC 8) opens in a new tab, http(s) only; given `io.files`, a file path a line writes
  ([`fileMentions`](ref:hub/src/shared/term-view.ts#fileMentions)) is read from the terminal's directory and opened
  with the `edit` verb, at its `:line`. What its program copies (OSC 52, which Claude Code writes on every copy beside
  its `pbcopy` on the tower's machine) reaches the clipboard of the viewer whose terminal has focus
  ([`copyToClipboard`](ref:hub/src/shared/terminal.ts#copyToClipboard)), so a copy reaches the device the user watches
  from; other views ignore it, a read (`?`) is never answered, and a snapshot can't replay one, a serialized screen
  holding none. The browser writes only in a secure context (https or localhost), and WebKit only within about 5 s of
  a key or a press in the page; a refused write is said through `io.error`. Given `io.upload`, a file dropped or pasted on it (a paste carrying plain text stays the text's), up to 20 MB
  ([`UPLOAD_LIMIT`](ref:hub/src/shared/uploads.ts#UPLOAD_LIMIT)), is copied by the `upload` verb (API 1.137) to the user's own folder (mode 0700) in the temp folder, named by its hash, and its path pasted, as a
  native terminal pastes a dropped file's path: Claude takes a pasted image's path as the image. Its width rule is Claude Code's (`Bun.stringWidth`): given xterm's
  unicode-graphemes addon (`/addon-unicode-graphemes.js`, API 1.127), an emoji takes two cells and a grapheme cluster
  (a variation selector, a ZWJ sequence, a skin tone) is one character. Under xterm's default Unicode 6 widths most
  emoji take one cell, and Claude's differential redraws after an emoji land a column off. The bridge's headless
  screens follow the same rule ([[log-reductions]]), so a snapshot draws as the live stream does.
- `tips.ts`: the one tooltip every renderer shows for any `data-tip`, the placement it shares with popovers, and their closing on a press inside a frame (`closePopoversOnFramePress`), which light dismiss never sees, and an Escape pressed in a frame of the page's origin passed on from the frame's element (`passEscapeOut`), so a dialog holding the frame hears it
  ([[viewer-prefs]]). A native modal `<dialog>` closes on no key passed on, so it is asked to close a turn later, unless the browser asked it already: WebKit does on a key pressed in a frame, Chrome doesn't.
- `capabilities.ts`: what the tower lets a user do, as data: [`CAPABILITIES`](ref:hub/src/shared/capabilities.ts#CAPABILITIES),
  one line each, some naming a keymap command (typed by `CommandId`) or a floor verb that tries it, and patterns,
  stories of what users found doing with the tower, kept as markdown in the checkout's `docs/patterns/`, parsed by
  [`parsePattern`](ref:hub/src/shared/capabilities.ts#parsePattern) and read at `GET /patterns`. Both are laid out as
  tips, the one showing picked from the clock and a seed by [`tipAt`](ref:hub/src/shared/capabilities.ts#tipAt), so a
  renderer's own redraws move it on with no timer of its own; the tower page shows one in its shells strip.
- `verb-words.ts`: the human facet of every verb the board offers ([`VERB_WORDS`](ref:hub/src/shared/verb-words.ts#VERB_WORDS)),
  keyed `<subject>/<verb>` (`card/send-home`, `worktree/recut`): the label a button says, a hint of what it does and
  when, whether it asks first, the API verb whose description and schema in `VERBS` are its agent facet, and the
  keymap command that does the same (`send-home` for both Send home and Let go); typed over every subject's verbs, so the table is complete ([[board-verbs]]).
- `palette.ts`: the command palette as data ([`paletteEntries`](ref:hub/src/shared/palette.ts#paletteEntries)): what a
  viewer can go to, do and learn from where they stand, each entry's `does` a tagged message the renderer runs through
  its own handlers, and [`rankPalette`](ref:hub/src/shared/palette.ts#rankPalette), which groups them for what was
  typed by one table of weights ([[command-palette]]).
- `markdown.ts`: markdown as html, the only way a renderer draws it ([[markdown-safe]]).
- `tab-regions.ts`: [`tabRegions`](ref:hub/src/shared/tab-regions.ts#tabRegions) of `/lib/view.js` fills worker tabs,
  their shown documents and pinned actions. The renderer supplies its host, layout, closed showings, preferences
  subscription and menu runner. A mounted worker can follow a location through its pane scope.
- `contribution-regions.ts`: [`contributionRegions`](ref:hub/src/shared/contribution-regions.ts#contributionRegions)
  of `/lib/view.js` gives a view host its contributions fill and the menu groups for each place. One frame
  prepares, measures and fits all its rows, including the page's navigation. `fit.ts` measures their room and gaps.
- `subject-menus.ts`: [`subjectMenus`](ref:hub/src/shared/subject-menus.ts#subjectMenus) of `/lib/palette.js` fills one
  subject menu from the current board and the renderer's open views, adding what the region tucked and its pin
  choices. The renderer lends the menu element and runners. A pinned line uses the same press as its menu entry.
- `elements.ts`: the html of the tower's elements (`/lib/elements.js`): a `<tower-combobox>`, the page's one subject
  menu and a subject's place to open it, as strings a core view writes, marked as the morph must leave them; the
  elements themselves are `/lib-ui/`'s ([[tower-elements]]).
- `morph.ts`: new html morphed into an element's children ([`morph`](ref:hub/src/shared/morph.ts#morph), `/lib/morph.js`),
  keeping each node the html still describes, so text typed, a caret, a selection and focus survive a redraw: matched
  by id, then by tag and position, a text box that lost focus given it back by its id. A node marked `data-owned` is
  left whole, or with `data-owned="children"` has only its attributes updated, and ids inside it take no part in
  matching, so a mounted view, a frame or a terminal inside drawn html keeps its own nodes; with
  `data-owned="attributes"` its children are morphed and it keeps the attributes the html doesn't name, as a UI SDK
  trigger's ARIA and anchor. Datastar's morph with
  parts of idiomorph (`THIRD_PARTY.md`); `npm run test:morph` runs its cases in headless Chrome, `test:morph-webkit`
  in WebKit. A panel draws with it through `morphPanel` beside `drawPanel` ([[shared-panels]]): the Stats of the tower
  page and of Tower 3D, the Policies panel, the floors' trays (`mountKeptTray`'s, `reviews/tray`, `policies/tray`), the tower page's chrome (the rail, the tally, the notes, the tip, the limits, the extensions popover, the shell dock, the palette), the settings popover of both, the reviews thread (`reviews/thread`, `reviews/checkout-thread`), Changes (`tower/changes`) and the tower page's Brief (`tower/brief`) do, and the panels still on `drawPanel` replace their element's html. What script writes on a drawn node is drawn or owned
  ([[drawn-or-owned]]).
- `press.ts`: a control that asks the tower something stays `aria-busy` while its request is in flight, found again
  by its identity in html drawn anew ([`pressing`](ref:hub/src/shared/press.ts#pressing), [[press-feedback]]).
- [`seenMarker`](ref:hub/src/shared/seen-marker.ts#seenMarker) serializes action marks in the page and Tower 3D,
  reading the viewer again before writing to include what other windows have marked.
- [`runAdded`](ref:hub/src/shared/run-command.ts#runAdded) confirms a destructive action, marks it seen and runs
  its verb or client command. [`viewDialog`](ref:hub/src/shared/view-dialog.ts#viewDialog) mounts the view a command
  opens over the page or Tower 3D, keeping the toasts inside it until it closes.
- [`sendHome`](ref:hub/src/shared/send-home.ts#sendHome) checks the board’s offer before and after confirmation,
  stops at the first failed call and offers Resume after sending a single worker home. The page, phone and Tower 3D
  each decide how to open the arriving session.
- `toasts.ts`: a few words about what just happened, stacked at the bottom of the page, each with at most one action
  (Resume after a kill, Undo after a delete), in a polite live region ([`toaster`](ref:hub/src/shared/toasts.ts#toaster)).
- `termkeys.ts`: the editing keys of a Mac text field in every browser terminal, the readline keys Claude's prompt and a shell both
  read; every xterm a renderer mounts takes [`terminalKeymap`](ref:hub/src/shared/termkeys.ts#terminalKeymap) as its
  key handler, each natural key a command of the keymap the config can rebind.
- `loop.ts`: a machine as data ([`loop`](ref:hub/src/shared/loop.ts#loop)): a handler per event type returns effects,
  the next state among them, and the renderer's executors run the rest (a fetch, a draw, `tower.store`); a timer is an
  effect carrying the event it fires, so a poll's life is in what the handlers return.
- `reads.ts`: reads a viewer holds ([`heldHandlers`](ref:hub/src/shared/reads.ts#heldHandlers)): the last read held
  until the next lands, a read overtaken landing on nothing, a failure shown only while nothing is held. The panels
  run them for review threads ([`heldThread`](ref:hub/extensions/reviews/client/panel.ts#heldThread), read once per version of the
  file the board names) and a worker's Changes ([`changesHandlers`](ref:hub/src/shared/changes-reads.ts#changesHandlers),
  [[changes-view]]), so every renderer reads both the same way.
- `history.ts`: a renderer's place in the tab's history (`/lib/history.js`): each entry's `history.state` holds what
  its screen kept of itself, whether the renderer added it, and the sheet open over it, so Back, the OS back gesture and
  a reload find the screen as the viewer left it ([`placeIn`](ref:hub/src/shared/history.ts#placeIn)). What is per tab
  and per device lives there rather than in `tower.store`. The entry is the state, so it is no machine: each step reads and
  writes the entry it stands on. The screen left is saved on every push, own Back and hidden page, and a press on a hash
  link is a push ([`pushOnLinks`](ref:hub/src/shared/history.ts#pushOnLinks)), since a link the browser follows changes
  the entry before anything can be saved on it. Back steps back on an entry the renderer added and goes home from the
  one it opened on ([`backFrom`](ref:hub/src/shared/history.ts#backFrom)). A push to the screen already shown adds no
  entry, as a hash set to the one shown doesn't. `keep` saves on the entry stood on now, for a part left unheard (a
  document frame's `kept`). The phone stands on it, keeping its hosted view's `kept()` on each entry by the view,
  subject and file it is of.
- `viewer.ts`: what a viewer keeps in `tower.store` that every renderer reads alike, one record (`Viewer`: dismissals,
  the ring, the brief rendered or raw, the diff layout, the file tree shown, unfolded crews, the Stats range, whether tips show and those dismissed) under the
  keys it has always had, read whole by [`readViewer`](ref:hub/src/shared/viewer.ts#readViewer) on every board and
  on each key `tower.store.on` tells of: one this page sets, a framed page's included, or another window's
  ([[viewer-prefs]]). A framed page can write
  any value there, so one not of its field's kind (the default's) reads as the default. Since 1.138 it holds `seen`,
  the actions the viewer has seen, `null` until first kept: [`seenOf`](ref:hub/src/shared/viewer.ts#seenOf) seeds it
  with everything offered, and `sawAll` adds to it ([[region-overflow]]).
- Ranking and fill ([[region-overflow]]): `adds.ts` holds the one id space of pins and hides (`actionId`,
  `lineId`), what a region holds of a subject's actions (`heldActions`),
  [`rankedActions`](ref:hub/src/shared/adds.ts#rankedActions), `rankedBadges` and `badgesOf`, `rankedLines`,
  `headRanked`, `offeredIds` and `isFresh`. `regions.ts` holds `overflowOf`. `fill.ts` holds
  [`fill`](ref:hub/src/shared/fill.ts#fill), how many of a region's ranked widths fit in its room, with hysteresis. All
  pure, so every renderer orders and fills a region alike.
- `attend.ts`: what a viewer is told about what asks for them
  ([[attention-list]]): a wait or an offer that begins
  said, notified and rung, a reminder while it waits, a dismissal kept and its notification closed; its steps run inside
  a renderer's own machine ([`attendHandlers`](ref:hub/src/shared/attend.ts#attendHandlers), run by [`attendNext`](ref:hub/src/shared/attend.ts#attendNext)). Each renderer runs
  it with its own executors of sound, notifications, its live region and the viewer's record, so they ring alike.
- `keymap.ts`: every command a renderer runs from the keyboard, as data ([`COMMANDS`](ref:hub/src/shared/keymap.ts#COMMANDS)),
  matched against `board.keys` (the config's `keys` over the defaults), with the words for chords, the `?` sheet and
  `aria-keyshortcuts` ([[keymap]]).

A module here holds no renderer's state: each renderer keeps its own and hands it in (a machine's state lives in the
renderer's `loop`). `changes-panel.ts` keeps only a cache
of highlighted files, by their diff's hash.

What of them is contract is what the library re-exports ([[renderer-api-contract]]): removing or renaming a library
name is an API major, held by `test/served.test.ts`; a name only these modules export may change in any release.
