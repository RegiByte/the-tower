# When a region is full

Extensions may add more to a region than fits it. A region draws a prefix of one ranked list in place and reaches
the rest through its overflow form (decision `region-overflow`):

- `menu`: what doesn't fit in the room goes behind a ⋯ control, measured.
- `count`: a fixed number in place and "+n" for the rest, reached where the subject opens or in the palette. Offer it
  only where the rest is reachable there.
- `wrap`: everything, the region growing.
- `scroll`: a strip with a visible edge that keeps the open item in view.

A region lists the forms it draws in `overflows`, its default first, and the user picks one with the layout's
`overflow`, per region, wherever the region is drawn, grid cells included. A region with no `overflows` offers no
choice. Declare a form only once your renderer draws it, so `tower config check` never accepts a form it can't draw.

The ranking is shared code, so every renderer orders a region alike. Each function's JSDoc is its contract:

| Call | Module | For |
|---|---|---|
| `overflowOf` | `/lib/layout.js` | the form a region is drawn in |
| `actionId`, `lineId` | `/lib/layout.js` | the one id space pins, hides and the viewer's `seen` use |
| `heldActions` | `/lib/cards.js` | the actions a region draws by what it `holds` |
| `rankedActions`, `rankedLines`, `rankedBadges` | `/lib/layout.js` | each kind ranked: hidden out, pinned first |
| `exemptionsOf`, `badgesOf` | `/lib/layout.js` | a card's exemptions, and every badge in drawing order |
| `drawnActions`, `addedButtonHtml` | `/lib/layout.js` | what a region draws of ranked actions, one action as a button |
| `actionRegion` | `/lib/layout.js` | a whole `wrap` region of actions, for a renderer's `kit.region`, drawn into the element the view marked to hold them, else into the one it is handed (since 2.88) |
| `heldIn` | `/lib/layout.js` | the element a view marked to hold one part of a region (since 2.88, [below](#the-marks-a-view-and-a-fill-share)) |
| `menuPins` | `/lib/palette.js` | what a region beside a subject can pin of its menu (`subjectMenu`, `MENU_LINE_IDS`) |
| `placedEntries` | `/lib/layout.js` | in a region that `opens` its views elsewhere, the entries in place and behind its menu |
| `headRanked` | `/lib/layout.js` | a head's fill order |
| `fill` | `/lib/layout.js` | how many ranked items a `menu` region draws in place |
| `drawnEntry`, `isOnScreen` | `/lib/layout.js` | the entry to draw by when the buttons are in the menu only |

Pass `rankedActions` what you draw, after leaving out the commands (`<cap>/<name>`) the holder omits:
``rankedActions(heldActions(region.holds, addedActions(board, s)).filter((a) => !(isCommand(a) && omit.includes(`${a.cap}/${a.command}`))), entry)``.
A card's exemptions are drawn with its identity and never tucked. Draw a pinned menu line with its `icon`, its label
where it has none, and run it as the menu runs it. For `fill`, measure each item when it is painted, and fit on a
change of the region's inline size or of what it paints, never on a clock tick.

The budgets `lines`, `badges`, `actions` and `views` (`LayoutEntry`) say how many a `menu` region draws at most, or a
`count` region exactly:

- pins don't count against a budget, and are drawn while there is room;
- the region's own controls never count;
- `0` under `menu` draws the pinned alone;
- `count` draws min(k, n) and shows no "+0";
- under `wrap` and `scroll` a budget is unused;
- on a worker's head, `lines` is how many lines its row of lines shows, not part of the fill.

A region whose declaration gives a `label` ("Extensions on a worker's head") offers the viewer a choice beside the
budgets: its buttons on screen, or in the menu only (`onScreen: false` in its layout entry). A region that holds
nothing (`holds: []`) is declared for its label alone: it names a group of the renderer's own buttons, which the
renderer draws or not by `isOnScreen`. Hide nothing the subject's menu and the palette don't reach. An extension's
region that holds views and gives a `label` is refused: only buttons move to the menu.

An extension's actions are new to the viewer while `isFresh(offeredIds(board), seen, id)` (`seen` a field of `Viewer`
in `/lib/viewer.js`). Mark them with a dot; newness never changes the ranking. When nothing was ever kept, write
`seenOf(null, offeredIds(board))` once. Add to `seen` with `sawAll(seen, ids)` when the viewer runs, pins or hides an
action, opens a menu that lists it, or sees it drawn in place in a focused window.

## The marks a view and a fill share

**What a fill is handed.** The element a view gives `kit.region`, and the host hands your `fills`, may hold the view's own
parts: `tower/card` gives `card.head` its whole head and `card.panes` the element it is mounted in. So a fill never
empties it, adds only what it removes on `close`, and looks for the places the view marked with `data-holds`, by
`heldIn(el, what)` (since 2.88):

| `data-holds` | What goes there |
|---|---|
| `badges`, `lines`, `actions` | what extensions add, by what it is; the three in `card.head` |
| `tabs` | a tabs region's row of tabs |
| `views` | the views its tabs open, which takes the room left |

```js
import { actionRegion, heldIn } from '/lib/layout.js'

const fills = {
  contributions: (el, id, subject) => actionRegion(el, subject, { board, entry: () => layout()[id], holds: holdsOf(id) }, kit),
  tabs: (el, id, subject) => myTabs(heldIn(el, 'tabs') ?? el, heldIn(el, 'views') ?? el, subject),
}
```

A view with a place for a part marks it; one that gives an element for the region alone marks nothing, and the fill
draws in `el`. `actionRegion` does this for the actions. A view of yours marks its places the same way, with
`data-owned` on each so its redraws leave what the fill drew ([Redrawing](library.md#the-library)).

**What a region's fit takes into account.** A view and the renderer that fills a region inside it share one head, so the
view also marks:

- `data-tuck="<rank>"` with an `aria-label`: a control of the view's the region may tuck as a last resort, the lowest
  rank first, after every contribution. Its menu item calls the original's `click()`, so the view's handler runs
  unchanged.
- `data-keep`: something the region draws in its own slots that it must never tuck (a heeded wait's Dismiss, a card's
  exemptions).
- `data-tuck-text`: text the menu's header shows once it is tucked.

The renderer marks the element it fills with the form it draws the region in, `data-overflow="menu"` and so on, so a
view can lay out its own parts for a region that tucks.

Everything else in the region's element that isn't a slot it filled is protected: its width is taken from the room.
A renderer that ignores the marks never tucks those controls, and they stay drawn. Whatever is tucked is hidden, out
of the tab order and the accessibility tree, and is reached by keyboard through the menu; the palette lists every
action on the subject in focus, tucked or hidden.
