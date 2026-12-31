# The config

`~/.tower/config.json` is the user's intent (`TOWER_CONFIG` points elsewhere). The directory that holds it is the
system root: session logs, collections, sockets and the cache live next to it. The tower reads the file again whenever
it changes, so an edit needs no restart, but for `port`.

**The config holds no credentials.** Workers read it all the time, and every client reads it through `GET /config` and
the board, extension settings included. An integration that needs a key keeps it in the script or command its settings
name, the way narrate's sample voice reads `ELEVENLABS_API_KEY` from its own environment.

The file has two writers: the user, by hand, and the tower, through its config verbs (`GET /config` reads it as the file
holds it). `config/add` adds a key it doesn't hold yet, such as a floor; `config/append` pushes a value onto an array;
`config/set` and `config/remove` replace or remove a value, given `was`, the value the caller read at that key, and are
refused as `changed` when a hand edit has changed it since. An edit at one key never conflicts with a change at
another. Each is refused when it would bring a problem `tower config check` names, a warning included, that the config
didn't have before; problems already there don't hold an edit back. A write rewrites the whole file as JSON indented by
two spaces, beside the file's real path when it is a link. An editor holding unsaved changes to the file overwrites a
write the tower made when it saves: the tower can't see that, so save or reload the file before editing it through the
tower.

On the command line, `tower config get [key]` reads from the running tower (`GET /config`), and `tower config add <key> [json]`, `append <key> [json]`, `set <key> [json] --was <json>`, and `remove <key> --was <json>` call the verbs above (`--was` takes the JSON `get` printed; `add`, `append` and `set` read the JSON value from stdin when omitted; keys are dotted by default, with `--key-json '["a","b.c"]'` for segments holding a dot, such as `renderers.page.layout` region ids).

`tower config check` reads the config the way the tower does and prints each problem at its key path
(`projects.my-app.shelf[0]`), exiting 1 on any the tower can't take. A key the tower doesn't know, at any depth, is a warning: the tower ignores it, and
it is often a misspelled one. A key 2.0 moved under `runtimes` (`argv`, `plugins`, a project's `plugins` and `command`)
is no warning but a failure, and the running tower refuses the config with it too, naming where it moved
([migrating to 2.0](migrating-to-2.md)). `tower doctor` runs the same check among its others.

```json
{
  "runtimes": { "claude": { "argv": ["claude"] } },
  "env": {},
  "user": { "name": "Your Name" },
  "collections": {
    "reviews": { "label": "Reviews", "description": "One review thread per checkout, written through tower x reviews note." },
    "policies": { "label": "Policies", "description": "Standing work the tower starts on a schedule: one markdown file each, a # Title, a json header, then the prompt." }
  },
  "projects": {
    "my-app": {
      "name": "my-app",
      "hub": "/abs/path/to/my-app",
      "repos": ["/abs/path/to/my-app-api"],
      "color": "#c792ea",
      "shelf": [
        { "label": "Notes", "md": "notes/*.md" },
        { "label": "Dashboard", "html": "shelf/dashboard/index.html" }
      ]
    }
  }
}
```

A project can prefer a named command when `runtimes.claude.argv` names more than one:

```json
{
  "runtimes": { "claude": { "argv": { "claude": ["claude"], "mom": ["claude-mom"] } } },
  "projects": {
    "momentus": { "name": "momentus", "hub": "/abs/path/to/momentus", "repos": [], "runtimes": { "claude": { "command": "mom" } } }
  }
}
```

A spawn or resume naming a command `argv` doesn't have fails, listing the names it does; this is also what a running
session sees if its command is later dropped from `argv` and it is resumed. Each command must be its own executable on
PATH, never a shell alias: see `RuntimeConfig.argv`'s doc comment in `src/shared/model.ts` for the wrapper-bin pattern
a second account typically uses. `tower doctor` checks each command's binary, its version and its sign-in, in the
config's `env`. A session resumed from before `command` existed on its header also resumes under `argv`'s first, not
its floor's preferred one.

## Top level

| Key | Takes | Unset |
|---|---|---|
| `runtimes` | What serves each runtime's own harness, by runtime: `claude`, `opencode` and `codex`; a runtime the tower doesn't know is a fail. See [Runtimes](#runtimes). | required, with `claude.argv` |
| `env` | Variables added to every session's environment. They are scrubbed with the parent session's: a parent session's markers (`CLAUDECODE`, `CLAUDE_CODE_SESSION*`, `TOWER_SESSION_ID`, …) set here are dropped. | none |
| `projects` | The floors, by id (letters, digits, `_`, `-`; never `_tower`, the tower-wide collections' folder): see [Projects](#projects). | required |
| `collections` | The collections every project has, by id: see [Collections](#collections). | none |
| `user.name` | The name the user's review notes are signed with: text with no `·`, no line break and no space at either end. | `user` |
| `editor` | How the tower opens things in the user's editor, three argv templates: `window` opens `{dir}` in a new window, `open` opens `{path}` (a file or folder), `goto` opens `{path}` at `{line}`. Set all three or none. | VS Code's `code` |
| `callsigns` | The names workers are called by, the same on every floor: each an upper case letter, then upper case letters and digits, none twice. A list replaces the tower's names; `{"names": [...], "mode": "add"}` adds yours to them, a name already among them taken once (`mode` is `"replace"` when left out). Read when a worker starts: a change names new workers only. | the tower's list |
| `renderers` | Renderers served at `/r/<name>/`, by name: `root`, the absolute directory of its built files; `entry`, its page in it (`index.html` unless set); `settings`, its own configuration, passed through unread; `theme`, the id (`<provides>/<name>`) of a theme an accepted extension offers it, which its pages load after their own (unset: the renderer's own look; `tower config check` names an id nothing offers); `themes`, the absolute paths of stylesheets its pages load after that theme, each outweighing the renderer's rules whatever its selectors weigh (see [docs/extending/renderers.md](extending/renderers.md#write-a-theme)); `layout`, the default arrangement of its regions, by region id (`order`, `hidden`, `open`, `options`; and for what extensions contribute, `pinned` and `unpinned` ids, an `overflow` form among the region's `overflows`, the budgets `lines`, `badges`, `actions` and `views`, and `onScreen`; for a region of arity `all`, `folded`), over its own `renderer.json`'s and under the viewer's, each view's `options` checked against its manifest's and the rest against the regions that read them (see [docs/extending/regions.md](extending/regions.md#when-a-region-is-full)). A new name adds a renderer; `page`, `week`, `doc` or the name of a renderer an extension contributes overrides its fields, so `settings` alone sets an extension's renderer's (an entry with no `root` over nothing serves nothing, and `tower config check` warns of it). | the built-ins and the extensions' |
| `renderer` | The renderer `/` opens, by name. | `page` |
| `worktrees` | How the tower cuts worktrees: see [Worktrees](#worktrees). A project's own win per key. | |
| `context.budget` | Whole percent of the context window a worker is meant to use (0–100). Messages colours the part past it red on the avatar ring and worker card. Set it in Settings → Alerts or override it per floor with `projects.<id>.context.budget`. | unset, neutral ring |
| `hiring` | How far `tower hire` goes: see [Hiring](#hiring). A project's own win per key. | |
| `brief.pairs` | Deprecated, to be removed at 3.0: a brief shows each conversation whole. How many of a conversation's last turns a worker's brief shows, each a prompt with Claude's latest answer to it; the brief's "earlier turns" reads the rest. A project's own wins. | every turn |
| `port` | The loopback port the tower serves on, `http://127.0.0.1:<port>`: the user's page and the API. A whole number from 1 to 65535. The tower reads it when it starts: after a change, `tower down tower`, then `tower up tower`. | 4317 |
| `hosts` | Names the tower answers to beside `127.0.0.1` and `localhost`, such as `["mini.localhost"]`: the page opens at `http://<name>:<port>`, or at the bare name behind a proxy on port 80 or 443. Browsers send every `*.localhost` name to the machine itself, so those need nothing else; another name needs its own DNS record or `/etc/hosts` line. Lower case host names, no port or scheme. A POST must carry the Origin of the name it was sent to. Read on every request: an edit holds at once. | none |
| `messaging.cooldownSeconds` | Whole seconds between mail notices to a worker. Zero disables the delay. User mail bypasses it. A worker can override it for its assignment with `tower m cooldown 10m`. | 60 |
| `retention.days` | How long after its worker ended a session's log stays plain before Tidy offers to archive it (gzip it in place), and after its month closed a stream's month file (an extension's system stream, such as the quota probe's reads, or a floor's policy runs and approvals). | never |
| `retention.screenDays` | How long after its worker ended an archived session's screen recording is kept whole before Tidy offers to trim it to its last frame. Its facts, its Brief and that last screen stay; replaying an earlier moment (`tower screen <id> <seconds>`) does not, and a trim can't be undone. Needs `retention.days`: only an archive has a screen recording apart from its facts. | never |
| `retention.finishedDays` | How many whole days after a worker you started (not a hire, which reports to its hirer) went home (exited, or was sent or let go) an answer of it you haven't seen stays under Finished, on every device and in the Inbox, which forgets what such a worker showed after the same days. A worker on duty in a standing `done` wait shows as finished however long ago it answered. Since 2.194. | 3 |
| `keys` | Chords that replace the keymap's defaults, by command id: see [Keys](#keys). | the defaults |
| `extensions` | The extensions the tower runs beside the bundled ones, and the bundled ones' overrides, by id: see [Extensions](#extensions). | the bundled ones |
| `openWith` | The view a file opens in, by its exact media type, ahead of the one the tower picks: `{"text/markdown": "mdp/preview"}`. Every region of every renderer tries it first, where the region offers that view and it accepts the type; a pick that can't apply there (its extension off, the view at no scale the region draws) is passed over, and the tower picks as it would with none. "Open with" in a document's menu, on the page, the phone and Tower 3D, writes it: each view's line writes that view, and "As the tower picks" removes the key. A worker sets one with `tower config set --key-json '["openWith","text/markdown"]' '"mdp/preview"' --was <the view read>` (`config add` for a first one); the board carries it as `openWith`. Since 2.%NEXT:tower%. | none |

### A renderer's layout

`renderers.<name>.layout` arranges a renderer's regions, by region id. Beside `order`, `hidden`, `open` and `options`,
a region that holds what extensions contribute takes:

| Key | What |
|---|---|
| `pinned` | Action ids (`<cap>/<command>`, or a verb's `<cap>/<verb>`) or an extension's capability for its lines (view ids in `board.nav`), drawn first in this order and kept in place while there is room. Pins merge over the layers: the viewer's first, then these, then the renderer's own. |
| `unpinned` | Ids the renderer's own layout pins that this layer drops. The viewer's `unpinned`, set from the page, drops a pin made here. |
| `overflow` | The form the region is drawn in when full, one of the forms its `renderer.json` lists in `overflows`: `menu`, `count`, `wrap` or `scroll`. |
| `lines`, `badges`, `actions` | How many of each a `menu` region draws in place at most, or a `count` region exactly; pins and the region's own controls don't count. `0` under `menu` is pins only. |
| `views` | In a region that opens its views elsewhere (`board.nav`): how many entries a `menu` region draws in place, after its pins, at most (the tower page keeps fewer when its row is too narrow); the rest behind More…. `pinned` there names views by id. |
| `folded` | In a region of arity `all` (`board.sections`): the views drawn folded to their heading and tally, by view id. The highest layer's list is taken whole, so a viewer who folds or opens a section on their screen replaces the config's. Another region refuses it; an id no view has is a warning. |
| `onScreen` | `false`: the region's buttons are in the menu only: its pinned actions and lines drawn and no others, in any form, its badges kept, since they are information; the subject's menu and the palette still reach every one. Only a region its `renderer.json` gives a `label` takes it; one labelled and holding nothing draws the renderer's own buttons, and takes `onScreen` alone. |

```json
"renderers": { "page": { "layout": { "card.head": { "pinned": ["reviews/hire"], "overflow": "wrap" } } } }
```

`tower config check` fails a form a region doesn't offer, a budget for something it doesn't hold, a pin where nothing
pins and an id both pinned and unpinned in one region; it warns about a budget a `wrap` or `scroll` region doesn't
read, a pin of nothing an extension that would start offers, an unpin of what the renderer's own layout doesn't pin,
and a region neither the renderer nor an extension that would start declares. A region with a failing key is drawn by
its default, and `GET /renderers` serves the same problems as `layoutProblems`. An edit of a layout reaches open pages
without a reload: the board's `renderersAt` moves with any change to what `GET /renderers` answers from (since
2.188), and the tower page, doc and Tower 3D read it again then.

The page draws a worker's tabs (`card.panes`) in `scroll` with the tabs a pane chord opens first (Terminal, Brief,
Changes, Reviews), where they stay put, and every other tab after them in the strip that scrolls: its `order` arranges
each of the two apart, so a view ordered before Brief draws after Reviews. In `wrap` and `menu` the views follow `order`,
unsplit; `menu` draws those that fit and lists the rest behind "+n ▾", never the pane chords' tabs or the open one.
In every form the worker's showings come after its views, in the order they were shown.

## Projects

Each project is a floor. Its sessions start in the hub; the repos are the other directories they work in.

| Key | Takes | Unset |
|---|---|---|
| `name` | The name the floor is shown by. | required |
| `hub` | The absolute directory sessions start in. | required |
| `repos` | Absolute directories the sessions also work in, granted as file access only (Claude's `permissions.additionalDirectories`): their `CLAUDE.md` and `.claude/` stay out. | required, `[]` for none |
| `color` | A CSS color renderers mark the floor's things with. | the tower's |
| `shelf` | Pages kept beside the floor's sessions: see [Shelf](#shelf). | none |
| `collections` | Collections only this floor has, beside every floor's. An id declared in both is an error. | none |
| `runtimes` | This floor's part of each runtime, by runtime: see [Runtimes](#runtimes). | none |
| `worktrees`, `hiring`, `brief`, `context.budget` | As at the top level, for this floor. | the top level's |
| `extensions` | Each extension's `settings` on this floor, by id, shallow-merged over the system's and parsed by its manifest's settings schema. Settings for an id that provides nothing running here are a warning. | none |
| `capabilities` | Capabilities turned off on this floor, by name: `{ "github": { "off": true } }`. Whichever extension provides one, it is off here, and so is every extension that requires it. `tower`, the core, is never off. | all on |

## Runtimes

`runtimes` holds what serves one runtime's own harness, keyed by the runtime, at the top level and in each project.
The tower runs `claude`, whose entry is required, and `opencode` (v2, tested on 2.2.5 to 2.6.7) and `codex` (the Codex
CLI, tested on 0.174.0 to 0.180.0), whose entries turn them on: a spawn of a runtime the config leaves out is refused. `env` stays at the top level, since it reaches every session.

| Key | Takes | Unset |
|---|---|---|
| `runtimes.claude.argv` | The command every Claude session starts with, before the arguments the tower adds: `["claude"]`. Several named commands are also allowed: `{"claude": ["claude"], "mom": ["claude-mom"]}`. A project's `command` picks one by name; naming more than one adds a picker to the New Worker form. | required |
| `runtimes.claude.plugins` | Absolute plugin directories every Claude session loads, each passed to Claude as `--plugin-dir`. | none |
| `projects.<id>.runtimes.claude.plugins` | Absolute plugin directories this floor's Claude sessions load, beside every session's. | none |
| `runtimes.opencode.argv` | The command every opencode session starts with: `["opencode"]`, or several named ones as for Claude. The tower adds `--standalone`, so each session runs its own server, and gives it its config through `OPENCODE_CONFIG_CONTENT` (the tower plugin and skills, the model), the worker's callsign as `TOWER_CALLSIGN` for the plugin's TUI part to show above the composer, and a fresh `XDG_STATE_HOME`; the user's own opencode config, credentials and sessions are left as they are. | opencode not started |
| `runtimes.opencode.plugins` | Absolute directories of opencode v2 plugins (each holding its `index.js`) every opencode session loads, named in its config's `plugins`. | none |
| `runtimes.codex.argv` | The command every Codex session starts with: `["codex"]`, or several named ones as for Claude. The tower adds `--no-daemon`, so each session runs its own backend, and gives everything else as `-c` overrides: its hooks and their trust, the session's folder trusted, the question tool on, and the tower's brief and skills as `developer_instructions`, which replaces any of the user's own. Nothing is written under the user's `CODEX_HOME`: their auth, config, MCP servers and `codex resume` list stay theirs, and list the worker's conversation. Codex's sandbox and approvals are the user's config's: a command that writes outside its folder or reaches the network, `tower` among them, needs an approval, which since Codex 0.180.0 its automatic review gives or refuses by default with no dialog, and `["codex", "-c", "approvals_reviewer=\"user\""]` brings it to the user as the tower's ask; `-c` overrides placed here, such as `["codex", "-c", "sandbox_workspace_write.network_access=true"]`, apply to every session. Codex's sandbox stops `tower` at the tower's loopback port, so each `tower` command needs an approval. To let workers run it without asking and without opening the network, add `prefix_rule(pattern=["tower"], decision="allow")` to `~/.codex/rules/default.rules` yourself: a command made of `tower …` alone then runs outside the sandbox, and a compound one (`cd x && tower …`) still needs one. So does one Codex can't read as plain words: text given as a heredoc, from a file (`< note.md`) or by `$(…)`, and a quoted argument with an escape in it (an escaped backtick, or `'\''`). Text in one pair of single quotes passes, backticks and line breaks included: `tower x reviews note --body '…'`, with ’ for an apostrophe. Codex takes rules only from files, so the tower can't pass one per session. | Codex not started |
| `runtimes.codex.appServer` | `true` runs each Codex session behind its own app-server, so the tower's notice of waiting messages reaches it: the session starts as `tower codex`, which starts `codex app-server` on a unix socket under the system's `cache/codex/` with every `-c` and `--enable` the tower composes, runs Codex's TUI connected to it (`--remote`, or `resume --remote`), and stops the server when the TUI ends. A notice is a turn started on the session's thread with the notice as a tool's output, never typed and never a prompt. Off, a session runs `--no-daemon` and takes no notice. A running worker moves on its next resume, either way: a session started off resumes behind an app-server once this is on. | off |
| `projects.<id>.runtimes.claude.command` | The `argv` command this floor's workers start with unless told otherwise, by name: a fail if `argv` names more than one and none of them is this, a warning (ignored) if `argv` names only one (or is a single command's array). | `argv`'s first |

## Extensions

An extension is a folder holding `extension.json`, its manifest, and optionally the server module the manifest names,
which the tower starts beside its own pieces. Bundled ones live in the checkout's `extensions/<id>/` and are on unless
turned off, except one that ships off, which `tower extensions` lists as off until turned on; the config adds others by id. `tower extensions` lists each with its state and problems, `tower doctor`
says what keeps one from starting, and `GET /schema` serves the manifest's JSON Schema as `extension`. An edit here is
taken without a restart: an extension the edit leaves unchanged keeps running, and one whose entry changed reads its
folder again and restarts with what depends on it. A code edit is not an edit here, whatever else the config changes:
`tower extensions restart <id>` takes it, restarting the extension with what depends on it, and until then `tower
extensions` and the Extensions panel note that its folder changed on disk, the panel with a Reload that does the same; a page already open keeps its client modules until it reloads.

| Key | Takes | Unset |
|---|---|---|
| `path` | The absolute folder holding a new extension's `extension.json`, whose `id` must be the key. Read only for an id no bundled extension has. | required for a new id |
| `off` | `true` turns it off everywhere: what requires its capability doesn't start. `false` turns on a bundled extension that ships off. | `false`, or `true` for a bundled extension that ships off |
| `settings` | Its settings, parsed by its manifest's `settings` schema, defaults filled in; an extension without one takes none. The settings its schema marks with `x-settings` are also set from the settings dialog, which writes the system's value here; a floor's own is changed here alone. | its schema's defaults |
| `guidance` | What it tells the workers, over its manifest's `guidance`: `brief` (one line, at most 200 characters, listed by `tower whoami`) and `full` (at most 4000, printed by `tower x <capability>`) replace the manifest's; `also` is added after the full text as "The user adds: …". Without a brief of its own or the manifest's, it is refused. | the manifest's |

```json
"extensions": {
  "roles": { "path": "/abs/path/to/tower-roles", "settings": { "default": "builder" } }
}
```

A worker reads guidance when it runs `tower whoami` or `tower x <capability>`, so an edit reaches a worker that already
read it only when it reads it again: the brief at its next `whoami`, the full text at its next `tower x`.

```json
"extensions": {
  "narrate": { "path": "/abs/path/to/narrate", "guidance": { "also": "Never speak between 22:00 and 8:00." } }
}
```

### The quota probe

The bundled extension `quota` reads each `runtimes.claude.argv` command's rate limits from Claude (`/usage`'s data, the `get_usage`
control request: no prompt, $0) while no turn of that command has reported them within `every`, so the board's limits
and the weekly budget stay current while nobody works. Each command is an account with its own schedule and backoff,
and reads run one at a time. Each read is appended to its stream, naming its command when `argv` names them, `streams/system/probe.quota/YYYY-MM.jsonl` beside the config, the folder it kept from before
it was an extension.

| Setting | Takes | Unset |
|---|---|---|
| `every` | How long after its last read it reads again, a whole number and `s`, `m` or `h`, at least a minute. After 3 failures in a row it waits 10 min, doubling to 1 h; an account with no rate limits to read (an API key) waits 6 h. | `10m` |

```json
"extensions": { "quota": { "settings": { "every": "30m" } } }
```

`"extensions": { "quota": { "off": true } }` turns it off: the limits then refresh only during sessions' turns. How it
stands (its last read, why it failed, when it reads next) is the board's `x.quota`, the default command's with every
command's in `commands`, drawn under the limits in both renderers by the extension's view `quota/probe` (Tower 3D draws the default command's), in `tower x quota probes` and in `tower doctor` (its check, `quota/reading`); its latest reads are at
`GET /quota/reads`. A press of "Check now" in either renderer, `tower x quota read-now` or
`POST /quota/read-now` reads at once, each command at most once a minute: `{ "command": "work" }` reads one, and left
out it reads every command in turn. The old spelling, `"probes": { "quota": { "off": true } }`, is refused since
2.0: the tower says so on the board, and `tower config check` names the line to write instead.

### Autotidy

The bundled extension `autotidy` tidies what a worker leaves as it goes home (sent home, gone home by itself with `tower home`, or let go; a
worker that exited by itself or crashed has not, nor a stranded worker waiting to be resumed), without a press of Tidy.
Two cases count though nobody sent the worker home. One that exited by itself or crashed counts when it started before
today and left nothing running or waiting: its card leaves the board as it ends, and how it ended isn't read. And a
worker the tower ends just after starting it, because its hire or its policy run couldn't be recorded, counts: its
fresh worktree, holding nothing, is removed, and resuming it then starts with a recut. It does nothing until a setting turns a kind on, and
keeps nothing of its own: a worker's going home is read from the board, from its card or from its card leaving the
board as it goes. It acts only as a worker goes: on what the floor's Tidy lists of theirs in the two minutes after,
while the tower's reads of processes and git catch up with their going. Tidy's own conditions hold, and a worktree
goes only once its work has landed: one whose branch is pushed but not merged (an open pull request) stays, though Tidy
lists it. Anything else, such as a branch not merged yet or a process a worker still on duty in the same checkout may
use, stays for you to Tidy by hand.

| Setting | Takes | Unset |
|---|---|---|
| `reap` | End the processes the worker left, unless someone on duty works in its checkout, main's included: a process names no checkout, and may serve a worker sharing it (a dev server). A server the worker started for you ends too, though you may still have it open: leave `reap` off where workers start servers you keep using. | `false` |
| `worktrees` | Remove its worktree, if nobody is in it, it is clean and its branch is absorbed into its base or origin's default (landed, not only pushed). | `false` |
| `branches` | Delete the kept branches the tower cut under its checkout, if absorbed. | `false` |
| `extensions` | Apply the extensions' Tidy entries that name its checkout, unless someone on duty works in it: the reviews extension's landed thread, filed. | `false` |

```json
"extensions": { "autotidy": { "settings": { "reap": true, "worktrees": true, "branches": true, "extensions": true } } }
```

### Floors

The bundled extension `floors` adds floors from the tower and changes a floor's repos. New floor, at the end of the
entries row in the tower page's sidebar (and in the palette), opens a form for a folder already on the machine, a git
repository cloned from its URL, or a new project (a folder, `git init` and a first commit holding a README, so
worktrees can be cut from it). A clone runs as a job, so restarting the tower doesn't stop it, and a note in the
sidebar follows it until its floor is added; nothing can type into it, so a repository that asks for a password fails,
saying so: set up an SSH key or a credential helper. The hub is where
the floor's sessions start by default; an existing folder also takes repos, the other folders its sessions work in,
each picked with the same folder browser. Each adds `projects.<id>` through `config/add`. A floor's Repos view shows
its hub and repos: removing one leaves the folder as it is. Workers reach the same through `tower x floors
add|clone|start|add-repo|remove-repo`.

| Setting | Takes | Unset |
|---|---|---|
| `root` | The absolute folder the form starts browsing in, and puts clones and new projects under (`<root>/<id>`, which the form lets you change). | the home folder |

```json
"extensions": { "floors": { "settings": { "root": "/abs/path/to/code" } } }
```

### Registries

The bundled extension `registries` ships off: `"extensions": { "registries": { "off": false } }` turns it on. A source
is a git repo you trust, whose `extension.json` at its root or one folder deep is an entry; its version tags (`v1.2.0`
or `1.2` for the whole repo, `<id>/v1.2.0` for one entry, pre-releases never) are what it offers, or a branch you name,
each commit unreleased. `tower x registries add <url>` checks the URL and writes the source; the extension lists each
source on the hourly tick once `check` has passed since its last check, records where its tags point, notes a release
whose tag moved, and fetches what is new as a job. Git runs with no user or system config, no hooks or templates, no
prompt, and only https, ssh and file transports. A source git may not be handed (a hand-written URL with credentials, say) is listed with why and never checked; `remove` takes it as listed. Its bare repos and review copies are in `cache/x/registries/`, safe to
delete. `tower x registries review` hires a reviewer on an entry, restricted on its runtime to reading that entry and
giving its verdict; only that reviewer or the user gives the verdict. `tower x registries install` puts a reviewed entry
in place as a new, read-only folder under `installations/` and writes its `extensions.<id>.path`; `adopt` does the
same for an id the config already names by a folder of its own (a copy of an example), rewriting only its path so its
settings stay; `update`, `repair`,
`rollback` and `uninstall` change it, each refused when the config changed since it was read. An entry with
dependencies needs a `package-lock.json` resolving every package from the npm registry with an integrity hash, and is
prepared with `npm ci --ignore-scripts --omit=dev` as a job. `sweep` removes the installed folders and review copies
nothing uses.

| Setting | Takes | Unset |
|---|---|---|
| `sources` | The sources, each `{ "t": "git", "url": "<https, ssh, user@host:path or file:/// URL>", "follow": "tags" }`, or `"follow": { "branch": "main" }`. `add` and `remove` write it. | none |
| `check` | How long after a source's last check it is checked again: `30m`, `24h`; `null` checks only when asked. | `24h` |
| `reviewer` | The reviewer's `runtime`, `model` (opencode's as `provider/model`) and `effort`. `opencode` and `codex` are an opt-in: your own rules there can loosen the reviewer's restriction (opencode's permissions; on Codex, the reviewer reaches the tower only through a rule in `~/.codex/rules` such as `prefix_rule(pattern=["tower", "x", "registries"], decision="allow")`, and any broader allow, `tower` or `node`, runs outside its sandbox too). Each verdict records the runtime that gave it. | the runtime's defaults, on `claude` |
| `reviewFloor` | The floor a review is hired on when the caller isn't a worker on one and names none. | none: name `--project` |
| `remoteImages` | Whether an entry's README, shown before any review, loads its images from the web, which tells their host it was looked at; `false` shows each as a link to it. Its own images always load, from the source's git objects. | `true` |
| `credentialHelper` | The one git credential helper used, for private https sources: a helper's name (`osxkeychain`) or the absolute path of a script, with no arguments and no `!` command, so the helper keeps the credential, never the config. | none |

```json
"extensions": { "registries": { "off": false, "settings": { "sources": [{ "t": "git", "url": "https://github.com/acme/tower-extensions", "follow": "tags" }] } } }
```

A floor's own settings win per key (`projects.<id>.extensions.autotidy.settings`), and
`"capabilities": { "autotidy": { "off": true } }` turns it off on one floor. The workers going home now are the
floor's `x.autotidy.going` on the board.

## Shelf

A project's shelf is a list of pages the user reads beside the floor's sessions, in the tower's sidebar and on Tower
3D's shelves. Each entry has a `label` and exactly one of:

| Key | Shows | Example |
|---|---|---|
| `html` | A page the project builds, a path relative to the hub. Its files beside or below it are served with it; nothing above it is. Framed, it loads them as scripts, stylesheets and images, but can't `fetch` them or import them as modules: a page that does is a `renderer`. | `"shelf/radar/index.html"` |
| `md` | A set of markdown files, a glob relative to the hub, in name order (`"order": "desc"` reverses it). Images beside them are served. | `"notes/*.md"` |
| `url` | A web page framed in place, such as a local server's UI. | `"http://127.0.0.1:5173"` |
| `link` | A page opened in a new tab, for pages that refuse to be framed. | `"https://claude.ai/artifact/…"` |
| `renderer` | A declared renderer framed as a page, by name; its `settings` go with it. | `"tower3d"` |
| `item` | A file kept in one of the project's collections, `"<collection>/<id>"`, the id its file name. A markdown item is read like an `md` entry; any other is framed alone. | `"games/20261008T130025Z-life-garden.html"` |

A page a worker made goes on the shelf as an `item`: kept with `tower keep`, it lives in no checkout. A page of
several files belongs in a repo as an `html` entry, in the hub's main checkout, not a worktree the tower will tidy
away. The shelf is not a collection, though an `item` entry shows one of a collection's files.

An extension may add entries of its own (its manifest's `shelf`, see [docs/extending/extensions.md](extending/extensions.md#contributing-surfaces)): they follow
the config's on every floor where the extension is on, and `projects.<p>.capabilities.<cap>.off` hides them there.

## Collections

A collection is a kind of file a floor keeps in the system root, `collections/<project>/<collection>/<item>`, declared
by id with a `label` (the name it is shown by) and an optional `description` (what it is for, in a sentence or two,
shown to the user and the workers wherever it is listed). `"palette": true` lists its items in the palette (⌘K) by
title, as drafts' are. `order`, a number, sorts its tray among the floor's in the sidebar: the lowest first, those with
none after; drafts, reviews and policies are 1, 2 and 3, and your layout of `floor.trays` outweighs it. Workers add items with `tower keep <collection>` and see their counts and latest items with `tower kept`, and every item of one with `tower kept <collection>`, and delete items with `tower unkeep <tag>...` only when the user said to, for those items. The bundled
extensions declare three. `reviews`, one review thread per checkout, written only through `tower x reviews note`, is
declared by the bundled reviews extension, owned, on every floor where its capability is on: a `reviews` entry here
overrides its `label` and `description`, and a floor with `capabilities.reviews.off` keeps the collection only where a config entry declares it, as a plain one. `tower init` writes no entry, so a first config has the collection only where the capability is on.
`policies`, standing work started at its slots (`tower x policies list` lists them, the handbook's "Policies and runs" says
what a policy holds), is declared by the bundled policies extension, on every floor where its capability is on: a
`policies` entry here overrides its `label` and `description`, and a floor with `capabilities.policies.off`, where nothing
runs on a schedule, keeps the collection only where a config entry declares it, as a plain one. `drafts`, prompts
waiting to start a worker or be sent to one, is declared by the bundled drafts extension, on every floor where its
capability is on: a `drafts` entry here overrides its `label`, `description`, `palette` and `order`, and a floor with
`capabilities.drafts.off` keeps the collection only where a config entry declares it, as a plain one. A floor keeping `games` shows each item as an arcade cabinet in
Tower 3D. An extension may also declare a tower-wide collection, kept for every floor alike under
`collections/_tower/<collection>/` (which is why `_tower` is never a floor's id): a config entry of the same id, for
every floor or for one, is refused.

## Worktrees

| Key | Takes | Unset |
|---|---|---|
| `worktrees.branchPrefix` | What every branch the tower cuts starts with. | `tower/` |
| `worktrees.links` | A path inside each worktree → its source, relative to that repo's main checkout or absolute: symlinked in every cut. The path must be ignored by git. | none |
| `worktrees.cutByDefault` | Whether a new worker starts in a worktree of its own unless told where; off, it starts in the hub's main checkout. | `true` |

## Hiring

A guard against a chain of hires running away by accident: the tower refuses a hire past them (`tower hire`, or any
`spawn` with `hire`), and never a review (`tower x reviews review`).

| Key | Takes | Unset |
|---|---|---|
| `hiring.depth` | How many hires deep a hired worker may stand; a worker started any other way stands at 0. | 2 |
| `hiring.live` | How many of one worker's hires may run at once. | 3 |

## Keys

The keys every renderer answers are commands with default chords, kept in `src/shared/keymap.ts` and listed on the
`?` sheet. `keys` replaces a command's chords by its id: a chord, a list of chords, or `null` to unbind it. Commands
it doesn't name keep their defaults. Renderers follow a change as soon as it is saved.

```json
"keys": {
  "next-waiting": ["Alt+J", "Alt+K"],
  "sidebar": "Ctrl+B",
  "help": null
}
```

A chord is any of the modifiers `Alt` (⌥), `Ctrl` (⌃), `Meta` (⌘) and `Shift`, each once, joined by `+`, then one key:

- a letter or digit, `J` or `1`: the key itself, whatever ⌥ makes it type on a Mac;
- a `KeyboardEvent.code`: `ArrowUp`, `Escape`, `Enter`, `Tab`, `Space`, `Backspace`, `Delete`, `Home`, `End`,
  `PageUp`, `PageDown`, `Slash`, `Comma`, `Period`, `F1`…`F12`, and the other punctuation keys by name;
- any other single character, `?`: matched by the character typed, Shift ignored. It can't take `Alt`, which changes
  the character on a Mac: name the key, `Alt+Slash`.

Modifiers match exactly: `Alt+J` doesn't fire on ⌥⇧J. Where a chord fires is its command's scope:

| Scope | Fires |
|---|---|
| global | anywhere, but a chord without `Alt`, `Ctrl` or `Meta` only outside a terminal or a text field, where it would type |
| terminal | with focus in a terminal |
| field | in a text field: the open draft, a note box, the new session dialog |

| Command | Scope | Default |
|---|---|---|
| `prev-worker`, `next-worker` | global | `Alt+ArrowUp`, `Alt+ArrowDown` |
| `next-waiting` | global | `Alt+J`, `N` |
| `home` (back to the skyline) | global | `Escape` |
| `sidebar` | global | `Meta+B` |
| `palette` (the command palette) | global | `Meta+K` |
| `note-passage` (open the first view on the passage picked in a document) | global | `Alt+Meta+M` |
| `scheme` (light or dark: the other scheme than the one drawn, as the sidebar's button does) | global | none |
| `settings` (the settings dialog, the palette's Settings…) | global | none |
| `theme` (the settings dialog at Appearance, the palette's Theme…) | global | none |
| `help` (the `?` sheet) | global | `?` |
| `spawn` (the new-worker form on the floor in focus, or on the text of the kept item, document or answer in focus) | global | none |
| `send-home` (send the selected worker home with every worker under it that runs, or let it go when it is stranded, asked first) | global | `Alt+W` |
| `spawn-pick` (the floors, picked by typing a name, then the new-worker form on the one picked) | global | none |
| `pane-terminal`, `pane-brief`, `pane-changes` | global | `Ctrl+Shift+1` … `Ctrl+Shift+3` |
| `reviews/thread` (the reviews extension's tab) | global | `Ctrl+Shift+4` |
| `shell-here` (a shell in the selected worker's directory; from any shell, hides the dock and goes back) | global | `Meta+J`, `Ctrl+Backquote` |
| `leave-terminal` | terminal | `Alt+Escape` |
| `newline`, `delete-word`, `delete-to-start`, `delete-to-end`, `line-start`, `line-end`, `word-left`, `word-right` | terminal | `Shift+Enter`, `Ctrl+Backspace`, `Meta+Backspace`, `Meta+Delete`, `Meta+ArrowLeft`, `Meta+ArrowRight`, `Alt+ArrowLeft`, `Alt+ArrowRight` |
| `save-draft` | field | `Meta+S`, `Ctrl+S` |
| `submit` | field | `Meta+Enter`, `Ctrl+Enter` |
| `cancel-pick` (drop the lines picked for a note) | field | `Escape` |

`pane-reviews` went at 2.0: a config that holds it is refused, the problem naming the line to write, the chord of
the reviews extension's view, `"reviews/thread"`, or saying to remove it when `reviews/thread` is set too.

`tower config check` fails a value that is no chord, at `keys.<id>` or `keys.<id>[n]`, and a chord bound to two
commands that can fire in the same place (a global chord with a modifier reaches terminals and fields too), at the
override, naming the other command: rebind that one too, or set it to `null`. An id no command has is a warning, and
ignored. An extension's commands and views take chords by `<cap>/<name>` (`"grid/grid": "Meta+Shift+G"`), replacing
the defaults their manifest gives; an id no running extension declares is a warning, and its chords collide with the
keymap's as a global command's would. A character chord and a key chord that are the same key on a US layout (`?` and `Shift+Slash`) are a warning:
the check can't know your layout, and on that key only the command listed first runs. A global chord with a modifier is kept from the terminal: `Ctrl` chords there are Claude's and the shell's
own keys, and the browser keeps some `Meta` chords (⌘W, ⌘T, ⌘Q) for itself. A default that fires in a terminal or a field types nothing worth keeping: ⌥ with a digit types `#` or `€`
on some layouts, so the panes are on ⌃⇧1–4, which a terminal gets no bytes for. macOS takes ⌃1, ⌃2… (one per desktop) for
"Switch to Desktop" while those shortcuts are on in its Keyboard settings, so the panes avoid them.
