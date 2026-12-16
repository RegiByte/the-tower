# Tower 3D

The tower as a building you walk through, at `/r/tower3d/`: a floor per project, a desk per worker with its live screen.

![The tower from outside: its floors lit, the city around it](shots/outside-light.png)

## What it adds

**The renderer `tower3d`.** You ride the elevator between floors and walk up to what you want. Whatever you look at
lists what it offers at the bottom right, each on its own key. Esc shows every key.

**A desk per worker.** The sign over it says how the worker is doing and what it is at. Sit down to drive the session
through its real terminal.

![A worker's desk, what it offers listed beside it](shots/desk-light.png)

**The shared wall** on every floor: the drafts on a corkboard and, framed beside it, what workers showed you. The floor's
shelf stands along the wall, and a floor that keeps `games` has a cabinet for each in its control room.

![A floor's shared wall: the corkboard and the gallery](shots/wall-light.png)

**The renderer `tower3d.lab`**, at `/r/tower3d.lab/`: one model on a stand, with its draw calls and the names the code
reads. It is a bench for changing the models, so no list of renderers names it. A shelf entry can:
`{ "label": "Lab", "renderer": "tower3d.lab" }`.

## On a shelf

`{ "label": "Tower 3D", "renderer": "tower3d" }` in a floor's `shelf` opens it inside the tower page.

## What it uses of other extensions

It runs without any of them, and draws what they add while they run:

- `drafts`: the notes on each floor's corkboard, and starting a worker on one.
- `reviews`: a worker's review thread at its desk, and its reviewer sitting beside it.

Badges, lines and verbs any extension adds to a worker are drawn at its desk, and views where it declares a region for
them ([`renderer.json`](renderer/renderer.json)).

## Settings

The cats' names, by coat, under the config's `renderers.tower3d`:

```json
{ "renderers": { "tower3d": { "settings": { "cats": { "tabby": "Mochi", "calico": "Pixel", "tuxedo": "Domino" } } } } }
```

## Turn it off

`"extensions": { "tower3d": { "off": true } }`. `/r/tower3d/` then says the extension is off and how to turn it back on,
and so does a shelf entry that opens it. While the config still names it (`renderers.tower3d`, a shelf entry or
`renderer`), the tower refuses that edit and says where: remove the mention first.

## How it works

The manifest declares two renderers on one root, `renderer/out/`, with no server code. The sources are TypeScript in
[`renderer/`](renderer), bundled by esbuild with Three.js inside; the tower's library (`/lib/*.js`) and the clients of
the extensions it draws are imported at run time from the tower that serves it.

`npm ci` builds it, so `npm run setup` and `tower update` do too. After a change, `npm run tower3d` builds it again, and
`npm run tower3d:watch` on every save. While it isn't built, its address says what to run.

| Folder | What it holds |
| --- | --- |
| [`renderer/src/`](renderer/src) | the code; agents drive a running page through `window.tower3d` ([`door.ts`](renderer/src/door.ts)) |
| `renderer/assets/`, [`renderer/models/`](renderer/models) | its own models, and the Blender scripts that make them (`npm run tower3d:models`) |
| [`renderer/parts/`](renderer/parts/README.md) | the workers' parts made by hand |
| `renderer/kaykit/`, `renderer/forge/` | the models of others it uses, vendored ([THIRD_PARTY.md](../../THIRD_PARTY.md)) |
| `renderer/fixtures/` | the boards `?board=<name>` opens, with no session running |
| [`kaykit/`](kaykit/README.md) | the KayKit playground: the catalog, and the rooms' furniture as scene documents |

`npm run tool:dresser` dresses workers by hand and `npm run tool:editor` places a scene's furniture.

## Make it yours

Its build runs the checkout's scripts, so a copy is a clone of the tower
([A copy of Tower 3D](../../docs/extending/renderers.md#a-copy-of-tower-3d)).

## Pictures

`npm run tool:extension-shots -- extensions/tower3d` retakes them from [`shots.json`](shots.json), on a fixture board, whose
workers have no session: their screens are dark.
