# Atrium

A small renderer to copy and make your own: the floors and their workers, and one worker open beside them, its tabs,
its terminal and the buttons extensions add already drawn.

## What it adds

### A renderer, at `/r/atrium/`

**Every floor and its workers**, live, beside **the worker you open**: its tabs, extensions' among them, its terminal to
type in, and extensions' buttons in its header. It follows your scheme and theme, and says so when the tower stops
answering.

| Light | Dark |
| --- | --- |
| ![A worker open beside the floors](shots/worker-light.png) | ![A worker open beside the floors](shots/worker-dark.png) |

**New worker** on each floor opens the tower's own form, then the worker it started.

| Light | Dark |
| --- | --- |
| ![The new-worker form](shots/new-worker-light.png) | ![The new-worker form](shots/new-worker-dark.png) |

The tower page, Tower 3D, the CLI and the workers have none of it.

## Add it

Copy this folder anywhere outside the checkout, then add it to the config by its absolute path:

```json
"extensions": { "atrium": { "path": "/abs/path/to/atrium" } }
```

Open `/r/atrium/`. To have `/` open it too, set `"renderer": "atrium"`.

## How it works

Plain JavaScript in `client/`, with no build. Read it in this order:

| File | What it does |
| --- | --- |
| `index.html`, `renderer.json` | what the page loads; where it lets views and extensions draw, and what it lends them |
| `main.js` | the board drawn on every change, the worker the address names, the times, a stale board |
| `floors.js` | the floors and their workers, as html |
| `host.js` | mounts the tower's views and the extensions', and draws the buttons extensions add |
| `tabs.js` | a worker's tabs |
| `terminal.js` | a worker's terminal, in the viewer's face and colours |
| `spawn.js` | the new-worker form |
| `styles.js`, `base.css`, `atrium.css` | the page's look, under the views' and the themes' |

The worker's header, Brief, Changes and the rest are the tower's views, so they gain what a release adds to them.

## Make it yours

Change the files in your copy; delete what you don't want. Rename it at `id` and `renderers` in `extension.json`.

For types in your editor, run [`tower types .`](../../../docs/extending/library.md#types-outside-the-checkout) and
`npm install --save-dev @types/node` in your copy, with a `tsconfig.json` of:

```json
{ "extends": "./.tower/tsconfig.json", "compilerOptions": { "allowJs": true, "checkJs": true }, "include": ["client"] }
```

Left out, and where to look:

- **Answering a wait** (a permission, a question): its "Open terminal" goes to where it is answered. [The API](../../../docs/extending/api.md#the-api) has the verb, `ask/answer`.
- **The palette**: `paletteEntries` of `/lib/palette.js` ([every name](../../../docs/extending/library-names.md)).
- **A ⋯ menu for buttons that don't fit**: here they wrap. [When a region is full](../../../docs/extending/regions.md).
- **Shown files as tabs**: they open in a browser tab. [Views by type](../../../docs/extending/views.md#views).
- **Terminals other than a worker's**: `shellIo` of `/lib/terminal.js` opens a shell's; the library has none for a job's.

What a renderer can do: [renderers.md](../../../docs/extending/renderers.md).

## Pictures

`npm run tool:extension-shots -- examples/extensions/atrium` retakes them from [`shots.json`](shots.json).
