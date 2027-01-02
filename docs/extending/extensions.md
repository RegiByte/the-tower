# Extensions

An extension is a folder holding `extension.json`, its manifest, and optionally the server module it names, whose
default export is `start(ctx)`. The config adds one by its absolute folder ([config.md](../config.md#extensions)); the
tower reads every manifest before any code runs, refuses what can't load, starts the rest beside its own pieces, and
restarts one when its config entry changes. `tower extensions` and `GET /extensions` say how each stands.

## The restart lifecycle

Changing `extensions.<id>.settings` gives the new `start(ctx)` the updated settings. The tower
[reconciles the running extensions](../../src/tower/extensions.ts) with the config, restarting the extension and
its dependents. [Dispatch](../../src/tower/dispatch.ts) decides who waits for that work in `settledFor`.

- **A page or worker** can issue an extension verb or read immediately after the write succeeds. Since v2.91.0
  the tower waits up to 15 s for reconciliation. If the extension is still restarting, the call answers
  `unavailable`. A successful call reaches the new instance. Its predecessor's in-memory state is gone.
- **An extension** calling through `ctx.call` or `ctx.read` skips that wait because the restart may be waiting for
  the caller to finish. Before reconciliation begins, a call can still reach the old instance with its old
  `ctx.settings`. During restart it can get `unavailable` immediately. For work that must survive, see
  [how registries derives the first check](../extending.md#who-follows-up-after-a-settings-change).

A handler that calls back through a child process (such as `tower x …` via `ctx.run` or a job) makes an external
call that can wait on the handler's own restart. Use `ctx.call` or `ctx.read` inside a handler.

As the halt begins, `ctx.signal` aborts, [stopping processes run by `ctx.run`](../../src/run.ts). The tower gives
calls already under way up to 10 s to finish, then halts the instance even if a handler is still running.

## When the folder is read

An extension's folder is read, its manifest and server module with it, at three moments and no others: when the tower
starts, when the extension's own config entry (`extensions.<id>`: its `path`, `off`, `settings` or `guidance`) changes,
and when `tower extensions restart <id>` (`extension/restart`) reloads it. A reload restarts the extension with what
depends on it, importing its server module and every module it imports inside the folder afresh (its `node_modules`
aside); meanwhile its state is `restarting`.

An edit to another extension, to any other config key or a reload of another extension leaves it running what it
was read as, and so does a while refused,
such as a dependency turned off and on: it comes back as it was read. A dependent restarted with what it depends on
keeps the code it had, and one whose start failed keeps what it failed with. Only an extension that hasn't been
started since the tower read it, one refused or off from the start, is read again at each config edit, since nothing
of it is loaded, and it carries no `changedOnDisk`. So files that change in the folder, by your editor or a `git
pull`, run only once someone reloads it: while they wait, `changedOnDisk` on its entry says so, as information, with
the command that loads them. `tower extensions` checks the folder when asked, and the board, so the Extensions panel,
within a few seconds. A file added, removed, renamed or rewritten counts as a change. Bundled extensions move with the
tower's checkout, and the tower's restart reads them. Developing one, the loop is: edit, then `tower extensions
restart <id>`.

What the tower reads at those moments is what runs in its process, and which items it contributes. Everything else
comes from the folder as it is, at each use: the files it serves to pages (`client`, `views`, `commands`, `renderers`)
at a page's next load, the text of its contributed `items` (a role prompt, a guide, a policy and its `check` line)
whenever one is read, its shelf pages when opened, and its `skills` and Claude plugins at each session's launch. A
folder that must not change under a running tower is a new folder per version, its path switched in the config.

Everything the tower serves or reads of an extension stays inside its folder: its manifest and `contract.json`, and
every path the manifest names (`client`, `skills`, `items`, renderer roots, theme files, a Claude plugin folder). A
link in them that stays inside works; one that leads outside the folder refuses the extension, naming the link, where
it leads and the key that names it. One added while the extension runs is said as it is met: its file answers
`refused`, and its skills or plugin are given to no session.

## Writing an extension

To start from a working one, copy a folder of [`examples/extensions/`](../../examples/extensions/) and add it to the
config by its path. `npm test` loads every example as `tower extensions check` does, so each works with the tower it
ships with. The examples other than `tower-design` now live in the registry
[tower-commons](https://github.com/RegiByte/tower-commons) as well, and leave the tower at the next major release: copy
from there, and see [Moving the examples](../migrating-examples.md) if your config names one by its path in the
checkout. To learn whether a folder would load before adding it, without running any of its code,
`GET /extensions/preview?id=<id>&path=<folder>` resolves the config with it added (`entry`, the rest of its config
entry as JSON, laid over the entry its id has now) and answers its state and problems, and each extension already there whose state it would change. To learn what turning
an extension off or on would do, bundled or your own, `GET /extensions/preview/toggle?id=<id>&off=<true|false>` answers
the same way for its config entry with only `off` changed: what requires it stops, and what wants it runs without it,
with an `unmet` note. Registries' Extensions view asks it for the extension you have open, and a worker or a hand editing the
config can ask it too.

```json
{
  "id": "pulse",
  "version": "1.0",
  "title": "Pulse",
  "requires": { "tower": "2.0", "chime": "1.0" },
  "server": "server.ts",
  "settings": { "type": "object", "properties": { "every": { "type": "integer", "default": 60000 } } },
  "verbs": {
    "ping": {
      "input": { "type": "object", "required": ["project"], "properties": { "project": { "type": "string" } } },
      "reply": { "type": "object" },
      "scope": "project",
      "words": { "label": "Ping", "hint": "rings chime for the floor" }
    }
  },
  "reads": {
    "beats/<project>": { "reply": { "type": "object" }, "scope": "project" }
  }
}
```

```ts
import type { Start } from '/lib/extension.js'

const start: Start = (ctx) => {
  const { every } = ctx.settings as { every: number }
  ctx.every(every, () => ctx.log('pulse'))
  return {
    verbs: { ping: async ({ project }, call) => ({ project, chimed: await call.deps.chime!.ring({}) }) },
    reads: { 'beats/<project>': ({ params }) => ({ project: params.project, every }) },
    halt: () => ctx.log('halted'),
  }
}
export default start
```

The manifest is strict: a key this tower doesn't know refuses the extension. Every key is described at `GET /schema`,
under `extension`. `start` returns a handler for every verb and read the manifest declares, and nothing else, plus what
its other keys ask of it (a `parse` per collection, a `reduce` per stream, a fold per subject kind, a link per
`around`, an answer per `answers` entry, `launch`) and `halt`. `Started`, `StartCtx`, a handler's `CallCtx` and a
fold's `FoldCtx` in `/lib/extension.js` describe each member. The manifest's keys, the ctx members and the problem codes
are part of the contract, held like the library: removing one is a major.

**Which version a thing arrived in** is the tower's to say. Each manifest key carries it as `x-since` at
`GET /schema`, under `extension`: `2.0` for every key 2.0 shipped with, a 2.x minor for one added since. Each core hook
under `hooks` carries the minor it arrived in, a 1.x one included. `tower extensions check <dir>` warns of every key
newer than the manifest's `requires.tower` (`under-declared`), naming the keys and the version to raise it to. The
declarations [`tower types`](library.md#types-outside-the-checkout) writes say it in the comment of each ctx member,
and of many of the library's names, a view's kit, the subjects and the board's fields, as `@since` or as "since" in a
type's description; `tower api` lists each verb with its description, its `@since` in it where it has one. Every
manifest requires tower 2.0 or later, so a 1.x version named beside a thing is in every tower that loads it; a 2.x one
tells you to raise `requires.tower`.

Server code reaches the tower's helpers by name, never by a path into its checkout, so a folder copied anywhere still
loads: `import { mediaTypeOf } from '/lib/files.js'` imports [the library](library.md#the-library), the same line a
client writes and the same source the tower runs. A module the library doesn't hold fails at import, listing the
modules it has. A relative import into the tower's `src/` works only from inside the checkout. `import type` lines are
erased before the module runs, so they never break a copy at run time. Inside the checkout, `tsconfig.json` maps
`/lib/*.js` to `src/lib/*`, so `npm run typecheck` checks server code; a copy elsewhere types itself with
[`tower types`](library.md#types-outside-the-checkout), and without it still runs.

An extension with npm dependencies of its own declares them in its own `package.json` and installs them in its
folder: its server code and its client's TypeScript, which the tower bundles at serve time, resolve packages from the
folder up, so in place they may find the tower's `node_modules`, and a copy finds only its own.

`requires` names the capabilities it can't run without, each at the version it is written for, the core's `tower`
among them: it is refused while one is missing, and off on a floor where one is off. `wants` takes the same form and
names those it uses when they run: it starts without one (`ctx.deps.<cap>` is then `undefined`), and stays on on a
floor where one is off, where it finds none of that capability's subjects.

**Verbs and reads.** A verb is `POST /<capability>/<verb>`, a read `GET /<capability>/<path>` (its `<param>`s from the
path, its query values strings); the tower parses both with their manifest's JSON Schemas and lists them at `/schema`.
Every verb and read declares its `scope`, `system` or `project`, and one without it is refused. A `project`-scoped
verb's input requires `project`, a project-scoped read names it as a `<project>` param or in its query, and either is
refused on a floor where the capability is off. A handler that throws, or answers off its reply schema, fails that call
as `internal` and lists a problem on the extension; to refuse, it answers an error, `{t: 'error', code, message}`. A
`deprecated` verb or read answers over HTTP with `Deprecation` and a `Link` to its `use`. `tower x` lists the running
extensions, each with its brief; `tower x <capability>` one extension's guidance, its words and its raw calls; `tower x
<capability> <word> [flags]` calls one. While the capability isn't running, the name goes to the tower as a verb, which
says why it can't answer.

**Words** type an extension's verbs and reads like commands. Every verb is a word by its name, with nothing to
declare; a read is a word when its `cli` names one, and any read is reached by its path too (`tower x policies
runs/app --policy nightly`). `facts/<fact>` is a writable fact's door, typed `--value …`, which is required: `--value
""` sends an empty string, which clears a string fact; a door that takes JSON types `null` as `--value null`, and a
number or boolean door has no typed `null`. `tower x <cap> <name>` reaches, in order, a word, a door or verb by its
name, then the read whose path matches.

- **Flags come from the input schema**, one per top-level field (a read's: its path's params and its query's fields):
  `--re 3`, `--re=3`. A string is taken as typed, even one that starts with `--`; a number or boolean is converted, or
  refused naming the type it wants. A boolean is a bare `--tell` (or `--tell=false`), an array repeats its flag, and
  an object or an array of objects takes JSON. `--` ends the flags.
- **The caller is filled in.** The command sends the worker's session as the caller, and a project-scoped word's
  `project` is the caller's floor unless `--project` names one; outside a session, `--project` is needed.
- **`cli`** on a verb or read says the rest: `stdin`, `positional`, `print`, `usage` and `word`, each described at
  `/schema`. `stdin` is read only from a pipe or a file (a heredoc, `|`, `<`): a terminal, `/dev/null` or a socket gives
  no text, so a program that spawns the command with a socket for stdin (Node's `spawn` or `execFile`) passes the text
  as the flag, a file or a pipe.

  ```json
  "verbs": {
    "note": { "input": { … }, "reply": { … }, "scope": "project",
              "cli": { "stdin": "body", "print": "said", "usage": "note [--re <n>] [--at <where> …]" } },
    "hire": { "input": { … }, "reply": { … }, "scope": "system",
              "cli": { "word": "review", "positional": ["of"] } }
  },
  "reads": { "thread/<project>": { "reply": { … }, "scope": "project",
             "cli": { "word": "thread", "positional": ["checkout"], "print": "said" } } }
  ```

  So a worker types `tower x reviews note --re 3 <<'EOF'` … `EOF`. A word's shape is its verb's: a word that needs a
  friendlier input than a renderer's is a verb of its own over the same function, never a mode on one verb. No
  extension code runs in the command, so work on files belongs in the verb.
- **Checked at load.** A `cli` naming a missing or mistyped field, a read's `cli` with no `word`, a `usage` that doesn't
  start with its word, or a word another word or name of the extension answers to refuses the extension with the
  problem `cli`. A word's name and shape are names of its `contract.json` (`words.note`, `words.note.--re`,
  `words.note.stdin.body`, `words.note.positional.0.to`, `words.note.print.said`), so a replacement must offer them.
- **The words are data:** `GET /extensions` carries each extension's `words`, so any client can type them.
- **A read's reply that isn't JSON** is written to stdout as it is: a file or bytes it serves goes to a file with
  `> <file>`. One that isn't text is refused when stdout is a terminal, naming that redirect.
- **Errors say what to do next**: a missing input with an example, a wrong value with the type it wants, an unknown
  word or flag with the nearest there is. `tower x <cap> <word> --help` lists a word's flags.

Teach your words in your `guidance`, which is what workers read: use the flags, not JSON. An extension that declares a
`cli` and has no guidance gets the warning `cli`, at `guidance`. For Claude sessions, a skill in
[a plugin of its own](#an-extensions-claude-plugin) can carry the triggers.

**A read that serves a file** declares `"serves": "file"` and no `reply`: its handler answers `{ file }`, an absolute
path, and the tower serves it as it serves a file a worker showed: by its media type, under the same sandbox headers,
an html page with the frame keys added after its doctype, so the page runs at an origin of its own and reaches nothing of the
tower's. Anything but a page, a script, a video, a sound or a PDF is served under a sandbox that runs no script at all, so an SVG opened in a
tab of its own runs nothing. Which paths it serves is the handler's to confine. **A read that serves bytes** (since 2.95) declares
`"serves": "bytes"` and no `reply`: its handler answers `ReadBytes`, `{ t: 'bytes', type, bytes }`, bytes it made
such as an archive or a chart, and the tower sends them as the body with their media type, under the headers a file it serves gets. A page takes either with `tower.blob('<cap>/<read>?…')`, `tower x` writes either to stdout,
and `ctx.read` of a bytes read answers the same `ReadBytes`. A read path's last segment may be a rest param,
`raw/<id>/<file...>`, which takes every segment left (one at least) joined by `/`, so a page loads what lies beside
it by relative URL.

**Calls.** `ctx.call('tower/spawn', input)` and `ctx.read('tower/conversations/<id>', params, query)` take qualified
names, the core's under `tower/`, and reach the core, the extension itself, and what it `requires` or `wants`; anything
else is refused until declared. `ctx.deps.<capability>` holds the same calls as functions. Each answers the reply, or an
error as a value; a core read that serves a file (`tower/shelf/…`, `tower/collection/…`, `tower/shown/…`) answers a
text file's text, and any other file as `{ t: 'bytes', type, bytes }`: its media type and its bytes as a `Uint8Array`
(`ReadBytes`, since 2.94), up to `READ_BYTES_LIMIT` (20 MB); a larger one is refused as `invalid`, naming its size. A handler's `ctx.caller` says who the call is for, and the calls
it makes carry that caller one step deeper; past 8 deep a call is refused. A slot's and a board trigger's calls are
the tower's for the extension, `{t: 'tower', of: <capability>}` (`of` since 2.107).

**Messaging** is reachable from every extension (since 2.107), with nothing to declare: `ctx.call('messaging/post',
…)`, `ctx.read('messaging/facts', {}, { after, home, limit })` and the rest of `tower api messaging`, the same verbs and
reads as `tower/messaging/…`. Who a message is from follows the caller: start code, a slot and a board trigger write
as the extension, `x:<capability>`; a verb or read handler writes as whoever called it, the worker or the user, with
the extension verbs it passed through as the message's `via`. A handler that must speak as the extension calls
through the `call` it captured at start:

```ts
const start: Start = (ctx) => {
  const asSelf = ctx.call
  return {
    verbs: {
      warn: async ({ m }) => asSelf('messaging/reply', { re: m, text: 'noted', refs: [{ t: 'message', m }] }),
    },
  }
}
```

**A message's extension data** (since 2.209). A message's `x.<capability>` is that capability's, and only
its own code writes it: a post by hand, by a script or by another extension's code that carries it is refused
(`refused`), naming the verbs that write it. Each call an extension's code makes carries where that code runs,
`ctx.caller.as` (`{cap, at, writer}`), set by the tower and never taken from a request, `writer` the implementation
that runs it (`<extension id>@<version>`), recorded with the message so it says whose it was after a replacement: `at` is the manifest's place of the
handler (`verbs.<name>`, `reads.<path>`, `answers.<hook>`, `around.<target>`, `triggers.board`, `slots.<name>`), or
`start` for start code and what it registers (`on`, `every`), a `call` captured at start included. That place
declares the block's shape as `message`, a JSON Schema, and the root's `message` is start code's:

```json
"verbs": { "verdict": { "message": { "type": "object", "required": ["verdict"], "properties": { "verdict": { "enum": ["ship", "rethink"] } } }, … } },
"triggers": { "board": { "message": { "type": "object", "required": ["moved"], "properties": { "moved": { "type": "string" } } } } },
"message": { "type": "object", "properties": { "phase": { "type": "string" } } }
```

A block off its place's shape, or written where none is declared, is refused (`invalid`) once the manifest requires
this tower or a later one; below that it is a warning on the extension, at the place's `message`, and the write goes
through. A link around `messaging/post` or `messaging/reply` that changes the `x` it passes on, in place or by a new
object, adding, changing or dropping a block, wrote it: the post then runs as the link's code
(`around.<target>`), so a message holds one capability's block, and a link that adds its own beside another's has
the whole post refused, said on the link's extension too. A link passes `x` on as it was given; data of its own
about a message is published keyed by the message. So a reader of `x.<capability>` reads data its capability wrote, in a shape it declared, and a verb that
declares a note's shape can't write a verdict's. The message records the place as `as`; one written before the rule
has none, and a reader that trusted such a block by its `via` keeps that check for it. Each place's shape is served at
`/schema` as `<capability>/message.<at>` (`reviews/message.verbs.verdict`, `<capability>/message.start` for the root's)
and frozen in the contract like a stream's facts: a place's name is as permanent as a stream's, since the messages
stored name it, and a block written at a place its manifest no longer declares reads as ignored. A place's shape is
open, as a stream fact's is, by the same version gate: one that closes an object is `invalid` once the manifest
requires this tower, a warning below it. A block is read by the members its place declares, so a member its place
doesn't declare is carried and never read as that place's data. A read of messages serves the ruling on each
block as `blocks` (`checked`, `unchecked` for a message from before the rule, or `ignored` with why), and the fields of
`message:<n>` (`GET /fields?subject=message:<n>`, `tower fields message:<n>`) hold the message's own checked blocks
beside what others publish about it, through `messageFields` in `/lib/board.js`. A ruling is the read's: it moves when its capability's
manifest does, with no new message, so a surface that keeps message views reads them again when that capability's
`shapesFingerprint` moves.

To catch up after time offline, keep the last `n` you read in a stream of your own and read `messaging/facts` past it
on `ctx.every`: `through` is your next cursor, the home filter (`home: 'channel:'`) narrowing the facts and not the
cursor. Derive what you already did from the log, not your cursor: your own messages are `messaging/sent` (a reply's
`refs` naming what it answered), so a cursor lost or behind never posts twice. Messaging's writes change no board.

**Stores** are declared in the manifest and named by the capability. `collections` join the floors the extension is
on, or with `"scope": "system"` are one tower-wide collection that `ctx.collections` reaches with the project
`_tower`. One on floors may ask for `"palette": true`, its items listed in a renderer's palette by title, and an `order`,
where its tray sorts among the floor's (both since 2.85). A collection the config already keeps may be declared too, when
it is named by the capability: its declaration merges with the config's, and its items are read in place, never copied,
each parsed by the extension's `parse` and given an `x` by its `item.<collection>` fold. A board over a floor's own
collection is such an extension: one providing `ideas` declares a floor's `ideas` collection and folds what it parsed
of each item into its `x`. One marked `owned` declares its five `doors`, each a verb or read of its own manifest, not deprecated, a read
of the core's such as `tower/board`, or `{ "none": "<why the domain has no such act>" }`; the generic writes
(`collection/*`, `tower keep`) are refused there, naming its create door. `streams` live at
`streams/{system|projects/<p>}/<cap>.<name>/`, written only by the extension. `facts` are session facts logged as
`tower.x.<cap>.<name>`, appended to any session whose log the tower holds, running or not. `ctx.streams`,
`ctx.facts` and `ctx.collections` write them, each checked by its schema; `ctx.own` reads what the tower folds of
them, read-only. A `reduce`'s `step` gets the state frozen and returns a new one; a step that throws stops the fold
before that fact, and an item whose `parse` throws is held with `parsed` undefined until it changes, each said in the
tower's log.

**A stream is its capability's,** not one implementation's: a replacement reads what the extension before it wrote,
and what it writes is read by the next. Since 2.208, a `reduce`'s `step` gets only the facts that hold to its
own manifest's schema for their code. The rest are read past, never edited, and counted on the extension as a
`read-past` problem: a note at `streams.<name>` for a code its manifest doesn't declare, and a warning at
`streams.<name>.facts.<code>`, with the first place that fails, for a fact off that code's schema. So a major that narrows a code's schema reads past its own older
facts: keep the old code readable with a schema at least as wide, or write the narrower shape under a new code.
A stream's name is permanent: a capability's facts stay in the stream they were first written to, and a new stream
holds only new codes. (The tower holds itself to the same: when `probe.quota` became `quota.reads`, its facts stayed
in the old folder for good.) A version that writes its old kind of fact to a new stream leaves it where every other
implementation still reads the old one and finds nothing new; `tower extensions replay` says it as "declares no
stream <name>". A capability that keeps tasks and lets one move writes a new code, `moved`, in the stream that holds
them, not a new stream.
For the same reason a fact's schema is open (since 2.208): one that closes an object anywhere in it to the
keys it names (`additionalProperties` or `unevaluatedProperties` false) is `invalid` at that object's path, since a
fact another implementation writes with one more field would be read past whole: an error that refuses the extension
once its `requires.tower` reaches that version, and a warning naming the same fix below it. A reader that
wants strictness keeps it in its fold. zod's `toJSONSchema` writes `additionalProperties: false` for a `z.object`: write
a fact's schema from `z.looseObject`, or drop the key. A session fact's schema (`facts.<name>.schema`) and a spawn
field's (`spawn.fields.<name>.schema`, whose value is logged as a session fact) are open by the same rule, for the same
reason (since 2.209): a closed object there is `invalid` once `requires.tower` reaches that version, and a
warning below it. A plain value, such as a string or a number, is no object and is never closed; widening one (one value to
one or many, by `anyOf`) is how a field grows. A member an appended fact holds that its schema doesn't name
is written, and said once until the extension restarts, as a note naming the members of its first such fact (`contract`, at that code's schema, since 2.209): declare it, so its type is
fixed by the first implementation to name it, before another writes it as something else.

**Each fact names its writer** (since 2.209). The tower stamps every line `ctx.streams.append` writes with the
extension that wrote it and its version, `<id>@<version>` from its manifest (`triage-pro@1.2`), so who wrote a fact
outlives the writer once another implementation replaces it or it is removed. A `step` and `ctx.streams.read` get it as
the fact's fourth element, `[at, code, fact, writer]`; a line written before writers were stamped has none, and its
writer is unknown. A `read-past` problem names the writer of the first stamped fact it read past.

**Folders.** Two folders of the system root are named on the ctx (since 2.139), and the tower makes
neither: create one before writing to it. `ctx.cacheDir`, `<root>/cache/x/<cap>/`, is the extension's own cache: what
it fetched or computed to skip doing it again. The user may delete it at any time, so nothing in it may be the only copy
of anything. It outlives every version of the extension and passes to whatever replaces its capability, so key what
you keep there by the code or format that made it: a new version must not read an old one's shape. `ctx.installationsDir`, `<root>/installations/`, is shared by every extension: the installations, the
fourth kind of stored state beside the config, the logs and the collections. Each is a version of an extension a
registry put in place, a folder written once, never edited, and removed when nothing names it. It is not a cache: the
tower loads it as it is, and its source may be gone. `tower extensions check` gives its throwaway start both folders inside a
scratch root of its own.

**Writable facts** put a value on a card with no server code. A fact that declares `writable` has a door,
`POST /<cap>/facts/<name> { session?, value }`, which logs the value as the fact on the session through the host, with
who wrote it as `by`: `user`, or the writing worker's session (since 2.193). `session` names the worker by its
session's id or by its callsign, a worker on duty winning over past holders (since 2.193). `value` holds to
the fact's schema, or is `null`; `writable` names who may write it: `user`, a caller with no `tower-session`, which
names the `session`; `self`, a worker writing its own, which leaves `session` out or names its own; `workers`, any
worker on any worker's session, its own included (since 2.193). All are claims, as every caller is. Its errors
are `invalid` (the body or the value off its schema, a user naming no session), `refused` (a caller `writable` doesn't
name, a worker naming another's session where `workers` isn't named, any other caller, since an extension logs its own
facts with `ctx.facts.append`, or a floor where the capability is off), `not_found` (no capability, no such writable
fact, no session or worker of that name) and `unavailable` (the capability starting or down). It answers
`{ session, value, by }`. No `around` link wraps a door. A read whose path matches `facts/<name>` of a writable fact is
a `conflict` warning, reached by `GET` and never by `tower x`. A spawn's field is logged the same way, `by` the hirer's
session or `user`. A fold's `ctx.own.facts` and a server's `ctx.own.facts(session)` give each fact's `by` where it has one.

**Guidance** tells the workers when to use an extension and how: `brief`, one line of at most 200 characters, and
optionally `full`, markdown of at most 4000, with the exact commands. `tower whoami` lists the brief of each running
extension on the worker's floor, and `tower x <capability>` prints the full text before its doors, verbs and reads.
The user's config replaces either and adds to the full text (`extensions.<id>.guidance`, [config](../config.md));
`ExtensionView.guidance` is the result, on the board and at `GET /extensions`, changed by a config edit without a
restart.

`folds.card.project` is a card's fold written in the manifest: `{ "lines": { "from": "fact:<name>", "pick": "last" } }`
puts one line on the card, the newest value of that fact over the worker's lineage, wherever a renderer draws a
card's `lines`. The projection also publishes those values as its part, by their facts' names, each by its fact's
schema (since 2.193): tabline's card holds `x.tabline = { line: "…" }`, none while the line is blank. A value logged under an older,
wider schema still shows, and stays out of the part, said as a `shape` warning at `facts.<name>.schema` (since
2.209): one per fact, counting the cards whose newest value it doesn't take, the first of them its subject. An
extension that declares `requires` or `wants` on it reads that in its own card fold, as it reads any part, so a
manifest-only extension's facts are open to others with no server code; renaming a fact changes that part, so it moves
the provider's major. A projection's `title` puts the fact's newest value as the card's title, with who set it
(since 2.193). Anything that computes is a fold of the server's.
[`examples/extensions/tabline`](../../examples/extensions/tabline/) is one: a fact, its projection and a command that
asks for the line.

```json
"facts": { "line": { "schema": { "type": "string", "maxLength": 80 }, "writable": ["user", "self"] } },
"folds": { "card": { "project": { "lines": { "from": "fact:line", "pick": "last" } } } }
```

**Fact kinds.** A stream's fact code may declare a `kind` the core folds, its facts then holding to the kind's schema
as well as their own. The one kind is `tower/rate-limits` (`RateLimitsReading` in `/lib/extension.js`), in a
system stream: the core folds every started extension's readings beside the sessions' turns' into the board's
`limits` (one entry per `argv` command, the default first: `limitsOf` and `defaultLimits` in `/lib/board.js`), the
weekly budget and `/stats`, those two the default command's. Set a reading's `command` from `ctx.commands('claude')`,
run Claude as the sessions do with `ctx.run(argv, { …, env })`, and read one account at a time. The bundled quota
probe (`extensions/quota`) is one.

**A card's title** (since 2.193) says what its worker is for, drawn as the card's first line above its
callsign on every surface: a fold's `title`, `{ text, by? }`, one per card, the first extension's in fold order. With
none, the card's `opening` stands in: the first non-empty line of its first prompt, its heading marks and markdown
removed. `headOf(board, card)` in `/lib/cards.js` gives either, and `headTip`, `headName` and `gistRepeatsHead` say it
the same way everywhere: a renderer draws a head through them, never from the card alone. A region holds `title` where
it draws one. The bundled `titles` extension is the one that sets it.

**A card's hue** (since 2.193) is its worker's identity colour: a fold's `hue`, `{ hue, look }`, one per card,
the first extension's in fold order. `hue` is one of the ten names in `HUES` (`/lib/design.js`), each a preset
`#rrggbb`, or any `#rrggbb`; `look` is `title`, the title drawn in the colour (the callsign when the card has no title;
since 2.203), or `wash`, that and a pastel wash over the card. `swatch`, a small square before the title, is
deprecated until 3.0 and drawn as `title`, since a dot beside a worker's name is its status. `head: true` (since
2.203) colours the worker's head too (the page's worker header, which Tower 3D's desk mounts, and the phone's);
without it the head stays the theme's and only the worker's rows and cards take the colour, which `headHueOf` in
`/lib/cards.js` says. `hueOf(board, card)` in
`/lib/cards.js` reads it apart from `headOf`, so a colour shows on a card with no title. Every renderer fits the colour
to its theme in `/lib/view.js`: `drawnHueText` (since 2.203) for the title, `fitColour` over every surface a
card sits on, `--panel`, `--panel-2`, `--card-surface`, `--card-hover` and `--selected-fill`, to 4.5:1, its hue kept (a
translucent one shows the surface under it, so the opaque ones count); `drawnHue` for a mark, to 3:1. `hueProperties`
sets both on an element, as `--hue-text` and `--hue`, with `NO_HUE` to clear them, and `HUE_CSS`'s `.hue-text` draws
text in the first; `huedTextHtml` draws text in a hue where nothing around it carries it. A renderer draws it again when
the scheme, the themes or the viewer's prefs change. A wash keeps the background's
OKLCH lightness and takes only the hue's angle and a little of its chroma (`washOf`), so text keeps its contrast
whatever colour was picked: `HUE_CSS` lays it over the background an element names in `--hue-under`. A card that needs
the user never draws the wash (`washes`), and while any card washes (`washing`), a renderer draws its needs-you cards
louder. A region holds `hue` where it draws one. The `colors` extension in tower-commons is one that sets it.

**Folds and contributions** put an extension on the board. A subject is anything the board shows that extensions add
to and commands run on, keyed `card:<id>`, `floor:<project>`, `board`, `conversation:<id>`,
`item.<collection>:<project>/<id>`, `shown:<card>/<at>` (`at` the epoch ms of its `card.shown` entry),
`collection:<project>/<collection>` and `shelf:<project>/<n>`, or `<cap>.<kind>:<instance>/<key>` for an extension's
own kinds, which it declares in `subjects` (`"thread": { "in": "floor", "list": "threads" }`), keyed by the subject the
entry was found in (`reviews.thread:floor:<project>/<key>`). `parentOf(subject)` and `subjectAt(board, key)` in
`/lib/board.js` walk and find them. `folds` declares, per subject kind, the `x` schema of its own part and the `adds`
it contributes, both optional; a fold that only contributes declares `adds` alone. `start` returns a fold for each but
a card's the manifest projects, `(value, ctx) => part`, pure and synchronous over frozen inputs. `value` is the thing
itself, as the board holds it, not a `Subject` around it: `card: (card, ctx) => ({ badges: [{ label: card.callsign }] })`. After the core's
board is built, each running extension folds in dependency order (card, conversations, showings, items, collections,
shelf entries, floor, its own kinds, board), on floors where it is on, seeing only the parts of what it `requires` or
`wants`. Its part lands at `subject.x.<cap>`, checked by its schema; its actions, badges, tidy entries, lines and
marks at `board.adds[<subject key>]`, each tagged with its `cap`; its asks in `board.asks`, keyed `<cap>:<key>`, which
every renderer orders and rings beside the waits. Their shapes are `Part`, `Action`, `Badge`, `Mark` and `Ask` in
`/lib/extension.js`: an action names its verb qualified (`<cap>/<verb>`) or its command bare, and an ask's `subject` is
a core subject's key. A fold's `optsInto` names the opt-in regions (`optIn`) that may draw its badges: a region
declared opt-in, such as Messages' `card.author` beside a worker's name where it wrote, draws only the badges of the
folds that name it (`optedBadges` in `/lib/layout.js`), so a narrow place shows what says who a worker is (a role,
whose work it reviews) and not what it is busy with (since 2.204). A mark's `display` is drawn by no renderer yet. A fold that throws or returns what its manifest
doesn't declare costs its part on that subject, and its dependents' there, as a `threw` or `shape` problem; an
extension whose folds take over 50 ms of one board is `slow`. Calling `ctx.board()` inside a fold throws: the fold
has its `ctx.board`.

**The shapes of its data** (since 2.209) are served to any reader, so a renderer or a worker that knows
nothing of an extension can still label, type and draw what it writes. `GET /schema`'s `shapes` holds, for each
running extension, the JSON Schema of each stream fact (`<cap>/streams.<stream>.<code>`), session fact
(`<cap>/facts.<name>`), spawn field (`<cap>/spawn.<field>`) and top-level property of the `x` its folds make
(`<cap>/x.<kind>.<property>`, a projection's facts included), each named as `tower extensions freeze` names it in the
contract. A kind may hold dots (`item.asks`), so a reader splits such a name on the kinds it knows (`card`, `floor`,
`board`, `item.<collection>`), never at a dot. Each shape is served alone: one that refers to its manifest's root
(`$ref`) can't be resolved. Each entry of `board.extensions` carries `shapesFingerprint`, which moves when any of its
shapes does, and
`GET /schema/shapes/<cap>` gives one capability's: a reader keeps what it fetched by capability and fingerprint, and
refetches only the capability whose fingerprint moved, so restarting one extension never makes a reader drop
another's.

**Fields** (since 2.209) are one extension's data about subjects it may not own, a priority on another's
task, read by renderers and workers that know neither. The contributor keeps them in its own floor or board part, never
in the owner's entries: a top-level property of its fold's `x` marked `"x-tower-fields": true` is an object keyed by
subject key, each entry's members the fields, typed and labelled (`title`) by the entry's schema.

```json
"folds": { "floor": { "x": { "type": "object", "properties": { "ranks": {
  "type": "object", "x-tower-fields": true,
  "additionalProperties": { "type": "object", "properties": { "priority": { "type": "integer", "title": "Priority" } } }
} } } } }
```

Its fold publishes `{ "ranks": { "tasks.task:floor:lab/T-12": { "priority": 1, "@": { "priority": { "writer": "rank@1.0", "at": 1767225600000 } } } } }`.
`@` is each entry's provenance: for each field, the writer the stream line it took names and that line's time, so a
screen can say who set a value after its writer is replaced or gone. A value the fold computes names its own
capability, at the time of the latest fact it read. Leave a field out of `@` when the line names no writer: it reads as
"writer unknown". The loader refuses a marked map anywhere but a floor or the board, one that isn't an object of open
object entries, and a field named `@`. A fold whose map holds a key that isn't a subject key, or a provenance of
another shape, fails its part on that floor as any other bad shape does, and so does a key spelled otherwise than its
subject's key is written (`keyOf`, `doc:lab/lab/my%20plan.md`, never with a raw space). Keep a subject's fields on one
floor: a subject keyed in two floors' maps of one capability shows a row from each. Keep a map an object, never an array of rows:
the board's changes then carry the one entry that moved.

`@` is most of what a field map weighs on the board. Measured with 3 contributors of 5,000 entries each on one floor,
every field from a stamped line: the first board is 2.59 MB with `@` and 936 KB without it. The tower gzips the board
stream, which brings the maps to roughly 230 KB and 65 KB. A field's change is a patch of about 350 B with `@` and 270 B without.
At a few hundred subjects a floor, the cost is small: 300 subjects with 3 contributors make about 150 KB raw, roughly 15 KB gzipped.

`fieldsOf(board, shapes)` in `/lib/board.js` reads every field, `fieldsAt` one subject's, as
`{ subject, capability, member, label, schema, value, writer?, at? }`. `shapes` is what `shapesLoader(tower.get)`
gives for the board, which refetches only the capability whose fingerprint moved. Fields of two capabilities are never
merged, even under one name: draw a column as `fieldColumn` names it, `Priority · triage`. Workers read the same
through `GET /fields?subject=<key>` and `tower fields [subject]`. A fold that depends on a contributor reads its part
directly, through `requires` or `wants`, as it reads any part. A message holds only its writer's own block, so a third
party's data about a message goes in its own fields map, keyed by the message's key (`message:412`).

**Links a message makes** (since 2.196) can be an extension's subjects. An own kind that declares `links`,
URLs with `:name` segments (`"pr": { "in": "board", "links": ["https://github.com/:owner/:repo/pull/:n"] }`),
claims every URL a message's words link or its sources name that matches one, query and fragment aside: it reads as
`<cap>.<kind>:<in>/<host>/<each :name's segment>` (`pr-status.pr:board/github.com/acme/widgets/412`), the first claim
in resolved order winning. Writers change nothing, and messages written before the claim are claimed too. `start`
returns `views`, per claiming kind, `(keys) => ({ [key]: { name?, badges? } })`: synchronous, called once per kind
for each message a read gives, and answered from what the extension already holds, never by a call out, since a read
waits on it. Being called is how it learns that someone reads those subjects now, so work for them can run only
while they are read. Each claimed URL is among the message's `subjects` with its `link`, the extension's `name` (else
the URL without its scheme) and `badges`; Messages draws a bare URL by that name and its first badge after it as a
lamp and its label (`subjectBadgeHtml`), and `tower m read` prints it as `↳ <kind>: <name> <label> · <hint>`. A key
left out of the answer, or a view that throws (a `threw` problem at `subjects.<kind>`), draws the link as written.
Such a kind needs no `list` (since 2.198): without one the board holds none of its subjects, nothing of it
is folded and `subjectAt` finds none, and a `tower:` key of it is named and badged by its `views` as a link is. A kind
may declare both, and one that declares neither is refused when its manifest is read. A kind with a `list` may answer
`views` too (since 2.207): a key it names is drawn by that name and its badges over the board entry's, and
not as gone when the board holds no entry for it, as a review home with no thread file of its own.
A markdown document a worker showed or a shelf keeps draws its links the same way: once per draw, its frame asks
`GET /messaging/subjects?links=…` (URLs, and `keys=` for subject keys, each newline-separated) for the web links it
drew, which calls `views` as a message read does and answers one subject per claimed URL, and `claimDrawnLinks`
(`/lib/view.js`) names and badges them in place, in the page, the phone and Tower 3D alike.

**Threads at its subjects** (since 2.206). An own kind that declares `"threads": true`
(`"thread": { "in": "floor", "list": "threads", "threads": true }`) makes each of its keys a home of messaging, as a
channel is: `tower m send reviews.thread:floor:<project>/<project>/<checkout>` opens a thread there, anyone may follow
it, and the Inbox and Messages treat it as a home every reader shares. Only a running extension's declaration counts,
so turning the extension off refuses new posts and follows there while its threads stay in the log, read, and take
the Inbox's marks. A key is a home in its kind's form only (`<kind>:floor:<floor>/<entry>` for a kind in a floor,
`:board/<entry>`, `:card:<session>/<entry>`), never with a `#place`, and whether the subject still exists is never
asked. Every reader names the home by its
`SubjectView`, the name a message's subjects carry. The tower's own kinds hold no threads: a post at a card's key is
refused with its worker's inbox as the fix. `isSubjectHome`, `isSharedHome` and `threadKinds` in `/lib/board.js` are
the rule the writer applies, for a client to read the same way.

`client` names a folder served at `/x/<cap>/`, with CORS; a `<name>.ts` there is served bundled as `<name>.js`, with
its own modules and packages, and what it imports from the tower's `src/` loaded from the URL the tower serves it at,
so it shares one instance with the page. An import of the library (`/lib/…`), of `/tower.js` or of an extension's
client (`/x/…`) stays that URL, so a client outside the tower's folder imports them the same way. `/tower.js` run on a
page that already has `window.tower` leaves it as it is. Each of `commands` is one of its modules' exports, with
`words`; a command's, a view's or a verb's `icon` (a verb's since 2.197) that names an SVG path with no file in the client folder refuses the
extension. A command's `on` offers it on every subject of those kinds with no fold needed, whether the extension folds
or not; one with no `on` is the palette's alone. `accepts` narrows that by media type, and a subject with no type is
offered none of them.

Since 2.175, Messages offers commands in two heads. `threadSubject(root)` names a thread by its root
message number (`thread:<number>`, value `{ root }`). `directSubject(worker)` names the user's conversation
with a worker by stable worker key (`direct:<worker>`, value `{ worker }`). Both are children of the board.
Declare `on: ["thread", "direct"]` and a verb as the label. Messages draws `words.icon` with the label
followed by “this thread” or “this conversation” as its tip. A dialog view can take the same subjects.

A renderer draws and runs a subject's contributions with the library:

- name the subject: `cardSubject`, `floorSubject`, `shownSubject`, `itemSubject`, `boardSubject` (`/lib/board.js`);
- what is offered on it: `addedActions` (drawn after a card's, a floor's or a conversation's own `actions`),
  `badgesOf`, `actionWords` for a label, `glyphOf`, `badgeGlyphOf`, `viewGlyphOf` and `glyphHtml` for icons
  (`/lib/layout.js`); `heldActions(region.holds, actions)` (`/lib/cards.js`) keeps what a region holds;
- press one: `isCommand(action) ? runCommandWith(board, action, subject, kit) : runVerb(action)` (`runVerb` in
  `/lib/board.js`). A command's module is imported from `/x/<cap>/` and its export called with
  `{ tower, board, target, args, kit }`. `kit` is what the renderer lends (`CommandKit` in `/lib/view.js`), so "Add to
  grid" is `kit.display(target, { view: 'grid/grid' })`; a renderer that lends nothing passes `NO_KIT`
  (`/lib/layout.js`), whose every member fails, naming itself. `bus` is the page's viewer subjects
  ([the bus](views.md#views)): a command on a section reads its document's other sections with
  `bus.under(target.value.of, 'section')`.
  The page and Tower 3D lend `kit.hire({ prompt, project, from, started })` (since 2.212), and the phone through its
  new-worker sheet (since 2.%NEXT:tower%). Check for `kit.hire` on other renderers; a renderer of your own lends the
  `hire` of `hiring` in `/lib/spawn.js` around its `spawnIn`. It opens the usual editable new-worker dialog and leaves the viewer where they
  are. Omit `project` to ask for a floor. Optional `from` names the source, for example
  `{ subject: target.key, title: 'Review' }`. A busy form or unavailable floor returns false without replacing
  anything. On true, `started(id)` runs after each successful hire, including repeated Start and stay. The
  dialog handles retries. Dismissing it ends the request.

A command's `keys` are its default chords: see [Views](views.md#views), keys.

`target` is the subject, `{ kind, key, project?, value }`, its value as the constructors build it. A subject whose
content is text or a file carries `text`, the path `tower.text` reads it at, or `body`, the text itself, and `type`,
its media type (`text/uri-list` for an address a worker showed). `textOf(tower, target)` in `/lib/board.js` reads
either; it throws on a subject that bears neither, so a command that reads text declares `accepts`.

Not every renderer draws every subject or every contribution. Each declares where it draws in its `renderer.json` ([Your
own renderer](renderers.md#your-own-renderer)): its regions, each for one subject kind, holding some of `verbs` (actions
that call a verb), `commands` (actions that run a client command), `badges`, `lines`, `marks`, `tidy`, `asks` and
`views` ([Views](views.md#views)). `tower extensions check <folder>` says where each of your commands and contributions
lands in every renderer the config declares; this table says it for the ones that ship, generated from their
declarations:

<!-- regions: generated by `npm run served:update` from each renderer.json and /schema's cli.regions -->
| Subject | The tower page (`page`) | Tower 3D (`tower3d`) | The Week (`week`) | The phone (`phone`) | The `tower` command (`cli`) |
|---|---|---|---|---|---|
| `card` | `card.row`, the worker's row in the sidebar, its title above its callsign, in its hue, and its hue's wash over the row when its look is wash: title, hue, badges, lines<br>`card.head`, the worker's header, its title as the heading, in its hue and with its hue's wash when its look is wash, only when the hue's extension colours the head, each verb and command its icon alone, its label and hint the tip (its label where it names no icon), and the palette: title, hue, badges, lines, verbs, commands<br>`card.changes`, marks beside changed lines: marks<br>`card.panes`, the worker's tabs (terminal, brief, changes, reviews, shown files): views<br>`card.composer`, at the foot of the worker's Brief, under its latest turn: what writes to the worker: views | `card.desk`, deprecated until 3.0: an alias of card.head; within one layer of the layout, card.head's entry wins each field both set: title, badges, lines, verbs, commands<br>`card.head`, the worker's head at its desk, its title on the plate above its status and leading the panel, the open desk's header its title in its hue when the hue's extension colours the head, each verb and command in its open head its icon alone, its label and hint the tip: title, hue, badges, lines, verbs, commands<br>`card.panes`, the worker's tabs at its desk (terminal, brief, changes, reviews, shown files): views<br>`card.composer`, at the foot of the worker's Brief at its desk: what writes to the worker: views | not drawn | `card.row`, the worker's row in Workers: its title above its callsign, on two lines before …, its title in its hue, then the first of its lines: title, hue, lines<br>`card.head`, deprecated until 3.0: drawn nowhere since the phone hosts the shared subject menu: verbs, commands<br>`card.panes`, the worker's screens, as segments under its header: its Brief, what it showed, its changes, its review thread, and any view on a card an extension adds: views<br>`card.composer`, at the foot of the worker's Brief, under its latest turn: what writes to the worker: views | `card.whoami`, under the worker in `tower whoami`: lines<br>`card.agents`, after the callsign in `tower agents` and `tower whoami`, whole: title |
| `composer` | `composer.tools`, beside Attach in each composer (a worker's chat, Messages, a document's notes, the new-worker form): tools that write into its draft, each a button: views | `composer.tools`, beside Attach in each composer (a worker's chat, Messages, a document's notes, the new-worker form): tools that write into its draft, each a button: views | not drawn | `composer.tools`, beside Attach in each composer (a worker's chat, Messages, a document's notes, the new-worker form): tools that write into its draft, each a button: views | not drawn |
| `conversation` | `conversation.head`, the conversation's heading in the Brief: badges, verbs, commands | `conversation.head`, the conversation's heading in the logbook: badges | not drawn | `conversation.head`, the conversation's heading in the Brief: badges, verbs, commands | not drawn |
| `floor` | `floor.sign`, the floor's sign in the sidebar while the floor is open, and the palette: each command its icon alone, its label and hint the tip: commands<br>`floor.section`, the floor's section in the sidebar, its Tidy and the palette: badges, verbs, asks, tidy | `floor.console`, the floor's Tidy: tidy | not drawn | not drawn | not drawn |
| `shown` | `shown.head`, beside the worker's tabs while the showing is open: badges, verbs<br>`shown.tab`, inside the showing's tab while it is open, before its ⋯: what is pinned of its menu, an extension's command or one of the menu's own lines (out, a file's reveal and edit, worker; a link's tab no out), each its icon alone, its label and hint the tip; the rest tucked in the ⋯, which pins them: commands | `shown.head`, beside the worker's tabs at its desk while the showing is open: badges, verbs<br>`shown.tab`, inside the showing's tab at a desk while it is open, before its ⋯: what is pinned of its menu, each its icon alone; the rest tucked in the ⋯: commands | not drawn | `shown.head`, deprecated until 3.0: drawn nowhere since the phone hosts the shared subject menu: verbs, commands | not drawn |
| `lines` | `lines.acts`, under lines picked in a worker's Changes: what acts on them, a review's note box among them: commands, views | `lines.acts`, under lines picked in a worker's Changes at its desk: what writes a note on them: views | not drawn | `lines.acts`, under lines picked in a worker's Changes: what acts on them, a review's note box among them: commands, views | not drawn |
| `said` | `said.acts`, beside a prompt's or an answer's copy in the Brief: commands | `said.acts`, beside a prompt's or an answer's copy in the Brief at a desk: commands | not drawn | `said.acts`, beside a prompt's or an answer's copy in the Brief: commands | not drawn |
| `section` | `section.acts`, in a menu from a ⋯ level with each section of a markdown document: what acts on that section, as a toolbar: commands, views | not drawn | not drawn | `section.acts`, in a menu from a ⋯ level with each section of a markdown document: what acts on that section, as a toolbar: commands, views | not drawn |
| `subsection` | `subsection.acts`, in a menu from a ⋯ level with each heading below a markdown document's sections: what acts on that sub-section, from its heading to the next at its level or above, as a toolbar: commands, views | not drawn | not drawn | `subsection.acts`, in a menu from a ⋯ level with each heading below a markdown document's sections: what acts on that sub-section, from its heading to the next at its level or above, as a toolbar: commands, views | not drawn |
| `passage` | `passage.acts`, over a markdown document, a text file or a page a worker showed, or a prompt or answer in the worker's Brief, at text picked in it: what acts on the passage, noting it among them, as a toolbar: commands, views | not drawn | not drawn | `passage.acts`, over a markdown document, or a prompt or answer in the worker's Brief, at text picked in it: what acts on the passage, as a toolbar: commands, views | not drawn |
| `item.*` | `item.head`, the item's view, and the palette: badges, verbs, commands | not drawn | not drawn | `item.head`, the item's view: badges, verbs, commands | not drawn |
| `collection` | `floor.trays`, a floor's row of trays in the sidebar, one view for each of its collections: the id names where it sits, its subject is the collection: views | not drawn | not drawn | not drawn | not drawn |
| `shelf` | not drawn | not drawn | not drawn | not drawn | not drawn |
| `limits` | `limits.foot`, under each command's rate limits, opened from the sidebar's head: every view offered, stacked: views | `limits.foot`, at the end of the HUD's rate limits, the default command's: every view offered, each a chip: views | not drawn | not drawn | not drawn |
| `board` | `board.main`, the main pane (a worker, the skyline, a floor's archive, a collection, a shelf entry): views<br>`board.dialog`, over the page, modal: a view to read or act in while the page goes on behind it, opened by display with that view, closed by its close button, Escape or a press outside: views<br>`board.glance`, a block a view asks for to show the top of a subject it is about, a picture with nothing to press: the document or image at the top of its discussion in Messages, a review's glance at its review home: views<br>`board.strip`, a strip at the top of the sidebar, its view mounted for as long as the page is open: what an extension keeps in sight, or plays, whatever the main pane shows: views<br>`board.sections`, the sidebar's sections, between the limits and the floors: every view offered, each under a heading with its tally, folded to it or open, in the layout's order: views<br>`board.nav`, the sidebar's row above the floors: Floors first, then an entry per view on the board the main pane draws that asks for the row, each opening it there, marked while it is open; past its budget or its one line, the rest behind More…: views<br>`board.rail`, the rail, the column beside the sidebar that picks what it and the main pane hold: Floors first, then each view that asks for the rail, drawn in the sidebar while its entry is open and opening its places in the main pane, then every renderer listed, framed over both; the entry open is the one the location names: views<br>`board.sign`, at the end of the sidebar's entries row, and the palette: commands about no one floor, such as a new floor, each its icon alone, its label and hint the tip: commands<br>`board.skyline`, in the skyline's greeting, the welcome on a new tower included: commands about no one floor, each its icon and label: commands<br>`board.notes`, the notes at the top of the sidebar, for asks about no floor: asks | `board.dialog`, a view a command opens over the desk: views | not drawn | `board.main`, the screen a shown file or a shelf entry opens on, in the view the tower picks for its type: a document, an image, a page: views<br>`board.dialog`, a tall sheet over the screen, from its foot: a view to read or act in while the screen stays behind it, opened by display with that view, closed by Back, a swipe down or a press outside: views<br>`board.glance`, a block a view asks for to show the top of a subject it is about, a picture with nothing to press: the document or image at the top of its discussion in Messages, a review's glance at its review home: views | not drawn |
<!-- /regions -->

An extension's own kinds are drawn by none of them (`subjectAt` finds one, for a renderer of your own). A renderer
whose regions hold commands also lists the actions on the subject in focus in its palette, and runs there the
commands that have no `on`. An ask (`board.asks`) is listed with the waits by the tower page and said, notified and
rung there and in Tower 3D; going to it opens its subject, or the view its `opens` names (`AskOpens`).

A command is an action: a place of its own on screen is a view ([Views](views.md#views)). Its module is imported once
per page and stays loaded between presses until the page reloads (`tower extensions restart` doesn't reach a page
already open), so it may keep state in the module. It runs in the renderer's document at the tower's origin: it may
add elements of its own, such as a dialog or an overlay, which the renderer doesn't know of, so it removes them when
done; it leaves the renderer's own elements alone. A pane of your own is a renderer the config declares or the
extension contributes ([Contributing surfaces](#contributing-surfaces)), framed on a floor's shelf as a `renderer`
entry ([Shelf pages](renderers.md#shelf-pages)).

To show a worker's terminal, `mountTermView(host, xterm, io)` from `/lib/terminal.js` runs one; `TermViewIo` there says
what it takes. `sessionIo(tower, id, cwd)` gives what goes through the tower for a worker's (its stream, size, keys, and
the files dropped on it or named in it, read from `cwd()`), `shellIo` the same for a shell (since 2.88), and a
job's has none, its messages being `JobStream`; the face, the keymap and what is said of it are yours:

```js
import { mountTermView, sessionIo, terminalFont } from '/lib/terminal.js'

const view = mountTermView(el, xterm, {
  ...sessionIo(tower, card.id, () => card.cwd),
  font: () => terminalFont(tower.prefs.get()),
  keymap: () => board.keys,
  run: () => false,
  mode: () => {},
  end: () => {},
  error: (err) => toast(err.message),
})
```

`xterm` holds xterm.js's constructors (`Xterm`, since 2.89). The copies the tower serves ([Beside the
library](library.md#beside-the-library)), which the tower page loads, are classic scripts that set globals:
`/xterm.js` sets `Terminal` among others, and each addon one named as its class, holding it (`/addon-fit.js`
`FitAddon`, `/addon-web-links.js` `WebLinksAddon`, `/addon-unicode-graphemes.js` `UnicodeGraphemesAddon`). Pass `{
Terminal, FitAddon: FitAddon.FitAddon, WebLinksAddon: WebLinksAddon.WebLinksAddon, UnicodeGraphemesAddon:
UnicodeGraphemesAddon.UnicodeGraphemesAddon }`. `tower types` gives those globals no types, so read them off `window`
as `any` and call the object an `Xterm`. `io.run` gets the id of each command a key runs, an extension's
`<cap>/<name>` too, and answers whether it did something; when it didn't, the key goes on to the terminal. A command
passes `keymap: () => board.keys` and `run: () => false`, which sends every key to the PTY.

`mountTermView`'s terminal takes focus as it opens, so the keys the viewer presses next reach the PTY. That suits a
pane where the terminal is the point. A terminal shown inside a view of your own, such as a dialog or a viewer with
keys of its own, mounts with `mountTermViewUnfocused` (since 2.186): it takes focus only when the viewer
presses in it, or when you call `view.term()?.focus()` once they ask to type. Otherwise an Escape meant to close your
view interrupts the worker.

## Contributing surfaces

A capability often starts as a config key and moves into an extension once it is worth sharing. Four of the config's
surfaces take the same data from a manifest, so an extension ships them with nothing in the user's config. Each key is
described at `/schema`'s `extension.<key>`:

| Manifest key | The config's twin | Where it shows |
|---|---|---|
| `renderers` | `renderers` | At `/r/<name>/` while the extension is accepted, after the built-ins; the config's `renderers.<name>` sets fields over it. |
| `shelf` | `projects.<p>.shelf` | On every floor where the extension is on, after the config's entries. |
| `items` | the files of `collections/<p>/<c>/` | In the collection on every floor where the extension is on, read in place ([Collections](../extending.md#collections)). |
| `themes` | `renderers.<name>.theme` | Offered to that renderer as `<provides>/<name>` while the extension is accepted ([Write a theme](renderers.md#write-a-theme)). |

Each contributed thing carries `from`, the capability it came from: a renderer in `GET /renderers`, a shelf entry
and an item on the board. Which items an extension contributes is read when it is loaded, so an item added or removed
shows after `tower extensions restart <id>`, as code does; an item's text is read in place, so an edit to it shows at
once. Turning the capability off on a floor
(`projects.<p>.capabilities.<cap>.off`) hides its shelf entries and items there; its renderers are the tower's, on no
floor. `tower config check` checks each contributed shelf entry on each floor, at `extensions.<id>.shelf[<n>]`.

While an extension is off, or refused, its renderer's address answers a page naming the extension, why it doesn't run
and what to do (since 2.86), and so does a shelf entry framing it: the floor's other entries are untouched, and `tower
config check` warns of it. The config's `renderer` naming it leaves `/` saying the same, every other renderer still
open at its own address.

```json
{
  "id": "lobby", "version": "1.0", "title": "Lobby", "requires": { "tower": "2.13" },
  "renderers": { "lobby": { "root": "out" } },
  "shelf": [{ "label": "Lobby", "renderer": "lobby" }]
}
```

## An extension's skills

An extension teaches a worker with skills: each a folder holding a `SKILL.md`, whose description tells the worker when
to reach for it. `skills` names the folder that holds them, and every session on a floor where the extension is on is
given them, whatever its runtime. [`examples/extensions/handoff`](../../examples/extensions/handoff/) is the smallest: an
extension that is only a skill. The bundled [`reviews`](../../extensions/reviews/) is the full one.

```
handoff/
  extension.json          "skills": "skills"
  skills/note/SKILL.md    name, description, then what it teaches
```

- **Names:** a skill is `<capability>:<skill>` on every runtime, here `handoff:note`: what the extension provides, then
  the skill's folder, which its frontmatter's `name` repeats.
- **What triggers it** is the skill's `description`: write the words a user says. Worth a line in the extension's
  `guidance` too, so `tower whoami` names it.
- **How it arrives:** Claude loads it as a plugin's skill and runs it as `/handoff:note`, opencode lists it beside its
  own, and Codex, which loads skills only from folders of its own, is told of its file in its instructions. The folder
  is read as each session starts or resumes, so a change reaches the next one. Claude and opencode read it through links
  the tower keeps under `cache/skills/`, safe to delete.
- **Write it for every runtime.** Only Claude fills in `$ARGUMENTS` and `${CLAUDE_PLUGIN_ROOT}` or runs an inline
  `` !`command` ``: elsewhere the worker reads them as they are written. Say that the arguments come in the prompt (Claude adds them
  after a skill that has no `$ARGUMENTS`), tell the worker which commands to run, and keep what a skill reads in its own
  folder, named by a relative path. A step only some runtimes can do (messaging another worker) says what to do on the
  others. `tower extensions check` warns about each of the three.
- **Starting a worker on one:** `tower/spawn` takes `skill: {"name": "handoff:note", "args": "…"}` in place of `prompt`,
  worded for the runtime. A skill the tower doesn't give workers on that floor is refused, naming those it does.
- **Checked at load.** A folder that is missing or holds no skill, and a skill with no name or description, or whose
  frontmatter isn't YAML, is a warning on the extension, in `tower extensions` and `tower extensions check`. The rest of the
  extension runs, its other skills included.

### An extension's Claude plugin

`runtimes.claude.plugins` names a Claude plugin's folder in the extension, for what only Claude loads: hooks, commands,
agents. It holds `.claude-plugin/plugin.json` and is passed to Claude as `--plugin-dir`, on floors where the extension
is on. [`tabline-remind`](../../examples/extensions/tabline-remind/) ships a hook this way. A folder that is missing or
has no `plugin.json` is a warning on the extension: Claude would skip it and say nothing. Skills in it load on Claude
alone, so put them in `skills`.

## An extension's README

Every extension, bundled or an example, carries a `README.md` that lets a reader decide in a minute whether it does
what they want, with its pictures in its own folder, so a copy of the folder carries both. A pull request that adds or
changes an extension keeps its README to this standard. [`narrate`](../../examples/extensions/narrate/README.md) is the
one to copy.

A README says what is true of this extension and what we would recommend, and no more: 40 to 70 lines is the aim, and a
contract or settings a user must write may run longer. Two parts are required:

1. **`# <Title>`**, then one line: what it does for the user.
2. **`## What it adds`**: one entry per surface it reaches, each with its picture: the tower page by region, the CLI
   (`tower x <id>`, its commands), Tower 3D, and the workers (its guidance in `tower whoami`). A text block stands in
   for a picture of the terminal. Then the surfaces it leaves out, in one line.

The rest come in this order, each only when it says something true and useful for this extension:

3. **`## Add it`**: the config entry. An example: copy the folder outside the checkout and name its path, or run it in
   place when it depends on the tower's own packages. A bundled one: on by default, and how to turn it off when that
   is worth knowing.
4. **`## What it needs from you`**: the settings and config keys it reads, with an example value. Say plainly what
   works out of the box only as a placeholder, and what makes it good.
5. **`## How it works`**: the manifest's pieces it uses and what its server and client do, as much as a reader needs
   to copy or adapt it.
6. **`## Make it yours`**: only real extension points: its settings, a guidance `also` in the config, and for an
   example, copying the folder and changing its own files. Never advise editing the core, the mod or its skills, or
   a bundled extension in place: `tower update` moves those.
7. **`## Pictures`**: one line, how to retake them.

Pictures come from `npm run tool:extension-shots -- <folder>`, never from the real system: it runs the scenes in the
folder's `shots.json` (documented in the script's header) against a throwaway sandbox seeded with made-up content, and
writes `<folder>/shots/<scene>-<light|dark>.png`, cropped to the region that matters, and `<folder>/shots/<name>.txt`
for text blocks. A scene showing a single contribution can name it with `"of": "views.explorer"` or
`"of": "renderers.atrium"`, the key and name in the manifest. Contributions shows the author’s PNG under that
place, using the available scheme when only one exists. Leave `of` out of scenes covering several contributions.
Take light and dark when the look differs, and show them side by side:

```md
| Light | Dark |
| --- | --- |
| ![The memo strip](shots/memos-light.png) | ![The memo strip](shots/memos-dark.png) |
```
