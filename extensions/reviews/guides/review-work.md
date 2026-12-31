# Review a worker's work

```json
{ "keywords": ["review", "note", "comment", "changes", "diff", "lines", "resolve", "thread"], "category": "Reviews", "order": 60 }
```

Every checkout, a worker's worktree or the main checkout, has a **review round**: a thread of notes where you, the worker and its reviewers discuss the work before it lands, and where reviewers give their verdicts.

To leave a note, open the worker's **Changes** tab, pick the lines you mean, and write your note. **⌘↵** adds it. The worker's **Reviews** tab shows the whole thread, and the worker reads it too.

Tell the worker to look: "Answer the notes on your review thread."

When a note is dealt with, **resolve** it in the Reviews tab. Resolved notes are dimmed and no longer count as new, but stay in the thread, so it still reads as the conversation it was. Your resolve also withdraws a reviewer's **fix first** or **rethink**; a **ship** is replaced only by a later verdict. Your own verdict counts as a hold, never as a ship: only a reviewer ships work.
