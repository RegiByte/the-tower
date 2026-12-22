# The tower

**An HQ for running many Claude Code sessions at once, on your own machine.** Every session is the full Claude Code
terminal in a real PTY, kept alive by a small host process and recorded to a log. Everything you see is derived from
those logs, so the presentation is swappable: three views ship with it, and you can write your own without losing a
single capability. Claude Code is the default runtime and the one the tower is built around; [opencode](https://opencode.ai)
and [Codex](https://github.com/openai/codex) can run beside it as optional runtimes, for workers on any model opencode
supports or on OpenAI's models through your own Codex login.

![The tower page: three projects as floors in the sidebar, one worker asking permission to run a migration in the main pane](docs/tower-page.png)

The tower is for the moment one Claude Code session stops being enough: a few features in flight, a reviewer or two,
something that runs every night. Instead of a stack of terminal tabs you have a building. Each **project** is a
**floor**; each session on it is a **worker** with a **callsign** (`HOLMES-42`) it keeps for good, across
resumes. You see at a glance who is working, who is done and who is waiting on you, and you go to them in order.

Local only: no accounts, no external services. Runs on macOS, Windows through WSL 2, and Linux (best effort).

## What you can do

**Know who needs you.** A worker that asks a question, holds a permission dialog, or finished a turn you haven't
answered is *waiting on you*. The tower lists those waits in order, notifies you and rings; `N` goes to the next
one. With no worker open, the skyline shows every floor and how many wait on you.

![The skyline: three floors as buildings, lit windows for workers, four waiting on you](docs/tower-skyline.png)

**Work with workers, not tabs.** Each worker's terminal is Claude Code itself, typed into directly. Beside it:

- **Brief:** its recent turns as a chat, your prompts and its answers, across every conversation it held.
- **Changes:** the full diff of what it changed in its repos, with files marked viewed and lines you can select to
  leave a note on.
- **Reviews:** the checkout's review thread, where you, the worker and its reviewers discuss the work before it
  lands.
- Anything it **shows** you: a page it built, a chart, a report (`tower show <file>`), opened in a tab of its own.

**Let workers organise themselves.** Every worker has the `tower` command on its PATH and a skill that teaches it
the tower, so most things start as a sentence:

> "Hire a worker for the flaky date tests and have it report back to you."
> "When you're done, get yourself reviewed."
> "Check on ODIN-07: why has it been working for an hour?"
> "Keep that idea as a draft, we'll do it next week."

- **Hiring and crews.** A worker hires others (`tower hire`), each in its own git worktree, within limits you set per
  floor. Hires are listed under whoever hired them, report back to it, and go home with it.
- **Reviewers.** `tower x reviews review` hires a reviewer in a fork of a worker's checkout, uncommitted work included. It
  reviews once against the worker's goal and leaves notes on the thread; the worker answers each one.
- **Collections.** Folders of files a floor keeps for later: drafts (prompts waiting for a worker), review threads,
  and any kind you declare. Every item gets a two-word tag (`ivory-otter`) to refer to it by.
- **Policies.** Standing work on a schedule: a markdown file with a cron and a prompt. At each slot the tower starts a
  worker on it, or offers the slot to you first. An automatic policy runs only while you have approved its exact
  words.

**Keep the rest of the work close.**

- **Shells** in a floor's directories, docked under the terminal, that outlive the page.
- **The shelf:** pages kept beside a floor's sessions, such as your notes, a dashboard your project builds, or a URL.
- **Stats:** spend, tokens, turns, how long workers waited on you, the weekly budget's pace and what landed on each
  project's default branch, over any window.
- **Resume and carry on.** Every session's log is kept, so a worker that ended can be resumed from its floor's
  archive. Workers stopped mid-turn by a restart offer to carry on where they were.
- **Tidy** lists what can go (landed worktrees, absorbed branches, leftover processes, old logs to archive) and does nothing
  until you press.
- **⌘K** opens a command palette over all of it: workers, floors, drafts, commands and what the selected worker
  offers.

<img src="docs/tower-app.png" width="96" align="right" alt="Tower.app's icon: two floors of the tower at dusk, one window working and one waiting on you">

**`tower app`** puts the same tower in a Mac window of its own, built from your checkout, with who waits on you on
its Dock icon, in notifications and in the menu bar. Quitting it leaves every session running.

[docs/usage.md](docs/usage.md) walks through all of it. Or ask any worker "give me a tour of the tower": it shows you
the tower on your own floors.

## Three views over one board

The tower ships three **renderers**, each a different view of the same data:

- **The tower page**, the daily surface above: floors in a sidebar, the selected worker's terminal in the main pane.
- **Tower 3D**, a first-person office: walk the floors, ride the elevator, sit at a worker's desk to drive its
  session through a real terminal, with live screens on every monitor. It has the tower page's full feature set.
- **The Week**, the budget week read as a yearbook: totals, every worker by floor, the rhythm of the hours.

![Tower 3D: a worker's desk on its floor, the worker waiting on you](docs/tower3d.png)

All three read the same **board** (one JSON view of the whole system, pushed live) and drive the system through the
same HTTP API. None of them holds a capability of its own: anything a renderer can do, a renderer written from
scratch can do, and so can a worker from its shell. A renderer is a folder of static files the tower serves at
`/r/<name>/`; copy one that ships, or write your own, and pick which one opens by default in the config.

## How it works

```mermaid
flowchart LR
  claude["Claude Code<br/>in a PTY"] -- bytes --> host
  hooks["Claude's hooks<br/>and the tower mod"] -- events --> host
  host -- appends --> logs[("~/.tower/sessions/<br/>one log per session")]
  logs -- folded by --> bridge
  bridge --> board(("the board"))
  board --> page["tower page"]
  board --> t3d["Tower 3D"]
  board --> week["The Week"]
  board --> cli["tower CLI<br/>and workers"]
```

- **The host** is a small detached process that owns every session's terminal. It writes everything that happens to
  that session (output, input, Claude's hook events) to an append-only log. Because the host, not the page, holds the
  terminals, you can restart the tower, close the browser or crash a renderer and every session keeps running.
- **The bridge** folds those logs into state: who is working, who waits on you, what each conversation said, what it
  cost. Nothing derived is stored; it is computed from the logs again whenever needed.
- **The board** is the result, the one contract every renderer reads.

The tower keeps four kinds of state and nothing else: the config (what you want), the logs (what happened), the
collections (files kept for later) and the installations (versions of extensions a registry put in place). This is the principle the rest follows: *observe, don't store*.

## Extend it

The tower is meant to be shaped to your work, not to prescribe a workflow.

**The config.** Floors, shelves, collections, callsigns, hiring limits, how worktrees are cut, your editor and how
sessions start, all in `~/.tower/config.json`, read again on every save. A floor with two repos, its notes on the
shelf, a collection of its own, tighter hiring limits, and an example extension run straight from the checkout:

```json
{
  "projects": {
    "my-app": {
      "name": "my-app",
      "hub": "/abs/path/to/my-app",
      "repos": ["/abs/path/to/my-app-api", "/abs/path/to/my-app-web"],
      "color": "#7fb069",
      "shelf": [{ "label": "Notes", "md": "notes/*.md" }],
      "collections": {
        "games": { "label": "Games", "description": "Games played in Tower 3D's arcade, one .html file each." }
      },
      "hiring": { "depth": 1, "live": 2 }
    }
  },
  "extensions": {
    "grid": { "path": "/abs/path/to/the-tower/examples/extensions/grid" }
  }
}
```

[docs/config.md](docs/config.md) documents every key, and `tower config check` checks an edit, each problem at its
key.

- **Extensions.** A folder with an `extension.json` manifest and optionally a server module, started beside the
  tower's own pieces. An extension can add verbs and reads to the API, collections, streams of facts, scheduled slots,
  views in the tower page and parts of every card on the board. Much of the tower is built this way: drafts, review
  threads, policies, the quota probe, autotidy, floors, the guides of the learning center, pins, the page's themes, the Brief's chat box, the Inbox, the phone's renderer and Tower 3D are bundled extensions. [`examples/extensions/`](examples/extensions/)
  has ones to start from, such as `grid` (workers' terminals side by side), which now live in the registry
  [tower-commons](https://github.com/RegiByte/tower-commons) as well and leave the tower at the next major release
  ([Moving the examples](docs/migrating-examples.md)). Run one in place by pointing
  `extensions.<id>.path` in the config at its folder in the checkout, so it follows `tower update` (`tower extensions
  restart <id>` takes the new code), or copy it out of the checkout to make it your own.
- **Renderers and themes.** Your own view of the whole system at `/r/<name>/`, or a theme over one that ships: a
  stylesheet the tower loads after the renderer's own.
- **The API and the `tower` command.** Every verb and read is on the HTTP API, described at `GET /schema`, and on the
  `tower` command. Workers hold the same command, so a worker can build a renderer, write a policy or check on its
  peers as well as you can. Same-user processes are trusted; the tower guards only against browser pages.

[docs/extending.md](docs/extending.md) covers every extension point, its contract, and what isn't one.

## Install

Requirements:

- macOS, WSL 2 on Windows (keep the checkout in the Linux filesystem, `~/…`, outside `/mnt/c`), or Linux. Plain Linux support is best effort, not a guarantee. Report issues you find so they can be fixed.
- Node 24 or later
- Claude Code 2.1.292 or later, signed in (tested up to 2.1.349; `tower doctor` and the board say when yours is
  outside that range)
- `git` 2.38 or later, `curl` and `lsof` (Xcode's command line tools on a Mac; `apt` on Debian-based Linux distributions)
- Optional: VS Code's `code` on the PATH, or another editor set in the config, to open projects and files from the
  tower
- Optional: opencode or Codex, as further runtimes beside Claude Code (see below)

Claude Code is required either way: it is the default runtime, and every worker starts on it unless told otherwise.

```sh
git clone --single-branch https://github.com/RegiByte/the-tower.git tower && cd tower
npm run setup        # install, write a first config, check the machine, start everything, open the tower
```

Setup ends with what to do next: `npm link` (puts the `tower` command on your PATH), a first worker, the tour, and the
config. `npm run setup -- <dir> [repos...]` makes `<dir>` the first floor instead of this checkout.

```sh
tower up | down [host|terms|jobs|tower] # start or stop the host, the shell and jobs daemons, and the tower
tower doctor                         # check what the tower needs, with a fix for each failure
tower config check | get | add | append | set | remove # check, read or edit the config through the tower
tower update                         # move to the newest release; says if the host needs a restart
tower spawn <project> [-- <prompt>]  # start a worker
tower app                            # open the tower as a Mac app
tower types <dir>                    # type an extension outside the checkout against the library
```

Stopping the host ends its sessions (they can be resumed); the tower itself restarts freely. Releases are tags
`vX.Y.Z`, each tag's message saying what it asks of you (`git tag -n99 vX.Y.Z`; earlier releases are in
[CHANGELOG.md](CHANGELOG.md)).

### opencode, an optional second runtime

opencode lets a worker run on any model opencode supports, picked by hand: the new-worker form shows a runtime choice
once more than one is configured, and `tower hire runtime opencode model <provider/model>` does the same from a
worker. It needs:

- opencode 2.2.5 to 2.4.5 (the v2 line; the tested range is `OPENCODE_TESTED` in `src/shared/opencode.ts`)
- a provider connected in opencode itself (`opencode auth login`), or one defined in your `opencode.json`
- `"opencode": {"argv": ["opencode"]}` under `runtimes` in the config ([docs/config.md](docs/config.md#runtimes))

Some of the tower's features are Claude Code's own and opencode workers go without them: messages between workers,
rate limits, and slash commands other than `/compact`. The board says which (`board.runtimes.opencode.absent`).

### Codex, an optional third runtime

Codex runs its own TUI per worker, on your Codex login and config, with everything the tower adds passed per session:
nothing is written under `~/.codex`. It needs codex-cli 0.174.0 to 0.179.0 (`CODEX_TESTED` in `src/shared/codex.ts`) and
`"codex": {"argv": ["codex"]}` under `runtimes` ([docs/config.md](docs/config.md#runtimes)). Codex workers go without
messages between workers, rate limits and a failed turn's end (`board.runtimes.codex.absent`).

## A note on stability

The tower is a personal project in daily use. It drives Claude Code's terminal, hooks and plugin system, and a
future Claude Code release may break it before the tower catches up; `tower doctor` says when you are outside the
tested range. The same holds for opencode: the tower reads its v2 plugin API and bus events, which change between
releases, so a future opencode release may break its support before the tower catches up; `tower doctor` says when
your opencode is outside the tested range. Codex's hooks and dialogs change between releases too; the board flags a
Codex worker outside its tested range.

## Read more

- [docs/usage.md](docs/usage.md): everything the tower makes possible, as a walkthrough.
- [docs/config.md](docs/config.md): every config key, what it takes and its default.
- [docs/extending.md](docs/extending.md): renderers, extensions, shelf pages, the API.
- [docs/migrating-examples.md](docs/migrating-examples.md): moving an example you run to the registry tower-commons,
  before the next major release removes the examples.
- [PRINCIPLES.md](PRINCIPLES.md): the rules every change to the tower follows, ahead of a contributor's own
  instructions.
- [AGENTS.md](AGENTS.md): the architecture map, the code rules and how to contribute. `kb/` holds the project's
  knowledge base, rendered with `node .claude/skills/kb/tool/kb.mjs render`.

## License

MIT ([LICENSE](LICENSE)). Tower 3D's models and characters are from Kay Lousberg's KayKit packs (CC0); the fonts and
libraries it ships with keep their own licenses: [THIRD_PARTY.md](THIRD_PARTY.md).
