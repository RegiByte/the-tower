# Notes on passages

Pick text in a markdown, text, code or html document, note it, and send the notes as one message in the document's
discussion, to whoever you address.

## What it adds

### The tower page

**Note, over the passage.** Drag across text in a shown or shelf document. Once the selection stops changing, the
passage is lit and a toolbar opens over it: this extension's button is a quote mark ("Note"). Pressing it opens the
note box in the toolbar's place. Type a note and press **Add note** or ⌘↩: the note waits on the document and nothing
is sent. ⇧⌘↩ adds the note and sends the document's notes at once. Esc or Cancel closes the box; what you typed is
kept for that document while the page is open.

**Reply, over a passage of a message.** Pick words in a message in Messages and press Note: the box replies in the
message's thread instead of keeping a note. Its button says **Reply**, and ⌘↩ sends it at once:

```
About [this passage of m412, lines 3–5](tower:message:412#L3-5)
> the passage quoted

your words
```

The first line is an inline reference to the passage: Messages draws it as a link that opens the message in its
thread, and a terminal reads its words and its key. The lines are left out where Messages doesn't know them. The reply answers the message quoted, so its author hears back (a note on your own message answers the latest one
waiting on you in the thread, else the message quoted), and
clears every message waiting on you in the thread, as a reply from Messages does.

**Quote, over a passage of the worker's Brief.** Pick words in a prompt or an answer in a worker's Brief and press
Note: the passage goes into the worker's chat box at its caret, each line under `>`, on lines of its own, and the
caret waits under it for what you write about it. The box takes the focus, and nothing is sent until you send it there.
With the chat box off, the toolbar says no box takes a quote.

**The notes, at the document's foot.** Each noted passage stays lit, its number in the margin (numbers on one line
merge, "1–3"). A one-line bar at the foot says how many notes wait and who they go to, with Send. Review opens it into
a composer: the To on top, the notes, an optional message, and a line saying who the send reaches.

- **To** starts with the participant ranked first among those on duty: the worker whose worktree holds the file,
  else who showed it. A worker gone home is added only by hand: notes to it stay in the document's discussion, where a
  worker on duty sees them once mentioned, and it is not resumed to read them. Add workers, channels and threads with
  the search after the tokens; past two, the rest fold into "+N".
- **The notes list** is one tab stop: ↑ and ↓ move, Delete removes, Enter edits the note in place. Pointing at a
  note, or moving to it, lights its passage stronger and scrolls it into sight. A note whose passage is drawn twice,
  or is no longer in the file, says so: it is sent as you quoted it. A file deleted or moved still shows its notes
  under what the view says of it, each saying the file is gone.
- **The message** suggests workers after `@` and channels after `#`, as Messages' box does.
- **The reach line** says who is mentioned, who follows the document and is woken, and where a link goes. A mention in
  the message that names no worker holds Send, said beside Send with the closest callsign.

**One send.** One message is posted in the document's discussion, its text opening with a mention of every worker in
the To; each channel or thread in the To gets a one-line post linking to it. An empty To posts the notes in the
discussion, reaching nobody (Send to discussion), for an @mention later. After a send, the foot shows each place's
outcome, with one action for a link that failed: retried in the channel as it is named now, or linked elsewhere when
the place is gone; the notes leave it. The message reads:

```
@LINK-19 3 notes on /path/to/plan.md

<details><summary>1 · What changes, line 9 · “A negative offset makes no sense for a…”</summary>

> A negative offset makes no sense for a cache key.

</details>

Why refuse instead of clamping to zero?
```

A passage of code (any file but `.md`, `.markdown`, `.txt` and `.html`) is quoted in a fence longer than any run of
backticks in it, named by the file's extension. A passage past 4,000 characters is refused.

### The phone

Note on a passage of a markdown document or of the worker's Brief, as on the page.

### Tower 3D and The Week

Nothing: they draw no `passage.acts` or `document.foot` region.

## How it works

The core draws the file, reads the frame's selection and turns a settled pick into a `passage` subject: `src/shared/picks.ts`,
`src/shared/view-passages.ts`, and where a pick is in each view (`view-sections.ts` with the source-line marks of
`sectionsHtml`, `src/views/text.ts`, and `/frame-picks.js` for an html page); Messages reads the page's own selection in
its lists (`pageSource`), and so does the Brief in its prompts and answers. This extension is two views: `quote/composer` on that
subject at `row` scale, and `quote/notes` on the `document` in `document.foot`, which marks each noted passage on the
bus and reads where the document finds it (`found`). The two are bundled apart and speak through `quote:doc` and
`quote:send` events on the page's document. A passage of the Brief (`said:<key>`) goes to the chat box through the
`chat:quote` event, which the box answers ([chat](../chat/README.md#taking-a-quote)). Another extension can act on passages too, with a command or a view
`on: ["passage"]`.

## Document notes contract with Messages

Messages reads and watches `view.quote/composer.unsent` in `tower.store`. Quote owns this index of
positive unsent counts by document home (`doc:` or `path:`). An absent index or home means no unsent
notes. Quote updates the index on add and removal and reconciles the count when opening the document.
The notes themselves belong under separate `view.quote/composer.note.<home>.<id>` keys.

Messages folds a plain summary followed by one Markdown blockquote or fenced code block. Leave blank
lines around the passage and before the comment. Escape markup in prose and use a fence longer than any
run of backticks in code.

```md
<details><summary>1 · Lighthouse · “Inspect the lamp weekly.”</summary>

> Inspect the lamp weekly.

</details>

When does the work start?
```
