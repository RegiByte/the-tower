---
{
  "reviewed": "2026-12-30",
  "type": "decision",
  "name": "When a region is full: overflow forms the user picks, pins, and ranking in shared code",
  "summary": "A region says which overflow forms it can be drawn in (menu, count, wrap, scroll) and the user picks one per region through the layout's layers; what is drawn in place is a prefix of one ranked list, computed by pure shared code from the layout's pins and hides, never from a priority an extension declares; an extension lays out only the regions it declares; the user pins through a union over the layers with an unpinned list; and what is new to the viewer is kept as a seen set in tower.store, marked with a dot, and never reorders anything.",
  "in": "tower",
  "status": "accepted",
  "date": "2026-11-01",
  "refs": [
    "hub/src/shared/subject-menu.ts#MENU_LINE_IDS",
    "hub/src/shared/subject-menu.ts#menuPins",
    "hub/src/shared/regions.ts#Region",
    "hub/src/shared/regions.ts#Layout",
    "hub/src/shared/views.ts#layoutOf",
    "hub/src/shared/views.ts#declaredLayout",
    "hub/src/shared/views.ts#usableConfigLayout",
    "hub/src/shared/views.ts#layoutKey",
    "hub/src/shared/adds.ts#heldActions",
    "hub/src/shared/adds.ts#badgesOf",
    "hub/src/shared/adds.ts#addedActions",
    "hub/src/shared/viewer.ts",
    "hub/renderers/page/renderer.json",
    "hub/src/shared/regions.ts#OVERFLOWS",
    "hub/src/shared/regions.ts#LayoutEntry",
    "hub/src/shared/regions.ts#overflowOf",
    "hub/src/shared/regions.ts#drawnEntry",
    "hub/src/shared/regions.ts#isOnScreen",
    "hub/src/shared/adds.ts#actionId",
    "hub/src/shared/adds.ts#rankedActions",
    "hub/src/shared/adds.ts#rankedBadges",
    "hub/src/shared/adds.ts#rankedLines",
    "hub/src/shared/adds.ts#headRanked",
    "hub/src/shared/adds.ts#isFresh",
    "hub/src/shared/fill.ts#fill",
    "hub/src/shared/viewer.ts#seenOf",
    "hub/src/shared/viewer.ts#sawAll",
    "hub/src/renderers.ts#layoutProblems",
    "hub/src/bridge/extensions.ts#rendererLayoutProblems",
    "hub/test/ranking.test.ts",
    "hub/src/bridge/extensions.ts#resolve",
    "hub/src/shared/views.ts#placedEntries",
    "hub/src/renderers.ts#regionProblems",
    "hub/src/renderers.ts#entryProblems"
  ]
}
---
**Problem.** A region that holds extensions' contributions can be handed more than it has room for: a worker's head
would clip its own callsign and status, a tab strip would scroll past tabs with no visible edge, the sidebar's rows
would grow a line per contribution. Something has to say what is kept in place when there is no room, who decides,
and how the user reaches the rest.

**Why.** The tower is open to extensions it has never seen ([[extensions]]), so a region can't be sized for the
contributions it knows. The user decides how dense their surface is, and an agent can set it for them through the
config ([[agents-have-every-capability]]). Every renderer must draw a region's order alike, so ranking can't live in
one renderer ([[renderer-is-disposable]]). And the tower stores only intent, facts and kept files
([[logs-are-facts]]), which rules out an install log to say what is new.

**How.**
- *The rule.* A region draws a prefix of one ranked list in place and reaches the rest through its overflow form.
  Each region keeps a protected core that is never tucked: on a worker's head (`card.head`) what identifies the
  worker, its exemptions and the core verbs, which leave only after every contribution has; on its tabs
  (`card.panes`) the tabs a pane chord opens and the open tab; on its sidebar row (`card.row`) the lamp, callsign,
  status and gist; on a floor's section (`floor.section`) its asks, which are attention, so it offers `wrap` alone.
  A view and the renderer that measures its region share one head, so the view marks what the region may take into
  account: `data-tuck` on a control it lets the region tuck as a last resort, ranked, `data-keep` on what the region
  draws but must never tuck, and `data-tuck-text` on text the menu shows once it is tucked ([[ui-model]]). A renderer
  that ignores the marks never tucks those controls.
- *Reachable when tucked.* Nothing tucked stays focusable or in the accessibility tree. Every tucked item is reached
  by keyboard through the region's ⋯ menu, and the palette lists every action on the subject in focus, hidden and
  tucked ones included ([[command-palette]]). A region offers `count` only where the rest is reached elsewhere, in the
  subject's own head or in the palette; a showing, a said and a section are not the palette's subjects, so
  `shown.tab`, `said.acts` and `section.acts` don't offer it.
- *Forms, the user's choice per region* ([`OVERFLOWS`](ref:hub/src/shared/regions.ts#OVERFLOWS)). `menu` (measured:
  what doesn't fit goes behind a ⋯), `count` (exactly k in place, "+n" for the rest), `wrap` (everything, the region
  grows) and `scroll` (a strip with a visible edge that keeps the open item in view). A renderer declares per region
  in its `renderer.json` the forms it draws (`overflows`, its default first); the user picks one with the layout's
  `overflow`, and budgets (`lines`, `badges`, `actions`) set how many of each a `menu` or `count` region draws. Pins
  and the protected core don't count against a budget; `0` draws the pinned alone; under `wrap` and `scroll` a budget
  is unused. Forms are per region, not per scale: a choice for `card.head` applies in grid cells too. A form a region
  doesn't offer, a budget for something it doesn't hold and a pin where nothing pins are said by `tower config check`
  and in `GET /renderers` ([`layoutProblems`](ref:hub/src/renderers.ts#layoutProblems)), and the region is drawn in its
  default: every renderer reads the config's layer through
  [`usableConfigLayout`](ref:hub/src/shared/views.ts#usableConfigLayout), which leaves out each region whose entry
  fails, and keeps the viewer's at [`layoutKey`](ref:hub/src/shared/views.ts#layoutKey). Each form is its own drawing
  function, not one function with a mode.
- *Ranking in shared code.* Actions: the pinned first in their order, then the rest in board order, less what is
  hidden ([`rankedActions`](ref:hub/src/shared/adds.ts#rankedActions)); a region takes only the actions its holds
  name ([`heldActions`](ref:hub/src/shared/adds.ts#heldActions)). Badges rank by severity, board order within a tone,
  a card's exemptions ahead of them ([`badgesOf`](ref:hub/src/shared/adds.ts#badgesOf)). A head interleaves them
  ([`headRanked`](ref:hub/src/shared/adds.ts#headRanked)): the severe badges, the pinned actions, the other badges,
  the other actions, with the view's `data-tuck` controls ahead of all of them, so they leave last. An extension's
  lines rank and pin together by its capability; without a pin they come in fold order, the extensions' resolved
  order ([`resolve`](ref:hub/src/bridge/extensions.ts#resolve): each after what it requires or wants, else by
  capability name). That is chosen: a default pin would have the core name an extension. The fill, how many of the
  ranked widths fit with hysteresis so a region doesn't flicker, is pure and shared too
  ([`fill`](ref:hub/src/shared/fill.ts#fill)).
- *No extension priority.* A manifest declares no priority, budget or pin. An extension's layout is the bottom layer,
  and it lays out only the regions it declares: a renderer's region takes nothing from it, and both checks warn when
  a manifest tries ([`rendererLayoutProblems`](ref:hub/src/bridge/extensions.ts#rendererLayoutProblems)), since that
  would be a priority field by the back door. What it may say of a renderer's region is that one of its own views or
  commands stays out of it: `optsOut`, the regions it names, laid as `hidden` at the very bottom
  ([`declaredLayout`](ref:hub/src/shared/views.ts#declaredLayout)). It takes room from nobody and moves nothing else, and a
  user who orders or pins it there has it back. So policies, opened from its tray, keeps its button off
  `floor.section`, and the guides' center, an entry of `board.nav`, keeps its icon off `board.sign`, with neither named
  in a renderer's layout.
- *Pins are a union* ([`layoutOf`](ref:hub/src/shared/views.ts#layoutOf)). `pinned` merges over the renderer's, the
  config's and the viewer's layers, the highest's first, each id once, less every id a higher layer lists in
  `unpinned`. So an agent can pin for the user through the config and see it take effect, and the user can drop that
  pin from the page. Pinning un-hides what a lower layer hid, as ordering does. The viewer's layer is per renderer and
  per browser; the config is the path across renderers and machines. A viewer's `unpinned` id that no lower layer pins
  any more is dropped when the layout is read, so it is derived, not kept; until the viewer's next write of that
  region, a config pin added again for it stays unpinned, and the menu says "pinned by your config,
  unpinned here" on that pin (a row's pin's tip and description, or the submenu's label), so it is never silently lost.
- *One id space.* Pins, hides and "seen" name an action by its verb or `<cap>/<command>` and lines by capability
  ([`actionId`](ref:hub/src/shared/adds.ts#actionId)), in the same space as view ids, so a manifest that names a verb,
  a command or a view alike is refused. A region beside a subject also pins the subject's own menu lines, by ids the
  same on every subject of its kind ([`MENU_LINE_IDS`](ref:hub/src/shared/subject-menu.ts#MENU_LINE_IDS), `out`, a file's `reveal` and `edit`, and
  `worker` on a showing), so one pin means the same line everywhere; [`menuPins`](ref:hub/src/shared/subject-menu.ts#menuPins)
  answers what a region can pin of a menu, and `tower config check` takes those ids as pins of a region holding
  commands. The tower page's `shown.tab` offers `menu` alone, its ⋯ being the showing's subject menu, and its own
  layout pins `out`, `reveal` and `edit` with `actions: 0`: a file's Finder and editor icons are menu lines, unpinned like any pin.
  Its `card.head` keeps the measured `menu` form, but its ⋯ is the worker's subject menu too, so a worker has one menu:
  the region adds what only it tucked (new actions, the view's controls, badges, lines and cut text) and "Pin to the
  head"; a worker row's ⋯, the same menu, pins the extensions' lines into `card.row` ("Pin to the row").
- *View entries.* A region that draws its views as entries opening elsewhere (`opens`, the tower page's `board.nav`:
  [[sidebar-nav]]) ranks and budgets them in the same terms: the budget `views`, the pinned first in their order and
  then the region's `order`, `hidden` removing one, pins named by view id in the same id space
  ([`placedEntries`](ref:hub/src/shared/views.ts#placedEntries)). Under `menu` the pinned and `views` of the rest are
  in place, the rest behind a More… entry, which also pins any entry; with no budget, or under `wrap`, every entry
  is. The count is a ceiling, not the fit: under `menu` the tower page measures the row too, as it does a worker's
  head, and keeps in place only the prefix of those entries that fits on one line ([`fill`](ref:hub/src/shared/fill.ts#fill)),
  the rest joining what the budget tucked, so any number of extensions' entries never makes the row taller. A
  `views` budget on a region that mounts its views is refused by the checks, as a pin of one would be
  ([`regionProblems`](ref:hub/src/renderers.ts#regionProblems)), and a pin or an `order` entry naming a view the region
  never offers (not on its subject, not at its scale, or not asking for an opt-in region) is warned of, with the
  reason, since the region would silently draw nothing for it ([`entryProblems`](ref:hub/src/renderers.ts#entryProblems)).
- *On screen, or in the menu only.* A region a renderer gives a `label` offers the viewer one more choice, per
  region: its buttons on screen (the default), or in the menu only (`onScreen: false`, the highest layer's, so the
  config can set it for the user). Off screen, the lines and actions budgets are 0 ([`drawnEntry`](ref:hub/src/shared/regions.ts#drawnEntry)),
  so the region draws its pins of those in any form and keeps its badges, which are information, never hidden; a labelled region that holds nothing names a group of the
  renderer's own buttons, drawn or not by [`isOnScreen`](ref:hub/src/shared/regions.ts#isOnScreen). It never hides a
  capability: only regions whose buttons the subject's menu and the palette reach take a label. A region of arity
  `all` takes no `onScreen`: its sections fold or hide instead, through the layout's `folded` and `hidden`
  ([[sidebar-regions]]).
- *"New" without a stored fact.* The viewer keeps a seen set in `tower.store`, per action id across every head and
  every renderer of theirs ([`seenOf`](ref:hub/src/shared/viewer.ts#seenOf)). With nothing kept, everything offered
  counts as seen, so a fresh tower highlights nothing. An action stops being new when the viewer runs it, pins it,
  opens a menu that lists it, or once it has been drawn in place in a focused window. New never reorders: it is a
  dot on the action, a dot on the ⋯ while a tucked action is new, and on the first opening after an action became
  new, a "New" section at the top of the menu, this once.

**Alternatives considered.**
- *Tucked until pinned.* Nothing an extension adds is drawn in place until the user pins it: installing does nothing
  visible, and the user's room is wasted at full width. Kept only as a choice: a budget of 0 under `menu`.
- *Declared budgets.* A renderer fixing how many contributions each region draws ignores the room and the user.
- *A manifest priority field.* Every extension claims the top; the ranking becomes a contest the user didn't ask
  for. The same goes for `pinned` in a manifest's layout, which is refused.
- *"New" ranks right after the pins.* An install reshuffles every head, a region moves at the moment the user acts
  on it, and the order would depend on renderer state frozen into a served contract.
- *Viewer pins replace the config's.* An agent's pin in the config would be silently overridden by any pin made on
  the page.
- *The renderer hides what doesn't belong.* Its `renderer.json` would name extensions, every other renderer with the
  region would have to learn the same names, and an extension of the user's own would have nobody to name it.
- *Refusing an extension that lays out a renderer's region.* It would lose the extension's views and verbs over one
  layout key that the rule already makes inert; a warning says it.

**Impact.** Every region has a defined behaviour when full, the same in every renderer, chosen by the user, view
entries included. A
renderer lists a form in its `renderer.json` only once it draws it, so the checks never accept a form that isn't
drawn.
