# Read a worker without its terminal

```json
{ "keywords": ["brief", "changes", "terminal", "tabs", "copy", "paste", "image", "diff", "chat", "read"], "category": "Working with workers", "order": 20 }
```

Each worker has tabs beside its terminal:

- **Terminal** (⌃⇧1): the agent's own TUI screen, where you type.
- **Brief** (⌃⇧2): its prompts and answers as a chat, in every conversation it held, across resumes (and, in Claude Code, across `/clear`).
- **Changes** (⌃⇧3): what it changed in the floor's repos, as diffs.

You can also ask another worker: "What did HOLMES-42 last tell me?" or "Summarize what this floor's workers did today."

**In the terminal, the keys are the harness's own.** In Claude Code, drag to select and **Ctrl+C** copies (⌘C doesn't). Claude Code also copies as you select, unless its `copyOnSelect` setting is off, and **Ctrl+V** pastes text and images. **⇧↵** starts a new line in the prompt, and **⌥⎋** leaves the terminal without closing it.

**Try it:** open a worker's Brief, then its Changes.
