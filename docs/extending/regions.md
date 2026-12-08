# When a region is full

Extensions may add more to a region than fits it. A region draws a prefix of one ranked list in place and reaches
the rest through its overflow form (decision `region-overflow`):

- `menu`: what doesn't fit in the room goes behind a ⋯ control, measured.
- `count`: a fixed number in place and "+n" for the rest, reached where the subject opens or in the palette. Offer it
  only where the rest is reachable there.
- `wrap`: everything, the region growing.
- `scroll`: a strip with a visible edge that keeps the open item in view.

A region lists the forms it draws in `overflows`, its default first, and the user picks one with the layout's
`overflow`, per region: a choice applies wherever the region is drawn, grid cells included. A region with no
`overflows` offers no choice. Declare a form only once your renderer draws it, so `tower config check` never accepts
a form it can't draw. `overflowOf(region, entry)` in `/lib/layout.js` answers the form a region is drawn in: the layout's
when the region offers it, else the default.

The ranking is shared code in `/lib/layout.js`, so every renderer orders a region alike:

- `actionId(action)` and `lineId(line)`: the one id space pins, hides and the viewer's seen name, a command's
  `<cap>/<command>`, a verb's qualified name, and for lines the extension's capability.
- `heldActions(holds, actions)`, in `/lib/cards.js`: the actions a region holding `holds` draws, as `landing` places
  them: commands where it holds `commands`, verbs where it holds `verbs`.
- `rankedActions(actions, entry)`: less the hidden, the pinned first in their order, then board order. Pass what you
  draw, after leaving out the commands (`<cap>/<name>`) the holder omits:
  ``rankedActions(heldActions(region.holds, addedActions(board, s)).filter((a) => !(isCommand(a) && omit.includes(`${a.cap}/${a.command}`))), entry)``.
- `drawnActions(entry, actions)`: what a region draws of ranked `actions` under `entry`, its pins alone when the
  entry is in the menu only (`onScreen: false`).
- `addedButtonHtml(board, key, action, classes, more)`: one action as the button every renderer draws it as, its words
  the board's, a destructive one `danger`, what its press runs on it as `data-added` (`{subject, action}`).
- `actionRegion(el, subject, {board, entry, holds}, kit)`: a whole region of actions in the `wrap` form, for a
  renderer's `kit.region` to hand a region that offers only `wrap` (a document's `section.acts`): the actions
  `holds` takes, drawn by `drawnActions` and `addedButtonHtml` and redrawn on `update`; a press confirms a destructive
  one, runs a command through `runCommandWith` with `kit` or a verb as the tower's call, busy meanwhile, a failure
  toasted. It draws no menu, badges, lines or mark of what is new, and takes no `omit`.
- `menuPins(menu, holds)`, in `/lib/palette.js`: what a region beside a subject can pin of the subject's menu
  (`subjectMenu`): an extension's action by its `actionId` where the region holds its kind, and the menu's own lines by
  their id, the same on every subject of a kind (`out`, a file's `reveal` and `edit`, and `worker` on a showing, `MENU_LINE_IDS`). Draw a pinned line
  with its `icon`, its label where it has none, and run it as the menu runs it. The tower page's `shown.tab` is drawn
  so: its ⋯ is the subject menu, whose "Pin to the tab" pins any of them, and its layout pins `out`, `reveal` and `edit` with `actions: 0`,
  so a showing's tab draws the browser tab's ↗, a file's also its Finder and editor icons, and the rest stays in the ⋯ until pinned; a link's tab draws no `out`,
  since the link opens outside the tower and its name's ↗ already says so.
- `rankedBadges(board, subject)`: the folds' badges, the most severe tone first, board order within a tone. A card's exemptions are
  apart (`exemptionsOf`): draw them with its identity and never tuck them. `badgesOf(board, subject)` is the two
  together, exemptions first: the order a region that draws all of a subject's badges draws them in.
- `rankedLines(board, card, entry)`: a card's lines, pinned capabilities first, then fold order.
- `placedEntries(placing, region)`: in a region that opens its views elsewhere (`opens`), the entries in place and
  those behind its menu: the pinned first in their order, then the region's order; under `menu`, the pinned and
  `views` of the rest in place.
- `headRanked(badges, ranked)`: a head's fill order, the severe badges, the pinned actions, the other badges, the other
  actions.

`fill(widths, room, menu, was, margin)` in `/lib/layout.js` answers how many of the ranked items a `menu` region draws in
place: fewer as soon as they don't fit, more only with `margin` to spare. Pass the count you drew last as `was`, and
`widths.length` on a first fit or once the ranked ids changed. Measure each item when it is painted, fit on a change
of the region's inline size or of what it paints, never on a clock tick.

The budgets `lines`, `badges` and `actions` say how many of each a `menu` region draws at most, or a `count` region
exactly, and `views` how many entries a region that opens its views elsewhere draws in place under `menu`, pinned by
view id:

- pins don't count against a budget, and are drawn while there is room;
- the region's own controls never count;
- `0` under `menu` draws the pinned alone;
- `count` draws min(k, n) and shows no "+0";
- under `wrap` and `scroll` a budget is unused;
- on a worker's head, `lines` is how many lines its row of lines shows, not part of the fill.

A region whose declaration gives a `label` ("Extensions on a worker's head") offers the viewer a choice beside the
budgets: its buttons on screen, or in the menu only (`onScreen: false` in its layout entry, the highest layer's).
`drawnEntry(entry)` in `/lib/layout.js` is the entry to draw by: in the menu only, the `lines` and `actions` budgets
are `0`, so the region draws what is pinned of those, in any form, `wrap` included, and its badges, which are
information, not buttons; `isOnScreen(entry)` says which. A region that holds
nothing (`holds: []`) is declared for its label alone: it names a group of the renderer's own buttons, which the
renderer draws or not by `isOnScreen`. Hide nothing the subject's menu and the palette don't reach. An extension's region that holds views takes no `label`: its manifest is refused, since only buttons move to the menu. The tower page
offers it for a floor's sign, directories, section, trays and shelf, and for a worker's row and head, extensions' and
the page's own apart, in its settings ("Buttons on screen") and at the end of a region's "Pin to…" submenu.

An extension's actions are new to the viewer while an extension offers them and the viewer's `seen` doesn't hold them
(`isFresh(offeredIds(board), seen, id)`; `seen` a field of `Viewer` in `/lib/viewer.js`). Mark them with a dot. Newness never changes the
ranking. When nothing was ever kept, write `seenOf(null, offeredIds(board))` once, so a fresh tower shows nothing as
new. Add to `seen` with `sawAll(seen, ids)`, which answers nothing when there is nothing to write: when the viewer runs,
pins or hides an action, opens a menu that lists it, or sees it drawn in place in a focused window.

A view and the renderer that fills a region inside it share one head. The view marks what the region's fit takes into
account:

- `data-tuck="<rank>"` with an `aria-label`: a control of the view's the region may tuck as a last resort, the lowest
  rank first, after every contribution. Its menu item calls the original's `click()`, so the view's handler runs
  unchanged.
- `data-keep`: something the region draws in its own slots that it must never tuck (a heeded wait's Dismiss, a card's
  exemptions).
- `data-tuck-text`: text the menu's header shows once it is tucked.

The renderer marks the element it fills with the form it draws the region in, `data-overflow="menu"` and so on, so a
view can lay out its own parts for a region that tucks: the page's worker head gives its place line's slot to the top
extension line at compact room, its text left to the menu's header, only while its head is drawn as `menu`.

Everything else in the region's element that isn't a slot it filled is protected: its width is taken from the room.
A renderer that ignores the marks never tucks those controls, and they stay drawn. Whatever is tucked is hidden, out
of the tab order and the accessibility tree, and is reached by keyboard through the menu; the palette lists every
action on the subject in focus, tucked or hidden.
