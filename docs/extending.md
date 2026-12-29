# Extending the tower

The tower keeps its whole state outside its code: the config (what you want), the session logs (what happened) and
the collections (files kept for later). Its API does the work, and the library it serves is a convenience on top.
So there is no plugin API into a renderer. You extend the tower by editing the config, by writing clients of the API (a
renderer, a shelf page, a script), by reading its files, and, for what must run inside the tower, by an extension.

This guide is for you and your workers alike. A worker asked to customize the tower or build a renderer reads it
first.

## What you can build on

| Point | For | Its contract |
|---|---|---|
| [The config](#the-config) | floors, shelves, collections, editor, callsigns, hiring, worktrees, how sessions start | [config.md](config.md), checked by `tower config check` |
| [Renderers](extending/renderers.md#your-own-renderer) | your own view of the whole system, or your own version of one that ships | served at `/r/<name>/`, the API through `/tower.js` |
| [Shelf pages](extending/renderers.md#shelf-pages) | a page beside a floor's sessions, with the board and the API | `/tower.js`, relayed by the renderer that frames it |
| [The API](extending/api.md#the-api) | anything a renderer, a script or a cron job does | verbs, reads and streams, versioned `major.minor`, `/schema` |
| [The library](extending/library.md#the-library) | what the tower's own renderers and extensions draw and read alike, for yours to import | `/lib/<module>.js`, the API's version: removing a name is a major |
| [Collections](#collections) | your own kinds of files, kept per floor | files; what they mean is yours |
| [Extensions](extending/extensions.md#extensions) | code the tower starts and stops beside its own pieces | `extension.json`, versioned with the API, `extension` at `/schema` |
| [Claude plugins](#claude-plugins) | your commands and skills in every Claude session the tower starts; for every runtime, [an extension's skills](extending/extensions.md#an-extensions-skills) | config `runtimes.claude.plugins` |
| [The `tower` command](#the-tower-command) | the system from a shell, for you and your workers | `tower` with no verb lists them |
| [The logs](#the-logs) | everything that happened, to read | JSONL, written only by the host |

## The config

`~/.tower/config.json` says what you want: the floors and their directories, each floor's shelf and collections,
your editor, the callsigns workers are called by, how far hires go, how worktrees are cut, and the command and
environment every session starts with. [config.md](config.md) documents every key. The tower reads the file again
on every change, `port` aside.

```json
{ "editor": { "window": ["zed", "{dir}"], "open": ["zed", "{path}"], "goto": ["zed", "{path}:{line}"] } }
```

Check every edit with `tower config check`: it reads the config as the tower does and prints each problem at its
key path.

## Who follows up after a settings change?

Changing an extension's settings restarts its server. A view or worker can call it again as soon as the write
succeeds. The tower waits for the new instance, so pass it what it needs from the first reply. Anything held only
in the old instance is lost. If the work must happen even when the view closes, let the new instance derive it
from the settings and recorded facts.

For example, adding a registry should trigger its first check even if the user closes the page.

1. `registries/add` validates the source, writes it to `settings.sources` and returns its key. The view can use
   that key to select the source. The reply promises no catalog yet.
2. On startup, [registries](../extensions/registries/server.ts) builds the board's source list from the settings
   and the `seen` stream. Its board trigger requests `registries/check` for each source with no `checkedAt` and
   no fetch in progress.
3. Until the board catches up, `checkedAtStart` keeps the trigger from asking twice for the same key. That set
   lasts one start. The next instance can make the same decision from the board.

See [the restart lifecycle](extending/extensions.md#the-restart-lifecycle) for which calls wait and how long.

## The references

Each extension point has its reference in `docs/extending/`, one file per topic:

- [renderers.md](extending/renderers.md): your own renderer, its `renderer.json`, a theme, a copy of Tower 3D, shelf
  pages.
- [regions.md](extending/regions.md): when a region is full: overflow forms, ranking, budgets.
- [api.md](extending/api.md): verbs, reads, streams, errors, view state and preferences, scripts as clients.
- [library-names.md](extending/library-names.md): every name of the library, its module and what it is
- [library.md](extending/library.md): the library's modules, the tower's elements, the design tokens, what is served beside them, types
  outside the checkout.
- [extensions.md](extending/extensions.md): the manifest, `start` and its `ctx`, contributions, an extension's skills
  and README.
- [views.md](extending/views.md): views, the kits renderers lend them, the bus, middleware and hooks, flows, launch.

## Collections

A collection is a kind of file a floor keeps, declared in the config with a `label` and a `description` of what it is
for, every floor's at the top level, one floor's under its project:

```json
{ "collections": { "notes": { "label": "Notes", "description": "What we learned, one markdown file per topic." } } }
```

Items are plain files at `collections/<project>/<collection>/<item>` in the system root, in any format. The tower
lists them on the board (metadata only), reads them (`tower.text('collection/<p>/<c>/<item>')`), and creates, writes and
deletes them (`collection/create`, `collection/write`, `collection/delete`), and puts a deleted one back under its id
(`collection/restore`, an undo). What a file means is your renderer's
business: the tower page reads `drafts` as prompts and Tower 3D plays `games` in an arcade, over the same verbs.
An extension contributes items with `items`, a folder of its own per collection: `"items": { "policies": "policies" }`.
The collection is its own, the config's, or one of a capability it requires or wants; one another capability owns is
refused (a warning on the extension, the items left out). A collection is then the union of its sources: the user's
files, writable, and each contributing extension's folder, read in place and never written, on the floors where that
extension is on. The board marks a contributed item `from: <cap>` and the collection's `sources` say where
its folder is. A user's item of the same id shadows it (`shadows: <cap>`); `collection/write` on a contributed item
makes the user's copy under its id; `collection/delete` and `tower unkeep` refuse one. A worker copies one to edit with
`tower own <tag>`. Which items there are is read when the extension is loaded, so an item added or removed shows after
`tower extensions restart <id>`; an item's text is read in place, so an edit to it shows at once. A contributed policy is offered at its slots until the user approves its words on that floor,
as any policy is; its `check` line runs at each slot before any approval, as trusted as the extension's own code.
A tower-wide collection, one of no floor, is declared by an extension with `"scope": "system"`: its items are at
`collections/_tower/<collection>/<item>`, the board carries it in `board.collections`, and the verbs and reads name its
project `_tower`.
`drafts` itself is declared by the bundled drafts extension; a config line of that name overrides its label and
description.
`/lib/view.js` draws any collection's items as rows and trays and reads one by its type, without a meaning, as `tower/tray`, the tower page's tray of a collection, does ([Views](extending/views.md#views)).
Workers add with `tower keep <collection>`, and delete with `tower unkeep <tag>`, which refuses an owned collection with its `delete` door. `reviews` is the bundled reviews extension's, owned: one markdown thread
per checkout, written only through `reviews/append`. Each card carries its thread as `x.reviews` (the checkout it is
about, where that work stands, the notes new to it, and its note call while the work is live) and each floor its
threads. `policies`, standing work run at its slots, is the bundled policies extension's: each floor carries
its policies (parsed, with where each stands) and open offers as `x.policies`, each offer also an ask in
`board.asks`, `/x/policies/policies.js` says rules and slots in words and where a policy stands (`standingWords`),
and `policies/run`, `policies/pass` and `policies/approve` write its facts.
An [extension](extending/extensions.md#extensions) may declare collections of its own, which carry its capability as `by` on the board; one
it owns carries `owner` and `doors` too, and refuses the generic writes, naming the verb to use instead.

## Claude plugins

`runtimes.claude.plugins`, at the top level or under a project, lists absolute plugin directories every session the
tower starts loads, each passed to Claude as `--plugin-dir`. Your commands and skills live in one plugin outside your repos and
reach every Claude worker as `/<plugin>:<command>`. A changed plugin reaches the next session started. Skills meant for
workers on every runtime go in an extension's [`skills`](extending/extensions.md#an-extensions-skills): the bundled
`extensions/reviews` is the full example, with guidance, a `cli` word per verb, and skills whose descriptions carry the
triggers.

```json
{ "runtimes": { "claude": { "plugins": ["/Users/you/code/my-workflow"] } } }
```

## The `tower` command

`tower` is on the PATH of every session the tower runs (`npm link` puts it on yours). The user's verbs start and stop
the system and drive sessions (`up`, `down`, `spawn`, `submit`, `kill`, `ls`…); the workers' verbs read the board and
act on it (`whoami`, `agents`, `show`, `keep`, `hire`, `home`, `api`…), and `tower x` calls the extensions' doors,
verbs and reads. It
is a client of the same API: what it does, a script does with curl, and it claims its caller in headers
(`tower-client: cli`, and a worker's `tower-session`), which a request without them is the user's. `tower` alone, or an unknown verb, lists every verb.

## The logs

`~/.tower/sessions/<id>.jsonl` is everything that happened in a session: a header line (the session, and its `runtime`,
`claude`, absent from the logs of older hosts), then `[t, code, data]` events, `t` in seconds since it started: `o`
output, `i` input, `r` resize, `h` a hook or mod event, `x` its exit (`exitCode`, and `signal` when a signal it
didn't catch ended it). An archived log is `<id>.jsonl.gz`, the same lines gzipped. Tidy archives a log in two: `<id>.jsonl.gz`
holds every line but the screen output after the session's first prompt, and `<id>.screen.gz` that output, each line
as `[k,<line>]` after a first line `{"of":<plain bytes of the facts part>,"rule":…}`, where `k` is the number of the
facts part's lines it follows. Facts read from the first file alone, and the two merge back to the log. Read them with anything:

```sh
tail -n +2 ~/.tower/sessions/<id>.jsonl | jq -c 'select(.[1] == "h") | .[2].hook_event_name'
```

Only the host writes them. Everything the tower shows is computed from them, the config and the collections.

A stream keeps its old folder for good: the quota stream's facts stay in `probe.quota/`.

## What is not an extension point

- **The host** (`src/host`). It owns every session's terminal, and changing it ends every running session. It stays
  small and knows no Claude flags; what sessions start with is the config's `env` and each runtime's own part,
  `runtimes.<id>` (`argv`, `plugins`, a floor's `command`). A runtime is a core module, not an extension: the runtimes
  the tower knows are the ids of `board.runtimes`, and a renderer draws one from its entry there, never by its id.
  An entry marked `unconfigured` (since 2.188) is one the config dropped that a card still ran: draw its
  cards from it, and offer it to start no worker.
- **Writing to the log files.** A log holds facts the host observed. A line written into one by anyone else is a fact
  that never happened, and every view computed from it inherits the lie. To say something on a session's log, declare
  a [fact](extending/extensions.md#extensions): the host writes it. Keep other data of your own in a stream or a collection,
  what you fetched or computed to skip doing it again in `ctx.cacheDir`, and versions of extensions you put in place
  in `ctx.installationsDir` ([extensions](extending/extensions.md#extensions)).
- **Editing the checkout's renderers in place.** `tower update` moves the checkout to the next release, so your edits
  conflict with it, and the renderers there move with the tower, unpinned. Copy one out instead.

Going fully custom against the API is supported: a renderer in any stack, a script, a daemon of your own. The tower
keeps its contract (the API, `/tower.js` and the library, versioned as above); it takes no responsibility for
keeping every copy working across changes beyond it.

Changing the core itself, rather than building on it: the rules a change to this repository keeps are in
[PRINCIPLES.md](../PRINCIPLES.md).

## Keeping a fork

A fork that carries its own changes can follow upstream's `main`, by a policy if you like. What it can rely on is the
contract above; anything else may move on any merge. A few habits keep the merges small:

- **Keep what you can in files of your own.** An extension or a renderer doesn't conflict; lines inside the core's files
  do, at every merge. When you carry a core change through a merge, check whether a door for it has landed since.
- **Merge often.** Most of a merge's cost is the size of the gap.
- **Leave `API_VERSION` as upstream has it.** An addition of yours breaks nothing, so the fork still meets upstream's
  number. A number of your own claims a version upstream will later give another meaning, and git shows no conflict
  when both sides reach it.
- **Regenerate generated files** (`npm run schema:board`, `npm run served:update`), never merge them by hand.
- **Leave `CHANGELOG.md`, the release tags and the kb's `reviewed` dates to upstream.** A `reviewed` date says someone checked
  an entity's claims, which a merge doesn't. Keep yours on the entities you own, and take upstream's when a date
  conflicts.
