# Views

A view is a module that draws one subject into an element a renderer gives it, the core's and an extension's alike: the
tower page mounts one in its main pane at a location, so a reload, a link and Back keep it.
[`examples/extensions/grid`](../../examples/extensions/grid/) is one to copy (in the registry
[tower-commons](https://github.com/RegiByte/tower-commons) as well, and leaving the tower at the next major release:
[Moving the examples](../migrating-examples.md)). The manifest declares each by name, served
as `<cap>/<name>`; `/schema`'s `extension.views` and `extension.regions` describe every key:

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

What the schema leaves to say:

- `on`: `item.*` is every collection's item and `collection.<id>` one collection alone (the drafts editor is on
  `item.drafts` and on `collection.drafts`, a new draft); a collection's view draws a `+` for a view on it alone.
- `options`: `tower config check` holds the config's layout to its schema.
- `regions`: a view that asks the kit for a region names it in its own `regions`, a renderer's region included (a
  worker view of yours and `card.panes`), and the manifest's `regions` declares it: a view that doesn't is offered
  inside itself where it fits. One id has one meaning: two extensions declaring it with other fields are both refused.
  A declared region's default `layout` (`order`, `hidden`, each view's `options`) is the bottom layer, under the
  renderer's `renderer.json`, the config's and the viewer's (`layoutOf` and `declaredLayout` in `/lib/layout.js`).
  Pins, the form and budgets are the user's: a manifest naming them is refused. An extension lays out only its own
  regions: a layout of a region a renderer declares (`card.head`, `card.panes`) is left off the board, and `tower
  extensions check` and the board warn about it. In a region of one view that holds only views, what the element you
  hand `kit.region` already holds is your fallback when it holds an element or text past whitespace (since
  2.%NEXT:tower%): it is left as you drew it while no view is offered there, at any scale, set aside whole while one
  is, and drawn again when that view goes (its extension turned off). So a Markdown preview draws a code block's
  source in the block's region, and a diagram view offered there replaces it. An element holding nothing says "nothing
  here draws…" instead, or is hidden at `row` scale. Closing the region leaves the element its fallback, so empty an
  element that holds a placeholder before asking. While a view is mounted the fallback is out of the page: to change
  it, keep its nodes and change those, and never rewrite the element while the region holds it. The region picks
  again only when you `update` its handle: update it with each board, or it keeps what it first picked through an
  "Open with" pick or an extension turned off.
- `keys`: on a view that is a worker's tab (`on` holds `card`, `scales` holds `pane`), a bound chord makes the tab a
  pane (`panesOf` in `/lib/keys.js`), opened from a terminal too, on the worker in focus, else the main pane's. With
  no worker on screen it does nothing, unless focus is on another subject the view is on. A renderer that draws no
  views opens only the panes it knows by `name`.
- `tower extensions check` names the `requires.tower` each key you use needs.

**An extension's settings reach its client on the board**, with no server code: `settingsOf(board, cap)` and
`floorSettingsOf(board, cap, floor)` in `/lib/board.js` read them, the schema's defaults filled in, and a view hears a
change in its `update`. Change one through `config/add` at `extensions.<id>.settings.<key>` when the config doesn't hold
it yet, `config/set` when it does. Settings never hold a credential ([the config](../config.md)): an integration that
needs one keeps it in the script or command its settings name.

**The module.** Its export is a `Mount` (`/lib/view.js`): `mount(host, ctx)` returns or resolves to a `Mounted`
(`update` on each board, `close`, and optionally `show`, `visible`, `tab`, `options`, `kept`). A view without `options`
is mounted afresh when its options change. `ctx` is a `ViewCtx`, `kit` a `Kit`: their JSDoc says what each member is
for, and [renderers.md](renderers.md#your-own-renderer) lists the kit members a renderer lends. A view uses the
optional members (`href`, `showing`, `location`, `spawn`, `now`, `displays`, `menuArea`, `menuButton`, `close`) as `kit.x?.(…)`, so a
renderer without them still hosts it. `menuArea(place, key, html)` makes a row's markup the place its subject's menu
opens (a right-click, the context-menu key, a long press): the core's tray and collection views draw each kept item's
row through it (since 2.188). `menuButton(place, key, label)` is the ⋯ that opens the same menu on a press or the
keyboard: Messages' document dialog draws one in its bar (since 2.190). `close()` closes the region over the page that
holds the view, `board.dialog`, for a view that finishes what it was opened for: the titles extension's form closes as
it saves (since 2.193). Only a view that region holds is lent it. A view that can be
mounted twice at once (a worker in the main pane and in a grid cell) puts `ctx.scope` first in every id it spells,
`domId(scope + '/row', key)`.

The renderer calls `update` on each board, `show` with a subject below the one the view is on, and `close` as its
location leaves or its subject leaves the board. The rules a view keeps:

- It draws only inside its host, which carries `data-view="<id>"`, with styles scoped `:where([data-view="<id>"])` over
  `/design.css`'s tokens. `viewCss`, or `viewLayer` for rules it writes whole, puts its rules over the renderer's own
  sheet (brought through `rendererLayer`), and `componentsLayer` the shared components it draws under it; a `<style>`
  with neither outweighs both.
- A body that meets a pane's edges draws its border `--fit-hair` wide and its corners `--fit-inner`, and what meets the
  pane's top takes `--fit-outer`: the view host gives every view the class `.tower-fit` that declares them (`PANE_FIT`).
  A renderer that mounts views without the view host gives their elements the class itself.
- It never imports another view, keeps its state in `ctx.state`, wires its own presses and calls verbs only on a press
  inside it. What it keeps in the viewer's record (a ring setting) goes through `tower.store.set`; a dismissal is the user's mark, `marks/dismiss`, which the board's `dismissed` reads back on every device (since 2.194).

A view whose module doesn't load, lacks its export, throws or hasn't mounted in 10 s is one line where it would draw,
of class `view-failed`, whose look is the renderer's, and the page goes on. What it threw is reported to the page (`reportError`, since 2.88), so the console has its stack:
an error in a renderer's own fill, called by the view, is drawn under the view's name, and the stack says whose it is.

**The core's views** are modules too, served at `/x/tower/<name>.js`, each an entry of `viewsOf(board)` in
`/lib/layout.js` (the core's first) with its `module`, `export` and `needs`: a renderer whose kit lends those hosts it
as it hosts any extension's. A view is never offered in a region it declares itself (`regions`), so a worker's tabs
don't list the worker view (since 2.88).

**Trays.** A floor's collections are drawn in `floor.trays`, a region on the collection at `row` scale, once per
collection. `tower/tray` draws any collection; an extension draws its own collection's tray with a view on
`collection.<id>` at `row`, picked over `tower/tray` with no layout line (`pickView`, below). `mountKeptTray` of
`/lib/view.js` is `tower/tray`'s shape, for an extension's tray with its own icon, titles and actions. A tray draws its
button, and its unfolded part in an element of class `tray-open`; one with nothing to show draws nothing.

**Hosting views.** `viewHost` in `/lib/view.js` mounts views, the page's and a sibling renderer's alike; its JSDoc says
what the renderer owes it (each board to `update`, `visible`, `close`, the element and its look):

```js
const me = await tower.renderer()            // your renderer.json, and what the config says of it
const host = viewHost({
  tower, board: () => latest, views: () => viewsOf(latest), layout: () => layoutNow, declared: () => regionsOf(latest, me),
  kit: ['region', 'toast'],                  // your renderer.json's kit: a view needing more isn't offered
  lent: { toast },                           // the kit members you have; one left out throws naming itself if called
  fills: { contributions: drawMyContributions }, // the regions you draw your way; `tabs` if you declare a tabs region
})
const hosted = host.mountView(view, el, subject, { scale: 'pane', options: {} }) // a view you picked
const region = host.region(el, 'lines.acts', subject, {})                        // the one the layout picks
```

`regionsOf` of `/lib/layout.js` is your regions and those extensions declare for their own views. A view that asks for a
region not among them has nothing drawn there, and goes on.

A view mounted inside html your renderer writes again must not be written over. `host.slots(id)` (since 2.84) places a
region there, once per subject:

```js
const feet = host.slots('limits.foot')
morph(panel, board.limits.map((l) => limitsHtml(l) + feet.slotHtml(limitsSubject(l))).join('')) // on each draw
feet.place(panel, board.limits.map(limitsSubject))                                              // on each board
```

`slotHtml` is the region's place in your html, which `morph` of `/lib/morph.js` leaves whole, and nothing while the
region offers no view; `place` mounts each subject's region in its place, updates those already there and closes those
whose place is gone.

**Times.** A view draws how long ago something was as an empty `<span data-since="<ms>">`, for your renderer to fill:
`writeSince(root, now)` of `/lib/view.js` (since 2.89) does, after each draw of yours and every second. `now` is your clock,
so it can stand still while the board is stale:

```js
let staleAt
const tick = () => writeSince(document, staleAt ?? Date.now())
tower.onBoardError(() => void (staleAt ??= Date.now()))
tower.subscribe((board) => { staleAt = undefined; draw(board); tick() })
setInterval(tick, 1000)
```

A view may redraw between your ticks, and its times come back on the next.

Modules are imported by their whole address, so a host works in a classic script framed at an opaque origin.
`ask(text, verb)` in `/lib/chrome.js` is a confirm dialog for any renderer (lend it as `confirm: ask`), and `asking()`
says whether it waits, so your keys stand back.

**Where a view's element stands.** The element you hand to `mountView` is the view's to style: its CSS may set the
element's own `position` or `display`, and outweighs yours. So give each view an element of its own, and put what
places, sizes or hides it on a parent of yours. A view at `pane` scale wants that element to be a flex column of a set
height, in a parent that is positioned: `tower/terminal` fills the nearest positioned parent, and the whole page where
there is none. The place a worker view marks for its tabs' views (`data-holds="views"`) is positioned, so a tab's body
fills it, with the view's element in the body:

```css
.main { position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column; } /* the main pane */
.tab-body { position: absolute; inset: 0; display: flex; flex-direction: column; }           /* a tab's, in that place */
.tab-body[hidden] { display: none; }
.view { flex: 1; min-height: 0; display: flex; flex-direction: column; }                     /* the view's, in either */
```

**What the core's views ask of `run` and `display`.** A view gets no answer it can draw when your kit does nothing, so
its button looks dead. Answer each of these:

| Call | Made by | What it asks |
|---|---|---|
| `run('pane-terminal', card)` | the worker view's "Open terminal", while the worker waits on an answer and its tab shown isn't where it is answered | open the worker's terminal, the tab of `tower/terminal` |
| `run('spawn', on)` | the skyline, on a floor; the drafts editor, on a draft | open your new-worker form on `on.project`, filled from `on` (`spawnSource`) |
| `run('<cap>/<name>', on)` | any view | run an extension's action: `runActionOn(board, name, on, kit)` of `/lib/layout.js` (since 2.89) finds it, confirms a destructive one and runs it |
| `display('board')` | the worker view's ✕, with no `view` | show whatever your page shows with no worker open |
| `display(subject)` | any view | show the subject; one below a worker, hand to the worker view's `show` |
| `display(subject, { view })` | the Brief's composer, with `tower/terminal`; the worker view's "Open Brief", with `tower/brief`; Stats, a collection's, an item's and a shelf entry's own ways on; extensions' trays and commands | show it in that view, whatever the subject: for a worker, open that view's tab; on the board, that view in place of your page with no worker open |

`spawn` and `pane-terminal` are commands of the tower's keymap, the only two its views run.

**A tab's words.** `host.tabWords(view, subject)` of your `viewHost` (since 2.88) says what the
tab of a view not mounted yet says: its words, `undefined` for no tab there now, or `'waiting'` until its module has
arrived. `host.onArrival(fn)` tells when to ask again, as a module arrives or breaks importing, and answers with what stops it. One that breaks, or whose
`tab` throws, has a tab with nothing to say, so one broken view never holds the others back. Once mounted, the view says
its own: `tab()` of what `mountView` returned.

**The worker view.** `tower/card` on a card draws its head and declares `card.panes`, its tabs. A tabs region's tabs are
(view, subject) pairs: the views on the card in the layout's `order`, then one per thing the worker showed, by the view
its type picks, or another that takes its type when the location's tab names one (Open Text on a markdown file). A tab
mounts the first time it is opened and then stays mounted, told `visible(false)` while hidden, so a view that reads
only while seen stops there. A view on `card` has a tab where its `tab` export answers (`TabWords`, `Tab` in
`/lib/view.js`); a mounted view's `tab()` answers from what it read, and it dispatches a bubbling `tab` event on its
host when that changes. `show(subject)` reaches a tab through the card: `display` of a conversation opens the Brief, of
lines (`linesSubject`) Changes at them, of a showing its tab. The core's `tower/shown`, a list of what the
worker showed, is offered in `card.panes` on every worker, one that showed nothing included. The page's own layout hides
it, since each showing has its tab, and so does Atrium's, where the Brief says what was shown; naming it in
`card.panes`' `order` shows it again.

**Answering a wait.** While its worker waits on a permission, a question, a plan or the trust screen, the Brief holds
the form that answers it in its composer's place, with nothing for your renderer to write (since 2.90). The worker view
draws its ask bar, with "Open Brief" and "Open terminal", only while the tab shown is not one that answers: a view of
yours where the worker is answered says so with `sayAnswering(host, on)` of `/lib/view.js`, as it mounts, as its
`visible` is told, and false as it closes. To draw the form elsewhere, `answerIn(el, { tower, terminal })` of
`/lib/answer.js` runs it in an element of yours: `follow(card, wait)` it on every board, with the worker's entry of
`board.waiting`, and style it with `answerCss` and `markdownCss`. `answerKind(card, wait)` is `undefined` where only the
terminal answers.

**Picked lines.** Lines picked in a worker's Changes are a `lines` subject (`linesSubject` in `/lib/board.js`), held
only by the page that picked them. The Changes ask the kit for `lines.acts`, a region of commands and one view at `row`:
a command `on: ["lines"]` runs on them, and a view `on: ["lines"]` is drawn there (`reviews/composer`). A view done with
the lines dispatches a bubbling `done` event on its host, and the Changes let the pick go. Lines can be picked while
the worker's checkout is live and something is offered on them. The viewer kinds (`lines`, `file`, `said`, `section`,
`subsection`, `passage`, `message`, `composer`, `settings`) are ones a view, a command or a region may be on; a fold on one is refused, since
the board never carries the subject to fold. A command's `limits` take no fold either: the board carries them, with no
place for an extension's part.

**Under a command's limits.** A `limits` subject (`limitsSubject(entry)` in `/lib/board.js`, since 2.84) is one entry of
`board.limits`: a command's rate limits, when they were read and its extra usage, `command` absent in a single-command
system. The tower page draws `limits.foot` under each, at `row`, and Tower 3D at the end of its HUD's limits, the default
command's, at `chip`; both draw every view offered. A view there that says how long ago or how soon words it again from
`kit.now` on a timer of its own, since the board doesn't move with the clock, and clears the timer in `close`.
[`extensions/quota`](../../extensions/quota/)'s `probe` is one to copy: a line and its "Check now", at both scales.

**The composer region.** At the foot of a worker's Brief the page asks the kit for `card.composer`, a region holding one
view `on: ["card"]` at `row` scale: what writes to the worker. With none offered, or the layout hiding it, the Brief
keeps no room for it. Whether the worker takes a prompt is the card's `prompt` verb (`callOf(card, 'prompt')`), and the
call is `submit/at-prompt`, which says why it refused ([The API](api.md#the-api)). A draft kept across reloads goes in
`tower.store`, by card. The bundled [`chat`](../../extensions/chat/) is the one to read: a text box that sends with the
shared `tower-composer` shortcut and says each refusal under it, keeping the text.

**A composer's tools.** Every composer the tower draws (a worker's chat, Messages' box and thread reply, a document's
notes, the new-worker form's prompt, on the page, the phone and Tower 3D) asks the kit for `composer.tools` (since
2.201), a region of arity `all` at `chip` scale beside its Attach, on a `composer` subject: a view there is a
tool of that composer, drawn as a button (a dictation, a snippet picker). The subject (`composerSubject` in
`/lib/board.js`) names the draft the composer writes, `value.draft`, and what it writes to, `value.to`, its parent (a
card's, a thread's, a direct conversation's or a floor's key). A tool never touches the text box: it hands what it
wrote to `insertText(subject, text)` of `/lib-ui/composer.js`, with the subject it was started on, captured as it
starts, not the one an `update` hands it later. The composer owns the edit:

- the text goes into the draft it was started in, never into whichever composer has the focus now;
- a composer open on that draft takes it at its caret, set apart by a space from a word on either side, after any text
  being composed, as the user's own edit (Undo takes it back) where it can take the focus without taking it from
  anything else, and it tells its host through `input`, which keeps the draft;
- its composer closed, a `kept` draft (`value.draft.t`) grows at the end of what `tower.store` keeps under its key;
  an `open` one, which lives only while its composer does (the new-worker form, a document's notes), refuses with
  `code` `draft_closed`, and the tool keeps the words to offer some other way.

So a tool's work may end after its view closed, the user having moved on: it keeps its promise and calls `insertText`
all the same, and its result reaches the right draft. `insertText` answers where the text went, `caret` or `kept`.
A composer of your own takes tools with `composerTools(composer, kit, draft, to)` of `/lib-ui/composer.js`, once its
kept draft is back in the box, and closes the handle as the composer goes; a `kept` draft's key is the `tower.store`
key it is kept under, its value the draft's text or an object holding it as `text`, which a view's `ctx.state` keeps
under `view.<id>.<key>`.

A command declared `on: ["composer"]` runs from the composer's text box with that composer's subject (since
2.202): while its tools stand, `composerTools` puts the subject on `kit.bus`, under `value.to`, and names it on
the composer element as `data-subject`, so the subject in focus there is the composer (Keys, below), and its chord
reaches the draft the focus is in without the tool tracking focus itself. A renderer of your own gets the same by
reading the subject in focus as the tower page does: the innermost element holding the focus that carries
`data-subject`, its key looked up on the board, then on the bus; a command or view then climbs from it with
`parentOf` to a subject of a kind it is on. Its new-worker form's prompt takes part when it hands `spawnIn` its `bus`
beside `region`.

**The dialog region.** `board.dialog` holds one view on the board at `dialog` scale: a modal over the page, which goes
on behind it. Declare `"scales": ["dialog", "pane"]`: a renderer that draws no dialog offers the view at `pane` in its
main region, and one with `dialog` alone is offered nowhere there. It opens by display with the view named,
`kit.display('board', { view: 'guides/center' })`, from a command, the view's chord or "Open <label>"; the main pane and
the location stay as they are, so a reload closes it, and so do Escape, a press outside and display of anything else.
A view there reads `ctx.scale === 'dialog'` to leave out a title and close of its own. A short form declares
`"size": "fit"` on its view: the region draws it as tall as what it holds, a column wide on the page and Tower 3D and a
sheet fitted to it on the phone, where it is otherwise the tall dialog (since 2.193). The kit's `close` ends it
when its work is done. [`extensions/titles`](../../extensions/titles/) is a short one.
[`extensions/guides`](../../extensions/guides/) is one to copy.

**The glance region.** `board.glance` (since 2.205) holds one view at `glance` scale: a block whose height
the view asking for it sets, showing the top of a subject as a picture, cut at the block's foot, with nothing in it to
press, pick or read about. Messages asks for one at the top of a document's or an image's discussion, and of a
subject's home (a checkout's review, drawn by the reviews extension's `glance`), `kit.region(el, 'board.glance', subject)`,
so the discussion shows what it is about. It takes a view on any subject's kind. The core's views by type draw it:
a markdown document's first screen faded at the cut, a page framed with a hard edge, an image fitted whole, text as
written, a video's first frame. A view of yours lands there by declaring `"scales": ["glance"]` and reading
`ctx.scale === 'glance'` to draw its subject's body alone: no head, toolbar, notes or regions of its own. The block is
inert, so nothing in it takes a press or the focus; the view asking for it gives the way to the whole subject.

**The sidebar's sections.** `board.sections` is a region of arity `all` at `list` scale: every view on the board it
offers, each a section under a heading with its label and tally, in the layout's `order` less its `hidden`
(`sectionViews` in `/lib/layout.js`). A view on the board lands there by declaring `"scales": ["list"]`. Its heading's
tally is its `tab`, read as for a worker's tab; a `tab` that answers `undefined` leaves the section undrawn for now, its
view still mounted, and a view with no `tab` export is always drawn. A folded section's view is told `visible(false)`;
the config's `renderers.page.layout["board.sections"].folded` folds one by default. A renderer with no `list` region
offers a `list` view nowhere. An extension's own regions are `one` or `tabs`.

**The sidebar's entries.** `board.nav` is a region of arity `all` at `pane` that `opens` in `board.main` and is
`optIn`: it offers only the views on the board at `pane` that name it, `"optsInto": ["board.nav"]`; the palette still
offers each as "Open <label>". The view's `tab` export is the entry's tally. Its layout's `order`, `hidden`, `pinned`,
`views` and `overflow` arrange it. A renderer of your own lists the entries with `placedEntries(placing, region)`, and
`offeredIn` already applies `optIn`.

**The rail.** `board.rail` (since 2.114) is the tower page's left column: Floors, then each surface, then every
renderer listed. A surface is a view on the board at `side` scale that names it, `"optsInto": ["board.rail"]`: while
its entry is open it is drawn in place of the sidebar, a column the window's height, and once another opens it is
told `visible(false)` and kept. Its places are views of your extension on `board.main`. The first one on the board is
its home, opened when the entry keeps no place: name it `on: ["board"]`, `scales: ["pane"]`, and read where you are from
the location's `args`. Link with `kit.href` so Back works. The entry is marked while the location's view is one of
your extension's. Its badge is what the mounted side view's `tab()` says (its `tab` export's, from the board, before it
mounts), `tone: 'unseen'` drawn loud. A surface's `tab` must stay live while it is hidden: on `visible(false)`, stop
drawing but keep reading what the tally counts, since the rail shows the badge most while the surface is out of sight. A renderer is framed at
`#r/<name>/<its hash>`; one served at `/r/<name>/` that loads `tower.js` gets its hash kept there. Any renderer draws the
same rail with `<tower-rail>` (`/lib-ui/rail.js`).

**Standing in for a core view.** `replaces` (since 2.144), a key of a view's own entry (`views.<name>.replaces`, beside
`optsInto`) and of no other contribution, names a core view by id (`tower/extensions`) that it stands in for: where a
renderer offers that view as a place to go (the tower page's Extensions entry in the sidebar's foot), it opens this one
in its place with the same subject and args, so a row that opened the core view on extension `<id>` opens yours with
`args: ["<id>"]`, while that extension is started. The core view stays reachable by its own id. A renderer of your own
finds it with `replacingView(board.extensions, id)` of `/lib/layout.js`. Two extensions the tower accepted replacing
one view are a `conflict` problem on each, and neither replaces it, whatever became of their start: the core view
opens until all but one are turned off. Registries' Extensions view (`registries/home`) replaces `tower/extensions`
this way while registries is on.

**Leaving a region.** `optsOut` (since 2.84) on a view or a command names the regions it is not offered in though they
would draw it, where its extension already has a way in: the policies view is on a floor, which its tray opens, so it
names `floor.section` and the floor draws no second button for it. It hides that view or command alone, in every
renderer with a region of that id, at the bottom of the layout (`declaredLayout`): a user whose layout names it in that
region's `order` has it drawn, and so does a pin where the region pins what it is (a command in `board.sign`; not a view
in `floor.section`, which `tower config check` refuses). The palette still offers it.

**The settings dialog.** `tower/settings` is a core view in `board.dialog`, a tab per region it declares
(`settings.appearance`, `settings.access`, `settings.alerts`, `settings.layout`, `settings.extensions`), each of arity
`all` at `list` and `optIn`, on a `settings` subject (`settingsSubject(tab)` in `/lib/board.js`), so a view for it is
offered nowhere else. A section of your own is a view on it that names its tab:

```json
"voice": { "module": "voice.js", "export": "mount", "on": ["settings"], "scales": ["list"], "optsInto": ["settings.alerts"], "words": { "label": "Voice", "hint": "…" } }
```

It draws its own heading, `section(title, aside, body)` of `/lib/settings.js` drawing one as the core's do. To open the
dialog at a tab: `kit.display('board', { view: 'tower/settings', options: { tab: 'appearance' } })`. The core's
sections write the viewer's layer of the layout with `withShown`, `withFolded` and `withOnScreen` of `/lib/layout.js`,
under `layoutKey(name)`. The Layout tab's sections are read from the renderer's `renderer.json` (`sectionRegions`,
`screenGroups`). A renderer offering the dialog declares the five regions, as the tower page does.

**Your settings in the dialog.** A setting appears only when your schema marks it `"x-settings": "<tab>"`, drawn in that
tab under your extension's title; nothing unmarked is offered on a screen.

```json
"settings": { "type": "object", "additionalProperties": false, "properties": {
  "every": { "type": "string", "pattern": "^[1-9]\\d*m$", "default": "10m", "x-settings": "alerts", "title": "Read every", "description": "How often it reads." },
  "ring": { "type": "string", "default": "once", "x-settings": "alerts", "title": "Ring", "oneOf": [
    { "const": "once", "title": "Once", "description": "A sound as a read first fails." },
    { "const": "off", "title": "Off", "description": "No sound: a failed read shows on its lamp only." } ] },
  "token_cmd": { "type": "string", "description": "The command that prints the token." } } }
```

`title` is the label (else the key), `description` the line under it. A boolean, an `enum` or a `oneOf` of `const`s is a
choice, a `oneOf` member's `title` its label and `description` its tip: prefer described choices, since a value's name
rarely says what it changes. A `oneOf` of anything but scalar `const`s, or beside an `enum`, refuses the extension. A
string or a number is a field checked by your whole settings schema before it is written; an emptied field takes the
key out of the config, unless `required` names it. The dialog writes the system's value; a floor that sets the key
shows "set on <floor>". `x-settings` on an object or an array, or naming no tab, refuses the extension, said by
`tower config check`. A richer section is a view of your own asking for the tab: `/lib/settings.js` draws the same rows
(`settingsFormHtml`, `offeredSettings`, also on the board as each extension's `offeredSettings`, `checkedSetting`,
`settingWrite`, `settingUnset`, `floorSets`).

**The bus.** What a view draws that the board never carries, and that a user can still point at, is a viewer subject. A
view publishes one on `kit.bus` (`Bus` in `/lib/view.js`) under the key of the subject it is of: one bus per page, so
four grid cells each drawing a document hold four sets of sections. The renderer resolves a key through it after the
board, so a command pressed in a region on the subject, a chord with the focus there, and `display(key)` all reach it;
what a view published is cleared when it closes. `busOf()` makes one for a renderer of your own. Whoever puts a mark
(`bus.mark`) lifts it: narrate marks the section it reads `Listening` and lifts it as it stops. `tower/document` and
`tower/shelf` draw marks; other views draw none yet.

The viewer subjects, each made by its function in `/lib/board.js`:

- `said` (`saidSubject`): a prompt, an answer, a step of a turn or what it failed with (`error`, since 2.83) in the Brief, keyed
  `said:<session>:<conversation>:<startedAt>:<side>`. The Brief asks the kit for `said.acts` beside each copy button,
  where anything is offered on `said`, and takes `show(said)`, scrolling to it.
- `composer` (`composerSubject`, since 2.201): a composer and the draft it writes, keyed
  `composer:<draft key>`, a child of what it writes to: what a view in its `composer.tools` is on (A composer's tools, above).
- `message` (`messageSubject`, since 2.190): a message of the tower's messaging as Messages draws it, keyed
  `message:<n>`, its markdown as `body`, a child of its thread. Messages publishes each one it draws on the page's bus,
  and its subject menu offers the commands on `message` after Copy as Markdown.
- `section` (`sectionSubject`): a section of a markdown document, keyed `section:<of key>#<n>`. A document splits before
  each heading of the shallowest level that occurs more than once; `sectionsOf`, `sectionsHtml` and `sectionLabels` in
  `/lib/markdown.js` split and name it so. Don't parse `sectionsHtml`'s html.
- `subsection` (`subsectionSubject`): a heading deeper than the split level, keyed `subsection:<of key>@<from>`, beside
  the sections (`subsectionsOf`).
- `passage` (`passageSubject`): text picked in a document drawn by sections or a text file drawn as written, keyed
  `passage:<of key>#<from>-<to>:<hash>`; for a showing of a file it carries `card` and `file`. How the core's views
  read a pick's lines is theirs, not part of the API. `tower/document`, `tower/shelf`, `tower/text` and `tower/html` ask
  the kit for `passage.acts` and draw it in a `<tower-popover>` at the passage; a renderer that declares it `one` gets
  its view drawn at once there. A view in it that dispatches a bubbling `done` lets the pick go, as do Escape and a
  click outside. The bundled `quote` extension's `composer` notes the passage, and its `notes` view in `document.foot` marks it.
  Since 2.190 a view drawing text of its own subjects in the page gets the same toolbar on its words:
  `pickPassages(el, host, kit, pageSource(el, at))` (`/lib/view.js`), where `at(range)` names the subject a range is
  in and what is picked (a `Picked`: `quote`, and `from`/`to` where the view knows them), or none for a range across
  two. Markdown drawn by `markdownLined` or `markdownMentionsLined` (`/lib/markdown.js`) carries source-line marks,
  which `sourceLinesIn(el, range)` reads back as `from`/`to`; call the result's `visible`, `update` and `close` from the view's own. Messages does so for each message, a
  passage of `message:<n>`, and Note on one replies in its thread. Since 2.196 the Brief does so for each prompt and
  answer, a passage of `said:<key>` carrying the worker's `card`, and Note on one quotes it into the worker's chat box
  (the `chat:quote` event, [chat](../../extensions/chat/README.md#taking-a-quote)).

**Documents.** Since 2.162 the page offers `document.head` before Copy in the Markdown toolbar, and since
2.190 in a row above an html page with a source, hidden while nothing is drawn in it. Row views on the
viewer subject `document` receive `{ of, source }` in its value. `of` is the parent subject. `source` is the absolute
path of a shown or shelf file, or the document tab's `doc:` home. The key is `document:<source>`. Messages uses this
region to open the discussion without navigating away.

Since 2.180 `document.foot` holds one row view on the same subject under the document's frame, in `tower/document`,
`tower/shelf`, `tower/text` and `tower/html`: a place for what gathers about a document while it is read. Such a view
can mark passages in the document: publish each `passage` on `kit.bus` under the subject drawn (the `document`'s
`of.key`) and put a mark on it (`bus.mark(key, cap, { label, hot })`). The view drawing the document lights the
marked passages' words (a second highlight beside the pick's, stronger while `hot`), writes each label in the margin by
its first line, labels on one line joined (`1–3`), and says where it found each on the `document` subject's value:
`found`, by the passage's key, a `Found` (`/lib/view.js`) of `{ times, lines? }`, `times` 0 once its words are gone,
`lines` the first line of each where the view reads lines. While the file can't be read (deleted or moved), the view
says so and still draws `document.foot`, its subject's value `gone: true`. Lift the mark (`bus.mark(key, cap, undefined)`) to unlight it.
`display(passage)` scrolls a marked passage into sight.

`tower/document` draws each section in a frame where nothing runs, with a ⋯ per section that opens its
`section.acts` (and per sub-section, `subsection.acts`): a command `on: ["section"]` is under every section's ⋯, a view
on it opens in the menu, and `show(section)` scrolls to it; a command offered on both lists both kinds. A section
offered nothing has no ⋯. `tower/shelf` draws an `md` entry's file the same way. The viewer's choices are in
`tower.store` under `VIEWER_KEYS` (`/lib/viewer.js`). A renderer mounting `tower/document` with the view host declares
`section.acts` of arity `toolbar`; a region declared otherwise is drawn in the menu as the renderer fills it. Since
WebKit calls no listener in a frame that can't run scripts, the view writes each link's target as it draws: a
`#fragment` stays in the frame; a web or mail link opens its own tab; a shelf entry's file opens in place; a relative
link in a file of a worker's checkout goes to `kit.href` of the file it names; any other link loses its href, its title
saying why. Nested frames, objects and embeds are emptied, and a `<base>` or meta refresh removed. Keys pressed with the
focus in a document frame reach the page's keymap in Chrome only.

**A worker in a view of yours.** Declare a region on `card` holding views at `cell` scale, arity `one`, as the grid
declares `card.cell`, and ask the kit for it: `kit.region(el, 'card.cell', card, { 'tower/card': { head } })`. The
renderer mounts `tower/card` there, its tabs a tabs region of their own (their open tab the cell's, not the location's),
and its head unless `head` is false (then one row: the lamp, the callsign, the tabs); at `cell` it draws no close.
`update` the handle with the card on each board and `close` it as the cell goes. A tab's chord acts on the worker whose
cell holds the focus. `tower/card`'s other options:

- `acts`: `[{ id, label, tip?, icon? }]`, your controls at the end of its head (`icon` a name of `ICON` in
  `/lib/view.js`). A press dispatches a bubbling `act` event on the card's host, `detail.id` the act's.
- `pick`: `{ label, tip?, choices: [{ id, note? }] }`, the callsign as a menu of the workers whose card ids you list. A
  choice dispatches a bubbling `pick` event, `detail.id` the worker picked.
- `omit`: commands (`<cap>/<name>`) its head leaves out.

Listen on the element you gave the region, and hand the handle new options with `options(next)`: the card draws them in
place, keeping its tab, scroll and terminal.

**Views by type.** A kept item, a thing a worker showed and a checkout file are drawn by the view that accepts their
type (`value.type`, `mediaTypeOf` in `/lib/files.js`). The core's (`tower/document`, `tower/html`, `tower/image`,
`tower/video`, `tower/pdf` (since 2.81), `tower/text`, the fallback `tower/file`, and `tower/link` for an address on `shown`) are on `item.*`,
`shown` and `file`; `viewsOf` lists what each accepts. `pickView` decides among the views a region offers. So a view for
a type no core view takes draws it by being installed. One for a type the core draws is never picked by being
installed: the user picks it with "Open with" in the menu of a document, a showing, a kept item or a checkout file, which writes the config's `openWith` (since
2.%NEXT:tower%), and `pickView` tries that pick first in every region of every renderer (`pickedFor`), where the
region offers the view; `openWithChoices` of `/lib/layout.js` lists the views a menu offers, and `openWithCall` of
`/lib/palette.js` the config write a pick makes. A layout can also take a type over for one region, in the main pane
for items and in the worker's tabs for showings, the region's whole list since `order` also places its tabs:

```json
"renderers": { "page": { "layout": {
  "board.main": { "order": ["mydocs/markdown"] },
  "card.panes": { "order": ["tower/terminal", "tower/brief", "tower/changes", "reviews/thread", "mydocs/markdown"] }
} } }
```

A document across checkouts is a viewer subject, `doc:<floor>/<repo>/<path>` (`documentSubject` in
`/lib/board.js`, since 2.161). Its parent is the floor. Its value carries `project`, `repo`, `path`, media `type`
and the read `text`. The key is also its discussion home, even after the last copy is gone.
Since 2.164, `subjectAt` also accepts `doc-copy:<checkout>/<floor>/<repo>/<path>` to open a specific draft
when the main checkout has no copy. Its discussion still belongs to the shared `doc:` home.

A file in a worker's checkout is a viewer subject, `file:<card>/<repo>/<path>`, made by `fileSubject` in
`/lib/board.js`, a child of its card (`repo` as `repoName` names it, `text` the read path its content is served at). A
view that finds a file hands it to a region on `file` it declares, and the layout picks the view. `fragment` is where to
open it, which `tower/document` scrolls to. `linkedFile(from, href)` resolves a relative link to another file of the
repo. Display walks up to its card, whose tabs hand it to a view that `shows: ["file"]`, as the files example's
explorer does; the location names the file in its pane, so the link is an address a reload reads again. What the pick
passes over is offered as "Open <label>" (`openable`). A view that publishes the file it has open on the page's bus
(`kit.bus`) gives it a subject menu (since 2.%NEXT:tower%), the ⋯ its `menuButton` draws on the file's key: its file in
Finder and the editor and its path copied, where it has a `file`; "Open with", where two views draw its type; then the
commands on `file`. A key nobody publishes has no menu.

**Locations.** Where a renderer is (`Location` in `/lib/view.js`) is written in its URL by one grammar, which `hashOf`
and `locationOf(hash, board)` in `/lib/layout.js` write and read: `#v/grid/grid/floor%3Alab`. `locationOf` also reads a
worker's short form, `#<id>`, `#<id>/<tab>` or `#<id>/shown:<target>`. Reading a location, the renderer hands the tab
`show` with the subject its pane `shows` (`shownOf`), so a view that shows a kind reads what it needs from the key.

**Display** is the one navigation: `kit.display(subject, { view?, options? })`, or `tower.ui('display', …)` from a framed
page; `displayed` in `/lib/layout.js` says where it lands. A view given that is mounted and takes the subject through
`show` stays mounted; when it is on that subject's kind, the location follows it there with no remount (the drafts
editor's new draft, once its first save is on the board). A worker the board doesn't carry is held as read when a view
hands the card whole (`kit.display(cardSubject)`), else looked up in the floors' archives, else awaited when the
renderer started it.

**Keys.** `views.<v>.keys` and `commands.<c>.keys` give default chords, acting on the subject in focus (the innermost
element naming one with `data-subject` that holds the document's focus, a region or a composer, else the main pane's):
a view's displays the nearest subject up its chain of a kind the view is on with that view (since 2.202; the
subject in focus itself before, and when none is), a command's runs it on the nearest subject of a kind it is on. `board.keys` holds them by `<cap>/<name>` (`addedCommandOf` in `/lib/keys.js`
matches one). The config's `keys."<cap>/<name>"` replaces a default. A default that would fire with a keymap chord, a
chord a renderer keeps, one the config set for another extension, or another extension's default is dropped (both, in
the last case), each with a problem on its extension. From a framed page with scripts only a view's chord runs.

**Middleware and hooks.** `around` wraps verbs and hooks by qualified name (`"tower/spawn": {}`, `"chime/ring": {
"after": ["audit"] }`), with `around[<name>](input, next, ctx)` (`Start` in `/lib/extension.js`). Every call runs
through the chain around its verb, whoever makes it: outermost first, each `before` and `after` holding first, then a
capability inside every capability that depends on it, so the verb's owner is innermost, then by capability name. A link
that throws, or passes on or answers what the verb doesn't take, fails the call (`internal` or `invalid`, naming the
link) and lists a problem on its extension: a link may be a guard, so it is never passed over. Links in a cycle of
`before` and `after` are left out, each with a `cycle` problem. A link off on the input's floor is passed over. The
core's composites call other verbs through the same dispatch for the same caller (`composites` at `GET /extensions`), so
a link on `tower/kill` sees Tidy's kills. A worker's `tower show`, `open`, `keep` and `home` log through `tower/fact`,
so a link there sees each and may redact, copy or hold it; `keep` creates its item first, so a link that refuses the
fact leaves the item kept and unannounced. `GET /extensions` lists each `chains`, `answers`, `composites` and
`launchers`.

`hooks` are points an extension raises inside its own verbs: `ctx.raise('<name>', payload)` answers each answerer's
answer in fold order, `{cap, ok: true, answer}` or `{cap, ok: false, code, message}`, and the raising verb does what
the hook's `failure` (`refuses` or `reported`) says with a failed one. An extension answers a hook by listing it in
`answers` with `answers[<name>](payload, ctx)`; one that throws, answers off the schema or hasn't settled by the hook's
deadline (10 s for `tower/spawn.gate` and `tower/spawn.unsent`, 30 s for every other) is a failed answer and a `hook` problem, and what it
answers later is ignored. The core's hooks (`tower/spawn.gate`, `tower/spawn.unsent`, `tower/tidy.apply`, `tower/discard.record`,
`tower/discard.done`) are listed at `/schema` under `hooks`, each with its payload, answer, `description`, `combine`,
`required`, `absent`, `field` and `deadline`. On a floor where no running extension answers a core hook with `absent`
words, the core shows them as a badge on the floor (`cap: 'tower'`): with reviews off, "Discards refused". A hook the core answers itself (`core`) is never flagged.

`tower/tidy.apply` goes to each capability in the plan's `x` alone, with the keys of its floor tidy entries
(`board.adds['floor:<project>'].tidy`, each a `TidyEntry` of `/lib/extension.js`) that the plan carries: an entry no
longer listed refuses the whole Tidy. A renderer offering Tidy all passes the entries, `addedTidyOf(board, floor)` from
`/lib/cards.js`, to `tidyLine`, `tidyRows` and `tidyAllAsk`.

**The gate.** `tower/spawn.gate`'s answer is `{}` to pass, or `{code: 'limited' | 'refused', message}` to refuse; the
refusal's message is followed by whose gate it was: `the week is 95% spent (budget-gate's gate)`. A failed answer is
never a refusal, and the worker starts. So does a link around `tower/spawn.gate` that refuses or fails, and then no
answerer is asked: while an extension holding such a link is down, every spawn passes every extension's gate (the
core's limits still hold). A gate that counts workers reads `ctx.cards()`, every card the system holds; one that
needs a single worker, such as its caller's hirer, reads `ctx.card(session)` (since 2.188), which builds
that card with only its crew's sessions, the indices over every session made once per board build or call. One that
needs the workers gone home lately reads `ctx.cardsSince(at)` (since 2.188): the cards of the workers on duty
or gone home at or after `at` (epoch ms), when the user let them go, else when they ended, built without every card. A
fold's ctx has all three too:

```ts
export default (ctx) => ({
  answers: { 'tower/spawn.gate': () => ((ctx.board().today.budget?.percentUsed ?? 0) > 95 ? { code: 'refused', message: 'the week is 95% spent' } : {}) },
})
```

**Started from, and unsent words** (since 2.85). A spawn may say what its prompt came from, `startedFrom: {subject,
modifiedAt?}`: the key of a kept item, an answer, a document, and the version its text was read at. It is on the
worker's card, through resumes, so a board trigger can act on what its extension owns. Wait for the worker to take the
prompt (a conversation of its card has one), and act only while your item is at that version: one edited since holds
words no worker has. Read it from `next` alone, and a worker that started while the tower was down counts on its return.

`tower/spawn.unsent` is raised with the words of a new-worker form that closed without starting a worker, `{project,
text, startedFrom?}`. An extension that offers to keep them answers where it put them, `{note?, item?}`, the note said
to the user; `{}` keeps nothing. Every answerer is asked, so two that keep words both do. The bundled drafts extension
does both.

**Flows.** `tower flows` lists every core verb with the stages open to extensions, and `tower flows <verb> [--floor
<project>]` prints its stages in order with who takes part there now: `open` (a hook, or a launch contributor),
`wrapped` (the links of `around`) or `sealed` (the core's alone), each with why. `/schema` serves them as `flows`. A
stage marked `planned` is raised nowhere yet, so no extension can answer it.

**Slots, triggers and checks.** The schema describes `slots`, `triggers` and `checks`, and `Start` and `Slot` in
`/lib/extension.js` type their handlers. The tower's 30 s loop fires a slot once, the latest at or before
now, while it is within 5 minutes; a `project`-scoped slot fires once per floor where the capability is on. A floor's or
the board's fold that declares `"adds": ["slots"]` gives slots of its own, `slots: [{ key, when }]`, fired through
`start`'s `slots['*']`. Fired is kept in memory only: a slot missed while the tower was down stays missed, and one fired
just before a restart may fire again, so an extension that needs exactly once keeps its own facts. `triggers.board`'s
calls are made as the tower, first on the second board after it starts, and a floor that appears is taken as already
there, so a restart or a floor turned on replays nothing. Past 30 calls a minute it pauses for 5 minutes. A throw, or a
call that fails, is a problem of the extension's. A check by `read` says "tower down" while the tower is.
`/lib/time.js` says a rule in words and finds its next slot (`ruleWords`, `nextSlot`, `slotWords`).

`ctx.run(argv, { cwd, timeoutMs?, stdin?, env? })` runs a command, env scrubbed, killed at its timeout (60 s) and at
halt. Its `stdin` arrives as a socket, which `tower`'s own words don't read: pass their text as a flag. Work that must
outlive a restart (a clone, an install, a build) is a job: `ctx.jobs.start(argv, { cwd, env?, label })` answers
`{ id }` and `ctx.jobs.cancel(id)` stops it. The jobs daemon runs it in a PTY nobody types into, so `env` must stop
prompts (`GIT_TERMINAL_PROMPT=0`); `env` is never logged, while `argv` is kept in the jobs log every renderer and worker
reads, so a secret never goes in `argv`. The job is the capability's. A job's `pid` on `board.jobs` is its process
group, to read only while its `state` is `running`. What a job led to is the extension's to decide: read the ended jobs
it owns on `board.jobs`, act through a verb of its own, and record what it did in a stream of its own, so a restart that
fires the trigger again changes nothing.

**The author's loop.** `tower extensions check <dir>` reads a folder as the tower would, resolves it against the
running tower's extensions, and starts it in a throwaway process whose ctx reaches nothing, to say whether `start`
returns what the manifest declares. It then runs the folds `start` returned on the running tower's board, with stores
nothing was written to, so a fold that returns what the tower would refuse is an error before the tower runs it. One
that throws is a warning, since the check's empty ctx may be why; one the board has no subject for is a note. With no
tower running, no fold is run. `tower extensions freeze <dir>` writes its `contract.json`: its verbs, reads,
facts, stream codes, collections, client modules' exports (`client.<module>#<export>`), words, hooks
(`hooks.<name>`), subject kinds (`subjects.<kind>`), regions (`regions.<id>`) and each top-level property of the `x`
its own folds declare (`x.floor.threads`; those four since 2.208), at its major. At load, a name listed there and gone from the manifest at
the same major is a `contract` warning (an error for a bundled extension). An extension replacing a bundled capability
must hold every name of the bundled one's `contract.json` at the major it claims, or it is refused. Against any other
implementation of its capability the config names, turned off or not, at the same major and a version no later than
its own, a name it lacks is a `contract` warning naming both: what workers' briefs and pages used of the one it
replaced, while that one is still in the config (since 2.208). A name of a kind the reading tower doesn't derive, from a newer
tower's freeze, is read past. The contract holds names only: a field renamed inside each entry of a list (`days` to
`duration`) changes no name, and no check sees it.

**Frozen shapes** (since 2.%NEXT:tower%). Beside `contract.json` the freeze writes `contract.schemas.json`: the JSON Schema
of each stored shape, by its name, as first frozen at the major, the shapes `/schema` serves: each stream code's
(`streams.log.a`), each session fact's (`facts.title`), each spawn field's (`spawn.role`) and each top-level property
of its folds' `x` (`x.floor.threads`, a projection's the schema of the fact it projects). What an extension stored
outlives it, and the next implementation reads it, so a shape may widen (a new member, another enum value, another
type beside its own) but should not take less. Freezing again keeps the earlier schema of a shape the manifest now
narrows, and says so: a value's type is fixed when it is first declared. At load a shape that takes less than its own
freeze's, than the bundled one's it replaces, or than a sibling's at the same major is a `contract` warning at its
schema, naming each way: a member gone (removed or renamed, which a schema can't tell apart), another type, a member
newly required, a value it no longer takes, a `pattern`, `format` or bound added or tightened, or an object closed to
the members it names (`additionalProperties` or `unevaluatedProperties` false where it was open, since 2.%NEXT:tower%;
in a stream fact, a session fact or a spawn field the load says that once, by the open-schema rule, and freezing again
keeps the open schema and names it). Nothing is refused
for it. The check compares `properties`, `items`, `additionalProperties` (a map's values), `required`, `type`, `enum`, `const` and an open enum's `anyOf` of
`const`s; a narrowing inside `allOf`, `if`, `not` or a `$ref` goes unseen, and neither the shape check nor the names
one sees a changed meaning under the same shape.

**The replay** (since 2.%NEXT:tower%). `tower extensions replay <dir> <other-dir> <streams-dir>` reads a folder of
streams (`<cap>.<stream>/YYYY-MM.jsonl`, such as a copy of `streams/system/`) through two implementations of one
capability, from their manifests alone, each way, and says what each no longer sees of the facts: a stream or a code
its manifest doesn't declare, a fact off its schema, a member a fact holds that it doesn't declare, and a member it
declares at the top level that the other doesn't declare at that code and none of its facts holds (a rename, `days` written as
`duration`; a rename deeper in shows from the other side, as a member undeclared), each counted with who wrote it,
from the lines' writer stamps, and when the first was. The two are told apart by their stamps, `<id>@<version>`, so
two versions of one extension replay too; streams of other capabilities are read past and counted. Give it a log both have written in turn
(one, then the other, then the first again) to read both ways what each wrote. It reports and refuses nothing. It
proves what the log holds and no more, and it compares the facts each manifest reads, not what each fold answers: a
meaning changed under the same shape (a priority whose 1 starts meaning low) shows only in the answers an author
expects of the fold.

**The replies** (since 2.%NEXT:tower%). `tower extensions replies <dir> <other-dir> <streams-dir>` asks what each
of the two answers. It starts each in a throwaway process, as `check` does, whose ctx reaches nothing but the
capability's streams in the folder: each `reduce` its start returns folds them as the tower would, reading past a fact
off its own schema, and `own.streams` and `streams.read` answer from them. Then it calls the reads: first those
`replies.json` beside the stream folders names, `[{read, params?, query?, expect?}]` (`read` a path below the
capability, `task/<key>`; every param and query value a string), then every other read either declares, with no
params and an empty query. Each query is parsed and each reply held to its schema as the tower holds them. It says where
the two replies first part (`$[0].priority`); an ask the same only when both reply alike or refuse alike; an ask
neither answered (each threw, or replied off its schema); and each implementation that misses an `expect`, by
replying otherwise or by giving no reply: an object there names the members that matter, walked into, and anything else
is matched whole. A read neither declares is not compared, a path to check in the file. A read it couldn't ask is said, with why: params or a
query it needs and the file doesn't give, a file or bytes it serves, or a call past its own streams (the board, a
collection, another capability), which the throwaway start doesn't give. The folder is one scope's: `own.streams` answers
its facts whatever floor is asked, so a capability with system and project streams is replayed one folder at a time,
a copy of `streams/system/`, then of one floor's streams. A reply that moves by itself (the time, an
age) differs on every run: give its read an `expect` on the members that matter. It reports and refuses nothing, and
proves what the log and the asks hold, no more: the expected replies are what catch a meaning changed under the same
shape. At a new major it may leave a client file out, and the tower page
goes on without what that file drew.

**What it takes from others** (since 2.208). The names a manifest takes from another capability are checked against its running
provider as the extensions resolve: the hooks it answers and the verbs or hooks it wraps, and the subject kinds its
folds and commands name, of a provider in the range it requires or wants; the kinds its views mount on and its
regions sit over (a subject kind, or a region over that kind), of whatever provides that capability; the collections
its `items` join; and the `/x/<cap>/<module>` its client modules import, statically or by a literal `import()`. One
the provider lacks is a warning at the key that names it, and only that part stays idle: an answer no hook raises, a
fold or view on a kind no subject has, a client file whose import fails in the page. The rest of the extension runs,
under `requires` as under `wants`. A provider absent or out of range is `requires`' and `wants`' to say, and the
core's names and the extension's own stay errors.

**What others give it.** Your extension's version also covers what other extensions supply to it: the answers to its
hooks, the items they add to its collections, the views they offer in its regions. At a minor you may accept more
from them, such as a new optional field in an answer or an item. Requiring more, such as a field every item must now
carry, is your next major. An extension that requires yours at `1.0` then works with every `1.x`, and at your `2.0` it
is refused with both versions named until its author updates it. This is about your extension's own version, never
the tower's.

A bundled extension's id is its capability's: no other extension takes it. A new bundled extension that does nothing
until its settings turn it on arrives at an API minor, and the release's notes name it: a user's extension of that id
is refused from then on, until it is renamed or sets `provides` to replace the bundled one on purpose. One that acts
once it ships arrives at a major.

To try an extension away from your own system, a checkout of the tower starts a throwaway one with `npm run sandbox --
up`: add the extension to the config there, and run `tower` against it with `npm run -s sandbox -- run tower
extensions` (header of `scripts/sandbox.ts`).

**Launch** shapes the workers the tower starts. `spawn.fields` declares fields a spawn sets as `x.<cap>.<field>` (`{
"role": { "schema": {"type": "string"}, "words": {"label": "Role"}, "options": { "from": "floor.x.roles.options" } }
}`): each value is logged in the new session's log as `tower.x.<cap>.<field>` before its PTY starts, so a card fold
reads it from `own.facts`. Every renderer's spawn form draws a field unless its `form` is `false`, its choices read from
the path `options.from` names in the extension's own floor part, which its floor fold's `x` declares as an array. The
form draws each field as a chip beside the others: `words.icon` (since 2.193), a core icon's name or an SVG of
the client folder as a command's, is drawn on the chip, alone while the field is empty, its label and hint the tip. A
capability nobody provides, off on the floor, or a field it doesn't declare is `invalid`. A worker sets one with `tower
hire … x.<cap>.<field> <value>`; a command line's value is a string, so a field set there takes a string schema.

`spawn.launch: true` means `start` returns `launch(request, ctx)`, called for every spawn, resume and fork on a floor
where the extension is on, in dependency order, and for `runtimes/claude/launch` (since 2.196),
`runtimes/codex/launch` and `runtimes/opencode/launch` (since 2.198), which show the text a new worker of
that runtime would be launched with by asking it as for a spawn in the main checkout, the user's or a hire,
with the fields the read gives, and starts and logs nothing (`tower launch` prints it, each part with its size). `LaunchRequest` and `LaunchParts` in `/lib/extension.js` say what it
is asked and what it may return; its `ctx` reads only the floor's `settings`, `read`, and its collections' `list` and
`read`. A contributed `fields` value is logged as a spawn's field
is, so its folds, its gate answer and every later launch of the lineage read it as a fact; a field the spawn set keeps
the spawn's value. `env` is kept in the session log's header for good, so it is no place for secrets. A flag the tower
passes (`--name`, `--settings`, `--plugin-dir`, `--append-system-prompt`, `--model`, `--effort`, `--resume`, `--`) or
the config's `argv` command passes, an env key the config's `env` sets, and a flag, env key, `defaults` member or
`reportsTo` two extensions both give, refuses the launch, naming both. A contributor that throws, doesn't settle within
10 s, or returns what the runtime can't place refuses a spawn that carries its fields (an undeclared field or a value
off its schema drops every part it gave), and otherwise is left out with a `launch` problem. `exempt` and `reportsTo`
are logged as core facts (`tower.exempt`, `tower.reports-to`) before the worker starts, shown on its card and by `tower
whoami`. `restricts: true` (since 2.187) says what the contributor gave confines the session, such as a
locked-down profile: it is logged as `tower.restricted`, and a later resume or fork of that lineage is refused, naming
why and the fix, unless the same contributor runs on the floor and restricts that launch too. An extension that is off,
not running or throwing can't then let a confined session go on under the user's own settings.
`stays: true` beside `reportsTo` (since 2.187) keeps the worker when that lead is sent home: it moves up
to the lead's own lead, if one runs, instead of going home with it. `crew/move` moves a worker into another crew later,
with or without `stays`, and keeps the capability its edge named. `skills` gives every session on floors where it is on the extension's skills, whatever its runtime:
[An extension's skills](extensions.md#an-extensions-skills).
