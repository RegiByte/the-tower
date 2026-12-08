# Extensions

An extension is a folder holding `extension.json`, its manifest, and optionally the server module it names, whose
default export is `start(ctx)`. The config adds one by its absolute folder ([config.md](../config.md#extensions)); the
tower reads every manifest before any code runs, refuses what can't load, and starts the rest beside its own pieces,
restarting one when its config entry changes. Code edits wait for `tower extensions restart <id>` (`extension/restart`):
it reads the folder again and restarts the extension with what depends on it, importing its server module and every
module it imports inside the folder afresh (its `node_modules` aside); meanwhile its calls answer `unavailable` and its
state is `restarting`. `tower extensions` and `GET /extensions` say how each stands.

To start from a working one, copy a folder of [`examples/extensions/`](../../examples/extensions/) (`narrate`: Listen on
every markdown or text item and file a worker shows, through the browser's speech or a text-to-speech command its
settings name, which its server runs with `ctx.run` and whose audio it serves with a `serves: "file"` read) and add it to the config by its path. `npm test` loads every example as
`tower extensions check` does, so each works with the tower it ships with.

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

The manifest is strict: a key this tower doesn't know refuses the extension, so declare in `requires.tower` the API
version of the newest key you use. `start` returns a handler for every verb and read the manifest declares, and
nothing else, a `parse` per collection or a `reduce` per stream it declares, a fold per subject kind it folds, a link
per `around` and an answer per `answers` entry, `launch` when it says `spawn.launch`, and `halt`. Its `ctx` holds who it is, its settings (and a floor's, `settingsOf`), whether it is on on a
floor (`on`), timers cleared at halt (`every`), the tower's log (`log`), a `signal` aborted at halt, the `board`, its
calls, its stores, `raise` and `run`. The manifest's keys, the ctx members and the problem codes are part of the contract, held like
the library: removing one is a major.

**Which version a thing arrived in** is the tower's to say. Each manifest key carries it as `x-since` at
`GET /schema`, under `extension`: `2.0` for every key 2.0 shipped with, a 2.x minor for one added since. Each core hook
under `hooks` carries the minor it arrived in, a 1.x one included. `tower extensions check <dir>` warns
of every key newer than the manifest's `requires.tower` (`under-declared`), naming the keys and the version to raise
it to. The declarations [`tower types`](library.md#types-outside-the-checkout) writes say it in the comment of each ctx
member, and of many of the library's names, a view's kit, the subjects and the board's fields, as `@since` or as
"since" in a type's description; `tower api` lists each verb with its
description, its `@since` in it where it has one. Every manifest requires tower 2.0 or later, so a 1.x version this
document names beside a thing is in every tower that loads it; a 2.x one tells you to raise `requires.tower`, or is
one the tower says nowhere else yet.

Server code reaches the tower's helpers by name, never by a path into its checkout, so a folder copied anywhere still
loads: `import { mediaTypeOf } from '/lib/files.js'` imports [the library](library.md#the-library), the same line a client writes
and the same source the tower runs (since 1.151). A module the library doesn't hold fails at import, listing the
modules it has. Only the library crosses over: a relative import into the tower's `src/` works only from inside the
checkout. `import type` lines are erased before the module runs, so they never break
a copy at run time.

Types: inside the tower's checkout, `tsconfig.json` maps `/lib/*.js` to `src/lib/*`, so `npm run typecheck` checks
server code against what it imports. A copy elsewhere types itself with
[`tower types`](library.md#types-outside-the-checkout) and imports its types from the library, not from a checkout's path.
Without that, the editor reports those imports unresolved and the extension still runs.

An extension with npm dependencies of its own declares them in its own `package.json` and installs them in its
folder: its server code and its client's TypeScript, which the tower bundles at serve time, resolve packages from the
folder up, so in place they may find the tower's `node_modules`, and a copy finds only its own (`files` imports Shiki
this way).

`requires` names the capabilities it can't run without, each at the version it is written for, the core's `tower`
among them: it is refused while one is missing, and off on a floor where one is off. `wants` takes the same form
(`"wants": { "drafts": "1.0" }`) and names those it uses when they run: it starts without one (`ctx.deps.drafts` is
then `undefined`), and stays on on a floor where one is off, where it simply finds none of that capability's subjects.

**Verbs and reads.** Each verb's `input` and `reply`, and each read's `query` and `reply`, is a JSON Schema the tower
parses with, as it parses its own: a verb is `POST /<capability>/<verb>`, a read `GET /<capability>/<path>` (its
`<param>`s from the path, its query values strings), and both are listed at `/schema`. Every verb and read declares
its `scope`, `system` or `project`: one without it is refused. A `project`-scoped verb's input
requires `project`, a project-scoped read names it as a `<project>` param or in its query, and either is refused on a
floor where the capability is off. A handler that throws, or answers off its reply schema, fails that call as
`internal` and lists a problem on the extension; to refuse, it answers an error, `{t: 'error', code, message}`. A
verb or read can be `deprecated` (`since`, `use`, `why`): its HTTP answers carry `Deprecation` and a `Link` to `use`.
`tower x` lists the running extensions, each with its brief; `tower x <capability>` one extension's guidance, its
words and its raw calls; and `tower x <capability> <word> [flags]` calls one (below, **Words**). While the capability
isn't running, the name goes to the tower as a verb, which says why it can't answer. A read is a `GET` too,
such as `curl http://127.0.0.1:4317/<capability>/<path>` (the tower's address is the config's `port`, which `tower
whoami` names).

**Words** type an extension's verbs and reads like commands, on the same terms for bundled extensions and
yours. Every verb is a word by its name, with nothing to declare; a read is a word when its `cli` names one, and any
read is reached by its path too (`tower x policies runs/app --policy nightly`). `facts/<fact>` is a writable fact's
door, typed `--value …`, which is required: `--value ""` reaches the door as an empty string, which clears a fact that reads a blank as cleared. `null` stays at the API; a door that takes JSON types it `--value null`, and a scalar one has no typed form. What `tower x <cap> <name>` reaches is, in order: a word, a door or verb by its name, then the
read whose path matches.

- **Flags come from the input schema**, one per top-level field: `--re 3`, `--re=3`. A read's are its path's params and
  its query's fields. A string is taken as typed, even one that starts with `--`. A number or boolean is converted, or
  refused naming the field and the type it wants. A boolean is a bare `--tell` (or `--tell=false`). An array repeats its
  flag, `--at a --at b`. An object or an array of objects takes JSON as its flag's value: that is where JSON stays. `--`
  ends the flags.
- **The caller is filled for every extension.** The command sends the worker's session as the caller, and a
  project-scoped word's `project` is the caller's floor unless `--project` names one. Run outside a session, it says
  `--project` is needed.
- **`cli`** on a verb or read says the rest, each key optional:

  | Key | What it does |
  | --- | --- |
  | `stdin` | The string field that receives stdin verbatim, when no flag gave it and stdin is a pipe or a file (a heredoc, `\|`, `<`). A terminal, `/dev/null` or a socket gives no text, so a program that spawns the command and writes to its stdin (Node's `spawn` or `execFile`, whose stdin is a socket) passes the text as the flag, a file or a pipe instead. What the text means is the verb's: it may well read JSON. Without it the word takes nothing on stdin. |
  | `positional` | The fields taken without a flag, in order. Only the last may be an array, which takes all that is left. |
  | `print` | A reply field to print, a string or lines. Without it the reply prints as JSON. |
  | `usage` | Its line in `tower x <cap>`, starting with its word. Made from its fields when left out. |
  | `word` | What it is typed as: a read's word, or a better name for a verb, which stays reachable by its own. |

  ```json
  "verbs": {
    "note": { "input": { … }, "reply": { … }, "scope": "project",
              "cli": { "stdin": "body", "print": "said", "usage": "note [--re <n>] [--at <where> …]" } },
    "hire": { "input": { … }, "reply": { … }, "scope": "system",
              "cli": { "word": "review", "positional": ["of"] } }
  },
  "reads": { "said/<project>": { "reply": { … }, "scope": "project",
             "cli": { "word": "thread", "positional": ["checkout"], "print": "text" } } }
  ```

  So a worker types `tower x reviews note --re 3 <<'EOF'` … `EOF`. A word's shape is its verb's: a word that needs a
  friendlier input than a renderer's is a verb of its own over the same function, never a mode on one verb. No
  extension code runs in the command, so work on files belongs in the verb.
- **Checked at load.** A `cli` naming a missing or mistyped field, a read's `cli` with no `word`, a `usage` that doesn't
  start with its word, or a word that another word or name of the extension answers to refuses the extension with the
  problem `cli`, at its key. A word's name and shape are names of its `contract.json` (`words.note`, `words.note.--re`,
  `words.note.stdin.body`, `words.note.positional.0.to`, `words.note.print.said`), so a replacement must offer them.
- **The words are data:** `GET /extensions` carries each extension's `words` (off the board, since a client reads them
  only when it types one), so any client can type them.
- **Errors say what to do next.** A missing input names it with an example (`note needs its body on stdin: tower x
  reviews note --re 3 <<'EOF' … EOF`), a wrong value the type it wants, an unknown word or flag the nearest there is
  and where to look. `tower x <cap> <word> --help` lists a word's flags.

Teach your words in your `guidance`, which is what workers read: use the flags, not JSON. An extension that declares a
`cli` and has no guidance gets the warning `cli`, at `guidance`: nobody learns a word that nothing names. For Claude
sessions, a skill in [a plugin of its own](#an-extensions-claude-plugin) can carry the triggers.

**A read that serves a file** declares `"serves": "file"` and no `reply`: its handler answers `{ file }`, an
absolute path, and the tower serves that file as it serves a file a worker showed, through the same path: by its media
type, under the same sandbox headers, an html page with the frame keys appended, so a page served this way runs at an
origin of its own and reaches nothing of the tower's. Which paths it serves is the handler's responsibility: resolve
what the request names, follow its links, and refuse anything outside the scope it means to serve. A read path's last
segment may be a rest param, `raw/<id>/<file...>`, which takes every segment left (one at least) joined by `/`, so a
page loads what lies beside it by relative URL; `/schema` lists the read as `/<capability>/raw/{id}/{file...}`, `kind`
`file`. A subject's `text` names the read's path, and the view that draws it reads the file there.

**Calls.** `ctx.call('tower/spawn', input)` and `ctx.read('tower/conversations/<id>', params, query)` take qualified
names, the core's under `tower/`, and reach the core, the extension itself, and what it `requires` or `wants`;
anything else is refused until declared. `ctx.deps.<capability>` holds the same calls as functions, one per verb and
`read[<path>]` per read, `undefined` while a wanted one doesn't run. Each answers the reply, or an error as a value;
a core read that serves a file (`tower/shelf/…`, `tower/collection/…`, `tower/shown/…`) answers its text as written,
and refuses a file that isn't text (an image, a video) as `invalid`: its bytes are the read's over HTTP.
A handler's second argument is its `ctx` with the `caller` (`{t, id?, via, within}`: the user, a worker, the tower, or
the extension itself from its `start` and timers), and the calls it makes carry that caller one step deeper, its verb
added to `within`; past 8 deep a call is refused. `ctx.cards()` is every card the system holds, the ones the board
leaves out included, as the core builds them.

**Stores** are declared in the manifest and named by the capability. `collections` join the floors the
extension is on, each named `<cap>` or `<cap>.<name>`, or with `"scope": "system"` (since 2.13) are one tower-wide
collection under `_tower/`, which `ctx.collections` reaches with the project `_tower`; one marked `owned` declares five `doors` (`list`, `read`,
`create`, `edit`, `delete`, each a verb or read of its own manifest, not deprecated, or a read of the core's such as
`tower/board`, or `{ "none": "<why the domain has no such act>" }`), and the generic writes (`collection/*`, `tower
keep`) are refused there, naming its create door. `streams` live at `streams/{system|projects/<p>}/<cap>.<name>/`,
each with a `scope` and its fact codes (one letter each, with a schema); only the extension appends to them. `facts`
are session facts logged as `tower.x.<cap>.<name>`, appended to any session whose log the tower holds: a running
worker's, or one that exited or that an earlier host ran. `ctx.streams.append`, `ctx.facts.append` and `ctx.collections`
write them, each checked by its schema; `ctx.streams.read` reads a stream over a window; `ctx.own` reads what the
tower folds of them: a stream's `reduce` state, a collection's items with their `parse`, and a session's facts over
its lineage, all read-only. A `reduce`'s `step` gets the state frozen and returns a new one; a step that throws stops
the fold before that fact, and an item whose `parse` throws is held with `parsed` undefined until it changes, each
said in the tower's log.

**Writable facts** put a value on a card with no server code. A fact that declares `writable` has a door,
`POST /<cap>/facts/<name> { session?, value }`, which logs the value as the fact on the session through the host, as
`ctx.facts.append` does. `value` holds to the fact's schema, or is `null`; `writable` names who may write it: `user`,
a caller with no `tower-session`, which names the `session`; `self`, a worker writing its own, which leaves `session`
out or names its own. Both are claims, as every caller is. The door refuses a write on a floor where the capability is
off; its errors are `invalid` (the body or the value off its schema, a user naming no session), `refused` (a caller
`writable` doesn't name, a worker naming another session, any other caller: an extension logs its own facts with
`ctx.facts.append`), `not_found` (no capability, no such writable fact, no session) and `unavailable` (the capability
starting or down). It answers `{ session, value }`. No `around` link wraps a door: `around` names verbs and hooks, and
a door is neither. A worker writes through it with `tower x <cap> facts/<name> --value '…'`. A verb's name holds
no `/`, so no verb takes a door's name; a read whose path matches `facts/<name>` of a writable fact is a `conflict`
warning, reached by `GET` and never by `tower x`.

**Guidance** tells the workers when to use an extension and how. A manifest's `guidance` holds `brief`,
one line of at most 200 characters, and optionally `full`, markdown of at most 4000: when to use its doors, verbs and
reads, when not to, and how, with the exact commands. `tower whoami` lists the brief of each running extension on the
worker's floor, one line each, and `tower x <capability>` prints the full text before its doors, verbs and reads, so a
worker carries one line until it asks for more. The user's config replaces either and adds to the full text
(`extensions.<id>.guidance`, [config](../config.md)); `ExtensionView.guidance` is the result, on the board and at
`GET /extensions`. A config edit changes it without a restart; workers pick it up the next time they read it.

`folds.card.project` is the fold that shows it, written in the manifest: `{ "lines": { "from": "fact:<name>", "pick":
"last" } }` puts one line on the card, the newest value of that fact over the worker's lineage, and none when that is
blank (`""` or only whitespace), `null` or never written. It is one rule: a card's (where the lineage is), the fact a string, the kind holding no
`x` or `adds` beside it and `start` returning no fold for it; anything that computes is a fold of the server's. The
line lands wherever a renderer draws a card's `lines`: the page's sidebar row and worker header, Tower 3D's desk panel,
`tower whoami`. [`examples/extensions/tabline`](../../examples/extensions/tabline/) is one: a fact, its projection and a
command that asks for the line.

```json
"facts": { "line": { "schema": { "type": "string", "maxLength": 80 }, "writable": ["user", "self"] } },
"folds": { "card": { "project": { "lines": { "from": "fact:line", "pick": "last" } } } }
```

**Fact kinds.** A stream's fact code may declare a `kind` the core folds, its facts then holding to the
kind's schema as well as their own. The one kind is `tower/rate-limits`, a reading of the account's rate limits
(`{ limits: [{kind, percentUsed, resetsAt?}], extraUsage?, runtime?, command? }`, Claude's when it names no `runtime`), in a
system stream: the core folds every started extension's readings beside the sessions' turns' into the board's
`limits`, the weekly budget and `/stats`. The bundled quota probe (`extensions/quota`) is one: its
`u` facts are readings naming their `command`, read by its `tick` slot for each command whose entry of `board.limits`
has a `turnLimits`, the newest reading a turn of it took, older than its `every`. `ctx.runtime('claude')` says how the config starts a session by its default command
(`argv`, `env`), `ctx.commands('claude')` lists every command the config names (`name?`, `argv`, `env`, in `argv`'s
order), both refuse a runtime the tower doesn't know, and `ctx.run(argv, { …, env })` runs a command with
`env` set over the scrubbed one, so a reader runs Claude as the sessions do.

**Limits per command.** Limits belong to an account, and an account is reached through an `argv` command.
A reading's `command` names the one whose account it read; one with no `command`, like every reading written before
readings named one, is the default command's, as the config says when it is read. A turn's reading is its session's command's, by
the session's header. `board.limits` holds one entry per command in `argv`'s order, always, the default command's
first: `command` (absent in single-command mode), `rateLimits`, `rateLimitsAt`, `rateLimitsFrom`, `turnLimits` and
`extraUsage`. The weekly budget and `/stats`' `budget`, `weekly` and `outside` are the default command's too.
`/lib/board.js` finds an entry, `limitsOf(board, command)` and `defaultLimits(board)`, and
the limit words in `/lib/cards.js` take one. A reading naming a command `argv` no longer holds
is no entry's. Set `command` from `ctx.commands`, and a reader of several accounts runs one at a time.

**Reviewers.** The reviews extension hires a reviewer with `reviews/hire {project, of, by?, tell?}`: a spawn
in a fork of the author's checkout whose `x.reviews.of` is logged before it starts, and whose launch contributor puts
it in the author's crew and out of the hiring limits (`tower.reports-to`, `tower.exempt`). A card reads it at
`x.reviews.of` (`reviewerOf` in `/x/reviews/reviews.js`), its `crew` and its `exempt`.
`floor.git` says every dir of the floor is a git repo, so a checkout of it can be forked.

**Folds and contributions** put an extension on the board. A subject is anything the board shows that
extensions add to and commands run on, keyed `card:<id>`, `floor:<project>`, `board`, `conversation:<id>`,
`item.<collection>:<project>/<id>`, `shown:<card>/<at>` (a thing a worker showed, `at` the epoch ms of
its `card.shown` entry), `collection:<project>/<collection>` and `shelf:<project>/<n>` (the `n`th of the floor's
`shelf`), or `<cap>.<kind>:<instance>/<key>` for an extension's own kinds, which it declares in `subjects` (`"thread":
{ "in": "floor", "list": "threads" }`: the keyed entries of `floor.x.<cap>.threads`), keyed by the subject the entry
was found in (`reviews.thread:floor:<project>/<key>`), since an entry's own key needn't be unique across floors.
Every subject but the board belongs to another, `parentOf(subject)` in `/lib/board.js`: a floor to the board, a card, a
collection and a shelf entry to their floor, a conversation and a showing to their card, an item to its collection, an
own kind's entry to the subject it was found in; `subjectAt(board, key)` finds any of them on the board now. `folds`
declares, per subject kind, the `x` schema of its own part and the `adds` it contributes (`actions`, `badges`, `tidy`
on a floor, `lines` and `marks` on a card, `asks`), both optional: a fold that only contributes declares `adds` alone, with no
part of its own, and is the common case. `start` returns a fold for each but a card's the manifest projects ([writable facts](#extensions)), `(subject, ctx) => part`, pure and synchronous
over frozen inputs, `ctx` holding `now`, the floor's `settings`, the core's `board`, `callsignOf(session)` (the callsign of the worker any session the tower has known ran as, archived ones too, `undefined` for an id no log holds), `cards()` (every card the system holds, the ones the board leaves out included, as the core built them, frozen: when a worker gone from the board went home, since 2.75) and `own`, its stores as `ctx.own`
reads them (on a card, its facts over the worker's lineage). After the core's board is built, each running extension
folds in dependency order (card, conversations, showings, items, collections, shelf entries, floor, its own kinds,
board), on floors where it is on, seeing
only the parts of what it `requires` or `wants`. Its part lands at `subject.x.<cap>` (a card, a floor, the board, or
an item of a collection it declares), checked by its schema; its actions (`{verb: '<cap>/<verb>', call}`, the verb
qualified, or `{command, args?}`, the command bare: its own, `"command": "speak"`), badges (`{label, tone?, hint?, href?, icon?}`, `icon` a glyph drawn before the label in its ink, named as a command's `words.icon` is: `badgeGlyphOf(badge)` in `/lib/layout.js`), tidy entries, lines and marks at `board.adds[<subject key>]`, each tagged
with its `cap`; a mark (`marksOf(board, card)` in `/lib/layout.js`) is `{repo, path, line, to?, label, tone?,
hint?, display?}` on lines the card's worker changed, `repo` named as its Changes name it (the main checkout's folder),
and the Changes draw it on those lines, saying its `hint` (the reviews extension marks the lines each note of the
worker's thread is about, `n3`, "noted in n3"); `display`, a subject key a click on the mark would show, is drawn by no
renderer yet; an action may carry `words` of its own (`{label, hint?, destructive?}`), over its verb's or
command's, so one command offered on several things says which; its asks (`{key, subject, title, hint?, since, until?,
sound: 'wait' | 'offer', actions, opens?}`, `hint` more about it in words drawn on hover, `subject` a core subject's key: a card, a conversation, a showing, a floor, a collection,
a shelf entry, an item or the board; `opens`, where going to it leads, see below) in `board.asks`,
keyed `<cap>:<key>`, which every renderer orders and rings beside the waits. A fold that throws or returns what its
manifest doesn't declare costs its part on that subject, and its dependents' there, as a `threw` or `shape` problem;
an extension whose folds take over 50 ms of one board is `slow`. Calling `ctx.board()` inside a fold throws: the fold
has its `ctx.board`.

`client` names a folder served at `/x/<cap>/`, with CORS; a `<name>.ts` there is served bundled as `<name>.js`, with
its own modules and packages, and what it imports from the tower's `src/` loaded from the URL the tower serves it at,
so it shares one instance with the page. An import of the library (`/lib/…`), of `/tower.js` or of an extension's client
(`/x/…`) stays that URL, in a checkout or out of it, so a client outside the tower's folder imports them the same way. `/tower.js` run on a page that already has `window.tower` leaves it as it is. Each
of `commands` is one of its modules' exports, with `words`, which may name its `icon`: one of the core's
icons by name (`ICON` in `/lib/view.js`, `"play"`), or an SVG of its client folder by its path there (`"speaker.svg"`),
which renderers draw as a mask in the ink of the control, so one glyph serves both palettes; a path to no file there
refuses the extension. A view's `words` may name an `icon` the same way (API 2.49), drawn where a region of arity
`toolbar` offers the view as a button (`viewGlyphOf(view)` in `/lib/layout.js`; `glyphHtml(glyph)` draws either). A region drawing commands as glyphs alone (the tower page's `shown.tab`, inside an open shown
tab) takes the label and hint as the tip, and draws the label of one without an icon; `glyphOf(board, action)` in
`/lib/layout.js` answers `{t: 'core', name}` or `{t: 'svg', href}`. Its `on` offers it on every subject of those kinds with
no fold needed (`"on": ["item.drafts"]`, or `"item.*"` for every collection's items, or `"lines"`, lines picked in a
worker's Changes), whether the extension folds or not; one with no `on` is the palette's alone. Its `accepts` narrows that to the subjects whose
`value.type` it lists: media types, `"text/markdown"`, or a top-level type's every subtype, `"image/*"`; a subject
with no type is offered none of them. A renderer draws a subject's actions and badges with the library: name the
subject (`cardSubject(card)`, `floorSubject(floor)`, `shownSubject(card, shown)`, `itemSubject(project, collection,
item)` and `boardSubject(board)`, in `/lib/board.js`), then, from `/lib/layout.js`, `addedActions(board, subject)`
(what extensions offer on it, drawn after the `actions` a card, a floor or a conversation carries itself), `badgesOf`
and `actionWords` for a label. To press one, `isCommand(action) ? runCommandWith(board, action, subject, kit) :
runVerb(action)` (`runVerb` in `/lib/board.js`): a verb is called with its call, a command's module imported from
`/x/<cap>/` and its export called with `{ tower, board, target, args, kit }`: `kit` is what the
renderer running it lends, `display`, `toast`, `notice`, `confirm`, `run` and `bus` (`CommandKit` in `/lib/view.js`),
so "Add to grid" is `kit.display(target, { view: 'grid/grid' })`. A renderer that lends nothing passes `NO_KIT`
(`/lib/layout.js`), whose every member fails, naming itself. `notice(text, action?)` is a toast that
stays while what it tells goes on, standing above the toasts that leave until the command closes it: it answers
`{ say(text), close() }`, and its action's button runs the action and leaves the notice for the command to close
(narrate's memo with Hear, on a page that can't play sound yet; a control a notice can't hold, such as narrate's speed
menu, is an element of the command's own). `bus` is the page's viewer subjects ([the bus](views.md#views)): a command on a
section reads its document's other sections with `bus.under(target.value.of, 'section')`, and marks what it acts on.
A renderer whose regions hold no `commands` draws none: `heldActions(region.holds, actions)` leaves them out, as
Tower 3D's desk does.
A command's `keys` are its default chords: see [Views](views.md#views), keys.

`target` is the subject, `{ kind, key, project?, value }`. The value is the card itself on a card (`id` its session), the floor on a floor, the board on
the board, `{ ...shown, card, project }` on a showing, `{ ...item, project, collection }` on an item, `{ ...collection,
project }` on a collection, `{ ...entry, n, project }` on a shelf entry, `{ ...conversation, card, project }` on a
conversation, and the entry on an own kind. A subject whose content is text or a file says where it is: an item and a
shown file carry `text`, the path `tower.text` reads it at (`collection/<project>/<collection>/<id>`,
`shown/<session><target>`), and `type`, its media type by its file's extension (`text/markdown`, `image/png`,
`application/octet-stream` when the tower doesn't know it). An address a worker showed, a url or a link, carries itself
as its `body` and the type `text/uri-list`. `textOf(tower, target)` in `/lib/board.js` reads a subject's
text: its `body` when a renderer hands the text itself, else what `text` reads; it throws on a subject that bears
neither, so a command that reads text declares `accepts`.

Not every renderer draws every subject or every contribution. Each declares where it draws in its `renderer.json`
([Your own renderer](renderers.md#your-own-renderer)): its regions, each for one subject kind, holding some of `verbs` (actions
that call a verb), `commands` (actions that run a client command), `badges`, `lines`, `marks`, `tidy`, `asks` and `views`
(the tower page's main pane hosts them, [Views](views.md#views)).
`tower extensions check <folder>` says where each of your commands and contributions lands in every renderer the
config declares; this table says it for the ones that ship, generated from their declarations:

<!-- regions: generated by `npm run served:update` from each renderer.json and /schema's cli.regions -->
| Subject | The tower page (`page`) | Tower 3D (`tower3d`) | The Week (`week`) | The `tower` command (`cli`) |
|---|---|---|---|---|
| `card` | `card.row`, the worker's row in the sidebar: badges, lines<br>`card.head`, the worker's header, and the palette: badges, lines, verbs, commands<br>`card.panes`, the worker's tabs (terminal, brief, changes, reviews, shown files): views<br>`card.composer`, at the foot of the worker's Brief, under its latest turn: what writes to the worker: views | `card.desk`, the worker's panel at its desk: badges, lines, verbs | not drawn | `card.whoami`, under the worker in `tower whoami`: lines |
| `conversation` | `conversation.head`, the conversation's heading in the Brief: badges, verbs, commands | `conversation.head`, the conversation's heading in the logbook: badges | not drawn | not drawn |
| `floor` | `floor.sign`, the floor's sign in the sidebar while the floor is open, and the palette: each command its icon alone, its label and hint the tip: commands<br>`floor.section`, the floor's section in the sidebar, its Tidy and the palette: badges, verbs, asks, tidy | `floor.console`, the floor's Tidy: tidy | not drawn | not drawn |
| `shown` | `shown.head`, beside the worker's tabs while the showing is open: badges, verbs<br>`shown.tab`, inside the showing's tab while it is open, before its ⋯: what is pinned of its menu, an extension's command or one of the menu's own lines (out, a file's reveal and edit, worker; a link's tab no out), each its icon alone, its label and hint the tip; the rest tucked in the ⋯, which pins them: commands | not drawn | not drawn | not drawn |
| `lines` | `lines.acts`, under lines picked in a worker's Changes: what acts on them, a review's note box among them: commands, views | `lines.acts`, under lines picked in a worker's Changes at its desk: what writes a note on them: views | not drawn | not drawn |
| `said` | `said.acts`, beside a prompt's or an answer's copy in the Brief: commands | not drawn | not drawn | not drawn |
| `section` | `section.acts`, in a menu from a ⋯ level with each section of a markdown document: what acts on that section, as a toolbar: commands, views | not drawn | not drawn | not drawn |
| `subsection` | `subsection.acts`, in a menu from a ⋯ level with each heading below a markdown document's sections: what acts on that sub-section, from its heading to the next at its level or above, as a toolbar: commands, views | not drawn | not drawn | not drawn |
| `passage` | `passage.acts`, over a markdown document, a text file or a page a worker showed, at text picked in it: what acts on the passage, asking its worker about it among them, as a toolbar: commands, views | not drawn | not drawn | not drawn |
| `item.*` | `item.head`, the item's view, the drafts editor for a draft, and the palette: badges, verbs, commands | not drawn | not drawn | not drawn |
| `collection` | `floor.trays`, a floor's row of trays in the sidebar, one view for each of its collections: the id names where it sits, its subject is the collection: views | not drawn | not drawn | not drawn |
| `shelf` | not drawn | not drawn | not drawn | not drawn |
| `board` | `board.main`, the main pane (a worker, the skyline, a floor's archive, a collection, a shelf entry): views<br>`board.dialog`, over the page, modal: a view to read or act in while the page goes on behind it, opened by display with that view, closed by its close button, Escape or a press outside: views<br>`board.strip`, a strip at the top of the sidebar, its view mounted for as long as the page is open: what an extension keeps in sight, or plays, whatever the main pane shows: views<br>`board.sections`, the sidebar's sections, between the limits and the floors: every view offered, each under a heading with its tally, folded to it or open, in the layout's order: views<br>`board.nav`, the sidebar's row above the floors: Floors first, then an entry per view on the board the main pane draws that asks for the row, each opening it there, marked while it is open; past its budget or its one line, the rest behind More…: views<br>`board.sign`, at the end of the sidebar's entries row, and the palette: commands about no one floor, such as a new floor, each its icon alone, its label and hint the tip: commands<br>`board.skyline`, in the skyline's greeting, the welcome on a new tower included: commands about no one floor, each its icon and label: commands<br>`board.notes`, the notes at the top of the sidebar, for asks about no floor: asks | not drawn | not drawn | not drawn |
<!-- /regions -->

An extension's own kinds are drawn by none of them (`subjectAt` finds one, for a renderer of your own). A renderer
whose regions hold commands also lists the actions on the subject in focus in its palette, and runs there the
commands that have no `on`.

An ask (`board.asks`) is listed with the waits by the tower page, under its floor or, for the board's, at the top,
and said, notified and rung there and in Tower 3D. The Week draws no contributions. A renderer of your own draws
whatever it reads.

**Where an ask leads.** Going to an ask opens its subject: a worker, else its floor. An ask answered in a
view of its own says so with `opens: {view, subject?}`, a view by its id and the core subject's key to open it on,
the board with none, any extension's view or the core's. Next-waiting and a click on its notification go there, and a
viewer already on that view and subject is at the ask, so next-waiting moves past it. The page's ask row still opens
the ask's subject. The policies extension's offers name
`{view: 'policies/policies', subject: 'floor:<id>'}`. A renderer of your own follows it or doesn't.

A command is an action: a place of its own on screen is a view ([Views](views.md#views)). Its module is imported once
per page and stays loaded between presses until the page reloads (`tower extensions restart` doesn't reach a page
already open), so it may keep state in the module. It runs in the renderer's document at the tower's origin: it may
add elements of its own, such as a dialog or an overlay, which the renderer doesn't know of, so it removes them when
done; it leaves the renderer's own elements alone. A pane of your own is a renderer the config declares (its folder
may sit in the extension's), framed on a floor's shelf as a `renderer` entry ([Shelf pages](renderers.md#shelf-pages)): an
extension can't declare a renderer or a shelf entry, so the user adds both to the config.

To show a worker's terminal, `mountTermView(host, xterm, io)` from `/lib/terminal.js` runs one on a
`terminal/<id>` stream. In the tower page, xterm.js is loaded as globals: pass `{ Terminal, FitAddon:
FitAddon.FitAddon, WebLinksAddon: WebLinksAddon.WebLinksAddon, UnicodeGraphemesAddon:
UnicodeGraphemesAddon.UnicodeGraphemesAddon }`. Elsewhere, load `/xterm.js`, `/addon-fit.js`, `/addon-web-links.js`,
`/addon-unicode-graphemes.js` and `/xterm.css` first, or a copy of your own; without `WebLinksAddon`, only hyperlinks
a program marks (OSC 8) are links, not the addresses it writes. Without `UnicodeGraphemesAddon`, xterm.js gives most
emoji one cell where Claude Code gives them two, and an emoji-heavy screen draws misaligned: stray characters after an
emoji until the next full redraw. The view turns on xterm.js's `allowProposedApi`, which the addon needs. A link opens in a new tab, if it is http(s). Given
`io.files`, the file paths written in the terminal are links too, read from its `cwd()` and opened with its `edit`
(the tower page calls the `edit` verb, which opens the user's editor at the path's `:line`). `io`
(`TermViewIo` in `/lib/terminal.js`) is what the view needs of your renderer: `watch(on)` streams the PTY's messages and answers a function that stops,
`resize(size)` and `send(data)` reach the PTY, `wheelReports` says whether its program reads the wheel as wheel reports
(Claude's fullscreen does), `scrollback`, `font()` and `scheme()` give its look, `mode(m)` hears how it holds the PTY
(owning its size, watching, or exited), `end(msg)` its exit or stream error, and `error(err)` a failure of the view's own; `upload` and
`files` are optional. Its `keymap`
and `run` are a renderer's keymap: `run` gets the id of each command the key runs, an extension's `<cap>/<name>` too
(API 1.159), and answers whether it did something; when it didn't, the key goes on to the terminal. A command that
is not the renderer passes `keymap: () => board.keys` and `run: () => false`, which sends every key to the PTY.

## Contributing surfaces

A capability often starts as a config key and moves into an extension once it is worth sharing. Four of the config's
surfaces take the same data from a manifest, so an extension ships them with nothing in the user's config (since 2.13):

| Manifest key | The config's twin | Where it shows |
|---|---|---|
| `renderers: { <name>: { root, entry?, settings? } }` | `renderers` | At `/r/<name>/` while the extension is accepted, after the built-ins. The name is `<provides>` or `<provides>.<name>`; a built-in's name refuses the extension. `root` is inside the extension. The config's `renderers.<name>` sets fields over it. |
| `shelf: [{ label, renderer \| item \| url \| link }]` | `projects.<p>.shelf` | On every floor where the extension is on, after the config's entries. A page is a renderer of its own or an item it contributes, so no entry names a path. |
| `items: { <collection>: "<folder>" }` | the files of `collections/<p>/<c>/` | In the collection on every floor where the extension is on, read in place ([Collections](../extending.md#collections)). |
| `themes: { <renderer>: { <name>: { title, file } } }` | `renderers.<name>.theme` | Offered to that renderer as `<provides>/<name>` while the extension is accepted, loaded only while the config's `theme` names it, before the config's `themes` ([Write a theme](renderers.md#write-a-theme)). Since 2.30; offered by name since 2.34. |

Each contributed thing carries `from`, the capability it came from: a renderer in `GET /renderers`, a shelf entry
and an item on the board. The extension's folder is read when the tower resolves its extensions, so an edit there
shows after `tower extensions restart <id>`, as code does. Turning the capability off on a floor
(`projects.<p>.capabilities.<cap>.off`) hides its shelf entries and items there; its renderers are the tower's, on no
floor. `tower config check` checks each contributed shelf entry on each floor, at `extensions.<id>.shelf[<n>]`.

```json
{
  "id": "lobby", "version": "1.0", "title": "Lobby", "requires": { "tower": "2.13" },
  "renderers": { "lobby": { "root": "out" } },
  "shelf": [{ "label": "Lobby", "renderer": "lobby" }]
}
```

## An extension's Claude plugin

An extension teaches a Claude session with a plugin of its own: skills whose descriptions tell the worker when to reach
for them, with no word for it to remember. `guidance` is the neutral text every runtime's worker reads; a plugin is
Claude's, so it sits under `runtimes`, keyed by runtime as the config's `runtimes` is. [`examples/extensions/handoff`](../../examples/extensions/handoff/) is the
smallest: an extension that is only a skill.

```
handoff/
  extension.json                     "runtimes": { "claude": { "plugins": "plugin" } }
  plugin/
    .claude-plugin/plugin.json       { "name": "handoff", "version": "1.0.0" }
    skills/note/SKILL.md             name, description, then what it teaches
```

- **The folder** is relative to the extension's and holds `.claude-plugin/plugin.json`. One folder per runtime: a plugin
  holds any number of skills.
- **Names:** a skill is `<plugin>:<skill>`, here `handoff:note`, the plugin's name from its `plugin.json`.
- **What triggers it** is the skill's `description`: write the words a user says. Worth a line in the extension's
  `guidance` too, so `tower whoami` names it.
- **When it arrives:** Claude reads its plugins as a session starts, so a change reaches the next session started,
  never a running one. It loads on floors where the extension is on, passed to Claude as `--plugin-dir` beside the
  tower's own.
- **Checked at load.** Claude skips a plugin folder it can't read and says nothing, so a folder that is missing or has
  no `.claude-plugin/plugin.json` is a warning on the extension, in `tower extensions` and `tower extensions check`. The
  rest of the extension runs. A manifest still saying `plugins.claude`, the 1.x spelling, is refused, naming
  `runtimes.claude.plugins`.

## An extension's README

Every extension, bundled or an example, carries a `README.md` that lets a reader decide in a minute whether it does
what they want, and its pictures in its own folder, so a copy of the folder carries both. A pull request that adds or
changes an extension keeps its README to this standard. [`narrate`](../../examples/extensions/narrate/README.md) is the
one to copy.

A README says what is true of this extension and what we would recommend, and no more: 40 to 70 lines is the aim, and a
contract or settings a user must write may run longer. Two parts are required:

1. **`# <Title>`**, then one line: what it does for the user.
2. **`## What it adds`**: one entry per surface it reaches, each with its picture: the tower page by region (the
   sidebar's strip, a card, a worker's tabs, a document's section menu, the palette, the main pane), the CLI (`tower x
   <id>`, its commands), Tower 3D, and the workers (its guidance in `tower whoami`). A text block stands in for a
   picture of the terminal. Then the surfaces it leaves out, in one line.

The rest come in this order, each only when it says something true and useful for this extension; a heading with
nothing to say is left out:

3. **`## Add it`**: the config entry. An example: copy the folder outside the checkout and name its path, or run it
   in place when it depends on the tower's own packages (files). A bundled one: on by default, and how to turn it
   off when that is worth knowing.
4. **`## What it needs from you`**: the settings and config keys it reads, with an example value. Say plainly what
   works out of the box only as a placeholder, and what makes it good (narrate: the browser's speech is the
   placeholder, a voice command is what makes it sound good).
5. **`## How it works`**: the manifest's pieces it uses and what its server and client do, as much as a reader needs
   to copy or adapt it, not a tour of every file.
6. **`## Make it yours`**: only real extension points: its settings, a guidance `also` in the config, and for an
   example, copying the folder and changing its own files. Never advise editing the core, the mod or its skills, or
   a bundled extension in place: `tower update` moves those.
7. **`## Pictures`**: one line, how to retake them.

Pictures come from `npm run tool:extension-shots -- <folder>`, never from the real system: it runs the scenes in
the folder's `shots.json` against a throwaway sandbox seeded with made-up content, and writes
`<folder>/shots/<scene>-<light|dark>.png`, cropped to the region that matters, and `<folder>/shots/<name>.txt` for
text blocks. The script's header documents `shots.json`; narrate's is a short one to start from. Take light and dark
when the look differs, and show them side by side:

```md
| Light | Dark |
| --- | --- |
| ![The memo strip](shots/memos-light.png) | ![The memo strip](shots/memos-dark.png) |
```
