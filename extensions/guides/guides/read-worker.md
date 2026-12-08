# Read a worker without its terminal

```json
{ "keywords": ["brief", "changes", "terminal", "tabs", "copy", "paste", "image", "diff", "chat", "read"], "category": "Working with workers", "order": 20 }
```

Each worker has tabs beside its terminal:

- **Terminal** (⌃⇧1): Claude Code's own screen, where you type.
- **Brief** (⌃⇧2): its prompts and answers as a chat, in every conversation it held, across `/clear` and resumes. No scrolling back through the terminal.
- **Changes** (⌃⇧3): what it changed in the floor's repos, as diffs.

You can also ask another worker: "What did HOLMES-42 last tell me?" or "Summarize what this floor's workers did today."

**In the terminal, the keys are Claude's.** Drag to select and **Ctrl+C** copies (⌘C doesn't). Claude also copies as you select, unless its `copyOnSelect` setting is off. **Ctrl+V** pastes text and images. **⇧↵** starts a new line in the prompt, and **⌥⎋** leaves the terminal without closing it.

**Try it:** open a worker's Brief, then its Changes.
