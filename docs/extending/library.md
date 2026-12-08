# The library

The library is what code outside the core builds on: 26 modules at `/lib/<module>.js`, each a file of `src/lib/` that
names what it re-exports and holds nothing else (API 1.151). One line works everywhere, so a module an extension's
server and client share can use it:

```js
import { esc } from '/lib/words.js'
```

- **In a browser** it is a URL. A page gets one instance of each module however many modules import it.
- **In an extension's server code** the tower's resolve hook maps the prefix to the same source it runs. A name the
  library doesn't hold fails at import, listing the modules it has.
- **In an extension's `.ts` client** the tower's bundling leaves the import as it is, the URL a browser loads.
- **In a bundler or an editor** it is a tsconfig path, which [`tower types`](#types-outside-the-checkout) writes for
  you.

Only `/lib/` is contract. A file's path under `src/`, its URL under `/shared/` or `/src/`, a file `tower types` wrote
under `.tower/types/` that isn't a library module's, and anything else a checkout lets you reach can change in any release, whatever it happens to export. A name not in the library isn't lost: it
joins as a minor the day something uses it.

| Module | Runs | For | What it holds |
|---|---|---|---|
| `/lib/board.js` | generic | authors | the board's types and pure readings of it: subjects, what is offered and its calls, crews, checkouts, each command's limits, each extension's settings |
| `/lib/extension.js` | server | server | server code's types (Start, ctx, folds, parts, the shape of tower/config), API errors, and checking a spawn's fields |
| `/lib/words.js` | generic | authors | text: escaping, plurals, spans, times, tags and item titles |
| `/lib/view.js` | browser | authors | a view's types and chrome, the cascade layers a renderer's and a view's CSS go in, the clipboard, panels drawn and kept, controls pressed, files and items, icons, highlighted code |
| `/lib/markdown.js` | generic | authors | markdown as safe html, and its stylesheet |
| `/lib/diff.js` | generic | authors | a line diff of two texts, and what a permission writes drawn as one, with its stylesheet |
| `/lib/machine.js` | generic | authors | the loop machines run on, and held reads |
| `/lib/time.js` | generic | authors | crons and periods: slots and their words |
| `/lib/files.js` | generic | authors | media types, a floor's checkouts and repo names |
| `/lib/keys.js` | browser | authors | the keymap: commands, chords and their labels |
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
| `/lib/attend.js` | browser | renderers | what a viewer is told about waits |
| `/lib/settings.js` | browser | renderers | the settings sections, for a popover or the settings dialog |
| `/lib/palette.js` | browser | renderers | the command palette |
| `/lib/chrome.js` | browser | renderers | toasts, tooltips, the confirm dialog, popovers closed by a press in a frame and an Escape passed out of one |
| `/lib/viewer.js` | browser | renderers | what a viewer keeps, and their appearance |
| `/lib/history.js` | browser | renderers | a renderer's place in the tab's history: each screen as the viewer left it, sheets as entries |
| `/lib/capabilities.js` | generic | renderers | what the tower can teach, as tips |
| `/lib/client.js` | browser | renderers | window.tower's types, the /tower.js client |

Each module says where it runs. **generic** code runs anywhere (data, words, html as strings); **browser** code uses the
platform's APIs; **server** code uses node's. `/lib/extension.js` is lent to node and not served to browsers: a browser
that loads it gets an error saying so, and a client takes its types with `import type`, which leaves no import behind.

**Versioning.** The library has no version of its own: `API_VERSION` is it, and `requires.tower` or a renderer's
`/tower.js?v=` covers it. `test/served-exports.json` lists each module's runtime, its names with the minor each arrived
in; outside a checkout, the declarations `tower types` writes carry `@since` on a name whose source says one. Adding a
name is a minor. Removing, renaming or changing the meaning of
one is a major, after a deprecation: the name stays as an alias marked `@deprecated`, with its replacement, until that
major. A name marked `@provisional` has met one consumer: it may change in a minor, with a line in the release's notes
saying what to use, and is never removed without a replacement before a major. A second consumer promotes it, for good. A
member can be provisional in a type that isn't: `Loop` of `/lib/machine.js` is stable, its `until` provisional.
`npm test` holds the tower to the list: any difference fails, and `npm run served:update` rewrites it for a change you
meant (commit it).

Draw Claude's answers, prompts and anything a worker wrote with `markdownHtml` of `/lib/markdown.js`, never with a
markdown library's own `parse`: those words can carry what a web page Claude read put in them, and your renderer runs
at the tower's origin, which holds every verb. `markdownKept` is the same function, remembered for the texts the page
drew most lately: draw through it what is drawn again on every event, as a brief at work is. `documentHtml` keeps a file's raw HTML as written, its links and
scripts included (only markdown links are checked), so frame its html without `allow-scripts`.

Copy with `copyText(text)` of `/lib/view.js`, or `copyTelling(text, what, toast)` to toast the outcome, never with
`navigator.clipboard`: a tower reached by a name of the config's `hosts` over plain http is no secure context, the
clipboard API is undefined there, and `copyText` falls back to the document's copy command.

A renderer that draws any of the library's views installs the shared tooltip once, `watchTips(document)` from
`/lib/chrome.js`: the views explain their controls with `data-tip` (the Stats bars their readouts), and the settings
popover stays hidden until it is placed. A tip stands below its element unless only above has room;
`data-tip-side="top"` on the element or any element around it stands it above unless only below has room, and
`data-tip-side="bottom"` keeps it below inside one that says `top`. The toolbar over a picked passage carries the side it
opens on, so its tips stand away from the passage.

A key pressed in a frame never reaches the page around it. A view that holds a frame of the tower's origin in a dialog
or popover calls `passEscapeOut(frame)` from `/lib/chrome.js` once per frame: an Escape pressed inside it is passed on
from the frame's element, so what holds the frame closes as it does with focus anywhere else in it. It follows the
frame across loads and returns a stop; a frame of another origin passes nothing. The Theme dialog's frames use it.

To redraw a view from html without losing what the viewer holds in it, use `morph(el, html)` of `/lib/morph.js`
(provisional): it makes `el`'s children what `html` describes and keeps every node that still matches, so text typed,
a caret, a selection, focus and scroll survive. Nodes are matched by id, then by tag and position: give an id to a
node that must stay itself while its siblings come, go or move. Mark a node another piece of code fills (a region you
mount, a frame, a terminal, an element with its own state) `data-owned` to have the morph leave it whole, its
attributes and the mark itself included, or
`data-owned="children"` to have it update the node's attributes and leave its children; ids inside those take no part
in matching. `data-owned="attributes"` is the inverse, for a node your html draws that another piece of code writes
attributes on (a button the UI SDK binds as a trigger writes its ARIA and a CSS anchor in its `style`): the morph sets
the attributes the html names, keeps the ones it doesn't (an id the SDK gave it too, which doesn't stop the node
matching html that names none), and morphs the children as usual. It keeps an attribute your
html stops naming too, so draw such a node's changing attributes with a value every time (`aria-disabled="true"` and
`"false"`, not present and absent), and leave out what the other code writes (no `style` on an SDK trigger). The mark is plain html, so a pure function drawing the view can emit it. A view that redraws one
element from a pure render on every board can call `morphPanel(el, html)` of `/lib/view.js` (provisional, since 2.19)
instead: it morphs only when the html differs from what it last put there, and gives focus back by identity to a
control the morph had to make anew.

The morph makes a kept node's attributes what the new html says, so an attribute your script writes onto a node the
html draws is gone on the next redraw. Render that state into the html instead, mark it `data-owned="attributes"`, or
mark the node `data-owned` and give it an id: an owned node without an id matches only a new owned node (decision `drawn-or-owned`). The library's own
writers already hold: a control `pressing` marks stays `aria-busy`, and a shown tip stays its control's
`aria-describedby`.

Spell each id with `domId(place, key)` of the same module (provisional), as the tower's views do: `<place>:<key>`.
`place` is words of `[a-z0-9-]` joined by `/` that your code names, saying what the element is and where it is drawn
(`row`, `tab`); a part of it goes in the place, not after the key (`row/menu`), and a view that can be mounted twice at
once puts its mount's scope first (`ctx.scope`, [Views](views.md#views)). `key` comes from your data, never from a position: a subject key (`card:<id>`) or
a field's name. Find an element by its id with `getElementById`, and never parse an id back into data: read it from a
`data-` attribute.

## The tower's elements

`/lib-ui/<module>.js` is the library's half for what a page draws as a tag (API 2.15): importing a module defines its
`tower-*` elements, which build their own parts inside themselves, with the keyboard, focus, placement and dismissal
of the UI SDK (`@ui-sdk/web`, pinned at an exact version). A library module that draws an element defines it as you
import it: `/lib/settings.js` and `/lib/brief.js` their choices, `/lib/spawn.js` its combobox, and `/lib/view.js` what
the core's views draw (a choice, a combobox, a menu, a popover). For a tag you draw yourself, import its module once,
from your page or your extension's client, then draw the tags as html:

```js
import '/lib-ui/combobox.js'
import { comboboxHtml } from '/lib/elements.js'

host.innerHTML = comboboxHtml({ place: 'my-form', name: 'model', label: 'Model', value: 'opus', options: [{ value: 'opus', label: 'Opus' }, { value: 'haiku', label: 'Haiku' }] })
host.addEventListener('valuechange', (e) => keep(e.detail.value))
```

To see every element and shared behavior at work in each theme and scheme the page is offered, run a sandbox
(`npm run sandbox -- up`) and open `/r/playground/` on it: each scene is drawn from fixtures, and `window.playground`
lets a script open one and act on it (`renderers/playground/playground.js` says how).

- **The contract is the outer tag.** Each `tower-*` element with its attributes, properties, events and states is the
  contract. The `ui-*` elements it builds inside itself are implementation, which any SDK pin may change, styling them
  included: don't write them, select them or style them.
- **A render writes attributes.** Everything an element takes is an attribute a pure render can write: plain (`name`),
  mapped into the part it means (`label`, `placeholder`), or parsed (`options` as JSON). Properties are for what no
  render holds: `items` of a menu, set as it opens for a subject, and the SDK's controller at `api`.
- **Mark it `data-owned="children"`.** The morph then updates the element's attributes and leaves the parts it built.
  The element writes no attribute on itself, so the morph loses nothing: what it shows of its own state is a custom
  state, `tower-menu-area:state(open)`. A `<tower-menu-area>` is not owned: its children are your row.
- **Events bubble** from the element, so a view listens on its own host. `preventDefault()` on a change refuses it.
- **A value written back is quiet.** `<tower-combobox>` reports a choice with `valuechange`; keep it and render it as
  `value`, which applies with no event. Its id is `domId(place, name)`. A form whose label holds more than words (a
  hint, a mark) draws it apart, with an id, and names it in `labelledby`: the combobox then draws no label of its own.
- **It keeps a form's keys as a select does.** While its list is open, typing highlights the first match, and Enter or
  ⌘↵ chooses the highlighted option, or does nothing with none, and stops there: a form's submit key never sees it.
  Closed, the keys pass on. Leaving without choosing shows the chosen option again: text typed but not chosen is never
  a value, and is gone when the list opens again.
- **One subject menu per page.** Draw `subjectMenuHtml()` once, outside anything that redraws, and wrap each
  subject's markup with `subjectHtml(place, key, label, row)`: a right-click, the context-menu key or a long press on the
  row opens the menu at the pointer, and the ⋯ button it draws at the row's end opens it from the keyboard (macOS sends
  no `contextmenu` for Shift+F10). `subjectAreaHtml` and `subjectButtonHtml` draw the two apart, for a row whose button
  sits elsewhere in it. Each derives its id from `place`, where it is drawn, and `key`: the area's `domId(place, key)`,
  the button's `domId(<place>/menu, key)`. On
  `payloadchange`, set the menu's `items` for `detail.value`, the subject's key; on `action`, run `detail.value`, and on
  `checkedchange` too for a checkbox item. `subjectMenu(board, key, context)` of `/lib/palette.js` says what the core's
  subjects offer (`floor:<project>`, `card:<id>`, `shown:<card>/<at>`), each line's `does` run as a palette entry's is.
- **A split holds pixels.** `<tower-split>` takes two panes, its first and last element children, and moves them into
  its parts at connect; give it a size, as the panes fill it. Marked `data-owned="children"`, it keeps the morph out
  of its panes too: give each an id and redraw into it on its own (`morphPanel(pane, html)`). One pane is sized (`sized`, the first by default) and
  holds its px as the window resizes, the other takes the rest. `min`, `max` and `default-size` are CSS lengths,
  resolved again as the split resizes, so `max="calc(100% - 480px)"` keeps 480px for the other pane and a
  `default-size` in `vw` follows the window until the viewer drags. Keep `sizecommit`'s px as the viewer's, in
  `tower.store`, and write it back as `size`; on a `null`, a double-click that returned to `default-size`, forget it.
  Its grip, named by `label`, says the sized pane's px to a screen reader, and `tip` is its `data-tip`. Nested
  splits' events bubble through each other: check `e.target`. `disabled` takes the grip away for a layout
  that sizes the pane itself (a rail, a closed dock): the sized pane then takes its content's size. While a grip is
  dragged, frames in the page let the pointer through.

```js
import '/lib-ui/split.js'

host.innerHTML = `<tower-split data-owned="children" label="list width" default-size="18rem" min="12rem" max="calc(100% - 20rem)"><nav>…</nav><article>…</article></tower-split>`
const split = host.querySelector('tower-split')
const kept = await tower.store.get('my-view.list')
if (typeof kept === 'number') split.setAttribute('size', `${kept}px`)
split.addEventListener('sizecommit', (e) => e.target === split && tower.store.set('my-view.list', e.detail.value))
```
- **A popover beside its button.** Draw `popoverHtml(id, label, place)` once and fill its `body` (the element it
  shows, drawn whether it is open or not; morph into it like any part of your view), and wrap your own button with
  `popoverButtonHtml(id, button)`, the button marked `data-owned="attributes"`: a press, Enter or Space on the button
  opens it beside the button and a second one closes it; Escape, a press outside, a press into a frame (one that runs
  no script too) and focus leaving it close it, and focus inside goes back to the button. The button stays yours,
  redrawn like the rest of your view; the SDK binds it as the popover's trigger and writes `aria-haspopup`,
  `aria-expanded`, `aria-controls`, an id if it has none and its CSS anchor on it, which the mark keeps through a
  redraw, so don't draw a `style` on it. `[aria-expanded="true"]` shows which button it is open beside. A button
  without the mark is refused, said in the console. `openFrom(element)` opens it beside any element; `open = false`
  closes it. A popover with no button opens with `openAt(anchor)`: beside an element, or anything with a
  `getBoundingClientRect()`, such as a text selection's place, read again every frame while it is open so it follows
  what moves; set `initial-focus="none"` so opening it leaves the focus (and a selection) where it is, and `offset` for
  its gap in pixels (4 by default). For a list of things to choose from, draw a menu
  (`menuHtml(id)`, filled with `items` and opened with `openAt`), not a popover of buttons.
- **A row of buttons as one tab stop.** Draw `toolbarHtml(label)` once and fill its `body` with your buttons, each
  wrapped by `toolbarButtonHtml(button)` and marked `data-owned="attributes"`: Tab enters on the first, the arrow keys,
  Home and End move between them (wrapping at the ends), and Tab again leaves, coming back later to the one focused
  last. The SDK writes each button's `tabindex`, which the mark keeps through a redraw; a button without the mark is
  refused, said in the console. `focus()` moves the focus to its tab stop. The row wraps where the toolbar is narrower
  than its buttons: give it a `max-width`.
- **A part that folds away.** Draw `<tower-collapsible data-owned="children">` holding the part that always shows,
  then its panel as its last element child; somewhere in the part that shows, wrap your own button in
  `<tower-collapsible-button>`, the button marked `data-owned="attributes"`. A press, Enter or Space on the button
  folds and unfolds the panel, its height animated unless the viewer reduces motion, and focus inside a panel that folds
  goes back to the button. The element moves its children into its parts once, at connect, and keeps them: redraw each
  part by its id, like a split's panes. The SDK writes `aria-expanded` and `aria-controls` on your button, which the mark
  keeps through a redraw; a button without the mark is refused as it is drawn, said in the console. It starts unfolded with
  `open`; keep the viewer's choice from `openchange` in `tower.store`, and `:state(open)` styles what shows while it is.

```js
import '/lib-ui/collapsible.js'

host.innerHTML = `<tower-collapsible data-owned="children"><div class="line">Status
  <tower-collapsible-button><button type="button" data-owned="attributes">details</button></tower-collapsible-button></div>
  <div class="details">…</div></tower-collapsible>`
const fold = host.querySelector('tower-collapsible')
fold.open = (await tower.store.get('my-view.details')) === true
fold.addEventListener('openchange', (e) => e.target === fold && tower.store.set('my-view.details', e.detail.value))
```
- **One choice among a few.** `choiceHtml({ label, value, options, attrs })` draws a `<tower-choice>`: a row of
  buttons, the chosen one raised, one Tab stop whose arrow keys move and choose (wrapping at the ends, as a radio
  group's do). An option is `{ value, label, tip?, icon?, disabled?, data? }`: `tip` is its `data-tip`, `icon` an svg's
  html drawn before its words, and each key of `data` a `data-<key>` attribute on its item. Keep `valuechange`'s
  `detail.value` and draw it back as `value`, which applies with no event; `attrs` carries your own mark to find the
  element by (`data-ring-choice`). Read a viewer's choices in `valuechange`: a press also clicks the item, which a
  click wiring reading `data` sees, but a key fires no click.

```js
import '/lib-ui/choice.js'
import { choiceHtml } from '/lib/elements.js'

host.innerHTML = choiceHtml({ label: 'Range', value: range, attrs: 'data-range', options: [{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }] })
host.addEventListener('valuechange', (e) => e.target.matches('[data-range]') && keep(e.detail.value))
```
- **Tabs that keep their panels.** `tabsHtml(id, label, tabs, value, orientation)` draws a `<tower-tabs>`, a row of
  tabs over its panels or, `vertical`, a column beside them. Activation is manual: the arrow keys, Home and End move
  focus along the tabs and Enter or Space shows the focused one, so a panel that loads a view loads only when asked.
  Fill each panel through `panel(value)` and redraw into it on its own, as the element is `data-owned="children"`. A
  closed panel stays in the page, hidden, so a frame inside keeps its page across a switch; a tab kept across a change
  of `tabs` keeps its panel, though a frame in a panel moved to another place loads again. Set `value` to open at a
  tab (no event), and keep `valuechange`'s to draw it back.
- **A menu from your own button.** A `<tower-menu-button for="<menu id>">` drawn with a `<button>` of yours inside it
  opens the menu from that button instead of drawing a ⋯ of its own: the button's text and look stay yours, and the SDK
  writes the menu's `aria-haspopup`, `aria-expanded`, `aria-controls` and its anchor on it, so draw it once, mark the
  `<tower-menu-button>` `data-owned="children"`, and change its text by hand rather than through a redraw. Enter, Space
  and ↓ open it on its first item, ↑ on its last; Escape and a choice give focus back to your button. Without a `label`
  your button keeps its own name.
- **Markdown written in place.** A `<tower-markdown-editor>` takes markdown in `value` and gives it back byte for
  byte, changed only where the user typed: headings, emphasis, code and links are styled as they are written, their
  markers shown only on the lines the caret is on; off them a list's dash draws as a bullet, a task as a box a click
  checks, a quote with a bar. A selection opens a toolbar over it (bold, italic, strikethrough, code, a link, a
  heading), and `/` at the start of a line offers blocks to write there (headings, lists, a task, a quote, a code
  block, a table of the columns and rows chosen next, a divider). A table off the caret draws as a grid, its
  markdown shown again as the caret enters it, and Enter on a list item starts the next one. ⌘B, ⌘I and ⌘E format while the focus is in it, and never reach your page's chords. A
  grip beside a block drags it to another place among its siblings, the text changing only by the lines moved, and a
  blank line where it would otherwise join the block beside it. Its
  buttons' names are their tips, which your page shows with `watchTips` (`/lib/chrome.js`). Find and replace is ⌘F,
  with case, whole-word and regular-expression switches and a count of the matches. Draw it once with its first text, marked
  `data-owned="children"`, and read `detail.value` on `input` to save; set `value` only to replace the text with
  another (a version saved elsewhere), which fires no `input`. Its engine loads only on a page that imports it.

```js
import '/lib-ui/markdown-editor.js'

host.innerHTML = `<tower-markdown-editor data-owned="children" label="Notes" placeholder="Write…"></tower-markdown-editor>`
const editor = host.querySelector('tower-markdown-editor')
editor.value = await tower.text(path)
editor.addEventListener('input', (e) => save(e.detail.value))
```

<!-- lib-ui: generated by `npm run served:update` from each /lib-ui/ module's `elements` -->
| Element | Attributes | Properties | Events | States |
|---|---|---|---|---|
| `<tower-choice>`, `/lib-ui/choice.js` | `options`: The options, as JSON: each `{value, label, tip?, icon?, disabled?, data?}`. `label` is its words, `icon` the html of a mark drawn before them (an `<svg>`), `tip` written as the item's `data-tip`, and each key of `data` written on the item as a `data-<key>` attribute, for a page whose wiring reads a pressed item.<br>`value`: The value of the option chosen; absent, none is. Written back from `valuechange`, it is applied with no event.<br>`label`: Its accessible name.<br>`name`: The name its value submits under in a form.<br>`disabled`: No option can be focused or chosen, and it submits nothing. | `value`: The value of the option chosen, or null.<br>`api`: The SDK's segmented control controller. | `valuechange`: `detail.value`: the value chosen, by a press (`detail.reason` `item-press`) or a key (`list-navigation`). `preventDefault()` refuses it. A key fires no `click`, so a page reads a viewer's choices here. | none |
| `<tower-collapsible>`, `/lib-ui/collapsible.js` | `open`: Present while it is unfolded: where it starts, and live. A render that writes it follows `openchange`, as a viewer folds and unfolds it. | `open`: Whether it is unfolded. Setting it folds or unfolds it and fires no `openchange`. | `openchange`: `detail.value`: whether it unfolds or folds, `detail.reason` why (`trigger-press`, `find-in-page`). `preventDefault()` keeps it as it is. | `open`: While it is unfolded. |
| `<tower-collapsible-button>`, `/lib-ui/collapsible.js` | none | none | none | none |
| `<tower-combobox>`, `/lib-ui/combobox.js` | `options`: The options, as JSON of the SDK's `ListData`: items (`{value, label, keywords?, disabled?}`), groups (`{type: 'group', label, items}`) and separators. They may change while the list is open; the selection and the highlight stay on their items.<br>`value`: The value of the option chosen; absent, none is. Written back from `valuechange`, it is applied with no event.<br>`name`: The name its value submits under in a form.<br>`label`: The visible label that names it.<br>`labelledby`: The id of an element elsewhere on the page that names it, for a label that holds more than words: set, it draws no label of its own.<br>`placeholder`: The text the empty box shows.<br>`empty`: What the list says when no option matches.<br>`disabled`: It can be neither focused nor changed, and submits nothing.<br>`required`: A form will not submit until an option is chosen.<br>`custom`: Text typed is chosen too, by Enter (⌘↵ too): typing highlights no option, so Enter takes the text, the option an arrow key moved to, or the one labelled exactly the text, and on an empty box none; emptying the box chooses nothing until then, and leaving the box without choosing still shows what was chosen. | `value`: The value of the option chosen, or null.<br>`open`: Whether the list is open.<br>`api`: The SDK's combobox controller. | `valuechange`: `detail.value`: the value chosen, null when the text was cleared; `detail.reason` why. `preventDefault()` refuses it.<br>`openchange`: `detail.value`: whether the list opens or closes, `detail.reason` why. `preventDefault()` keeps it as it is. | none |
| `<tower-dialog>`, `/lib-ui/dialog.js` | `label`: Its title, drawn at its top, which names it to a screen reader. | `open`: Whether it is open. Set it to open or close it: opened, it takes focus itself, Tab going on to its body; closed, focus goes back to where it was.<br>`body`: The element it shows: put its content here. It fills the dialog under the title and scrolls inside it when its content is taller. | `openchange`: `detail.value`: whether it opens or closes, `detail.reason` why (`escape-key`, `outside-press`, `close-press`). `preventDefault()` keeps it as it is. Setting `open` fires none. | none |
| `<tower-drawer>`, `/lib-ui/drawer.js` | `label`: Its title, drawn at its top, which names it to a screen reader.<br>`side`: The edge it comes from: `bottom`, the default, `top`, `left` or `right`. A bottom or top sheet is as tall as what it holds, at most most of the window; a side one is the window’s height. | `open`: Whether it is open. Set it to open or close it: opened, it takes focus itself, Tab going on to its body; closed, focus goes back to where it was.<br>`body`: The element it shows: put its content here. It fills the sheet under the title and scrolls inside it when its content is taller; a drag that starts on it scrolls it first, then moves the sheet. | `openchange`: `detail.value`: whether it opens or closes, `detail.reason` why (`escape-key`, `outside-press`, `swipe`, `close-press`). `preventDefault()` keeps it as it is. Setting `open` fires none.<br>`opened`: It opened, however: its `open` set, or the viewer. Bubbles, so a renderer hears every drawer a view opens inside its own element, as one with history gives each an entry of its own. @since 2.77<br>`closed`: It closed, however: its `open` set, or the viewer (Escape, a press outside, a swipe). Bubbles. @since 2.77 | none |
| `<tower-markdown-editor>`, `/lib-ui/markdown-editor.js` | `value`: The markdown it starts with; a new value written later replaces the text, as `value` set does.<br>`placeholder`: What it shows while it is empty.<br>`readonly`: Present, the text can be read, selected and searched but not changed.<br>`label`: Its accessible name. | `value`: The markdown as it is now. Set, it replaces the whole text and fires no `input`; its undo history starts afresh, as a text field does.<br>`focus`: `focus()`: moves the focus into the text, where its caret was. | `input`: Each change the user makes, `detail.value` the markdown after it.<br>`change`: The focus leaving it after the user changed it, `detail.value` the markdown then. | none |
| `<tower-menu>`, `/lib-ui/menu.js` | `id`: Required: the name its buttons and areas give in `for`.<br>`modal`: `pointer`, the default: a press outside closes it and goes no further. `true` also makes the rest of the page inert; `false` lets the press through.<br>`loop`: Arrow keys wrap from the last item to the first.<br>`presentation`: `auto`: a sheet from the bottom of a small touch screen, a popover elsewhere; `sheet`: always a sheet. | `items`: What it offers, as the SDK's `MenuData`: items (`{value, label}`), groups, separators, checkboxes, radio groups and submenus. Set it on `payloadchange`. An item's, checkbox's or radio item's `hint`, the tower's own, shows as a muted line under its label, at most two lines (its backtick spans drawn as code), and describes it whole to a screen reader without naming it; hints are found by value, so items sharing a value share one.<br>`open`: Whether it is open.<br>`api`: The SDK's menu controller.<br>`openAt`: `openAt(payload, anchor)`: opens it for a subject at an element or a point (`{x, y}`), as a right-click on an area does; resolves once it closes. | `payloadchange`: `detail.value`: the subject it is about to open for, on every opening, the same subject again included. Set `items` for it here.<br>`action`: `detail.value`: the value of the item chosen. It closes after.<br>`checkedchange`: A checkbox item of `items` chosen: `detail.value`, the item's value; `detail.checked`, whether it turns on. `preventDefault()` refuses it. It closes after where the item sets `closeOnSelect`.<br>`valuechange`: A radio item of `items` chosen: `detail.value`, the item's value, which its radio group now holds and checks. `preventDefault()` refuses it.<br>`openchange`: `detail.value`: whether it opens or closes, `detail.reason` why. `preventDefault()` keeps it as it is. | none |
| `<tower-menu-button>`, `/lib-ui/menu.js` | `for`: The id of the `<tower-menu>` it opens.<br>`payload`: The subject it opens the menu for.<br>`label`: The button's accessible name: `Menu` when absent on its own ⋯; a page's button keeps its own when absent. | none | none | none |
| `<tower-menu-area>`, `/lib-ui/menu.js` | `for`: The id of the `<tower-menu>` it opens.<br>`payload`: The subject it opens the menu for. | none | none | `open`: While its menu is open for its subject, however it was opened. |
| `<tower-popover>`, `/lib-ui/popover.js` | `id`: Required: the name its buttons give in `for`.<br>`label`: Its accessible name.<br>`side`: The side of its button it opens on: `bottom`, the default, `top`, `left` or `right`. It flips when there is no room.<br>`align`: How it lines up with its button along that side: `start`, `center`, the default, or `end`.<br>`offset`: The gap between it and what it opens beside, in pixels: 4 when absent.<br>`initial-focus`: Where the focus goes as it opens: `none` leaves it where it is, as a popover over a selection must; absent, its first focusable element, or itself. | `open`: Whether it is open. Set it to open it beside its first button drawn, or to close it; setting it fires no `openchange`.<br>`body`: The element it shows: put its content here, drawn whether it is open or not. It scrolls inside the popover when its content is taller than the room beside its button.<br>`openFrom`: `openFrom(element)`: opens it beside `element`, any element in the page; resolves once it closes.<br>`openAt`: `openAt(anchor)`: opens it beside `anchor`, an element or anything with a `getBoundingClientRect()` (a text selection's place), read again on every animation frame while it is open, so it follows what moves; resolves once it closes. A popover opened only this way needs no button. | `openchange`: `detail.value`: whether it opens or closes, `detail.reason` why (`trigger-press`, `escape-key`, `outside-press`, `focus-out`, `window-blur`, `anchor-hidden`). `preventDefault()` keeps it as it is. | none |
| `<tower-popover-button>`, `/lib-ui/popover.js` | `for`: The id of the `<tower-popover>` it opens. Its button, the first inside it, is marked `data-owned="attributes"`; while the popover is open beside it, the button has `aria-expanded="true"`. | none | none | none |
| `<tower-split>`, `/lib-ui/split.js` | `orientation`: `horizontal`, the default: the panes side by side; `vertical`: stacked.<br>`sized`: `first`, the default, or `last`: the pane whose size the split holds in px as it resizes; the other takes the rest.<br>`size`: The sized pane's size, a CSS length: the px a viewer kept. Absent, it is `default-size`.<br>`default-size`: Its size until a viewer drags, a CSS length (`clamp(20rem, 22vw, 28rem)`, `38vh`), resolved again as the split resizes. A double-click on the grip goes back to it.<br>`min`: The sized pane's least size, a CSS length, `0px` when absent.<br>`max`: Its greatest, a CSS length whose `%` is of the whole split: `calc(100% - 480px)` keeps 480px for the other pane.<br>`step`: Px an arrow key moves the grip, 24 when absent; Shift moves ten steps.<br>`label`: The grip's accessible name (`sidebar width`).<br>`tip`: The grip's tip, written as its `data-tip` for a page whose tips read that (the tower page's do): how to use it, since the grip draws nothing until it is pointed at.<br>`disabled`: The grip is gone: the sized pane takes its content's size, the other the rest, and `size` waits for the grip's return. | none | `sizechange`: `detail.value`: the sized pane's size in px, on every move of a drag or a key. `preventDefault()` keeps the size it had.<br>`sizecommit`: `detail.value`: the size in px once a drag or a key ends, or `null` once a double-click returned it to `default-size`. Keep it as the viewer's (`tower.store`) and write it back as `size`; forget it on `null`. | `dragging`: While the grip is dragged. |
| `<tower-tabs>`, `/lib-ui/tabs.js` | `tabs`: The tabs, as JSON: each `{value, label, disabled?}`, in order. A tab added gets an empty panel; a tab gone takes its panel with it; a tab kept keeps its panel and what it holds, though a frame in a panel moved to another place loads its page again.<br>`value`: The value of the tab shown; absent, the first. Written back from `valuechange`, or set to open at a tab, it is applied with no event.<br>`label`: The list's accessible name.<br>`orientation`: `horizontal`, the default: the tabs in a row above the panels; `vertical`: a column beside them, moved along by the up and down arrows. | `value`: The value of the tab shown, or null.<br>`panel`: `panel(value)`: the element of the tab `value`'s panel, to fill; it throws for a value no tab has.<br>`api`: The SDK's tabs controller. | `valuechange`: `detail.value`: the value of the tab a viewer showed, `detail.reason` why (`item-press`, `list-navigation`). `preventDefault()` keeps the tab shown. | none |
| `<tower-toolbar>`, `/lib-ui/toolbar.js` | `label`: Its accessible name. | `body`: The element its buttons go in, each inside a `<tower-toolbar-button>`. It lays them out in a row that wraps.<br>`focus`: `focus()`: moves the focus to its button that holds its tab stop: the one focused last, or the first. | none | none |
| `<tower-toolbar-button>`, `/lib-ui/toolbar.js` | none | none | none | none |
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
button under the pointer read `--hover`. The outer elements are yours to lay
out: `<tower-combobox>` is a block, `<tower-menu>` is out of the page's flow (`position: fixed`, its content in the top
layer), `<tower-dialog>` is out of it too, its backdrop and box in the top layer (the backdrop reads `--backdrop`, the
box `--radius-card`, its title the display face and the heading tokens), `<tower-drawer>` is out of it too, its
backdrop (`--backdrop`) and sheet (`--radius-card` on its inner corners, a `--line-strong` grip on a bottom or top one)
in the top layer, `<tower-popover>` is out of it too, its box
(`--radius-card`) in the top layer and its body padded by `--sp-l`, `<tower-popover-button>`, `<tower-toolbar-button>` and `<tower-collapsible-button>` are `display: contents`, so
your button lays out where it is drawn, `<tower-toolbar>` is a block, its buttons a row that wraps with 2px between them, `<tower-collapsible>` is a block, its panel a block under the part that shows, `<tower-menu-area>` turns off iOS's long-press
callout, `<tower-split>` is a grid its panes fill, its grip an 8px box that takes no room, a line drawn in its middle (`--line-strong` under the pointer
and while dragged, `--accent` focused), `<tower-choice>` is an inline flex row, a sunk track (`--sunk`) its options share, the chosen one raised on a
`--ui-background` box that slides to a new choice (not under reduced motion), `<tower-tabs>` is a block whose list and
panels fill it, a panel scrolling inside its room, the tab shown on `--sunk`, and the rest keep the browser's defaults.
Only these variables and the design's tokens are promised inside a `tower-*` element: its parts' `data-slot`
attributes, like the page's own classes and state classes, are reached by selectors at best effort and may change in
any release.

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

**Character.** Beside the palette and the scales, `/design.css` holds the tokens a theme sets to reshape every
renderer at once, each defaulting to an existing token or a fixed value, alike in both schemes and in more contrast:

| Token | What it sets | Default |
|---|---|---|
| `--primary`, `--on-primary` | the fill of the one emphasized action (`button.primary`), and its text | `var(--ink)`, `var(--panel)` |
| `--hover` | the fill under the pointer: rows, menu and palette items | `var(--panel-2)` |
| `--radius-card` | corners of cards, panels, popovers, dialogs, toasts and the terminal | `var(--radius)` |
| `--radius-control` | corners of buttons, fields, tabs, segments and rows | `var(--radius)` |
| `--radius-primary` | corners of the one emphasized action, `button.primary` (since 2.38) | `var(--radius-control)` |
| `--button-pad` | a button's padding where its place sets none of its own (since 2.38) | `var(--sp-xs) var(--sp-l)` |
| `--card-surface`, `--card-hover` | a worker's card, at rest and under the pointer: a card apart from the sidebar it sits on (since 2.38) | `var(--panel)`, `var(--card-surface)` |
| `--shadow-card` | a worker's card at rest | `none` |
| `--shadow-lift`, `--shadow-head` | a worker's card under the pointer, and the heads of views (a worker's head, a shelf's, the greeting), apart (since 2.38) | `var(--shadow)` both |
| `--heading` | the colour of headings, signs, the brand and the greeting (since 2.38) | `var(--ink)` |
| `--display-weight` | the display face's weight, as a number (100 to 900, not a keyword): headings and signs; a sign's number draws 100 heavier | `800` |
| `--name-weight`, `--label-weight`, `--brand-weight` | names, labels (chips and pills too) and the brand and the greeting, each a number (since 2.38) | `var(--display-weight)`, `var(--display-weight)`, `calc(var(--display-weight) + 100)` |
| `--heading-case`, `--heading-tracking` | headings and signs | `uppercase`, `.06em` |
| `--name-tracking` | names: callsigns wherever they are drawn | `.04em` |
| `--label-case`, `--label-tracking` | labels: `.eyebrow`, menu group labels, the heads of lists | `uppercase`, `.08em` |
| `--body-tracking`, `--body-leading` | the page's body text: its letter-spacing and its line height (since 2.38) | `normal`, `1.45` |
| `--p-plate-mix`, `--p-plate-edge-mix`, `--p-plate-text-mix` | a floor sign: how much of its project's colour fills its plate and edges it (the rest panel), and colours its name (the rest `--heading`), each a percent; `0%` all three draws a quiet sign in the panel's colours | `16%`, `45%`, `45%` |
| `--sign-bar`, `--sign-badge` | a floor sign's inset bar in its project's colour, its width (`0px` for none), and the height of the badge its number sits on (since 2.38) | `5px`, `22px` |
| `--side-surface`, `--side-rule` | the sidebar's fill, and the rule between it and the main pane (since 2.34) | `var(--panel)`, `var(--line)` |
| `--main-surface`, `--main-inset`, `--main-radius`, `--main-shadow` | the main pane's fill, its margin on every side, its corners and its elevation: a transparent sidebar and a panel main pane set in, rounded and raised float it over one ground (since 2.34) | `transparent`, `0px`, `0px`, `none` |
| `--main-pad` | how far what the main pane holds (a view's head and body, the shells) sits from its edges and above its foot; it is never rounder than that gap, so `0px` runs it to the pane's edges, its corners the pane's where they meet. The page lends it to the views it holds as `--pane-pad`, which a view's head and body read (`var(--sp-xl)` where nothing lends it, as in a dialog) (since 2.41) | `var(--sp-xl)` |
| `--dock-surface` | the main pane's foot, the shells' strip and their pane: its corners follow `--main-radius`, so on a raised main pane `transparent` lets it belong to the pane (since 2.38) | `var(--panel)` |
| `--status-edge`, `--status-ring-mix` | a worker card's status: the stroke's width on its leading side, and how much of the status colour its other sides mix into the line, a percent; `100%` with a thin edge is a full status border (since 2.34) | `4px`, `0%` |
| `--card-glow`, `--card-glow-mix` | a worker card's glow at rest: its blur, and how much of the card's status colour it is, a percent (a glow is a blur and a percent, not a colour, for the reason the status ring is) (since 2.38) | `0px`, `0%` |
| `--card-glow-hover`, `--card-glow-hover-mix`, `--card-glow-active`, `--card-glow-active-mix` | the same under the pointer, and on the selected worker's card: emphasis on what is active (since 2.38) | the resting glow |
| `--main-glow`, `--main-glow-mix`, `--main-glow-active`, `--main-glow-active-mix` | the main pane's glow, in the accent, at rest and while focus is in it (since 2.38) | `0px`, `0%`, then the resting glow |
| `--tree-line`, `--tree-radius` | a `.tree`'s lines (a crew hung from its head): their colour, and the rounding of each elbow (since 2.40) | `color-mix(in oklab, var(--line-strong) 75%, transparent)`, `7px` |

`.tree` (since 2.40) draws a list hung from the row above it, as the page draws a crew under its head: a trunk, and a rounded elbow
into each item. It takes its geometry from the renderer, which sets it on the list: `--tree-indent` (the trunk's place,
in from the list's edge), `--tree-x` (from the trunk to the items) and `--tree-gap` (between items); and on each item
`--tree-y` (where its elbow turns in, from its top), with `--tree-edge` and `--tree-rim` for an item with borders (its
left border's width, and its top and bottom borders'), and `--tree-style: dashed` with a `--tree-branch` image for a
dashed elbow. An item keeps its `::after`; the tree draws with its `::before`.

A page's terminal takes `--enamel` (its background), `--term-fg` (its text) and its sixteen ANSI colours
(`--ansi-black`, `--ansi-red`, `--ansi-green`, `--ansi-yellow`, `--ansi-blue`, `--ansi-magenta`, `--ansi-cyan`,
`--ansi-white`, and each as `--ansi-bright-<name>`) as the page computes them, so a stylesheet that sets them
recolours it (since 2.34). The ANSI colours are alike in both schemes: a theme that wants them per scheme sets them in
its scheme's block. `npm run tool:contrast` measures
the role pairs (`roles` in `src/shared/design.ts`) as it does the palette's.

A bundled extension's client holds what a renderer draws of that extension. `/x/drafts/drafts.js` edits a floor's
drafts over the generic `collection/*` verbs: the floor's drafts collection while the extension is on there
(`draftsOf`), keeping a prompt the new-worker form closed on (`keepUnsent`), and putting a deleted draft back
(`discard` answers what it deleted, `restore`). `wireSpawn` of `/lib/spawn.js` takes it as `io.drafts` and
`paletteEntries` of `/lib/palette.js` takes its `draftsOf` in its context, both from your renderer, so a page runs
only the drafts client its provider serves. `/x/reviews/reviews.js` holds the review threads' format, and
`/x/policies/policies.js` a policy's rule and slots in words and where it stands. `clientOf(url, without)` of
`/lib/client.js` imports one, and answers `without` when another extension provides the capability with no such file.

## Types outside the checkout

`tower types <dir>` makes a folder anywhere typecheck against this tower's library. It needs no
running tower:

```sh
tower types .
```

It writes `<dir>/.tower/`: the declarations TypeScript emits for the library, the markdown editor and the bundled
extensions' clients, those of every package they name (zod and xterm today, worked out from the declarations), and a `tsconfig.json` to extend.
Add this to the folder's own `tsconfig.json`, which `tower types` also prints:

```json
{ "extends": "./.tower/tsconfig.json" }
```

- **What it maps:** `/lib/*.js`, `/lib-ui/markdown-editor.js` (the other elements' declarations name the UI SDK's types,
  which are internal; the editor's engine stays out too), `/tower.js` (`window.tower`, with its `tower` global) and `/x/<cap>/*.js` for each
  bundled extension's client, so an extension that `wants` drafts is typed against drafts' client.
- **What you bring:** `@types/node`, in the folder. Server code needs it anyway, and the tsconfig names it.
- **`paths` of your own** replace the ones you extend, as a tsconfig's `paths` always do. `tower types` warns when your
  tsconfig has them and prints the lines to copy in.
- **Refreshing:** run it again after the tower moves. `.tower/types/stamp.json` names the API version the folder was
  typed against. The same code gives the same files.
- **Committing them:** `.tower/.gitignore` keeps the folder out of git, since a committed copy goes stale against the
  tower. If your own CI needs to typecheck, replace that file's contents with the one line `!node_modules`, which
  beats a root `.gitignore`'s `node_modules` so the vendored packages are committed too. A later `tower types` leaves
  your file as it is.
- **`skipLibCheck` is off** in the tsconfig you extend, so a package missing from the declarations is an error and
  not a quiet `any`. If a package of your own has broken types, turn it on in your tsconfig, knowing that.

The declarations are built by the checkout's own TypeScript, so a checkout needs `npm ci` with its dev dependencies, and
kept in `<root>/cache/types/`, a cache keyed by the code. A file's path under `.tower/types/` is no more contract than
its path under `src/`: import from `/lib/`.
