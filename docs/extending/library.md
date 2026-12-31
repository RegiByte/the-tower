# The library

The library is what code outside the core builds on: the modules at `/lib/<module>.js`, each a file of `src/lib/` that
names what it re-exports and holds nothing else. [Every name](library-names.md) is listed with its module and what it
is. One line works everywhere, so a module an extension's server and client share can use it:

```js
import { esc } from '/lib/words.js'
```

- **In a browser** it is a URL. A page gets one instance of each module however many modules import it.
- **In an extension's server code** the tower's resolve hook maps the prefix to the same source it runs. A name the
  library doesn't hold fails at import, listing the modules it has.
- **In an extension's `.ts` client** the tower's bundling leaves the import as it is, the URL a browser loads.
- **In a bundler or an editor** it is a tsconfig path, which [`tower types`](#types-outside-the-checkout) writes.

Only `/lib/` is contract. A file's path under `src/`, its URL under `/shared/` or `/src/`, a file under `.tower/types/`
that isn't a library module's, and anything else a checkout lets you reach can change in any release. A name not in
the library joins it as a minor the day something uses it.

| Module | Runs | For | What it holds |
|---|---|---|---|
| `/lib/board.js` | generic | authors | the board's types and pure readings of it: subjects, what is offered and its calls, crews, checkouts, each command's limits, each extension's settings |
| `/lib/extension.js` | server | server | server code's types (Start, ctx, folds, parts, the shape of tower/config), API errors, and checking a spawn's fields |
| `/lib/modules.js` | server | server | a page's tags and module scripts read, and its module scripts bundled as one graph from files reached through your own `place` and `read` |
| `/lib/words.js` | generic | authors | text: escaping, plurals, spans, times, tags and item titles |
| `/lib/view.js` | browser | authors | a view's types and chrome, the cascade layers a renderer's and a view's CSS go in, the clipboard, panels drawn and kept, controls pressed, files and items, icons, highlighted code |
| `/lib/markdown.js` | generic | authors | markdown as safe html, and its stylesheet |
| `/lib/diff.js` | generic | authors | a line diff of two texts, and what a permission writes drawn as one, with its stylesheet |
| `/lib/machine.js` | generic | authors | the loop machines run on, and held reads |
| `/lib/time.js` | generic | authors | crons and periods: slots and their words |
| `/lib/files.js` | generic | authors | media types, a floor's checkouts and repo names |
| `/lib/keys.js` | browser | authors | the keymap: commands, chords and their labels |
| `/lib/mentions.js` | browser | authors | the workers and channels a composer suggests on `@` and `#`, offered in its menu |
| `/lib/morph.js` | browser | authors | new html morphed into an element, keeping the nodes it still describes and the nodes others own |
| `/lib/elements.js` | generic | authors | the html of the tower's elements (`/lib-ui/`): a combobox, a choice, tabs, the subject menu and a subject's place to open it |
| `/lib/design.js` | generic | authors | palettes, type, the terminal theme, the sky |
| `/lib/cards.js` | generic | renderers | a worker and a floor in words: status, health, duty, waits, rings, tidy, worktrees, limits |
| `/lib/layout.js` | browser | renderers | regions, contributions ranked and fitted, views picked, locations and display |
| `/lib/brief.js` | browser | renderers | a worker's brief |
| `/lib/changes.js` | browser | renderers | the Changes panel, its reads and its line picking |
| `/lib/stats.js` | generic | renderers | the Stats panel and its words |
| `/lib/extensions-panel.js` | generic | renderers | the Extensions panel: every extension the tower found, its state and problems |
| `/lib/terminal.js` | browser | renderers | a browser terminal: face, size, keys, the view machine, a shell's stream |
| `/lib/spawn.js` | browser | renderers | the new-worker dialog and its form |
| `/lib/answer.js` | browser | renderers | the form that answers a waiting worker: what it asks, the answer sent, refusals in words, its look |
| `/lib/attend.js` | browser | renderers | what a viewer is told about waits |
| `/lib/settings.js` | browser | renderers | the settings sections, for a popover or the settings dialog |
| `/lib/palette.js` | browser | renderers | the command palette |
| `/lib/chrome.js` | browser | renderers | toasts, tooltips, the confirm dialog, popovers closed by a press in a frame and an Escape passed out of one |
| `/lib/viewer.js` | browser | renderers | what a viewer keeps, and their appearance |
| `/lib/history.js` | browser | renderers | a renderer's place in the tab's history: each screen as the viewer left it, sheets as entries |
| `/lib/capabilities.js` | generic | renderers | what the tower can teach, as tips |
| `/lib/client.js` | browser | renderers | window.tower's types, the /tower.js client |

Each module says where it runs. **generic** code runs anywhere (data, words, html as strings); **browser** code uses the
platform's APIs; **server** code uses node's. `/lib/extension.js` and `/lib/modules.js` are lent to node and not served to browsers: a browser
that loads one gets an error saying so, and a client takes its types with `import type`, which leaves no import behind.

**Versioning.** The library has no version of its own: `API_VERSION` is it, and `requires.tower` or a renderer's
`/tower.js?v=` covers it. `test/served-exports.json` lists each module's runtime and its names with the minor each
arrived in; the declarations `tower types` writes carry `@since` where the source says one. Adding a name is a minor.
In the tower's checkout between releases, a new name's `since` is pending, the major then `.%NEXT:tower%`: the tower
reads it as the number the next release gives it, and the declarations `tower types` writes carry that number.
Removing, renaming or changing the meaning of one is a major, after a deprecation: the name stays as an alias marked
`@deprecated`, naming its replacement, until that major. A name marked `@provisional` has met one consumer: it may
change in a minor, with a line in the release's notes saying what to use, and is never removed without a replacement
before a major; a second consumer promotes it for good. A member can be provisional in a stable type (`until` of
`Loop`, `/lib/machine.js`). `npm test` holds the tower to the list, and `npm run served:update` rewrites it for a
change you meant (commit it).

The rules a renderer keeps when it draws:

- **Markdown:** draw Claude's answers, prompts and anything a worker wrote with `markdownHtml` of `/lib/markdown.js`,
  never a markdown library's own `parse`: those words can carry what a web page Claude read put in them, and your
  renderer runs at the tower's origin, which holds every verb. `markdownKept` is the same, kept for text drawn again on
  every event. `documentHtml` keeps a file's raw HTML and scripts, so frame its html without `allow-scripts`.
- **The clipboard:** `copyText` or `copyTelling` of `/lib/view.js`, never `navigator.clipboard`: a tower reached by a
  name of the config's `hosts` over plain http is no secure context, and the clipboard API is undefined there.
- **Tips:** a renderer that draws any of the library's views calls `watchTips(document)` of `/lib/chrome.js` once: the
  views explain their controls with `data-tip`, and the settings popover stays hidden until it is placed. A tip stands
  below its element unless only above has room; `data-tip-side="top"` on the element or around it stands it above, and
  `data-tip-side="bottom"` keeps it below inside one that says `top`.
- **Frames:** a key pressed in a frame never reaches the page around it. A dialog or popover holding a frame of the
  tower's origin calls `passEscapeOut(frame)` of `/lib/chrome.js` once per frame, so an Escape inside closes it as one
  pressed beside the frame does. A native `<dialog>` opened with `showModal()` is asked to close (`requestClose()`, since
  2.91), so one whose `cancel` you prevent stays open, as does one whose key your own handler takes.

**Redrawing.** `morph(el, html)` of `/lib/morph.js` makes `el`'s children what `html` describes and keeps every node
that still matches, so text typed, a caret, a selection, focus and scroll survive; `morphPanel(el, html)` of
`/lib/view.js` morphs only when the html changed and gives focus back to a control the morph had to make anew. Nodes
are matched by id, then by tag and position: give an id to a node that must stay itself while its siblings come, go or
move. A mark, plain html a pure render can emit, keeps the morph off what other code writes:

- `data-owned`: a node another piece of code fills (a region you mount, a frame, a terminal) is left whole.
- `data-owned="children"`: its attributes are updated and its children left.
- `data-owned="attributes"`: a node your html draws that other code writes attributes on (a UI SDK trigger's ARIA and
  CSS anchor). The morph sets the attributes the html names, keeps the rest, and morphs the children. It keeps an
  attribute your html stops naming too, so draw a changing one with a value every time (`aria-disabled="true"` and
  `"false"`), and leave out what the other code writes (no `style` on an SDK trigger).

Ids inside a node owned whole or by its children take no part in matching, and an owned node without an id matches
only a new owned node. An attribute your script writes onto a node the html draws is gone on the next redraw: render it
into the html or mark the node (decision `drawn-or-owned`). The library's own writers already hold: a control
`pressing` marks stays `aria-busy`, and a shown tip stays its control's `aria-describedby`.

Spell each id with `domId(place, key)` of `/lib/morph.js`, as the tower's views do (its doc gives the rules): `key` comes
from your data, never a position, and a view that can be mounted twice at once puts `ctx.scope` first in `place`
([Views](views.md#views)). Find an element by its id with `getElementById`, and never parse an id back into data: read
it from a `data-` attribute.

## The tower's elements

`/lib-ui/<module>.js` is the library's half for what a page draws as a tag: importing a module defines its `tower-*`
elements, which build their own parts inside themselves, with the keyboard, focus, placement and dismissal of the UI
SDK (`@ui-sdk/web`, pinned at an exact version). A library module that draws an element defines it as you import it
(`/lib/settings.js`, `/lib/brief.js`, `/lib/spawn.js`, `/lib/view.js`). For a tag you draw yourself, import its module
once, from your page or your extension's client, then draw the tags as html, through `/lib/elements.js` where it has a
helper:

```js
import '/lib-ui/combobox.js'
import { comboboxHtml } from '/lib/elements.js'

host.innerHTML = comboboxHtml({ place: 'my-form', name: 'model', label: 'Model', value: 'opus', options: [{ value: 'opus', label: 'Opus' }, { value: 'haiku', label: 'Haiku' }] })
host.addEventListener('valuechange', (e) => keep(e.detail.value))
```

A sandbox (`npm run sandbox -- up`) serves `/r/playground/`: every element and shared behavior drawn from fixtures in
each theme and scheme, with `window.playground` for a script (`renderers/playground/playground.js`).

- **The contract is the outer tag:** each `tower-*` element's attributes, properties, events and states, in the table
  below. The `ui-*` elements it builds inside itself are implementation, which any SDK pin may change: don't write
  them, select them or style them.
- **A render writes attributes.** Properties are for what no render holds: `items` of a menu, set as it opens, and the
  SDK's controller at `api`.
- **Mark it `data-owned="children"`.** The morph then updates the element's attributes and leaves the parts it built.
  The element writes no attribute on itself; what it shows of its own state is a custom state
  (`tower-menu-area:state(open)`). A `<tower-menu-area>` is not owned: its children are your row.
- **Your button inside** a `<tower-popover-button>`, `<tower-toolbar-button>` or `<tower-collapsible-button>` is marked
  `data-owned="attributes"`, since the SDK writes on it; one without the mark throws.
- **Events bubble** from the element, so a view listens on its own host, and checks `e.target` where elements nest.
  `preventDefault()` on a change refuses it. An element that holds others (a dialog, a drawer, a popover, a collapsible,
  tabs) hears theirs too: a menu inside a `<tower-dialog>` closed by Escape fires an `openchange` that bubbles through
  the dialog, and a listener there that reads it as the dialog's closes the dialog with the menu. Its own listener
  reads `e.target === dialog`; leave the event to bubble rather than stopping it at the inner element, since a view or
  a renderer above may be listening for every one (the playground's `menu-in-dialog` scene). The check comes before
  any `preventDefault()`: the cancel of an event bubbled from inside is handed back to that element, so a listener
  that refuses the menu's closing as if it were the dialog's keeps the menu open.
- **A value written back is quiet.** Keep what `valuechange` (or `openchange`, `sizecommit`) reports, in `tower.store`
  when it is the viewer's, and render it back as the attribute, which applies with no event.

What to draw for what (the helpers are `/lib/elements.js`'s):

- **One of many, filtered:** `comboboxHtml`, a `<tower-combobox>` whose id is `domId(place, name)`. While its list is
  open, Enter chooses and never reaches the form. A label holding more than words is drawn apart, with an id, and named
  in `labelledby`.
- **One of a few:** `choiceHtml`, a `<tower-choice>`; `attrs` carries your own mark to find it by.
- **Tabs that keep their panels:** `tabsHtml`, a `<tower-tabs>`; fill each panel through `panel(value)`.
- **Worker card regions:** `contributionRegions(deps)` and `tabRegions(deps)` of `/lib/view.js` (since 2.184)
  supply `fills.contributions` and `fills.tabs` to `viewHost`. Include `componentsLayer(contributionsCss)` and
  `rendererLayer(tabRegionsCss)`. Share one instance of each across mounts so the rows measure together and
  the subject menu can find each region's actions.
- **The subject menu:** draw `subjectMenuHtml()` once per page, outside anything that redraws, and wrap each subject's
  markup with `subjectHtml(place, key, label, row)` (or `subjectAreaHtml` and `subjectButtonHtml` apart).
  `subjectMenus(menu, deps)` of `/lib/palette.js` (since 2.184) wires the element once. Supply board and
  open-view readers, the groups and pins beside each subject, and the runners for picks. Its `runLine(key, id)`
  runs a pinned line against the current board. To draw your own menu, on
  `payloadchange`, set the menu's `items` for `detail.value`, the subject's key, from `subjectMenu(board, key, context)`
  of `/lib/palette.js`, which says what the core's subjects offer; on `action`, and `checkedchange` for a checkbox,
  run `detail.value`.
- **A menu of your own:** `menuHtml(id)`, filled with `items` and opened with `openAt`; for a list to choose from, draw a
  menu, not a popover of buttons. A `<tower-menu-button for="<menu id>">` around your own `<button>` opens it from that
  button: mark the `<tower-menu-button>` `data-owned="children"` and change the button's text by hand.
- **A popover:** `popoverHtml(id, label, place)` once, its `body` filled like any part of your view, and your button
  wrapped by `popoverButtonHtml(id, button)`. With no button, `openAt(anchor)` opens it beside an element or a
  selection's place; set `initial-focus="none"` to leave the focus and the selection where they are.
- **A dialog or a sheet:** `<tower-dialog>`, or `drawerHtml(label, side)` for a `<tower-drawer>`; fill its `body`.
- **A row of buttons as one tab stop:** `toolbarHtml(label)`, each button through `toolbarButtonHtml(button)`. It wraps
  where it is narrower than its buttons: give it a `max-width`.
- **A part that folds away:** `<tower-collapsible data-owned="children">`, its last element child the panel, a
  `<tower-collapsible-button>` around your button in the part that shows. It moves its children into its parts at
  connect: redraw each part by its id.
- **Two panes:** `<tower-split>`, its first and last element children the panes, moved into its parts at connect: give
  it a size, give each pane an id and redraw into it on its own (`morphPanel(pane, html)`). On `sizecommit`'s `null`,
  forget the size kept.
- **Markdown written in place:** `<tower-markdown-editor data-owned="children">`, drawn once with its first text: read
  `detail.value` on `input` to save, and set `value` only to replace the text with another. Its toolbar's tips show
  through `watchTips`.
- **Pan and zoom:** `<tower-zoom>` around one element sized by itself; it draws its own bar of controls (zoom, fit, 100%, rotate, reset) under it.
- **A field above a phone's keyboard:** call `followViewport(document.documentElement)` from `/lib-ui/viewport.js`
  once (since 2.191). The root then holds `--visual-viewport-height`, `--visual-viewport-top` and
  `--keyboard-inset`, and `data-keyboard` while the keyboard is open: a layer fixed to the screen that holds a field sits
  at `top: var(--visual-viewport-top, 0px)` with `height: var(--visual-viewport-height, 100dvh)`, so its foot meets the
  keyboard. `<tower-dialog>` drawn as the whole screen reads them while the keyboard is open.

```js
import '/lib-ui/split.js'

host.innerHTML = `<tower-split data-owned="children" label="list width" default-size="18rem" min="12rem" max="calc(100% - 20rem)"><nav>…</nav><article>…</article></tower-split>`
const split = host.querySelector('tower-split')
const kept = await tower.store.get('my-view.list')
if (typeof kept === 'number') split.setAttribute('size', `${kept}px`)
split.addEventListener('sizecommit', (e) => e.target === split && tower.store.set('my-view.list', e.detail.value))
```

<!-- lib-ui: generated by `npm run served:update` from each /lib-ui/ module's `elements` -->
| Element | Attributes | Properties | Events | States |
|---|---|---|---|---|
| `<tower-choice>`, `/lib-ui/choice.js` | `options`: The options, as JSON: each `{value, label, tip?, icon?, disabled?, data?}`. `label` is its words, `icon` the html of a mark drawn before them (an `<svg>`), `tip` written as the item's `data-tip`, and each key of `data` written on the item as a `data-<key>` attribute, for a page whose wiring reads a pressed item.<br>`value`: The value of the option chosen; absent, none is. Written back from `valuechange`, it is applied with no event.<br>`label`: Its accessible name.<br>`name`: The name its value submits under in a form.<br>`disabled`: No option can be focused or chosen, and it submits nothing. | `value`: The value of the option chosen, or null.<br>`api`: The SDK's segmented control controller. | `valuechange`: `detail.value`: the value chosen, by a press (`detail.reason` `item-press`) or a key (`list-navigation`). `preventDefault()` refuses it. A key fires no `click`, so a page reads a viewer's choices here. | none |
| `<tower-collapsible>`, `/lib-ui/collapsible.js` | `open`: Present while it is unfolded: where it starts, and live. A render that writes it follows `openchange`, as a viewer folds and unfolds it. | `open`: Whether it is unfolded. Setting it folds or unfolds it and fires no `openchange`. | `openchange`: `detail.value`: whether it unfolds or folds, `detail.reason` why (`trigger-press`, `find-in-page`). `preventDefault()` keeps it as it is. One fired by an element inside it (a menu, a combobox) bubbles through it too: a listener on it checks `e.target` to hear its own alone, and before any `preventDefault()`, which would refuse the change of the element inside too. | `open`: While it is unfolded. |
| `<tower-collapsible-button>`, `/lib-ui/collapsible.js` | none | none | none | none |
| `<tower-combobox>`, `/lib-ui/combobox.js` | `options`: The options, as JSON of the SDK's `ListData`: items (`{value, label, keywords?, disabled?}`), groups (`{type: 'group', label, items}`) and separators. They may change while the list is open; the selection and the highlight stay on their items.<br>`value`: The value of the option chosen; absent, none is. Written back from `valuechange`, it is applied with no event.<br>`name`: The name its value submits under in a form.<br>`label`: The visible label that names it.<br>`labelledby`: The id of an element elsewhere on the page that names it, for a label that holds more than words: set, it draws no label of its own.<br>`placeholder`: The text the empty box shows.<br>`empty`: What the list says when no option matches.<br>`disabled`: It can be neither focused nor changed, and submits nothing.<br>`required`: A form will not submit until an option is chosen.<br>`custom`: Text typed is chosen too, by Enter (⌘↵ too): typing highlights no option, so Enter takes the text, the option an arrow key moved to, or the one labelled exactly the text, and on an empty box none; emptying the box chooses nothing until then, and leaving the box without choosing still shows what was chosen. | `value`: The value of the option chosen, or null.<br>`open`: Whether the list is open.<br>`api`: The SDK's combobox controller. | `valuechange`: `detail.value`: the value chosen, null when the text was cleared; `detail.reason` why. `preventDefault()` refuses it.<br>`openchange`: `detail.value`: whether the list opens or closes, `detail.reason` why. `preventDefault()` keeps it as it is. | none |
| `<tower-composer>`, `/lib-ui/composer.js` | `placeholder`: The prompt and accessible name of the text box.<br>`label`: The action button label, by default Send. The send key beside it names the action in its words: `⌘↩ to send`.<br>`allow-empty`: Sending with no words and no items is allowed too, as in a form whose prompt is optional. @since 2.193<br>`chars`: Space-separated triggers for a tower-trigger-menu around the text box. Set at mount.<br>`disabled`: Prevent sending while the host is busy.<br>`held`: Why sending is held, said beside Send in place of the send key and naming why Send does nothing. Remove it to allow sending. | `items`: The values drawn by the host in slot="items", in order. A button there with data-preview-src opens that image in a dialog named by its title.<br>`box`: The textarea, for focus, input and draft restoration.<br>`tools`: Where `composerTools` mounts the `composer.tools` region, beside Attach. @since 2.201<br>`draft`: The draft its tools write, set by `composerTools`, which `insertText` finds it by. @since 2.201 | `attach`: detail is the File[] picked, pasted or dropped for the host to accept and draw.<br>`send`: detail is {text, items}, the words and a snapshot of the items. The host decides how to send them. | none |
| `<tower-dialog>`, `/lib-ui/dialog.js` | `label`: Its title, drawn at its top, which names it to a screen reader.<br>`size`: `fit` for a short question (a confirm): narrower, and as tall as its content up to the window. Unset, it is sized for reading beside an index. | `open`: Whether it is open. Set it to open or close it: opened, it takes focus itself, Tab going on to its body; closed, focus goes back to where it was.<br>`body`: The element it shows: put its content here. It fills the dialog under the title and scrolls inside it when its content is taller. | `openchange`: `detail.value`: whether it opens or closes, `detail.reason` why (`escape-key`, `outside-press`, `close-press`). `preventDefault()` keeps it as it is. Setting `open` fires none. One fired by an element inside it (a menu, a combobox) bubbles through it too: a listener on it checks `e.target` to hear its own alone, and before any `preventDefault()`, which would refuse the change of the element inside too. | none |
| `<tower-drawer>`, `/lib-ui/drawer.js` | `label`: Its title, drawn at its top, which names it to a screen reader.<br>`side`: The edge it comes from: `bottom`, the default, `top`, `left` or `right`. A bottom or top sheet is as tall as what it holds, at most most of the window; a side one is the window’s height. | `open`: Whether it is open. Set it to open or close it: opened, it takes focus itself, Tab going on to its body; closed, focus goes back to where it was.<br>`body`: The element it shows: put its content here. It fills the sheet under the title and scrolls inside it when its content is taller; a drag that starts on it scrolls it first, then moves the sheet. | `openchange`: `detail.value`: whether it opens or closes, `detail.reason` why (`escape-key`, `outside-press`, `swipe`, `close-press`). `preventDefault()` keeps it as it is. Setting `open` fires none. One fired by an element inside it (a menu, a combobox) bubbles through it too: a listener on it checks `e.target` to hear its own alone, and before any `preventDefault()`, which would refuse the change of the element inside too.<br>`opened`: It opened, however: its `open` set, or the viewer. Bubbles, so a renderer hears every drawer a view opens inside its own element, as one with history gives each an entry of its own. @since 2.77<br>`closed`: It closed, however: its `open` set, or the viewer (Escape, a press outside, a swipe). Bubbles. @since 2.77 | none |
| `<tower-fields>`, `/lib-ui/fields.js` | `subject`: Required: the key of the subject whose fields it draws (`card:<id>`, `floor:<project>`, `tasks.task:floor:lab/T-12`). Live. | `fields`: The fields it drew last, as `fieldsAt` reads them: empty while no extension publishes one about its subject. | none | `empty`: While no extension publishes a field about its subject: it draws nothing and takes no room. |
| `<tower-listbox>`, `/lib-ui/listbox.js` | `options`: The options in order, as JSON: each `{value, label, html?, disabled?}`, or `{heading}`, which names the options after it up to the next heading. `label` is the words typing finds and, without `html`, what the option shows; `html` is the markup the option shows instead, written as given, so its text is what a screen reader reads.<br>`value`: The values chosen, as a JSON array of strings; with `multiple` any number, else at most one. Written back from `valuechange`, it is applied with no event.<br>`label`: Its accessible name.<br>`multiple`: Several options can be chosen.<br>`disabled`: No option can be focused or chosen. | `value`: The values chosen, as an array of strings.<br>`api`: The SDK's listbox controller: `focus()` puts focus on the option that holds the list's Tab stop.<br>`reveal`: `reveal(value)`: scrolls the option of `value` to the middle of the list, focus staying where it is.<br>`focusOn`: `focusOn(value)`: puts focus on the option of `value`, which takes the Tab stop, scrolled into view. | `valuechange`: `detail.value`: the values chosen, an array with `multiple`, else one value or null; `detail.reason` why (`item-press` for a press, Space or Enter, `list-navigation` for keys that choose as they move, Shift ranges and Ctrl or ⌘ with A). `preventDefault()` refuses it.<br>`highlight`: `detail.value`: the option focus moved to, and `detail.index` its place among the options. | none |
| `<tower-markdown-editor>`, `/lib-ui/markdown-editor.js` | `value`: The markdown it starts with; a new value written later replaces the text, as `value` set does.<br>`placeholder`: What it shows while it is empty.<br>`readonly`: Present, the text can be read, selected and searched but not changed.<br>`label`: Its accessible name. | `value`: The markdown as it is now. Set, it replaces the whole text and fires no `input`; its undo history starts afresh, as a text field does.<br>`appendText`: `appendText(text)`: adds text at the end as one undoable edit, firing `input` and leaving the selection in place. Does nothing when readonly.<br>`focus`: `focus()`: moves the focus into the text, where its caret was. | `input`: Each change the user makes, `detail.value` the markdown after it.<br>`change`: The focus leaving it after the user changed it, `detail.value` the markdown then. | none |
| `<tower-menu>`, `/lib-ui/menu.js` | `id`: Required: the name its buttons and areas give in `for`.<br>`modal`: `pointer`, the default: a press outside closes it and goes no further. `true` also makes the rest of the page inert; `false` lets the press through.<br>`loop`: Arrow keys wrap from the last item to the first.<br>`presentation`: `auto`: a sheet from the bottom of a small touch screen, a popover elsewhere; `sheet`: always a sheet. | `items`: What it offers, as the SDK's `MenuData`: items (`{value, label}`), groups, separators, checkboxes, radio groups and submenus. Set it on `payloadchange`. An item's, checkbox's or radio item's `hint`, the tower's own, describes it whole to a screen reader without naming it, and shows where the viewer reads hints (`tower.prefs`' `hints`, `data-hints` on the root): by default, in a tip beside a popover menu level with the item highlighted, at once on a key and once the pointer rests; with `lines`, and in a sheet or on a touch screen, as a muted line under its label, at most two lines; with `hide`, nowhere. Its backtick spans are drawn as code. An item's or checkbox's `icon`, the tower's own too, is the html of a mark drawn before its label (an `<svg>` of `ICON`), in a column every label of the menu lines up after, and is no part of its name or what typing finds it by. An item's or checkbox's `pin`, `{pinned, to, by?}`, puts a pin at its end that pins it into the place `to` names beside the subject (`the head`) or unpins it, its tip and description saying `by`, who pinned it when it wasn't the viewer, the menu staying open: a pointer target, filled while pinned and shown on the item highlighted, on every pinned one and on every one while ⌥ is held; ⌥↩ does the same on the item highlighted. It is no stop of its own: the item stays one menu item, says ⌥↩ in `aria-keyshortcuts`, is described by whether it is pinned, and a toggle is said in a status. An item without one shows nothing there, and ⌥↩ on it does nothing. Hints, icons and pins are found by value, so items sharing a value share them. (`pin` @since 2.204)<br>`open`: Whether it is open.<br>`api`: The SDK's menu controller.<br>`openAt`: `openAt(payload, anchor)`: opens it for a subject at an element or a point (`{x, y}`), as a right-click on an area does; resolves once it closes. | `payloadchange`: `detail.value`: the subject it is about to open for, on every opening, the same subject again included. Set `items` for it here.<br>`action`: `detail.value`: the value of the item chosen. It closes after.<br>`checkedchange`: A checkbox item of `items` chosen: `detail.value`, the item's value; `detail.checked`, whether it turns on. `preventDefault()` refuses it. It closes after where the item sets `closeOnSelect`.<br>`valuechange`: A radio item of `items` chosen: `detail.value`, the item's value, which its radio group now holds and checks. `preventDefault()` refuses it.<br>`openchange`: `detail.value`: whether it opens or closes, `detail.reason` why. `preventDefault()` keeps it as it is.<br>`pinchange`: An item's pin pressed, or ⌥↩ on it: `detail.value`, the item's value; `detail.pinned`, whether it is pinned now. `preventDefault()` refuses it. The menu stays open. @since 2.204 | none |
| `<tower-menu-button>`, `/lib-ui/menu.js` | `for`: The id of the `<tower-menu>` it opens.<br>`payload`: The subject it opens the menu for.<br>`label`: The button's accessible name: `Menu` when absent on its own ⋯; a page's button keeps its own when absent. | none | none | none |
| `<tower-menu-area>`, `/lib-ui/menu.js` | `for`: The id of the `<tower-menu>` it opens.<br>`payload`: The subject it opens the menu for. | none | none | `open`: While its menu is open for its subject, however it was opened. |
| `<tower-picker>`, `/lib-ui/picker.js` | `label`: Accessible name of the search box.<br>`placeholder`: Prompt when empty.<br>`chosen`: JSON array of chosen option keys. Write it back after pick. | `search`: Assign an async function of query returning PickResults from pickable in /lib/elements.js. Include all matches for Show all.<br>`box`: The input, for focus.<br>`open`: Whether the results are open. | `pick`: Bubbles with detail {add, remove}, arrays of PickOption. A paste adds exact IDs once, never private conversations.<br>`boundary`: Bubbles with detail {key} for Backspace or ArrowLeft in the empty box, for a host with tokens. | none |
| `<tower-popover>`, `/lib-ui/popover.js` | `id`: Required: the name its buttons give in `for`.<br>`label`: Its accessible name.<br>`side`: The side of its button it opens on: `bottom`, the default, `top`, `left` or `right`. It flips when there is no room.<br>`align`: How it lines up with its button along that side: `start`, `center`, the default, or `end`.<br>`offset`: The gap between it and what it opens beside, in pixels: 4 when absent.<br>`initial-focus`: Where the focus goes as it opens: `none` leaves it where it is, as a popover over a selection must; absent, its first focusable element, or itself.<br>`presentation`: `auto`: a sheet from the bottom of a small touch screen, decided each time it opens, a popover beside its button elsewhere; `sheet`: always a sheet. A sheet is modal and can be swiped down to close. @since 2.193 | `open`: Whether it is open. Set it to open it beside its first button drawn, or to close it; setting it fires no `openchange`.<br>`body`: The element it shows: put its content here, drawn whether it is open or not. It scrolls inside the popover when its content is taller than the room beside its button.<br>`openFrom`: `openFrom(element)`: opens it beside `element`, any element in the page; resolves once it closes.<br>`openAt`: `openAt(anchor)`: opens it beside `anchor`, an element or anything with a `getBoundingClientRect()` (a text selection's place), read again on every animation frame while it is open, so it follows what moves; resolves once it closes. A popover opened only this way needs no button. | `openchange`: `detail.value`: whether it opens or closes, `detail.reason` why (`trigger-press`, `escape-key`, `outside-press`, `focus-out`, `window-blur`, `anchor-hidden`, `swipe`). `preventDefault()` keeps it as it is. One fired by an element inside it (a menu, a combobox) bubbles through it too: a listener on it checks `e.target` to hear its own alone, and before any `preventDefault()`, which would refuse the change of the element inside too.<br>`opened`: It opened as a sheet, however: its button, `open`, `openFrom` or `openAt`. Bubbles, as `<tower-drawer>`'s does, so a renderer with history gives the sheet an entry of its own; beside its button it says none. @since 2.193<br>`closed`: The sheet it opened as closed, however: its `open` set, or the viewer (Escape, a press outside, a swipe). Bubbles. @since 2.193 | none |
| `<tower-popover-button>`, `/lib-ui/popover.js` | `for`: The id of the `<tower-popover>` it opens. Its button, the first inside it, is marked `data-owned="attributes"`; while the popover is open beside it, the button has `aria-expanded="true"`. | none | none | none |
| `<tower-rail>`, `/lib-ui/rail.js` | `label`: Its accessible name, "the rail" unless set. | `foot`: The element at its foot that the renderer's own controls go in (a sidebar toggle, settings), stacked under the entries.<br>`tell`: `tell(id, words)`: what the surface `id`'s view, mounted by the renderer, says its tally is (`TabWords`, or `undefined` for none): drawn over what the view's `tab` export says from the board, which the renderer can't know past the board (a count it reads elsewhere). A renderer that mounts no surface never calls it.<br>`located`: `located()`: the host moved its location without a `hashchange` (`history.replaceState`); the rail keeps the place and marks the entry open again. | `reselect`: `detail.id`: the entry open was pressed again, in the host. The renderer decides what that does (the tower page shows or hides its sidebar). | `empty`: It draws no entry: the tower serves no host, or it is framed. |
| `<tower-split>`, `/lib-ui/split.js` | `orientation`: `horizontal`, the default: the panes side by side; `vertical`: stacked.<br>`sized`: `first`, the default, or `last`: the pane whose size the split holds in px as it resizes; the other takes the rest.<br>`size`: The sized pane's size, a CSS length: the px a viewer kept. Absent, it is `default-size`.<br>`default-size`: Its size until a viewer drags, a CSS length (`clamp(20rem, 22vw, 28rem)`, `38vh`), resolved again as the split resizes. A double-click on the grip goes back to it.<br>`min`: The sized pane's least size, a CSS length, `0px` when absent.<br>`max`: Its greatest, a CSS length whose `%` is of the whole split: `calc(100% - 480px)` keeps 480px for the other pane.<br>`step`: Px an arrow key moves the grip, 24 when absent; Shift moves ten steps.<br>`label`: The grip's accessible name (`sidebar width`).<br>`tip`: The grip's tip, written as its `data-tip` for a page whose tips read that (the tower page's do): how to use it, since the grip draws nothing until it is pointed at.<br>`disabled`: The grip is gone: the sized pane takes its content's size, the other the rest, and `size` waits for the grip's return. | none | `sizechange`: `detail.value`: the sized pane's size in px, on every move of a drag or a key. `preventDefault()` keeps the size it had.<br>`sizecommit`: `detail.value`: the size in px once a drag or a key ends, or `null` once a double-click returned it to `default-size`. Keep it as the viewer's (`tower.store`) and write it back as `size`; forget it on `null`. | `dragging`: While the grip is dragged. |
| `<tower-tabs>`, `/lib-ui/tabs.js` | `tabs`: The tabs, as JSON: each `{value, label, disabled?}`, in order. A tab added gets an empty panel; a tab gone takes its panel with it; a tab kept keeps its panel and what it holds, though a frame in a panel moved to another place loads its page again.<br>`value`: The value of the tab shown; absent, the first. Written back from `valuechange`, or set to open at a tab, it is applied with no event.<br>`label`: The list's accessible name.<br>`orientation`: `horizontal`, the default: the tabs in a row above the panels; `vertical`: a column beside them, moved along by the up and down arrows. | `value`: The value of the tab shown, or null.<br>`panel`: `panel(value)`: the element of the tab `value`'s panel, to fill; it throws for a value no tab has.<br>`api`: The SDK's tabs controller. | `valuechange`: `detail.value`: the value of the tab a viewer showed, `detail.reason` why (`item-press`, `list-navigation`). `preventDefault()` keeps the tab shown. One fired by an element inside it (a choice, a combobox in a panel) bubbles through it too: a listener on it checks `e.target` to hear its own alone, and before any `preventDefault()`, which would refuse the change of the element inside too. | none |
| `<tower-toolbar>`, `/lib-ui/toolbar.js` | `label`: Its accessible name. | `body`: The element its buttons go in, each inside a `<tower-toolbar-button>`. It lays them out in a row that wraps.<br>`focus`: `focus()`: moves the focus to its button that holds its tab stop: the one focused last, or the first. | none | none |
| `<tower-toolbar-button>`, `/lib-ui/toolbar.js` | none | none | none | none |
| `<tower-trigger-menu>`, `/lib-ui/trigger-menu.js` | `chars`: Space-separated opening triggers for a field that offers more than one kind of item.<br>`char`: The text that opens the list where a word starts: `@`, `#`, `[[`.<br>`items`: What the list offers, as JSON: each `{value, label, hint?, keywords?, queryOnly?, trigger?}`, in order. `label` is what typing narrows by and what choosing inserts; `hint`, words drawn after it in a quieter ink; `keywords`, more words typing matches: an item found by a keyword alone is listed after those whose label holds what was typed, the keyword leading its hint (since 2.191). `queryOnly` hides an item until the viewer types after the trigger. An item with a trigger appears only for that trigger. Items may change while the list is open.<br>`empty`: What the list says when no item matches what was typed; absent, the list closes until one does. Set, the list stays open on no match and takes every Enter while it is: leave it out where Enter sends, so text ending in a word no item matches still sends.<br>`side`: The side of the caret the list opens on: `bottom`, the default, or `top`, for a field at the foot of its page. It flips when there is no room. | `open`: Whether the list is open. | `openchange`: `detail.value`: whether the list opens or closes, `detail.trigger` which char opened it, `detail.reason` why (`input-change`, `item-press`, `escape-key`, `caret-move`, `focus-out`).<br>`itemselect`: `detail.value`: the value of the item chosen, before its label is inserted. `preventDefault()` inserts nothing. | none |
| `<tower-worker-card>`, `/lib-ui/worker-card.js` | `id`: Required: the name its triggers give in `for`.<br>`acts`: The actions it offers, space-separated, in order: `open` (go to the worker) and `message` (write to it). Absent, it offers none. A worker off duty is offered `open` alone. | `worker`: The key of the worker it shows (`workerKeyOf`), as the trigger that opened it last named it; undefined before it first opens.<br>`shown`: The worker it shows as it last drew it: its session on the board, or the latest one its floor’s archive holds; undefined while it is not found. | `act`: `detail.act`: the action pressed (`open` or `message`), `detail.worker`: the key of the worker it shows, `detail.card`: its card as drawn (`shown`), which a renderer displays whole for a worker the board left out. Bubbles. The card closes as it fires.<br>`openchange`: `detail.value`: whether it opens or closes, `detail.reason` why (`trigger-hover`, `trigger-focus`, `trigger-press` for a tap on a touch screen, `escape-key`, `focus-out`, `outside-press`). `preventDefault()` keeps it as it is. | none |
| `<tower-worker-card-trigger>`, `/lib-ui/worker-card.js` | `for`: The id of the `<tower-worker-card>` it opens. Its button, the first inside it, is marked `data-owned="attributes"`: the card writes its ARIA and `data-open` on it.<br>`payload`: The key of the worker it names (`workerKeyOf` of its card). The name is the SDK’s: the card reads it again as it changes. | none | none | none |
| `<tower-zoom>`, `/lib-ui/zoom.js` | `label`: What the frame is called, read as it takes the focus (an image's title).<br>`upscale`: The most a fit enlarges content smaller than the frame, a number of times (8 when left out; 1 to never enlarge it). | none | none | none |
<!-- /lib-ui -->

**The look.** `/lib-ui/` ships the tower's stylesheet for the parts inside its elements, built on the design's tokens.
It reads them through the SDK's variables, each set on the `tower-*` element from a token, so a page restyles an
element by setting one of them on it: `--ui-background` (`--panel`), `--ui-foreground` (`--ink`), `--ui-muted`
(`--panel-2`: a field's fill), `--ui-muted-foreground` (`--muted`), `--ui-border` (`--line`),
`--ui-input` (`--line-strong`), `--ui-primary` (`--primary`), `--ui-primary-foreground` (`--on-primary`), `--ui-ring`
(`--accent`), `--ui-destructive` (`--broken-text`), `--ui-radius` (`--radius-control`), `--ui-spacing`
(`--sp-xs`), `--ui-font-size` (`--fs-s`), `--ui-font-sans` (`--ui`), `--ui-font-mono` (`--mono`), `--ui-shadow` (`--shadow-pop`),
`--ui-icon-chevron` and `--ui-icon-check`. The ⋯ button also reads `--control`, and a highlighted item and the ⋯
button under the pointer read `--hover`. The outer elements are yours to lay out: `<tower-combobox>`, `<tower-toolbar>`,
`<tower-collapsible>` and `<tower-tabs>` are blocks, `<tower-choice>` an inline flex row and `<tower-split>` a grid its
panes fill; `<tower-menu>`, `<tower-dialog>`, `<tower-drawer>` and `<tower-popover>` take no place in the page's flow,
their content in the top layer; `<tower-popover-button>`, `<tower-toolbar-button>` and `<tower-collapsible-button>` are
`display: contents`, so your button lays out where it is drawn. Their parts also read `--backdrop`, `--radius-card`,
`--line-strong`, `--sunk` and the heading tokens. Only these variables and the design's tokens are promised inside a
`tower-*` element: its parts' `data-slot` attributes, like the page's own classes, are reached by selectors at best
effort and may change in any release.

**Versioning.** `test/served-exports.json`'s `libUi` lists each module's tags, each attribute, property, event and state
with the minor it arrived in, read from the module's `elements` export; the table above is generated from the same
data. Adding one is a minor, removing or renaming one a major. `/lib-ui/sdk.js` is internal: the SDK's entries the
elements use, bundled once so every element on a page shares one SDK core, whose popups stack in one set of layers.

## Beside the library

The tower serves a few things next to the library, each on its own terms:

| URL | What it is | Its contract |
|---|---|---|
| `/tower.js` | the client: the board, every verb and read, streams, `tower.store`, the viewer's appearance (`tower.prefs`) | the API's: removing or renaming a `tower` member is a major |
| `/design.css` | the design's tokens as custom properties (colours in both schemes, the type and spacing scales, corners), the faces, a few classes (`.needs`, `.pill`, `.eyebrow`, `.tree`…), and every button's pressed, held (`disabled`, `aria-disabled`) and busy (`aria-busy`) states | the API's: removing or renaming a token or a class is a major |
| `/x/<cap>/<module>.js` | an extension's client modules; the bundled ones are under `/x/drafts/`, `/x/floors/`, `/x/guides/`, `/x/pins/`, `/x/policies/`, `/x/quota/` and `/x/reviews/` | the extension's own `contract.json`, at its major ([the author's loop](extensions.md#extensions)) |
| `/x/tower/<name>.js` | the core's views, which a renderer mounts by id ([Views](views.md#views)) | the view's id and what it `needs`, which a renderer relies on; the library holds no types for these modules |
| `/xterm.js`, `/xterm.css`, `/addon-fit.js`, `/addon-web-links.js`, `/addon-unicode-graphemes.js`, `/marked.js` | the libraries the tower's own page uses, at the version it depends on | none: those are the libraries' APIs. Vendor your own copy when you need one to stay put |

**The palette**, each token with its value in both schemes; more contrast moves some further apart:

<!-- palette: written by `npm run served:update` from src/shared/design-words.ts -->
| Token | What it sets | Light | Dark |
|---|---|---|---|
| `--wall` | the page's ground, behind every panel | `#d9d3bd` | `#1b2321` |
| `--panel` | the surface of panels, cards and popovers | `#e9e2cc` | `#232d2a` |
| `--panel-2` | a surface on a panel: buttons, chips, what is under the pointer | `#dfd7bf` | `#2b3632` |
| `--sunk` | a surface set into a panel: a well, a field | `#d3c9ae` | `#19201e` |
| `--line` | a divider | `#c4b89c` | `#36423e` |
| `--line-strong` | a form field's edge, 3:1 on `--panel` | `#817966` | `#767e7b` |
| `--p-edge-mix` | how much of a floor's colour, the rest ink, marks its focus ring and selected edge | `50%` | `100%` |
| `--ink` | text | `#28322f` | `#ebe3cd` |
| `--muted` | text that matters less | `#4c483c` | `#beb6a0` |
| `--faint` | the faintest readable text | `#605a48` | `#a6a090` |
| `--deco` | what is never read: carets, an edge under the pointer | `#91886f` | `#746f61` |
| `--accent` | links, focus rings and what is picked | `#2f647c` | `#86b9cc` |
| `--enamel` | a terminal's background | `#28322f` | `#131917` |
| `--enamel-2` | a surface on `--enamel` | `#36423e` | `#28322f` |
| `--needs`, `--offered`, `--ready`, `--working`, `--quiet`, `--broken` | a worker's attention (`card.attention`), as a fill | `#d4413b`, `#2f647c`, `#5aa872`, `#e0921a`, `#99a197`, `#7a3530` | `#ee5a5a`, `#86b9cc`, `#6fbf8a`, `#e9a13a`, `#8e9891`, `#b65c54` |
| `--needs-text`, `--ready-text`, `--working-text`, `--broken-text` | the same hues readable as text on `--panel` and `--wall` | `#a42e2c`, `#326442`, `#7d4f09`, `#7a3530` | `#f6827d`, `#6fbf8a`, `#e9a13a`, `#d68d85` |
| `--on-needs`, `--on-offered`, `--on-ready`, `--on-working`, `--on-quiet`, `--on-broken` | text on each of those fills | `#ffffff`, `#ffffff`, `#28322f`, `#28322f`, `#28322f`, `#ffffff` | `#131917`, `#131917`, `#131917`, `#131917`, `#131917`, `#ffffff` |
| `--added`, `--removed` | a diff's added and removed lines, as text and marks | `#386938`, `#a03e35` | `#80b77c`, `#e28076` |
| `--added-wash`, `--removed-wash` | behind an added or removed line of code | `#d2e6bf`, `#f3d2c6` | `#233922`, `#492825` |
| `--added-gutter`, `--removed-gutter` | behind its line numbers | `#b9d8a2`, `#ebb9a9` | `#304f36`, `#663a36` |
| `--added-word`, `--removed-word` | behind the words an edited line changed | `#b4d79a`, `#ecbdad` | `#135713`, `#842e29` |
| `--syn-keyword`, `--syn-string`, `--syn-number`, `--syn-comment`, `--syn-title`, `--syn-type`, `--syn-attr`, `--syn-regexp` | code's syntax | `#7e2f83`, `#245c35`, `#853e06`, `#585240`, `#17507a`, `#6a4e00`, `#20596c`, `#912a50` | `#ddaaea`, `#acd58f`, `#f2ad75`, `#c1baa4`, `#8ec7ec`, `#e8c67f`, `#8fc3d6`, `#fca2ba` |
| `--shadow` | the elevation of what stands a little over the page | `0 1px 0 #0000000d, 0 6px 16px -10px #28322f66` | `0 1px 0 #00000033, 0 6px 16px -10px #000000aa` |
| `--shadow-pop` | the elevation of popovers and dialogs | `0 20px 50px -20px #1d262988` | `0 20px 50px -20px #000000cc` |
| `--backdrop` | what covers the page behind a dialog | `#1f262866` | `#0000008c` |
<!-- /palette -->

**Faces, scales and the terminal**, alike in both schemes:

<!-- scales: written by `npm run served:update` from src/shared/design-words.ts -->
| Token | What it sets | Value |
|---|---|---|
| `--display` | the face of headings, signs and names | `'Overpass', system-ui, sans-serif` |
| `--ui` | the face of text | `'Atkinson Hyperlegible', system-ui, sans-serif` |
| `--mono` | the face of code | `'JetBrains Mono', ui-monospace, Menlo, monospace` |
| `--fs-xs`, `--fs-s`, `--fs-m`, `--fs-l`, `--fs-xl`, `--fs-2xl`, `--fs-3xl` | text sizes, 11 to 26 px at the browser's default; they follow the viewer's `scale` | `.6875rem`, `.75rem`, `.8125rem`, `.875rem`, `1rem`, `1.25rem`, `1.625rem` |
| `--sp-2xs`, `--sp-xs`, `--sp-s`, `--sp-m`, `--sp-l`, `--sp-xl`, `--sp-2xl`, `--sp-3xl` | spacing: every padding, margin and gap | `2px`, `4px`, `6px`, `8px`, `12px`, `16px`, `24px`, `32px` |
| `--icon-s`, `--icon-m` | an icon's size, beside small text and alone in a control | `.75rem`, `1rem` |
| `--radius`, `--radius-s`, `--radius-pill` | corners: the base every other follows, small marks, pills | `4px`, `2px`, `999px` |
| `--control` | the least height and width of a small control | `24px` |
| `--selected-fill` | the fill of what is selected: a card, a row, a tab, a nav entry; focus is a ring, never this (since 2.112) | `color-mix(in oklab, var(--ink) 7%, var(--card-surface))` |
| `--selected` | `none`, read by nothing since 2.112: selected is `--selected-fill` | `none` |
| `--p-text-mix`, `--p-wash-mix` | how much of a floor's colour is in its text and in its wash: `0%`, since a floor's colour names it only on its number (since 2.112) | `0%` |
| `--term-fg` | a terminal's text | `#e6e4dc` |
| `--ansi-black`, `--ansi-red`, `--ansi-green`, `--ansi-yellow`, `--ansi-blue`, `--ansi-magenta`, `--ansi-cyan`, `--ansi-white` | a terminal's ANSI colours | `#2c3537`, `#e5676b`, `#8fc79a`, `#e8b45a`, `#6aa6c4`, `#c08fc9`, `#6fc1bb`, `#d8d4c8` |
| `--ansi-bright-black`, `--ansi-bright-red`, `--ansi-bright-green`, `--ansi-bright-yellow`, `--ansi-bright-blue`, `--ansi-bright-magenta`, `--ansi-bright-cyan`, `--ansi-bright-white` | the same, bright | `#7d8682`, `#f08a8c`, `#a9d9b2`, `#f2c879`, `#8cc0da`, `#d4a9dc`, `#93d6cf`, `#f6f3ea` |
<!-- /scales -->

**Character.** Beside the palette and the scales, `/design.css` holds the tokens a theme sets to reshape every
renderer at once, each defaulting to an existing token or a fixed value, alike in both schemes and in more contrast:

<!-- character: written by `npm run served:update` from src/shared/design-words.ts -->
| Token | What it sets | Default |
|---|---|---|
| `--primary`, `--on-primary` | the fill of the one emphasized action (`button.primary`), and its text | `var(--ink)`, `var(--panel)` |
| `--hover` | the fill under the pointer: rows, menu and palette items | `var(--panel-2)` |
| `--radius-card` | corners of cards, panels, popovers, dialogs, toasts and the terminal | `var(--radius)` |
| `--radius-control` | corners of buttons, fields, tabs, segments and rows | `var(--radius)` |
| `--radius-primary` | corners of `button.primary` (since 2.38) | `var(--radius-control)` |
| `--button-pad` | a button's padding where its place sets none (since 2.38) | `var(--sp-xs) var(--sp-l)` |
| `--card-surface`, `--card-hover` | a worker's card, at rest and under the pointer (since 2.38) | `var(--panel)`, `var(--card-surface)` |
| `--shadow-card` | a worker's card at rest | `none` |
| `--shadow-lift`, `--shadow-head` | a worker's card under the pointer, and the heads of views (since 2.38) | `var(--shadow)` |
| `--heading` | the colour of headings, signs, the brand and the greeting (since 2.38) | `var(--ink)` |
| `--display-weight` | the display face's weight, a number (100 to 900): headings and signs | `800` |
| `--name-weight`, `--label-weight`, `--brand-weight` | names, labels (chips and pills too), and the brand and the greeting, each a number (since 2.38) | `650`, `var(--display-weight)`, `calc(var(--display-weight) + 100)` |
| `--heading-case`, `--heading-tracking` | headings and signs: sentence case by default, a theme may set capitals as its voice | `none`, `0` |
| `--brand-case`, `--brand-tracking` | the brand, the one place capitals are drawn by default (since 2.112) | `uppercase`, `.06em` |
| `--name-tracking` | names: callsigns wherever they are drawn | `.04em` |
| `--label-case`, `--label-tracking` | labels: `.eyebrow`, menu group labels, the heads of lists | `none`, `0` |
| `--body-tracking`, `--body-leading` | the body text's letter-spacing and line height (since 2.38) | `normal`, `1.45` |
| `--p-plate-mix`, `--p-plate-edge-mix`, `--p-plate-text-mix` | a floor sign: the percent of its project's colour in its plate, its edge and its name; `0%` since 2.112: the colour fills only the sign's number | `0%` |
| `--sign-bar` | `0px`, read by nothing since 2.112: a sign is a header row with no bar | `0px` |
| `--sign-badge` | the height of a floor sign's number badge (since 2.38) | `22px` |
| `--side-surface`, `--side-rule` | the sidebar's fill, and the rule between it and the main pane (since 2.34) | `var(--panel)`, `var(--line)` |
| `--rail-surface` | the rail's fill: the sidebar's, so the two stand on one ground, a theme's gradient running unbroken across both; a theme that wants the rail apart sets it (since 2.114) | `var(--side-surface)` |
| `--main-surface`, `--main-inset`, `--main-radius`, `--main-shadow` | the main pane's fill, margin, corners and elevation: set in, rounded and raised over a transparent sidebar, it floats over one ground (since 2.34) | `transparent`, `0px`, `0px`, `none` |
| `--main-pad` | how far what the main pane holds sits from its edges and above its foot, never rounder than that gap; lent to the views it holds as `--pane-pad` (`var(--sp-xl)` where nothing lends it) (since 2.41) | `var(--sp-xl)` |
| `--dock-surface` | the main pane's foot, the shells' strip and their pane, rounded as the pane is (since 2.38) | `var(--panel)` |
| `--status-edge`, `--status-ring-mix` | `0px` and `0%`, read by nothing since 2.112: a worker card's status is its lamp and word, and only a card that needs the user tints its border | `0px`, `0%` |
| `--card-glow`, `--card-glow-mix` | a worker card's glow at rest: its blur, and the percent of its status colour (since 2.38) | `0px`, `0%` |
| `--card-glow-hover`, `--card-glow-hover-mix`, `--card-glow-active`, `--card-glow-active-mix` | the same under the pointer, and on the selected worker's card (since 2.38) | `var(--card-glow)`, `var(--card-glow-mix)`, `var(--card-glow)`, `var(--card-glow-mix)` |
| `--main-glow`, `--main-glow-mix`, `--main-glow-active`, `--main-glow-active-mix` | the main pane's glow, in the accent, at rest and while focus is in it (since 2.38) | `0px`, `0%`, `var(--main-glow)`, `var(--main-glow-mix)` |
| `--tree-line`, `--tree-radius` | a `.tree`'s lines, and the rounding of each elbow (since 2.40) | `color-mix(in oklab, var(--line-strong) 75%, transparent)`, `7px` |
<!-- /character -->

`.tree` (since 2.40) draws a list hung from the row above it, a trunk and a rounded elbow into each item, with the
item's `::before`. The renderer sets its geometry: `--tree-indent`, `--tree-x` and `--tree-gap` on the list,
`--tree-y` on each item, and `--tree-edge`, `--tree-rim`, `--tree-style` and `--tree-branch` for items with borders or
dashed elbows, as the comment over `.tree` in `/design.css` explains.

A page's terminal takes `--enamel` (its background), `--term-fg` (its text) and its sixteen ANSI colours
(`--ansi-<name>` and `--ansi-bright-<name>`) as the page computes them, so a stylesheet that sets them recolours it
(since 2.34). The ANSI colours are alike in both schemes: a theme that wants them per scheme sets them in its scheme's
block.

A bundled extension's client holds what a renderer draws of that extension, and `clientOf(url, without)` of
`/lib/client.js` imports one. `/x/drafts/drafts.js` edits a floor's drafts over the generic `collection/*` verbs, for a
renderer with a drafts editor of its own. The new-worker form and the palette need none of it ([The new-worker
form](renderers.md#the-new-worker-form)). `/x/reviews/reviews.js` holds the review
threads' format, and `/x/policies/policies.js` a policy's rule and slots in words.

## Types outside the checkout

`tower types <dir>` makes a folder anywhere typecheck against this tower's library. It needs no running tower:

```sh
tower types .
```

It writes `<dir>/.tower/`: the declarations TypeScript emits for the library, the elements and the bundled
extensions' clients, those of every package they name (zod and xterm today), and a `tsconfig.json` to extend. Add this
to the folder's own `tsconfig.json`, which `tower types` also prints:

```json
{ "extends": "./.tower/tsconfig.json" }
```

- **What it maps:** `/lib/*.js`, `/lib-ui/*.js` (importing an element's module also types its tag, in
  `document.createElement('tower-menu')` and `querySelector('tower-menu')`; one found another way takes its module's type,
  as `import type { TowerMenuElement } from '/lib-ui/menu.js'`; both since 2.91),
  `/tower.js` (`window.tower`, with its `tower` global) and `/x/<cap>/*.js` for each bundled
  extension's client, so an extension that `wants` drafts is typed against drafts' client.
- **The `tower` global** has a type once a file of yours imports `/tower.js`, which a page loads with a `<script>`. Take
  the type alone, in one file: `import type {} from '/tower.js'`, or in JavaScript `/** @import {} from '/tower.js' */`.
- **What you bring:** `@types/node`, in the folder, when it holds server code: an extension whose `extension.json` names
  a `server`, or a folder with no `extension.json`. The tsconfig names it there and nowhere else, so run `tower types`
  again once an extension gains a server.
- **`paths` of your own** replace the ones you extend, as a tsconfig's `paths` always do. `tower types` warns when your
  tsconfig has them and prints the lines to copy in.
- **Refreshing:** run it again after the tower moves. `.tower/types/stamp.json` names the API version the folder was
  typed against. The same code gives the same files.
- **Committing them:** `.tower/.gitignore` keeps the folder out of git, since a committed copy goes stale. If your own
  CI needs to typecheck, replace that file's contents with the one line `!node_modules`, which beats a root
  `.gitignore`'s `node_modules` so the vendored packages are committed too. A later `tower types` leaves your file as it
  is.
- **`skipLibCheck` is off** in the tsconfig you extend, so a package missing from the declarations is an error and
  not a quiet `any`. If a package of your own has broken types, turn it on in your tsconfig, knowing that.

The declarations are built by the checkout's own TypeScript, so a checkout needs `npm ci` with its dev dependencies, and
kept in `<root>/cache/types/`, a cache keyed by the code. A file's path under `.tower/types/` is no more contract than
its path under `src/`: import from `/lib/`.
