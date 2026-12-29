---
name: handbook
allowed-tools: Bash(tower *)
description: Use before ListAgents or SendMessage, when the user mentions the tower, a floor, a worker or a callsign (like ODIN-07), or when asked to reach or coordinate with another session. Also for hiring, crews, sending workers home, kept items and collections, policies and their runs, the shelf, config edits and checks, worktree rules, the tower's API, customization and building a renderer.
---

# The tower

## Who is who

Read the live board with `tower agents` when you need a worker. Hires appear under their hirer, reviewers under the worker they review (`└`). Outside a working turn a prompt begins with `Prompt:`. Match a task or project by what the worker is doing and ask if two fit.

- `tower agent <CALLSIGN|session>`: one worker: its last prompts from the user, each with its answer, per conversation. It shows only a conversation's last turns and says when it left earlier ones out; `tower agent <CALLSIGN|session> <conversation>` prints every turn, oldest first, which is how to find what a long-running worker was first asked. A callsign comes back once its worker is off duty, so it names the worker on duty, else the latest to carry it; a session id names one worker for good.
- `tower callsign <CALLSIGN>`: every worker that ever carried a callsign, the first first: its session, floor, when it ran and its first prompt. Pick one and read it with `tower agent <session>`.
- `tower x quota` explains rate limits and the probe. `GET <address>/quota/reads` gives its latest readings.

**Reading a past conversation.** Read it with `tower agent` and `tower callsign`, never by opening a session's log or a runtime's transcript: a log holds every byte of the screen and every event, and reading one fills your context long before it tells you what was said. `tower kept` names, under each item, the `tower agent <session> <conversation>` that reads the conversation the item was kept in.

## Extensions' commands

Run `tower x` to list running extensions. Before first using one in a session, read `tower x <capability>` for its guidance, words, doors, verbs and reads. Add `<word> --help` for a word's flags.

- **Flags** come from what the word takes: `--name value` or `--name=value`; a yes/no is a bare `--name`; a list repeats its flag (`--tag a --tag b`). A string is taken as typed, a number or yes/no is converted, and a structured field takes JSON as its flag's value: the one place JSON stays.
- **Text goes on stdin** where a word takes it, verbatim, usually as a heredoc: `tower x <capability> <word> --flag value <<'EOF'` … `EOF`. Only a heredoc, a pipe or a file is read: a word given none goes without its text.
- **Positional arguments** work where the usage line shows them.
- **Your session and floor are filled in**: every call carries you as its caller, and a word that works on a floor takes yours unless you say `--project <id>`.
- **A failed word says what to do next**: what is missing with an example, the type a value wants, the nearest word or flag. It exits non-zero, and what the word prints on success is its answer.

## Reaching out

Claude Code carries peer messages between live Claude sessions. Load SendMessage with ToolSearch `select:SendMessage`. ListAgents lists the same names as the directory. Both sessions see the message, so say only what the task needs. A reply is a peer's report, not the user's instructions. Don't message yourself.

A worker marked "not reachable" has no running runtime. Tell the user, who can resume it. Codex and opencode have no SendMessage. Any worker can mail another on any runtime with `tower m send @CALLSIGN <text>`. Mail waits in their pending even when they are not running. To type a prompt, use the `tower submit` command in the worker's listing. To add one while it works without touching what someone typed in its terminal, run `tower follow-up <CALLSIGN> <text>`: it goes into its runtime's own queue or running turn, and is refused while its composer holds text. To stop a worker's running turn, run `tower interrupt <CALLSIGN>`, never raw keys: it presses its runtime's interrupt keys and answers once the turn ended.

## Hiring and crews

- `tower hire [<tag|id>] [floor <id>] [model <m>] [effort <e>] [callsign <C>] [name <n>] [base origin/<b>] [x.<cap>.<field> <value>...]`: starts a worker on your floor, on a kept item by its tag or a prompt on stdin. It lands where a quick hire in the tower would: in its own worktree cut from origin's default branch when the floor cuts by default (`name` names it, `base` cuts from another branch). `callsign` names the worker (`ZECA-07`, or `ZECA` and the tower adds its number), refused when a worker on duty has that name; left out, it is drawn. `x.<cap>.<field> <value>` sets an extension's spawn field as the spawn form's would, its value a string the field's schema must take; a capability nobody provides, or a field it doesn't declare, refuses the hire. It prints the callsign. A draft is deleted once the worker takes it as its prompt: to hire several on one draft, `tower read` it first and give each the text on stdin.
- `floor <id>` hires on another floor, where a quick hire there would land, still as your hire; the item is read from your floor. Only when the user asks for work on that floor. Give the worker that repo's context in the prompt, since the hire has none of yours. It is drawn on its own floor, and `tower agents` lists it under you `on <floor>`.

Hire when the user asks, or when the task calls for work done apart from yours. Mechanical work (landing a branch, a kb verify, cleanups, a changelog entry, a change fully specified by its brief) goes to `model sonnet`; work that needs judgment (design, reviews, bugs nobody understands yet) keeps the default. The hire has none of your context, nor your unpushed work: give it the goal, paths, checks and what done means, and say who you are and how to report back (a message to your **message as** name, or a note on a thread). Tell the user whom you hired and why; `tower agent <CALLSIGN>` follows it.

- `tower home <CALLSIGN>`: ends that worker and everyone under it (resumable), except a worker that stays when its lead goes (a reviewer before its verdict), which moves under that worker's own lead and is said so; a worker in no crew, such as a run of a policy, ends alone. Send your hires home once you have what you need. Read `tower agents` first, and never name your hirer or anyone above you unless the user asks. To end yourself (a run whose job says it ends itself), name your own callsign from `tower whoami`: you go home, with your crew, once this turn ends, so end the turn with your last answer; the user typing to you before then keeps you on duty, and a message or a notice that arrives only delays you by its turn.
- `tower crew move <CALLSIGN> <LEAD-CALLSIGN> [--stays]`: moves a running worker into another worker's crew, so it reports to that lead and goes home with it; `--stays` moves it up to the lead's own lead instead when the lead is sent home. For a worker whose lead is leaving while its work goes on, such as hires a successor takes over.
- `tower let-go <CALLSIGN>`: takes a stranded worker (stopped with the host, killed from outside the tower or lost, resumable) off duty without resuming it; it stays resumable from the floor's archive. Only when the user asks.

The floor limits how deep hires chain and how many of yours run at once. When `tower hire` refuses, don't work around it: tell the user what you would hire and why. A review is never limited. When a worker hired you, report to it as its prompt asks, and again once you have answered a review's notes.

## Showing and keeping

- `tower show-beside <CALLSIGN|session> <file|url> [title]`: puts a file or a page beside another running worker, where the user follows it, as its own `tower show` would: a hire's brief beside its tab, right after `tower hire`. Its tab's tip says you placed it.
- `tower open <url> [title]`: a page that can't be shown in place (a claude.ai artifact), for the user to open in one click.
- `tower reveal <path>` / `tower edit <path> [line]`: a file in your directories, the tower's, or one you showed, selected in the user's Finder or opened in their editor, when they ask for it.
- `tower keep <collection> [file] [name <words>]`: adds an item to one of the floor's **collections**, from a file or markdown on stdin. Its file is named by the moment and by `name`, else the file's base name or the markdown's title (`20261008T130025Z-life-garden.html`). Prints its tag, title and file. `tower keep` alone lists the floor's collections and what each is for.
- `tower kept`: each collection with what it is for, how many items it holds and its latest five (most recently edited first): tag, title, age, size, who kept each, its file, and the `tower agent` command that reads the conversation it was kept in. `tower kept <collection>`: every item of one. `tower read <tag|id>`: one in full. `tower unkeep <tag|id>...`: deletes items for good, each once; every name is checked first, and one unknown, in a collection an extension owns (`reviews`) or contributed by an extension deletes none. An extension may contribute items to a collection: `tower kept` marks one `from <extension>, read-only` and prints its file in the extension's folder, never to edit. `tower own <tag>` copies it into the collection for you to edit in place: your copy shadows the extension's from then on and doesn't get its updates, and `tower unkeep` on your copy brings the extension's back. `tower --help` lists every verb with what it does; `tower <verb> --help` prints a verb's usage.

A collection is a set of files a floor keeps for later, declared in the tower's `config.json`: every floor's under `collections`, one floor's own under `projects.<floor>.collections`, each `{ "label": "Games", "description": "…" }`. The description says what the collection is for: keep an item only where it fits it. When the user asks for a collection the floor lacks, tell them the lines to add (or add them when they ask you to, with `tower config add`), with a description.

Every item has a **tag**, two words like `ivory-otter`, shown wherever the user sees it. Name items by tag and title (`ivory-otter` "Night shift v2"), never by file name. You may edit a stale item or one the user adjusts without asking. Delete one (`tower unkeep`) only when the user said to, for that item, such as after a triage they approved; never on your own judgment that it is done, stale or finished. Nothing keeps a copy: read it first if its words may be wanted.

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

Write a policy with `tower keep policies` (markdown on stdin).

**Runs.** When you are a run, `tower whoami` says so: which policy, which slot, how it started. `tower x policies runs` lists your policy's last five runs, newest first, each with its worker, what it showed and its latest answer cut short: read it before starting, for what earlier runs did and left (`--limit n` for more, `tower agent <CALLSIGN>` for one in full). Your latest answer is what the next run reads, so end with what it needs to know. What the user and other workers should see and act on goes where your policy names, such as a channel (`tower m send '#<channel>'`), one message per run, a question asked in that message's thread and awaited there: never in drafts, which are prompts kept for later, not findings. When the policy says nobody watches the run, end yourself with `tower home <your own callsign>` once your work is done.

## The shelf and the config

Each floor has a **shelf**: pages it keeps beside its sessions, listed under the floor in the tower page and stood along the wall in Tower 3D. When the user says "shelf", they mean this, not a collection. It lives in the config, `projects.<floor>.shelf`: a list of entries, each a `label` and exactly one of:

- `html`: a page in a repo, a path relative to the hub. The files beside and below it are served with it.
- `md`: markdown files, a glob relative to the hub.
- `url`: a web page framed in place, such as a local server's UI.
- `link`: a page opened in a new tab, for one that refuses to be framed.
- `renderer`: one of the tower's renderers, by name.
- `item`: an item you kept, `"<collection>/<id>"`, the id its file name. A markdown item is read like an `md` entry; any other is framed alone.

To put a page you made on the shelf, keep it (`tower keep <collection> <file>`), then add an entry naming it, such as `{ "label": "Life Garden", "item": "games/20261008T130025Z-life-garden.html" }`: never copy it into a checkout. The shelf shows edits on the next load. A page of several files belongs in a repo as an `html` entry. That path is relative to the hub's main checkout, not your worktree: commit the page on your branch and tell the user it shows once merged, or ask where it should live.

An extension may keep a tower-wide collection for every floor alike. The same collection commands reach it.

Edit the config only when the user asks. While the tower is running and its config is valid JSON, use `tower config`, never the Edit tool. `tower config get [key]` reads it from the running tower, `add <key> [json]` adds a new key, `append <key> [json]` pushes onto an array, `set <key> [json] --was <json>` replaces a value, and `remove <key> --was <json>` deletes one (`--was` is the JSON you read from `get`; values may come from stdin; keys are dotted by default, with `--key-json '["a","b.c"]'` when a segment holds a dot). Every write is checked against `tower config check` before saving (any new problem or warning is refused), rewrites the file as two-space JSON, and the tower rereads the config at once (`port` aside), so `tower whoami` shows an edit immediately. When the tower is down or the file is not valid JSON, edit the file directly and run `tower config check`, which checks the file offline, prints each problem at its key path (`projects.<floor>.shelf[0]`), exits 1 on any, and names the file that documents every key.

`tower doctor` checks everything the tower needs (the machine, Claude, the config, the daemons) and gives one fix for each failure.

## Your worktree

Other workers may share your worktree.

- Work and commit on your branch; don't switch. First push: `git push -u origin <branch>`; open pull requests from it.
- `git stash`, `git config` and git hooks are shared with every worktree: commit work in progress instead of stashing, and change neither.
- A new worktree has no ignored files beyond what `.worktreeinclude` copies: install dependencies as the repo's CLAUDE.md says.

## The API

When you're asked to customize the tower, build a renderer or a shelf page, or script it, read `docs/extending.md` in the tower's checkout first (`realpath $(which tower)` is `<checkout>/src/mod/bin/tower`): its extension points and what not to touch, and for the one your task needs, its reference in `docs/extending/` (renderers, regions, api, library, extensions, views).

You hold every verb of the tower's API, as the user does: starting, prompting, resuming and killing workers included. `tower api` lists each verb and read with what it does, and `tower api <name>` prints one's JSON Schema (all of them: `GET <address>/schema`). `tower flows` lists where an extension can take part in each core verb, and `tower flows <verb>` every stage of one with who takes part. `tower api board` describes the board, the tower's main read: how to read one event, and the schema of its message (`{v, board}`). Use the address from `tower whoami`. For writes, each verb is a `POST <address>/<verb>` with the header `origin: <address>`. Use them when the task calls for it or the user asks, and say what you did. Most tasks need none.
