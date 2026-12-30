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

- The manifest's `renderers` is described at `/schema`'s `extension.renderers` (`root`, `entry`, `settings`). Anything
  below `root` is served, nothing above, and no file a link takes outside the extension's folder
  ([Extensions](extensions.md)). A renderer is named by the extension's capability, `mine` or `mine.<name>`,
  so one extension may ship several ([Contributing surfaces](extensions.md#contributing-surfaces)).
- The config's `renderers` declares one too, with no extension: `{ "renderers": { "mine": { "root": "<absolute
  folder>" } } }`. Its files are served by their real path too: a link below `root` that leads outside it, to a
  shared folder or a linked `node_modules`, answers `refused`; copy what it needs into `root`. Under the name of an extension's renderer it overrides that renderer's fields, so
  `renderers.mine.settings` in the config replaces the extension's.
- `settings` is your renderer's own configuration, passed through unread; your page reads it with
  `await tower.renderer()`, which answers `{ name, root, entry, available, settings }` and what its `renderer.json`
  declares.
- A renderer is available while its entry exists. `GET /renderers` lists every one.
- A name the core declares (`page`, `week`, `doc`) overrides that renderer's fields as an extension's does: `{ "week": { "settings": … } }`
  keeps its root. No extension may take one of those names.

Use plain paths in module imports. Unless the page supplies its own import map, the tower adds one and can
give renderer modules a `?tower-hash=…` query for immutable caching. You will see it in `import.meta.url`.
Resolve nearby files with `new URL('./asset.svg', import.meta.url)`, which drops the query. Reload the page
if a module revision has expired.

A renderer says where it draws in `renderer.json` at its root, and `GET /renderers` serves what it declares beside its
fields; a renderer with no file declares nothing. The tower page's is `renderers/page/renderer.json`:

```json
{
  "regions": [{ "id": "card.head", "subject": "card", "holds": ["badges", "lines", "verbs", "commands"], "description": "the worker's header" }],
  "kit": ["terminal", "region", "run", "display", "displays", "go", "bus", "toast", "notice", "confirm", "href", "showing", "location", "spawn", "now", "menuArea", "menuButton", "close"],
  "keeps": [],
  "layout": { "card.head": { "lines": 1 } }
}
```

Its keys are those a `Renderer` of `/lib/board.js` carries, each region a `Region` and each layout entry a `LayoutEntry`
(both in `/lib/layout.js`), whose JSDoc says each field. Only `regions` is required.

- `regions`: each place it draws for one subject kind, `<kind>.<place>`, with what it `holds`; `tower extensions
  check` and the table under [Extensions](extensions.md#extensions) are read from them. A region holding views may
  offer only the views that ask for it (`optIn`), a region holding badges only the badges of the folds that ask for it
  (since 2.%NEXT:tower%: `optedBadges`), and a view or a command may leave one (`optsOut`:
  [Views](views.md#views)); its `overflows` are
  [When a region is full](regions.md#when-a-region-is-full).
  Give each place a `short` heading beside its `description`. Mark a region that opens views on any subject
  with `anySubject: true`. Its `presents` can list `palette`, `spawn`, `themes`, `renderers` and `screen` for commands without
  a subject, hire fields, theme choices, rail entries and screen-specific notices. Pass the renderer list from `GET /renderers` with the drawer to distinguish those notices. The library's `placements` uses these declarations
  to group an extension's contributions when a reader opens its details.
- `kit`: what it lends the views it hosts: a view is offered only where the kit holds every member it `needs`
  ([Views](views.md#views)). A renderer that draws subject menus (`subjectMenus` of `/lib/palette.js`) lends
  `menuArea`, `subjectAreaHtml` of `/lib/elements.js`, so a view's rows open their subject's menu on a right-click
  (since 2.188), and `menuButton`, `subjectButtonHtml`, the ⋯ that opens it on a press (since 2.190). A renderer with a
  region over the page (`board.dialog`) lends `close` to the view it holds, which closes it: `viewDialog` of
  `/lib/view.js` does, given to `mountView` as `close` (since 2.193).
- `keeps`: the chords it takes for itself, as the config's `keys` writes them: no extension's default chord takes one.
- `layout`: its own default arrangement of its regions, by region id. The config's `renderers.<name>.layout` lies over
  it, and the viewer's, kept in `tower.store` under `layoutKey(name)`, over both: draw by
  `layoutOf(declaredLayout(board, layout), configured, stored)` of `/lib/layout.js`, `layout` being your own:
  `declaredLayout` lays it over what extensions say of their own (the regions a view opts out of, the defaults of the
  regions they declare). `GET /renderers` serves the config's as `configLayout`, and what is wrong
  with it as `layoutProblems`: pass `usableConfigLayout(renderer)` as `configured`, never `configLayout` itself, so a
  region whose config entry fails is drawn by its default.
- `themeSample`: a module in its root whose `sample()` returns `{ html, bodyClass }`, its own parts on sample data,
  which the tower's theme previews frame with each theme. A renderer without one previews the shared parts alone.
- `themesOf`: another renderer whose themes it draws in, in place of its own (the doc renderer and The Week name `page`).
- `listed: false`: left out of the lists of renderers drawn to the user, for one only opened on a subject. An extension's
  manifest says it too (since 2.87), beside the renderer's `root`.
- `madeFor: "phone"` (since 2.86): sized for a phone's screen. On one, the tower page offers it once, by its `title`
  (since 2.86; its name when left out). Of several that are available it offers the last in `GET /renderers`, so one you
  added comes before one that ships; a viewer who closed the offer isn't asked again, whichever renderer it was.
- `icon` (since 2.115): its glyph on the rail, one of the core's icons by name (`ICON` of `/lib/view.js`) or an SVG below
  its root (`icon.svg`), drawn as a mask in the ink around it. Without one the rail draws a plain page.
- `entry`: the page the file declares for, `index.html` unless set. Two renderers may share a root with different
  entries (`tower3d.lab`, Tower 3D's Lab, is its `out/` with `lab.html`): only the one whose `entry` matches reads the file.

A file that doesn't parse declares nothing, and the renderer serves all the same: `GET /renderers` says why as its
`problem`, and `tower config check` warns.

## A new one

Copy [`examples/extensions/atrium/`](../../examples/extensions/atrium/), a renderer in a few small files of plain
JavaScript with no build: the floors and their workers, live; a worker with its tabs, extensions' included, and its
terminal; extensions' buttons in its header; the new-worker form; light, dark and themes; times, and a stale board
said so. Its README says what each file does and what it leaves out. `atrium` lives in the registry
[tower-commons](https://github.com/RegiByte/tower-commons) as well and leaves the tower at the next major release
([Moving the examples](../migrating-examples.md)).

A renderer that hosts no view needs less. The least is a page that includes `/tower.js`:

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

`/tower.js` documents its every member in its header, after the code it opens with:

```sh
curl -s http://127.0.0.1:4317/tower.js | sed -n '/^ \* tower\.js: /,/^ \*\//p'
```

`renderers/week/` in the checkout is a renderer of this kind grown up, hosting nothing: two files and a stylesheet over
the board, `/stats` and the archives, with no build.

**Its own look, in its place.** Link `/design.css` before any other sheet: it declares the order of the tower's
cascade layers, where a later layer outweighs an earlier one whatever its selectors weigh. Bring your sheet through
`rendererLayer(css)` of `/lib/view.js`, inserted as a `<style>`: it then sits over the design and the tower's elements
and under views' styles and themes. Element defaults (`button { … }`, `a { … }`) go through `componentsLayer(css)`, so
the shared components' classes (`.icon-btn`, `.chip`, `.eyebrow`) still outweigh them. A sheet in neither outweighs
every layer: views can't restyle what it styles, and a theme can't either.

```js
import { rendererLayer } from '/lib/view.js'
document.head.append(Object.assign(document.createElement('style'), { textContent: rendererLayer(myCss) }))
```

**The rules a page starts from.** `/design.css` holds tokens, shared classes and a button's pressed, held and busy
states, and leaves the elements' resting look to the page. The tower's views and the new-worker form are drawn over these,
so bring them, through `componentsLayer`:

```css
*, ::before, ::after { box-sizing: border-box; }
body { margin: 0; background: var(--wall); color: var(--ink); font: var(--fs-l)/var(--body-leading) var(--ui); letter-spacing: var(--body-tracking); }
button { font: inherit; font-weight: 700; font-size: var(--fs-m); color: var(--ink); background: var(--panel-2); border: 1px solid var(--line); border-radius: var(--radius-control); padding: var(--button-pad); cursor: pointer; }
button:hover { border-color: var(--deco); }
button.primary { background: var(--primary); color: var(--on-primary); border-color: var(--primary); border-radius: var(--radius-primary); }
button:focus-visible, a:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
a { color: var(--accent); }
```

The board is the whole system as one value, sent again whenever it changes: its type is `Board` in `/lib/board.js`,
described as JSON Schema by `tower api board`. Each card, conversation, floor, policy and offer carries `actions`,
what can be done to it now, each a `verb` with its `call` when it is a request of the API: `tower.run(callOf(card,
'resume'))`, and `can(card, 'resume')`, of `/lib/board.js`.

**The board is read-only.** Every board `/tower.js` hands out is frozen, and every part a change didn't touch is the
same object as in the board before it: skip work by identity (`board.floors[i] === prev.floors[j]`). A page that wants
the change itself hears it with `tower.onChange`; its shapes are `Change` in `/lib/board.js`.

**Pin the version you wrote against.** `/tower.js?v=2.0` refuses to load into a tower of another major or an older
minor: `window.tower` is never defined and the console says which versions met. A page that names no version moves
with the tower: right for the renderers in the checkout, wrong for yours. `tower.version` is the API version, for a
feature check.

**Say when the board is stale.** `tower.onBoardError((err) => …)` is called whenever there is no live board, with
`err.code`: `config` or `internal` when the tower can't build it, `disconnected` when the tower stopped answering.
`/tower.js` reconnects on its own, and the next board through `subscribe` means it recovered. Until then mark the
board you drew as stale (`boardErrorTitle(code)` in `/lib/cards.js` heads the message), and stop any clock you draw
from it. A framed page gets the same error, relayed.

**Draw what can't run, and why.** The board leaves out `spawn`, `cut` and `shell` while the daemon they need is down;
`whyNot(board, verb)` in `/lib/cards.js` says why, for a control drawn inert with that tip.

## The new-worker form

`/lib/spawn.js` is the tower's own form, in a dialog (`wireSpawn`) or a sheet of yours (`spawnIn`). It needs to know no
extension (since 2.85):

```js
import { spawnSource, wireSpawn } from '/lib/spawn.js'

const form = wireSpawn(dialog, {
  board: () => latest,
  run: tower.run,
  unsent: (words) => tower.call('spawn/unsent', words),
  sign: (floor) => `<b>${floor.name}</b>`,
  shown: () => {},
  started: (id) => show(id),
  toast,
})

const from = await spawnSource(tower, latest, subject)
form.dispatch({ type: 'open', project: subject.project, on: undefined, text: from?.text ?? '', from })
```

The form brings its own look, its padding included, and sizes itself; the dialog around it is yours, and bare, it has
the browser's border and background. An extension's command opens dialogs of its own in your page, which count on your
`dialog` for their look and their padding, so what only the form needs goes on its own dialog, `<dialog class="spawn">`
here:

```css
dialog { padding: var(--sp-2xl); background: var(--panel); color: var(--ink); border: 1px solid var(--line); border-radius: var(--radius-card); box-shadow: var(--shadow-pop); }
dialog.spawn { padding: 0; width: fit-content; max-width: none; max-height: none; }
dialog::backdrop { background: var(--backdrop); }
```

`started` is told as the spawn answers, before the board carries the worker: `subjectAt(latest, 'card:' + id)` finds
nothing yet. Hold the id, say the worker is on its way, and go to it on the first board that has its card.

`spawnSource` reads the text of a markdown or plain text subject, a draft, a note, an answer, and gives nothing for one
with none, on which the form opens empty. The spawn then says what it was started from, so drafts deletes its draft,
and `unsent` hands the words of a form closed without a worker to the extensions that keep them. The palette
(`paletteEntries` of `/lib/palette.js`) lists the collections that ask for it once its context has `itemTitle`, the
`title` of `keptTitles` in `/lib/view.js`, and `traysInOrder` there sorts a floor's trays.

A renderer that passes the drafts client (`drafts`, `draftIo`, `held` and `kept` here, `draftsOf` and `draftTitle` to the
palette) works as before until 3.0.

## Write a theme

A theme is a stylesheet the tower loads into a renderer's pages after the renderer's own sheet and its views' styles.
It restyles a renderer without copying it, so taking a release never touches it.

An extension offers themes by renderer and name (`/schema`'s `extension.themes`):

```json
{ "id": "my-theme", "version": "1.0", "title": "My theme", "requires": { "tower": "2.34" },
  "themes": { "page": { "dusk": { "title": "Dusk", "file": "dusk.css" } } } }
```

An offered theme loads nothing until the config picks it: `renderers.<name>.theme` takes one theme's id,
`<provides>/<name>`. Leave it unset for the renderer's own look. The board lists what is offered
(`board.offeredThemes`, by renderer), so a picker reads the choices from it. The config can also load stylesheets of
its own, by the absolute path of each file, after the active theme: a tweak over it, or a whole theme kept outside any
extension.

```json
{ "renderers": { "page": { "theme": "my-theme/dusk", "themes": ["/Users/you/code/my-tweaks.css"] } } }
```

The bundled [`themes`](../../extensions/themes/README.md) extension offers two, `themes/aqua` and `themes/flamingo`.
[`examples/extensions/harbor/`](../../examples/extensions/harbor/) is one to start from: a palette in both schemes and
in more contrast, rounder corners, and headings in sentence case. It lives in the registry
[tower-commons](https://github.com/RegiByte/tower-commons) as well and leaves the tower at the next major release
([Moving the examples](../migrating-examples.md)).

- **Set tokens.** The palette (`--panel`, `--ink`, `--accent`…), the scales, and the character tokens
  ([Character](library.md#beside-the-library)) are what a theme is for: every renderer, view and element reads them,
  the terminal too (`--enamel`, `--term-fg`, `--ansi-*`). A token keeps its name and meaning within a major.
- **Write the schemes yourself.** A theme that sets the palette sets it per scheme, as `/design.css` does: the
  viewer's choice is `data-scheme` on the root (`light`, `dark`, or none to follow the system), and more contrast is
  `data-contrast="more"` or the system's `prefers-contrast: more`.
- **Selectors beyond tokens are best effort.** The page's classes, its state classes and the elements' `data-slot`
  parts reach what tokens don't, but they are not a contract and may change in any release. Every rule of a theme
  outweighs the tower's, whatever its selector weighs.
- **What the tower hides stays hidden,** and so does what it sets `!important` (reduced motion, a tucked control).
- **The order.** Each theme is imported into a cascade layer of its own, the active one first, then the config's in
  their order, so a later theme outweighs an earlier one. A theme names no layer: the tower wraps it, and the layers'
  names are not part of the API.
- **One file.** The tower serves a theme's stylesheet alone, at its own origin only. A face or a picture it needs goes
  in as a `data:` URL, or is a face the viewer has installed.
- **Live.** A page loads with its themes and follows a change of them as the board says it: `tower.onThemes` tells it
  when the new ones have loaded. An edit to a theme's file shows on the next load.

**A screen's own theme.** The config's `theme` is the tower's; a viewer can draw another on their own screen, kept per
renderer in `tower.store`, through `tower.theme` (`get`, `use`, `follow`, `pick`, `sheet`: the header of `/tower.js`).
A choice no extension offers any more draws the tower's. A document the tower draws in a frame (a markdown file, a
kept item) takes the theme drawn: `frameLook(tower)` in `/lib/design.js` gives its root's attributes and the
stylesheets to link.

Every renderer the tower serves at `/r/<name>/` takes its themes, a renderer of your own included: the tower links
`/renderers/<name>/themes.css`, the stylesheet importing them, into the page it serves, and the board carries each
renderer's themes (`board.themes`, by name) for `/tower.js` to follow. An extension offers a theme to one renderer by
its name, though, and most are offered to `page`: the bundled two are. Put `"themesOf": "page"` in your `renderer.json`
to draw in the page's themes, its offers, its config and the viewer's pick, which `tower.theme` then reads and sets. The
config's keys are then the page's, `renderers.page.theme` and `renderers.page.themes`, and those under your renderer's
own name change nothing.

**A picker.** The core's view `tower/themes`, on the board at `pane` or `dialog` scale, is one: it previews each theme
your renderer can draw, `themesOf`'s included (since 2.88), and picks it for the screen or the tower. Host it as any
view ([Hosting views](views.md#views)). One of your own lists `board.offeredThemes[themesOf ?? name]`, each
`{ id, title, picked }`, and calls `tower.theme.use(id)`, or `follow()` for the tower's. A behaviour rather than a look (a button, a
panel, a line on a card) is an extension's view or command ([Extensions](extensions.md#extensions)), not a theme.

## A copy of Tower 3D

Tower 3D is built from the checkout's sources: it imports the library and the extension clients at run time from the
tower that serves it, a few of its files still import the core's TypeScript by relative path, and its build runs the
checkout's scripts. Copy it as a clone of the tower at the release you start from, kept apart from the
checkout that runs your tower: change `extensions/tower3d/renderer/` there in commits of your own, `npm ci` (it builds
Tower 3D too; `npm run tower3d` builds it again after a change), and declare
`<the clone>/extensions/tower3d/renderer/out` as your renderer's root: it holds the pages, their modules and the models
they fetch (`out/assets/`). Taking an update is checking out the new tag and putting your commits on it.

## Shelf pages

A floor's shelf keeps pages beside its sessions ([config.md](../config.md#shelf)). Three kinds are pages that can read
the board and drive the API:

| Entry | The page |
|---|---|
| `html` | a page in one of the floor's repos, a path relative to the hub, with the files beside and below it |
| `item` | a file kept in one of the floor's collections, `"<collection>/<id>"` |
| `renderer` | a declared renderer, by name, with its `settings` |

A renderer frames each one sandboxed, at an opaque origin, and relays the board and every API request over
`postMessage`: the page includes `/tower.js` and uses it as a renderer would. `tower.framed` is true there, and
`tower.ui(…)` moves the framing page's own view (its members in the header of `/tower.js`); a renderer that hosts no
views ignores `go` and `display`. An `html` or `item` page runs on its own at `/run/<project>/<n>`, a `renderer` at
`/r/<name>/`, both at the tower's origin.

Framed, a `renderer` still reads every file below its root but the hidden ones (a path with a part starting with `.`,
never served): the tower serves them with CORS, so it may `fetch` them and import them as modules at its opaque
origin. An `html` page framed reads the files beside it only as classic scripts, stylesheets and images: shelf files
are served without CORS, which would let any site read them, so a `fetch` or a module import of them fails. A page
that loads its own data or models is a `renderer`. The viewer's appearance follows the framing page: `tower.prefs.set`
asks the framing page to change it. A `url` entry's frame gets the colour scheme alone, as `{t: 'scheme', scheme}`.

Every page the tower frames forwards the tower's global keys (⌘K, Escape, the pane chords), with nothing to add:
`/tower.js` sends them, and the tower adds `/frame-keys.js`, which sends keys and nothing else, to every html file
it serves sandboxed, first after the page's doctype, so it loads before any Content-Security-Policy the page declares in
a `<meta>`. It adds `/frame-picks.js` the same way, which sends the page's selection as `{ t: 'pick' }` and clears
it on `{ t: 'unpick' }`: `tower/html` takes it as a `passage` only from a frame showing a page with a source (a worker's
shown file, or since 2.190 a document by its `doc:` home, as Messages' discussion dialog draws it), with the
token that frame's first document was given (`{ t: 'picks', token }`), and only while the frame holds the focus.
A key one of the page's handlers took stays in the page, as does typing in a field: a page that handles a key (Escape
closing its own dialog) calls `preventDefault` to keep it. A renderer that frames pages hears them as `{ t: 'key' }`
messages and runs a global command (`frameCommandOf`, `/lib/keys.js`) only for one from the frame holding focus; a
remote `url` page forwards nothing. A page that locks the pointer lets go of it on its
window's `blur`, so the mouse is free once a forwarded key opens something and the next Escape reaches it.

Relaying is `tower.relay`'s work. A renderer frames a page in an iframe sandboxed without `allow-same-origin` and hands
it to the relay with what is its own: the entry the page is, its `ui` handlers, and what to do when the page sets a
key in `tower.store`:

```js
const relay = tower.relay(frame, '/shelf/lab/0/index.html', {
  self: { project: 'lab', n: 0 },
  ui: { select: ({ id }) => openWorker(id), home: () => goHome(), shelf: ({ project, n }) => openShelf(project, n) },
  stored: (key) => reread(key),
})
relay.visible(false) // while the renderer keeps the frame hidden; relay.visible(true) once it shows again
relay.close() // when the frame goes
```

A frame kept hidden in its page keeps its document visible, so the page in it learns it from the relay: `tower.visible()`
says whether the page is shown, its document visible and, framed, its frame not kept hidden, and `tower.onVisible(fn)`
is called whenever that changes. A page that plays sound or animates rests while it is false: Tower 3D's music waits
and its frames stop, both going on as it shows again.
