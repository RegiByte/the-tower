---
{
  "reviewed": "2026-12-31",
  "type": "decision",
  "name": "A viewer's settings: one appearance record, one popover, one tooltip",
  "summary": "Scheme, the text, heading and code faces (any installed face, by name), the terminal's size, motion, contrast, whether waits flash, text size and where menus show each action's hint are one record, tower.prefs, that tower.js keeps in the viewer's browser, puts on every page's root before it paints, syncs across tabs and relays to framed pages; the settings dialog (a popover in Tower 3D) draws it, the ring and the alerts from shared pure views, and one shared tooltip shows any data-tip's text on focus and on a resting hover, through which every renderer explains its controls.",
  "in": "tower-core",
  "status": "accepted",
  "date": "2026-10-08",
  "refs": [
    "hub/src/shared/prefs.ts",
    "hub/src/shared/prefs.ts#PREFS_DEFAULT",
    "hub/src/shared/prefs.ts#reducedMotion",
    "hub/src/tower/tower.js",
    "hub/src/tower/served.ts#towerClient",
    "hub/src/shared/settings.ts",
    "hub/src/shared/settings.ts#settingsHtml",
    "hub/src/shared/settings.ts#soundSection",
    "hub/src/shared/settings.ts#PREF_SECTIONS",
    "hub/src/shared/settings.ts#prefSections",
    "hub/src/shared/settings.ts#wirePrefs",
    "hub/src/shared/settings.ts#keepingTyped",
    "hub/src/shared/settings.ts#faceInstalled",
    "hub/src/shared/tips.ts",
    "hub/src/shared/tips.ts#watchTips",
    "hub/src/shared/tips.ts#placeNear",
    "hub/src/shared/tips.ts#placeOnOpen",
    "hub/src/shared/status-words.ts#ATTENTION_MEANS",
    "hub/src/shared/status-words.ts#statusLegendHtml",
    "hub/src/shared/health.ts#hostState",
    "hub/src/shared/health.ts#HOST_MEANS",
    "hub/src/shared/terminal.ts",
    "hub/src/shared/terminal.ts#fitSize",
    "hub/src/shared/design.ts#reduced",
    "hub/src/shared/design.ts#designCss",
    "hub/src/shared/shelf-page.ts",
    "hub/renderers/page/index.html",
    "hub/renderers/page/page.js",
    "hub/renderers/page/calls.js#watchCalls",
    "hub/src/views/skyline.ts#mount",
    "hub/extensions/tower3d/renderer/src/frames.ts#tickLamps",
    "hub/src/shared/term-view.ts",
    "hub/extensions/tower3d/renderer/src/ui.ts#hudHtml",
    "hub/extensions/tower3d/renderer/src/hud.ts#paintSettings"
  ],
  "links": [
    { "to": "shared-panels", "verb": "follows", "carries": "pure views, one stylesheet, data attributes each renderer wires" },
    { "to": "attention-list", "verb": "uses", "carries": "the ring setting in tower.store and the sounds as scores" },
    { "to": "design-system", "verb": "uses", "carries": "the shipped faces each stack ends in, the contrast and motion rules of /design.css" },
    { "to": "renderer-api", "verb": "extends", "carries": "tower.prefs, the prefs message and verb of a framed page" },
    { "to": "renderer-is-disposable", "verb": "follows", "carries": "no setting lives in a renderer: tower.js applies it, shared modules draw and wire it" }
  ]
}
---
**Problem.** Every renderer needs the same settings (how a wait rings, notifications, the colour scheme, faces,
the terminal's size, motion, contrast, text size) and the same way to explain a control. Written per renderer, each
new setting is a copy of its storage, its attribute, its frame message and its popover wiring, and each explanation a
`title` that shows late, never on keyboard focus, and differently on every OS.

**Why.** Appearance is how one person likes to read, not what the tower is: the user's decision is that it is per
viewer, never the config. A per-browser record needs nothing new stored by the system: it lives where `tower.store`
lives ([[logs-are-facts]] keeps its three stores). Settings and explanations are drawn alike in every renderer, so
they are written once in shared code and a next renderer gets them by importing and wiring
([[renderer-is-disposable]], [[shared-panels]]).

**How.**
- *The record* ([`prefs.ts`](ref:hub/src/shared/prefs.ts), `prefs.ts`): an empty field follows the default (the
  system's scheme, motion and contrast, the shipped face).
- *`tower.prefs`* ([`tower.js`](ref:hub/src/tower/tower.js)) keeps it in the viewer's localStorage at the tower's
  origin, synced across tabs by the `storage` event; framed, it goes through the framing page, which keeps it and
  relays every change ([[renderer-api]]). Whoever writes it, the record is normalized as it is taken in. `tower.js`
  applies it on the root (`data-scheme`, `data-motion`, `data-contrast`, `data-waits`, `data-hints`, each picked face at the head of its stack,
  the text size as `--scale`, [[design-system]]); renderers load it in their head, so the root is set before the first
  paint. `attributes()` writes the same for a document drawn in a frame without scripts (a brief, a shown markdown
  file). The defaults and shipped stacks are filled into the script as it is served
  ([`towerClient`](ref:hub/src/tower/served.ts#towerClient)).
- *The colour scheme* is the record's `scheme`; `tower.scheme()` and `onScheme` give the scheme drawn, so a page
  linking `/design.css` follows the viewer's choice as well as the system. A `url` shelf entry's frame is sent only
  `{t: 'scheme', scheme}` (the choice is not private), so a separately served app can follow it.
- *Faces by name.* The tower runs in the viewer's own browser on loopback, so any face installed on the computer
  works by name, with no file served. A browser lists no installed faces:
  [`faceInstalled`](ref:hub/src/shared/settings.ts#faceInstalled) measures text in the face against each generic
  family, and the settings suggest only installed faces. Each face is a `<tower-combobox>` that takes a name typed:
  Enter or a pick sets it, leaving the box without one shows the face set, and an empty box is the shipped face.
- *The settings sections* ([`settings.ts`](ref:hub/src/shared/settings.ts), `settings.ts`): sections as pure views,
  each a body (`soundBody`) and the popover's section around it
  ([`soundSection`](ref:hub/src/shared/settings.ts#soundSection)), composed by
  [`settingsHtml`](ref:hub/src/shared/settings.ts#settingsHtml) into a popover from those a renderer offers (Tower 3D's).
  The tower page draws them in the settings dialog, `tower/settings`
  ([`mount`](ref:hub/src/views/settings.ts#mount)): a column of tabs, each a region of arity `all` on a tab's
  `settings` subject that offers only the views asking for it by name, the core's sections among them, each a view
  writing where its setting lives (`tower.prefs`, the viewer's record, the viewer's layer of the layout), its heading
  saying "this browser"; an extension's section asks in the same way ([[extensions]]). An extension's settings its
  schema marks with `x-settings` are drawn by the core's `tower/settings-extensions`
  ([`extensions`](ref:hub/src/views/settings.ts#extensions)) in the tab each names, a section per extension saying "the
  tower, every screen": a choice or a field checked by its property in the whole settings schema, as the config's parse checks it
  ([`checkedSetting`](ref:hub/src/shared/settings-offered.ts#checkedSetting)), written to the config by
  [`settingWrite`](ref:hub/src/shared/settings-offered.ts#settingWrite), an emptied field taking an unrequired key out
  ([`settingUnset`](ref:hub/src/shared/settings-offered.ts#settingUnset)), a floor's own value said with its key path
  and changed in the config alone.
  [`PREF_SECTIONS`](ref:hub/src/shared/settings.ts#PREF_SECTIONS) describes each appearance setting by kind;
  [`prefSections`](ref:hub/src/shared/settings.ts#prefSections) draws them and
  [`wirePrefs`](ref:hub/src/shared/settings.ts#wirePrefs) wires them, so a next setting is a descriptor with no
  renderer to touch. Each choice in it is a `<tower-choice>` ([`choiceHtml`](ref:hub/src/shared/elements.ts#choiceHtml),
  [[tower-elements]]): one Tab stop whose arrow keys choose, read from its `valuechange`, which `wirePrefs` listens
  for; each item also carries its section's mark with its value, so a click wiring on it still reads a press. Tower 3D's is a native `popover` (light dismiss, top layer, not a modal), drawn again while open through
  the morph (`morphPanel`), its fields carrying the ids `pref:<key>`. A pref another window changes while the viewer is
  typing in its field doesn't take their text or caret
  ([`keepingTyped`](ref:hub/src/shared/settings.ts#keepingTyped)): leaving the field changed sets their text, the
  latest change winning as it does between any two windows, and leaving it as it was shows the other window's value.
  Tower 3D adds its own section
  ([`paintSettings`](ref:hub/extensions/tower3d/renderer/src/hud.ts#paintSettings)) and offers no alerts: the page framing it
  sends the notifications.
- *Terminals* ([`terminal.ts`](ref:hub/src/shared/terminal.ts), [`term-view.ts`](ref:hub/src/shared/term-view.ts))
  draw in `--mono` at `termSize` while their viewer holds the PTY, so a bigger font gives the session fewer columns
  and rows (the PTY has one size); a watching one fits the PTY at a size up to `termSize`
  ([`fitSize`](ref:hub/src/shared/terminal.ts#fitSize)), from cells measured in the face at each size it tries,
  as xterm lays them out, so a PTY a driving terminal fitted to a box of the same size is watched at the same font.
  The settings draw a line of terminal text under the size, in the terminal's colours at the size typed, as it is
  typed, so the number shows what it means.
- *Waits that flash* (`waits: 'flash'`, `data-waits` on the root) are for a viewer who reads past colour alone: the
  tower page marks what waits on them and isn't dismissed `calls` (a worker's row, a folded floor's count), pulses it in its attention's colour, and stands an arrow at the sidebar's edge counting those scrolled
  out of sight, which scrolls to the nearest ([`watchCalls`](ref:hub/renderers/page/calls.js#watchCalls)). Every
  flash starts on one beat, wherever it is drawn, so they all blink together. The skyline blinks their windows and their
  building's beacon ([`mount`](ref:hub/src/views/skyline.ts#mount)); Tower 3D pulses a floor's lamp, its wall tile
  and the roof's beacon for every such wait, as for a need ([`tickLamps`](ref:hub/extensions/tower3d/renderer/src/frames.ts#tickLamps)).
  Reduced motion flashes them once, as every animation.
- *Menu hints* (`hints`, `data-hints` on the root) say where a `<tower-menu>` shows what each item does: by default
  (`''`) in a tip beside the menu, level with the item highlighted, so the menu is as short as with no hints and still
  says what the row under the pointer or the keys does; `lines` under each item, for a viewer still learning the
  actions; `hide` nowhere, for one who knows them. A tip needs a moment before a press, so a menu presented as a sheet
  and a screen with no hover draw lines in the tip's place, and the phone's ⋯ sheets know only lines and `hide`. The
  hint stays the item's description in every case, so a screen reader reads it whichever is chosen. The record names
  the placement because the viewer picks among them; how each is drawn stays the menu's.
- *Motion and contrast* live in `/design.css` ([`reduced`](ref:hub/src/shared/design.ts#reduced),
  [`designCss`](ref:hub/src/shared/design.ts#designCss)): the root's choice overrides the system's. Tower 3D's camera
  reads [`reducedMotion`](ref:hub/src/shared/prefs.ts#reducedMotion); the text it paints on canvas in the world keeps
  the shipped faces, as art.
- *One tooltip* ([`tips.ts`](ref:hub/src/shared/tips.ts), `tips.ts`): [`watchTips`](ref:hub/src/shared/tips.ts#watchTips)
  puts one element in the top layer and shows any `data-tip`'s text at once on keyboard focus (not on the focus a
  press gives, which a text field takes as `:focus-visible`) and on a resting hover,
  with `aria-describedby` while shown. It steps aside while a control in its element has its popup open (a
  combobox's list, a menu button's menu), so it never stands over the popup. [`placeNear`](ref:hub/src/shared/tips.ts#placeNear) keeps it beside its
  element inside the viewport, below it unless only above has room; `data-tip-side="top"` on the element or around it
  stands it above instead, unless only below has room (the toolbar over a picked passage, whose tips stand off the
  passage), and [`placeOnOpen`](ref:hub/src/shared/tips.ts#placeOnOpen) stands a popover by its
  button the same way.
- *Every explanation through it*: renderers and shared views say what a control does with `data-tip`, a control with
  no visible name carries an `aria-label`. `title` stays only where no tip can show: an `<iframe>`'s accessible name
  and a markdown link's title in framed documents that run no `watchTips`. The status counts' and host lamp's words
  live in `status-words.ts` and `health.ts`, served in `/lib/cards.js`
  ([`ATTENTION_MEANS`](ref:hub/src/shared/status-words.ts#ATTENTION_MEANS),
  [`statusLegendHtml`](ref:hub/src/shared/status-words.ts#statusLegendHtml), [`hostState`](ref:hub/src/shared/health.ts#hostState),
  [`HOST_MEANS`](ref:hub/src/shared/health.ts#HOST_MEANS)), read by their tooltips and the `?` sheet alike.
- *The sidebar's sections, per screen*: the settings dialog's Layout tab sets each section Open, Collapsed or Off in
  the viewer's layer of the layout (`layout.<renderer>` in `tower.store`), over the config's default
  ([[sidebar-regions]]). `tower.store.on` hears another window's writes too, so a choice or a dismissal made in one
  window reaches the next.

**Alternatives considered.**
- *Appearance in the config*: follows the user to another browser, but it is a viewer's preference. Config defaults
  under viewer overrides would add a precedence rule; left until asked for.
- *A `tower.store` key for the record*: asynchronous framed, where the root must be set before
  painting and terminals read the face synchronously.
- *Keeping the PTY's columns and scaling a bigger font* for the driver: blurry, and a terminal whose text and cells
  disagree. The cost is said in the setting's tip and the terminal's mode line.
- *Keeping `title`s, worded better*: shown late, never on focus, styled by the OS. A tooltip in CSS alone is clipped
  by a scrolling parent and can't stay inside the viewport.
- *A face picker listing installed faces* (Local Font Access): Chrome only, behind a permission prompt.
- *The other window's value taking a field being typed in*: the morph would do it by itself, but it replaces the
  viewer's text under their caret mid-word; the field they hold is theirs until they leave it.

**Impact.** Every page that links `/design.css` and `/tower.js` gets the viewer's scheme, faces, motion and contrast,
a framed renderer through the relay; a next renderer gets the popover and the tooltips by importing `/lib/settings.js`,
`/lib-ui/choice.js` and `/lib/chrome.js`. A renderer that draws the shared views without `watchTips` shows only their labels.
