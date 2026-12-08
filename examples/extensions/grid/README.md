# Grid

Up to four workers side by side in the tower page's main pane, each with its own tabs, so you can watch and type into
several at once.

## What it adds

### The tower page

**Open Grid on each floor** in the sidebar, and in the palette. ⌘⇧G opens the grid of the floor you are on, or of
the worker you are looking at. Opened on the skyline, from the palette or with ⌘⇧G, the grid holds workers of every
floor.

| Light | Dark |
| --- | --- |
| ![Open Grid under a floor](shots/floor-light.png) | ![Open Grid under a floor](shots/floor-dark.png) |

**The grid in the main pane**: up to four of the floor's workers, two side by side, three as two over one, four as
four squares. Each cell is the worker's own view at cell size, its head over its tabs, its terminal typed into when
the cell has focus. **Open** opens the worker on its own; ✕ takes it out of the grid. A reload, a link or Back opens
the grid as it was.

| Light | Dark |
| --- | --- |
| ![Four workers in the grid](shots/grid-light.png) | ![Four workers in the grid](shots/grid-dark.png) |

**The callsign's menu swaps the worker in a cell** for another of the floor's workers on duty. One already in a cell
swaps places with it.

| Light | Dark |
| --- | --- |
| ![Swapping a cell's worker](shots/pick-light.png) | ![Swapping a cell's worker](shots/pick-dark.png) |

**Add worker**, while the grid has fewer than four cells, lists the floor's workers on duty that are in no cell: the
one picked takes a new cell. **New worker…** at its end opens the tower's new-worker form on the floor (on the grid of
every floor, one row per floor): the worker it starts takes a new cell, saying Starting a worker… until it is on the
board, and you stay on the grid. It shows where the tower lends that form to views (the tower page, from tower 1.146).

| Light | Dark |
| --- | --- |
| ![The Add worker menu](shots/add-light.png) | ![The Add worker menu](shots/add-dark.png) |

**A cell whose worker went home** says it is no longer on the board and offers **Pick a worker**: the same list of the
floor's workers on duty that are in no cell, then **New worker…**: the one picked, or started, takes that cell's place,
the others keeping theirs.

| Light | Dark |
| --- | --- |
| ![Picking a worker for a gone-home cell](shots/gone-light.png) | ![Picking a worker for a gone-home cell](shots/gone-dark.png) |

**A cell can flash while its worker waits on you**, in the colour of its lamp: red while it needs you (a permission or
a question), green while its answer is unread, the failed colour after a failed turn. It is off until you turn it on:
**Flash** on the bar steps through off, steady and blink, and the choice is kept in the config, so it follows you to
every browser. It is the tower page's waiting on you, cell by cell: typing to the worker ends the flash, and so does
**dismiss** on its head. A worker at work, or one whose answer goes to the worker that hired it, stays still. With
reduced motion, blink flashes once and keeps the colour.

| Light | Dark |
| --- | --- |
| ![Cells flashing for workers that wait on you](shots/flash-light.png) | ![Cells flashing for workers that wait on you](shots/flash-dark.png) |

**Hide heads** shrinks each cell's head to one row of its lamp, callsign and tabs, for more terminal; **Show heads**
brings them back. Each cell keeps its tab and scroll either way.

| Light | Dark |
| --- | --- |
| ![The grid with heads hidden](shots/headless-light.png) | ![The grid with heads hidden](shots/headless-dark.png) |

**Add to grid on every worker's head** (and in the palette) puts it in its floor's grid, opening the grid if it is
closed. With four cells already, it takes the place of the first.

| Light | Dark |
| --- | --- |
| ![Add to grid on a worker's head](shots/add-to-grid-light.png) | ![Add to grid on a worker's head](shots/add-to-grid-dark.png) |

Tower 3D, The Week, the CLI and the workers have none of it.

## Add it

Copy this folder anywhere outside the checkout (so `tower update` leaves your copy alone), then add it to the config
by its absolute path:

```json
"extensions": {
  "grid": { "path": "/abs/path/to/grid" }
}
```

The tower picks it up without a restart.

## What it needs from you

Nothing. Its chord is the config's to change: `"keys": { "grid/grid": ["Meta+Shift+K"] }`.

To set the flash in the config rather than on the bar:

```json
{ "extensions": { "grid": { "path": "/abs/path/to/grid", "settings": { "flash": "blink" } } } }
```

A floor's own value, at `projects.<id>.extensions.grid.settings.flash`, wins on that floor's grid, and Flash on that
grid changes it there.

## How it works

Grid is client code only, a view, a region and a command. Each cell is the region `card.cell`, which the tower fills
with the worker's own view at `cell` scale; the grid draws nothing in a cell itself, but hands the worker's head its
Open and ✕ (`acts`) and the swap menu (`pick`). New worker… is `kit.spawn`, the renderer's own form, which answers
the worker it started, so the grid copies none of the form. Which workers fill the cells, and whether heads show, are
the view's own state, kept in `tower.store`. A cell flashes for its worker's wait in the board's `waiting`, unless the
viewer dismissed it (`heededWaits`, the dismissals read from the viewer's record in `tower.store`), coloured by its
attention. Whether it flashes is the extension's setting `flash`, which the client reads from the board with no server
code (`settingsOf`, `floorSettingsOf`) and the bar's button writes through the config verbs.

## Make it yours

In your copy, `client/grid.js` holds it all: `MAX` and `STYLE` for how many cells and how they sit, `ACTS` for what a
cell's head offers, `FLASH` for which attentions flash and how fast, `CAP` for the id a renamed copy goes by, `seed` for which workers a new grid opens with.

Its imports come from [the library](../../../docs/extending/library.md#the-library) (`/lib/*.js`), so a copy loads at any path. To have your editor read them in a
copy, run [`tower types .`](../../../docs/extending/library.md#types-outside-the-checkout) in it and write a `tsconfig.json` of
`{ "extends": "./.tower/tsconfig.json", "compilerOptions": { "allowJs": true } }`, and add `@types/node`.

## Pictures

`npm run tool:extension-shots -- examples/extensions/grid` retakes them from [`shots.json`](shots.json).
