# Views

A view is a module that draws one subject into an element a renderer gives it, the core's and an
extension's alike: the tower page mounts one in its main pane at a location, so a reload, a link and Back keep it.
[`examples/extensions/grid`](../../examples/extensions/grid/) is one to copy. The manifest declares each by name, served
as `<cap>/<name>`:

```json
"views": {
  "grid": {
    "module": "grid.js", "export": "mount",
    "on": ["floor", "board"], "shows": ["card"], "scales": ["pane"], "needs": ["region", "display"],
    "regions": ["card.cell"], "words": { "label": "Grid", "hint": "Workers side by side" }, "keys": ["Meta+Shift+G"]
  }
},
"regions": { "card.cell": { "subject": "card", "holds": ["views"], "scale": "cell", "arity": "one" } }
```

- `on`: the kinds it mounts on; a region offers it on those, and only at a `scale` in its `scales`. `item.*` is every
  collection's item and `collection.<id>` one collection alone: the drafts editor is on `item.drafts` and on
  `collection.drafts`, a new draft, and a collection's view draws a `+` for the view on it alone. `shows`: the kinds
  it is handed through `show` while mounted on one above them (a card, to the grid on its floor), never mounted on.
- `accepts`: for a subject bearing a type (a shown file, an item), the media types it draws.
- `needs`: the kit members it can't draw without. `options`: the JSON Schema of its options in a region's layout,
  which `tower config check` holds the config's layout to.
- `regions`: those it declares inside it, each in the manifest's `regions` by id. One id has one meaning: two
  extensions declaring it with other fields are both refused. A region it declares may carry its default `layout`:
  `order`, `hidden` and each view's `options`, as a renderer's layout writes them. Pins, the form and
  budgets are the user's, and a manifest naming them is refused. It is the bottom layer, under the renderer's own
  (`renderer.json`), the config's and the viewer's, each field taken from the highest layer that sets it and
  `hidden` from all of them less a view a higher layer orders: `declaredLayout(board, declared)` in
  `/lib/layout.js` lays the defaults of every started extension under a renderer's own, for `layoutOf`. So the explorer's
  `file.open` draws code with its own view, and a user's config line takes it back. An extension lays out only its own
  regions: the board carries no extension's layout of a region a renderer declares (`card.head`, `card.panes`), and `tower extensions check` and the board warn about it.
- `keys`: default chords that display the subject in focus with it. On a view that is a worker's tab (`on` holds
  `card`, `scales` holds `pane`), a chord that stays bound makes the tab a pane, with nothing else to declare:
  `panesOf(board)` in `/lib/keys.js` lists it, and the tower page keeps the tab fixed in the row, names its
  chord in the tab's tip, lists it on the `?` sheet and in the palette, and opens it the way ⌃⇧1 opens the terminal,
  from a terminal too: on the worker in focus, else the main pane's, focus landing on the tab. With no worker on screen
  the chord does nothing, unless focus is on another subject the view is on. A view on a card that already had a chord
  behaves this way with no edit of its own. A view's `kit.run(id, subject)` still displays that subject with it. A
  renderer that draws no views, such as Tower 3D, opens only the panes it knows by `name`, so the chord does nothing
  there.

**An extension's settings reach its client on the board**, with no server code: `settingsOf(board, 'grid')`
from `/lib/board.js` reads them as they stand, its schema's defaults filled in, and `floorSettingsOf(board, 'grid', floor)`
reads them on one floor. A view hears a change in its `update`. They are `settings` and `floorSettings` on each entry of
`board.extensions`, for any renderer or worker to read. Change one through the config verbs: `config/add` at
`extensions.<id>.settings.<key>` when the config doesn't hold it yet, `config/set` when it does. Settings never hold a
credential ([the config](../config.md)): an integration that needs one keeps it in the script or command its settings name.

Its module's export is `mount(host, ctx)`, returning (or resolving to) `{ update(board, subject), show?(subject),
visible?(on), tab?(), options?(options), close() }` (`Mount` in `/lib/view.js`); `options` takes its options as they
stand now, drawn in place, and a view without it is mounted afresh when they change. `ctx` is `{ tower, board, subject, kit, state, options, scale?, scope, args? }`:
`state` is `tower.store` under `view.<id>.<key>`, the view's own; `scale`, the scale of the region it is mounted in,
where it declares one (`pane` in the main pane and a worker's tabs, `cell` in a grid's cell); `scope` (since 2.18), a
name of this mount unique on the page (`v7`), which a view that can be mounted twice at once (a worker in the main
pane and in a grid cell) puts first in the place of every id it spells, `domId(scope + '/row', key)`; `args`, its
location's (a shelf entry's file); `kit` is what the renderer lends, `terminal(host, path)` (a terminal on `terminal/<id>` or
`shell/<id>` with the renderer's xterm, font, scheme and keymap, or on `job/<id>`, a job's screen, read only and at
the job's size), `href(to)` (the hash of the renderer's page
that displays `to`, a subject, or goes to `to`, a location, when a link takes the page there, for a link drawn in a
frame where nothing runs, which can only navigate: for a subject, the location it is displayed at, which a reload
reads again; optional: no view needs it, and in a renderer that doesn't lend it `tower/document` and
`tower/shelf` draw the links they would place, to another file, as refused, the rest of each view as before),
`showing(subject)` (told by a view that shows a subject below its own, such as a file its tree opened: in a tab the
location names, the location then names it in the pane's `shows`, so a reload, the history and a copied link land on
it; optional, called as `kit.showing?.(…)`), `location()` (where the renderer is now, the
`Location` its main view is at, read-only, for a view that marks what is open, such as a tray's row; the renderer
calls `update` again as it changes; optional as `href` is), `region(host, id, subject, options?)` (one of the
renderer's regions inside the view, filled the renderer's way: what extensions add to the subject, run by its
presses, such as `item.head`; or, for a region holding views, the views the layout picks mounted in it, a
tabs region's tabs among them, `options` by view id over the layout's; for a region of contributions,
`options` is `{ omit }`, the commands (`<cap>/<name>`) it leaves out; it answers `{ update(subject), show?(subject),
visible?(on), options?(options), close() }`, passing `show`, `visible` and new options on to the views it holds), `run(command, on?)` (a keymap
command, `spawn` the new-worker form on a floor or a draft, or `<cap>/<name>`), `spawn(on)` (the same form on the floor
`on` is or is of, or on a draft, for a view that keeps its place, as the grid's New worker… does: it resolves with the
id of the worker it started, which the renderer awaits as it arrives, so `display('card:<id>')` lands on it, or with
nothing once the form closed without one or the view closed first (the renderer then goes to the worker), or when
`on` is of no floor on the board; a form already open is brought back, answering nothing; where `run('spawn', on)`
goes to the worker, it stays; optional as `href` is), `now()` (the renderer's clock, in ms since the epoch, which a
view stamps what it reads with, so a renderer whose clock is pinned shows how long ago it read the same on every
load; optional as `href` is), `display(subject, { view? })`, `displays(subject, { view? })` (whether `display`
with the same arguments would show the subject in this renderer, for a view that offers a way somewhere only where
the renderer has it: `chat`'s composer offers a worker's terminal only where `displays` says it opens; API 2.67;
optional as `href` is),
`go(location)`, `bus` (below), `toast(text, action?)`, `notice(text, action?)` (a toast standing
until closed) and `confirm(text, verb)`. The renderer calls `update` on each
board, `show` with a subject below the one it is on (true when it took it), and `close` as its location leaves or its
subject leaves the board. A view draws only inside its host, which carries `data-view="<id>"`, with styles scoped
`:where([data-view="<id>"])` over `/design.css`'s tokens, brought in a `<style>` inside its host through `viewCss`, or
`viewLayer` for rules it writes whole and `componentsLayer` for the shared components it draws (`panelsCss`,
`itemsCss`, `markdownCss`): they put the view's rules over the renderer's own sheet when the renderer brings it
through `rendererLayer`, and the shared components under it, whatever their selectors weigh; a `<style>` with neither
outweighs both. A pane may run what it holds to its edges (a theme's `--main-pad: 0px`): a view's body that meets
them, the panel that fills it, draws its border `--fit-hair` wide and its corners `--fit-inner`, and whatever meets
the pane's top (a head, or the body when there is none) takes `--fit-outer` on its top corners. There they vanish,
square off and take the pane's radius; elsewhere they are today's 1px and `--radius-card`. They come with the view's
element: the view host gives every view it mounts the class `.tower-fit` (from `/design.css`), which declares them, so
a view only reads them. A renderer that mounts views without the view host gives their elements the class itself;
`viewCss` declares them too, and `PANE_FIT` (since 2.41) is the same declarations as a string. What sits inside the body (a
card, a field, a tile) keeps its own look. A view never imports another view; it keeps its state in `ctx.state`; it
wires its own presses; and it calls verbs only on a press inside it. A view whose module doesn't load, lacks its export,
throws or hasn't mounted in 10 s is one line where it would draw, and the page goes on. A view that keeps something in
the viewer's record (a dismissal) sets it with `tower.store.set`, and every renderer that keeps that record hears it
through `tower.store.on`.

**The core's views** are modules too, served at `/x/tower/<name>.js`: `tower/skyline` on the board,
`tower/archive` on a floor, `tower/collection` on a collection, `tower/tray` on one at `row` and
`tower/shelf` on a shelf entry, beside the drafts
extension's `drafts/editor` and the policies extension's `policies/policies` on a floor. Each is an entry of `viewsOf(board)` in `/lib/layout.js`, the core's first,
with its `module`, `export` and `needs`, and a renderer whose kit lends those hosts it as it hosts any extension's.


**Trays.** The tower page draws a floor's collections in `floor.trays`, a row of trays under its workers:
a region whose subject is the collection (its id names where it sits, on the floor), at `row` scale, drawn once for
each collection of an open floor. `tower/tray`, on `collection`, draws any collection: its count, unfolding to its
newest items and a way to all of them in `tower/collection`. An extension draws its own collection's tray with a view
on that one collection, `collection.<id>` at `row`, and it is picked over `tower/tray` there with no layout line: a
subject that bears no type is drawn by the layout's `order` first, then the view of the extension declaring its
collection when that view is on its exact kind (`collection.<id>` for a collection, `item.<id>` for an item), then the
first offered, the core's first. The same rule holds in the main pane: `display` of the drafts collection with no
view opens a new draft in `drafts/editor`, so what means the whole listing names `tower/collection`. The drafts, reviews and policies extensions ship `drafts/tray` (with a `+` for a new
draft), `reviews/tray` (the threads by checkout) and `policies/tray` (counts, opening Policies). A tray draws its
button, and its unfolded part in an element of class `tray-open`, which the page lays under every tray of the row;
one with nothing to show draws nothing. The page's `renderer.json` orders the row (`floor.trays`' `order`: the
rows drawn by a view it names first, in its order, the rest in the floor's collection order), and its own trays
(worktrees, stranded workers, the archive, Tidy) come after the collections'. `mountKeptTray` of `/lib/view.js` is
`tower/tray`'s shape, for an extension that draws its collection's tray as any collection's with its own icon,
titles and actions.

**Hosting views** (API 1.160). `viewHost` in `/lib/view.js` is what mounts views, the page's and a
sibling's alike:

```js
const host = viewHost({
  tower, board: () => latest, views: () => viewsOf(latest), layout: () => layoutNow, declared: () => myRegions,
  kit: ['region', 'toast'],                  // your renderer.json's kit: a view needing more isn't offered
  lent: { toast },                           // the kit members you have; one left out throws naming itself if called
  fills: { contributions: drawMyContributions }, // the regions you draw your way; `tabs` if you declare a tabs region
})
const hosted = host.mountView(view, el, subject, { scale: 'pane', options: {} }) // a view you picked
const region = host.region(el, 'lines.acts', subject, {})                        // the one the layout picks
```

The host follows nothing. On each board call `update(subject)`. A view starts seen: call `visible(false)` only when you
hide one and keep it mounted, `visible(true)` when you show it again; a renderer that closes what it hides never calls
it. Whoever mounts closes: `close()` ends the view, its terminals, its inner regions and what it published on the bus,
and leaves `el` yours to empty or remove. `.view-failed` and the flex chain a column view expects from its parent
(`.view-root`) are your stylesheet's too. Modules are imported by their whole address, so a host works in a classic
script framed at an opaque origin, in Chrome as in WebKit.

`ask(text, verb)` in `/lib/chrome.js` is the page's confirm dialog, for any renderer: lend it as `confirm: ask`. It makes
its own `<dialog>` and look from `/design.css`, works in a frame, and `asking()` says whether it waits, so your keys
stand back.

**The worker view.** `tower/card` on a card draws its head and declares `card.panes`, its tabs, which it
asks the kit for as a region. A tabs region's tabs are (view, subject) pairs: the views on the card (`tower/terminal`,
`tower/brief`, `tower/changes`, the reviews extension's `reviews/thread`, then any of yours on `card`, in the layout's
`order`), then one per thing the worker showed, by the view its type picks (below), or by another view
that takes its type when the location's tab names one (Open Text on a markdown file).
A tab mounts the first time it is opened and then stays mounted under the one shown, told `visible(false)`, so a
view that reads only while seen (Changes' poll) stops there. A view on `card` has a tab where its `tab` export
(named in its manifest, `"tab": "tab"`) answers, from the board alone, `{ text?, tip?, tone?, hint? }`: `text` the
tally beside its label, `hint` the tab's tip; `undefined` is no tab on that worker (Reviews where reviews is off). A
mounted view's `tab()` answers it from what it read, and it dispatches a bubbling `tab` event on its host when that
changes. `show(subject)` reaches a tab through the card: `display` of a conversation opens the Brief, of lines
(`linesSubject` in `/lib/board.js`, a viewer subject: a card's repo, path and line range) Changes at them, of a showing
its tab. The tower page fills a region in the elements of the host marked `data-holds` when it has them: `card.head`'s
badges, lines and actions each where `tower/card` places them, `card.panes`' tab strip (`tabs`) and its views
(`views`). The core's `tower/shown`, everything a worker showed in one list, is offered there too, and the page's own
layout hides it, since each showing is already a tab: naming it in `card.panes`' `order` in `renderers.page.layout`
shows it again. The phone draws its own `card.panes` as segments under a worker's header, Brief first, Shown among
them, one view mounted at a time and each segment an entry of its history. The page keeps the last four workers left drawn and hidden, told `visible(false)`, so one is as it was left when
gone back to.

**Picked lines.** Lines picked in a worker's Changes are a `lines` subject (`linesSubject` in `/lib/board.js`:
the card, the repo, the path, the range and the lines as they read, `quote`), which only the page that picked them
holds. Under them the Changes ask the kit for `lines.acts`, a region holding commands and one view at `row` scale: a
command `on: ["lines"]` runs on the lines, and a view `on: ["lines"]` is drawn there, as the reviews extension's
`reviews/composer` writes a note on them. A view there that is done with the lines (a note added, or cancelled)
dispatches a bubbling `done` event on its host, and the Changes let the pick go. Lines can be picked while the
worker's checkout is live and something is offered on lines, a view or a command; nothing else in the Changes knows
what acts on them. A viewer kind, `lines`, `file`, `said`, `section`, `subsection` (API 2.73), `passage` or `settings`, is one a view, a command or a region may be on; a fold on one is
refused, since the board never carries the subject to fold.

**The composer region.** At the foot of a worker's Brief, under its latest turn, the tower page asks the
kit for `card.composer`, a region holding one view on the card at `row` scale: what writes to the worker. A view
`on: ["card"]` with `scales: ["row"]` is drawn there at its natural height, up to the smaller of 320px and 40% of the
Brief, then scrolls inside; with none offered, or the layout hiding it (`layout["card.composer"].hidden`), the Brief
keeps no room for it. Whether the worker takes a prompt is the card's `prompt` verb (`callOf(card, 'prompt')`), and
the call is `submit/at-prompt`, which says why it refused ([The API](api.md#the-api)). A draft kept across reloads goes in
`tower.store`, by card. Tower 3D draws no `card.composer`. The bundled [`chat`](../../extensions/chat/) fills it on the page and the phone, and
is the one to read for writing your own: a text box that sends with the keymap's `submit` chord and says each
refusal's message under it, keeping the text.

**The dialog region.** Over the tower page, `board.dialog` holds one view on the board at `dialog` scale (API 2.31): a
modal for reading or acting in while the page goes on behind it, a worker's terminal still running under it. A view
declares it by its scale, as for any region, and lists `pane` beside it:

```json
"center": { "module": "center.js", "export": "mount", "on": ["board"], "scales": ["dialog", "pane"], "words": { "label": "Learning center", "hint": "…" } }
```

It opens the way a main-pane view does, by display with the view named: `kit.display('board', { view: 'guides/center' })`
from a command, the view's chord, its palette line or "Open <label>". The page opens the dialog on it, titled by the
view's `label`, and leaves the main pane and the location as they are, so a reload closes it. Its close button, Escape
and a press outside close it, and display of anything else does too; focus returns to where it was. While it is open
the page behind is inert and its shortcuts don't run. A view there reads `ctx.scale === 'dialog'` to leave out a
title and a close of its own. A renderer that draws no dialog, Tower 3D or one of your own, offers the view at `pane`
in its main region instead, which is why a dialog view lists `pane` too: one with `dialog` alone is offered nowhere
there. [`extensions/guides`](../../extensions/guides/) is one to copy.

**The sidebar's sections.** Between the limits and the floors, the tower page draws `board.sections`, a region of
arity `all` at `list` scale (API 2.32): every view on the board it offers, each a section of its own under a heading
with its label and tally, in the layout's `order`, less its `hidden`. `tower/waiting` (who waits on you and what asks,
the list N walks) is the first; a view of yours lands after it by declaring the scale:

```json
"queue": { "module": "queue.js", "export": "mount", "on": ["board"], "scales": ["list"], "needs": ["display"], "words": { "label": "Queue", "hint": "…" }, "tab": "tab" }
```

Its heading's tally is its `tab`, the same words a worker's tab reads: the module's export from the board alone, then
the mounted view's `tab()` when it has one, drawn again on its bubbling `tab` event. A `tab` that answers `undefined` leaves the
section undrawn for now (Waiting with nobody waiting), its view still mounted; a view with no `tab` export is always
drawn. Each view is mounted once and kept while offered; the page caps a section's height, so a view scrolls inside
its host. The viewer folds a section to its heading, which tells the view `visible(false)`, and turns one off in
Settings → Layout; both go to their layer of the layout (`folded`, `hidden`), and the config's
`renderers.page.layout["board.sections"].folded` folds one by default. `list` is no row: `board.strip` never offers a
`list` view, and a renderer with no `list` region offers it nowhere (`sectionViews(placing, region)` in
`/lib/layout.js` lists what a region of arity `all` draws, for a renderer of your own). A tower older than 2.32
refuses the scale, so declare `requires.tower: "2.32"`. An extension's own regions are `one` or `tabs`.

**The sidebar's entries.** Above the floors, the tower page draws `board.nav`, a region of arity `all` at `pane` scale
that `opens` in `board.main`: Floors first, the way home to the skyline, then an entry per view that asks for the row.
To get an entry, give a view on `board` at `pane` the key `"optsInto": ["board.nav"]` (and `requires.tower: "2.35"`).
The region is `optIn`: it offers only the views that name it in their `optsInto`, so the row isn't crowded by every
board view an extension declares; the palette still offers each one as "Open <label>". A press displays the view in
the main pane, and the entry is marked while the main pane shows it; the view's `tab` export, read on the board, is
the entry's tally. `tower/stats` and the Learning center are entries by default. The row draws its `views` budget in
place (4) after any pins, as many of those as fit on its one line, and the rest behind More…, which opens any of them
and pins any entry to the row; More… is marked while one behind it is open. The layout's `order`, `hidden`, `pinned` and `views`, in the config's or the
viewer's `renderers.page.layout["board.nav"]`, arrange it, and `overflow: "wrap"` draws every entry. A renderer of your
own lists the entries with `placedEntries(placing, region)`, and reads `opens` for where they go and `optIn` for a
region that offers only the views asking for it (`offeredIn` already applies it).

**The settings dialog.** `tower/settings` (API 2.47) is a core view in `board.dialog`, opened by the gear: one place
for every setting, a column of tabs (Appearance, Accessibility, Alerts, Layout, Extensions), each tab a region the
view declares, `settings.appearance`, `settings.access`, `settings.alerts`, `settings.layout` and
`settings.extensions`. Each is of arity `all` at `list` scale and `optIn`: a stack of the views that ask for it by name,
the core's sections and yours, each heading saying where what it sets is kept ("this browser" for the viewer's own,
"the tower, every screen" for the config). Such a region is on a `settings` subject, a viewer kind: one tab of the
dialog, keyed `settings:<tab>`, a child of the board (`settingsSubject(tab)` in `/lib/board.js`, its tab in
`value.tab`). It is a subject so that a view on it is offered nowhere else: a view on the board at `list` would also
be a section of the sidebar. A section of your own is a view on it that names its tab:

```json
"voice": { "module": "voice.js", "export": "mount", "on": ["settings"], "scales": ["list"], "optsInto": ["settings.alerts"], "words": { "label": "Voice", "hint": "…" } }
```

It draws its own heading; `/lib/settings.js`' `section(title, aside, body)` draws one as the core's do, under the
dialog's `.settings` look. Declare `requires.tower: "2.47"`. To open the dialog at a tab, display it with that tab in
its options: `kit.display('board', { view: 'tower/settings', options: { tab: 'appearance' } })`; displayed again while
open, it moves to that tab. The core's sections are `tower/settings-<name>` (`scheme`, `type`, `size`, `access`,
`notifications`, `sound`, `tips`, `sections`, `screen`, `brief`, `changes`), each writing what it sets where the
renderer already reads it: `tower.prefs`, the viewer's record in `tower.store`, and the viewer's layer of the
renderer's layout (`layoutKey(name)`, written anew by `withShown`, `withFolded` and `withOnScreen` of
`/lib/layout.js`). The Layout tab's sections are read from the renderer's `renderer.json`: one for each labelled region of arity `all`
that is neither `optIn` nor `opens` (`sectionRegions`), and the buttons of each labelled region (`screenGroups`). A
renderer offering the dialog declares the five regions in its `renderer.json`, as the tower page does; Tower 3D keeps
its own popover, drawn from `/lib/settings.js`.

**Your settings in the dialog.** A setting appears in the dialog only when your schema marks it: give the property
`"x-settings": "<tab>"` (`appearance`, `access`, `alerts`, `layout` or `extensions`), and it is drawn in that tab in a
section headed by your extension's title; a property without it never appears, so nothing a user shouldn't touch from a
screen is offered there.

```json
"settings": { "type": "object", "additionalProperties": false, "properties": {
  "every": { "type": "string", "pattern": "^[1-9]\\d*m$", "default": "10m", "x-settings": "alerts", "title": "Read every", "description": "How often it reads." },
  "ring": { "type": "string", "default": "once", "x-settings": "alerts", "title": "Ring", "oneOf": [
    { "const": "once", "title": "Once", "description": "A sound as a read first fails." },
    { "const": "off", "title": "Off", "description": "No sound: a failed read shows on its lamp only." } ] },
  "token_cmd": { "type": "string", "description": "The command that prints the token." } } }
```

`title` is the label (the key without one), `description` the line under it. A boolean, an `enum` or a `oneOf` of
`const`s draws as a `<tower-choice>`: a boolean as Off and On, an `enum` as its values with no tip, and a `oneOf` as
described choices, each member's `title` its label and its `description` its tip, saying what choosing it does (the
standard JSON Schema way to describe values, which the config's parse reads as it reads an `enum`; a `oneOf` of anything
but scalar `const`s, or beside an `enum`, refuses the extension; a string value refused names the values it takes). Prefer described choices: a value's name alone rarely says what it changes. A
string or a number draws as a field checked by its property in your whole settings schema (`$ref`s
included), as the config's parse checks it, before it is written; a refusal is said under it. An emptied field takes the key out of the config (`config/remove`),
back to the schema's default, unless the schema's `required` names it, which refuses empty text. The dialog writes the
system's value, `extensions.<id>.settings.<key>`, through `config/set` (or `config/add` while the config doesn't hold it); a floor that
sets the key of its own shows "set on <floor>" and the key path to change it in the config. `x-settings` on an object or
an array, or naming no tab, refuses the extension, said by `tower config check` at the key with the fix. Older towers
read past the keyword. A richer section is a view of your own asking for the tab (above); `/lib/settings.js` draws the
same rows with `settingsFormHtml(id, offered, values, floorSets(config, id))`, the marked properties being
`offeredSettings(schema).offered` (also on the board, as each extension's `offeredSettings`), `checkedSetting` checks a
field's text (awaited: it loads the schema parser on its first check) and says whether it sets the key or unsets it,
and `settingWrite(config, id, key, value)` or `settingUnset(config, id, key)` is the config verb to call. The config never holds a
credential ([the config](../config.md)): mark only what a user may set from a screen.

**The bus.** What a view draws that the board never carries, and that a user can still point at, is a
viewer subject: a prompt or an answer in the Brief (`said`), a section of a markdown document (`section`) and a
heading below its sections (`subsection`), lines picked in Changes. A view publishes one on `kit.bus`, `{ publish(subject, of), clear(key), at(key), under(of, kind?),
on(kind, fn) }`, under the key of the subject it is of: the renderer holds one bus per page, so four grid cells each
drawing a document hold four sets of sections, each under its own showing. The renderer resolves a key through it
after the board, so a command pressed in a region on the subject, a chord pressed with the focus there, and
`display(key)` all reach it; what a view published is cleared when it closes. `busOf()` in `/lib/layout.js` makes one for a
renderer of your own.

A mark says what is happening to a viewer subject now, as one capability sees it: `bus.mark(key, cap,
{ label })` puts it, `bus.mark(key, cap, undefined)` lifts it, and `bus.marks(key)` answers each capability's, `{
label, cap }`. Marks are held by key, apart from the subjects, so a view that draws its subject again (a document
opened anew) draws its marks too; `onMark(kind, fn)` tells `fn` the key as a mark on a key of that kind is put or
lifted, until the function it answers is called. Whoever puts a mark
lifts it: narrate marks the section it reads `Listening`, moves it as it reads on, and lifts it as it stops.
`tower/document` and `tower/shelf` draw a marked section marked, its row lit and labelled with its marks, its part of
the frame lit; other views draw no marks yet.

- `said`: `saidSubject` in `/lib/board.js`, keyed `said:<session>:<conversation>:<startedAt>:<side>`, of its
  conversation, carrying its words as `body` and the type `text/markdown`. `side` is `prompt`, `answer`, or
  `step.<n>`: Claude's words between tool calls, or a message it sent, the `n`th of the turn's steps. The Brief asks the kit for `said.acts`
  beside each copy button, where anything is offered on `said`, and takes `show(said)`, scrolling to it.
- `section`: `sectionSubject` in `/lib/board.js`, keyed `section:<of key>#<n>`, of the showing or item the document is (`value.of`), carrying `heading`
  (section 0, which has none, carries `title`, the heading it opens with, when it opens with one; API 2.60),
  its markdown as `body` and the document's type. A document splits before each heading of the shallowest level that
  occurs more than once (a document under one `#` title splits at its `##`s), the text before the first such heading
  section 0 (left out when it is blank), and each section is named once ("Notes", "Notes · 2"), section 0 by the title it
  opens with when it opens with a heading. `/lib/markdown.js`
  splits a document so: `sectionsOf(text)` its sections, `sectionsHtml(text, url)` each one's html to frame without
  scripts, and `sectionLabels(sections)` each one's name. Anything in that html besides what draws the section is
  unspecified and may change in any version: don't parse it.
- `subsection` (API 2.73): `subsectionSubject` in `/lib/board.js`, keyed `subsection:<of key>@<from>`, of the same
  showing or item (`value.of`), beside its sections and leaving them as they are: one for each top-level heading deeper
  than the level the document splits at, carrying `heading`, `depth`, `section` (the `n` of the section it is in),
  `from` and `to` (the source lines it runs over, from its heading to the last block before the next heading at its
  level or shallower, or its section's end), its markdown as `body` (holding the sub-sections under it) and the
  document's type. `subsectionsOf(text)` in `/lib/markdown.js` lists them; a document of one section has none.
- `passage` (API 1.170): `passageSubject(passage)` in `/lib/board.js`, keyed `passage:<of key>#<from>-<to>:<hash>`,
  text picked in a markdown document drawn by sections or a text file drawn as written (`tower/text`: plain text,
  source code, JSON), of the showing or item it is in (`value.of`). Its `Passage` carries `quote` (the words as the
  frame draws them, also its `body`, typed `text/plain`), and `from` and `to` (its source lines: in a markdown
  document those of the blocks it starts and ends in, in a text file exactly its own), and for a showing of a
  file `card` and `file`, the worker that showed it and the file's real path.
  The core's views read a pick's lines from what they drew; how is theirs, not part of the API. When a passage settles, `tower/document`,
  `tower/shelf`, `tower/text` and `tower/html` ask the kit for `passage.acts` and draw it in a `<tower-popover>` opened
  at the passage (`openAt`) without taking the focus: over its first line, where it starts, or under the passage where
  the frame has no room above, following it as the frame scrolls and set aside while it is out of sight. The tower page
  declares the region of arity `toolbar`: a button for each view and command on the passage, the view opening on a
  press (API 2.49); a renderer that declares it `one` gets its view drawn at once in the same popover. A view there
  that dispatches a bubbling `done` lets the pick go, and so do Escape, a click outside the popover and a click in
  the document. The bundled `quote` extension's
  `composer` asks the worker that showed the file about the passage, a code file's quoted in a fence.

`tower/document` draws each section in its frame and, over the frame in the page's own document, a ⋯ level with each
section's first block as the document scrolls or resizes: beside the column's text where its margin holds the ⋯, else
inside the text's edge, the block padded clear of it, on the side `docGutterSide` names. A section's ⋯ opens its
`section.acts` region, the toolbar arity's icons first and labels as tips (API 2.71), in a `<tower-popover>` beside the
⋯ on a fine pointer and a `<tower-drawer>` from the window's foot on a coarse one, where each icon is drawn with its
label beside it; the menu is headed by the section's heading from the source. So a command `on: ["section"]` is under
every section's ⋯ (narrate's Listen reads that section alone, its From here that section and the rest), a view `on:
["section"]` opens in the menu in the toolbar's place, a press closes the menu, and `show(section)` scrolls the frame to
it. Each sub-section's ⋯ stands level with its heading and opens its `subsection.acts` region the same way, its part of
the frame lit as one block while it is marked: a command offered on both lists both kinds, `on: ["section",
"subsection"]` (narrate's Listen reads the sub-section alone, its From here from that heading to the document's end).
A section or sub-section offered nothing has no ⋯. `tower/shelf` draws an `md` entry's file the same way, its sections of the
file, keyed `shelf:<project>/<n>/<file>`.
Above the frame, a toolbar holds Contents, Full width, the column's place in the frame (left, centre or right,
shown only while the document reads as a column) and Copy, which copies the whole markdown as written. A document with three contents entries or more has them: each
section as its menu is headed, then its headings one level below, the one being read marked; a column beside the frame
while the frame keeps 520 px, else a `<tower-popover>` from the Contents button. The viewer's choices are kept in
`tower.store` under `VIEWER_KEYS` (`/lib/viewer.js`): `docContentsSide` and `docGutterSide` (`left` or `right`, set in
Settings → Layout → Documents), `docColumn` (`left`, `center` or `right`), `docWidth` (`column` or `full`; under 560 px a document reads full and neither is offered) and `docContents` (shown or hidden). A
renderer mounting `tower/document` with the view host gets all of it, with `/lib-ui/toolbar.js`,
`/lib-ui/popover.js` and `/lib-ui/drawer.js` imported, and declares `section.acts` of arity `toolbar` holding commands
and views for it; a region declared otherwise is drawn in the menu as the renderer fills it. A frame where nothing runs hears
nothing: WebKit (Safari, Tower.app) calls no listener in a document that can't run scripts, even one the page added.
So the view writes where each link goes as it draws the document, by one rule: a `#fragment` stays in the frame,
landing on the element or heading (by its GitHub slug) it names; a web or mail link opens a tab of its own; a file of
a shelf entry opens in place by the shelf's location; a relative link in a file of a worker's checkout takes the page
to the hash `kit.href` gives the file it names (below); any other link loses its href, its title saying why: a
relative link in a showing or a kept item among them. The frame is sandboxed `allow-top-navigation-by-user-activation`
for the links to the page, and what in a document could hold one of its own (a nested frame, an object, an embed) is
emptied, and a `<base>` or meta refresh removed, before it is drawn. The ⋯ follow the frame's scroll position
from the page, each animation frame while the view is seen, and the frame's selection is read from the page too
(a shared machine says when it has stopped changing long enough to be a pick, since nothing is heard in the frame); the
passage picked is lit by a highlight (`::highlight(tower-passage)`, the frame's `::selection` the same color), not by an element written into the document. Keys pressed with the focus in a document frame reach
the page's keymap in Chrome only: in WebKit a click outside the frame gives the page its keys back.

**A worker in a view of yours.** Declare a region on `card` holding views at `cell` scale, one at a time,
as the grid declares `card.cell`, and ask the kit for it on a card: `kit.region(el, 'card.cell', card, { 'tower/card':
{ head } })`. The renderer mounts `tower/card` there at cell scale, its tabs a tabs region of their own (their open tab
the cell's, not the location's), and its head unless `head` is false; at `cell` it draws no close, which would leave
your view for the skyline. `update` the handle with the card on each board and `close` it as the cell goes. A tab's
chord acts on the worker whose cell holds the focus.

At `cell` the worker's head is compact, and with `head` false it is one row: the lamp, the callsign, the tabs. Your
view speaks to it through the rest of `tower/card`'s options:

- `acts`: `[{ id, label, tip?, icon? }]`, your own controls at the end of its head (`icon` a name of `ICON` in `/lib/view.js`,
  drawn in place of the label). A press dispatches a bubbling `act` event on the card's host, `detail.id` the act's.
- `pick`: `{ label, tip?, choices: [{ id, note? }] }`, the callsign as a menu of the workers whose card ids you list,
  each with its lamp and its `note` (else its status). A choice dispatches a bubbling `pick` event, `detail.id` the
  worker picked.
- `omit`: commands (`<cap>/<name>`) its head leaves out, such as one of yours that would add the worker where it is.

Listen for the events on the element you gave the region, and hand the handle new options with `options(next)` (the
same shape as `kit.region`'s): the card draws them in place, keeping its tab, scroll and terminal.

**Views by type.** A kept item and a thing a worker showed are drawn by the view that accepts their type
(`value.type`, the media type of the file's name, `mediaTypeOf` in `/lib/files.js`), each on `item.*`,
`shown` and `file`: `tower/document` markdown (in a frame where nothing runs: raw HTML kept, images
read beside the file, its sections taking commands beside it), `tower/html` a page framed at an origin of its own, `tower/image` `image/*`, `tower/video`
`video/*`, `tower/text` `text/*`, JSON and NDJSON as written (code is `text/plain`), and `tower/file`, which accepts
nothing, the fallback that leaves a file to Finder and the editor. `tower/link`, on `shown` alone, takes
`text/uri-list`, an address a worker showed: a url framed as it is, a link as a page whose one click opens it. An
address is text, its body: `tower/text` draws it as written (Open Text on a url), and an `order` taking `text/*` takes
addresses with the rest. Each
draws its body in its subject's frame: a kept item's under one head (the collection, the tag, the file, who kept it,
`item.head`'s region, a new tab, Delete and the close, with a way back to the view of the floor the collection's
extension declares, the policies extension's for a policy); a showing's or a checkout file's alone, filling its tab, whose head is the tab
strip's `shown.head` and the tab's own `shown.tab`. `pickView` decides among the views a region offers: the region's layout `order` among those
accepting the type; else the view of the extension that declares the item's collection, on that exact kind
(`drafts/editor` on `item.drafts`); else the core view whose `accepts` fits most specifically (`text/markdown` before
`text/*`); else the most specific of the rest; else a fallback. So a view of yours for a type no core view takes
(`application/wasm`, say; `text/*`, JSON and NDJSON are `tower/text`'s) draws it by being installed, and one for a
type the core draws takes it over through the layout: in the main pane for items, in the worker's tabs for showings,
the region's whole list since `order` also places its tabs:

```json
"renderers": { "page": { "layout": {
  "board.main": { "order": ["mydocs/markdown"] },
  "card.panes": { "order": ["tower/terminal", "tower/brief", "tower/changes", "reviews/thread", "mydocs/markdown"] }
} } }
```

A file in a worker's checkout is a viewer subject of its own, `file:<card>/<repo>/<path>`, made by
`fileSubject({ card, project, repo, path, file, text, type })` in `/lib/board.js`, a child of its card: `repo` named as a
review anchor names it (`repoName`), `file` its absolute path, optional (the Finder and editor buttons of a file left to them), `text` the read path its content is served at (an extension's read that serves
a file, above) and `type` its media type. A view of yours that finds a file hands it to a region on `file` it
declares, and the layout picks among the views on `file` the one that draws it. The core's views by type are on `file` too, so
it is drawn like a showing; a view of an extension's for a type (the files example's `files/code`) takes over where the
layout names it first. `fragment` is where to open it, a heading's slug or an element's id, which
`tower/document` scrolls to. A relative link in a markdown file of a checkout names another file of its repo:
`linkedFile(from, href)` in `/lib/board.js` resolves it (undefined when it climbs out of the repo), and `tower/document`
links it to the hash `kit.href` gives it. Display walks up to its card, whose tabs hand it to a view that `shows:
["file"]`, as the files example's explorer does to open it in its tree; the location names the file in its pane
(`shows`, the link's fragment its arg), so the link is an address a reload or another tab reads again.

What the pick passes over is offered as "Open <label>": on a markdown or html item or showing, `tower/text` is Open Text, its
source.

**Locations.** Where a renderer is, `{ view, subject?, pane?, args? }`, is written in its URL by one grammar,
`#v/<cap>/<name>[/<key>[/<arg>…]][;<cap>/<name>[/<key>[/<shows>[/<arg>…]]]]`, each key and arg one
`encodeURIComponent` segment: `#v/grid/grid/floor%3Alab`. The pane, `{ view, subject?, shows?, args? }`, is the tab
open; `shows` is the key of a subject below the tab's that it shows, a file in a Files tab, and `args`
where in it, a link's fragment. Reading a location, the renderer hands the tab `show(subject)` with that key and
`value` holding only `fragment` (`shownOf` in `/lib/layout.js`), so a view that shows a kind reads what it needs from the
key. `hashOf` and `locationOf(hash, board)` in `/lib/layout.js` write and read it, and `locationOf` also reads a
worker's short form, `#<id>`, `#<id>/<tab>` or `#<id>/shown:<target>`, which Tower.app and the tower page write.

**Display** is the one navigation: `kit.display(subject, { view?, options? })`, or `tower.ui('display', …)` from a framed page.
`displayed` in `/lib/layout.js` walks the subject's chain (`parentOf`) outward to the nearest level whose main view shows
it as a tab, else the first with a main view of its own, picked by the layout's `order`, then the owner of a
collection's view, then the core's views first (the worker view on a card, the archive on a floor), then
extensions' in order; with `view`, the deepest level that offers that view. A view given that is mounted and takes the
subject through `show` stays mounted; when it is on that subject's kind, the location follows it there with no remount
(the drafts editor's new draft, on its item once its first save is on the board). A worker the board doesn't carry is
held as read when a view hands the card whole (`kit.display(cardSubject)`, as the archive does), else looked up in
the floors' archives, and else awaited when the renderer started it. `openable` lists the views a region holding commands draws as "Open <label>"
beside what is on screen; the tower page draws them in a floor's section and its palette.

**Keys.** `views.<v>.keys` and `commands.<c>.keys` give default chords, global, acting on the subject in focus (the
innermost region holding the document's focus, else the main pane's): a view's displays it with that view, a command's
runs it on the nearest subject of a kind it is on. `board.keys` holds them by `<cap>/<name>`, beside the keymap's ids
(`addedCommandOf` in `/lib/keys.js` matches one). The config's `keys."<cap>/<name>"` replaces a default. A default that
would fire with a keymap chord, a chord a renderer keeps, one the config set for another extension, or another
extension's default is dropped (both, in the last case), each with a problem on its extension. From a framed page
with scripts only a view's chord runs: a command's is code, and any script can claim a key.

**Middleware and hooks.** `around` wraps verbs and hooks, by qualified name (`"tower/spawn": {}`,
`"chime/ring": { "after": ["audit"] }`), each one the core's, its own, or of a capability it `requires` or `wants`; its
code is `around[<name>](input, next, ctx)`, which calls `next` with the input to pass on or answers without calling
it. Every call runs through the chain around its verb, whoever makes it: outermost first, each declared `before`
(outside those capabilities' links) and `after` holding first, then a capability inside every capability that
depends on it, so the verb's owner is innermost, then by capability name. What a link passes on is parsed again by the
verb's schema, and what it answers is checked against the verb's reply; a link that throws, or passes on or answers
what the verb doesn't take, fails the call (`internal` or `invalid`, naming the link) and lists a problem on its
extension: a link may be a guard, so it is never passed over. Links in a cycle of `before` and `after` are left out,
each with a `cycle` problem. A link off on the input's floor is passed over. The core's verbs that do what other verbs
do (Tidy, `worktree/discard`) call those verbs through the same dispatch, for the same caller, so a link
on `tower/kill` sees Tidy's kills; Tidy skips and names an entry its verb refuses, a discard stops where it is refused.
What a worker's `tower show`, `open`, `keep` and `home` of itself log goes through `tower/fact`, so a link
there sees each showing, kept item and leave, and may redact, copy or hold it; `keep` creates its item first through
`tower/collection/create`, so a link that refuses the fact leaves the item kept and unannounced.
`GET /extensions` lists each `chains` (outermost first), `answers`, `composites` and `launchers`.

`hooks` are points an extension raises inside its own verbs, each a `payload` and an `answer` schema and a `failure`
(`refuses` or `reported`): `ctx.raise('<name>', payload)` answers each answerer's answer in fold order, each on its
own, as `{cap, ok: true, answer}` or `{cap, ok: false, code, message}`, and the raising verb does what its `failure`
says with a failed one. An extension answers a hook by listing it in `answers` (`"tower/discard.record": {}`) with a
function `answers[<name>](payload, ctx)`; one that throws or answers off the schema is a failed answer and a `hook`
problem. The core raises `tower/discard.record` (`{project, name, author, tips}` → `{note?, item?}`, `refuses`) in
`worktree/discard` before anything is removed: the answers are the floor's recovery record (each tip with its `branch`,
`base`, `head`, `dirty` and `unpushed`; the reviews extension's note and filed thread among them, `item` naming where
a record is kept), no answer at all refuses the discard as a failed one does, and the answers come back in
the reply's `x`, by capability. Once the worktrees are removed and the branches deleted, it raises
`tower/discard.done` (`{project, name, author, tips, kept}` → `{note?, item?}`, `reported` in the reply's `done`),
where the reviews extension files the thread. It
raises `tower/tidy.apply` (`{project, keys}` → `{done, skipped}`, `reported`) in `tidy`, after the core's own parts, to
each capability in the plan's `x` alone, with the keys of the floor's tidy entries it contributed
(`board.adds['floor:<project>'].tidy`) that the plan carries: an entry no longer listed refuses the whole Tidy, and
each answer, or why there is none, is the reply's `x.<cap>`. An entry is `{key, label, hint?, does?, kind?, checkout?}`: `does`
says what applying it does in a row's words, `kind` (`{one, many}`) what it is in Tidy's line (`1 landed thread`),
`checkout` the checkout it belongs to (a worktree's name, or `main`), which the core passes through unread
and the autotidy extension reads to apply an entry once that checkout's workers went home; the reviews extension's landed threads are such entries. The floor's `tidy` call carries every entry as `plan.x`,
so a renderer offering Tidy all lists what it applies by passing the entries, `addedTidyOf(board, floor)` from
`/lib/cards.js`, to `tidyLine`, `tidyRows` and `tidyAllAsk`: called without them, they word the core's rows alone. Each
hook's schemas are listed at `/schema`, under `hooks`, a core hook's with how its answers combine (`combine`: `gate`,
`merge`, `place` or `report`), whether a failed answer or none refuses the verb (`required`), what it means on a floor
nobody answers on (`absent`, words: a `label` and a `hint`), the reply field its answers are named in (`field`) and
the seconds each answer is waited for (`deadline`). Every hook has one: `tower/spawn.gate`'s is 10 s, every
other hook's, an extension's own included, 30 s. An answer still unsettled past it is a failed answer, as a throw is:
a `hook` problem on its answerer, `{ok: false, code: 'internal'}` among the answers, and what it answers later is
ignored.
On a floor where no running extension that takes part answers a core hook with `absent` words, the core puts them
there as a badge, `board.adds['floor:<project>'].badges` with `cap: 'tower'`: a floor where reviews is off
reads "Discards refused" and "Nothing filed". A hook the core answers itself (`core`, its words) is never flagged.

**The gate.** The core raises `tower/spawn.gate` on every spawn, resume and fork, once the launch
contributors merged and before the crew edge, the worktree cut and the host, with `{project, kind: 'spawn' | 'resume'
| 'fork', runtime, by?, hire, exempt, fields}` (`exempt`: what the contributors exempted it from; `fields`: its spawn
fields by capability). An answer is `{}` to pass, or `{code: 'limited' | 'refused', message}` to refuse. The core
answers first, with the floor's `hiring` limits on a hire nothing exempted, in today's words; then each answerer in
fold order. The first refusal refuses the verb with its code, its message followed by whose gate it was:
`the week is 95% spent (budget-gate's gate)`. A failed answer is never a refusal: an answerer that is down, throws,
answers off the schema or answers an `ApiError` gets a `hook` problem, and the worker starts. So does a link around
`tower/spawn.gate` that refuses or fails, and then no answerer is asked: while an extension holding such a link is down
or restarting, every spawn passes every extension's gate (the core's limits still hold). Each answer is waited for 10 s,
one answerer after another: an answerer that hasn't settled by then has failed, and the worker starts. A gate that counts workers reads
`ctx.cards()`:

```ts
export default (ctx) => ({
  answers: { 'tower/spawn.gate': () => ((ctx.board().today.budget?.percentUsed ?? 0) > 95 ? { code: 'refused', message: 'the week is 95% spent' } : {}) },
})
```

**Flows.** Where can an extension take part in a core verb? `tower flows` lists every core verb with the
stages open to extensions, and `tower flows <verb> [--floor <project>]` prints each of its stages in order, with who
takes part there now: `open`, answered by extensions (a hook in `answers`, or for `launch` a launch contributor),
`wrapped`, where the links of `around` run, at both edges of every verb, or `sealed`, the core's alone, each with
why. `/schema` serves them as `flows`, and `GET /extensions`' `chains`, `answers`
and `launchers` say who takes part. A stage marked `planned` is listed where it will be raised: nothing raises it yet,
so no extension can answer it.

**Slots, triggers and checks.** `slots.<name>: { "when": …, "scope"? }` fires `start`'s `slots.<name>({name,
at, project?}, ctx)` at each slot of its rule: `{ "cron": [...], "tz"? }`, crons in the subset the tower says in words,
or `{ "every": "5m" }`, a period aligned to the UTC clock (`30s`, `5m`, `2h`). The tower's 30 s loop fires a slot once,
the latest at or before now, while it is within 5 minutes; a `project`-scoped slot fires once per floor where the
capability is on. A floor's or the board's fold that declares `"adds": ["slots"]` gives slots of its own, `slots:
[{ key, when }]`, carried at `board.adds[<subject>].slots` and fired through `start`'s `slots['*']` with the slot's `key`
and the floor. Fired is kept in memory only: a slot missed while the tower was down stays missed, and one fired just
before a restart may fire again, so an extension that needs exactly once keeps its own facts. `triggers.board: {}`
makes `start` return `board(prev, next)`, pure and synchronous, which answers the calls a board change asks for,
`[{ verb, input }]`, made as the tower (`{t: 'tower', id: 'board', via: 'loop'}`) to what its `ctx.call` reaches. It is
first called on the second board after it starts, and both boards hold only the floors where it is on, a floor that
appears taken as already there, so a restart or a floor turned on replays nothing. Past 30 calls a minute it pauses for
5 minutes. A throw, or a call that fails, is a problem of the extension's. `checks.<name>: { "words", "run" | "read",
"fix"? }` are lines of `tower doctor`: a command run from the folder (env scrubbed, killed at 10 s; exit 0 passes), or
one of its own reads taking no params, which says "tower down" while the tower is. `ctx.run(argv, { cwd, timeoutMs?,
stdin?, env? })` runs a command the same way, killed at its timeout (60 s) and at halt. Its `stdin` arrives as a socket,
which `tower`'s own words don't read: pass their text as a flag. Work that must outlive a restart of
the tower or the extension (a clone, an install, a build) is a job: `ctx.jobs.start(argv, { cwd, env?, label })`
answers `{ id }` and `ctx.jobs.cancel(id)` stops it. The jobs daemon runs it in a PTY nobody types into, so
`env` must stop prompts (`GIT_TERMINAL_PROMPT=0`); `env` is never logged, while `argv` is kept in the jobs log every
renderer and worker reads, so a secret never goes in `argv`. The job is the capability's, even when a handler starts
it for someone else. Each job on `board.jobs` carries its `pid`, which is also its process group (2.10): while its `state` is
`running`, what it runs on the machine is that group, unless a process leaves it. Once the job is over (`ended`,
`cancelled`, `lost`) the system may give the number to another process, so read it only on a running job. What it led to is the extension's to decide: read the ended jobs it owns on `board.jobs` (a
`board` trigger reading only the next board), act through a verb of its own, and record what it did in a stream of
its own, so a restart that fires the trigger again changes nothing. `/lib/time.js` says a rule in words and
finds its next slot (`ruleWords`, `nextSlot`, `slotWords`); the board lists each extension's `slots`.

**The author's loop.** `tower extensions check <dir>` reads a folder as the tower would, resolves it against the
running tower's extensions, and starts it in a throwaway process whose ctx reaches nothing, to say whether `start`
returns what the manifest declares. `tower extensions freeze <dir>` writes its `contract.json`: its verbs, reads, facts,
stream codes, collections and client modules' exports (`client.<module>#<export>`) at its major. At load, a name listed there and gone from the manifest at the same major
is a `contract` warning (an error for a bundled extension), and an extension replacing a bundled capability must hold
every name of the bundled one's `contract.json` at the major it claims, or it is refused. At a new major it may leave a
client file out, and the tower page goes on without what that file drew: with no `quota.js` the probe line, with no
`drafts.js` drafts in the palette, a prompt kept from a closed new-worker form, and starting a worker on a draft.

A bundled extension's id is its capability's: no other extension takes it. A new bundled extension that does nothing
until its settings turn it on arrives at an API minor, and the release's notes name it: a user's extension of that id is
refused from then on, until it is renamed or sets `provides` to replace the bundled one on purpose. One that acts once
it ships arrives at a major.

`tower` reads the system whose config `TOWER_CONFIG` names, `~/.tower/config.json` unless set. To try an extension
away from your own system, a checkout of the tower starts a throwaway one with `npm run sandbox -- up`, which prints
where it is: add the extension to the config there, and run `tower` against it with `npm run -s sandbox -- run tower
extensions` (header of `scripts/sandbox.ts`).

**Launch** shapes the workers the tower starts. `spawn.fields` declares fields a spawn sets as `x.<cap>.<field>`
(`{ "role": { "schema": {"type": "string"}, "words": {"label": "Role"}, "options": { "from": "floor.x.roles.options" } } }`):
each value is parsed by its `schema` and logged in the new session's log as `tower.x.<cap>.<field>` before its PTY
starts, so a card fold reads it from `own.facts`. Every renderer's spawn form draws a field unless its `form` is
`false`, its choices (`{value, label, hint?}`) read from the path `options.from` names in the extension's own floor
part, which its floor fold's `x` declares as an array. A capability nobody provides, off on the floor, or a field it
doesn't declare is `invalid`. A worker sets one on its hire with `tower hire … x.<cap>.<field> <value>`, gathered as
the form's fields are; a command line's value is a string, so a field set there takes a string schema, and one that
doesn't refuses it as `invalid`.

`spawn.launch: true` means `start` returns `launch(request, ctx)`, called for every spawn, resume and fork on a floor
where the extension is on, in dependency order. `request` is `{kind: 'spawn' | 'resume' | 'fork', runtime, hire, by?,
project, cwd, model?, effort?, fields?, facts}`: `hire` whether a spawn is a worker's hire (`tower hire`, or a spawn
sent with `hire`), `by` the session of the worker that asked for it, a hire's hirer, the same two its
`tower/spawn.gate` weighs: the user's own spawn has `hire: false` and no `by`, and so does every resume and fork;
`fields` its own field values on a spawn, `facts` its facts over the worker's lineage (a fork carries copies of its
source's). `ctx` reads only: the floor's `settings`, `read`, and its
collections' `list` and `read`. It returns parts the session's runtime places: `systemPrompt` (after the tower's
brief), `prompt` (after the first prompt), `env` (in Claude's settings, without a parent session's markers: those settings are part of the session's argv, which
its log's header keeps for good, so contributed env is no place for secrets),
`defaults` (`model`, `effort`, used only when the spawn leaves one out), `fields` (values for its own spawn fields the
spawn left unset, since 1.167: each parsed by its field's schema and logged as a spawn's field is, `tower.x.<cap>.<field>`
before the session starts, so its folds, its gate answer and every later launch of the lineage read it as a fact; a
field the spawn set keeps the spawn's value, the contributor's left unread, and one the extension doesn't declare, or a
value off its schema, is a part the runtime can't place: on a spawn that set none of the extension's fields, that drops
every part the contributor gave, its `fields` with the rest, and the worker starts without them), `args.claude` (Claude's own flags, each `--flag` or `--flag=value`, placed before the
tower's), `exempt: ['hiring']` and `reportsTo` (a callsign); `prompt`, `defaults`, `fields`, `exempt` and `reportsTo`
count on a spawn only. A flag the tower passes (`--name`, `--settings`,
`--plugin-dir`, `--append-system-prompt`, `--model`, `--effort`, `--resume`, `--`) or the config's `argv`
command the session runs passes, an env key the config's `env` sets, and a flag, env key, `defaults` member or `reportsTo` two extensions both
give, refuses the launch, naming both. A contributor that throws, doesn't settle within 10 s, or returns what the runtime can't place refuses a spawn that
carries its fields, and otherwise is left out with a `launch` problem. `exempt` takes the worker out of its floor's hiring limits and
`reportsTo` puts it in that worker's crew: each is logged as a core fact (`tower.exempt`, `tower.reports-to`) before it
starts, shown on its card and by `tower whoami`, and listed at `GET /extensions`. `runtimes.claude.plugins` names a Claude plugin
folder in the extension, loaded into every session on floors where it is on: [An extension's Claude plugin](extensions.md#an-extensions-claude-plugin).
