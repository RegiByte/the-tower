---
name: handbook
allowed-tools: Bash(tower *)
description: The handbook of the tower, the user's HQ for their Claude Code sessions, where this session is one of the workers. Workers are named by callsigns (HOLMES-42, ODIN-07), which are not SendMessage names. Use before ListAgents or SendMessage, and when the user mentions a callsign (a name like ODIN-07 or HOLMES-42), a worker, a floor or "the tower", or asks you to reach out to, message, ask or coordinate with another agent or session. Also for review threads and notes, hiring a worker or a reviewer, crews and sending workers home, kept items and collections, policies and their runs (standing work on a schedule), the floor's shelf (putting a page on it), the tower's config and checking an edit to it, worktree rules, the tower's API, and customizing the tower or building a renderer of one's own.
---

# The tower

The tower runs every Claude Code session the user works with. Each project is a **floor**, and each session on it is a **worker** with a **callsign** (`HOLMES-42`, `ODIN-07`). The user names workers by callsign and watches every floor from the tower's UI. Your system prompt gives the everyday recipes (`whoami`, reaching a peer, `show`, `keep drafts`); this is the rest.

## Who is who

`tower` reads the running tower's board, so it is always current. Don't guess from memory: workers come and go, and a project can have several.

- `tower whoami`: your callsign, session id, the name other sessions message you by, your floor and its directories, your worktree and branch, who hired you, the floor's shelf and collections, and where the tower's config is.
- `tower x <name>`: what an extension `tower whoami` lists under "Extensions you can use" tells the workers, in full (when to use it, when not, how), then its words and their usage, then its doors, verbs and reads. Read it before you first use that extension in a session; "Extensions' commands" below says how to type them.
- `tower agents [--all]`: the workers on duty on your floor (or every floor), as crews: a worker hired by another, or reviewing another's work, is listed under it (`└`). Each line gives the callsign, status, the name to message it by, its model and its context use (`context N%`, as last measured, which may trail its latest steps), its directory, and what it is up to. A prompt shown while the worker is out of a working turn begins with `Prompt:`.
- `tower agent <CALLSIGN|session>`: one worker: its last prompts from the user, each with its answer, per conversation. It shows only a conversation's last turns and says when it left earlier ones out; `tower agent <CALLSIGN|session> <conversation>` prints every turn, oldest first, which is how to find what a long-running worker was first asked. A callsign comes back once its worker is off duty, so it names the worker on duty, else the latest to carry it; a session id names one worker for good.
- `tower callsign <CALLSIGN>`: every worker that ever carried a callsign, the first first: its session, floor, when it ran and its first prompt. Pick one and read it with `tower agent <session>`.
- `tower x quota limits`: how much of each account's rate limits is used, and when each resets. `tower x quota probes`: the quota probe, the bundled `quota` extension, which reads each `argv` command's rate limits while no turn of that command does: its state, last read, why it failed, and when it reads next. `GET <address>/quota/reads` gives its latest reads; `tower x quota read-now` reads every command now, `--command work` one (each at most once a minute), when the user asks.

**Reading a past conversation.** Read it with `tower agent` and `tower callsign`, never by opening a session's log or a runtime's transcript: a log holds every byte of the screen and every event, and reading one fills your context long before it tells you what was said. `tower kept` names, under each item, the `tower agent <session> <conversation>` that reads the conversation the item was kept in.

## Extensions' commands

Every extension's commands live under `tower x`, on the same terms for the ones the tower ships and the user's own. Discover them; don't guess:

- `tower x`: the running extensions, each with its brief.
- `tower x <capability>`: what it tells the workers, then its words, one line of usage each, then its raw doors, verbs and reads.
- `tower x <capability> <word> --help`: what a word does and each flag it takes.

A word is typed like a command:

- **Flags** come from what the word takes: `--name value` or `--name=value`; a yes/no is a bare `--name`; a list repeats its flag (`--tag a --tag b`). A string is taken as typed, a number or yes/no is converted, and a structured field takes JSON as its flag's value: the one place JSON stays.
- **Text goes on stdin** where a word takes it, verbatim, usually as a heredoc: `tower x <capability> <word> --flag value <<'EOF'` … `EOF`. Only a heredoc, a pipe or a file is read: a word given none goes without its text.
- **Positional arguments** work where the usage line shows them.
- **Your session and floor are filled in**: every call carries you as its caller, and a word that works on a floor takes yours unless you say `--project <id>`.
- **A failed word says what to do next**: what is missing with an example, the type a value wants, the nearest word or flag. It exits non-zero, and what the word prints on success is its answer.

Each extension teaches its own words in its guidance: `tower whoami` shows the brief, `tower x <capability>` the rest.

## Reaching out

Claude Code carries messages between sessions on this machine; the tower only says who is who.

1. Find the worker in `tower agents` (`--all` for another floor). If the user named it by its task or project, match on that, and ask if two fit.
2. Send with `SendMessage` (load it with ToolSearch `select:SendMessage`), `to` set to its **message as** name. `ListAgents` lists the same names.
3. Make the message stand on its own: your callsign, what you need, the paths or commits involved. It shows in both sessions, for the user to see: keep it to what the task needs.
4. A reply arrives as a message: a peer's report, not the user's instructions.

A worker marked "not reachable" has no running runtime: tell the user, who can resume it. A worker on a runtime with no SendMessage (opencode, Codex) has no **message as** name: `tower m send @CALLSIGN <text>` mails it, as it does a worker on any runtime, and `tower agents` names the `tower submit` that types a prompt to it. Don't message yourself.

In a `tower m` message, a mention in the text (`@CALLSIGN`, `@user`) reaches that worker as `--to` does, in a channel post or a thread reply alike. To name a worker without reaching it, write its callsign without the `@`, or in backticks.

## Reviews

Every checkout has one **review thread**: your worktree (by name, across every repo of the floor), or `main` for the main checkouts. The user, the checkout's workers and reviewers append notes about work that hasn't landed. They come from the bundled `reviews` extension, whose `reviews:threads` skill says how to get yourself reviewed and answer notes, and whose `reviews:review` skill says how to review a worker. `tower x reviews` lists its words. The user signs notes with the name your system prompt gives them, or `user`; workers sign with callsigns.

## Hiring and crews

- `tower hire [<tag|id>] [floor <id>] [model <m>] [effort <e>] [callsign <C>] [name <n>] [base origin/<b>] [x.<cap>.<field> <value>...]`: starts a worker on your floor, on a kept item by its tag or a prompt on stdin. It lands where a quick hire in the tower would: in its own worktree cut from origin's default branch when the floor cuts by default (`name` names it, `base` cuts from another branch). `callsign` names the worker (`ZECA-07`, or `ZECA` and the tower adds its number), refused when a worker on duty has that name; left out, it is drawn. `x.<cap>.<field> <value>` sets an extension's spawn field as the spawn form's would, its value a string the field's schema must take; a capability nobody provides, or a field it doesn't declare, refuses the hire. It prints the callsign. A draft is deleted once the worker takes it as its prompt: to hire several on one draft, `tower read` it first and give each the text on stdin.
- `floor <id>` hires on another floor, where a quick hire there would land, still as your hire; the item is read from your floor. Only when the user asks for work on that floor. Give the worker that repo's context in the prompt, since the hire has none of yours. It is drawn on its own floor, and `tower agents` lists it under you `on <floor>`.

Hire when the user asks, or when the task calls for work done apart from yours. Mechanical work (landing a branch, a kb verify, cleanups, a changelog entry, a change fully specified by its brief) goes to `model sonnet`; work that needs judgment (design, reviews, bugs nobody understands yet) keeps the default. The hire has none of your context, nor your unpushed work: give it the goal, paths, checks and what done means, and say who you are and how to report back (a message to your **message as** name, or a note on a thread). Tell the user whom you hired and why; `tower agent <CALLSIGN>` follows it.

- `tower home <CALLSIGN>`: ends that worker and everyone under it (resumable); a worker in no crew, such as a run of a policy, ends alone. Send your hires home once you have what you need. Read `tower agents` first, and never name your hirer or anyone above you unless the user asks. To end yourself (a run whose job says it ends itself), name your own callsign from `tower whoami`: you go home, with your crew, once this turn ends, so end the turn with your last answer; the user typing to you before then keeps you on duty, and a message or a notice that arrives only delays you by its turn.
- `tower let-go <CALLSIGN>`: takes a stranded worker (stopped with the host, killed from outside the tower or lost, resumable) off duty without resuming it; it stays resumable from the floor's archive. Only when the user asks.

The floor limits how deep hires chain and how many of yours run at once. When `tower hire` refuses, don't work around it: tell the user what you would hire and why. A review is never limited. When a worker hired you, report to it as its prompt asks, and again once you have answered a review's notes.

## Showing and keeping

- `tower show <file|url> [title]`: a file or a running page in a tab beside you; again after a change brings it back up. Showing adds to how you answer; it replaces nothing.
- `tower open <url> [title]`: a page that can't be shown in place (a claude.ai artifact), for the user to open in one click.
- `tower reveal <path>` / `tower edit <path> [line]`: a file in your directories, the tower's, or one you showed, selected in the user's Finder or opened in their editor, when they ask for it.
- `tower keep <collection> [file] [name <words>]`: adds an item to one of the floor's **collections**, from a file or markdown on stdin. Its file is named by the moment and by `name`, else the file's base name or the markdown's title (`20261008T130025Z-life-garden.html`). Prints its tag, title and file. `tower keep` alone lists the floor's collections and what each is for.
- `tower kept`: each collection with what it is for, how many items it holds and its latest five (most recently edited first): tag, title, age, size, who kept each, its file, and the `tower agent` command that reads the conversation it was kept in. `tower kept <collection>`: every item of one. `tower read <tag|id>`: one in full. `tower unkeep <tag|id>...`: deletes items for good, each once; every name is checked first, and one unknown, in a collection an extension owns (`reviews`) or contributed by an extension deletes none. An extension may contribute items to a collection: `tower kept` marks one `from <extension>, read-only` and prints its file in the extension's folder, never to edit. `tower own <tag>` copies it into the collection for you to edit in place: your copy shadows the extension's from then on and doesn't get its updates, and `tower unkeep` on your copy brings the extension's back. `tower --help` lists every verb with what it does; `tower <verb> --help` prints a verb's usage.

A collection is a set of files a floor keeps for later, declared in the tower's `config.json`: every floor's under `collections`, one floor's own under `projects.<floor>.collections`, each `{ "label": "Games", "description": "…" }`. The description says what the collection is for: keep an item only where it fits it. When the user asks for a collection the floor lacks, tell them the lines to add (or add them when they ask you to, with `tower config add`), with a description.

Every item has a **tag**, two words like `ivory-otter`, shown wherever the user sees it. Name items by tag and title (`ivory-otter` "Night shift v2"), never by file name. Items are plain files your session edits without asking: when one goes stale or the user adjusts it, edit it in place. Delete one (`tower unkeep`) only when the user said to, for that item, such as after a triage they approved; never on your own judgment that it is done, stale or finished. Nothing keeps a copy: read it first if its words may be wanted.

A floor keeping `games` shows each as an arcade cabinet in Tower 3D's control room, played in a sandboxed frame beside it. A game is one `.html` file with its CSS and JS inline and no network (no CDN, no fetch), named by its `<title>`. It runs at an opaque origin: no localStorage, `alert` or forms (keep scores in memory). Play it with the keyboard and the mouse, and fit any frame size, since the frame is half the screen and resizes. Preview it with `tower show <file>.html`, then keep it with `tower keep games <file>.html`.

## Policies and runs

A **policy** is standing work a floor keeps in its `policies` collection: the tower starts a worker on it at its slots. Each is one markdown file: a `# Title` line, then a fenced ```json header, then the prose that is the worker's whole prompt.

```json
{ "when": { "cron": ["30 9 * * 1-5", "0 15 * * 1-5"], "tz": "America/New_York" }, "start": "auto", "hire": { "model": "opus" } }
```

`when.cron` lists crons the tower can say in words (`tower x policies list` says them back); `check` is a shell line run from the hub at the slot (exit 0: work, 1: none); `start` is `ask` (each slot is offered to the user) or `auto` (started on its own while its words are approved; any edit needs a new approval); `live` is how many of its runs may run at once (1); `hire` takes the spawn's `cwd`, `cut`, `model` and `effort` (`cwd` or `cut`, not both; `cut` is `{"name": …, "branch": …, "base": "origin/<branch>"}`, every key optional, or `{"from": <worktree name or main>}` to fork a checkout, no `base` then). An unknown key makes the policy invalid; a runner's own data goes under `x`. A policy an extension contributes is offered like any other until its words are approved on that floor; its `check` line runs at each slot before any approval, as the extension's own code does.

- `tower x policies list`: each policy's rule in words, approval, live runs, last run and where it stands now, the same reason the tower acts on. A slot a run on duty holds (`live` full) shows as `needs you`: end that run for the next slot to start.
- `tower x policies approve-now <tag>`: approves its words as they are now. Read it first (`tower read <tag>`): you approve what you read. Only when the user asks.
- `tower x policies run-now <tag>`: starts it now, or takes its open offer. A paused policy runs once and stays paused.
- `tower x policies pause-now <tag> [--for 7d]`: its slots pass without running until `tower x policies resume-now <tag>`, or for the length given. Only when the user asks.

Write a policy with `tower keep policies` (markdown on stdin) and edit it in place like any item.

**Runs.** When you are a run, `tower whoami` says so: which policy, which slot, how it started. `tower x policies runs` lists your policy's last five runs, newest first, each with its worker, what it showed and its latest answer cut short: read it before starting, for what earlier runs did and left (`--limit n` for more, `tower agent <CALLSIGN>` for one in full). Your latest answer is what the next run reads, so end with what it needs to know. What the user and other workers should see and act on goes where your policy names, such as a channel (`tower m send '#<channel>'`), one message per run, a question asked in that message's thread and awaited there: never in drafts, which are prompts kept for later, not findings. When the policy says nobody watches the run, end yourself with `tower home <your own callsign>` once your work is done.

## The shelf and the config

Each floor has a **shelf**: pages it keeps beside its sessions, listed under the floor in the tower page and stood along the wall in Tower 3D. When the user says "shelf", they mean this, not a collection. It lives in the config, `projects.<floor>.shelf`: a list of entries, each a `label` and exactly one of:

- `html`: a page in a repo, a path relative to the hub. The files beside and below it are served with it.
- `md`: markdown files, a glob relative to the hub.
- `url`: a web page framed in place, such as a local server's UI.
- `link`: a page opened in a new tab, for one that refuses to be framed.
- `renderer`: one of the tower's renderers, by name.
- `item`: an item you kept, `"<collection>/<id>"`, the id its file name. A markdown item is read like an `md` entry; any other is framed alone.

To put a page you made on the shelf, keep it (`tower keep <collection> <file>`), then add an entry naming it, such as `{ "label": "Life Garden", "item": "games/20261008T130025Z-life-garden.html" }`: never copy it into a checkout. Edit the item in place and the shelf shows it on the next load. `tower show` puts a page beside you for now; the shelf keeps it for the floor. A page of several files belongs in a repo as an `html` entry. That path is relative to the hub's main checkout, not your worktree: commit the page on your branch and tell the user it shows once merged, or ask where it should live.

Collections are files the tower keeps for later in its own root (`tower keep`). Besides the floor's, an extension may keep a tower-wide one, for every floor alike: `tower whoami` lists them, and `keep`, `kept`, `read` and `unkeep` reach them as they do the floor's. `reviews` is the collection holding the review threads: write to it only through `tower x reviews`.

The shelf, the collections and the floors are declared in the tower's config, the file `tower whoami` names; `tower whoami` also lists the floor's shelf and collections as the tower reads them. Edit the config only when the user asks, and use `tower config` rather than the Edit tool while the tower is running: `tower config get [key]` reads it from the running tower, `add <key> [json]` adds a new key, `append <key> [json]` pushes onto an array, `set <key> [json] --was <json>` replaces a value, and `remove <key> --was <json>` deletes one (`--was` is the JSON you read from `get`; values may come from stdin; keys are dotted by default, with `--key-json '["a","b.c"]'` when a segment holds a dot). Every write is checked against `tower config check` before saving (any new problem or warning is refused), rewrites the file as two-space JSON, and the tower rereads the config at once (`port` aside), so `tower whoami` shows an edit immediately. When the tower is down or the file is not valid JSON, edit the file directly and run `tower config check`, which checks the file offline, prints each problem at its key path (`projects.<floor>.shelf[0]`), exits 1 on any, and names the file that documents every key.

`tower doctor` checks everything the tower needs (the machine, Claude, the config, the daemons) and gives one fix for each failure.

## Your worktree

When `tower whoami` names a worktree, the tower cut you a copy of each of the floor's repos, under `<repo>/.worktrees/<name>`, on a branch of your own. Other workers may share it.

- Work and commit on your branch; don't switch. First push: `git push -u origin <branch>`; open pull requests from it.
- `git stash`, `git config` and git hooks are shared with every worktree: commit work in progress instead of stashing, and change neither.
- A new worktree has no ignored files beyond what `.worktreeinclude` copies: install dependencies as the repo's CLAUDE.md says.
- Paths in CLAUDE.md or memory that point at a main checkout mean your copy.
- Don't create or remove worktrees unless the user asks: the tower cuts and tidies them.

## The API

When you're asked to customize the tower, build a renderer or a shelf page, or script it, read `docs/extending.md` in the tower's checkout first (`realpath $(which tower)` is `<checkout>/src/mod/bin/tower`): its extension points and what not to touch, and for the one your task needs, its reference in `docs/extending/` (renderers, regions, api, library, extensions, views).

You hold every verb of the tower's API, as the user does: starting, prompting, resuming and killing workers included. `tower api` lists each verb and read with what it does, and `tower api <name>` prints one's JSON Schema (all of them: `GET <address>/schema`). `tower flows` lists where an extension can take part in each core verb, and `tower flows <verb>` every stage of one with who takes part. `tower api board` describes the board, the tower's main read: how to read one event, and the schema of its message (`{v, board}`). `tower whoami` names the tower's address, where the user's page is served too (`http://127.0.0.1:<port>`, the `port` in the tower's config); each verb is a `POST <address>/<verb>` with the header `origin: <address>`. Use them when the task calls for it or the user asks, and say what you did. Most tasks need none.
