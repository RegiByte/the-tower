---
{
  "reviewed": "2027-01-02",
  "type": "container",
  "name": "Tower page",
  "summary": "The tower page, the renderer / opens by default: projects as floors, sessions as terminals, shells docked as tabs, and each project's shelf.",
  "in": "tower-core",
  "refs": [
    "hub/renderers/page/index.html",
    "hub/renderers/page/page.js",
    "hub/renderers/page/page.js#pageHandlers",
    "hub/renderers/page/kit.js",
    "hub/renderers/page/board.js#boardKit",
    "hub/renderers/page/sidebar.js#sidebar",
    "hub/src/lib-ui/split.ts#elements",
    "hub/src/shared/contribution-regions.ts#drawCount",
    "hub/renderers/page/regions.js#regions",
    "hub/renderers/page/extensions-entry.js#extensionsEntry",
    "hub/renderers/page/view.js#hashOf",
    "hub/renderers/page/view.js#viewOf",
    "hub/renderers/page/page.js#go",
    "hub/tsconfig.page.json",
    "hub/scripts/page-boot.ts",
    "hub/src/shared/items.ts#collectionTrayHtml",
    "hub/src/shared/panel-kit.ts#keepingFocus",
    "hub/src/shared/waits.ts#waitsBeganLine",
    "hub/src/shared/press.ts#pressing",
    "hub/src/shared/toasts.ts#toaster",
    "hub/src/views/card.ts#mount",
    "hub/src/shared/contribution-regions.ts#contributionRegions",
    "hub/src/shared/contribution-regions.ts#regionActionHtml",
    "hub/src/shared/panel-kit.ts#morphPanel",
    "hub/renderers/page/page.js#markSeen",
    "hub/src/shared/fit.ts#lineWidth",
    "hub/renderers/page/page.js#pinIn",
    "hub/renderers/page/page.js#pinChecks",
    "hub/renderers/page/page.js#screenIn",
    "hub/src/shared/settings.ts#screenSection",
    "hub/src/shared/subject-menus.ts#placedKey",
    "hub/src/shared/adds.ts#rankedActions",
    "hub/src/shared/viewer.ts#seenOf",
    "hub/renderers/page/page.js#subjectLeft",
    "hub/src/shared/subject-menus.ts#subjectMenus",
    "hub/src/shared/subject-menus.ts#menuPicks",
    "hub/src/shared/subject-menu.ts#subjectMenu",
    "hub/src/shared/spawn-form.ts#spawnFormHtml",
    "hub/src/shared/action-region.ts#addedButtonHtml"
  ]
}
---
Built to learn from and throw away ([[renderer-is-disposable]]): it draws the board the [[tower-server]] serves and
drives the system through `/tower.js`; no capability lives in it. It is `index.html` and the modules beside it, served as
written and checked by `npm run typecheck` through JSDoc ([`tsconfig.page.json`](ref:hub/tsconfig.page.json)); CI
boots it in headless Chrome over a tower alone ([`page-boot.ts`](ref:hub/scripts/page-boot.ts)), within a budget of
requests and modules ([[count-budgets]]). It targets current WebKit
(Safari 26 and later, which Tower.app's web view is) and Chrome, so its CSS may use what both have shipped, such as anchor
positioning, with no fallback for older engines.

`page.js` composes them: its machine ([`pageHandlers`](ref:hub/renderers/page/page.js#pageHandlers)) with the
executors, the draw, and the clicks, keys and board wired to them. Each pane is a module exporting a factory that
takes what it reads and calls as plain functions and returns what the page composes, its own state closed inside it:
the [`sidebar`](ref:hub/renderers/page/sidebar.js#sidebar), what its terminals share (`screen.js`), the settings, alerts, shells, the archives read for a worker the
board left out, the new-worker form, kept items' titles and the dialogs. What they draw with alike is
`kit.js`, what they read off the board alike [`boardKit`](ref:hub/renderers/page/board.js#boardKit). The rest of the
main pane is views the page hosts ([[ui-model]]): the skyline home ([`tower/skyline`](ref:hub/src/views/skyline.ts#mount))
shows projects as buildings and sessions as lit windows, and welcomes the user on a tower no worker has run on; a
floor's archive, Stats (`tower/stats`), a collection, a shelf entry and every extension's status (`tower/extensions`) are the core's views too, the drafts editor and the Policies panel
their extensions'.

**The sidebar.** Under the brand row, the tally is one line: a lamp and a number for each count above zero (waiting
on you, offered, then each attention of the workers on duty), the words it counts said to a screen reader and, with
what it means, in its tip, which a pointer resting on it or keyboard focus shows; the limits chip sits at the line's
right, a lamp and a dash while nothing has read the limits. The line wraps only when every count and the limits can't
fit on it, so no count is ever hidden. Between the tally and the Floors row, `board.sections` draws every `list` view on the board as a
section that folds to its heading and tally, Waiting first ([[sidebar-regions]]). The row under them is
`board.nav`: an entry per view that asks for the row, Stats and the Learning
center by default, as many in place after any pins as the layout's budget for the row allows and its one line fits, and the rest behind More…, each opening it there and marked while it is open ([`paintNav`](ref:hub/renderers/page/page.js#paintNav), [[sidebar-nav]]). Each project directory links the web page of its origin remote (`GET /origins`). Each floor lists
its workers by crew ([[crews]]), each row with its lamp, callsign, status word
([`statusWord`](ref:hub/src/shared/status-words.ts#statusWord)), time in state, and what extensions add, drawn in the
form the layout picks for `card.row` ([[region-overflow]], [`drawCount`](ref:hub/src/shared/contribution-regions.ts#drawCount));
running subagents hang under it as satellites ([`satellitesOf`](ref:hub/src/shared/subagents.ts#satellitesOf)), one
that ended fading out on a row drawn once (`data-owned`, `sub:<agent id>`). The floors are morphed on each board
([`morphPanel`](ref:hub/src/shared/panel-kit.ts#morphPanel)), each floor, crew, directory and worktree by its id
(`floor:floor:<p>`, `crew:<head's key>`, `dir:<path>`, `wt:<name>`), so focus on a row, a sign or a tray, what is
unfolded and where the list is scrolled hold through boards. The
rate limits fold into one chip naming the tightest limit, whose popover holds each command's limits and, under
them, what extensions draw there (`limits.foot`, [[ui-model]]): the probe that reads them ([[probes]]). The foot's Extensions entry ([`extensionsEntry`](ref:hub/renderers/page/extensions-entry.js#extensionsEntry))
lamps as loud as the loudest extension: a pointer resting on it or a keyboard reaching it lists every extension with
its problems, and a click or a tap opens `tower/extensions` in the main pane, a row of the list opening it on that
extension ([[extensions]]). The rest of the foot, the config's path, folds behind a button at the
entry's right (`<tower-collapsible>`, [[tower-elements]]), folded until the viewer unfolds it, which `tower.store`
keeps per viewer (`side.foot`); the entry stays on the folded line, so a broken extension's lamp shows either way. A floor folds to its sign, which then carries
its waits on you, its offers and its workers lamped by their loudest attention
([`loudest`](ref:hub/src/shared/status-words.ts#loudest)); which floors a viewer folded is view state in
`tower.store`, and a floor never chosen is open while a worker on it needs you. A viewer who has waits flash sees
what waits on them flash, with an arrow at the sidebar's edge to those scrolled out of sight ([[viewer-prefs]]). Every collection a floor declares has
a tray under its workers ([[collection-trays]]). Drafts are the drafts extension's ([[collections]], [[corkboard]]):
a draft starts a worker through the page's new-worker dialog or is submitted to a running one; a view starts a worker
through the same dialog with `kit.spawn` and stays where it is. The dialog draws a choice of runtime only when the
config runs more than one, Claude first and picked, and redraws its runtime part (commands, model, effort) from
`board.runtimes[id]` ([`providerHtml`](ref:hub/src/shared/spawn-form.ts#providerHtml)): a runtime whose list may miss
models it runs takes any model or effort typed and chosen by Enter (the combobox's `custom`), the list as suggestions,
with a note when the id isn't in it ([[opencode]]); the effort's options follow the model. Its
choices (from, runtime, command, model, effort, an extension's field with options) are `<tower-combobox>`es
([[tower-elements]], [`spawnFormHtml`](ref:hub/src/shared/spawn-form.ts#spawnFormHtml)), each named by its own label
through `labelledby`; a field left to its default is empty, its placeholder saying what the default is. Tower 3D draws
the same form. A
gist uses words alone. For a worker outside a working turn, a prompt with no answer begins with `Prompt:`. A
worker whose command never started its runtime says why in its gist, as every renderer draws it (`card.startFailure`), and a failed one what its turn failed with (`card.failure`). A floor's policy offers sit above its workers as its
other asks do ([[policies]], [[attention-list]]). The shell dock starts a shell in any directory of a floor. The
sidebar and the shell dock are each a `<tower-split>` ([[tower-elements]]): the sidebar's width and an open shell's
height are the viewer's, kept in `tower.store` (`side.width`, `shells.height`) once dragged and forgotten on a
double-click, which goes back to the default size the page's markup gives. The hidden sidebar, the drawer, a renderer on the stage and a closed dock turn
the split off.

**The rail** ([[rail]]) is the page's left column, a `<tower-rail>` ([[tower-elements]]) in the `board.rail` region:
Floors, each surface, each renderer listed. Floors is the sidebar above. A surface's `side` view replaces the
sidebar under the brand row while its entry is open ([`surfaces`](ref:hub/renderers/page/regions.js#regions)),
and a renderer (`#r/<name>`) is framed over the sidebar and the main pane, the shell dock
hidden under it (`staged`). The entry open follows the
location ([`paintRail`](ref:hub/renderers/page/page.js#paintRail)); pressed again, it shows or hides the sidebar. The
renderer left last stays alive, hidden, as a worker left does.

**The main pane** shows one value, a `MainView` ([`view.js`](ref:hub/renderers/page/view.js)): a view mounted at a
location, a worker's (`tower/card`) among them, or a worker the page started until the board carries it, drawn as the
skyline. [`hashOf`](ref:hub/renderers/page/view.js#hashOf) names it in the URL hash and
[`viewOf`](ref:hub/renderers/page/view.js#viewOf) reads it back; every way into a view goes through
[`go`](ref:hub/renderers/page/page.js#go), which leaves the view open unless the next is the same place. The page's
machine holds that view beside the board, the viewer's record and the attention state ([[machines]]), and every
handler that sets the view tells attention through [`viewed`](ref:hub/renderers/page/page.js#viewed), so the worker
whose waits ring for nobody is the one on screen while the window has the viewer's eye, and says that worker to the
tower as the page's selection ([[active-viewer]]). Views are mounted in
`#view-host` by [`regions`](ref:hub/renderers/page/regions.js#regions), over the library's view host ([[ui-model]]), with the page's kit, updated on each board
and closed as the location leaves, but for the workers left most recently, kept drawn and hidden
([`CARDS_KEPT`](ref:hub/renderers/page/regions.js#CARDS_KEPT)). A view mounted afresh arrives unseen while the one
left stays drawn, inert, until the new mount settles (`Hosted.settled`: mounted, failed or closed, no timer), so the
pane never shows a view still empty between two places (a thread opened in Messages);
[`display`](ref:hub/renderers/page/page.js#display) places a subject through `/lib/layout.js` onto a view or one of the
page's routes. A worker the page doesn't hold, opened by a link, a hash or a view, is looked up in the floors' archives
(read through [`pastReadsOf`](ref:hub/src/shared/past.ts#pastReadsOf), the page's one reader of them, which the worker card and
Messages share) first: the machine holds it as `looking` until the reads land, at the location asked for last, and any way the viewer
goes meanwhile, the history's Back included, but to that worker, cancels it ([`viewed`](ref:hub/renderers/page/page.js#viewed), [`lookedUp`](ref:hub/renderers/page/page.js#lookedUp)),
so a slow read never takes the viewer back. Found, the page goes to it; not found, the page stays where it is and a
toast says the worker is gone. What the open view shows leaving what the page holds takes the page home, but for a
worker, the view on it stays while it is looked up the same way, after any worker the viewer asked for meanwhile
([`subjectLeft`](ref:hub/renderers/page/page.js#subjectLeft)):
one sent home that started before today, or whose day ended on screen, leaves the board for its archive with its
Resume, and goes home only when no archive holds it or the read fails, which a toast says.

**The page names no extension.** What an extension draws arrives as its views, commands and adds, and what the page
once did for drafts is asked for in general: the new-worker form opens on any text and says what it was started from,
unsent words go to whoever keeps them ([[extensions]]), and collections ask for the palette and their tray's place
([[collections]]).

**A worker's head** ([`tower/card`](ref:hub/src/views/card.ts#mount)) never crops what identifies the worker: its
density follows its own width through a container query, so a grid cell and a narrow window look alike. Its parts
are morphed on each board, so focus on a head button and a selection in its open details stay; its buttons' ids carry
the mount's scope (`<scope>/verb:send-home`), since one worker's head can be mounted in a grid cell and kept in the
main pane at once. The head is a toolbar (design rule 15): its actions slot is marked `data-draw="icons"`, so what
extensions add draws as each act's icon, the label and hint the tip, an act whose manifest names none as its label;
of its own verbs only Resume shows its word, and Send home is a quiet icon. The head button and the page’s Send home command use the shared flow ([[renderer-shared-modules]]) and select the arriving worker on Resume. Under the
head sits one tab row, the shared panels then the worker's showings ([[agent-show]]), drawn by the shared tabs fill in the form the layout
picks among `card.panes`' (`scroll`, `wrap`, `menu`: [`tabsScroll`](ref:hub/src/shared/tab-regions.ts#tabsScroll),
[`tabsWrap`](ref:hub/src/shared/tab-regions.ts#tabsWrap), [`tabsMenu`](ref:hub/src/shared/tab-regions.ts#tabsMenu)).
The row is morphed on each board ([`morphPanel`](ref:hub/src/shared/panel-kit.ts#morphPanel)), the menu form's into
the tabs' row and the adds it makes once, so where the scroll form's strip is scrolled, focus on a tab or on the open
tab's ⋯, and "+n ▾"'s menu open (a `<tower-menu>` opened from that button, [[tower-elements]]) hold through boards. Its ids carry the mount's scope, as the head's do: a tab `<scope>/tab:<view>|<subject>`, a shown tab's area
`<scope>/tab:shown:<card>/<at>` and its button `<scope>/tab/pick:…`, a panel `<scope>/panel:<view>|<subject>`, which
its tab's `aria-controls` names. The tablist owns its tabs from an empty element of its own (`aria-owns`), so it holds
only tabs while the open shown tab's ⋯ and pins are drawn inside it. A row too narrow for the panes' tabs, as a
grid cell with heads hidden is, cuts the panes' labels short rather than pushing the scroller out
of the row.
A worker that runs opens on its terminal and a stopped one on its Brief, unless the viewer chose otherwise in Settings
(Layout, Workers open on: `VIEWER_KEYS.workerOpens`, in `tower.store`): Brief opens every worker that has one on it,
and Last used on the worker tab the viewer last picked (`lastTab`, written only while that is chosen), each where the
worker opens on it, a terminal only while the worker drives. The shared tab row reads the choice
([`tabRegions`](ref:hub/src/shared/tab-regions.ts#tabRegions), its `store`), so Tower 3D's desks follow it too, and
opens no default tab before it is read. A terminal that ends while its tab is open,
picked or not, gives way to the Brief, and pressing Terminal then shows the last screen.

**Regions.** What extensions add to a region the page fills ([`contributionRegions`](ref:hub/src/shared/contribution-regions.ts#contributionRegions))
comes in the ranked order every renderer shares, and a region too full for it overflows in the form the layout picks
([[region-overflow]] owns the rules: ranking, pins, budgets, what is new). The shared fill measures the rows together. The page supplies its layout,
viewer and action handlers. Each region's holds are morphed ([`morphPanel`](ref:hub/src/shared/panel-kit.ts#morphPanel)), what is
new to the viewer (the `fresh` dot and the description "new") and what is tucked (`data-tucked`) drawn into their html
([`regionActionHtml`](ref:hub/src/shared/contribution-regions.ts#regionActionHtml), over the button every renderer draws,
[`addedButtonHtml`](ref:hub/src/shared/action-region.ts#addedButtonHtml), or [`addedIconButtonHtml`](ref:hub/src/shared/action-region.ts#addedIconButtonHtml) in a slot marked for icons), each action by its id
`<place>/act:<subject key>/<action id>#<n>`, its place the region's id under the nearest mount's `data-scope`
(`v7/card.head`, or `card.row` outside any view) and `n` its number among the actions of the same id, so no id
repeats in the document and a redraw keeps an action's focus, its dot and its busy mark. The `menu`
form's slot on a worker's head, holding the nodes ⋯ is made of, is `data-owned` with an id. The fit
reads every region drawn in one frame: untucking them first when they must be measured afresh, reading them, then
writing. It also tucks the view's own controls (`data-tuck`), which the view draws: a view updates its region after
each redraw, so the fit marks them again before the frame is painted. It remembers each item's width while tucked
([`lineWidth`](ref:hub/src/shared/fit.ts#lineWidth)) and forgets the widths when the row's inline size changes,
fonts load or the viewer's text size changes, never on the clock's tick (the pill's time has a reserved width). A
region not drawn is neither measured nor fitted. Tucked items are reached through ⋯, which opens the subject's menu
(below): its payload names the region's place too ([`placedKey`](ref:hub/src/shared/subject-menus.ts#placedKey)),
so the region adds what only it held ahead of the menu's own groups: the actions new as it opened, under New, this
once; the view's tucked controls the menu doesn't list by name, as proxies pressing the original; the tucked badges,
the lines past the budget and the cut text, said as lines that can't be picked; a pin at the end of each row of an
action the head can draw, which pins it there or unpins it with the menu staying open (a press, or ⌥↩ on the row:
`<tower-menu>`'s `pin`, the head's `Pinning.rows`); and a "Pin to the head" submenu for what has no row of its own,
the extensions' lines and which buttons stay on screen. Each pin pins for the viewer
([`pinIn`](ref:hub/renderers/page/page.js#pinIn)), its tip or label saying who pinned it when a
layer below did ([`pinChecks`](ref:hub/renderers/page/page.js#pinChecks)): a read-modify-write of that region's entry in `layout.page`, so a
choice another window made for another region stays. The page reads its layout (`layout.page` in `tower.store`, over
the config's and its `renderer.json`'s) again on every board and every store event. The page shares the extension action runner and dialog with Tower 3D ([[renderer-shared-modules]]). An action is seen once the
viewer runs it or it is drawn in place in a focused window ([`markSeen`](ref:hub/renderers/page/page.js#markSeen)).

**Subject menus.** Every floor's sign, worker row and shown tab is a `<tower-menu-area>` with a ⋯ button, a shown
tab's only while it is open and inside it, before its close: the tab's `role=tab` button names the showing, and its
icons, ⋯ and close sit beside that button in one `.shown-tab`, since a button holds no other ([`regions`](ref:hub/renderers/page/regions.js#regions)). A
right-click, the context-menu key, a long press or the ⋯ opens the page's one `<tower-menu>`
([`subjectMenus`](ref:hub/src/shared/subject-menus.ts#subjectMenus)), filled from `subjectMenu` of `/lib/palette.js`
as the board and the page's open views stand when it opens ([[command-palette]]). A line chosen runs by the runner of
its kind (`MenuPick`'s `t`), one typed table where a kind with no runner fails the typecheck
([`menuPicks`](ref:hub/src/shared/subject-menus.ts#menuPicks)), a palette pick's through the palette's handlers, and
presses as itself: keyed by the subject and the line's id, the subject's areas busy meanwhile ([[press-feedback]]). A
menu never offers what a click on its subject does already ([`subjectMenu`](ref:hub/src/shared/subject-menu.ts#subjectMenu)):
a shown tab's menu has no Open, and goes to its worker's terminal, or its brief once the worker went home, by name; a
collection's line opens every item it keeps (`tower/collection`), whatever view the collection's own kind prefers; a
worker's processes are one line, "End n processes…", which asks through the card's own reap confirm and is offered
only once the worker has stopped, since in a turn or watching its processes are its own work in flight; its earlier conversations are a group of
their own, each by its first prompt on one line. A kept item's row, in a floor's tray or a collection's list, is an
area with no ⋯ of its own: the views draw it through the kit's `menuArea`, which the page lends as `subjectAreaHtml`
([`mountKeptTray`](ref:hub/src/shared/items.ts#mountKeptTray)); its menu has the file in Finder and the editor, the item
in a browser tab, and Delete…, which asks with the item's headline (`titles/collection/<project>/<collection>`). An
item an extension contributes has neither its file (it is read from the extension's folder) nor Delete…, and an owned
collection's items have no Delete…, since the tower refuses both deletes. The item view's head and Tower 3D's kept reader follow the same rule
([`keptFile`](ref:hub/src/shared/items.ts#keptFile), [`deletable`](ref:hub/src/shared/items.ts#deletable)). A
collection's tray button is its collection's area the same way (`tray:collection:<p>/<id>`), with no ⋯ either: its menu has
every item (`tower/collection`), its folder in Finder and the editor once it holds an item of its own
([`keptFolder`](ref:hub/src/shared/items.ts#keptFolder): the first write makes it), and extensions' actions on the collection. A
document (`doc:` by its home, `doc-copy:` in a worktree) has a menu too: the document in a browser tab (markdown in
`/r/doc/`, anything else at its read), its file in Finder and the editor where the board holds its floor's dir, and
extensions' actions. A document, a showing, a kept item and a checkout file whose type two views draw add an "Open with" group, its write run
through the menu's `call` ([[ui-model]]). A document drawn alone, in the main pane, has a head with its name and that ⋯
([`docHeadHtml`](ref:hub/src/shared/view-item.ts#docHeadHtml)), drawn through the kit's `menuButton`, which the page
(and Tower 3D, [[tower3d]]) lends as `subjectButtonHtml`; Messages' dialog hides that head, since its own bar draws the same ⋯ ([[comms-view]]). A
message (`message:<n>`) has a menu too, though the board never holds one: Messages publishes each message it draws on
the page's bus ([`messageSubject`](ref:hub/src/shared/subjects.ts#messageSubject)), the menu reads it from there
(`MenuContext.held`), and offers its markdown as written onto the clipboard, then extensions' actions on it. A
checkout file (`file:<card>/<repo>/<path>`) the view that opens it publishes on the bus the same way has one: its file in
Finder and the editor and its path copied, from the builders a shown file's lines use, "Open with", then extensions'
actions; a file key nobody publishes has none. A worker the board left out, exited before today and read from its
floor's archive, keeps its menus and its showings' as the board's workers have them: the page hands the menu its
[`subjectOf`](ref:hub/renderers/page/page.js#subjectOf) as `MenuContext.held`, which finds the archived card, and
`subjectMenu` looks there for a `card:` or `shown:` key's worker the board doesn't carry; its open tab's pins read the
menu with the card the tabs draw held ([`tabRegions`](ref:hub/src/shared/tab-regions.ts#tabRegions)). A
menu's line ids are each its own, and `subjectMenu` throws on two alike. Their ids follow the id rule: `sign:floor:<p>`,
`row:card:<id>`, `<scope>/tab:shown:<card>/<at>`, each ⋯ its place's `/menu`. The open shown tab draws, before its ⋯, what
its layout pins in `shown.tab` of its menu, an extension's command or one of the menu's own lines run as the menu
runs it ([[region-overflow]]), a file's Finder and editor among them as its `reveal` and `edit` lines, but a link's tab no `out`, its name's ↗ saying it opens outside already, and the menu's "Pin to the tab" submenu pins or unpins any of them through
[`pinIn`](ref:hub/renderers/page/page.js#pinIn), a check closing the menu so the tab is drawn again with it. A worker row's
menu pins its extensions' lines into `card.row` the same way ("Pin to the row"); the row holds no actions to pin. A worker's
head has no ⋯ of its own beside the subject menu: its region's ⋯ is the subject menu. Every region the page's
`renderer.json` labels can be kept on screen or in the menu only ([[region-overflow]]): the extensions' buttons on a
floor's sign, a floor, a worker's row and head and beside a showing's tabs, a floor's trays, and the groups of the page's
own buttons declared as regions holding nothing (`floor.dirs`, `floor.shelf`, `card.row-verbs`, `card.head-verbs`, the
last tucking the head's `data-tuck` controls whole). `card.row-verbs` is a stopped worker's resume, an icon in its row's
head beside the ⋯, so it never covers the row's badges: shown while the pointer or the focus is on the row (on a screen
with no hover only the focus, since a tap selects the card and the bar has it), and left to the bar on the selected card; its let go is in the ⋯. The viewer chooses in the settings dialog's "Buttons on screen" (its Layout tab, [[viewer-prefs]]) and
in a "Show on screen" group at the end of a Pin to… submenu, the menu's written by
[`screenIn`](ref:hub/renderers/page/page.js#screenIn) to their layer of the layout, both through
[`withOnScreen`](ref:hub/src/shared/layout-choices.ts#withOnScreen). A floor's asks and every region's badges always stay, and a floor set to Menu lists the views its section opens in its ⋯. A ⋯-opened menu is anchored to its button, which the SDK
closes it on losing: the floors' and the tab row's morphs keep a row's, a sign's or a tab's ⋯ through boards, so a
board drawn while the menu is open leaves it open where it was.

**Frames** that run a floor's own page (a shelf `html` or `renderer` entry, an `html` item, a shown file) are
sandboxed at an opaque origin and granted `clipboard-write`, so a copy button inside works framed; a `url` frame may
also read the clipboard. Keys pressed in any frame but a `url` one reach the page's keymap, its global commands alone
([[keymap]]).

**Accessibility.** The page is the tower's accessible renderer: Tower 3D's pointer-lock walk can't be. Every worker is
a link to `#<id>`, the selected one `aria-current`. The pane tabs are an ARIA tablist, the terminal is `inert` while
another pane lies over it, and redraws give focus back to the control that had it
([`keepingFocus`](ref:hub/src/shared/panel-kit.ts#keepingFocus)), one inside a `tower-*` element by the element's id. Presses that ask the tower something stay busy until
the reply ([[press-feedback]]); the toast stack is a polite live region, and another says a line for each wait that
begins ([`waitsBeganLine`](ref:hub/src/shared/waits.ts#waitsBeganLine)). It holds at 200% zoom and at the largest
text size: narrow, the sidebar hides beside the rail and opens as a drawer over the main pane. On a narrow, coarse-pointer screen (a phone) it offers once, by its `title`, the renderer
whose `renderer.json` says `madeFor: "phone"`, the last listed when several do, a notice whose close is
kept per screen ([[renderers-in-config]]); it never sends a phone there on its own.
