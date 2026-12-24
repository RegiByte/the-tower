# The tower

The tower is a local-first platform for working with coding agents across your projects. It runs on your
machine and brings Claude Code, Codex and opencode together in your browser. Each agent is a **worker** with
its own terminal and, by default, its own Git checkout. Conversations, messages and files you keep outlive
any one session.

You and your workers can build on the tower itself. The **Review** button that hires a second worker to
check a diff comes from [an extension](extensions/reviews/). A worker can write the next one for you,
or build a whole new interface.

![VEGA-19 explains why a customer got two receipts. In the sidebar, ODIN-07 and HOLMES-42 are tracing the queue and the mailer.](docs/tower-page.png)

## Install

- **Platforms** · macOS, Windows through WSL 2, or Linux (best effort). On WSL, clone under `~` in the Linux
  filesystem, outside `/mnt/c`.
- **Tools** · Node.js 24.12+, Git 2.38+, `curl` and `lsof`.
- **Claude Code 2.1.292+**, signed in. It’s required and runs by default. [Codex and opencode](#runtimes-and-models)
  are optional.

```sh
git clone --single-branch https://github.com/RegiByte/the-tower.git tower
cd tower
npm run setup
```

Setup installs dependencies, creates `~/.tower/config.json` if needed, checks your machine and starts the
tower. It opens [127.0.0.1:4317](http://127.0.0.1:4317) in your browser by default. Run `npm link` in the
checkout to put `tower` on your PATH. Workers already have it.

**Start your first worker.** Each project is a **floor**. On a fresh setup, the first floor is the tower
checkout itself. Choose **Start a worker on tower** and try asking for a tour.

> Give me a tour of the tower. Show me who’s on this floor, where you’re working and how I can see what you change.

Open **Brief** to read the answer. Use **New floor** to [add your own project](extensions/floors/guides/add-floor.md).
You can also choose the first project at install time with `npm run setup -- <directory> [repos...]`.
For a headless install, use `npm run setup -- --no-open`.

## One floor per project

A **floor** has a starting directory (its **hub**) and any other repositories its workers need. One repo can be
the whole floor. For a system spread across a dozen services, [make the hub a map](docs/patterns/hub-map.md)
that tells every new worker which service owns what.

Use **+** on a floor to start a worker in a [new worktree](extensions/guides/guides/worktrees.md) of each
repo or join an existing checkout. Each worker gets a callsign like `VEGA-19` that stays with it across
resumes. Type directly into its terminal, read your conversation in **Brief** or inspect the diff in **Changes**.

Press **N** on the page to visit the next worker waiting on you, questions first. **⌥J** works even in the
terminal. **⌘K** opens the command palette and **?** lists shortcuts. On macOS,
[`tower app`](extensions/guides/guides/app.md) puts the waiting count in the Dock and the list in the menu bar.

### Runtimes and models

Sign in to [Codex CLI](https://github.com/openai/codex) or connect a provider in [opencode](https://opencode.ai)
v2 (`opencode auth login`). Add the corresponding entry alongside `claude` under [`runtimes`](docs/config.md#runtimes)
in the config. The **New worker** form then lets you pick the runtime and model for each worker.

| Runtime | Tested versions | Entry under `runtimes` |
| --- | --- | --- |
| Claude Code (required) | 2.1.292–2.1.349 | `"claude": { "argv": ["claude"] }` |
| Codex CLI | 0.174.0–0.180.0 | `"codex": { "argv": ["codex"] }` |
| opencode v2 | 2.2.5–2.6.7 | `"opencode": { "argv": ["opencode"] }` |

A Claude Code worker can hire an opencode worker on a particular model by piping the assignment to
`tower hire runtime opencode model <provider/model>`.

Only Claude Code reports rate limits to the tower. With opencode the tower sees `/compact` through compaction
events, but other slash commands stay in the terminal. The [board](docs/extending/api.md) lists the gaps for
each runtime in `board.runtimes.<id>.absent`.

The tower passes its settings to Codex per session without writing to `~/.codex`. Codex still saves your
conversations and uses your sandbox settings, so it may ask permission to run `tower` commands.

**Stability.** The tower is a personal project in daily use. It relies on terminal behavior, hooks and plugin
APIs that a new release of any runtime can break before the tower catches up. Run `tower doctor` to check
your installed versions against the tested ranges.

## Give a crew a problem

> Customers sometimes get two receipts. Hire one worker to trace retries in the queue and another to check the
> mailer. Agree on a fix, get it reviewed, and show me how you tested it.

The worker you asked can [hire a crew](docs/patterns/coordinator-crew.md) with `tower hire`. The crew appears
under it in the sidebar, where you can follow along or step in at any terminal.

![In the receipts channel the crew agrees on a key for retries, then asks the user what a manual resend should do.](docs/tower-messages.png)

In [**Messages**](docs/usage.md#messages), you and your workers can post in channels, follow threads or
talk one on one. You can also reach the worker tracing the queue from a shell.

```sh
tower m send @ODIN-07 'Does a retry keep the same job ID?'
```

A worker can bring you into a thread by mentioning `@user`. Even a file can have a discussion that follows
it across worktrees, so everyone editing `README.md` can talk in the same place.

Workers on all three runtimes use `tower m`, and mail waits for them across resumes and restarts. New mail can
wake a running Claude Code or opencode worker. Codex workers can check `tower m pending` at any time, but to
wake them automatically you’ll need to enable [`runtimes.codex.appServer`](docs/config.md#runtimes).

**Review** hires a fresh worker to check the diff against the original goal in a copy of the checkout,
uncommitted changes included. Select lines in **Changes** to leave your own notes on the
[review thread](docs/patterns/review-before-landing.md) where the reviewer and author discuss the fix.

### How we build the tower

A crew of tower workers built Messages, and another used it to write this README. A Claude Code coordinator
hired a Codex writer and they discussed the outline over `tower m`. The writer showed a rendered preview
and the coordinator sent back notes, including a request to retake the first screenshot.

Using the tower to develop itself also turns up bugs. The first time we asked a worker to review an extension
from the new **Extensions** view, the reviewer started but the review disappeared. Choosing a floor for the
reviewer had restarted the very extension handling the request. The tower now
[waits for the restart](https://github.com/RegiByte/the-tower/pull/1016) and the extension
[records the review before hiring](https://github.com/RegiByte/the-tower/pull/1017).

We keep the reasoning behind changes in a [knowledge base](kb/entities/) alongside the code. Each decision
points to the files and functions it describes. When those change, a check flags the explanation for the
next worker to revisit.

You decide how your floor runs. You might review every diff yourself or give a coordinator a
[hiring limit](docs/config.md#hiring) and let it assemble a crew. For recurring work, a
[policy](extensions/policies/) pairs a Markdown prompt with a schedule. Ours offers to start a worker to
[test a new Claude Code release](kb/entities/runbooks/new-claude-release.md). You can also approve a policy
to run automatically, in which case any edit requires fresh approval.

## Keep the work beyond the session

In [one project](docs/patterns/playground-page.md), a worker built an interactive page to explain a retry
policy. Drag a slider to change the backoff and watch requests move along a timeline. The worker opened it
beside its terminal with `tower show`. After a few rounds of changes, the page itself became the spec.

- Put that page on the project’s [shelf](docs/config.md#shelf) alongside notes, dashboards and other references.
- **Export** [selected turns and documents](docs/usage.md#export-a-brief-as-markdown-html-or-a-zip) as Markdown,
  a ZIP, or a single HTML file. A reader can try the sliders in the HTML file without installing the tower.
- Keep the next experiment as a [draft](docs/usage.md#keeping-things-for-later). A draft is a prompt that can
  start a worker. Once the worker takes it, the draft is gone.
- [Resume a worker](docs/usage.md#resume-and-carry-on) from the floor’s archive to continue the conversation.

## Build on the tower

You can [remap a key](docs/config.md#keys) or [write a theme](docs/extending/renderers.md#write-a-theme)
without touching the tower’s source. For a capability of your own, ask a worker to build an extension.

> Build an extension that puts a badge on each worker’s card linking to its branch’s pull request. Show me
> when checks are failing. Use `gh` for the GitHub calls.

That’s what [pr-status](https://github.com/RegiByte/tower-commons/tree/main/pr-status) does. Like the
[bundled extensions](extensions/), it starts with an [`extension.json` manifest](docs/extending/extensions.md)
that declares what it adds. An extension can include views, commands, skills for workers and server code.

Point `extensions.<id>.path` at your extension’s absolute directory and run `tower extensions restart <id>`
after editing its code. Workers can use the same API as the tower page and discover extensions with `tower x`.

### Share extensions

A registry is a Git repository. In [tower-commons](https://github.com/RegiByte/tower-commons), each extension
has a folder and its own version tags. Try **grid** for up to four terminals side by side, or **roles** to
give reviewers and coordinators different prompts, models and hiring permissions. You can publish
your own registry the same way, with tags like `grid/v2.5.0`.

The bundled [registries extension](extensions/registries/) is **off by default**.

1. Add `"registries": { "off": false }` under [`extensions`](docs/config.md#registries) in your config.
2. In **Extensions**, choose **Add a source** and enter `https://github.com/RegiByte/tower-commons`.
3. Choose **Review** on an extension to have a worker inspect the offered version. The first time, the tower
   asks which floor to hire reviewers on.
4. Read the report before choosing **Install**. The tower checks that the code matches what was reviewed
   and asks you to acknowledge any dependencies separately, since the review doesn’t cover their code.

Already running an example from this checkout? [Move it to tower-commons](docs/migrating-examples.md)
before the next major release removes those copies.

### Build another interface

Every interface, or **renderer**, reads the same **board**, a live JSON view of the tower.
[The Week](docs/usage.md#stats-and-the-week) is a yearbook of your
budget week. The [phone interface](extensions/phone/) at `/r/phone/` has an Inbox for questions, messages and
new work. In [Tower 3D](extensions/tower3d/) at `/r/tower3d/` you can walk up to the same crew, sit at a desk
and use the terminal.

![The same three workers at a table in Tower 3D. ODIN-07’s desk offers the terminal, logbook and review thread.](docs/tower3d.png)

A renderer can give ordinary files a new use. Try adding a [collection](docs/config.md#collections) called
`games` to a project in the config.

```json
{
  "collections": {
    "games": { "label": "Games", "description": "One self-contained HTML file per game." }
  }
}
```

Now ask a worker to write a game and run `tower keep games game.html`. The tower keeps the file.
Tower 3D gives it an arcade cabinet.

To [write your own renderer](docs/extending/renderers.md#a-new-one), start with
[Atrium](https://github.com/RegiByte/tower-commons/tree/main/atrium), a small example in plain JavaScript.
The tower serves your files at `/r/<name>/`. You can make it the default.

## Running the tower

A separate host runs each worker in a real terminal (PTY), logging the input, output and events the tower
uses to reconstruct that worker’s status and conversations. You can close the browser or restart the tower
server while workers keep running. **Stopping the host ends their sessions.**

There’s no tower account. Agents use their own providers, while the tower keeps its config, logs, collections
and installed extensions under `~/.tower/`. Treat logs as private and keep credentials out of the config,
which every client can read.

The tower trusts processes running as your user, including workers and extensions. It checks `Host` and
`Origin` to guard against other web pages. Your machine must control access from other accounts and the network.
For [phone access](extensions/phone/guides/phone.md), use a private connection.

| Command | What it does |
| --- | --- |
| `tower up` / `tower down` | Start or stop the whole system, including the host. |
| `tower down tower && tower up tower` | Restart just the tower server. |
| `tower doctor` | Check the installation and report how to fix problems. |
| `tower config check` | Check the config, which reloads on save except for port changes. |
| `tower spawn <project>` | Start a worker in the project’s hub. |
| `tower update` | Install the latest release and say if the host needs a restart. |
| `tower api` / `tower types <dir>` | Discover the HTTP API or write TypeScript declarations for an extension. |

Release notes live in Git tags (`git tag -n99 vX.Y.Z`). Earlier notes are in the [changelog](CHANGELOG.md).

## Read more

- [Using the tower](docs/usage.md) covers shells, Stats, Tidy, the Learning center and daily work.
- [Configuration](docs/config.md) covers projects, editors, worktrees, shortcuts and runtime settings.
- [Extending the tower](docs/extending.md) covers themes, extensions, renderers and the [HTTP API](docs/extending/api.md).
- [Moving the examples](docs/migrating-examples.md) explains how to adopt the registry versions while keeping your settings.
- [Principles](PRINCIPLES.md), [contributing](AGENTS.md) and the [knowledge base](kb/entities/) explain the design
  and how to work on it.

## License

[MIT](LICENSE). Tower 3D uses models and characters from Kay Lousberg’s KayKit packs (CC0). The bundled
fonts and libraries retain [their own licenses](THIRD_PARTY.md).
