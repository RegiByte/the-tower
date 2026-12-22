# Drafts

Keep a prompt for later, edit it in the tower, then start a worker on it or type it into one that is running.

## What it adds

### The tower page

**A `drafts` tray in each floor's sidebar**, and a pencil on the floor's sign that opens a new draft. The tray
unfolds to the newest six by their first line, each with the worker that kept it and its age, and `+` for a new one.

| Light | Dark |
| --- | --- |
| ![The lab floor's sign with its pencil, and its drafts tray unfolded](shots/tray-light.png) | ![The lab floor's sign with its pencil, and its drafts tray unfolded](shots/tray-dark.png) |

**The draft editor in the main pane.** The first line names the draft. It saves as you stop typing (⌘S at once), and
a change made on disk while you edit asks you to take theirs or keep yours. **Start session** (⌘⏎) opens the
new-worker form on the draft, which is deleted once a worker takes it as its prompt. **Delete** has Undo on its toast.

With Messages enabled, pick files with the paperclip, paste them or drop them into the text. Each goes into
the tower's attachments collection immediately. Its Markdown image or link is added at the end of the draft.
Removing the link or deleting the draft leaves the file available to the worker.

| Light | Dark |
| --- | --- |
| ![A draft open in the editor](shots/editor-light.png) | ![A draft open in the editor](shots/editor-dark.png) |

**Send to worker…** lists every running worker, its floor first. A pick types the draft into that worker's prompt,
submits it, and deletes the draft.

| Light | Dark |
| --- | --- |
| ![The Send to a worker sheet](shots/send-light.png) | ![The Send to a worker sheet](shots/send-dark.png) |

**Drafts in the palette** (⌘K), found by their title.

| Light | Dark |
| --- | --- |
| ![The palette finding a draft](shots/palette-light.png) | ![The palette finding a draft](shots/palette-dark.png) |

A prompt typed into the new-worker form that closes without starting a worker, or whose start fails, is kept as a
draft. A form opened on a draft keeps your edits in that draft, or in a new one when the draft changed or went
meanwhile.

### When a started draft goes

A worker started from a draft, from any page or with `tower hire <tag>`, takes the draft's text as its prompt. The draft
is deleted then, and only at the version the worker took:

- It stays while the worker waits on a screen, such as Claude's question about trusting a folder, and for good when the
  worker never starts.
- It stays when it was edited after the form opened on it, or restored after it went.
- It stays when the prompt was cleared before Start.
- Open in an editor with words not saved yet when it goes, those words become a new draft, and a toast says so.
- It stays when the worker starts on a floor where drafts is off: drafts doesn't see that floor's workers.
- Several workers hired on one draft: it is gone once the first takes its prompt. Give each the text instead.

The prompt, as it was sent, is in the worker's conversation.

### Tower 3D

Each floor's drafts are notes on a corkboard on its shared wall, edited in a panel beside the world.

### The workers

Every worker's `tower whoami` lists the collection:

```
  drafts  ·  Drafts  ·  Prompts kept for later: each starts a new session or is typed into a worker, then is deleted.
```

A worker keeps an idea off its goal, or a prompt for later, with `tower keep drafts` (markdown on stdin, its first
line the title). Its system prompt says so only on a floor where drafts is on. The Week draws none of it.

## Add it

It ships with the tower and is on by default on every floor. `"extensions": { "drafts": { "off": true } }` turns it off
everywhere, `"capabilities": { "drafts": { "off": true } }` in a project's entry on one floor. Off, the files under
`collections/<project>/drafts/` stay on disk, but nothing edits them.

## What it needs from you

Nothing. A `drafts` entry under the config's `collections` renames it, and may set its `palette` and `order`:

```json
"collections": { "drafts": { "label": "Ideas", "description": "Prompts for a rainy day." } }
```

## How it works

Drafts writes no facts. Its server (`server.ts`) does three things on floors where drafts is on: a launch contributor
adds the line on `tower keep drafts` to a worker's system prompt; a board trigger deletes a draft a worker took, read
from its card's `startedFrom`, through the verb `drafts/taken`, which checks the version on disk again; and its answer
to `tower/spawn.unsent` keeps the words of a new-worker form that closed without a worker. Its collection asks for the
palette and the first place among a floor's trays. Each draft is one markdown file, `collections/<project>/drafts/<id>.md`,
and who kept it is the core's `tower.keep` fact. It declares the collection, two views, `editor` (the main pane)
and `tray` (the sidebar row), and a command on every floor, `new` (`client/commands.ts`), which opens a new draft in
the editor and the tower page draws as the pencil on the floor's sign (its `floor.sign` region); `client/drafts.ts`, served as `/x/drafts/drafts.js`, is the autosave and conflict
handling over the core's collection verbs, which its editor runs on and Tower 3D imports.

## Pictures

`npm run tool:extension-shots -- extensions/drafts` retakes them from [`shots.json`](shots.json).
