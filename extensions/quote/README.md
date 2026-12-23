# Quote to worker

Pick text in a markdown, text, code or html file a worker showed, write a prompt about it, and the worker gets the
prompt with the passage quoted and its place in the file named.

## What it adds

### The tower page

**A prompt box over the passage.** Drag across text in a shown markdown, text, code or html file (or extend a
selection with the keys).
Once the selection stops changing, the passage is lit and a toolbar opens over it, or under it where there is no room
above: a button for each action on a passage, this extension's a quote mark ("Ask"). Pressing it opens the prompt box
in the toolbar's place, the focus in it. Its placeholder names who the prompt goes to (hover it for the file and lines). Type a prompt and press Enter or **Send** (Shift+Enter for a new line). The worker gets:

```
About this passage of /path/to/plan.md (lines 15–16):

> A negative rate makes no sense for a conversion. The function should refuse it
> with a clear error that names the rate and where it came from.

<your prompt>
```

A passage of code (any file but `.md`, `.markdown`, `.txt` and `.html`) is quoted in a fence named by the file's
extension, with its indentation kept, and its lines are exact. In markdown they are those of the blocks the passage
starts and ends in.

In an html page, the page itself reports what is picked, and the toolbar and the box are the same as anywhere else. The prompt names the file and quotes the passage, with no lines. After you follow
a link in the page, nothing picked is offered until the worker shows the page again or you reopen its tab. An address
a worker showed (`tower show https://…`) never offers a passage.

The prompt goes through the core's `submit`, so it waits in the worker's queue while the worker is busy. **Cancel**
(Esc), a click elsewhere on the page and a click in the document all close the box, as they close the toolbar. What you typed is kept for that
document while the page is open, so picking again brings it back.

The box says why it takes no prompt, instead of offering one, when:

- the worker that showed the document isn't taking prompts (it has stopped, or it is waiting on the user),
- the file isn't a worker's showing (a kept item, a shelf file),
- the passage is longer than 4,000 characters.

### Tower 3D and The Week

Nothing: they draw no `passage.acts` region.

## How it works

The core draws the file, reads the frame's selection and turns a settled pick into a `passage` subject: `src/shared/picks.ts`,
`src/shared/view-passages.ts`, and where a pick is in each view (`view-sections.ts` with the source-line marks of
`sectionsHtml`, `src/views/text.ts`, and `/frame-picks.js` for an html page). This extension is one view on that
subject, `quote/composer`, at `row` scale. Another extension can act on passages too, with a command or a view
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
