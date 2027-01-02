---
{
  "reviewed": "2027-01-02",
  "type": "library",
  "name": "The tower's elements (/lib-ui/)",
  "summary": "The tower-* custom elements a page or an extension's client draws as tags, served at /lib-ui/<module>.js: each builds the UI SDK's ui-* parts inside itself, so menus, comboboxes, the dialog, the drawer, the split, popovers, the toolbar and the collapsible get the SDK's keyboard, focus, placement and dismissal while views keep drawing html as strings through the morph; the markdown editor stands on an engine of its own, CodeMirror, bundled the same way.",
  "in": "tower-core",
  "refs": [
    "hub/renderers/playground/scenes/card-head.js",
    "hub/src/lib-ui/picker.ts#elements",
    "hub/src/shared/pickable.ts#pickable",
    "hub/renderers/playground/scenes/picker.js",
    "hub/src/lib-ui/composer.ts#elements",
    "hub/renderers/playground/scenes/composer.js",
    "hub/src/lib-ui/menu.ts#elements",
    "hub/src/lib-ui/zoom.ts#elements",
    "hub/src/lib-ui/viewport.ts#followViewport",
    "hub/renderers/playground/scenes/viewport.js",
    "hub/renderers/playground/scenes/zoom.js",
    "hub/src/lib-ui/combobox.ts#elements",
    "hub/src/lib-ui/trigger-menu.ts#elements",
    "hub/src/shared/mention-offers.ts#offerMentions",
    "hub/renderers/playground/scenes/trigger-menu.js",
    "hub/src/lib-ui/dialog.ts#elements",
    "hub/src/lib-ui/drawer.ts#elements",
    "hub/renderers/playground/scenes/drawer.js",
    "hub/renderers/playground/scenes/menu-in-dialog.js",
    "hub/src/lib-ui/split.ts#elements",
    "hub/src/lib-ui/popover.ts#elements",
    "hub/renderers/playground/scenes/popover-sheet.js",
    "hub/src/lib-ui/worker-card.ts#elements",
    "hub/src/lib-ui/fields.ts#elements",
    "hub/src/shared/past.ts#pastReadsOf",
    "hub/src/shared/past.ts#archivedWorker",
    "hub/renderers/playground/scenes/worker-card.js",
    "hub/src/lib-ui/toolbar.ts#elements",
    "hub/src/shared/elements.ts#toolbarHtml",
    "hub/src/shared/elements.ts#toolbarButtonHtml",
    "hub/src/lib-ui/collapsible.ts#elements",
    "hub/src/lib-ui/sdk.ts#relay",
    "hub/src/lib-ui/contract.d.ts#ElementContract",
    "hub/src/lib-ui/look.css",
    "hub/src/tower/served.ts#bundledModule",
    "hub/src/tower/served.ts#LIB_UI_BUNDLES",
    "hub/src/lib-ui/markdown-editor.ts#elements",
    "hub/src/lib-ui/markdown-engine.ts#createEditor",
    "hub/renderers/playground/scenes/markdown-editor.js",
    "hub/src/tower/served.ts#servedModule",
    "hub/src/tower/served.ts#libUiUrls",
    "hub/src/shared/elements.ts#subjectHtml",
    "hub/src/shared/elements.ts#comboboxHtml",
    "hub/src/shared/elements.ts#subjectAreaHtml",
    "hub/src/shared/elements.ts#subjectButtonHtml",
    "hub/src/shared/elements.ts#popoverHtml",
    "hub/src/shared/elements.ts#popoverButtonHtml",
    "hub/src/shared/elements.ts#menuHtml",
    "hub/src/shared/dom-id.ts#domId",
    "hub/src/lib/elements.ts",
    "hub/test/lib-ui.test.ts",
    "hub/test/library.ts#elementsOf",
    "hub/scripts/lib-ui-check.ts",
    "hub/scripts/playground-check.ts",
    "hub/renderers/playground/scenes.js#SCENES",
    "hub/renderers/playground/playground.js",
    "hub/docs/extending/library.md",
    "hub/src/lib-ui/choice.ts#elements",
    "hub/src/shared/elements.ts#choiceHtml",
    "hub/src/lib-ui/tabs.ts#elements",
    "hub/src/shared/elements.ts#tabsHtml",
    "hub/src/lib-ui/listbox.ts#elements",
    "hub/src/shared/elements.ts#listboxHtml",
    "hub/renderers/playground/scenes/listbox.js"
  ]
}
---
Each module of `src/lib-ui/` is served at `/lib-ui/<module>.js`
([`servedModule`](ref:hub/src/tower/served.ts#servedModule)); importing it defines its elements:
[`/lib-ui/menu.js`](ref:hub/src/lib-ui/menu.ts#elements) `<tower-menu>`, `<tower-menu-button>` and
`<tower-menu-area>`, [`/lib-ui/combobox.js`](ref:hub/src/lib-ui/combobox.ts#elements) `<tower-combobox>`,
[`/lib-ui/picker.js`](ref:hub/src/lib-ui/picker.ts#elements) `<tower-picker>`,
[`/lib-ui/composer.js`](ref:hub/src/lib-ui/composer.ts#elements) `<tower-composer>`,
[`/lib-ui/trigger-menu.js`](ref:hub/src/lib-ui/trigger-menu.ts#elements) `<tower-trigger-menu>`,
[`/lib-ui/dialog.js`](ref:hub/src/lib-ui/dialog.ts#elements) `<tower-dialog>`,
[`/lib-ui/drawer.js`](ref:hub/src/lib-ui/drawer.ts#elements) `<tower-drawer>`,
[`/lib-ui/split.js`](ref:hub/src/lib-ui/split.ts#elements) `<tower-split>`,
[`/lib-ui/rail.js`](ref:hub/src/lib-ui/rail.ts#elements) `<tower-rail>`,
[`/lib-ui/popover.js`](ref:hub/src/lib-ui/popover.ts#elements) `<tower-popover>` and `<tower-popover-button>`,
[`/lib-ui/worker-card.js`](ref:hub/src/lib-ui/worker-card.ts#elements) `<tower-worker-card>` and `<tower-worker-card-trigger>`,
[`/lib-ui/fields.js`](ref:hub/src/lib-ui/fields.ts#elements) `<tower-fields>`, the fields extensions publish about one subject, wrapping no SDK part since it draws a list and takes no input,
[`/lib-ui/toolbar.js`](ref:hub/src/lib-ui/toolbar.ts#elements) `<tower-toolbar>` and `<tower-toolbar-button>`,
[`/lib-ui/collapsible.js`](ref:hub/src/lib-ui/collapsible.ts#elements) `<tower-collapsible>` and `<tower-collapsible-button>`,
[`/lib-ui/choice.js`](ref:hub/src/lib-ui/choice.ts#elements) `<tower-choice>`,
[`/lib-ui/tabs.js`](ref:hub/src/lib-ui/tabs.ts#elements) `<tower-tabs>`,
[`/lib-ui/listbox.js`](ref:hub/src/lib-ui/listbox.ts#elements) `<tower-listbox>`,
[`/lib-ui/zoom.js`](ref:hub/src/lib-ui/zoom.ts#elements) `<tower-zoom>`,
[`/lib-ui/markdown-editor.js`](ref:hub/src/lib-ui/markdown-editor.ts#elements) `<tower-markdown-editor>`. Why they
wrap the SDK this way is [[tower-elements-wrap-the-sdk]].

- **The outer tag is the contract.** Its attributes, properties, events and custom states, each listed with what it
  means in the module's `elements` export ([`ElementContract`](ref:hub/src/lib-ui/contract.d.ts#ElementContract)).
  `served-exports.json` lists them under `libUi` with the minor each arrived in, read in node by
  [`elementsOf`](ref:hub/test/library.ts#elementsOf), and `docs/extending/library.md`'s elements table is generated from the
  same data ([[renderer-api-contract]]). The `ui-*` parts inside are implementation: never listed, written or styled
  outside `/lib-ui/`.
- **Built at connect, nothing written on itself.** An element builds its parts once and keeps them across a move;
  inputs are attributes a pure render writes (plain, mapped into the part they mean, or parsed: `options` as JSON),
  properties only for what no render holds (a menu's `items`, the SDK's `api`). It shows its own state through
  `ElementInternals` (`tower-menu-area:state(open)`), so a page marks it `data-owned="children"` and the morph
  ([[renderer-shared-modules]]) loses nothing. Its SDK events are fired again on it, bubbling and cancelable
  ([`relay`](ref:hub/src/lib-ui/sdk.ts#relay)), so a core view listens on its host; one the element refused itself is
  not, since it never happened, nor one that bubbled to the part from an element inside it (a `<tower-choice>` in a
  `<tower-tabs>` panel), which is that element's. That element's own event bubbles on through every element around it, so
  a listener on an element holding others reads `e.target` to hear its own: a `<tower-menu>` inside a `<tower-dialog>`
  closed by Escape fires an `openchange` the dialog's listener hears too, and the dialog stays open only because it
  checks ([playground scene](ref:hub/renderers/playground/scenes/menu-in-dialog.js)). The check comes before any
  `preventDefault()`, since `relay` hands a cancel back to the part, so one refusing a nested element's change
  refuses it there. The events keep bubbling, since
  views, renderers and extensions delegate them (`valuechange` on a view's host, the phone's `opened` and `closed` on
  its screen), and each holding element's events say so in its contract.
- **One subject menu per page.** The [worker heads scene](ref:hub/renderers/playground/scenes/card-head.js) shares one across three mounts of `tower/card` with the library’s contributions and tabs fills. `<tower-menu>` holds the SDK's data menu; each subject's area and ⋯ button name it by
  `for` and the subject by `payload`, and its owner sets `items` on `payloadchange`, which it fires on every opening:
  the SDK says a payload only when it changes, so an opening for the subject it was last filled for is said too, before
  its `openchange`, and the menu is filled as the page stands then. The area handles `contextmenu`
  and a long press itself, by the SDK's own context trigger's rules (a finger may move 10 px, the browser's long-press
  menu is refused while it is down, the click its release makes after a hold is eaten) without binding the SDK's hold,
  which writes on the element it binds, and opens the menu at the point through the SDK's controller; the menu marks the areas of
  the subject it is open for, however it opened. An area is no tab stop of its own: the keyboard reaches the subject
by its ⋯. A checkbox item is drawn with its check at its end, from a `<template>` the menu holds for the SDK's data
menu to copy, and its `checkedchange`, which doesn't bubble, is fired again on the menu with the item's value. A radio
item shows the check of the one its group holds, from the same template, and its group's `valuechange`, which doesn't
bubble either, is fired again on the menu with the item chosen; the owner writes the choice back into `items`.
- **A menu from the page's own button.** A `<tower-menu-button>` drawn with a `<button>` inside binds that button as the
  SDK's trigger instead of drawing its ⋯: the SDK writes its marks and anchor on it, its look and text stay the page's
  (the ⋯ look is scoped to the element's own button), and the page leaves it out of any redraw.
- **A menu as a sheet.** `<tower-menu presentation="sheet">`, opened from a trigger (a context opening stays a popover,
  the SDK's rule), rises from the foot as a bottom `<tower-drawer>` does: the width up to 40rem, centred, its grip over its
  rows, each row a finger's height (44 px), its hints as lines under their labels. The phone hosts the shared subject
  menu so ([menu sheet scene](ref:hub/renderers/playground/scenes/menu-sheet.js)).
- **One SDK core.** `/lib-ui/sdk.js` is internal: the SDK entries in use bundled once, packages inlined, minified
  ([`bundledModule`](ref:hub/src/tower/served.ts#bundledModule), one of
  [`LIB_UI_BUNDLES`](ref:hub/src/tower/served.ts#LIB_UI_BUNDLES)), never through `/vendor/`, since popups on two cores
  can't share a layer stack. It adopts [`look.css`](ref:hub/src/lib-ui/look.css), the tower's look for the parts,
  which reads the SDK's `--ui-*` variables, each set on the outer element from a design token: the mapping in the
  design's cascade layer, so a component of the design can re-point one on an element it holds, the parts' rules in
  the elements' layer ([[cascade-layers]]).
- **A dialog the page fills.** `<tower-dialog>` holds the SDK's modal dialog: its backdrop, focus taken as it opens
  (onto the dialog itself, so reading starts at the top) and kept inside, Escape, a press outside and the page made
  inert are the SDK's, and focus goes back where it was when it closes. Its `label` is its title and its accessible
  name; a close button after its body closes it. The page puts what it shows in its `body` property, which scrolls
  inside a box sized for reading beside an index and never past the window, or, with `size="fit"`, a narrower one as
  tall as what it holds, for a short question such as a confirm; `open` opens and closes it, and its
  `openchange` is fired again on it. The page's `board.dialog` region draws in it ([[ui-model]]). Under 640 px the
  document and image dialog (`image-preview`) is the whole screen, and while the keyboard is open the part of it above
  the keyboard where the renderer follows the viewport, so a composer at its foot stays in view as one types on a
  phone; only then, so a page that can be pinch-zoomed zooms the dialog with the rest of it.
- **The part of the screen above the keyboard.** [`followViewport`](ref:hub/src/lib-ui/viewport.ts#followViewport) on a
  renderer's root keeps there the visual viewport's height (`--visual-viewport-height`) and how far iOS pans the page
  (`--visual-viewport-top`), the keyboard's inset (`--keyboard-inset`) and `data-keyboard` while it is open, measured by
  the SDK's `bindViewport`. A layer fixed to the screen that holds a field is that height from that top: the phone's
  frame and the whole-screen dialog. The phone calls it, and the page
  while it is narrower than 640 px, the only width that reads it; its [playground scene](ref:hub/renderers/playground/scenes/viewport.js) draws a phone-width page
  in a frame.
- **A drawer the page fills.** `<tower-drawer>` holds the SDK's drawer: a modal sheet from the edge its `side` names
  (bottom by default, top, left or right), dragged and flung back to that edge by the SDK's spring, its backdrop, focus
  taken onto the sheet as it opens (so a touch raises no keyboard), Escape, a press outside and the page made inert
  the SDK's too. Its `label` is its title; a bottom or top sheet is as tall as its body, at most 85% of the window,
  with a grip, and a side one the window's height. The page fills its `body`, which scrolls inside the sheet, a drag
  on it scrolling it before the sheet moves; `open` opens and closes it and its `openchange` is fired again on it.
  Once it has opened or closed, however (its `open` set, or the viewer), it fires a bubbling `opened` or `closed`, so a
  renderer with history hears every drawer a view opens inside its element and gives each an entry of its own
  ([playground scene](ref:hub/renderers/playground/scenes/drawer.js)). It is a touch screen's place for what a
  popover holds beside a button on a fine pointer.
- **A rail any renderer drops in.** `<tower-rail>` ([[rail]]) is the one element that reads the tower itself: it draws
  `railEntries` from `window.tower` (the board, `GET /renderers`, `tower.store`), so a renderer writes the tag and
  nothing else. It keeps each entry's place as the host's location moves (`located()` for a move with no
  `hashchange`), fires `reselect` for the open entry pressed again, puts the renderer's own controls in its `foot`, and
  draws nothing framed (`:state(empty)`). Its look is in `look.css`: a mark in a rounded square, the label under it, the
  open entry a fill. It is as wide as its longest label, "Extensions", needs to stand whole in every theme (`--rail-w`,
  78px), so no entry's name is cut. A tally past 99 says "99+", so a badge stays the size of the mark it sits on.
- **A split that holds pixels.** `<tower-split>` moves its two element children into the SDK's resizable group at
  connect, one of them sized. The SDK's model is percent of the space the panels share, so the element keeps px as its
  contract: `size`, `default-size`, `min` and `max` are CSS lengths, resolved together by inline-styled probes inside it, one
  layout for all three (their `%` of the whole split), and on every resize of the group, before the frame is painted,
  it hands the SDK the bounds, the arrow keys' step (24px, Shift ten) and the layout, all in percent of the space its
  ResizeObserver entry reports: the SDK converts px with the space it measured last, which can be a frame old. The
  space is kept from that entry, so the grip's ARIA, rewritten on every move of a drag, reads no layout, and the first
  layout waits for the first entry rather than measuring at connect. The layout is set in a microtask, after the SDK has taken
  the new bounds. Only a viewer's changes (`drag`, `step-key`) fire `sizechange` and `sizecommit`; a double-click
  returns to `default-size` and commits `null`. `disabled` hides the grip and gives the sized pane its content's size
  over the SDK's inline flex, for layouts that size it themselves. The SDK makes every frame pointer-transparent while
  a grip is dragged. Its separator's ARIA describes the panel before the grip, in percent, so the element writes over
  it, after the SDK has, for the sized pane: `aria-controls` names it and `aria-valuenow`, `-min` and `-max` are its px,
  so a split sized `last` (the shells) reads as the shells, growing as they do. `tip` becomes the grip's `data-tip`;
  the grip is an 8px box whose margins take its size back, so it takes no room and a pointer resting on it is over it. It has no string builder: the page
  writes it once in its html, and since the morph leaves an owned element's children, a view redraws each pane by its
  id. WebKit's check covers its keys only: the harness's synthetic mouse holds no button
  (`buttons` 0), and the SDK ends a drag on such a move.
- **A popover beside the page's own button.** `<tower-popover>` holds the SDK's non-modal popover, its content kept in
  the page while closed so the page fills its `body` on every draw. `<tower-popover-button>` is the SDK's popover
  trigger under the tower's tag, defined through the SDK's `createParts` with `<tower-popover>` among its owners, so
  its `for` names the tower's element; `<tower-popover>` takes its button's registration and hands it to the SDK root
  inside ([`register`](ref:hub/src/lib-ui/popover.ts#TowerPopover)). It binds the button the page draws and redraws
  itself, which the SDK writes its ARIA, an id and its CSS anchor on: the button is marked `data-owned="attributes"`,
  so the morph keeps them ([[drawn-or-owned]]), and a button without the mark is refused at registration. Placement,
  the second press on its own button, Escape, a press outside, focus leaving, a press into a frame, one running no
  script too (the SDK's own window-blur check, reported as `focus-out`; headless Chrome driven over CDP also delivers
  a press in a frame of another origin to the frame's element in the page, which the SDK closes on as `outside-press`
  first, so the popover scene also presses into a frame of its own origin, which only the blur closes on), and focus
  back to the button are all the SDK's. With no button, `openAt(anchor)` opens it beside an element or anything with a `getBoundingClientRect()`
  (a text selection's place: [[passage-picks]]), which the SDK reads every frame while open, so it follows what
  moves; it shares its core with `openFrom`. `initial-focus="none"` opens it without taking the focus, and `offset`
  sets its gap. `presentation`, passed to the SDK's root, makes it a bottom sheet: `sheet` always, `auto` on a small
  touch screen, decided each time it opens. The sheet is modal and swiped down to close, and it looks as a bottom
  `<tower-drawer>` does, its grip and its title (its `label`) drawn only then. One opened inside a drawer stacks on it,
  its fields still the form's, and Escape or a swipe closes it alone. Like the drawer it fires a bubbling `opened` or
  `closed` once it has opened or closed as a sheet however, from the SDK's `openchangecomplete`, so a renderer with
  history gives its sheet an entry too; beside its button it says neither, so a popover a phone view shows (a reaction
  picker, a held passage) takes no Back entry ([playground scene](ref:hub/renderers/playground/scenes/popover-sheet.js)).
- **A card about a worker beside its name.** `<tower-worker-card>` holds the SDK's hover card, one for every name on
  a page: each `<tower-worker-card-trigger>`, the SDK's hover-card trigger defined through `createParts` with the
  card among its owners as the popover's button is, names its worker by key in the SDK's own `payload` attribute
  (read again as it changes), and the card hands its registration, and the `update` its changed attributes send, to
  the SDK root inside. It reads the board from `window.tower`, as the rail does, and draws what the worker's head
  says: callsign, status, the badges extensions give the worker (`rankedBadges` of `/lib/layout.js`: its role, whose
  work it reviews), where it works, what it runs (its runtime's mark from `runtimeIcon` of `/lib/view.js`, its label, the
  model and effort), who hired it (`pairLineOf`, on a line of its own), what it is on, its context. Past the
  floor's effective `context.budget`, the card names the budget and colours the excess in the meter. Settings →
  Alerts sets the tower-wide percentage, which a project can override in the config. The
  badges are drawn by `badgeHtml` and `badgeCss`, the same ones the page's rows and heads use, so the card names no
  extension. Pressing the callsign copies it and briefly shows the result. While the worker waits on a permission it holds
  the shared answer form (`answerIn` of `/lib/answer.js`), so Allow and Deny are `ask/answer` with the form's own
  refusals; the gist, which would say the ask again, is left out then, and any other ask is left to where the worker
  is. A worker off duty is drawn as gone home: its callsign, where it worked, what it ran, who hired it and when it left, offering
  `open` alone. One the board left out is found in its floor's archive, read as the card first opens on it through the
  page's one reader of the archives ([`pastReadsOf`](ref:hub/src/shared/past.ts#pastReadsOf) of `/lib/cards.js`, which
  the page and Messages read through too, so a hover and an Open read each archive once), its latest session by
  [`archivedWorker`](ref:hub/src/shared/past.ts#archivedWorker); its badges are the board's adds, so one read from the
  archive has none. A key neither holds says its conversation is no longer kept. In each case the form is told of the
  card it followed last with no wait, so it never keeps another worker's ask under that name. A key names its worker
  through `workerCardOf` of `/lib/board.js`, the one Messages uses too. It draws only while open and as it opens, so a
  board moving under a closed card, as on every worker's step, costs the page nothing. Its actions, named by `acts`
  (`open`, `message`), fire `act` for the page with the worker's key and its card as drawn, which the page displays
  whole for a worker the board left out, since where a worker opens is the page's.
  Hover and keyboard focus open it after the SDK's delay; the SDK opens on focus only when the keyboard moved it
  (its modality, read from the frame's own keydowns), so Safari, whose Tab skips buttons by default, opens it on
  Option+Tab. A touch screen has no hover: the card takes a tap on a name in the capture phase, opening there in place
  of the press. Messages wraps every author, avatar and mention of a worker in a trigger.
- **A row of buttons as one tab stop.** `<tower-toolbar>` builds the SDK's toolbar inside itself and hands it to the
  page as its `body`; each `<tower-toolbar-button>` is the SDK's toolbar button under the tower's tag, finding that
  root around it, and binds the page's button inside, whose `data-owned="attributes"` mark keeps the `tabindex` the
  SDK writes through the morph (a button without it is refused as it binds). The roving focus, arrows, Home, End and
  the wrap are the SDK's; the row's layout (a wrapping flex row) is `look.css`'s. A region of arity `toolbar` draws
  it ([[passage-picks]]); the right-click menu is to stand on it and `openAt`.
- **A part that folds away.** `<tower-collapsible>` moves its children into the SDK's collapsible at connect, as the
  split moves its panes: its last element child into the panel, the rest into the root, where they always show. Its
  `<tower-collapsible-button>` is the SDK's collapsible trigger under the tower's tag, finding that root around it, and
  binds the page's button inside, whose `data-owned="attributes"` mark is checked at connect and on every redraw of
  the parts (a button without it is refused, said in the console). `open` is where it starts and live; its open state
  shows as `:state(open)`, followed from the SDK root's `data-open`. The panel's height is animated unless motion is
  reduced. In WebKit, a `<tower-collapsible-button>` the scene's morph drew before `/lib-ui/collapsible.js` loaded was
  never upgraded, so the scene imports the module before its first draw. The page's
  sidebar foot is its first user ([[sidebar-nav]]).
- **A choice is a radio group.** `<tower-choice>` holds the SDK's segmented control, its options drawn from the
  `options` JSON: one Tab stop on the chosen item, the arrow keys moving and choosing, wrapping at the ends, and no
  Home or End, as a native radio group. A key changes the value without a click, so a page reads `valuechange`; each
  item also carries its option's `data-` marks, so a click wiring that reads a pressed item still sees a press. A value written back is applied with
  the element's own `valuechange` held back, and the indicator raising the chosen item slides only after its first
  placement.
- **A listbox keeps its options in view.** `<tower-listbox>` holds the SDK's listbox, its entries drawn from the
  `options` JSON ([`listboxHtml`](ref:hub/src/shared/elements.ts#listboxHtml)): options, each shown as its words or as
  the markup it carries, and headings, each opening a group of the options after it whose label sticks to the top of
  the list while they scroll under it. Its value is a JSON array, written back with its `valuechange` held back as a
  choice's is. With `multiple` it is the SDK's manual model: the arrow keys move focus, a press or Space toggles, Shift
  extends from the last option chosen keeping what was chosen before, Ctrl or ⌘ with A chooses all, then none. Options
  chosen one after another join into one tinted band with one accent bar, rounded only at the run's ends, so a range
  reads as one thing ([playground scene](ref:hub/renderers/playground/scenes/listbox.js)). `reveal(value)` scrolls an
  option to the list's middle with focus left where it is, for a search beside it; `focusOn(value)` puts focus on it.
- **Markdown kept as written.** [`<tower-markdown-editor>`](ref:hub/src/lib-ui/markdown-editor.ts#elements) is the
  one element on no SDK part: CodeMirror 6 under it ([`createEditor`](ref:hub/src/lib-ui/markdown-engine.ts#createEditor)),
  bundled once as `/lib-ui/markdown-engine.js`, the second of `LIB_UI_BUNDLES` (CodeMirror's state package must be
  one instance on a page), and loaded only by a page importing the element. The document is the markdown text, so an
  untouched text comes back byte for byte and an edit changes only what was typed; the language is `@lezer/markdown`
  with GitHub's extensions, no languages embedded in code blocks. `appendText` (API 2.166) adds text as a separate
  undo step without moving the caret, so a completed upload leaves intervening edits intact. It is styled in place, Obsidian's live preview: the
  markers (`#`, `**`, backticks, a link's url) hidden off the lines the selection touches, held as they are while a
  mouse button is down so a drag doesn't move the text under it. Where the selection doesn't touch them, a bullet
  list's mark draws as a bullet and a task's as a box whose click changes the one character inside its brackets (one
  undo step); off the selection's lines a quote's `>` hides beside a bar and a fence's marks dim. A table at the top
  level whose lines the selection doesn't touch draws as a grid, a block widget from a `StateField` (a view plugin may
  not replace whole lines), held while a mouse button is down as the rest; a press on a cell puts the caret in that
  cell's source, which then shows in its place. Enter on a list item writes the next item's marker (the same bullet,
  the next number, an unchecked box), and on an item with no text takes its marker off, ending the list: written in
  the engine, since `@codemirror/lang-markdown`, which has it, brings the HTML, CSS and JavaScript languages. The element draws a
  `<tower-popover>` of its own over a selection, holding a `<tower-toolbar>` of format buttons, and another under a
  `/` typed at a line's start, a listbox of blocks the engine's keys move through; a command with steps (the table:
  its columns, then its rows) offers each step's choices in the same listbox under a trail of the steps taken,
  Escape stepping back one: neither takes the focus, so the
  engine says only where the selection is and whether it is one to format, and formats it (a wrap, or an unwrap of
  the node it is inside, read from the syntax tree). The toolbar lines up with where the selection starts (its first
  line, whichever way it was made), clamped inside the editor's left and right edges; it stands above that line, or
  below the selection's last line when the text's view (the editor less the search panel) has no room above, or
  just inside the view's top edge when neither line has room in view, so it never leaves the editor; its buttons'
  tips stand on the side it does (`data-tip-side`), above it or below. ⌘B, ⌘I and ⌘E run the same formats while the
  focus is in the text; CodeMirror's keymap takes them (`preventDefault`), so the page's own chords, which skip a
  key already taken, never see them. A grip beside the block under the mouse (on a touch screen, the block holding
  the caret), pointer events with the pointer captured, drags a block among its siblings (the top level's blocks, or
  a list's items with their nested ones): the drop cuts the block's lines with the lines between it and the next and
  sets them down at the new place, one change and one undo step, so the text changes only by the move, unless that
  would join the block to one beside it (the top level holding fewer blocks, as a paragraph set right under a list
  does): then the fewest blank lines that keep it apart go with it. The search
  panel is CodeMirror's `@codemirror/search` with a panel the element draws (`createPanel`): a find field with a
  count of the matches, case, whole-word and regular-expression switches, previous, next and close, and replace
  unless `readonly`; the engine hands it only the search's commands. It imports `/lib-ui/popover.js` and `/lib-ui/toolbar.js`, the
  one element module importing others. It fires its own `input` and `change` with
  `detail.value` and stops the ones its editable content fires; `value` set replaces the text with no event and a
  fresh undo history, as a text field's does; `readonly` keeps it focusable, selectable and searchable.
- **Tabs keep their panels.** `<tower-tabs>` holds the SDK's tabs with manual activation, every panel `keep-mounted`
  and hidden while closed, so a frame inside keeps its page across a switch. Its `tabs` JSON is drawn keyed by value:
  a kept tab keeps its button and its panel, and only an element out of its place is moved, since a moved frame loads
  again. `value` written from outside (a dialog opened at a tab) shows that tab with no event. `panel(value)` hands
  the page the element to fill, inside the SDK's panel part.
- **A frame that zooms its content.** `<tower-zoom>` moves its children into a frame of its own primitive, defined
  with the SDK's `definePrimitive` and rendered by `createParts` as an inner `<tower-zoom-frame>`, the root the SDK
  writes its marks on, so nothing is written on the outer tag. The pan and zoom are the SDK's `createViewport`: a drag
  pans, a pinch and a trackpad's pinch zoom at the point they hold, and `+`, `-` and `0` zoom from the keyboard. The
  element's own wheel zooms at the pointer for a plain scroll too, a mouse's or a trackpad's, so two fingers on a
  trackpad zoom rather than pan; `r` and `R` turn the content a quarter right and left, a view state only (the
  turned size is what the fit and the clamp measure). The element adds the fit: the content opens whole and centred inside the frame's
  `--zoom-padding`, enlarged at most `upscale` times (8); the zoom is bounded from the fit (no further out than it or
  the content's own size, no further in than eight times it, four at least), the content is clamped so it never
  leaves the frame (centred on an axis it fits, covering the frame on one it overflows, through the viewport's `set`),
  and while fitted it fits again as the frame or the content changes size. A double tap or double click, read from
  pointer events so a finger and a mouse are one gesture, zooms in at its point and back to fit. The frame takes
  `touch-action: none`, so the page never zooms under it ([playground scene](ref:hub/renderers/playground/scenes/zoom.js)).
  Under the frame, a bar shows the zoom and offers each gesture as a control: zoom out and in as plain buttons around
  the SDK's slider of the zoom, on a power-of-two scale with its level in percent beside it (its arrows step as the
  buttons do, so its value is never snapped off the real zoom), then a `<tower-toolbar>` of fit, 100%, turn left, turn
  right and reset. The frame's `bind` wires the bar to its own instance of the primitive and unwires it in
  its cleanup, so a viewer taken out of the page and put back drives its new instance; the bar redraws on each change
  of the view and as the frame resizes, which moves the zoom's bounds. `tower/image` draws its image in one, and so does
  Messages' attachment dialog.
- **One search box for several choices.** `<tower-picker>` builds the SDK's multiple combobox with filtering off.
  Its host frames it, writes the chosen keys and supplies a search function. [`pickable`](ref:hub/src/shared/pickable.ts#pickable)
  in `/lib/elements.js` puts the host's context first and groups the requested kinds from board cards, archives and
  messaging reads. Only the latest search draws. A paste adds unambiguous ids in a single `pick`, leaving unmatched
  words and reply numbers for the viewer. Private conversations require an explicit choice. A host with tokens
  handles Backspace and Left through `boundary` ([playground scene](ref:hub/renderers/playground/scenes/picker.js)).
- **One composer.** Messages and the Brief draw `<tower-composer data-owned="children">`. The host can supply the addressee
  (`slot="head"`), a row of removable items (`slot="items"`) and optionally the audience (`slot="hint"`).
  The shortcut beside the audience switches between Command+Enter and Enter through `tower.store` (`composer.enterSends`).
  On a coarse pointer without hover the shortcut is hidden and plain Return always adds a line, so the on-screen
  keyboard cannot send a partial draft even when Enter sends on desktop. A hardware keyboard still sends with Command or Control plus Enter.
  A host that must hold the send sets `held` to the reason: the reason is said beside Send in place of the shortcut,
  Send is `aria-disabled` and described by it, so it stays reachable and says why it does nothing (API 2.180).
  The shortcut names the action in the button's words (`⌘↩ to reply`, `Enter to start`). `allow-empty` lets Send go
  with no words and no items, for a form whose prompt is optional.
  The element reports picked, pasted and dropped files through `attach`. Its `send` event pairs the words with
  the host's items. The host knows where to keep files and when to clear the draft
  ([playground scene](ref:hub/renderers/playground/scenes/composer.js)). The Brief uses temporary uploads, keeping
  numbered markers in the draft at the caret and resolving them to paths before the plain text check and submission
  ([[prompt-images]]). Messages keeps its files in Attachments. A named button in the items slot with
  `data-preview-src` opens that image in the same `tower-dialog` and `tower-zoom` as a posted image, titled by
  the button's `title`. Messages supplies the local object URL. The Brief reads `upload/<name>` by the basename
  of the temporary path (API 2.176), so a restored draft can preview the image without storing its bytes twice.
  The read accepts only completed image files in the user's private upload directory, excluding links.
  Beside Attach sit its tools, the `composer.tools` region every host mounts on its draft through `composerTools`; a
  tool hands text back with `insertText`, and the composer makes the edit in the draft the tool was started in, never
  the one focused when it arrives ([[composer-tools]]).
- **Suggestions at the caret.** `<tower-trigger-menu>` goes around a page's own `<textarea>` or `<input>` and moves it
  into the SDK's trigger menu as it is put in the page. Its `char` typed where a word starts opens a list at the caret,
  its `items` (each a label, a quieter hint and keywords) narrowed as the viewer types. A field with several triggers
  can declare `chars` and assign each item to a trigger; choosing one replaces the char
  and what was typed with the char, the label and a space. The SDK binds its keys on the field, so an Enter or a Tab the
  list takes has its default prevented there. The composer listens above the field and skips one
  whose `defaultPrevented` is set, whichever listener was added first. Every composer that writes a message or a
  prompt (Messages' boxes, a worker's Brief, Quote's notes) offers the workers to mention after `@` and the channels
  after `#` this way, through one library function, `/lib/mentions.js`'s
  [`offerMentions`](ref:hub/src/shared/mention-offers.ts#offerMentions): it ranks thread participants, on-duty workers
  who follow the place or work on its floor, then past authors there, reads the channels itself and ranks them by
  their latest message once `#` opens, so a worker or a channel is found the same way wherever it is named. The words
  of a worker's badges, which any extension gives its card through a card fold (the roles extension its role), are its
  item's `keywords`, so `@reviewer` lists the reviewers without Messages naming roles; while what was typed matches a
  keyword and no part of the callsign, the list leads that item's hint with the keyword (`reviewer · the-tower`). Each
  composer says only where it writes: Messages its place and open thread, the Brief the worker's floor, Quote the
  document's.
  The popup scrolls after about eight rows, and items marked `queryOnly` appear only once a query is typed
  ([playground scene](ref:hub/renderers/playground/scenes/trigger-menu.js)).
- **A combobox named from outside.** `labelledby` names a label the form draws itself (an eyebrow, an optional mark, a
  hint): the element then draws no label part and points its input's `aria-labelledby` at it. A `<label>` around it
  would take a press in its list for one on the box.
- **A combobox keeps a form's keys as a native select.** Open, typing highlights the first match (the SDK's
  `auto-highlight`), and an Enter, ⌘↵ included, chooses the highlighted option or does nothing, then stops at the
  element, so a form's submit key fires only while it is closed. Leaving without choosing shows the chosen label again;
  the half-typed query is not kept for the next opening, which the SDK resets to the chosen label. With `custom`, typing
  highlights nothing, as a datalist's box does, so Enter chooses the text typed (a model id a runtime's list misses,
  `openai/gpt-5` beside a listed `openai/gpt-5-mini`), an option only once an arrow key moved to it or its label is
  exactly the text; leaving still restores what was chosen, the element refusing the value the SDK's `allow-custom-value` would take as the list closes, and the none
  the SDK takes as the box is emptied; Enter on the empty box chooses none, which the SDK commits as nothing, so the
  element sets it itself. A choice is always made on purpose.
- **Strings for core views.** A core view draws an element through `/lib/elements.js`
  ([`comboboxHtml`](ref:hub/src/shared/elements.ts#comboboxHtml), [`subjectHtml`](ref:hub/src/shared/elements.ts#subjectHtml),
  [`popoverHtml`](ref:hub/src/shared/elements.ts#popoverHtml), [`popoverButtonHtml`](ref:hub/src/shared/elements.ts#popoverButtonHtml),
  [`menuHtml`](ref:hub/src/shared/elements.ts#menuHtml) for a menu of a view's own,
  [`choiceHtml`](ref:hub/src/shared/elements.ts#choiceHtml), [`tabsHtml`](ref:hub/src/shared/elements.ts#tabsHtml)),
  which imports nothing of `/lib-ui/`. Each builder takes a place and a key and derives its ids by the id rule,
  [`domId`](ref:hub/src/shared/dom-id.ts#domId) of `/lib/morph.js`: `<place>:<key>`, the place words of `[a-z0-9-]`
  named by the code, the key from data with whitespace and `%` percent-encoded, a part in the place
  ([`subjectAreaHtml`](ref:hub/src/shared/elements.ts#subjectAreaHtml) is `place:key`,
  [`subjectButtonHtml`](ref:hub/src/shared/elements.ts#subjectButtonHtml) `place/menu:key`, a combobox `place:name`).
  A redraw's `keepingFocus` finds a control inside an element again by the element's id, since the SDK writes the
  same attributes on every part it builds. [`lib-ui.test.ts`](ref:hub/test/lib-ui.test.ts) holds the direction over the
  served module graph: `/lib/`, `src/shared` and the core's views reach `/lib-ui/` only through
  [`LIB_DEFINES`](ref:hub/src/tower/served.ts#LIB_DEFINES), the elements a browser library module is served
  importing because it draws them (a core view's through `/lib/view.js`, the host that mounts it), and a `/lib-ui/`
  module imports only `/lib/`, the bundles, which import nothing, and other elements it draws. The same test bundles each browser library
  module and each core view alone, tree-shaken to what its exports reach, and names an element drawn there that the
  table doesn't import for it, so a page importing the library alone never draws an element undefined; a generic
  library module, which also runs in node and can't define one, draws none.

**The standard for the next element.** An outer `tower-<name>` in `src/lib-ui/<name>.ts` that builds its `ui-*` tree
at connect, writes no attribute on itself (states through `ElementInternals`), and fires again the SDK events it
promises; its SDK entry is added to `sdk.ts` and its parts' look to `look.css`, on tokens alone. Every input is an
attribute a pure render can write; properties only for what no render holds. Pages mark it `data-owned="children"`,
and a string builder in `/lib/` serves core views. Its `elements` data says every name with its meaning,
`served:update` lists it, and its `--ui-*` variables join the list in `docs/extending/library.md`. It gets a scene in the
playground ([`renderers/playground`](ref:hub/renderers/playground/scenes.js#SCENES)), a renderer for the people and agents developing
the tower that draws every element and shared behavior from fixtures in each theme and scheme the page is offered, with
a door for agents (`window.playground`); a sandbox serves it at `/r/playground/`, no user's tower does. It passes the
morph proof: [`tool:lib-ui`](ref:hub/scripts/lib-ui-check.ts) serves the playground alone (the default look, no tower)
and runs its menu, combobox, trigger-menu, split, popover, toolbar, collapsible, escape-out, menu-in-dialog, toasts, choice, tabs, markdown-editor, defined and viewport scenes' steps, the
page redrawn every 100 ms while typing and while open, a check failing when it finds nothing drawn to check, in Chrome
and WebKit, on every SDK bump, which is its own commit with the pins exact. CI runs its Chrome half on every pull
request as the `lib-ui` job, allowed to fail so it warns without blocking a merge; WebKit needs a Mac and is run by hand.
Every scene, those `tool:lib-ui` never opens included, must draw: [`test:playground`](ref:hub/scripts/playground-check.ts)
opens the whole grid alone in headless Chrome, as the `boots` job's blocking step, and fails naming each scene whose
frames `playground.ready()` names, that threw, or that show a view that couldn't draw, so a fixture that falls behind
what its view reads fails CI. A scene that hosts views awaits its view host's `settled()` (every view it mounted,
inner regions' included, mounted or failed) before its wire answers, so `ready()` resolves once each frame has drawn
and the check reads the frames then, with no quiet window to time.

The SDK's own docs and skill ship in `node_modules` at the pinned version (AGENTS.md says where); their rules on
tests, JSDoc and agent-readiness yield to PRINCIPLES.md. Not yet tried: a touch device's long press, VoiceOver,
Firefox; the menu's sheet presentation is tried in iOS Safari, Chrome and WebKit. A known SDK gap: the SDK gives the trigger that opened the menu
its id (`<menu>--ui-trigger`) and names the menu by it, and with no trigger (a right-click on an area) every ⋯ holds
that id and the menu is named by the page's first; its `open` takes no trigger to name. The subject's title is still
said, as the menu's first group label, and no id the tower spells or reads is affected.
