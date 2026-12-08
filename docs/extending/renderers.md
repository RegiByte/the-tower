# Renderers and shelf pages

## Your own renderer

A renderer is a directory of built files, served at `/r/<name>/` at the tower's origin, so it calls the API directly.
Ship it as an extension: an `extension.json` at the root of its repo declares it, with `root` the folder its build
writes, and the config adds the extension by its folder. `renderer` names the one `/` opens.

```json
{ "id": "mine", "version": "1.0", "title": "Mine", "requires": { "tower": "2.13" },
  "renderers": { "mine": { "root": "out", "settings": { "badge": "mine" } } } }
```

```json
{
  "extensions": { "mine": { "path": "/Users/you/code/my-tower" } },
  "renderer": "mine"
}
```

- `root` is a folder inside the extension, `entry` its page in it, `index.html` unless set. Anything below `root` is
  served with it, nothing above. A renderer is named by the extension's capability, `mine` or `mine.<name>`, so one
  extension may ship several ([Contributing surfaces](extensions.md#contributing-surfaces)).
- The config's `renderers` declares one too, with no extension: `{ "renderers": { "mine": { "root": "<absolute
  folder>" } } }`. Under the name of an extension's renderer it sets that renderer's fields, so
  `renderers.mine.settings` in the config is the user's settings over the extension's.
- `settings` is your renderer's own configuration. The tower passes it through unread; your page reads it with
  `await tower.renderer()`, which answers `{ name, root, entry, available, settings }`, and what its `renderer.json`
  declares.
- A renderer is available while its entry exists. `GET /renderers` lists every one; the tower page lists them at the
  foot of its sidebar, and Tower 3D in its panel, each but those whose `renderer.json` sets `listed: false`.
- A name the core declares (`page`, `week`, `tower3d`, `doc`, `phone`) overrides that renderer's fields: `{ "tower3d": { "settings": … } }`
  keeps its root. No extension may take one of those names.

A renderer says where it draws in `renderer.json` at its root, and `GET /renderers` serves what it
declares beside its fields; a renderer with no file declares nothing. The tower page's is
`renderers/page/renderer.json`:

```json
{
  "regions": [{ "id": "card.head", "subject": "card", "holds": ["badges", "lines", "verbs", "commands"], "description": "the worker's header" }],
  "kit": ["terminal", "region", "run", "display", "displays", "go", "bus", "toast", "notice", "confirm", "href", "showing", "location", "spawn", "now"],
  "keeps": [],
  "layout": { "floor.section": { "hidden": ["policies/policies"] } }
}
```

- `regions`: each place it draws for one subject kind, named `<kind>.<place>` (`item.*` is every collection's items),
  with what it `holds` (`verbs`, `commands`, `badges`, `lines`, `marks`, `tidy`, `asks`, `views`), and for one that
  holds views the room each gets (`scale`: `chip`, `row`, `cell`, `pane`, `dialog`, `list`) and whether it shows `one`,
  `tabs`, `all` or `toolbar` (API 2.49: each view and each action it holds as a button of a `<tower-toolbar>`, its
  glyph or its label, the label its tip; a press on a view mounts it in the toolbar's place and focuses its first
  field, a press on an action runs it and fires `done` on the region's host), the region its views open in when it draws them as entries (`opens`, on a region of arity `all`:
  `board.nav` opens in `board.main`), whether it offers only the views that ask for it (`optIn`: [The sidebar's
  entries](views.md#views)), and the forms it draws it in when it is full, its default first (`overflows`:
  [When a region is full](regions.md#when-a-region-is-full)). Only `regions` is required. `tower extensions check` and the table under
  [Extensions](extensions.md#extensions) are read from them.
- `kit`: what it lends the views it hosts (`terminal`, `region`, `run`, `display`, `displays`, `go`, `bus`, `toast`, `notice`, `confirm`, `href`,
  `showing`, `location`, `spawn`, `now`): a
  view is offered only where the kit holds every member it `needs` ([Views](views.md#views)).
- `keeps`: the chords it takes for itself, as the config's `keys` writes them (Tower 3D's movement keys): no
  extension's default chord takes one.
- `layout`: its own default arrangement of its regions, by region id: `order` (view ids first, in this order; the
  rest after), `hidden` (not offered there: views, actions and an extension's lines), `open` (the
  tab a tabs region opens on), `options` (each view's own settings there), and `pinned`, `unpinned`,
  `overflow` and the budgets `lines`, `badges`, `actions` and `views` ([When a region is full](regions.md#when-a-region-is-full)). The
  config's `renderers.<name>.layout` lies over it, and the viewer's, kept in `tower.store` under `layoutKey(name)`
  (`layout.<name>`), over both: `layoutOf(declared, configured, stored)` in `/lib/layout.js` takes each field from the highest layer that sets it;
  `hidden` from all of them, less an id a higher layer names in its `order`, or pins where that pin stands; and
  `pinned` from all of them, the highest layer's first, less an id a higher layer names in `unpinned`. `GET /renderers` serves the
  config's as `configLayout`, and what is wrong with it as `layoutProblems`. A region whose
  config entry has a `fail` among them is drawn by its default: pass `usableConfigLayout(renderer)` as `configured`,
  the config's layout less each such region, never `configLayout` itself (`layoutKey` and `usableConfigLayout` in
  `/lib/layout.js`).
- `themeSample`: a module in its root whose `sample()` returns `{ html, bodyClass }`: the html of its own parts on
  sample data (a floor's plate, a worker row), drawn with its own functions, and the class the frame's body takes for
  them to draw (the page's `drawer`, its sidebar open in a frame that narrow): the Theme dialog (`tower/themes`, and the same frames in the settings dialog's Appearance tab, `tower/settings-theme`) frames it with the page's
  stylesheets and each theme, beside the shared parts (buttons, a menu, a terminal strip). A renderer without one
  previews those alone.
- `themesOf`: the name of another renderer whose themes it draws in, in place of its own: the theme the config's
  `renderers.<that>.theme` picks, its `themes`, and the screen's own choice of theme for that renderer, followed live, its
  frames' included (`tower.theme`, `tower.onThemes`). The doc renderer names `page`, so a document in its own tab looks as
  the page does. A name no renderer has loads no themes.
- `listed`: `false` leaves it out of the lists of renderers drawn to the user (the tower page's sidebar, Tower 3D's
  panel), for a renderer that only makes sense opened on a subject: the doc renderer opens on a document from its
  hash, so it sets it. `GET /renderers` serves it all the same, with the field. Listed unless set.
- `entry`: the page the file declares for, `index.html` unless set. Two renderers may share a root with different
  entries (Tower 3D's Lab is its `out/` with `lab.html`): only the one whose `entry` matches reads the file.

A file that doesn't parse declares nothing, and the renderer serves all the same: `GET /renderers` says why as its
`problem`, and `tower config check` warns. The tower reads `keeps` for extensions' chords; `kit` and `layout` are read
by the renderer that hosts views, through `/lib/layout.js`.

## A new one

Start from a page that includes `/tower.js`:

```html
<!doctype html>
<link rel="stylesheet" href="/design.css">
<ul id="floors"></ul>
<script src="/tower.js?v=2.0"></script>
<script type="module">
import { statusName } from '/lib/cards.js'
tower.subscribe((board) => {
  document.getElementById('floors').innerHTML = board.floors
    .map((f) => `<li>${f.name}: ${f.cards.filter((c) => c.onDuty).map((c) => `${c.callsign} ${statusName(c)}`).join(', ')}</li>`)
    .join('')
})
</script>
```

`renderers/week/` in the checkout is a renderer of this kind grown up: The Week, two files and a stylesheet over
the board, `/stats` and the archives, with no build. Read it for a page that steps through windows of time and draws
the Stats numbers its own way.

**Its own look, in its place.** Link `/design.css` before any other sheet: it declares the order of the tower's
cascade layers, where a later layer outweighs an earlier one whatever its selectors weigh. Bring your sheet through
`rendererLayer(css)` of `/lib/view.js`, inserted as a `<style>`: it then sits over the design and the tower's elements
and under views' styles and themes, as the tower page's own sheet does. Element defaults (`button { … }`, `a { … }`)
go through `componentsLayer(css)` instead, so the shared components' classes (`.icon-btn`, `.chip`, `.eyebrow`)
still outweigh them. A sheet in neither outweighs every layer: views can't restyle what it styles, and a theme
can't either.

```js
import { rendererLayer } from '/lib/view.js'
document.head.append(Object.assign(document.createElement('style'), { textContent: rendererLayer(myCss) }))
```

The board is the whole system as one value, sent again whenever it changes: its type is `Board` in
`/lib/board.js`, described as JSON Schema by `tower api board` (each event is `{v, board}`, not the board itself). Each card, conversation, floor, policy and offer carries `actions`, what can be done to it now, each a `verb`
with its `call` when it is a request of the API: `tower.run(card.actions.find((a) => a.verb === 'resume').call)`, or
`callOf(card, 'resume')` and `can(card, 'resume')` of `/lib/board.js`. `/tower.js` documents its every member in its header
(`curl http://127.0.0.1:4317/tower.js | head -60`).

**The board is read-only.** `/tower.js` reads the board as changes (`GET /board/changes`) and folds each into the board
it holds, so every part a change didn't touch is the same object as in the board before it, and every board it hands
out is frozen: a write to one throws in a module. Skip work by identity: `board.floors[i] === prev.floors[j]` means that
floor didn't change. `tower.onChange((change, board, prev) => …)` hears what moved, before `subscribe`'s callbacks, for a
page that wants the change itself. A change (`Change` in `/lib/board.js`, whose `changedBoard(board, change)` applies
one) is a node of one of three shapes:

- `{ to: value }`: the value replaced whole (or added, inside `keys` or `items`);
- `{ keys: { [key]: change }, gone?: [key] }`: an object, each key in `keys` changed as its node says, each in `gone`
  removed;
- `{ items: { [id]: change }, order?: [id] }`: a list of objects with unique string `id`s, each item named changed (or
  new, as `{ to }`), `order` the new order of ids when it moved, an id missing from it removed.

A board's change is a `keys` node, and parts not named are unchanged. One rule reads the data: a list whose every
element has a unique string `id` is diffed by id, any other object by key, anything else replaced; so take `{ to }` at
any node. `onChange` isn't called for a whole board (the first, after an error or a reconnect, or once a page that fell
behind caught up), nor in a framed page, whose boards come whole.

**Pin the version you wrote against.** `/tower.js?v=2.0` refuses to load into a tower of another major or an older
minor: `window.tower` is never defined and the console says which versions met, in place of a page drawing a board
it misreads. A page that names no version
moves with the tower: right for the renderers in the checkout, wrong for yours. `tower.version` is the tower's full
version, for a feature check.

**Say when the board is stale.** `tower.onBoardError((err) => …)` is called whenever there is no live board, with
`err.code`: `config` or `internal` when the tower can't build it, `disconnected` (since 1.9) when the tower stopped
answering. `/tower.js` reconnects on its own, and the next board through `subscribe` means it recovered. Until then
the board you drew is how things stood: mark it so (`boardErrorTitle(code)` in `/lib/cards.js` heads the message as the
shipped renderers do), and stop any clock you draw from it. A framed page gets the same error, relayed.

**Draw what can't run, and why.** The board leaves out `spawn`, `cut` and `shell` while the daemon they need is down;
`whyNot(board, verb)` in `/lib/cards.js` says why in a sentence (`undefined` while it runs), for a control drawn inert
with that tip in place of one that vanishes. It answers `resume`, `carry-on` and `let-go` too, which the board offers on a card.

## Write a theme

A theme is a stylesheet the tower loads into a renderer's pages after the renderer's own sheet and its views' styles.
It restyles a renderer without copying it, so taking a release never touches it.

An extension offers themes, by renderer and name, each a path inside the extension with the title a picker shows
(since 2.34):

```json
{ "id": "my-theme", "version": "1.0", "title": "My theme", "requires": { "tower": "2.34" },
  "themes": { "page": { "dusk": { "title": "Dusk", "file": "dusk.css" } } } }
```

An offered theme loads nothing until the config picks it: `renderers.<name>.theme` takes one theme's id,
`<provides>/<name>` (the extension's capability, its id unless it sets `provides`, then the theme's name). Leave it
unset for the renderer's own look. The board lists what is offered (`board.offeredThemes`, by renderer), so a picker
reads the choices from it.

```json
{ "renderers": { "page": { "theme": "my-theme/dusk" } } }
```

The config can also load stylesheets of its own, by the absolute path of each file, after the active theme: a tweak
over it, or a whole theme kept outside any extension.

```json
{ "renderers": { "page": { "theme": "my-theme/dusk", "themes": ["/Users/you/code/my-tweaks.css"] } } }
```

From 2.30 to 2.33 a manifest's `themes` was a list of files per renderer, all loaded while the extension was accepted.
Since 2.34 a manifest names each theme and the config picks one: an author moves its list into named entries and tells
its users to set `renderers.<name>.theme`. A manifest still in the list form is refused, saying what to write instead.

The bundled [`themes`](../../extensions/themes/README.md) extension offers two, `themes/aqua` and `themes/flamingo`.
[`examples/extensions/harbor/`](../../examples/extensions/harbor/) is one to start from, offered as `harbor/harbor` or loaded by path:
a palette in both schemes and in more contrast, rounder corners, and headings in sentence case.

- **Set tokens.** The palette (`--panel`, `--ink`, `--accent`…), the scales, and the character tokens
  ([Character](library.md#beside-the-library)) are what a theme is for: every renderer, view and element reads them, the
  terminal too (`--enamel`, `--term-fg`, `--ansi-*`). The design's tokens are the promise: a token keeps its name and meaning
  within a major.
- **Write the schemes yourself.** A theme that sets the palette sets it per scheme, as `/design.css` does: the
  viewer's choice is `data-scheme` on the root (`light`, `dark`, or none to follow the system), and more contrast is
  `data-contrast="more"` or the system's `prefers-contrast: more`. Harbor writes each once, and derives more contrast
  from its own palette.
- **Selectors beyond tokens are best effort.** The page's classes, its state classes and the elements' `data-slot`
  parts reach what tokens don't, but they are not a contract and may change in any release. Every rule of a theme
  outweighs the tower's, whatever its selector weighs: a plain `.bar-info .call` beats the view's own rule.
- **What the tower hides stays hidden,** and so does what it sets `!important` (reduced motion, a tucked control):
  a theme can't show an element the tower marks `hidden`.
- **The order.** Each theme is imported into a cascade layer of its own, the active one first, then the config's
  in their order, so a later theme outweighs an earlier one. A theme names no layer: the tower wraps it,
  and the layers' names are not part of the API.
- **One file.** The tower serves a theme's stylesheet alone, at its own origin only: nothing beside it, so a theme
  kept among other files shows none of them. A face or a picture it needs goes in as a `data:` URL, or is a face the
  viewer has installed.
- **Live.** A page loads with its themes, and follows a change of them (the config's `theme` or list, the active theme's
  extension accepted or turned off) as the board says it: `tower.onThemes` tells it when the new ones have loaded. An edit to a theme's
  file shows on the next load.

**A screen's own theme.** The config's `theme` is the tower's. A viewer can draw another on their own screen from the
palette's **Theme…**, which opens the settings dialog at Appearance, where `tower/settings-theme` previews every offered theme and the renderer's own look
on real parts, in either scheme, and makes one the tower's too. `tower.theme` (since 2.39) is the same for any page:
`get()` says `{ screen, tower, drawn }`, `use(id)` draws one here (`null` the renderer's own look), `follow()` the
tower's again, `pick(id)` writes the config's `theme` through the config verbs, and `sheet(id)` is the stylesheet a
frame links to preview one, `/renderers/<name>/themes.css?theme=<id>`, with the config's tweak sheets still over it.
The screen's choice is kept per renderer in `tower.store`; a choice no extension offers any more draws the tower's. A
document the tower draws in a frame (a markdown file, a kept item) takes the theme drawn: `frameLook(tower)` in
`/lib/design.js` gives its root's attributes and the stylesheets to link. `tower/themes`, the same frames as a dialog or a pane of their own, stays for any renderer; the tower page hides it
(its `renderer.json` layout), since Appearance holds them.

Every renderer the tower serves at `/r/<name>/` takes its themes, a renderer of your own included: the tower links
`/renderers/<name>/themes.css`, the stylesheet importing them, into the page it serves, and the board carries each
renderer's themes (`board.themes`, by name) for `/tower.js` to follow. A behaviour rather than a look (a button, a
panel, a line on a card) is an extension's view or command ([Extensions](extensions.md#extensions)), not a theme.

## A copy of Tower 3D

Tower 3D is built from the checkout's sources: it imports the library and the extension clients at run time from the
tower that serves it, a few of its files still import the core's TypeScript by relative path, and its build runs the
checkout's scripts. Copy it as a clone of the tower at the release you start from, kept apart from the
checkout that runs your tower: change `renderers/tower3d/` there in commits of your own, `npm ci`, `npm run tower3d`,
and declare `<the clone>/renderers/tower3d/out` as your renderer's root: it holds the pages, their modules and the
models they fetch (`out/assets/`). Taking an update is checking out the new
tag and putting your commits on it.

## Shelf pages

A floor's shelf keeps pages beside its sessions ([config.md](../config.md#shelf)). Three kinds are pages that can read
the board and drive the API:

| Entry | The page |
|---|---|
| `html` | a page in one of the floor's repos, a path relative to the hub, with the files beside and below it |
| `item` | a file kept in one of the floor's collections, `"<collection>/<id>"` |
| `renderer` | a declared renderer, by name, with its `settings` |

The tower page frames each one sandboxed, at an opaque origin, and relays the board and every API request over
`postMessage`: the page includes `/tower.js` and uses it as a renderer would. `tower.framed` is true there, and
`tower.ui('select', { id })`, `('home')` and `('shelf', { project, n })` move the tower page's own view, and
`('go', { location })` takes it to a location ([Views](views.md#views)), `('display', { subject, view? })` shows a
subject, or its key, where its layout puts it. A renderer that hosts no views ignores those two. An `html` or
`item` page runs on its own at `/run/<project>/<n>`, a `renderer` at `/r/<name>/`, both at the tower's origin.
Framed, a `renderer` still reads every file below its root but the hidden ones (a path with a part starting with `.`, never served): the tower serves them with CORS, so it may `fetch` them
and import them as modules at its opaque origin. An `html` page framed reads the files beside it only as classic
scripts, stylesheets and images: shelf files are served without CORS, which would let any site read them, so a
`fetch` or a module import of them fails. A page that loads its own data or models is a `renderer`. The viewer's appearance follows the framing page: `tower.prefs.get()` and
`tower.prefs.on` read it, and `tower.prefs.set(patch)` asks the framing page to change it, for every page of the
viewer's. A `url` entry's frame gets the colour scheme alone, as `{t: 'scheme', scheme}`.

Every page the tower frames forwards the tower's global keys (⌘K, Escape, the pane chords), with nothing to add:
`/tower.js` sends them, and the tower appends `/frame-keys.js`, which sends keys and nothing else, to every html file
it serves sandboxed. It appends `/frame-picks.js` too, which sends the page's selection as `{ t: 'pick' }` (API 1.170)
and clears it on `{ t: 'unpick' }`: `tower/html` takes it as a `passage` only from a frame showing a worker's file,
only with the token it gives the document that frame holds at its first load (`{ t: 'picks', token }`, which
a document navigated to after it never gets), and a new selection only while the frame holds the focus. A key one of the page's handlers took stays in the page, as does typing in a field: a page that
handles a key (Escape closing its own dialog) calls `preventDefault` to keep it. A renderer that frames pages hears
them as `{ t: 'key' }` messages and runs a global command (`frameCommandOf`, `/lib/keys.js`) only for one from the frame
holding focus; a remote `url` page forwards nothing. What a forwarded key opens (the palette, a dialog) takes focus
from the frame, and Chrome keeps a frame's pointer lock through that: a page that locks the pointer lets go of it on
its window's `blur` (Tower 3D does), so the mouse is free and the next Escape reaches what opened.

Relaying is `tower.relay`'s work. A renderer frames a page in an
iframe sandboxed without `allow-same-origin` and hands it to the relay with what is its own: the entry the page is, its
`select`, `home` and `shelf`, and what to do when the page sets a key in `tower.store`:

```js
const relay = tower.relay(frame, '/shelf/lab/0/index.html', {
  self: { project: 'lab', n: 0 },
  ui: { select: ({ id }) => openWorker(id), home: () => goHome(), shelf: ({ project, n }) => openShelf(project, n) },
  stored: (key) => reread(key),
})
relay.close() // when the frame goes
```

The tower page relays every page it frames; Tower 3D relays the `html` entries it frames, and opens a `renderer` entry
in the tower's own view when framed, else in a new tab.
